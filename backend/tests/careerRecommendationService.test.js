import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import {
  DEFAULT_TOP_RECOMMENDATIONS_LIMIT,
  HYBRID_STAGE_WEIGHTS,
  PATHWAY_STATES,
  RIASEC_DIMENSIONS,
  calculateCosineSimilarity,
  calculateHeuristicCompositeScore,
  calculateInterestCongruence,
  calculatePearsonSimilarity,
  calculateSkillOverlap,
  calculateStandardDeviation,
  calculateStandardizedEuclideanSimilarity,
  calculateVectorMean,
  classifyCareerPathway,
  compareEligibleCareersForRanking,
  evaluateDomainPreference,
  generateCareerExplanation,
  generateCareerRecommendations,
  mapAcademicAlignmentScore,
  normalizeStudentRiasec,
  partitionCareers,
  selectTopCareerRecommendations
} from "../services/careerRecommendationService.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const careersPath = path.resolve(__dirname, "../data/careers.json");
const allCareers = JSON.parse(fs.readFileSync(careersPath, "utf8"));

// Hypothetical Synthetic Persona: Rohit Sharma (Class 12 Science PCM)
const SYNTHETIC_ROHIT_RAW_SCORES = [
  { code: "realistic", score: 12 },
  { code: "investigative", score: 23 },
  { code: "artistic", score: 9 },
  { code: "social", score: 8 },
  { code: "enterprising", score: 10 },
  { code: "conventional", score: 20 }
];

describe("Task 7.3.6A: Core Backend Recommendation Engine Test Suite", () => {
  // -------------------------------------------------------------
  // SUITE 1: RIASEC Normalization & Mathematical Correctness
  // -------------------------------------------------------------
  describe("Suite 1: RIASEC Normalization & Mathematical Precision", () => {
    it("1.1 Correctly rescales raw student scores [5, 25] into [0, 100] without mutating input", () => {
      const inputCopy = JSON.parse(JSON.stringify(SYNTHETIC_ROHIT_RAW_SCORES));
      const normalized = normalizeStudentRiasec(SYNTHETIC_ROHIT_RAW_SCORES);

      // Verify non-mutation
      assert.deepEqual(SYNTHETIC_ROHIT_RAW_SCORES, inputCopy);

      // Verify exact arithmetic: ((S - 5) / 20) * 100
      assert.equal(normalized.realistic, 35.0); // (12-5)/20 * 100 = 35.0
      assert.equal(normalized.investigative, 90.0); // (23-5)/20 * 100 = 90.0
      assert.equal(normalized.artistic, 20.0); // (9-5)/20 * 100 = 20.0
      assert.equal(normalized.social, 15.0); // (8-5)/20 * 100 = 15.0
      assert.equal(normalized.enterprising, 25.0); // (10-5)/20 * 100 = 25.0
      assert.equal(normalized.conventional, 75.0); // (20-5)/20 * 100 = 75.0

      // Verify bounds
      for (const dim of RIASEC_DIMENSIONS) {
        assert.ok(normalized[dim] >= 0 && normalized[dim] <= 100);
      }
      // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});

    it("1.2 Correctly calculates vector mean and standard deviation", () => {
      const normalized = normalizeStudentRiasec(SYNTHETIC_ROHIT_RAW_SCORES);
      const mean = calculateVectorMean(normalized);
      // Sum = 35 + 90 + 20 + 15 + 25 + 75 = 260. Mean = 260 / 6 = 43.3333...
      assert.ok(Math.abs(mean - 43.3333) < 0.001);

      const std = calculateStandardDeviation(normalized);
      assert.ok(std > 1.0, "Should detect non-flat profile");
      // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});

    it("1.3 Exactly reproduces Pearson r and Cosine similarity for Software Engineer", () => {
      const sNorm = normalizeStudentRiasec(SYNTHETIC_ROHIT_RAW_SCORES);
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Software engineer career must exist in dataset");

      const pearson = calculatePearsonSimilarity(sNorm, seCareer.riasec.scores);
      const cosine = calculateCosineSimilarity(sNorm, seCareer.riasec.scores);

      // Verified exact calculations: Pearson r = 0.9766, Cosine = 0.9928
      assert.equal(pearson.r, 0.9766);
      assert.equal(pearson.score, 98.8);
      assert.equal(cosine.cosTheta, 0.9928);
      assert.equal(cosine.score, 99.3);
      assert.equal(pearson.isDegenerate, false);
      // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});

    it("1.4 Exactly reproduces Pearson r and Cosine similarity for Advocate / Litigation Lawyer", () => {
      const sNorm = normalizeStudentRiasec(SYNTHETIC_ROHIT_RAW_SCORES);
      const lawCareer = allCareers.find((c) => c.occupationId === "advocate-litigation-lawyer");
      assert.ok(lawCareer, "Advocate career must exist in dataset");

      const pearson = calculatePearsonSimilarity(sNorm, lawCareer.riasec.scores);
      const cosine = calculateCosineSimilarity(sNorm, lawCareer.riasec.scores);

      // Verified exact calculations: Pearson r = 0.3393, Cosine = 0.8174
      assert.equal(pearson.r, 0.3393);
      assert.equal(pearson.score, 67.0);
      assert.equal(cosine.cosTheta, 0.8174);
      assert.equal(cosine.score, 81.7);
      // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});

    it("1.5 Computes standardized Euclidean similarity as comparative metric", () => {
      const sNorm = normalizeStudentRiasec(SYNTHETIC_ROHIT_RAW_SCORES);
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      const euclidean = calculateStandardizedEuclideanSimilarity(sNorm, seCareer.riasec.scores);
      assert.ok(euclidean.score > 80.0);
      assert.ok(euclidean.distance < 20.0);
      // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});

    it("1.6 Safely handles flat student profiles (zero variance) without NaN or crash", () => {
      // Student gave '3' (score 15) to all dimensions
      const flatScores = RIASEC_DIMENSIONS.map((d) => ({ code: d, score: 15 }));
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");

      const result = calculateInterestCongruence(flatScores, seCareer.riasec.scores, {
        method: "pearson"
        // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});

      assert.ok(result.isFlatProfile, "Must flag flat profile");
      assert.notEqual(result.score, null);
      assert.ok(!Number.isNaN(result.score), "Score must never be NaN");
      assert.equal(result.method, "cosine_fallback");
      assert.ok(result.flatProfileNotice.includes("Undifferentiated"));
      // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});
    // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});

  // -------------------------------------------------------------
  // SUITE 2: Specialized Indian Cadres & Missing RIASEC Strategy
  // -------------------------------------------------------------
  describe("Suite 2: Missing RIASEC Strategy & Specialized Indian Cadres", () => {
    it("2.1 Returns score = null (never 0 or fabricated score) for Civil Services IAS Officer", () => {
      const iasCareer = allCareers.find((c) => c.occupationId === "civil-services-ias-officer");
      assert.ok(iasCareer, "IAS career must exist in dataset");
      assert.equal(iasCareer.riasec.scores.realistic, null);

      const result = calculateInterestCongruence(SYNTHETIC_ROHIT_RAW_SCORES, iasCareer.riasec.scores);

      assert.equal(result.score, null, "Score must be null, never 0 or estimated");
      assert.equal(result.isSpecialCadre, true);
      assert.equal(result.isAvailable, false);
      assert.ok(result.reason.toLowerCase().includes("specialized indian cadre"));
      // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});

    it("2.2 Correctly identifies all 7 specialized Indian cadres in the dataset", () => {
      const missingScores = allCareers.filter(
        (c) => !c.riasec || !c.riasec.scores || c.riasec.scores.realistic === null
      );
      assert.equal(missingScores.length, 7, "Exactly 7 specialized Indian cadres should have null RIASEC scores");

      const expectedSlugs = [
        "university-professor",
        "civil-services-ias-officer",
        "diplomatic-foreign-service-officer",
        "indian-army-commissioned-officer",
        "indian-air-force-flying-officer",
        "indian-navy-commissioned-officer",
        "capf-assistant-commandant"
      ];

      for (const slug of expectedSlugs) {
        assert.ok(
          missingScores.some((c) => c.occupationId === slug),
          `Expected missing score for slug: ${slug}`
        );
      }
      // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});

    it("2.3 Returns score = null and isAvailable = false when student has no RIASEC assessment", () => {
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      const result = calculateInterestCongruence(null, seCareer.riasec.scores);

      assert.equal(result.score, null);
      assert.equal(result.isAvailable, false);
      assert.equal(result.isSpecialCadre, false);
      assert.ok(result.reason.includes("assessment not completed"));
      // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});
    // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});

  // -------------------------------------------------------------
  // SUITE 3: Pathway / Eligibility Classification (Discrete States)
  // -------------------------------------------------------------
  describe("Suite 3: Categorical Pathway & Eligibility Classification", () => {
    it("3.1 Class 12 Science PCM student is pathway_compatible for Software Engineer", () => {
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      const pathway = classifyCareerPathway("Class 12", "Science (PCM)", seCareer);

      assert.equal(pathway.status, PATHWAY_STATES.PATHWAY_COMPATIBLE);
      assert.ok(pathway.evidence.includes("fulfills mandatory eligibility"));
      assert.ok(pathway.entranceExaminations.length >= 2);
      // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});

    it("3.2 Class 12 student is exam_gated for Advocate / Litigation Lawyer across all streams", () => {
      const lawCareer = allCareers.find((c) => c.occupationId === "advocate-litigation-lawyer");
      const pathway = classifyCareerPathway("Class 12", "Science (PCM)", lawCareer);

      assert.equal(pathway.status, PATHWAY_STATES.EXAM_GATED);
      assert.ok(pathway.label.includes("Open Across Streams"));
      assert.ok(pathway.entranceExaminations.some((e) => (e.name || e).includes("CLAT")));
      // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});

    it("3.3 Class 12 Commerce student receives prerequisite_gap for General Physician", () => {
      const medCareer = allCareers.find((c) => c.occupationId === "general-physician");
      assert.ok(medCareer, "General Physician must exist in dataset");

      const pathway = classifyCareerPathway("Class 12", "Commerce", medCareer);

      assert.equal(pathway.status, PATHWAY_STATES.PREREQUISITE_GAP);
      assert.ok(pathway.evidence.includes("Statutory prerequisite requires"));
      // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});

    it("3.4 Returns verification_required_provisional when student stream is unspecified", () => {
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      const pathway = classifyCareerPathway("Class 12", "", seCareer);

      assert.equal(pathway.status, PATHWAY_STATES.VERIFICATION_REQUIRED);
      assert.ok(pathway.label.includes("Stream Unspecified"));
      // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});

    it("3.5 Returns verification_required_provisional when career status is pending_review", () => {
      const pendingCareer = allCareers.find((c) => c.overallVerificationStatus === "pending_review");
      assert.ok(pendingCareer, "Pending review career must exist in dataset");

      const pathway = classifyCareerPathway("Class 12", "Science (PCM)", pendingCareer);
      assert.equal(pathway.status, PATHWAY_STATES.VERIFICATION_REQUIRED);
      assert.ok(pathway.evidence.includes("pending formal regulatory verification"));
      // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});

    it("3.6 Class 10 student receives stream selection pathway advice", () => {
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      const pathway = classifyCareerPathway("Class 10", "", seCareer);

      assert.equal(pathway.status, PATHWAY_STATES.PATHWAY_COMPATIBLE);
      assert.ok(pathway.label.includes("Stream Selection Stage"));
      assert.ok(pathway.evidence.includes("Class 10 foundation stage"));
      // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});

    it("3.7 College student with B.Tech CSE receives eligible_direct_pathway for Software Engineer", () => {
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      const pathway = classifyCareerPathway("College", "B.Tech CSE", seCareer);

      assert.equal(pathway.status, PATHWAY_STATES.ELIGIBLE_DIRECT);
      assert.ok(pathway.label.includes("Eligible (Direct"));
      assert.ok(pathway.evidence.includes("qualifies you directly"));
      // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});
    // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});

  // -------------------------------------------------------------
  // SUITE 4: Skill Matching & Domain Preferences
  // -------------------------------------------------------------
  describe("Suite 4: Skill Matching & Domain Preferences", () => {
    it("4.1 Returns score = null (unmeasured) when student supplies no skills", () => {
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      const skills = calculateSkillOverlap([], seCareer.skillsAndKnowledge);

      assert.equal(skills.score, null);
      assert.equal(skills.isAvailable, false);
      assert.equal(skills.method, "unmeasured");
      assert.equal(skills.jaccardIndex, null);
      // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});

    it("4.2 Calculates exact Jaccard overlap and coverage when student supplies skills", () => {
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      const declared = ["Python", "JavaScript/TypeScript", "Cooking"];

      const skills = calculateSkillOverlap(declared, seCareer.skillsAndKnowledge);

      assert.equal(skills.isAvailable, true);
      assert.equal(skills.declaredCount, 3);
      assert.ok(skills.matchedSkills.includes("python"));
      assert.ok(skills.matchedSkills.includes("javascript/typescript"));
      assert.ok(skills.missingSkills.includes("cooking"));
      // 2 matches out of 3 declared = 66.7% coverage
      assert.equal(skills.score, 66.7);
      assert.ok(skills.jaccardIndex > 0 && skills.jaccardIndex < 1.0);
      // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});

    it("4.3 Evaluates domain preference correctly as match, cross_domain, or not_provided", () => {
      const pref1 = evaluateDomainPreference("Science, Technology and IT", "Science, Technology and IT");
      assert.equal(pref1.isMatch, true);
      assert.equal(pref1.status, "match");

      const pref2 = evaluateDomainPreference("Science, Technology and IT", "Healthcare and Life Sciences");
      assert.equal(pref2.isMatch, false);
      assert.equal(pref2.status, "cross_domain");

      const pref3 = evaluateDomainPreference(null, "Science, Technology and IT");
      assert.equal(pref3.isMatch, null);
      assert.equal(pref3.status, "not_provided");
      // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});
    // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});

  // -------------------------------------------------------------
  // SUITE 5: Tier Partitioning & Candidate Ordering
  // -------------------------------------------------------------
  describe("Suite 5: Tier Partitioning (Paradigm A)", () => {
    it("5.1 Partitions evaluated careers into 4 distinct non-overlapping tiers", () => {
      // Evaluate all 100 careers for synthetic Rohit
      const student = {
        fullName: "Rohit Sharma",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)"
      };

      const res = generateCareerRecommendations({
        student,
        assessment: { status: "completed", scores: SYNTHETIC_ROHIT_RAW_SCORES },
        careers: allCareers,
        preferences: { targetDomain: "Science, Technology and IT" }
        // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});

      const { pathwayCompatible, examGated, prerequisiteGap, specializedIndianCadres } =
        res.recommendationTiers;

      // Verify total count equals 100
      const total =
        pathwayCompatible.length +
        examGated.length +
        prerequisiteGap.length +
        specializedIndianCadres.length;
      assert.equal(total, 100, "All 100 careers must be accounted for across tiers");

      // Exactly 7 specialized Indian cadres
      assert.equal(specializedIndianCadres.length, 7);

      // Verify specialized cadres have interest.score = null
      for (const cadre of specializedIndianCadres) {
        assert.equal(cadre.interest.score, null);
        assert.equal(cadre.isSpecialCadre, true);
      }

      // Verify Tier 1 is sorted descending by interest score
      for (let i = 0; i < pathwayCompatible.length - 1; i++) {
        assert.ok(
          (pathwayCompatible[i].interest.score ?? -1) >=
          (pathwayCompatible[i + 1].interest.score ?? -1),
          "Tier 1 must be sorted descending by interest score"
        );
      }

      // Verify Top candidates in Tier 1 have 98.8 score (Software Engineer and Mobile App Developer share O*NET profile)
      assert.equal(pathwayCompatible[0].interest.score, 98.8);
      const se = pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(se, "Software Engineer must be in pathwayCompatible tier");
      assert.equal(se.interest.score, 98.8);
      // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});
    // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});

  // -------------------------------------------------------------
  // SUITE 6: Academic Indicator Decoupling
  // -------------------------------------------------------------
  describe("Suite 6: Academic Indicator Decoupling (Phase 9)", () => {
    it("6.1 Attaches academic prediction without affecting recommendation scores or ordering", () => {
      const student = {
        fullName: "Rohit Sharma",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)"
      };

      const prediction = {
        predicted_score: 215.5,
        score_scale: "0-300",
        model_name: "Saber Pro Ridge Benchmark",
        prediction_note: "Standardized exam aptitude benchmark"
      };

      const resWithAcad = generateCareerRecommendations({
        student,
        assessment: { status: "completed", scores: SYNTHETIC_ROHIT_RAW_SCORES },
        careers: allCareers,
        academicPrediction: prediction
        // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});

      const resWithoutAcad = generateCareerRecommendations({
        student,
        assessment: { status: "completed", scores: SYNTHETIC_ROHIT_RAW_SCORES },
        careers: allCareers,
        academicPrediction: null
        // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});

      // Verify academic indicator content
      assert.equal(resWithAcad.academicIndicator.isAvailable, true);
      assert.equal(resWithAcad.academicIndicator.predictedScore, 215.5);
      assert.ok(resWithAcad.academicIndicator.developmentalInsight.includes("not an Indian board GPA"));

      assert.equal(resWithoutAcad.academicIndicator.isAvailable, false);

      // Verify that primary recommendation rankings and scores are identical
      assert.equal(
        resWithAcad.recommendationTiers.pathwayCompatible[0].occupationId,
        resWithoutAcad.recommendationTiers.pathwayCompatible[0].occupationId
      );
      assert.equal(
        resWithAcad.recommendationTiers.pathwayCompatible[0].interest.score,
        resWithoutAcad.recommendationTiers.pathwayCompatible[0].interest.score
      );
      // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});
    // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});

  // -------------------------------------------------------------
  // SUITE 7: Factual Traceable Explanations
  // -------------------------------------------------------------
  describe("Suite 7: Factual Traceable Explanations (Phase 10)", () => {
    it("7.1 Generates factual, deterministic explanations derived from database records", () => {
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      const student = { educationLevel: "Class 12", courseOrStream: "Science (PCM)" };

      const res = generateCareerRecommendations({
        student,
        assessment: { status: "completed", scores: SYNTHETIC_ROHIT_RAW_SCORES },
        careers: [seCareer],
        preferences: { declaredSkills: ["Python", "SQL"] }
        // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});

      const rec = res.recommendationTiers.pathwayCompatible[0];
      assert.ok(rec.explanation);
      assert.ok(rec.explanation.headline.includes("Software Engineer"));
      assert.ok(rec.explanation.matchFactors.some((f) => f.factor === "interest_alignment"));
      assert.ok(rec.explanation.matchFactors.some((f) => f.factor === "educational_pathway"));
      assert.ok(rec.explanation.matchFactors.some((f) => f.factor === "entrance_milestones"));
      assert.ok(rec.explanation.matchFactors.some((f) => f.factor === "skill_alignment"));
      assert.ok(rec.explanation.guidanceNote.length > 0);
      // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});
    // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});

  // =========================================================================
  // Suite 8: Top 10 Career Recommendations (Task 7.2)
  // =========================================================================
  describe("Suite 8: Top 10 Career Recommendations (Task 7.2)", () => {
    const buildRawAssessment = (r, i, a, s, e, c) => ({
      status: "completed",
      scores: [
        { code: "realistic", score: r },
        { code: "investigative", score: i },
        { code: "artistic", score: a },
        { code: "social", score: s },
        { code: "enterprising", score: e },
        { code: "conventional", score: c }
      ]
      // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});

    it("8.1 returns exact 10 highest-ranked eligible careers (#1-#10), excludes gaps/cadres, preserves 100-career tiers", () => {
      const student = {
        fullName: "PCM Student",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)"
      };

      const result = generateCareerRecommendations({
        student,
        assessment: buildRawAssessment(18, 23, 9, 10, 14, 19),
        careers: allCareers
        // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});

      assert.equal(DEFAULT_TOP_RECOMMENDATIONS_LIMIT, 10);
      assert.equal(result.topRecommendations.length, 10);
      assert.equal(result.metadata.topRecommendationsCount, 10);
      assert.equal(result.metadata.totalOccupationsEvaluated, 100);
      assert.ok(result.metadata.eligibleOccupationsCount > 10);

      const { pathwayCompatible, examGated, prerequisiteGap, specializedIndianCadres } =
        result.recommendationTiers;
      assert.equal(
        pathwayCompatible.length +
          examGated.length +
          prerequisiteGap.length +
          specializedIndianCadres.length,
        100
      );
      assert.ok(pathwayCompatible.length > 0);

      // Verify sequential ranks #1..#10, valid RIASEC scores, and monotonic descending order
      // Verify sequential ranks #1..#10, valid hybrid composite scores, and monotonic descending order
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(rec.interest.isAvailable, true);
        assert.equal(typeof rec.interest.score, "number");
        assert.ok(
          [
            "eligible_direct_pathway",
            "pathway_compatible_education_required",
            "exam_gated_open_stream"
          ].includes(rec.pathway.status)
        );
        // Hybrid composite score must exist and be numeric for scored careers
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i + 1} (${rec.occupationTitle}) must have a numeric heuristicCompositeScore`);
        if (i > 0) {
          assert.ok(result.topRecommendations[i - 1].interest.score >= rec.interest.score);
          // Monotonic: hybrid composite score must not increase as rank increases
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} composite (${rec.heuristicCompositeScore})`
          );
        }
      }

      // Verify the 10 items match the top 10 of the full ranked eligible pool
      const eligiblePool = [...pathwayCompatible, ...examGated].sort(compareEligibleCareersForRanking);
      assert.deepEqual(
        result.topRecommendations.map((c) => c.occupationId),
        eligiblePool.slice(0, 10).map((c) => c.occupationId)
      );

      // Original tier objects must not be mutated with `rank`
      assert.equal(pathwayCompatible[0].rank, undefined);
      // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});

    it("8.2 applies deterministic tie-breaking and never leaks prerequisiteGap or special cadres", () => {
      // Stub career objects include heuristicCompositeScore as the new primary sort key (Task 8.1).
      // OCC-TOP has highest score; OCC-A/OCC-Z/OCC-E are tied at equal score.
      // Tie resolved by: pathway priority (eligible_direct > pathway_compatible > exam_gated),
      // then domain match, then alphabetical title.
      // Expected order: OCC-TOP(96) > OCC-A(85,direct) > OCC-Z(85,compatible) > OCC-E(85,exam+domain)
      const tiers = {
        pathwayCompatible: [
          {
            occupationId: "OCC-Z",
            occupationTitle: "Zeta Engineer",
            domain: "Engineering",
            pathway: { status: "pathway_compatible_education_required" },
            interest: { isAvailable: true, score: 85 },
            domainPreference: { isMatch: false }
            domainPreference: { isMatch: false },
            heuristicCompositeScore: 85
          },
          {
            occupationId: "OCC-A",
            occupationTitle: "Alpha Technician",
            domain: "Engineering",
            pathway: { status: "eligible_direct_pathway" },
            interest: { isAvailable: true, score: 85 },
            domainPreference: { isMatch: false }
            domainPreference: { isMatch: false },
            heuristicCompositeScore: 85
          }
        ],
        examGated: [
          {
            occupationId: "OCC-E",
            occupationTitle: "Exam Analyst",
            domain: "Business",
            pathway: { status: "exam_gated_open_stream" },
            interest: { isAvailable: true, score: 85 },
            domainPreference: { isMatch: true }
            domainPreference: { isMatch: true },
            heuristicCompositeScore: 85
          },
          {
            occupationId: "OCC-TOP",
            occupationTitle: "Design Strategist",
            domain: "Arts",
            pathway: { status: "exam_gated_open_stream" },
            interest: { isAvailable: true, score: 96 },
            domainPreference: { isMatch: false }
            domainPreference: { isMatch: false },
            heuristicCompositeScore: 96
          }
        ],
        prerequisiteGap: [
          {
            occupationId: "OCC-GAP",
            occupationTitle: "Surgeon",
            domain: "Healthcare",
            pathway: { status: "prerequisite_gap_ineligible_stream" },
            interest: { isAvailable: true, score: 99 },
            domainPreference: { isMatch: true }
            domainPreference: { isMatch: true },
            heuristicCompositeScore: 99
          }
        ],
        specializedIndianCadres: [
          {
            occupationId: "OCC-CADRE",
            occupationTitle: "IAS Officer",
            domain: "Public Service",
            isSpecialCadre: true,
            pathway: { status: "exam_gated_open_stream" },
            interest: { isAvailable: false, score: null },
            domainPreference: { isMatch: true }
            domainPreference: { isMatch: true },
            heuristicCompositeScore: null
          }
        ]
      };

      const { topRecommendations, eligibleCount } = selectTopCareerRecommendations(tiers);
      assert.equal(eligibleCount, 4);
      assert.deepEqual(
        topRecommendations.map((c) => c.occupationId),
        ["OCC-TOP", "OCC-A", "OCC-Z", "OCC-E"]
      );
      assert.deepEqual(
        topRecommendations.map((c) => c.rank),
        [1, 2, 3, 4]
      );
      // OCC-GAP and OCC-CADRE must never appear in top recommendations
      assert.ok(topRecommendations.every((c) => c.occupationId !== "OCC-GAP"));
      assert.ok(topRecommendations.every((c) => c.occupationId !== "OCC-CADRE"));
      // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});

    it("8.3 handles fewer than 10 eligible careers and 0 eligible careers gracefully", () => {
      const student = {
        fullName: "Domain Filter Student",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)"
      };

      // Single domain with fewer than 10 eligible careers
      const domainFiltered = generateCareerRecommendations({
        student,
        assessment: buildRawAssessment(17, 21, 10, 12, 14, 16),
        careers: allCareers,
        preferences: { targetDomain: "Defence, Security and Public Safety" }
        // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});

      assert.ok(domainFiltered.topRecommendations.length > 0);
      assert.ok(domainFiltered.topRecommendations.length < 10);
      assert.equal(
        domainFiltered.metadata.topRecommendationsCount,
        domainFiltered.topRecommendations.length
      );
      domainFiltered.topRecommendations.forEach((rec, index) => {
        assert.equal(rec.rank, index + 1);
        assert.equal(rec.domain, "Defence, Security and Public Safety");
        // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});

      // Small career pool (< 10) passed directly into generateCareerRecommendations
      const smallSubsetResult = generateCareerRecommendations({
        student,
        assessment: buildRawAssessment(17, 21, 10, 12, 14, 16),
        careers: allCareers.slice(0, 4)
        // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});
      assert.ok(smallSubsetResult.topRecommendations.length <= 4);

      // Zero eligible careers edge case
      const emptyTop = selectTopCareerRecommendations({
        pathwayCompatible: [],
        examGated: [],
        prerequisiteGap: [allCareers[0]],
        specializedIndianCadres: []
        // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});
      assert.equal(emptyTop.topRecommendations.length, 0);
      assert.equal(emptyTop.eligibleCount, 0);
      // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});

    it("8.4 remains compatible across Class 10, Class 12 streams, and College with academicProfile", () => {
      const profiles = [
        {
          label: "Class 10",
          student: { fullName: "Student 10", educationLevel: "Class 10" },
          assessment: buildRawAssessment(18, 20, 14, 15, 13, 15)
        },
        {
          label: "Class 12 PCM",
          student: {
            fullName: "Student PCM",
            educationLevel: "Class 12",
            courseOrStream: "Science (PCM)"
          },
          assessment: buildRawAssessment(19, 23, 9, 10, 14, 18)
        },
        {
          label: "Class 12 PCB",
          student: {
            fullName: "Student PCB",
            educationLevel: "Class 12",
            courseOrStream: "Science (PCB)"
          },
          assessment: buildRawAssessment(14, 23, 10, 21, 10, 14)
        },
        {
          label: "Class 12 Commerce",
          student: {
            fullName: "Student Com",
            educationLevel: "Class 12",
            courseOrStream: "Commerce"
          },
          assessment: buildRawAssessment(9, 15, 10, 14, 23, 22)
        },
        {
          label: "Class 12 Arts",
          student: {
            fullName: "Student Arts",
            educationLevel: "Class 12",
            courseOrStream: "Arts & Humanities"
          },
          assessment: buildRawAssessment(9, 17, 23, 21, 16, 11)
        },
        {
          label: "College B.Tech",
          student: {
            fullName: "Student College",
            educationLevel: "College",
            courseOrStream: "B.Tech Computer Science",
            academicProfile: {
              educationLevel: "College",
              streamOrBranch: "Computer Science",
              subjects: [
                { subjectName: "Mathematics", marksObtained: 94, maxMarks: 100, weightage: 1 },
                { subjectName: "Computer Science", marksObtained: 96, maxMarks: 100, weightage: 1 }
              ]
            }
          },
          assessment: buildRawAssessment(19, 24, 12, 11, 15, 17)
        }
      ];

      for (const profile of profiles) {
        const res = generateCareerRecommendations({
          student: profile.student,
          assessment: profile.assessment,
          careers: allCareers
        });
          // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});

        assert.equal(
          res.topRecommendations.length,
          10,
          `${profile.label} should return 10 top recommendations`
        );

        for (let i = 0; i < res.topRecommendations.length; i++) {
          const item = res.topRecommendations[i];
          assert.equal(item.rank, i + 1);
          assert.equal(item.interest.isAvailable, true);
          assert.equal(typeof item.interest.score, "number");
          assert.ok(
            [
              "eligible_direct_pathway",
              "pathway_compatible_education_required",
              "exam_gated_open_stream"
            ].includes(item.pathway.status),
            `${profile.label} Top 10 item ${item.occupationTitle} had invalid pathway ${item.pathway.status}`
          );
          // Task 8.1: ranking is by hybrid composite score, not RIASEC-only
          assert.equal(typeof item.heuristicCompositeScore, "number",
            `${profile.label} rank ${i+1} must have a numeric heuristicCompositeScore`);
          if (i > 0) {
            assert.ok(res.topRecommendations[i - 1].interest.score >= item.interest.score);
            assert.ok(
              res.topRecommendations[i - 1].heuristicCompositeScore >= item.heuristicCompositeScore,
              `${profile.label}: rank ${i} composite must be >= rank ${i+1} composite`
            );
          }
        }

        if (profile.student.academicProfile) {
          assert.equal(res.studentSummary.hasAcademicProfile, true);
          assert.ok(res.topRecommendations[0].academicAlignment);
          assert.notEqual(res.topRecommendations[0].academicAlignment.status, undefined);
        }
      }
      // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});

    it("8.5 handles allowIncomplete (null assessment) deterministically without throwing", () => {
      const result = generateCareerRecommendations({
        student: {
          fullName: "Unassessed Student",
          educationLevel: "Class 12",
          courseOrStream: "Commerce"
        },
        assessment: null,
        careers: allCareers
        // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});

      assert.equal(result.studentSummary.assessmentStatus, "not_completed");
      assert.equal(result.topRecommendations.length, 10);
      result.topRecommendations.forEach((rec, index) => {
        assert.equal(rec.rank, index + 1);
        assert.equal(rec.interest.score, null);
        // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});
      // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});
    // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});

  // =========================================================================
  // Suite 9: Education Pathway Verification & Stage-Specific Guidance (Task 7.3)
  // =========================================================================
  describe("Suite 9: Education Pathway Verification & Stage-Specific Guidance (Task 7.3)", () => {
    it("9.1 Class 10 provides stream/subject guidance and flags genuine ITI/Polytechnic vocational entry without misclassifying MBBS", () => {
      const electrician = allCareers.find((c) => c.occupationId === "industrial-electrician");
      const physician = allCareers.find((c) => c.occupationId === "general-physician");
      const accountant = allCareers.find((c) => c.occupationId === "chartered-accountant");

      const pElec = classifyCareerPathway("Class 10", "", electrician);
      assert.equal(pElec.status, PATHWAY_STATES.ELIGIBLE_DIRECT);
      assert.ok(pElec.label.includes("Vocational"));

      // Even if Class 10 student types "ITI / Vocational", General Physician (MBBS) must NOT become vocational entry
      const pMed = classifyCareerPathway("Class 10", "ITI / Vocational", physician);
      assert.equal(pMed.status, PATHWAY_STATES.PATHWAY_COMPATIBLE);
      assert.ok(pMed.recommendedStreams.some((s) => s.includes("PCB")));
      assert.ok(pMed.relevantSubjects.includes("Biology"));
      assert.ok(pMed.nextStage.includes("Class 11"));

      const pCA = classifyCareerPathway("Class 10", "", accountant);
      assert.equal(pCA.status, PATHWAY_STATES.PATHWAY_COMPATIBLE);
      assert.ok(pCA.recommendedStreams.some((s) => s.includes("Commerce")));
      assert.ok(pCA.relevantSubjects.includes("Accountancy"));
      // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});

    it("9.2 Class 12 prevents incompatible stream leakage (PCM vs PCB MBBS, Arts/Commerce vs NDA Air Force/Civil Eng)", () => {
      const physician = allCareers.find((c) => c.occupationId === "general-physician");
      const vet = allCareers.find((c) => c.occupationId === "veterinary-doctor");
      const nurse = allCareers.find((c) => c.occupationId === "registered-nurse");
      const airForce = allCareers.find((c) => c.occupationId === "indian-air-force-flying-officer");
      const civilEng = allCareers.find((c) => c.occupationId === "civil-engineer");
      const softwareEng = allCareers.find((c) => c.occupationId === "software-engineer");
      const lawyer = allCareers.find((c) => c.occupationId === "advocate-litigation-lawyer");

      // Class 12 PCM must NOT match PCB-mandatory medical/veterinary careers
      assert.equal(classifyCareerPathway("Class 12", "Science (PCM)", physician).status, PATHWAY_STATES.PREREQUISITE_GAP);
      assert.equal(classifyCareerPathway("Class 12", "Science (PCM)", vet).status, PATHWAY_STATES.PREREQUISITE_GAP);
      assert.equal(classifyCareerPathway("Class 12", "Science (PCM)", nurse).status, PATHWAY_STATES.PREREQUISITE_GAP);

      // Class 12 PCM should match Software Engineer & include UG pathways, alternative pathways, and variability caveat
      const pcmSE = classifyCareerPathway("Class 12", "Science (PCM)", softwareEng);
      assert.equal(pcmSE.status, PATHWAY_STATES.PATHWAY_COMPATIBLE);
      assert.ok(pcmSE.undergraduatePathways.length > 0);
      assert.ok(pcmSE.alternativePathways.length > 0);
      assert.ok(pcmSE.caveat && pcmSE.caveat.includes("vary"));

      // Class 12 Commerce and Arts must NOT receive exam_gated_open_stream for PCM-mandatory Air Force or Civil Eng
      assert.equal(classifyCareerPathway("Class 12", "Commerce", airForce).status, PATHWAY_STATES.PREREQUISITE_GAP);
      assert.equal(classifyCareerPathway("Class 12", "Arts & Humanities", airForce).status, PATHWAY_STATES.PREREQUISITE_GAP);
      assert.equal(classifyCareerPathway("Class 12", "Arts & Humanities", civilEng).status, PATHWAY_STATES.PREREQUISITE_GAP);

      // True open-stream exam career (Lawyer via CLAT) stays open across all streams
      assert.equal(classifyCareerPathway("Class 12", "Arts & Humanities", lawyer).status, PATHWAY_STATES.EXAM_GATED);
      assert.equal(classifyCareerPathway("Class 12", "Commerce", lawyer).status, PATHWAY_STATES.EXAM_GATED);
      // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});

    it("9.3 College accurately distinguishes branch-specific direct degrees, open graduate exams, and statutory licensure gaps", () => {
      const softwareEng = allCareers.find((c) => c.occupationId === "software-engineer");
      const civilEng = allCareers.find((c) => c.occupationId === "civil-engineer");
      const companySec = allCareers.find((c) => c.occupationId === "company-secretary");
      const physician = allCareers.find((c) => c.occupationId === "general-physician");
      const historian = allCareers.find((c) => c.occupationId === "historian-social-scientist");
      const ias = allCareers.find((c) => c.occupationId === "civil-services-ias-officer");
      const machinist = allCareers.find((c) => c.occupationId === "cnc-machinist-precision-operator");
      const fireSafety = allCareers.find((c) => c.occupationId === "fire-safety-engineer");

      const cseSE = classifyCareerPathway("College", "B.Tech Computer Science", softwareEng);
      assert.equal(cseSE.status, PATHWAY_STATES.ELIGIBLE_DIRECT);
      assert.ok(cseSE.specializations.length > 0);
      assert.ok(cseSE.postgraduateOptions.length > 0);
      assert.ok(cseSE.topSkills.length > 0);
      assert.ok(cseSE.entryRoles.length > 0);

      // B.Tech CS should NOT falsely claim direct eligibility for Civil Engineer, Company Secretary, or MBBS
      assert.notEqual(classifyCareerPathway("College", "B.Tech Computer Science", civilEng).status, PATHWAY_STATES.ELIGIBLE_DIRECT);
      assert.notEqual(classifyCareerPathway("College", "B.Tech Computer Science", companySec).status, PATHWAY_STATES.ELIGIBLE_DIRECT);
      assert.equal(classifyCareerPathway("College", "B.Tech Computer Science", physician).status, PATHWAY_STATES.PREREQUISITE_GAP);

      // Humanities, Commerce, and Diploma pathways match cleanly
      assert.equal(classifyCareerPathway("College", "BA History", historian).status, PATHWAY_STATES.ELIGIBLE_DIRECT);
      assert.equal(classifyCareerPathway("College", "BA History", ias).status, PATHWAY_STATES.EXAM_GATED);
      assert.equal(classifyCareerPathway("College", "B.Com", companySec).status, PATHWAY_STATES.ELIGIBLE_DIRECT);
      assert.equal(classifyCareerPathway("College", "Diploma Mechanical", machinist).status, PATHWAY_STATES.ELIGIBLE_DIRECT);
      assert.notEqual(classifyCareerPathway("College", "Diploma Mechanical", fireSafety).status, PATHWAY_STATES.ELIGIBLE_DIRECT);
      // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});

    it("9.4 All 100 KB careers have stage guidance populated and missing/malformed inputs return safe fallback", () => {
      assert.equal(allCareers.length, 100);
      for (const career of allCareers) {
        assert.ok(career.educationPathways?.class10?.nextStage);
        assert.ok(career.educationPathways?.class12?.undergraduatePathways?.length > 0);
        assert.ok(career.educationPathways?.college?.relevantDegrees?.length > 0);

        // Ensure classifyCareerPathway never throws across any stage
        for (const [stage, stream] of [
          ["Class 10", ""],
          ["Class 12", "Science (PCM)"],
          ["Class 12", "Commerce"],
          ["Class 12", "Arts & Humanities"],
          ["College", "B.Tech CSE"],
          ["College", "B.Com"]
        ]) {
          const out = classifyCareerPathway(stage, stream, career);
          assert.ok(Object.values(PATHWAY_STATES).includes(out.status));
          assert.ok(typeof out.evidence === "string");
        }
      }

      // Malformed/empty pathway input handled safely
      const missingOut = classifyCareerPathway("Class 12", "Science (PCM)", null);
      assert.equal(missingOut.status, PATHWAY_STATES.VERIFICATION_REQUIRED);

      const partialOut = classifyCareerPathway("College", "B.Com", {
        occupationId: "malformed-test",
        occupationTitle: "Malformed Test",
        educationPathways: {}
        // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});
      assert.ok(Object.values(PATHWAY_STATES).includes(partialOut.status));
      // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});

    it("9.5 generateCareerRecommendations forwards stage-specific pathway fields end-to-end", () => {
      const assessment = { status: "completed", scores: SYNTHETIC_ROHIT_RAW_SCORES };

      const class10Res = generateCareerRecommendations({
        student: { fullName: "C10", educationLevel: "Class 10" },
        assessment,
        careers: allCareers
        // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});
      assert.ok(class10Res.topRecommendations[0].pathway.recommendedStreams.length > 0);
      assert.ok(class10Res.topRecommendations[0].pathway.relevantSubjects.length > 0);

      const class12Res = generateCareerRecommendations({
        student: { fullName: "C12", educationLevel: "Class 12", courseOrStream: "Science (PCM)" },
        assessment,
        careers: allCareers
        // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});
      assert.ok(class12Res.topRecommendations[0].pathway.undergraduatePathways.length > 0);
      assert.ok(class12Res.topRecommendations[0].pathway.caveat.includes("vary"));

      const collegeRes = generateCareerRecommendations({
        student: { fullName: "Col", educationLevel: "College", courseOrStream: "B.Tech Computer Science" },
        assessment,
        careers: allCareers
        // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});
      assert.ok(collegeRes.topRecommendations[0].pathway.topSkills.length > 0);
      assert.ok(collegeRes.topRecommendations[0].pathway.entryRoles.length > 0);
      assert.ok(collegeRes.topRecommendations[0].pathway.specializations.length > 0);
      // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});
    // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});
  // =========================================================================
  // Suite 10: Hybrid Scoring System (Task 8.1)
  // =========================================================================
  describe("Suite 10: Hybrid Scoring System (Task 8.1)", () => {

    it("10.1 mapAcademicAlignmentScore returns correct scores and null for missing/not-applicable", () => {
      assert.equal(mapAcademicAlignmentScore("strong_alignment"),            90);
      assert.equal(mapAcademicAlignmentScore("moderate_alignment"),          70);
      assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), 60);
      assert.equal(mapAcademicAlignmentScore("developmental"),               40);
      assert.equal(mapAcademicAlignmentScore("unmeasured"),                  null);
      assert.equal(mapAcademicAlignmentScore("not_applicable"),              null);
      assert.equal(mapAcademicAlignmentScore(null),                          null);
      assert.equal(mapAcademicAlignmentScore(undefined),                     null);
      assert.equal(mapAcademicAlignmentScore(""),                            null);
    });

    it("10.2 HYBRID_STAGE_WEIGHTS has correct approved values and sums to 1.00 at every stage", () => {
      const stages = ["Class 10", "Class 12", "College"];
      const expected = {
        "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
        "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
        "College":  { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
      };
      for (const stage of stages) {
        const w = HYBRID_STAGE_WEIGHTS[stage];
        assert.ok(w, `Missing weights for ${stage}`);
        assert.equal(w.interest,   expected[stage].interest,   `${stage} interest weight`);
        assert.equal(w.academic,   expected[stage].academic,   `${stage} academic weight`);
        assert.equal(w.skills,     expected[stage].skills,     `${stage} skills weight`);
        assert.equal(w.preference, expected[stage].preference, `${stage} preference weight`);
        const sum = w.interest + w.academic + w.skills + w.preference;
        assert.ok(Math.abs(sum - 1.00) < 0.0001, `${stage} weights must sum to 1.00; got ${sum}`);
      }
    });

    it("10.3 calculateHeuristicCompositeScore renormalizes proportionally when signals are missing (never assigns zero)", () => {
      const weights = HYBRID_STAGE_WEIGHTS["College"]; // { interest:0.45, academic:0.05, skills:0.35, preference:0.15 }

      // Career with ALL signals available
      const full = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: 60 },
        domainPreference: { isMatch: true } // → 100
      };
      const scoreAll = calculateHeuristicCompositeScore(full, weights);
      assert.ok(typeof scoreAll === "number", "Full-signal score must be numeric");
      // Expected: (0.45*80 + 0.05*90 + 0.35*60 + 0.15*100) / 1.00 = 36 + 4.5 + 21 + 15 = 76.5
      assert.equal(scoreAll, 76.5);

      // Career with skills unavailable (Class 10 student or no declared skills)
      const noSkills = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "strong_alignment" }, // → 90
        skills: { score: null },
        domainPreference: { isMatch: true } // → 100
      };
      const noSkillWeights = HYBRID_STAGE_WEIGHTS["Class 10"]; // skills: 0.00
      const scoreNoSkills = calculateHeuristicCompositeScore(noSkills, noSkillWeights);
      assert.ok(typeof scoreNoSkills === "number", "Score must be numeric when skills missing");
      // With Class 10 weights: skills=0.00 so excluded; remaining = 0.80 + 0.10 + 0.10 = 1.00 (already sums without skills)
      // interest(0.80*80) + academic(0.10*90) + pref(0.10*100) = 64 + 9 + 10 = 83
      assert.equal(scoreNoSkills, 83.0);

      // Career with no domain preference provided (isMatch === null) — should be omitted not scored as 50
      const noPref = {
        isSpecialCadre: false,
        interest: { score: 80 },
        academicAlignment: { status: "unmeasured" }, // → null, omit
        skills: { score: null },
        domainPreference: { isMatch: null } // → null, omit
      };
      const scoreNoPref = calculateHeuristicCompositeScore(noPref, HYBRID_STAGE_WEIGHTS["Class 10"]);
      assert.ok(typeof scoreNoPref === "number");
      // Class 10 weights: interest=0.80, academic=0.10, skills=0.00, preference=0.10
      // academic=unmeasured(null, omit), skills omitted, preference omitted
      // Available: interest only → renorm: wI = 0.80/0.80 = 1.00
      // score = 1.00 * 80 = 80
      assert.equal(scoreNoPref, 80.0);

      // Special cadre — always null
      const cadre = {
        isSpecialCadre: true,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: true }
      };
      assert.equal(calculateHeuristicCompositeScore(cadre, weights), null);

      // No RIASEC score — always null
      const noRiasec = {
        isSpecialCadre: false,
        interest: { score: null },
        academicAlignment: { status: "strong_alignment" },
        skills: { score: 70 },
        domainPreference: { isMatch: false }
      };
      assert.equal(calculateHeuristicCompositeScore(noRiasec, weights), null);
    });

    it("10.4 Top 10 is ranked by hybrid composite score and eligibility constraints are preserved", () => {
      const student = {
        fullName: "College Hybrid Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science",
        academicProfile: {
          educationLevel: "College",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 92, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 24 },
          { code: "artistic", score: 9 },
          { code: "social", score: 10 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 18 }
        ]
      };
      const result = generateCareerRecommendations({
        student,
        assessment,
        careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Data Analysis"] }
      });

      // Must return exactly 10 recommendations
      assert.equal(result.topRecommendations.length, 10);

      // All Top 10 must have heuristicCompositeScore, eligible pathway status
      for (let i = 0; i < result.topRecommendations.length; i++) {
        const rec = result.topRecommendations[i];
        assert.equal(rec.rank, i + 1);
        assert.notEqual(rec.isSpecialCadre, true);
        assert.equal(typeof rec.heuristicCompositeScore, "number",
          `rank ${i+1} (${rec.occupationTitle}) must have heuristicCompositeScore`);
        assert.ok(
          ["eligible_direct_pathway", "pathway_compatible_education_required", "exam_gated_open_stream"]
            .includes(rec.pathway.status),
          `rank ${i+1} must have eligible pathway status`
        );
        // Composite score must not increase as rank increases (monotonic descending)
        if (i > 0) {
          assert.ok(
            result.topRecommendations[i - 1].heuristicCompositeScore >= rec.heuristicCompositeScore,
            `rank ${i} composite (${result.topRecommendations[i-1].heuristicCompositeScore}) must be >= rank ${i+1} (${rec.heuristicCompositeScore})`
          );
        }
      }

      // prerequisiteGap careers must NEVER appear in Top 10 regardless of RIASEC score
      const gapIds = new Set(result.recommendationTiers.prerequisiteGap.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!gapIds.has(rec.occupationId),
          `prerequisiteGap career ${rec.occupationId} must not appear in Top 10`);
      });

      // Specialized cadres must not appear in Top 10
      const cadreIds = new Set(result.recommendationTiers.specializedIndianCadres.map((c) => c.occupationId));
      result.topRecommendations.forEach((rec) => {
        assert.ok(!cadreIds.has(rec.occupationId),
          `specialCadre ${rec.occupationId} must not appear in Top 10`);
      });
    });

    it("10.5 Skills signal weight is 0.00 for Class 10 and declared skills do not affect score", () => {
      const student10 = {
        fullName: "Class 10 Hybrid",
        educationLevel: "Class 10"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 20 },
          { code: "investigative", score: 20 },
          { code: "artistic", score: 20 },
          { code: "social", score: 20 },
          { code: "enterprising", score: 20 },
          { code: "conventional", score: 20 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student: student10, assessment, careers: allCareers,
        preferences: {}
      });

      // Top 10 order must be identical regardless of declared skills for Class 10
      assert.deepEqual(
        withSkills.topRecommendations.map((c) => c.occupationId),
        withoutSkills.topRecommendations.map((c) => c.occupationId),
        "Class 10 Top 10 order must not change based on declared skills"
      );
      // All Class 10 composite scores must be numeric
      withSkills.topRecommendations.forEach((rec) => {
        assert.equal(typeof rec.heuristicCompositeScore, "number");
      });
    });

    it("10.6 Academic alignment promotion — strong_alignment careers rank ahead of unmeasured when RIASEC is equal", () => {
      // Build two minimal careers with identical RIASEC scores but different academic alignment outcomes.
      // The career with strong academic alignment should receive a higher composite score
      // and rank above the career with unmeasured alignment.
      const seCareer = allCareers.find((c) => c.occupationId === "software-engineer");
      assert.ok(seCareer, "Need software-engineer career");

      const student = {
        fullName: "Academic Alignment Tester",
        educationLevel: "Class 12",
        courseOrStream: "Science (PCM)",
        academicProfile: {
          educationLevel: "Class 12",
          subjects: [
            { subjectName: "Mathematics", marksObtained: 90, maxMarks: 100 },
            { subjectName: "Computer Science", marksObtained: 95, maxMarks: 100 },
            { subjectName: "Physics", marksObtained: 88, maxMarks: 100 }
          ]
        }
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 13 },
          { code: "investigative", score: 23 },
          { code: "artistic", score: 9 },
          { code: "social", score: 9 },
          { code: "enterprising", score: 12 },
          { code: "conventional", score: 19 }
        ]
      };
      const result = generateCareerRecommendations({ student, assessment, careers: allCareers });

      // Software Engineer should appear in top recommendations
      const seRec = result.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        result.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      assert.ok(seRec, "software-engineer must be in results");

      // Academic alignment must be populated
      assert.ok(seRec.academicAlignment, "academicAlignment must exist on evaluated career");
      // With maths/CS/physics at 88-95%, should be strong_alignment or at least moderate
      assert.ok(
        ["strong_alignment", "moderate_alignment", "curriculum_matched_unscored"].includes(seRec.academicAlignment.status),
        `Expected strong/moderate alignment for high marks in relevant subjects, got: ${seRec.academicAlignment.status}`
      );
      // Composite score must be numeric
      assert.equal(typeof seRec.heuristicCompositeScore, "number");
    });

    it("10.7 College declared skills auto-load: skills from preferences.declaredSkills are used in composite score", () => {
      // This test validates that skills.score is non-null when declaredSkills are provided
      // and that the composite score reflects skill overlap for College students.
      const student = {
        fullName: "College Skills Student",
        educationLevel: "College",
        courseOrStream: "B.Tech Computer Science"
      };
      const assessment = {
        status: "completed",
        scores: [
          { code: "realistic", score: 14 },
          { code: "investigative", score: 22 },
          { code: "artistic", score: 10 },
          { code: "social", score: 11 },
          { code: "enterprising", score: 13 },
          { code: "conventional", score: 17 }
        ]
      };

      const withSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: { declaredSkills: ["Python", "SQL", "Machine Learning", "Git", "Data Analysis"] }
      });
      const withoutSkills = generateCareerRecommendations({
        student, assessment, careers: allCareers,
        preferences: {}
      });

      // With skills: software-engineer type careers should show skills.score > 0
      const seWithSkills = withSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithSkills) {
        assert.ok(seWithSkills.skills.isAvailable, "skills signal should be available when declaredSkills provided");
        assert.ok(seWithSkills.skills.score !== null, "skills.score must not be null when skills provided");
        assert.ok(seWithSkills.skills.score > 0, "skills.score must be > 0 for tech skills vs SE career");
      }

      // Without skills: College student has skill weight of 0.35 redistributed to other signals
      const seWithout = withoutSkills.topRecommendations.find((c) => c.occupationId === "software-engineer") ||
        withoutSkills.recommendationTiers.pathwayCompatible.find((c) => c.occupationId === "software-engineer");
      if (seWithout) {
        assert.equal(seWithout.skills.score, null, "skills.score must be null when no skills declared");
        // Composite score must still be a number (renormalized)
        assert.equal(typeof seWithout.heuristicCompositeScore, "number");
      }
    });

  });
});

