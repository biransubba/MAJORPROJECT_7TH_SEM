/**
 * Core Personalized Career Recommendation Engine Service
 *
 * Implements the approved Module 4 recommendation architecture from:
 * documentation/career-recommendation-engine-design.md
 *
 * Architecture Principles:
 * 1. Orthogonal Signals: Interest matching, pathway eligibility, skills, and academic predictions
 *    are evaluated as independent, unpolluted signals.
 * 2. Zero Score Fabrication: Missing RIASEC occupational scores (e.g. Specialized Indian Cadres)
 *    and unsupplied skills are reported as `null` with explicit reasons, never assigned 0 or proxies.
 * 3. Categorical Pathway Eligibility: Eliminates arbitrary numeric penalties; classifies careers into
 *    5 discrete factual pathway states.
 * 4. Safe Psychometrics: Normalizes student scores [5,25] -> [0,100], handles flat/zero-variance profiles
 *    gracefully, and prevents NaN or Infinity.
 * 5. Academic Decoupling: Colombian Saber Pro ML predictions remain an independent developmental insight
 *    and never act as an eligibility filter or gatekeeper.
 */

import mongoose from "mongoose";
import Student from "../models/Student.js";
import Career, { CAREER_DOMAINS } from "../models/Career.js";
import RiasecAssessment from "../models/RiasecAssessment.js";
import { evaluateAcademicAlignment } from "./academicAlignmentService.js";
import { analyzeAcademicProfile } from "./academicProfileService.js";

// 1. Core Enumerations & Constants

export const RIASEC_DIMENSIONS = [
  "realistic",
  "investigative",
  "artistic",
  "social",
  "enterprising",
  "conventional"
];

export const PATHWAY_STATES = {
  ELIGIBLE_DIRECT: "eligible_direct_pathway",
  PATHWAY_COMPATIBLE: "pathway_compatible_education_required",
  EXAM_GATED: "exam_gated_open_stream",
  PREREQUISITE_GAP: "prerequisite_gap_ineligible_stream",
  VERIFICATION_REQUIRED: "verification_required_provisional"
};

/**
 * Hybrid stage weights for the multi-signal composite ranking score.
 *
 * PROVISIONAL — initial design weights, not scientifically validated.
 * Approved for Task 8.1 by project owner (2026-11-26).
 *
 * Weights sum to 1.00 at every stage.
 * When a signal is unavailable the weight is excluded and remaining weights
 * are renormalized proportionally — no signal is ever treated as zero.
 *
 * Fields:
 *   interest   — RIASEC psychometric interest congruence (Pearson r-based ICS)
 *   academic   — Academic subject alignment from academicAlignmentService
 *   skills     — Declared-skill coverage overlap from calculateSkillOverlap
 *   preference — Domain preference alignment (soft signal; 0 when no preference given)
 */
export const HYBRID_STAGE_WEIGHTS = {
  "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
  "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
  "College": { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
};

/**
 * Backward-compatible alias so any external code that imported PROVISIONAL_STAGE_WEIGHTS
 * still works without modification during the transition period.
 * @deprecated Use HYBRID_STAGE_WEIGHTS.
 */
export const PROVISIONAL_STAGE_WEIGHTS = HYBRID_STAGE_WEIGHTS;

// 2. Pure Helper Functions: RIASEC Normalization & Metrics

/**
 * Normalizes raw student Mini-IP 30 scores from range [5, 25] into [0, 100].
 * Does NOT mutate the input object.
 *
 * Formula: S_norm = ((S - 5) / 20) * 100
 *
 * @param {Array<{ code: string, score: number }>|Object} rawScores
 * @returns {Record<string, number>} Normalized 6-dimension scores in [0, 100]
 */
export function normalizeStudentRiasec(rawScores) {
  if (!rawScores) {
    throw new Error("Student RIASEC scores are required for normalization.");
  }

  // Convert array representation [{ code: "realistic", score: 14 }, ...] or key-value map
  const ALIAS_MAP = {
    r: "realistic",
    i: "investigative",
    a: "artistic",
    s: "social",
    e: "enterprising",
    c: "conventional"
  };

  const scoreMap = {};
  if (Array.isArray(rawScores)) {
    for (const item of rawScores) {
      if (!item) continue;
      const rawKey = String(item.code || item.title || item.area || "").toLowerCase().trim();
      const resolvedDim = ALIAS_MAP[rawKey] || rawKey;
      if (resolvedDim) {
        scoreMap[resolvedDim] = Number(item.score);
      }
    }
  } else if (typeof rawScores === "object" && rawScores !== null) {
    for (const [key, val] of Object.entries(rawScores)) {
      const rawKey = String(key).toLowerCase().trim();
      const resolvedDim = ALIAS_MAP[rawKey] || rawKey;
      scoreMap[resolvedDim] = Number(val);
    }
  }

  const normalized = {};
  for (const dim of RIASEC_DIMENSIONS) {
    const rawVal = scoreMap[dim];
    if (typeof rawVal !== "number" || !Number.isFinite(rawVal)) {
      throw new Error(`Invalid or missing RIASEC score for dimension "${dim}".`);
    }
    // Clamping raw score to [5, 25] prior to transformation
    const clampedRaw = Math.max(5, Math.min(25, rawVal));
    const rescaled = ((clampedRaw - 5) / 20) * 100;
    normalized[dim] = Math.round(rescaled * 10000) / 10000; // 4 decimal precision
  }

  return normalized;
}

/**
 * Calculates mean of a 6-dimensional numeric record or array.
 * @param {Record<string, number>|number[]} vec
 * @returns {number}
 */
export function calculateVectorMean(vec) {
  const vals = Array.isArray(vec) ? vec : RIASEC_DIMENSIONS.map((d) => vec[d]);
  return vals.reduce((sum, v) => sum + v, 0) / vals.length;
}

/**
 * Calculates standard deviation of a 6-dimensional numeric record.
 * @param {Record<string, number>} vec
 * @returns {number}
 */
export function calculateStandardDeviation(vec) {
  const mean = calculateVectorMean(vec);
  const variance =
    RIASEC_DIMENSIONS.reduce((sum, d) => sum + Math.pow(vec[d] - mean, 2), 0) /
    RIASEC_DIMENSIONS.length;
  return Math.sqrt(variance);
}

/**
 * Computes Centered Pearson Product-Moment Correlation (r) between normalized student
 * scores and occupational scores.
 *
 * Transforms r in [-1, 1] into Interest Congruence Score (ICS) in [0, 100]:
 * ICS = ((r + 1) / 2) * 100
 *
 * @param {Record<string, number>} sNorm Rescaled student scores [0, 100]
 * @param {Record<string, number>} oScores Occupational scores [0, 100]
 * @returns {{ r: number|null, score: number|null, isDegenerate: boolean }}
 */
export function calculatePearsonSimilarity(sNorm, oScores) {
  const sMean = calculateVectorMean(sNorm);
  const oMean = calculateVectorMean(oScores);

  let num = 0;
  let denS = 0;
  let denO = 0;

  for (const d of RIASEC_DIMENSIONS) {
    const sDiff = sNorm[d] - sMean;
    const oDiff = oScores[d] - oMean;
    num += sDiff * oDiff;
    denS += sDiff * sDiff;
    denO += oDiff * oDiff;
  }

  // Handle zero variance in student or occupational profile safely
  if (denS === 0 || denO === 0) {
    return { r: null, score: null, isDegenerate: true };
  }

  const den = Math.sqrt(denS * denO);
  const r = Math.max(-1, Math.min(1, num / den));
  const score = ((r + 1) / 2) * 100;

  return {
    r: Math.round(r * 10000) / 10000,
    score: Math.round(score * 10) / 10,
    isDegenerate: false
  };
}

/**
 * Computes Cosine Similarity between normalized student vector and occupational vector in [0, 100] space.
 *
 * Transforms cos(theta) in [0, 1] into [0, 100].
 *
 * @param {Record<string, number>} sNorm Rescaled student scores [0, 100]
 * @param {Record<string, number>} oScores Occupational scores [0, 100]
 * @returns {{ cosTheta: number, score: number }}
 */
export function calculateCosineSimilarity(sNorm, oScores) {
  let dot = 0;
  let magS = 0;
  let magO = 0;

  for (const d of RIASEC_DIMENSIONS) {
    dot += sNorm[d] * oScores[d];
    magS += sNorm[d] * sNorm[d];
    magO += oScores[d] * oScores[d];
  }

  if (magS === 0 || magO === 0) {
    return { cosTheta: 0.5, score: 50.0 };
  }

  const cosTheta = Math.max(0, Math.min(1, dot / (Math.sqrt(magS) * Math.sqrt(magO))));
  return {
    cosTheta: Math.round(cosTheta * 10000) / 10000,
    score: Math.round(cosTheta * 1000) / 10
  };
}

/**
 * Computes Normalized Euclidean Distance similarity for comparative benchmarking.
 * d = sqrt(sum((S_d - O_d)^2) / 6), max possible d is 100.
 * Score = max(0, 100 - d).
 *
 * @param {Record<string, number>} sNorm
 * @param {Record<string, number>} oScores
 * @returns {{ distance: number, score: number }}
 */
export function calculateStandardizedEuclideanSimilarity(sNorm, oScores) {
  let sumSq = 0;
  for (const d of RIASEC_DIMENSIONS) {
    sumSq += Math.pow(sNorm[d] - oScores[d], 2);
  }
  const distance = Math.sqrt(sumSq / RIASEC_DIMENSIONS.length);
  const score = Math.max(0, 100 - distance);
  return {
    distance: Math.round(distance * 100) / 100,
    score: Math.round(score * 10) / 10
  };
}

/**
 * Evaluates comprehensive psychometric interest congruence between student assessment and career record.
 * Adheres strictly to the approved design baseline: Centered Pearson as primary baseline,
 * with flat-profile fallback to Cosine similarity.
 *
 * @param {Array|Object|null} rawStudentScores Student assessment scores or null
 * @param {Record<string, number|null>|null} careerScores Occupational scores [0, 100]
 * @param {Object} [options]
 * @param {string} [options.method="pearson"] "pearson" (default baseline) | "cosine" | "hybrid_60_40" | "euclidean"
 * @returns {Object} Interest congruence evaluation object
 */
export function calculateInterestCongruence(rawStudentScores, careerScores, options = {}) {
  const method = options.method || "pearson";

  // Case 1: Occupational RIASEC is missing (e.g. Specialized Indian Cadre)
  if (
    !careerScores ||
    careerScores.realistic === null ||
    careerScores.realistic === undefined ||
    !Number.isFinite(careerScores.realistic)
  ) {
    return {
      score: null,
      method: "unavailable",
      isAvailable: false,
      isSpecialCadre: true,
      reason: "Occupational RIASEC scores are not available for this Specialized Indian cadre.",
      dimensionComparison: null
    };
  }

  // Case 2: Student has not completed RIASEC assessment
  if (!rawStudentScores) {
    return {
      score: null,
      method: "unavailable",
      isAvailable: false,
      isSpecialCadre: false,
      reason: "Student RIASEC assessment not completed.",
      dimensionComparison: null
    };
  }

  const sNorm = normalizeStudentRiasec(rawStudentScores);
  const sStd = calculateStandardDeviation(sNorm);
  const isFlatProfile = sStd < 1.0;

  // Compute metrics
  const pearsonRes = calculatePearsonSimilarity(sNorm, careerScores);
  const cosineRes = calculateCosineSimilarity(sNorm, careerScores);
  const euclideanRes = calculateStandardizedEuclideanSimilarity(sNorm, careerScores);

  let finalScore;
  let effectiveMethod = method;
  let flatProfileNotice = null;

  if (method === "hybrid_60_40") {
    if (isFlatProfile || pearsonRes.isDegenerate) {
      finalScore = cosineRes.score;
      effectiveMethod = "cosine_fallback";
      flatProfileNotice = "Undifferentiated profile detected (zero variance); fell back to cosine alignment.";
    } else {
      finalScore = Math.round((0.60 * pearsonRes.score + 0.40 * cosineRes.score) * 10) / 10;
    }
  } else if (method === "cosine") {
    finalScore = cosineRes.score;
  } else if (method === "euclidean") {
    finalScore = euclideanRes.score;
  } else {
    // Default Approved Baseline: Pearson Correlation
    if (isFlatProfile || pearsonRes.isDegenerate) {
      finalScore = cosineRes.score;
      effectiveMethod = "cosine_fallback";
      flatProfileNotice = "Undifferentiated student profile detected (zero variance); fell back to cosine alignment.";
    } else {
      finalScore = pearsonRes.score;
      effectiveMethod = "pearson";
    }
  }

  // Dimension comparison breakdown
  const dimensionComparison = RIASEC_DIMENSIONS.map((dim) => ({
    dimension: dim,
    studentScore: sNorm[dim],
    careerScore: careerScores[dim],
    delta: Math.round((sNorm[dim] - careerScores[dim]) * 10) / 10
  }));

  return {
    score: finalScore,
    method: effectiveMethod,
    isAvailable: true,
    isSpecialCadre: false,
    rawMetrics: {
      pearsonR: pearsonRes.r,
      pearsonScore: pearsonRes.score,
      cosineTheta: cosineRes.cosTheta,
      cosineScore: cosineRes.score,
      euclideanDistance: euclideanRes.distance,
      euclideanScore: euclideanRes.score
    },
    isFlatProfile,
    flatProfileNotice,
    dimensionComparison
  };
}

// 3. Pure Helper Functions: Pathway / Eligibility Classification

/**
 * Safely extracts clean display strings from an array of strings or structured objects.
 * @param {Array|string|null|undefined} items
 * @returns {string[]}
 */
function extractPathwayTextList(items) {
  if (!items) return [];
  if (Array.isArray(items)) {
    return items
      .map((item) => {
        if (typeof item === "string") return item.trim();
        if (item && typeof item === "object") {
          return String(
            item.name ||
            item.streamName ||
            item.degreeName ||
            item.examName ||
            item.title ||
            ""
          ).trim();
        }
        return String(item).trim();
      })
      .filter(Boolean);
  }
  if (typeof items === "string") {
    return items.trim() ? [items.trim()] : [];
  }
  return [];
}

/**
 * Extracts concise read-only skill highlights from a career record for college/job-prep guidance.
 * @param {Object|null|undefined} skillsAndKnowledge
 * @returns {string[]}
 */
function extractTopCareerSkills(skillsAndKnowledge) {
  if (!skillsAndKnowledge || typeof skillsAndKnowledge !== "object") return [];
  const merged = [
    ...(skillsAndKnowledge.technicalSkills || []),
    ...(skillsAndKnowledge.toolsAndTechnology || []),
    ...(skillsAndKnowledge.softSkills || [])
  ]
    .map((s) => (typeof s === "string" ? s.trim() : ""))
    .filter(Boolean);
  return [...new Set(merged)].slice(0, 6);
}

/**
 * Normalizes an educational stream string into standardized tokens.
 * @param {string} streamStr
 * @returns {string} Normalized stream code or clean lowercase text
 */
function normalizeStreamText(streamStr) {
  if (!streamStr || typeof streamStr !== "string") return "";
  const s = streamStr.toLowerCase().trim();
  if (s.includes("pcmb")) return "sci_pcmb";
  if (s.includes("pcm") || (s.includes("science") && (s.includes("math") || s.includes("non-medical")))) {
    return "sci_pcm";
  }
  if (s.includes("pcb") || (s.includes("science") && (s.includes("bio") || s.includes("medical")))) {
    return "sci_pcb";
  }
  if (s.includes("science")) return "sci_general";
  if (s.includes("commerce")) return "commerce";
  if (s.includes("art") || s.includes("humanities")) return "humanities";
  if (s.includes("polytechnic") || s.includes("vocational") || s.includes("iti")) return "vocational";
  return s;
}

/**
 * Determines whether a career's Class 12 prerequisite structure explicitly permits all academic streams.
 * Prevents restricted Science/PCM/PCB/Commerce pathways from being marked open-stream merely
 * because an exam name contains a broad keyword like CUET or UPSC.
 *
 * @param {Array|string} relevantStreams
 * @param {Array} entranceExams
 * @returns {boolean}
 */
function isOpenAcrossStreams(relevantStreams, entranceExams) {
  const streamEntries = extractPathwayTextList(relevantStreams);
  const combinedStreams = streamEntries.join(" ").toLowerCase();

  for (const rawEntry of streamEntries) {
    const text = rawEntry.toLowerCase();
    if (
      text.includes("any stream") ||
      text.includes("all streams") ||
      text.includes("any discipline") ||
      text.includes("any field")
    ) {
      return true;
    }
  }

  // Explicitly spans all three major Class 12 stream pillars (Science + Commerce + Arts/Humanities)
  if (
    combinedStreams.includes("science") &&
    combinedStreams.includes("commerce") &&
    (combinedStreams.includes("humanities") || /\barts\b/.test(combinedStreams))
  ) {
    return true;
  }

  // If statutory Class 12 streams do NOT list strict stream constraints, allow open-stream national exams
  const hasRestrictedStreamConstraint =
    /\b(pcm|pcb|mandatory|biology|physics|mathematics|commerce)\b/.test(combinedStreams);

  if (!hasRestrictedStreamConstraint && Array.isArray(entranceExams)) {
    for (const exam of entranceExams) {
      const examName = (typeof exam === "string" ? exam : exam?.name || "").toLowerCase();
      if (
        examName.includes("upsc civil") ||
        examName.includes("clat") ||
        examName.includes("ailet") ||
        examName.includes("ssc cgl")
      ) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Checks whether a single Class 12 stream requirement entry is satisfied by the student's stream.
 * @param {string} normStream
 * @param {string} entryText
 * @returns {boolean}
 */
function matchesClass12StreamEntry(normStream, entryText) {
  const e = entryText.toLowerCase();

  if (
    e.includes("any stream") ||
    e.includes("all streams") ||
    e.includes("any discipline")
  ) {
    return true;
  }

  if (normStream === "sci_pcmb") {
    return true;
  }

  const mentionsPcmOrMath =
    /\bpcm\b|\bpcmb\b|mathematics|\bmath\b|informatics|engineering/.test(e) ||
    (e.includes("physics") && !/\bpcb\b|biology/.test(e));
  const mentionsPcbOrBio =
    /\bpcb\b|\bpcmb\b|biology|life sciences|medical|home science/.test(e) ||
    (e.includes("agriculture") && (e.includes("pcb") || e.includes("science")));

  if (normStream === "sci_pcm") {
    return mentionsPcmOrMath || (e.includes("science") && !mentionsPcbOrBio);
  }

  if (normStream === "sci_pcb") {
    return mentionsPcbOrBio || (e.includes("science") && !mentionsPcmOrMath);
  }

  if (normStream === "sci_general") {
    return e.includes("science") || mentionsPcmOrMath || mentionsPcbOrBio;
  }

  if (normStream === "commerce") {
    return /commerce|business|economics|accountancy|finance/.test(e);
  }

  if (normStream === "humanities") {
    return /\barts\b|humanities|social sciences|psychology|history/.test(e);
  }

  if (normStream === "vocational") {
    return /\biti\b|polytechnic|vocational/.test(e);
  }

  return e.includes(normStream);
}

/**
 * Checks whether a career offers genuine post-Class 10 direct ITI / Polytechnic / apprentice entry.
 * @param {Object} class10Data
 * @param {Object} [class12Data]
 * @returns {boolean}
 */
function offersDirectPost10VocationalEntry(class10Data = {}, class12Data = {}) {
  const streamText = extractPathwayTextList(class10Data.streamChoices).join(" ").toLowerCase();
  const nextStageText = String(class10Data.nextStage || "").toLowerCase();
  const c12StreamsText = extractPathwayTextList(class12Data.relevantStreams).join(" ").toLowerCase();
  return (
    /\biti\b|industrial training institute|polytechnic|vocational apprentice|\bncvt\b/.test(streamText) ||
    /^\s*iti\b|industrial training institute|^\s*3-year polytechnic/.test(nextStageText) ||
    /\biti pass\b|\b10th \+\s*2-year iti\b/.test(c12StreamsText)
  );
}

const STRICT_COLLEGE_LICENSURE_PATTERNS = [
  { key: "mbbs", regex: /\bmbbs\b/ },
  { key: "bds", regex: /\bbds\b|dental surgery/ },
  { key: "nursing", regex: /\bnursing\b/ },
  { key: "pharmacy", regex: /b\.pharm|pharm\.d|\bpharmacy\b|\bpharmacology\b/ },
  { key: "physiotherapy", regex: /\bbpt\b|\bmpt\b|physiotherapy/ },
  { key: "mlt", regex: /\bbmlt\b|medical laboratory|\bmlt\b/ },
  { key: "veterinary", regex: /b\.v\.sc|m\.v\.sc|veterinary/ },
  { key: "architecture", regex: /\bb\.arch\b|\bm\.arch\b/ },
  { key: "judiciary", regex: /b\.a\. ll\.b \/ ll\.b \(mandatory|judicial/ }
];

const COLLEGE_BRANCH_GROUPS = [
  {
    key: "cs_it",
    studentRegex: /(?:^|[^a-z])(cse|cs|bca|mca)(?=[^a-z]|$)|computer science|computer eng|information technology|software|data science|artificial intelligence|cyber\s*security|informatics/,
    careerRegex: /(?:^|[^a-z])(cse|bca|mca|it|ai\/ds)(?=[^a-z]|$)|computer science|information technology|software engineering|cyber\s*security|information security|cloud computing|data science|data engineering|artificial intelligence|computer engineering/
  },
  {
    key: "mechanical_auto",
    studentRegex: /mechanical|automobile|automotive|mechatronics|manufacturing|production engineering|industrial engineering|tool engineering|metallurgy/,
    careerRegex: /mechanical|automobile|automotive|mechatronics|manufacturing|production engineering|metallurgy|machinist|turner|motor vehicle|tool engineering/
  },
  {
    key: "electrical_ece",
    studentRegex: /electrical|(?:^|[^a-z])ece(?=[^a-z]|$)|electronics|telecommunication|instrumentation|renewable energy/,
    careerRegex: /electrical|(?:^|[^a-z])ece(?=[^a-z]|$)|electronics|telecommunication|wireless|optical networks|power systems|power electronics|electrician|wireman|renewable energy/
  },
  {
    key: "civil",
    studentRegex: /civil engineering|civil|structural engineering|geotechnical/,
    careerRegex: /civil engineering|structural engineering|geotechnical/
  },
  {
    key: "chemical",
    studentRegex: /chemical engineering|process engineering/,
    careerRegex: /chemical engineering|process systems/
  },
  {
    key: "aerospace",
    studentRegex: /aerospace|aeronautical/,
    careerRegex: /aerospace|aeronautical/
  },
  {
    key: "aviation_marine",
    studentRegex: /aviation|pilot|nautical|marine/,
    careerRegex: /aviation|commercial pilot|nautical science/
  },
  {
    key: "agri_horti_forest_fish",
    studentRegex: /agriculture|agronomy|horticulture|forestry|fisheries|b\.f\.sc|soil science/,
    careerRegex: /agriculture|agronomy|horticulture|forestry|fisheries|b\.f\.sc|soil science|plant breeding/
  },
  {
    key: "biotech_food_env_forensic",
    studentRegex: /biotech|biology|life science|microbiology|biochemistry|food tech|dairy tech|environmental science|forensic|nutrition|dietetics/,
    careerRegex: /biotechnology|molecular biology|food technology|dairy technology|environmental science|forensic science|nutrition & dietetics/
  },
  {
    key: "science_phys_math_stats",
    studentRegex: /physics|mathematics|statistics|actuarial/,
    careerRegex: /physics|applied physics|mathematics|statistics|actuarial science|\bb\.stat\b/
  },
  {
    key: "commerce_accounting_fin",
    studentRegex: /b\.com|m\.com|commerce|chartered account|icai|company secretar|icsi|actuarial|finance|accounting|accountancy/,
    careerRegex: /b\.com|m\.com|chartered accountancy|icai|company secretaryship|icsi|banking & finance|finance|actuarial/
  },
  {
    key: "business_bba",
    studentRegex: /\bbba\b|business administration|marketing|human resources|supply chain|logistics/,
    careerRegex: /\bbba\b|business administration|marketing|human resources|supply chain|logistics|materials management/
  },
  {
    key: "business_mba",
    studentRegex: /\bmba\b|master of business/,
    careerRegex: /\bmba\b|master of business/
  },
  {
    key: "hospitality_tourism_event",
    studentRegex: /\bbhm\b|hospitality|hotel|culinary|tourism|travel|event management/,
    careerRegex: /\bbhm\b|hospitality|hotel|culinary|tourism|travel|event management/
  },
  {
    key: "history_arts_policy",
    studentRegex: /\bhistory\b|historical studies|public policy|political science|international relations/,
    careerRegex: /\bhistory\b|historical studies|public policy|public administration|governance/
  },
  {
    key: "psychology_counseling_sw",
    studentRegex: /psychology|counseling|social work|\bmsw\b/,
    careerRegex: /psychology|counseling|social work|\bmsw\b|special education/
  },
  {
    key: "media_journalism_eng",
    studentRegex: /journalism|mass comm|english|literature|communications|creative writing|film|sound recording|audio engineering/,
    careerRegex: /journalism|mass communication|english|communications|film making|direction & screenplay|sound recording|audio engineering/
  },
  {
    key: "design_fine_arts",
    studentRegex: /b\.des|m\.des|bfa|fine arts|graphic design|communication design|fashion design|interior design|animation/,
    careerRegex: /b\.des|m\.des|bfa|applied art|graphic|communication design|fashion design|interior design|animation/
  },
  {
    key: "education_library",
    studentRegex: /b\.ed|m\.ed|teaching|education|library|b\.lib|m\.lib/,
    careerRegex: /b\.ed|m\.ed|education|library|b\.lib|m\.lib/
  },
  {
    key: "law",
    studentRegex: /ll\.b|ll\.m|\blaw\b|legal/,
    careerRegex: /ll\.b|ll\.m|master of laws|corporate & commercial law/
  },
  ...STRICT_COLLEGE_LICENSURE_PATTERNS.map((item) => ({
    key: `lic_${item.key}`,
    studentRegex: item.regex,
    careerRegex: item.regex
  }))
];

/**
 * Evaluates whether a College student's degree & discipline aligns with a career's target degrees,
 * or whether the career is open to graduates from any discipline.
 *
 * @param {string} studentStream
 * @param {Object} career
 * @returns {{ isOpenToAnyGraduate: boolean, isDirectMatch: boolean, hasStatutoryGap: boolean }}
 */
function evaluateCollegeEligibility(studentStream, career) {
  const college = career.educationPathways?.college || {};
  const class12 = career.educationPathways?.class12 || {};
  const degreeList = extractPathwayTextList(college.relevantDegrees);
  const examNames = (class12.entranceExaminations || []).map((e) =>
    (typeof e === "string" ? e : e?.name || "").toLowerCase()
  );

  // Match strictly against relevantDegrees text (not specializations) to prevent false noun collisions
  const degText = degreeList.join(" ; ").toLowerCase();
  const studentDeg = (studentStream || "").toLowerCase().trim();

  const openByDegreeWording =
    /any discipline|any field|any stream|any graduation|graduation in any|graduate from a recognized|b\.a\. \/ b\.sc \/ b\.com|b\.tech \/ b\.sc \/ b\.a\. \/ b\.com|b\.tech \/ b\.com \/ b\.a\./.test(
      degText
    );
  const hasStrictStemOrMedicalConstraint =
    /physic|mathematics|mbbs|bds|veterinary|b\.v\.sc|b\.arch mandatory|nursing|b\.pharm|\bbpt\b|engineering/.test(
      `${degText} ${extractPathwayTextList(class12.relevantStreams).join(" ").toLowerCase()}`
    ) && !openByDegreeWording;
  const openByGraduateExam =
    !hasStrictStemOrMedicalConstraint &&
    examNames.some(
      (ex) =>
        ex.includes("upsc civil") ||
        ex.includes("ssc cgl") ||
        ex.includes("state public service") ||
        ex.includes("sbi po") ||
        ex.includes("ibps po") ||
        ex.includes("rbi grade b") ||
        ex.includes("clat") ||
        ex.includes("ailet") ||
        /\bcat\b/.test(ex)
    );

  const isOpenToAnyGraduate = openByDegreeWording || openByGraduateExam;

  if (!studentDeg) {
    return { isOpenToAnyGraduate, isDirectMatch: false, hasStatutoryGap: false };
  }

  const isDiplomaOrITI = /\bdiploma\b|\biti\b|\bntc\b|polytechnic/.test(studentDeg);
  const matchedStudentBranches = COLLEGE_BRANCH_GROUPS.filter((g) => g.studentRegex.test(studentDeg));
  let isDirectMatch = false;

  if (matchedStudentBranches.length > 0) {
    isDirectMatch =
      matchedStudentBranches.some((g) => g.careerRegex.test(degText)) ||
      (!isDiplomaOrITI && /b\.tech|b\.e\./.test(studentDeg) && degText.includes("any engineering discipline"));
  } else {
    // Generic degree prefix matching when student did not specify a branch
    isDirectMatch =
      (/\bb\.tech\b|\bb\.e\./.test(studentDeg) && /\bb\.tech\b|\bb\.e\./.test(degText)) ||
      (/\bm\.tech\b/.test(studentDeg) && /\bm\.tech\b/.test(degText)) ||
      (/\bb\.com\b/.test(studentDeg) && (/\bb\.com\b/.test(degText) || degText.includes("commerce"))) ||
      (/\bbba\b/.test(studentDeg) && /\bbba\b/.test(degText)) ||
      (/\bmba\b/.test(studentDeg) && /\bmba\b/.test(degText)) ||
      (/\bbca\b|\bmca\b/.test(studentDeg) && /\bbca\b|\bmca\b/.test(degText)) ||
      (/\bb\.sc\b|\bbsc\b/.test(studentDeg) && /\bb\.sc\b|\bbsc\b/.test(degText)) ||
      (/(?:^|[^a-z])b\.a\.?(?=[^a-z]|$)|(?:^|[^a-z])ba(?=[^a-z]|$)/.test(studentDeg) &&
        /(?:^|[^a-z])b\.a\.?(?=[^a-z]|$)/.test(degText)) ||
      degText.includes(studentDeg);
  }

  // Do not mark a Diploma/ITI student as directly matching full B.Tech/MBBS roles unless degText lists undergrad Diploma/ITI/NTC (excluding PG Diploma)
  if (isDiplomaOrITI && !/(?<!post\s*graduate\s*)(?<!postgraduate\s*)(?<!pg\s*)(?:\bdiploma\b|\biti\b|\bntc\b|national trade)/.test(degText)) {
    isDirectMatch = false;
  }

  // Strictly enforce non-substitutable licensure roles (MBBS, BDS, Nursing, Pharmacy, BPT, MLT, B.V.Sc, B.Arch, Judiciary)
  const careerLicensure = STRICT_COLLEGE_LICENSURE_PATTERNS.find((p) => p.regex.test(degText));
  let hasStatutoryGap = false;
  if (careerLicensure && !isDirectMatch && !isOpenToAnyGraduate) {
    // Allow CS/ECE/related grad only if not strict medical/vet/arch/law; otherwise medical/vet/arch/law licensure requires dedicated degree
    hasStatutoryGap = true;
  }

  return { isOpenToAnyGraduate, isDirectMatch, hasStatutoryGap };
}

/**
 * Classifies an occupation's educational pathway compatibility for a student into one of
 * the 5 approved discrete categorical states.
 * Does NOT blend numeric penalties into interest scores.
 *
 * @param {string} studentStage "Class 10" | "Class 12" | "College"
 * @param {string} studentStream e.g. "Science (PCM)", "Commerce", "B.Tech CSE"
 * @param {Object} career Career document from knowledge base
 * @returns {Object} Factual pathway evaluation object
 */
export function classifyCareerPathway(studentStage, studentStream, career) {
  if (!career || !career.educationPathways) {
    return {
      status: PATHWAY_STATES.VERIFICATION_REQUIRED,
      label: "Verification Required",
      evidence: "Career record lacks structured educational pathway data.",
      entranceExaminations: [],
      targetDegrees: [],
      guidanceNote: ""
    };
  }

  const ep = career.educationPathways;
  const entranceExams = ep?.class12?.entranceExaminations || [];
  const class12Streams = ep?.class12?.relevantStreams || [];
  const collegeDegrees = ep?.college?.relevantDegrees || [];
  const topRequiredSkills = extractTopCareerSkills(career.skillsAndKnowledge);
  const entryRoles = (career.careerInfo?.progressionPaths || []).slice(0, 3);

  // 1. Check for provisional knowledge-base status
  if (career.overallVerificationStatus === "pending_review") {
    return {
      status: PATHWAY_STATES.VERIFICATION_REQUIRED,
      label: "Verification Required (Provisional)",
      evidence:
        "Career pathway data is pending formal regulatory verification; guidance is provisional.",
      entranceExaminations: entranceExams,
      targetDegrees: collegeDegrees,
      guidanceNote:
        ep?.[studentStage === "Class 10" ? "class10" : studentStage === "College" ? "college" : "class12"]
          ?.guidanceNotes || "",
      recommendedStreams:
        studentStage === "Class 10"
          ? extractPathwayTextList(ep?.class10?.streamChoices)
          : extractPathwayTextList(class12Streams),
      relevantSubjects: extractPathwayTextList(ep?.class10?.relevantSchoolSubjects),
      nextStage: ep?.class10?.nextStage || "",
      undergraduatePathways: extractPathwayTextList(ep?.class12?.undergraduatePathways),
      alternativePathways: extractPathwayTextList(ep?.class12?.alternativePathways),
      specializations: extractPathwayTextList(ep?.college?.specializations),
      postgraduateOptions: extractPathwayTextList(ep?.college?.postgraduateOptions),
      certifications: extractPathwayTextList(ep?.college?.certifications),
      professionalQualifications: extractPathwayTextList(ep?.college?.professionalQualifications),
      topSkills: topRequiredSkills,
      entryRoles
    };
  }

  const normStream = normalizeStreamText(studentStream);

  // 2. Stage-Specific Pathway Logic

  // -------------------------
  // STAGE A: CLASS 10 STUDENTS
  // -------------------------
  if (studentStage === "Class 10") {
    const class10Data = ep.class10 || {};
    const streamChoices = extractPathwayTextList(class10Data.streamChoices);
    const schoolSubjects = extractPathwayTextList(class10Data.relevantSchoolSubjects);
    const altPathways = extractPathwayTextList(ep?.class12?.alternativePathways);
    const nextStage = class10Data.nextStage || "";
    const guidance = class10Data.guidanceNotes || nextStage || "";
    const directVocational = offersDirectPost10VocationalEntry(class10Data, ep.class12);

    const streamNote = streamChoices.length > 0 ? streamChoices.join(", ") : "Any recognized stream";
    const subjectNote =
      schoolSubjects.length > 0 ? ` Focus school subjects: ${schoolSubjects.join(", ")}.` : "";
    const nextStageNote = nextStage ? ` Next step after Class 10: ${nextStage}.` : "";

    if (directVocational) {
      return {
        status: PATHWAY_STATES.ELIGIBLE_DIRECT,
        label: "Eligible for Vocational Entry",
        evidence: `Class 10 foundation stage. Career offers post-Class 10 ITI or polytechnic vocational entry (${streamNote}).${subjectNote}`,
        entranceExaminations: entranceExams,
        targetDegrees: collegeDegrees,
        recommendedStreams: streamChoices,
        relevantSubjects: schoolSubjects,
        nextStage,
        alternativePathways: altPathways,
        guidanceNote: guidance
      };
    }

    return {
      status: PATHWAY_STATES.PATHWAY_COMPATIBLE,
      label: "Stream Selection Stage",
      evidence: `Class 10 foundation stage. Key stream choices for Class 11: ${streamNote}.${nextStageNote}${subjectNote}`,
      entranceExaminations: entranceExams,
      targetDegrees: collegeDegrees,
      recommendedStreams: streamChoices,
      relevantSubjects: schoolSubjects,
      nextStage,
      alternativePathways: altPathways,
      guidanceNote: guidance
    };
  }

  // -------------------------
  // STAGE B: CLASS 12 STUDENTS
  // -------------------------
  if (studentStage === "Class 12") {
    const class12Guidance = ep?.class12?.guidanceNotes || "";
    const ugPathways = extractPathwayTextList(ep?.class12?.undergraduatePathways);
    const altPathways = extractPathwayTextList(ep?.class12?.alternativePathways);
    const reqStreamsList = extractPathwayTextList(class12Streams);
    const isOpenToAll = isOpenAcrossStreams(class12Streams, entranceExams);
    const examCaveat =
      "Entrance exams, subject rules, and minimum cutoffs vary by university, course, and regulatory body.";

    // A. Open-stream pathways (explicitly "Any stream" or spans Science/Commerce/Humanities)
    if (isOpenToAll) {
      return {
        status: PATHWAY_STATES.EXAM_GATED,
        label: "Open Across Streams (Exam-Gated)",
        evidence:
          "Undergraduate degree programs or career entrance open across Class 12 streams via competitive entrance criteria (requirements vary by institution).",
        entranceExaminations: entranceExams,
        targetDegrees: collegeDegrees,
        recommendedStreams: reqStreamsList,
        undergraduatePathways: ugPathways,
        alternativePathways: altPathways,
        caveat: examCaveat,
        guidanceNote: class12Guidance
      };
    }

    // B. If student has not specified stream
    if (!normStream || normStream === "not_specified") {
      return {
        status: PATHWAY_STATES.VERIFICATION_REQUIRED,
        label: "Stream Unspecified",
        evidence:
          "Please specify your Class 12 stream (e.g. Science PCM, Science PCB, Commerce, Arts) to verify degree and entrance exam eligibility.",
        entranceExaminations: entranceExams,
        targetDegrees: collegeDegrees,
        recommendedStreams: reqStreamsList,
        undergraduatePathways: ugPathways,
        alternativePathways: altPathways,
        caveat: examCaveat,
        guidanceNote: class12Guidance
      };
    }

    // C. Accurate per-entry subject / stream compatibility
    const isCompatible = reqStreamsList.some((entry) => matchesClass12StreamEntry(normStream, entry));

    if (isCompatible) {
      const requiredStr = reqStreamsList.join(", ");
      const hasConditionalSubjNote = /with mathematics|with informatics|minimum|english|preferred/.test(
        requiredStr.toLowerCase()
      );
      return {
        status: PATHWAY_STATES.PATHWAY_COMPATIBLE,
        label: "Pathway-Compatible (Degree Required)",
        evidence: hasConditionalSubjNote
          ? `Your Class 12 ${studentStream} stream aligns with pathway eligibility (verify listed conditions: ${requiredStr}).`
          : `Your Class 12 ${studentStream} stream fulfills mandatory eligibility prerequisites for required undergraduate programs.`,
        entranceExaminations: entranceExams,
        targetDegrees: collegeDegrees,
        recommendedStreams: reqStreamsList,
        undergraduatePathways: ugPathways,
        alternativePathways: altPathways,
        caveat: examCaveat,
        guidanceNote: class12Guidance
      };
    }

    // Prerequisite Gap
    const requiredStr = reqStreamsList.join(", ");

    return {
      status: PATHWAY_STATES.PREREQUISITE_GAP,
      label: "Prerequisite Gap",
      evidence: `Statutory prerequisite requires: ${requiredStr}. Your current stream (${studentStream}) requires a bridge qualification or stream transition.`,
      entranceExaminations: entranceExams,
      targetDegrees: collegeDegrees,
      recommendedStreams: reqStreamsList,
      undergraduatePathways: ugPathways,
      alternativePathways: altPathways,
      caveat: examCaveat,
      guidanceNote: class12Guidance
    };
  }

  // -------------------------
  // STAGE C: COLLEGE STUDENTS
  // -------------------------
  if (studentStage === "College") {
    const collegeGuidance = ep?.college?.guidanceNotes || "";
    const certifications = extractPathwayTextList(ep?.college?.certifications);
    const specializations = extractPathwayTextList(ep?.college?.specializations);
    const postgraduateOptions = extractPathwayTextList(ep?.college?.postgraduateOptions);
    const professionalQualifications = extractPathwayTextList(ep?.college?.professionalQualifications);
    const { isOpenToAnyGraduate, isDirectMatch, hasStatutoryGap } = evaluateCollegeEligibility(
      studentStream,
      career
    );

    if (!studentStream) {
      return {
        status: PATHWAY_STATES.VERIFICATION_REQUIRED,
        label: "Degree Unspecified",
        evidence:
          "Please specify your college degree and major (e.g. B.Tech CSE, B.Com, BA History, MBBS) to verify direct occupational alignment.",
        entranceExaminations: entranceExams,
        targetDegrees: collegeDegrees,
        specializations,
        postgraduateOptions,
        certifications,
        professionalQualifications,
        topSkills: topRequiredSkills,
        entryRoles,
        guidanceNote: collegeGuidance
      };
    }

    if (isDirectMatch) {
      return {
        status: PATHWAY_STATES.ELIGIBLE_DIRECT,
        label: "Eligible (Direct Degree Pathway)",
        evidence: `Your degree (${studentStream}) qualifies you directly for graduate entry roles in this occupation. Build practical projects, internships, and role-specific skills.`,
        entranceExaminations: entranceExams,
        targetDegrees: collegeDegrees,
        specializations,
        postgraduateOptions,
        certifications,
        professionalQualifications,
        topSkills: topRequiredSkills,
        entryRoles,
        guidanceNote: collegeGuidance
      };
    }

    if (isOpenToAnyGraduate) {
      return {
        status: PATHWAY_STATES.EXAM_GATED,
        label: "Open Across Degrees (Exam-Gated)",
        evidence:
          "Career recruitment or graduate entry is open to graduates across recognized disciplines via competitive selection or degree conversion.",
        entranceExaminations: entranceExams,
        targetDegrees: collegeDegrees,
        specializations,
        postgraduateOptions,
        certifications,
        professionalQualifications,
        topSkills: topRequiredSkills,
        entryRoles,
        guidanceNote: collegeGuidance
      };
    }

    const degreeNames = extractPathwayTextList(collegeDegrees).join(", ");

    if (hasStatutoryGap) {
      return {
        status: PATHWAY_STATES.PREREQUISITE_GAP,
        label: "Prerequisite Gap (Degree Mismatch)",
        evidence: `Statutory professional entry requires: ${degreeNames}. Your current degree (${studentStream}) cannot bridge into this licensure role via short certification alone.`,
        entranceExaminations: entranceExams,
        targetDegrees: collegeDegrees,
        specializations,
        postgraduateOptions,
        certifications,
        professionalQualifications,
        topSkills: topRequiredSkills,
        entryRoles,
        guidanceNote: collegeGuidance
      };
    }

    return {
      status: PATHWAY_STATES.PATHWAY_COMPATIBLE,
      label: "Related Qualification Pathway",
      evidence: `Target degrees for this occupation: ${degreeNames}. Relevant postgraduate specializations or domain certifications may help transition from ${studentStream}.`,
      entranceExaminations: entranceExams,
      targetDegrees: collegeDegrees,
      specializations,
      postgraduateOptions,
      certifications,
      professionalQualifications,
      topSkills: topRequiredSkills,
      entryRoles,
      guidanceNote: collegeGuidance
    };
  }

  // Fallback for unknown stage
  return {
    status: PATHWAY_STATES.VERIFICATION_REQUIRED,
    label: "Verification Required",
    evidence: "Unable to evaluate pathway: unrecognized student education level.",
    entranceExaminations: entranceExams,
    targetDegrees: collegeDegrees,
    guidanceNote: ""
  };
}

// 4. Pure Helper Functions: Skill Overlap & Domain Preferences

/**
 * Calculates coverage-based skill alignment between student declared skills
 * and career requirements. Jaccard is retained as supplementary diagnostics.
 *
 * If no skills are supplied by the student, score is explicitly null (unmeasured).
 *
 * @param {string[]} declaredSkills Persisted College skills or request preview skills
 * @param {Object} skillsAndKnowledge Career skills object from knowledge base
 * @returns {Object} Skill overlap evaluation object
 */
export function calculateSkillOverlap(declaredSkills, skillsAndKnowledge) {
  if (!declaredSkills || !Array.isArray(declaredSkills) || declaredSkills.length === 0) {
    return {
      score: null,
      isAvailable: false,
      method: "unmeasured",
      matchedSkills: [],
      missingSkills: [],
      jaccardIndex: null
    };
  }

  if (!skillsAndKnowledge || typeof skillsAndKnowledge !== "object") {
    return {
      score: null,
      isAvailable: false,
      method: "unmeasured",
      matchedSkills: [],
      missingSkills: [],
      jaccardIndex: null,
      reason: "Career skill requirements are unavailable."
    };
  }

  // Consolidate career skill pool
  const careerSkillsPool = [
    ...(skillsAndKnowledge.technicalSkills || []),
    ...(skillsAndKnowledge.toolsAndTechnology || []),
    ...(skillsAndKnowledge.knowledgeAreas || []),
    ...(skillsAndKnowledge.softSkills || [])
  ]
    .map((s) => (typeof s === "string" ? s.toLowerCase().trim() : ""))
    .filter(Boolean);

  const normalizedStudentSkills = [...new Set(declaredSkills
    .filter((s) => typeof s === "string" && s.trim().length > 0)
    .map((s) => s.toLowerCase().trim()))];

  if (normalizedStudentSkills.length === 0 || careerSkillsPool.length === 0) {
    return {
      score: null,
      isAvailable: false,
      method: "unmeasured",
      matchedSkills: [],
      missingSkills: [],
      jaccardIndex: null,
      reason:
        careerSkillsPool.length === 0
          ? "Career skill requirements are unavailable."
          : "No usable declared skills were supplied."
    };
  }

  const matched = [];
  const missing = [];

  for (const skill of normalizedStudentSkills) {
    const isPresent = careerSkillsPool.some(
      (cs) => cs.includes(skill) || skill.includes(cs)
    );
    if (isPresent) {
      matched.push(skill);
    } else {
      missing.push(skill);
    }
  }

  // Jaccard similarity = |StudentSkills \cap CareerSkills| / |StudentSkills \cup CareerSkills|
  const unionSize = new Set([...normalizedStudentSkills, ...careerSkillsPool]).size;
  const jaccard = unionSize > 0 ? matched.length / unionSize : 0;

  // Student coverage score: Percentage of student's declared skills applicable to this career
  const coverageScore = (matched.length / normalizedStudentSkills.length) * 100;

  return {
    score: Math.round(coverageScore * 10) / 10,
    isAvailable: true,
    method: "jaccard_coverage",
    jaccardIndex: Math.round(jaccard * 1000) / 1000,
    matchedSkills: matched,
    missingSkills: missing,
    declaredCount: normalizedStudentSkills.length,
    careerPoolSize: careerSkillsPool.length
  };
}

/**
 * Evaluates student target domain preference alignment.
 *
 * @param {string|null|undefined} targetDomain Student preferred career domain
 * @param {string} careerDomain Career domain from knowledge base
 * @returns {Object} Domain alignment object
 */
export function evaluateDomainPreference(targetDomain, careerDomain) {
  if (!targetDomain || typeof targetDomain !== "string" || targetDomain.trim() === "") {
    return {
      isMatch: null,
      status: "not_provided",
      label: "Preference Unspecified"
    };
  }

  const isMatch = targetDomain.trim().toLowerCase() === String(careerDomain).trim().toLowerCase();
  return {
    isMatch,
    status: isMatch ? "match" : "cross_domain",
    label: isMatch ? "Target Domain Match" : "Cross-Domain Career Option"
  };
}

// 5. Pure Helper Functions: Factual Explanation Generation

/**
 * Deterministically generates structured, factual explanations derived from database records.
 *
 * @param {string} studentStage
 * @param {string} studentStream
 * @param {Object} career
 * @param {Object} interestResult
 * @param {Object} pathwayResult
 * @param {Object} skillResult
 * @param {Object} domainResult
 * @returns {Object} Structured explanation object
 */
export function generateCareerExplanation(
  studentStage,
  studentStream,
  career,
  interestResult,
  pathwayResult,
  skillResult,
  domainResult,
  academicAlignmentResult = null
) {
  const matchFactors = [];

  // 1. Interest Factor
  if (interestResult.isAvailable && interestResult.score !== null) {
    let strength = "moderate";
    if (interestResult.score >= 85) strength = "high";
    else if (interestResult.score < 60) strength = "developing";

    matchFactors.push({
      factor: "interest_alignment",
      strength,
      summary: `Standardized interest congruence of ${interestResult.score}/100 based on your Mini-IP profile shape (${interestResult.method} alignment).`
    });
  } else if (interestResult.isSpecialCadre) {
    matchFactors.push({
      factor: "specialized_cadre_notice",
      strength: "not_applicable",
      summary: "Specialized Indian public/defence service cadre; recruitment is governed by competitive examination rather than psychometric RIASEC matching."
    });
  } else {
    matchFactors.push({
      factor: "interest_unmeasured",
      strength: "not_applicable",
      summary: "Complete the 30-question RIASEC assessment to calculate personalized vocational interest alignment."
    });
  }

  // 2. Educational Pathway Factor
  matchFactors.push({
    factor: "educational_pathway",
    eligibilityStatus: pathwayResult.status,
    statusLabel: pathwayResult.label,
    summary: pathwayResult.evidence
  });

  // 3. Entrance Examination Factor
  const exams = pathwayResult.entranceExaminations || [];
  if (exams.length > 0) {
    matchFactors.push({
      factor: "entrance_milestones",
      exams: exams.map((e) => (typeof e === "string" ? e : e.name || "")).filter(Boolean),
      summary: `Target entrance examinations: ${exams.map((e) => (typeof e === "string" ? e : e.name || "")).filter(Boolean).join(", ")}.`
    });
  }

  // 4. Skill Overlap Factor (if measured)
  if (skillResult.isAvailable && skillResult.score !== null) {
    matchFactors.push({
      factor: "skill_alignment",
      score: skillResult.score,
      summary: `${skillResult.matchedSkills.length} of your ${skillResult.declaredCount} declared skills directly align with requirements: ${skillResult.matchedSkills.join(", ")}.`
    });
  }

  // 5. Academic Subject Alignment Factor (if measured)
  if (
    academicAlignmentResult &&
    academicAlignmentResult.hasData &&
    academicAlignmentResult.status !== "not_applicable" &&
    academicAlignmentResult.status !== "unmeasured"
  ) {
    matchFactors.push({
      factor: "academic_alignment",
      status: academicAlignmentResult.status,
      statusLabel: academicAlignmentResult.statusLabel,
      badgeColor: academicAlignmentResult.badgeColor,
      summary: academicAlignmentResult.explanation,
      matchedSubjects: academicAlignmentResult.matchedSubjects || [],
      strongSubjects: academicAlignmentResult.strongSubjects || [],
      developmentalSubjects: academicAlignmentResult.developmentalSubjects || []
    });
  }

  // Headline synthesis
  let headline = `${career.occupationTitle} — ${pathwayResult.label}`;
  if (interestResult.isAvailable && interestResult.score >= 85) {
    headline = `Strong Vocational Alignment: ${career.occupationTitle}`;
  } else if (interestResult.isSpecialCadre) {
    headline = `Specialized Indian Cadre: ${career.occupationTitle}`;
  }

  return {
    headline,
    matchFactors,
    guidanceNote: pathwayResult.guidanceNote || career.shortDescription || "",
    isSpecialCadre: interestResult.isSpecialCadre,
    prerequisiteWarnings: career.prerequisites || null
  };
}

// 6. Recommendation Tier Partitioning & Candidate Ranking

/**
 * Partitions evaluated career candidates into operational tiers following Paradigm A.
 *
 * @param {Array<Object>} evaluatedCareers
 * @returns {Object} Partitioned tiers object
 */
export function partitionCareers(evaluatedCareers) {
  const pathwayCompatible = [];
  const examGated = [];
  const prerequisiteGap = [];
  const specializedIndianCadres = [];

  for (const item of evaluatedCareers) {
    if (item.isSpecialCadre) {
      specializedIndianCadres.push(item);
    } else if (
      item.pathway.status === PATHWAY_STATES.ELIGIBLE_DIRECT ||
      item.pathway.status === PATHWAY_STATES.PATHWAY_COMPATIBLE
    ) {
      pathwayCompatible.push(item);
    } else if (item.pathway.status === PATHWAY_STATES.EXAM_GATED) {
      examGated.push(item);
    } else {
      prerequisiteGap.push(item);
    }
  }

  // Sort each tier deterministically
  const sortByInterest = (a, b) => {
    const scoreA = a.interest.score ?? -1;
    const scoreB = b.interest.score ?? -1;
    if (scoreB !== scoreA) return scoreB - scoreA;
    return a.occupationTitle.localeCompare(b.occupationTitle);
  };

  pathwayCompatible.sort(sortByInterest);
  examGated.sort(sortByInterest);
  prerequisiteGap.sort(sortByInterest);

  // Sort specialized Indian cadres by domain match first, then alphabetical title
  specializedIndianCadres.sort((a, b) => {
    const matchA = a.domainPreference.isMatch === true ? 1 : 0;
    const matchB = b.domainPreference.isMatch === true ? 1 : 0;
    if (matchB !== matchA) return matchB - matchA;
    return a.occupationTitle.localeCompare(b.occupationTitle);
  });

  return {
    pathwayCompatible,
    examGated,
    prerequisiteGap,
    specializedIndianCadres
  };
}

/**
 * Default maximum number of ranked career recommendations surfaced in the Top N list.
 */
export const DEFAULT_TOP_RECOMMENDATIONS_LIMIT = 10;

/**
 * Ordering priority among eligible Top-10 pathway states on equal interest scores.
 * Lower values rank ahead (direct/stream-compatible education ahead of exam-gated open stream).
 */
const TOP_ELIGIBLE_PATHWAY_PRIORITY = {
  eligible_direct_pathway: 0,
  pathway_compatible_education_required: 1,
  exam_gated_open_stream: 2
};

/**
 * Deterministic comparator for eligible career recommendations (`pathwayCompatible` + `examGated`).
 *
 * Task 8.1: Ranks by **hybrid composite score** descending (heuristicCompositeScore) as the
 * primary key, integrating RIASEC interest, academic alignment, skill coverage, and domain
 * preference.  Careers without a composite score (null — no RIASEC assessment) rank below all
 * scored careers, maintaining correct fallback behaviour.
 *
 * Tie-breaking order (when composite scores are equal or both null):
 *   1. Pathway readiness priority (eligible_direct > pathway_compatible > exam_gated)
 *   2. Explicit domain preference match
 *   3. Alphabetical by occupationTitle
 *
 * @param {object} a - First evaluated career object
 * @param {object} b - Second evaluated career object
 * @returns {number} Negative if `a` ranks ahead of `b`, positive if `b` ranks ahead of `a`
 */
export function compareEligibleCareersForRanking(a, b) {
  const aScore = a?.heuristicCompositeScore ?? null;
  const bScore = b?.heuristicCompositeScore ?? null;

  const aHasScore = aScore !== null && typeof aScore === "number";
  const bHasScore = bScore !== null && typeof bScore === "number";

  // Careers with a composite score rank above those without
  if (aHasScore !== bHasScore) {
    return aHasScore ? -1 : 1;
  }

  // Both have scores: sort descending
  if (aHasScore && bHasScore && aScore !== bScore) {
    return bScore - aScore;
  }

  // Tie-breaker 1: pathway readiness priority
  const priorityA = TOP_ELIGIBLE_PATHWAY_PRIORITY[a?.pathway?.status] ?? 99;
  const priorityB = TOP_ELIGIBLE_PATHWAY_PRIORITY[b?.pathway?.status] ?? 99;
  if (priorityA !== priorityB) {
    return priorityA - priorityB;
  }

  // Tie-breaker 2: explicit domain match
  const domainMatchA = Boolean(a?.domainPreference?.isMatch);
  const domainMatchB = Boolean(b?.domainPreference?.isMatch);
  if (domainMatchA !== domainMatchB) {
    return domainMatchA ? -1 : 1;
  }

  // Tie-breaker 3: alphabetical
  return (a?.occupationTitle || "").localeCompare(b?.occupationTitle || "");
}

/**
 * Selects the student's top-ranked N eligible career recommendations across pathway-compatible
 * and open-stream competitive exam pathways while excluding prerequisite-gap, provisional, and
 * un-scored statutory public-cadre entries.
 *
 * @param {object} tiers - Output of `partitionCareers`
 * @param {object} [options] - Optional selection filters (`limit`, `targetDomain`)
 * @returns {{ topRecommendations: object[], eligibleCount: number }} Ranked Top N list and total eligible count
 */
export function selectTopCareerRecommendations(tiers = {}, options = {}) {
  const { limit = DEFAULT_TOP_RECOMMENDATIONS_LIMIT, targetDomain = null } = options;

  const pathwayCompatible = Array.isArray(tiers.pathwayCompatible) ? tiers.pathwayCompatible : [];
  const examGated = Array.isArray(tiers.examGated) ? tiers.examGated : [];

  let eligiblePool = [...pathwayCompatible, ...examGated].filter(
    (career) =>
      career &&
      !career.isSpecialCadre &&
      Object.hasOwn(TOP_ELIGIBLE_PATHWAY_PRIORITY, career?.pathway?.status)
  );

  const normalizedDomain =
    typeof targetDomain === "string" && targetDomain.trim() && targetDomain.trim() !== "Not Specified"
      ? targetDomain.trim().toLowerCase()
      : null;

  if (normalizedDomain) {
    eligiblePool = eligiblePool.filter(
      (career) => (career.domain || "").trim().toLowerCase() === normalizedDomain
    );
  }

  const sortedPool = [...eligiblePool].sort(compareEligibleCareersForRanking);
  const effectiveLimit =
    limit === undefined || limit === null
      ? DEFAULT_TOP_RECOMMENDATIONS_LIMIT
      : Math.max(0, Math.floor(Number(limit) || 0));

  const topRecommendations = sortedPool.slice(0, effectiveLimit).map((career, index) => ({
    ...career,
    rank: index + 1
  }));

  return {
    topRecommendations,
    eligibleCount: sortedPool.length
  };
}

/**
 * Maps an academicAlignment status string to a numeric score in [0, 100].
 * Unmeasured / not-applicable statuses return null (signal excluded, weight redistributed).
 *
 * Approved score mapping (Task 8.1, 2026-11-26 — provisional, not scientifically validated):
 *   strong_alignment              → 90
 *   moderate_alignment            → 70
 *   developmental                 → 40  (< 60 % in matching subjects — noted, not a barrier)
 *   curriculum_matched_unscored / unmeasured / not_applicable → null
 *     (no scored academic signal; omitted and weight redistributed)
 *
 * @param {string|null|undefined} status
 * @returns {number|null}
 */
export function mapAcademicAlignmentScore(status) {
  switch (status) {
    case "strong_alignment": return 90;
    case "moderate_alignment": return 70;
    case "developmental": return 40;
    default: return null; // unmeasured, not_applicable, or missing
  }
}

/**
 * Computes the Hybrid Multi-Signal Composite Score used for ranking eligible careers.
 *
 * Signals (up to 4): RIASEC interest congruence, academic subject alignment,
 * declared-skill coverage, and domain preference.
 *
 * Missing-data policy: when a signal is unavailable its weight is excluded and the
 * remaining weights are renormalized proportionally so that absent data never
 * unfairly penalises a student. Scores are NEVER fabricated or set to zero.
 *
 * Returns null for Specialized Indian Cadres and for careers where the student has
 * no RIASEC assessment (they are ranked below all scored careers in the comparator).
 *
 * PROVISIONAL — weights are initial design choices, not scientifically validated.
 *
 * @param {Object} item    Evaluated career object
 * @param {Object} weights Stage-specific weights from HYBRID_STAGE_WEIGHTS
 * @returns {number|null}
 */
export function calculateHeuristicCompositeScore(item, weights) {
  const intScore = item?.interest?.score;
  if (item?.isSpecialCadre || !Number.isFinite(intScore)) {
    return null;
  }

  // ── Collect available signals ──────────────────────────────────────────────

  // A measured value of 0 is retained; null, undefined, and invalid values are omitted.
  const intWeight = Number.isFinite(weights?.interest) && weights.interest > 0
    ? weights.interest
    : 0;

  // Signal 2: Academic Subject Alignment
  const academicScore = mapAcademicAlignmentScore(item.academicAlignment?.status);
  const academicWeight = Number.isFinite(academicScore) && Number.isFinite(weights?.academic) && weights.academic > 0
    ? weights.academic
    : 0;

  // Signal 3: Declared-Skill Coverage
  // Class 10 skill weight is 0.00 by design; treat score as unavailable to prevent noise.
  const rawSkillScore = item.skills?.score;
  const skillWeight = Number.isFinite(rawSkillScore) && Number.isFinite(weights?.skills) && weights.skills > 0
    ? weights.skills
    : 0;

  // Signal 4: Domain Preference (soft signal)
  // Contributes only when student has explicitly provided a domain preference.
  // match=100, cross_domain=0, not_provided → omit (isMatch === null)
  const domainIsMatch = item.domainPreference?.isMatch;
  const prefScore = domainIsMatch === true ? 100 : domainIsMatch === false ? 0 : null;
  const prefWeight = Number.isFinite(prefScore) && Number.isFinite(weights?.preference) && weights.preference > 0
    ? weights.preference
    : 0;

  // ── Proportional renormalization ───────────────────────────────────────────
  // Sum only the weights of signals that have an actual value.
  const totalRawWeight = intWeight + academicWeight + skillWeight + prefWeight;

  if (totalRawWeight <= 0) {
    // Degenerate edge case: no weights available (e.g. all signals missing at once).
    // Fall back to raw interest score so ranking still works.
    return Math.round(intScore * 10) / 10;
  }

  // ── Composite score ────────────────────────────────────────────────────────
  const composite =
    (intWeight / totalRawWeight) * intScore +
    (academicWeight > 0 ? (academicWeight / totalRawWeight) * academicScore : 0) +
    (skillWeight > 0 ? (skillWeight / totalRawWeight) * rawSkillScore : 0) +
    (prefWeight > 0 ? (prefWeight / totalRawWeight) * prefScore : 0);

  return Math.round(composite * 10) / 10;
}

// 7. Core Main Recommendation Service Function

/**
 * Pure, deterministic service function that generates personalized career recommendations.
 * Evaluates student inputs against knowledge base careers and returns transparent, orthogonal outputs.
 *
 * @param {Object} params
 * @param {Object} params.student Student record or profile object (required)
 * @param {Object|null} [params.assessment=null] Latest completed RIASEC assessment or null
 * @param {Array<Object>} params.careers Array of 100 knowledge base career records (required)
 * @param {Object|null} [params.academicPrediction=null] Optional Saber Pro ML prediction object
 * @param {Object} [params.preferences={}] Optional user preferences
 * @param {string[]} [params.preferences.declaredSkills] Array of self-selected skills
 * @param {string} [params.preferences.targetDomain] Optional preferred career domain
 * @param {Object} [params.options={}] Advanced configuration options
 * @param {string} [params.options.interestMethod="pearson"] Matching method ("pearson" | "cosine" | "hybrid_60_40" | "euclidean")
 * @param {boolean} [params.options.includeCompositeScore=false] Whether to compute single-list heuristic score
 * @returns {Object} Complete personalized recommendation response object
 */
export function generateCareerRecommendations({
  student,
  assessment = null,
  careers,
  academicPrediction = null,
  preferences = {},
  options = {}
}) {
  if (!student || typeof student !== "object") {
    throw new Error("A valid student profile object is required.");
  }
  if (!Array.isArray(careers)) {
    throw new Error("A valid array of career records is required.");
  }

  const studentStage = student.educationLevel || "Class 10";
  const studentStream = student.courseOrStream || "";
  const declaredSkills = preferences.declaredSkills || [];
  const targetDomain = preferences.targetDomain || null;
  const interestMethod = options.interestMethod || "pearson";
  const includeCompositeScore = options.includeCompositeScore === true;
  const studentAcademicProfile =
    student.academicProfile !== undefined
      ? student.academicProfile
      : options.academicProfile !== undefined
        ? options.academicProfile
        : null;

  // Extract raw student scores if assessment is completed
  let rawStudentScores = null;
  if (assessment && assessment.status === "completed" && Array.isArray(assessment.scores)) {
    rawStudentScores = assessment.scores;
  }

  const stageWeights = HYBRID_STAGE_WEIGHTS[studentStage] || HYBRID_STAGE_WEIGHTS["Class 10"];

  // Evaluate all career candidates
  const evaluatedCareers = careers.map((career) => {
    // 1. RIASEC Interest Congruence
    const careerRiasecScores = career.riasec?.scores || null;
    const interest = calculateInterestCongruence(rawStudentScores, careerRiasecScores, {
      method: interestMethod
    });

    // 2. Pathway Eligibility Classification
    const pathway = classifyCareerPathway(studentStage, studentStream, career);

    // 3. Skill Alignment
    const skills = calculateSkillOverlap(declaredSkills, career.skillsAndKnowledge);

    // 4. Domain Preference
    const domainPreference = evaluateDomainPreference(targetDomain, career.domain);

    // 5. Academic Subject Alignment
    const academicAlignment = evaluateAcademicAlignment(studentAcademicProfile, career);

    // 6. Factual Explanation
    const explanation = generateCareerExplanation(
      studentStage,
      studentStream,
      career,
      interest,
      pathway,
      skills,
      domainPreference,
      academicAlignment
    );

    const evaluatedItem = {
      occupationId: career.occupationId,
      occupationTitle: career.occupationTitle,
      domain: career.domain,
      subDomain: career.subDomain,
      verificationStatus: career.overallVerificationStatus,
      isSpecialCadre: interest.isSpecialCadre,
      nco: {
        code: career.indianClassification?.ncoCode || null,
        title: career.indianClassification?.ncoTitle || null
      },
      onet: {
        code: career.riasec?.onetSocCode || null,
        title: career.riasec?.onetTitle || null,
        careerHollandCode: career.riasec?.riasecCode || null
      },
      interest: {
        score: interest.score,
        isAvailable: interest.isAvailable,
        method: interest.method,
        flatProfileNotice: interest.flatProfileNotice
      },
      pathway: {
        ...pathway,
        status: pathway.status,
        label: pathway.label,
        evidence: pathway.evidence,
        entranceExaminations: pathway.entranceExaminations,
        targetDegrees: pathway.targetDegrees,
        guidanceNote: pathway.guidanceNote
      },
      skills: {
        score: skills.score,
        isAvailable: skills.isAvailable,
        method: skills.method,
        reason: skills.reason || null,
        matchedCount: skills.matchedSkills ? skills.matchedSkills.length : 0,
        matchedSkills: skills.matchedSkills || []
      },
      academicAlignment,
      domainPreference,
      explanation
    };

    // Always compute the hybrid composite score — it is the primary ranking key (Task 8.1).
    // The legacy `includeCompositeScore` option is preserved for external callers but no
    // longer gates whether the score is calculated internally.
    evaluatedItem.heuristicCompositeScore = calculateHeuristicCompositeScore(evaluatedItem, stageWeights);

    return evaluatedItem;
  });

  // Partition into Tiered Architecture (Paradigm A)
  const tiers = partitionCareers(evaluatedCareers);
  const { topRecommendations, eligibleCount } = selectTopCareerRecommendations(tiers, {
    targetDomain
  });

  // Decoupled Academic ML Indicator (Phase 9)
  let academicIndicator = null;
  const predScore = academicPrediction?.predicted_score ?? academicPrediction?.predictedScore;
  if (academicPrediction && typeof academicPrediction === "object" && predScore !== undefined && predScore !== null) {
    academicIndicator = {
      isAvailable: true,
      predictedScore: predScore,
      scoreScale: academicPrediction.score_scale || academicPrediction.scoreScale || "0-300",
      modelName: academicPrediction.model_name || academicPrediction.modelName || "Saber Pro Ridge/XGBoost",
      developmentalInsight:
        "Academic readiness indicator benchmarked against standardized university exam aptitude. Independent developmental signal; not an Indian board GPA or career eligibility gatekeeper.",
      predictionNote: academicPrediction.prediction_note || academicPrediction.predictionNote || ""
    };
  } else {
    academicIndicator = {
      isAvailable: false,
      developmentalInsight: "Academic performance prediction not supplied."
    };
  }

  // Indian Student Academic Profile Summary
  const academicProfileSummary = studentAcademicProfile
    ? analyzeAcademicProfile(studentAcademicProfile)
    : { hasData: false, message: "No Indian Academic Profile on file." };

  return {
    studentSummary: {
      id: student.id || student._id ? String(student.id || student._id) : null,
      fullName: student.fullName || "Student",
      educationLevel: studentStage,
      courseOrStream: studentStream || "Not Specified",
      assessmentStatus: rawStudentScores ? "completed" : "not_completed",
      declaredSkillsCount: declaredSkills.length,
      targetDomain: targetDomain || "Not Specified",
      hasAcademicProfile: Boolean(
        studentAcademicProfile &&
        Array.isArray(studentAcademicProfile.subjects) &&
        studentAcademicProfile.subjects.length > 0
      )
    },
    topRecommendations,
    recommendationTiers: {
      pathwayCompatible: tiers.pathwayCompatible,
      examGated: tiers.examGated,
      prerequisiteGap: tiers.prerequisiteGap,
      specializedIndianCadres: tiers.specializedIndianCadres
    },
    academicIndicator,
    academicProfileSummary,
    metadata: {
      totalOccupationsEvaluated: careers.length,
      eligibleOccupationsCount: eligibleCount,
      topRecommendationsCount: topRecommendations.length,
      topRecommendationsLimit: DEFAULT_TOP_RECOMMENDATIONS_LIMIT,
      methodology: "Orthogonal Multi-Signal Architecture (Paradigm A: Tiered Pathway Partitioning)",
      interestMethodUsed: interestMethod,
      timestamp: new Date().toISOString()
    }
  };
}

/**
 * Creates an operational error with status code and optional details.
 * @param {string} message
 * @param {number} [statusCode=400]
 * @param {Object} [errors=null]
 * @returns {Error}
 */
function createServiceError(message, statusCode = 400, errors = null) {
  const error = new Error(message);
  error.statusCode = statusCode;
  if (errors) {
    error.errors = errors;
  }
  return error;
}

/**
 * Orchestrates personalized career recommendation retrieval for an authenticated student.
 * Retrieves student profile, latest completed RIASEC assessment, and career knowledge base from MongoDB,
 * validates domain and skill preferences, and passes them to the pure calculation engine.
 *
 * @param {string|mongoose.Types.ObjectId} studentId - Authenticated student ID
 * @param {Object} [options]
 * @param {string} [options.targetDomain] - Optional preferred career domain
 * @param {string[]} [options.declaredSkills] - Optional declared student skills
 * @param {Object|null} [options.academicPrediction] - Optional academic prediction data
 * @param {boolean} [options.allowIncomplete=false] - Whether to allow recommendations without completed RIASEC
 * @param {string} [options.scoringMethod] - Optional interest scoring algorithm
 * @param {Array<Object>} [options.careers] - Optional explicit career records (for testing or caching)
 * @returns {Promise<Object>} Recommendation result
 */
export async function getRecommendationsForStudent(studentId, options = {}) {
  if (!studentId || !mongoose.Types.ObjectId.isValid(studentId)) {
    throw createServiceError("Invalid or missing student identifier.", 400);
  }

  // 1. Retrieve student profile
  const student = await Student.findById(studentId).lean();
  if (!student) {
    throw createServiceError("Student profile not found.", 404);
  }

  // 2. Retrieve latest completed RIASEC assessment
  const completedAssessment = await RiasecAssessment.findOne({
    student: studentId,
    status: "completed"
  })
    .sort({ completedAt: -1, createdAt: -1 })
    .lean();

  if (!completedAssessment) {
    const inProgressAssessment = await RiasecAssessment.findOne({
      student: studentId,
      status: "in_progress"
    }).lean();

    const allowIncomplete = options.allowIncomplete === true;

    if (!allowIncomplete) {
      const message = inProgressAssessment
        ? "Your RIASEC assessment is in progress. Please complete and submit all 30 questions before requesting personalized career recommendations."
        : "No completed RIASEC assessment found. Please complete the 30-question RIASEC assessment to receive personalized career recommendations.";
      throw createServiceError(message, 422, {
        assessmentStatus: inProgressAssessment ? "in_progress" : "not_started"
      });
    }
  }

  // 3. Validate domain preference if provided
  let matchedDomain = undefined;
  if (
    options.targetDomain !== undefined &&
    options.targetDomain !== null &&
    String(options.targetDomain).trim() !== ""
  ) {
    const rawDomain = String(options.targetDomain).trim();
    matchedDomain = CAREER_DOMAINS.find(
      (d) => d.toLowerCase() === rawDomain.toLowerCase()
    );
    if (!matchedDomain) {
      throw createServiceError(
        `Invalid career domain: '${rawDomain}'. Must be one of the 11 defined CAREER_DOMAINS.`,
        400
      );
    }
  }

  // 4. Validate declared skills if provided
  let validSkills = undefined;
  if (options.declaredSkills !== undefined && options.declaredSkills !== null) {
    if (!Array.isArray(options.declaredSkills)) {
      throw createServiceError("declaredSkills must be an array of strings.", 400);
    }
    validSkills = options.declaredSkills
      .filter((s) => typeof s === "string" && s.trim().length > 0)
      .map((s) => s.trim());
  }

  // 5. Retrieve career records from MongoDB (or explicit options.careers)
  const careers = Array.isArray(options.careers)
    ? options.careers
    : await Career.find({}).lean();

  // 6. Build sanitized student profile for pure recommendation engine (zero sensitive fields)
  const studentProfile = {
    fullName: student.fullName,
    educationLevel: student.educationLevel,
    courseOrStream: student.courseOrStream || "",
    institutionName: student.institutionName || "",
    academicProfile:
      options.academicProfile !== undefined
        ? options.academicProfile
        : student.academicProfile || null
  };

  // 6a. Auto-load declared skills from persisted student profile (Task 8.1 — declared skills gap fix).
  //     College students' skills saved via /api/students/declared-skills are automatically forwarded
  //     to the recommendation engine without requiring the API caller to re-send them.
  //     If the caller explicitly provides options.declaredSkills, that takes precedence (allows
  //     preview/testing without modifying stored profile data).
  if (validSkills === undefined && student.educationLevel === "College") {
    const profileSkills = Array.isArray(student.declaredSkills) ? student.declaredSkills : [];
    validSkills = profileSkills
      .filter((s) => typeof s === "string" && s.trim().length > 0)
      .map((s) => s.trim());
  }

  // 7. Build assessment payload
  const assessmentPayload = completedAssessment
    ? {
      status: "completed",
      scores: completedAssessment.scores,
      completedAt: completedAssessment.completedAt
    }
    : null;

  // 8. Call pure calculation engine
  return generateCareerRecommendations({
    student: studentProfile,
    assessment: assessmentPayload,
    careers,
    preferences: {
      targetDomain: matchedDomain,
      declaredSkills: validSkills
    },
    academicPrediction: options.academicPrediction || null,
    options: {
      interestMethod: options.scoringMethod || "pearson"
    }
  });
}

export const careerRecommendationService = {
  RIASEC_DIMENSIONS,
  PATHWAY_STATES,
  HYBRID_STAGE_WEIGHTS,
  PROVISIONAL_STAGE_WEIGHTS,
  DEFAULT_TOP_RECOMMENDATIONS_LIMIT,
  normalizeStudentRiasec,
  calculateVectorMean,
  calculateStandardDeviation,
  calculatePearsonSimilarity,
  calculateCosineSimilarity,
  calculateStandardizedEuclideanSimilarity,
  calculateInterestCongruence,
  classifyCareerPathway,
  calculateSkillOverlap,
  evaluateDomainPreference,
  mapAcademicAlignmentScore,
  evaluateAcademicAlignment,
  generateCareerExplanation,
  partitionCareers,
  compareEligibleCareersForRanking,
  selectTopCareerRecommendations,
  calculateHeuristicCompositeScore,
  generateCareerRecommendations,
  getRecommendationsForStudent
};

export default careerRecommendationService;

