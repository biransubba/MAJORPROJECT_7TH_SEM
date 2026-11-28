/**
 * Academic Alignment Service
 *
 * Provides conservative subject normalization and deterministic comparison between
 * a student's self-reported Indian Academic Profile and career educational prerequisites.
 *
 * IMPORTANT SAFEGUARDS:
 * - Does not alter RIASEC scores or career tier rankings.
 * - Missing marks are NEVER treated as zero.
 * - Does not infer intelligence, general aptitude, or statutory eligibility from marks.
 * - Confidently equivalent aliases only; uncertain mappings are explicitly flagged.
 */

/**
 * Canonical dictionary mapping common Indian secondary/higher secondary subject aliases
 * to standardized canonical subject titles found in the Career Knowledge Base.
 */
export const CANONICAL_SUBJECTS = {
  // Mathematics & Quantitative
  MATHEMATICS: "Mathematics",
  STATISTICS: "Statistics",

  // Physical & Chemical Sciences
  PHYSICS: "Physics",
  CHEMISTRY: "Chemistry",

  // Biological Sciences
  BIOLOGY: "Biology",

  // Computer & Computing Disciplines (Distinguished conservatively)
  COMPUTER_SCIENCE: "Computer Science",
  COMPUTER_APPLICATIONS: "Computer Applications",
  INFORMATICS_PRACTICES: "Informatics Practices",
  INFORMATION_TECHNOLOGY: "Information Technology",

  // Commerce & Finance
  ACCOUNTANCY: "Accountancy",
  BUSINESS_STUDIES: "Business Studies",
  ECONOMICS: "Economics",

  // Humanities & Social Sciences
  HISTORY: "History",
  POLITICAL_SCIENCE: "Political Science",
  GEOGRAPHY: "Geography",
  PSYCHOLOGY: "Psychology",
  SOCIAL_SCIENCE: "Social Science",

  // Languages
  ENGLISH: "English",
  REGIONAL_LANGUAGE: "Regional Language",
  LANGUAGES: "Languages",

  // Arts, Design & Trades
  FINE_ARTS: "Fine Arts",
  VISUAL_ARTS: "Visual Arts",
  DRAWING: "Drawing",
  MUSIC: "Music",
  PHYSICAL_EDUCATION: "Physical Education",
  ENVIRONMENTAL_SCIENCE: "Environmental Science",
  HOME_SCIENCE: "Home Science",
  AGRICULTURE: "Agriculture",
  SCIENCE: "Science",
  TECHNICAL_TRADES: "Work Experience / Technical Trades"
};

/**
 * Confident alias lookup table.
 * Only map aliases when curriculum content is unequivocally equivalent.
 */
const CONFIDENT_ALIASES = {
  // Mathematics
  maths: CANONICAL_SUBJECTS.MATHEMATICS,
  math: CANONICAL_SUBJECTS.MATHEMATICS,
  mathematics: CANONICAL_SUBJECTS.MATHEMATICS,
  "pure mathematics": CANONICAL_SUBJECTS.MATHEMATICS,
  "applied mathematics": CANONICAL_SUBJECTS.MATHEMATICS,
  "mathematics (geometry)": CANONICAL_SUBJECTS.MATHEMATICS,

  // Statistics
  statistics: CANONICAL_SUBJECTS.STATISTICS,
  "business statistics": CANONICAL_SUBJECTS.STATISTICS,

  // Physics
  physics: CANONICAL_SUBJECTS.PHYSICS,
  "science (physics)": CANONICAL_SUBJECTS.PHYSICS,

  // Chemistry
  chemistry: CANONICAL_SUBJECTS.CHEMISTRY,

  // Biology
  biology: CANONICAL_SUBJECTS.BIOLOGY,
  botany: CANONICAL_SUBJECTS.BIOLOGY,
  zoology: CANONICAL_SUBJECTS.BIOLOGY,
  biotechnology: CANONICAL_SUBJECTS.BIOLOGY,
  "life sciences": CANONICAL_SUBJECTS.BIOLOGY,

  // Computing Disciplines
  "computer science": CANONICAL_SUBJECTS.COMPUTER_SCIENCE,
  cs: CANONICAL_SUBJECTS.COMPUTER_SCIENCE,
  "computer science / physical ed.": CANONICAL_SUBJECTS.COMPUTER_SCIENCE,
  "computer science / elective": CANONICAL_SUBJECTS.COMPUTER_SCIENCE,
  "computer applications": CANONICAL_SUBJECTS.COMPUTER_APPLICATIONS,
  "informatics practices": CANONICAL_SUBJECTS.INFORMATICS_PRACTICES,
  "informatics practices / elective": CANONICAL_SUBJECTS.INFORMATICS_PRACTICES,
  ip: CANONICAL_SUBJECTS.INFORMATICS_PRACTICES,
  "information technology": CANONICAL_SUBJECTS.INFORMATION_TECHNOLOGY,
  it: CANONICAL_SUBJECTS.INFORMATION_TECHNOLOGY,

  // Commerce
  accountancy: CANONICAL_SUBJECTS.ACCOUNTANCY,
  accounts: CANONICAL_SUBJECTS.ACCOUNTANCY,
  accounting: CANONICAL_SUBJECTS.ACCOUNTANCY,
  "business studies": CANONICAL_SUBJECTS.BUSINESS_STUDIES,
  bst: CANONICAL_SUBJECTS.BUSINESS_STUDIES,
  commerce: CANONICAL_SUBJECTS.BUSINESS_STUDIES,
  economics: CANONICAL_SUBJECTS.ECONOMICS,
  eco: CANONICAL_SUBJECTS.ECONOMICS,

  // Humanities
  history: CANONICAL_SUBJECTS.HISTORY,
  "political science": CANONICAL_SUBJECTS.POLITICAL_SCIENCE,
  civics: CANONICAL_SUBJECTS.POLITICAL_SCIENCE,
  geography: CANONICAL_SUBJECTS.GEOGRAPHY,
  psychology: CANONICAL_SUBJECTS.PSYCHOLOGY,
  "social science": CANONICAL_SUBJECTS.SOCIAL_SCIENCE,
  "social studies": CANONICAL_SUBJECTS.SOCIAL_SCIENCE,
  sst: CANONICAL_SUBJECTS.SOCIAL_SCIENCE,

  // Languages
  english: CANONICAL_SUBJECTS.ENGLISH,
  "english core": CANONICAL_SUBJECTS.ENGLISH,
  "english elective": CANONICAL_SUBJECTS.ENGLISH,
  "general english": CANONICAL_SUBJECTS.ENGLISH,
  "regional language": CANONICAL_SUBJECTS.REGIONAL_LANGUAGE,
  "regional language / hindi": CANONICAL_SUBJECTS.REGIONAL_LANGUAGE,
  hindi: CANONICAL_SUBJECTS.REGIONAL_LANGUAGE,
  sanskrit: CANONICAL_SUBJECTS.REGIONAL_LANGUAGE,
  languages: CANONICAL_SUBJECTS.LANGUAGES,

  // Arts & Sciences
  "fine arts": CANONICAL_SUBJECTS.FINE_ARTS,
  "visual arts": CANONICAL_SUBJECTS.VISUAL_ARTS,
  drawing: CANONICAL_SUBJECTS.DRAWING,
  music: CANONICAL_SUBJECTS.MUSIC,
  "physical education": CANONICAL_SUBJECTS.PHYSICAL_EDUCATION,
  ped: CANONICAL_SUBJECTS.PHYSICAL_EDUCATION,
  "environmental science": CANONICAL_SUBJECTS.ENVIRONMENTAL_SCIENCE,
  evs: CANONICAL_SUBJECTS.ENVIRONMENTAL_SCIENCE,
  "home science": CANONICAL_SUBJECTS.HOME_SCIENCE,
  agriculture: CANONICAL_SUBJECTS.AGRICULTURE,
  science: CANONICAL_SUBJECTS.SCIENCE,
  "general science": CANONICAL_SUBJECTS.SCIENCE,
  "work experience / technical trades": CANONICAL_SUBJECTS.TECHNICAL_TRADES
};

/**
 * Related but distinct subject pairs that constitute uncertain matches rather than
 * direct curriculum equivalents.
 */
const UNCERTAIN_RELATED_PAIRS = [
  { a: CANONICAL_SUBJECTS.COMPUTER_SCIENCE, b: CANONICAL_SUBJECTS.INFORMATICS_PRACTICES },
  { a: CANONICAL_SUBJECTS.COMPUTER_SCIENCE, b: CANONICAL_SUBJECTS.COMPUTER_APPLICATIONS },
  { a: CANONICAL_SUBJECTS.COMPUTER_SCIENCE, b: CANONICAL_SUBJECTS.INFORMATION_TECHNOLOGY },
  { a: CANONICAL_SUBJECTS.SCIENCE, b: CANONICAL_SUBJECTS.PHYSICS },
  { a: CANONICAL_SUBJECTS.SCIENCE, b: CANONICAL_SUBJECTS.CHEMISTRY },
  { a: CANONICAL_SUBJECTS.SCIENCE, b: CANONICAL_SUBJECTS.BIOLOGY },
  { a: CANONICAL_SUBJECTS.SOCIAL_SCIENCE, b: CANONICAL_SUBJECTS.HISTORY },
  { a: CANONICAL_SUBJECTS.SOCIAL_SCIENCE, b: CANONICAL_SUBJECTS.POLITICAL_SCIENCE },
  { a: CANONICAL_SUBJECTS.SOCIAL_SCIENCE, b: CANONICAL_SUBJECTS.GEOGRAPHY }
];

/**
 * Normalizes a raw subject string into a canonical subject title or flags uncertainty.
 *
 * @param {string} rawSubjectName
 * @returns {{ canonical: string, isConfident: boolean, original: string }}
 */
export function normalizeSubjectName(rawSubjectName) {
  if (!rawSubjectName || typeof rawSubjectName !== "string") {
    return { canonical: "", isConfident: false, original: "" };
  }

  const trimmed = rawSubjectName.trim();
  const lower = trimmed.toLowerCase();

  if (CONFIDENT_ALIASES[lower]) {
    return {
      canonical: CONFIDENT_ALIASES[lower],
      isConfident: true,
      original: trimmed
    };
  }

  // Check for clean match against canonical values directly
  for (const val of Object.values(CANONICAL_SUBJECTS)) {
    if (val.toLowerCase() === lower) {
      return { canonical: val, isConfident: true, original: trimmed };
    }
  }

  return {
    canonical: trimmed,
    isConfident: false,
    original: trimmed
  };
}

/**
 * Evaluates academic alignment between a student's Indian Academic Profile
 * and a career's relevant school subjects.
 *
 * @param {Object|null} academicProfile - Student's academic profile from DB
 * @param {Object} career - Career Knowledge Base record
 * @returns {Object} Structured explainable academic alignment result
 */
export function evaluateAcademicAlignment(academicProfile, career) {
  const careerSubjects = career?.educationPathways?.class10?.relevantSchoolSubjects || [];

  const defaultDisclaimer =
    "Academic alignment is a descriptive comparison based on self-reported school marks, not a statutory eligibility determination or college admission guarantee.";

  // Case 1: Career does not specify school subjects (e.g. specialized exam-gated roles)
  if (!Array.isArray(careerSubjects) || careerSubjects.length === 0) {
    return {
      status: "not_applicable",
      statusLabel: "Subject Alignment Not Applicable",
      badgeColor: "slate",
      hasData: false,
      evaluatedSubjectsCount: 0,
      matchedSubjects: [],
      strongSubjects: [],
      developmentalSubjects: [],
      unmeasuredSubjects: [],
      uncertainMatches: [],
      averageMatchedPercentage: null,
      explanation:
        "This career entry is governed by open competitive examination or degree specialization without mandatory high school subject tracking.",
      disclaimer: defaultDisclaimer
    };
  }

  // Case 2: Student has no academic profile or no entered subjects
  const studentSubjects = Array.isArray(academicProfile?.subjects) ? academicProfile.subjects : [];
  if (studentSubjects.length === 0) {
    return {
      status: "unmeasured",
      statusLabel: "Academic Readiness Unmeasured",
      badgeColor: "slate",
      hasData: false,
      evaluatedSubjectsCount: 0,
      matchedSubjects: [],
      strongSubjects: [],
      developmentalSubjects: [],
      unmeasuredSubjects: careerSubjects,
      uncertainMatches: [],
      averageMatchedPercentage: null,
      explanation:
        "No academic subject marks recorded on file. Complete your Indian Academic Profile to see personalized subject alignment.",
      disclaimer: defaultDisclaimer
    };
  }

  // Prepare normalized student subjects map
  const normalizedStudentMap = new Map();
  studentSubjects.forEach((sub) => {
    if (!sub || !sub.subjectName) return;
    const norm = normalizeSubjectName(sub.subjectName);

    let pct = null;
    if (typeof sub.percentage === "number" && !Number.isNaN(sub.percentage)) {
      pct = Math.round(sub.percentage * 10) / 10;
    } else if (
      typeof sub.marksObtained === "number" &&
      typeof sub.maxMarks === "number" &&
      sub.maxMarks > 0
    ) {
      pct = Math.round((sub.marksObtained / sub.maxMarks) * 1000) / 10;
    }

    const key = norm.canonical.toLowerCase();
    // Keep best recorded percentage if duplicate subject names exist
    const existing = normalizedStudentMap.get(key);
    if (!existing || (pct !== null && (existing.percentage === null || pct > existing.percentage))) {
      normalizedStudentMap.set(key, {
        originalName: sub.subjectName,
        canonicalName: norm.canonical,
        isConfident: norm.isConfident,
        percentage: pct,
        confidence: sub.confidence || "Not Specified"
      });
    }
  });

  const matchedSubjects = [];
  const strongSubjects = [];
  const developmentalSubjects = [];
  const unmeasuredSubjects = [];
  const uncertainMatches = [];

  careerSubjects.forEach((careerSub) => {
    const normCareer = normalizeSubjectName(careerSub);
    const key = normCareer.canonical.toLowerCase();

    if (normalizedStudentMap.has(key)) {
      const studentSub = normalizedStudentMap.get(key);
      const matchItem = {
        subjectName: normCareer.canonical,
        studentSubjectName: studentSub.originalName,
        percentage: studentSub.percentage,
        confidence: studentSub.confidence
      };

      matchedSubjects.push(matchItem);

      if (studentSub.percentage !== null) {
        if (studentSub.percentage >= 75) {
          strongSubjects.push(matchItem);
        } else if (studentSub.percentage < 60) {
          developmentalSubjects.push(matchItem);
        }
      }
    } else {
      // Check for related but uncertain matches
      let foundUncertain = false;
      for (const pair of UNCERTAIN_RELATED_PAIRS) {
        let candidateKey = null;
        if (pair.a.toLowerCase() === key) candidateKey = pair.b.toLowerCase();
        else if (pair.b.toLowerCase() === key) candidateKey = pair.a.toLowerCase();

        if (candidateKey && normalizedStudentMap.has(candidateKey)) {
          const studentSub = normalizedStudentMap.get(candidateKey);
          uncertainMatches.push({
            requiredCareerSubject: normCareer.canonical,
            recordedStudentSubject: studentSub.originalName,
            percentage: studentSub.percentage,
            note: `Recorded '${studentSub.originalName}' is closely related to required '${normCareer.canonical}', but curricula may differ.`
          });
          foundUncertain = true;
          break;
        }
      }

      if (!foundUncertain) {
        unmeasuredSubjects.push(normCareer.canonical);
      }
    }
  });

  // Calculate average of matched subjects that have recorded marks
  const matchedWithMarks = matchedSubjects.filter((m) => m.percentage !== null);
  let averageMatchedPercentage = null;
  if (matchedWithMarks.length > 0) {
    const total = matchedWithMarks.reduce((sum, m) => sum + m.percentage, 0);
    averageMatchedPercentage = Math.round((total / matchedWithMarks.length) * 10) / 10;
  }

  // Determine alignment status
  let status = "unmeasured";
  let statusLabel = "Relevant Subjects Unmeasured";
  let badgeColor = "slate";

  if (matchedSubjects.length > 0) {
    if (matchedWithMarks.length === 0) {
      status = "curriculum_matched_unscored";
      statusLabel = "Relevant Subjects Studied (Unscored)";
      badgeColor = "slate";
    } else if (strongSubjects.length > 0 && developmentalSubjects.length === 0) {
      status = "strong_alignment";
      statusLabel = "Strong Academic Alignment";
      badgeColor = "emerald";
    } else if (developmentalSubjects.length > 0) {
      status = "developmental";
      statusLabel = "Academic Focus Recommended";
      badgeColor = "amber";
    } else {
      status = "moderate_alignment";
      statusLabel = "Moderate Academic Alignment";
      badgeColor = "blue";
    }
  }

  // Construct supportive, nonjudgmental plain-language explanation
  const parts = [];

  if (strongSubjects.length > 0) {
    const strongStr = strongSubjects
      .map((s) => `${s.subjectName} (${s.percentage}%)`)
      .join(", ");
    parts.push(`Supported by strong recorded performance in ${strongStr}.`);
  } else if (matchedWithMarks.length > 0 && developmentalSubjects.length === 0) {
    const matchedStr = matchedWithMarks
      .map((s) => `${s.subjectName} (${s.percentage}%)`)
      .join(", ");
    parts.push(`Consistent recorded performance in foundational subjects: ${matchedStr}.`);
  }

  if (developmentalSubjects.length > 0) {
    const devStr = developmentalSubjects
      .map((s) => `${s.subjectName} (${s.percentage}%)`)
      .join(", ");
    parts.push(
      `Focused study in ${devStr} will provide valuable academic reinforcement for competitive entrance exams.`
    );
  }

  if (unmeasuredSubjects.length > 0) {
    parts.push(
      `Additional relevant subjects not recorded in profile: ${unmeasuredSubjects.join(", ")}.`
    );
  }

  if (uncertainMatches.length > 0) {
    const uncertStr = uncertainMatches
      .map((u) => `${u.recordedStudentSubject} ~ ${u.requiredCareerSubject}`)
      .join("; ");
    parts.push(`Related subject match noted (${uncertStr}).`);
  }

  const explanation =
    parts.length > 0
      ? parts.join(" ")
      : "Relevant high school foundational subjects have not yet been recorded in your profile.";

  return {
    status,
    statusLabel,
    badgeColor,
    hasData: true,
    evaluatedSubjectsCount: careerSubjects.length,
    matchedSubjects,
    strongSubjects,
    developmentalSubjects,
    unmeasuredSubjects,
    uncertainMatches,
    averageMatchedPercentage,
    explanation,
    disclaimer: defaultDisclaimer
  };
}
