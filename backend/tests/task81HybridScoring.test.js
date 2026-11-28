import assert from "node:assert/strict";
import { describe, it } from "node:test";

import Career from "../models/Career.js";
import RiasecAssessment from "../models/RiasecAssessment.js";
import Student from "../models/Student.js";
import {
  HYBRID_STAGE_WEIGHTS,
  calculateHeuristicCompositeScore,
  calculateSkillOverlap,
  getRecommendationsForStudent,
  mapAcademicAlignmentScore,
  selectTopCareerRecommendations
} from "../services/careerRecommendationService.js";

const ELIGIBLE_STATUS = "eligible_direct_pathway";

function eligibleCareer({ id, title, domain, score, skills = null }) {
  return {
    occupationId: id,
    occupationTitle: title,
    domain,
    isSpecialCadre: false,
    pathway: { status: ELIGIBLE_STATUS },
    interest: { score },
    academicAlignment: { status: "unmeasured" },
    skills: { score: skills },
    domainPreference: { isMatch: null }
  };
}

describe("Task 8.1 hybrid recommendation scoring", () => {
  it("uses the approved provisional weights and approved academic mapping", () => {
    assert.deepEqual(HYBRID_STAGE_WEIGHTS, {
      "Class 10": { interest: 0.80, academic: 0.10, skills: 0.00, preference: 0.10 },
      "Class 12": { interest: 0.65, academic: 0.15, skills: 0.08, preference: 0.12 },
      College: { interest: 0.45, academic: 0.05, skills: 0.35, preference: 0.15 }
    });
    assert.equal(mapAcademicAlignmentScore("strong_alignment"), 90);
    assert.equal(mapAcademicAlignmentScore("moderate_alignment"), 70);
    assert.equal(mapAcademicAlignmentScore("developmental"), 40);
    assert.equal(mapAcademicAlignmentScore("curriculum_matched_unscored"), null);
    assert.equal(mapAcademicAlignmentScore("unmeasured"), null);
  });

  it("uses declared-skill coverage, but excludes unavailable skill requirements", () => {
    const measured = calculateSkillOverlap(
      ["Python", "SQL", "python"],
      { technicalSkills: ["Python", "SQL & Database Design", "Git"] }
    );
    assert.equal(measured.score, 100);
    assert.equal(measured.method, "jaccard_coverage");
    assert.equal(measured.declaredCount, 2, "duplicate skills must not distort coverage");

    const unavailable = calculateSkillOverlap(["Python"], { technicalSkills: [] });
    assert.equal(unavailable.score, null);
    assert.equal(unavailable.isAvailable, false);

    const renormalized = calculateHeuristicCompositeScore(
      eligibleCareer({ id: "unmeasured-skills", title: "Unmeasured skills", domain: "Science", score: 80 }),
      HYBRID_STAGE_WEIGHTS.College
    );
    assert.equal(renormalized, 80, "missing skills must not become a zero-score penalty");
  });

  it("keeps a measured zero separate from missing data and preserves Class 10 skills weight at zero", () => {
    const measuredZero = calculateHeuristicCompositeScore(
      eligibleCareer({ id: "zero", title: "Measured zero", domain: "Science", score: 80, skills: 0 }),
      HYBRID_STAGE_WEIGHTS.College
    );
    assert.equal(measuredZero, 45, "a measured no-match legitimately contributes zero at College");

    const class10WithSkills = calculateHeuristicCompositeScore(
      eligibleCareer({ id: "class10-a", title: "A", domain: "Science", score: 80, skills: 100 }),
      HYBRID_STAGE_WEIGHTS["Class 10"]
    );
    const class10WithoutSkills = calculateHeuristicCompositeScore(
      eligibleCareer({ id: "class10-b", title: "B", domain: "Science", score: 80 }),
      HYBRID_STAGE_WEIGHTS["Class 10"]
    );
    assert.equal(class10WithSkills, 80);
    assert.equal(class10WithoutSkills, 80);
  });

  it("ranks Top 10 by hybrid score and cannot promote a prerequisite-gap career", () => {
    const highInterestNoSkills = eligibleCareer({
      id: "interest-first",
      title: "High Interest",
      domain: "Science",
      score: 90,
      skills: 0
    });
    const lowerInterestHighSkills = eligibleCareer({
      id: "hybrid-first",
      title: "High Hybrid",
      domain: "Science",
      score: 85,
      skills: 100
    });
    const prerequisiteGap = {
      ...eligibleCareer({ id: "ineligible", title: "Ineligible", domain: "Science", score: 100, skills: 100 }),
      pathway: { status: "prerequisite_gap_ineligible_stream" }
    };
    for (const item of [highInterestNoSkills, lowerInterestHighSkills, prerequisiteGap]) {
      item.heuristicCompositeScore = calculateHeuristicCompositeScore(item, HYBRID_STAGE_WEIGHTS.College);
    }

    const selected = selectTopCareerRecommendations({
      pathwayCompatible: [highInterestNoSkills, lowerInterestHighSkills],
      examGated: [],
      prerequisiteGap: [prerequisiteGap]
    });
    assert.deepEqual(selected.topRecommendations.map((item) => item.occupationId), ["hybrid-first", "interest-first"]);
    assert.equal(selected.topRecommendations.some((item) => item.occupationId === "ineligible"), false);
  });

  it("keeps an explicit targetDomain as a hard filter", () => {
    const science = eligibleCareer({ id: "science", title: "Science", domain: "Science", score: 70, skills: 0 });
    const arts = eligibleCareer({ id: "arts", title: "Arts", domain: "Arts", score: 95, skills: 100 });
    science.heuristicCompositeScore = calculateHeuristicCompositeScore(science, HYBRID_STAGE_WEIGHTS.College);
    arts.heuristicCompositeScore = calculateHeuristicCompositeScore(arts, HYBRID_STAGE_WEIGHTS.College);

    const selected = selectTopCareerRecommendations(
      { pathwayCompatible: [science, arts], examGated: [] },
      { targetDomain: "Science" }
    );
    assert.deepEqual(selected.topRecommendations.map((item) => item.occupationId), ["science"]);
  });

  it("automatically uses the authenticated College student's persisted declaredSkills", async () => {
    const originalFindById = Student.findById;
    const originalFindAssessment = RiasecAssessment.findOne;
    const originalFindCareer = Career.find;
    const persistedStudent = {
      _id: "507f1f77bcf86cd799439011",
      fullName: "Persisted Skills Student",
      educationLevel: "College",
      courseOrStream: "B.Tech Computer Science",
      declaredSkills: ["Python", "SQL"],
      academicProfile: null
    };
    const assessment = {
      status: "completed",
      scores: [
        { code: "realistic", score: 14 }, { code: "investigative", score: 22 },
        { code: "artistic", score: 10 }, { code: "social", score: 11 },
        { code: "enterprising", score: 13 }, { code: "conventional", score: 17 }
      ]
    };
    const career = {
      occupationId: "persisted-skills-career",
      occupationTitle: "Persisted Skills Career",
      domain: "Science, Technology and IT",
      subDomain: "Software",
      overallVerificationStatus: "verified",
      indianClassification: {},
      riasec: { scores: { realistic: 50, investigative: 90, artistic: 35, social: 30, enterprising: 45, conventional: 60 } },
      educationPathways: {
        class10: { relevantSchoolSubjects: [] },
        class12: { relevantStreams: ["Science with PCM"], entranceExaminations: [] },
        college: { relevantDegrees: ["B.Tech in Computer Science"] }
      },
      skillsAndKnowledge: { technicalSkills: ["Python", "SQL"] },
      careerInfo: {}
    };

    Student.findById = () => ({ lean: async () => persistedStudent });
    RiasecAssessment.findOne = () => ({ sort: () => ({ lean: async () => assessment }) });
    Career.find = () => ({ lean: async () => [career] });
    try {
      const result = await getRecommendationsForStudent(persistedStudent._id);
      const evaluated = [
        ...result.recommendationTiers.pathwayCompatible,
        ...result.recommendationTiers.examGated,
        ...result.recommendationTiers.prerequisiteGap
      ][0];
      assert.equal(result.studentSummary.declaredSkillsCount, 2);
      assert.equal(evaluated.skills.score, 100);
    } finally {
      Student.findById = originalFindById;
      RiasecAssessment.findOne = originalFindAssessment;
      Career.find = originalFindCareer;
    }
  });
});
