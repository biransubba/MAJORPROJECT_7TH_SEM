import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import mongoose from "mongoose";
import config from "../config/env.js";
import Student from "../models/Student.js";
import Career from "../models/Career.js";
import RiasecAssessment from "../models/RiasecAssessment.js";
import {
  evaluateAcademicAlignment,
  normalizeSubjectName
} from "../services/academicAlignmentService.js";
import {
  generateCareerRecommendations,
  getRecommendationsForStudent
} from "../services/careerRecommendationService.js";

const BACKEND_BASE = "http://127.0.0.1:5000/api";
const TEST_EMAIL = `acad_align_${Date.now()}@test.edu`;
const TEST_PASSWORD = "Password123";

// Sample standardized careers for offline testing
const sampleSoftwareEngineer = {
  occupationId: "software-engineer",
  occupationTitle: "Software Engineer / Developer",
  domain: "Science, Technology and IT",
  subDomain: "Software & Web Development",
  overallVerificationStatus: "verified",
  riasec: {
    onetSocCode: "15-1252.00",
    onetTitle: "Software Developers",
    riasecCode: "IRC",
    scores: {
      realistic: 56,
      investigative: 89,
      artistic: 45,
      social: 32,
      enterprising: 40,
      conventional: 68
    }
  },
  educationPathways: {
    class10: {
      relevantSchoolSubjects: ["Mathematics", "Computer Science", "Physics"],
      streamChoices: ["Science (PCM)"],
      guidanceNotes: "Focus on strong quantitative aptitude."
    },
    class12: {
      relevantStreams: ["Science (PCM)"],
      entranceExaminations: [{ name: "JEE Main", conductingBody: "NTA" }]
    },
    college: {
      relevantDegrees: ["B.Tech in Computer Science & Engineering"]
    }
  },
  skillsAndKnowledge: {
    technicalSkills: ["JavaScript", "Python", "Algorithms"]
  }
};

const sampleGeneralPhysician = {
  occupationId: "general-physician",
  occupationTitle: "General Physician (MBBS)",
  domain: "Healthcare and Life Sciences",
  subDomain: "Medicine & Clinical Care",
  overallVerificationStatus: "verified",
  riasec: {
    onetSocCode: "29-1216.00",
    onetTitle: "General Internal Medicine Physicians",
    riasecCode: "ISR",
    scores: {
      realistic: 48,
      investigative: 92,
      artistic: 30,
      social: 82,
      enterprising: 54,
      conventional: 58
    }
  },
  educationPathways: {
    class10: {
      relevantSchoolSubjects: ["Biology", "Chemistry", "Physics"],
      streamChoices: ["Science (PCB)"],
      guidanceNotes: "Foundational life sciences."
    },
    class12: {
      relevantStreams: ["Science (PCB mandatory)"],
      entranceExaminations: [{ name: "NEET-UG", conductingBody: "NTA" }]
    },
    college: {
      relevantDegrees: ["MBBS"]
    }
  },
  skillsAndKnowledge: {
    technicalSkills: ["Clinical Diagnostics", "Pharmacology"]
  }
};

const sampleCivilServicesOfficer = {
  occupationId: "civil-services-ias-officer",
  occupationTitle: "Civil Services Officer (IAS / IPS / IFS)",
  domain: "Law, Government and Public Administration",
  subDomain: "Civil Services & Administration",
  overallVerificationStatus: "verified",
  riasec: {
    onetSocCode: null,
    onetTitle: null,
    riasecCode: null,
    scores: {
      realistic: null,
      investigative: null,
      artistic: null,
      social: null,
      enterprising: null,
      conventional: null
    }
  },
  educationPathways: {
    class10: {
      relevantSchoolSubjects: ["Social Science", "History", "Political Science"],
      streamChoices: ["Any Stream"],
      guidanceNotes: "General awareness and critical reading."
    },
    class12: {
      relevantStreams: ["Any stream (Arts / Commerce / Science)"],
      entranceExaminations: [{ name: "UPSC Civil Services Examination", conductingBody: "UPSC" }]
    },
    college: {
      relevantDegrees: ["Any Bachelor's Degree"]
    }
  },
  skillsAndKnowledge: {
    technicalSkills: ["Public Policy Analysis", "Administrative Leadership"]
  }
};

const sampleCareerWithoutSubjects = {
  occupationId: "specialized-cadre-custom",
  occupationTitle: "Specialized Cadre Trainee",
  domain: "Defence, Security and Public Safety",
  subDomain: "Defence Services",
  overallVerificationStatus: "verified",
  riasec: { scores: null },
  educationPathways: {
    class10: { relevantSchoolSubjects: [] },
    class12: { relevantStreams: ["Any stream"] }
  }
};

const sampleStudentAssessment = {
  status: "completed",
  scores: [
    { code: "realistic", score: 16 },
    { code: "investigative", score: 23 },
    { code: "artistic", score: 10 },
    { code: "social", score: 8 },
    { code: "enterprising", score: 12 },
    { code: "conventional", score: 17 }
  ]
};

describe("Phase 2: Academic Alignment Integration into Career Recommendations", () => {
  let authToken = "";
  let studentId = "";

  before(async () => {
    await mongoose.connect(config.mongodbUri);

    // Register test student
    const regRes = await fetch(`${BACKEND_BASE}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Kavya Subramanian",
        email: TEST_EMAIL,
        password: TEST_PASSWORD,
        educationLevel: "Class 12",
        courseOrStream: "Science PCM"
      })
    });
    assert.equal(regRes.status, 201);
    const regData = await regRes.json();
    authToken = regData.token;
    studentId = regData.student.id;

    // Save a completed RIASEC assessment for test student
    await RiasecAssessment.create({
      student: studentId,
      provider: "onet_web_services",
      assessmentType: "mini_ip_30",
      status: "completed",
      scores: [
        { code: "realistic", title: "Realistic", score: 16 },
        { code: "investigative", title: "Investigative", score: 23 },
        { code: "artistic", title: "Artistic", score: 10 },
        { code: "social", title: "Social", score: 8 },
        { code: "enterprising", title: "Enterprising", score: 12 },
        { code: "conventional", title: "Conventional", score: 17 }
      ],
      completedAt: new Date()
    });
  });

  after(async () => {
    await Student.deleteMany({ email: TEST_EMAIL });
    await RiasecAssessment.deleteMany({ student: studentId });
    await mongoose.disconnect();
  });

  // Scenario 1: Student with no academic profile
  it("Scenario 1: Handles student with no academic profile gracefully without errors", () => {
    const student = {
      fullName: "No Profile Student",
      educationLevel: "Class 12",
      courseOrStream: "Science PCM",
      academicProfile: null
    };

    const recs = generateCareerRecommendations({
      student,
      assessment: sampleStudentAssessment,
      careers: [sampleSoftwareEngineer, sampleGeneralPhysician],
      preferences: {}
    });

    assert.ok(recs);
    assert.equal(recs.studentSummary.hasAcademicProfile, false);
    assert.equal(recs.academicProfileSummary.hasData, false);

    const sw = recs.recommendationTiers.pathwayCompatible[0];
    assert.equal(sw.academicAlignment.status, "unmeasured");
    assert.equal(sw.academicAlignment.statusLabel, "Academic Readiness Unmeasured");
    assert.ok(sw.academicAlignment.explanation.includes("Complete your Indian Academic Profile"));
  });

  // Scenario 2: Empty subject marks
  it("Scenario 2: Handles empty subject marks without treating them as zero", () => {
    const profile = {
      educationLevel: "Class 12",
      stream: "Science PCM",
      subjects: [
        { subjectName: "Mathematics", marksObtained: null, maxMarks: null, percentage: null },
        { subjectName: "Physics", marksObtained: null, maxMarks: null, percentage: null }
      ]
    };

    const result = evaluateAcademicAlignment(profile, sampleSoftwareEngineer);
    assert.equal(result.status, "curriculum_matched_unscored");
    assert.equal(result.statusLabel, "Relevant Subjects Studied (Unscored)");
    assert.equal(result.averageMatchedPercentage, null);
    assert.deepEqual(result.strongSubjects, []);
    assert.deepEqual(result.developmentalSubjects, []);
    assert.equal(result.matchedSubjects.length, 2);
    assert.ok(!JSON.stringify(result).includes("0%"));
  });

  // Scenario 3: Partial marks
  it("Scenario 3: Evaluates partial marks safely without penalizing unmeasured subjects", () => {
    const profile = {
      educationLevel: "Class 12",
      stream: "Science PCM",
      subjects: [
        { subjectName: "Mathematics", percentage: 92 },
        { subjectName: "English Core", percentage: 85 }
        // Physics and Computer Science left unmeasured
      ]
    };

    const result = evaluateAcademicAlignment(profile, sampleSoftwareEngineer);
    assert.equal(result.matchedSubjects.length, 1); // Mathematics matched
    assert.equal(result.strongSubjects.length, 1);
    assert.equal(result.averageMatchedPercentage, 92);
    assert.ok(result.unmeasuredSubjects.includes("Computer Science"));
    assert.ok(result.unmeasuredSubjects.includes("Physics"));
  });

  // Scenario 4: Common subject aliases
  it("Scenario 4: Confidently normalizes equivalent Indian curriculum aliases", () => {
    assert.equal(normalizeSubjectName("Maths").canonical, "Mathematics");
    assert.equal(normalizeSubjectName("Applied Mathematics").canonical, "Mathematics");
    assert.equal(normalizeSubjectName("English Core").canonical, "English");
    assert.equal(normalizeSubjectName("CS").canonical, "Computer Science");
    assert.equal(normalizeSubjectName("Computer Science / Elective").canonical, "Computer Science");
    assert.equal(normalizeSubjectName("Accounts").canonical, "Accountancy");
    assert.equal(normalizeSubjectName("Life Sciences").canonical, "Biology");
    assert.equal(normalizeSubjectName("EVS").canonical, "Environmental Science");
  });

  // Scenario 5: Uncertain subject aliases
  it("Scenario 5: Flags related but non-identical subjects as uncertain matches", () => {
    const profile = {
      educationLevel: "Class 12",
      stream: "Commerce with Informatics Practices",
      subjects: [{ subjectName: "Informatics Practices", percentage: 88 }]
    };

    const result = evaluateAcademicAlignment(profile, sampleSoftwareEngineer);
    // Career requires Computer Science; student has Informatics Practices
    assert.equal(result.uncertainMatches.length, 1);
    assert.equal(result.uncertainMatches[0].requiredCareerSubject, "Computer Science");
    assert.equal(result.uncertainMatches[0].recordedStudentSubject, "Informatics Practices");
    assert.ok(result.uncertainMatches[0].note.includes("closely related"));
  });

  // Scenario 6: High marks in relevant subjects
  it("Scenario 6: Correctly assigns strong_alignment when recorded marks are >= 75%", () => {
    const profile = {
      educationLevel: "Class 12",
      stream: "Science PCM",
      subjects: [
        { subjectName: "Mathematics", percentage: 95 },
        { subjectName: "Physics", percentage: 88 }
      ]
    };

    const result = evaluateAcademicAlignment(profile, sampleSoftwareEngineer);
    assert.equal(result.status, "strong_alignment");
    assert.equal(result.badgeColor, "emerald");
    assert.equal(result.strongSubjects.length, 2);
    assert.equal(result.developmentalSubjects.length, 0);
    assert.ok(result.explanation.includes("Supported by strong recorded performance"));
  });

  // Scenario 7: Low marks in relevant subjects
  it("Scenario 7: Assigns developmental status with supportive advice without penalizing", () => {
    const profile = {
      educationLevel: "Class 12",
      stream: "Science PCB",
      subjects: [
        { subjectName: "Biology", percentage: 85 },
        { subjectName: "Chemistry", percentage: 52 },
        { subjectName: "Physics", percentage: 54 }
      ]
    };

    const result = evaluateAcademicAlignment(profile, sampleGeneralPhysician);
    assert.equal(result.status, "developmental");
    assert.equal(result.badgeColor, "amber");
    assert.equal(result.strongSubjects.length, 1); // Biology (85%)
    assert.equal(result.developmentalSubjects.length, 2); // Chemistry (52%), Physics (54%)
    assert.ok(result.explanation.includes("valuable academic reinforcement"));
  });

  // Scenario 8: Missing career subjects
  it("Scenario 8: Returns not_applicable when a career defines no school subjects", () => {
    const profile = {
      subjects: [{ subjectName: "Mathematics", percentage: 90 }]
    };

    const result = evaluateAcademicAlignment(profile, sampleCareerWithoutSubjects);
    assert.equal(result.status, "not_applicable");
    assert.equal(result.statusLabel, "Subject Alignment Not Applicable");
  });

  // Scenario 9: Missing student subjects
  it("Scenario 9: Returns unmeasured when student subjects array is completely empty", () => {
    const profile = { subjects: [] };
    const result = evaluateAcademicAlignment(profile, sampleSoftwareEngineer);
    assert.equal(result.status, "unmeasured");
    assert.equal(result.hasData, false);
    assert.equal(result.unmeasuredSubjects.length, 3);
  });

  // Scenario 10: Multiple education levels
  it("Scenario 10: Functions correctly across Class 10, Class 12, and College students", () => {
    const stages = ["Class 10", "Class 12", "College"];
    stages.forEach((stage) => {
      const student = {
        fullName: `${stage} Student`,
        educationLevel: stage,
        courseOrStream: stage === "Class 10" ? "General" : "Science PCM",
        academicProfile: {
          subjects: [{ subjectName: "Mathematics", percentage: 88 }]
        }
      };

      const recs = generateCareerRecommendations({
        student,
        assessment: sampleStudentAssessment,
        careers: [sampleSoftwareEngineer],
        preferences: {}
      });

      assert.ok(recs);
      const career = recs.recommendationTiers.pathwayCompatible[0];
      assert.ok(career.academicAlignment);
      assert.equal(career.academicAlignment.matchedSubjects[0].subjectName, "Mathematics");
    });
  });

  // Scenario 11: Existing pathway-gap careers
  it("Scenario 11: Retains prerequisite_gap classification independently of high academic marks", () => {
    const student = {
      fullName: "Commerce Student with High Math",
      educationLevel: "Class 12",
      courseOrStream: "Commerce",
      academicProfile: {
        subjects: [
          { subjectName: "Mathematics", percentage: 98 },
          { subjectName: "Biology", percentage: 95 }
        ]
      }
    };

    const recs = generateCareerRecommendations({
      student,
      assessment: sampleStudentAssessment,
      careers: [sampleGeneralPhysician],
      preferences: {}
    });

    // Commerce student aiming for General Physician MUST remain in prerequisiteGap tier
    assert.equal(recs.recommendationTiers.prerequisiteGap.length, 1);
    const physician = recs.recommendationTiers.prerequisiteGap[0];
    assert.ok(physician.pathway.status.includes("prerequisite_gap"));
    // But academic alignment accurately reports strong marks
    assert.equal(physician.academicAlignment.strongSubjects.length, 1); // Biology
  });

  // Scenario 12: Specialized careers
  it("Scenario 12: Handles specialized Indian cadres safely with null RIASEC and academic alignment", () => {
    const student = {
      fullName: "Aspirant",
      educationLevel: "Class 12",
      courseOrStream: "Humanities",
      academicProfile: {
        subjects: [
          { subjectName: "History", percentage: 88 },
          { subjectName: "Political Science", percentage: 92 }
        ]
      }
    };

    const recs = generateCareerRecommendations({
      student,
      assessment: sampleStudentAssessment,
      careers: [sampleCivilServicesOfficer],
      preferences: {}
    });

    assert.equal(recs.recommendationTiers.specializedIndianCadres.length, 1);
    const ias = recs.recommendationTiers.specializedIndianCadres[0];
    assert.equal(ias.isSpecialCadre, true);
    assert.equal(ias.interest.score, null);
    assert.equal(ias.academicAlignment.strongSubjects.length, 2);
  });

  // Scenario 13: Academic information does not alter RIASEC score
  it("Scenario 13: RIASEC interest scores are identical with or without academic profile", () => {
    const studentWithoutAcademics = {
      fullName: "Student",
      educationLevel: "Class 12",
      courseOrStream: "Science PCM",
      academicProfile: null
    };

    const studentWithLowAcademics = {
      ...studentWithoutAcademics,
      academicProfile: {
        subjects: [
          { subjectName: "Mathematics", percentage: 35 },
          { subjectName: "Physics", percentage: 40 }
        ]
      }
    };

    const studentWithHighAcademics = {
      ...studentWithoutAcademics,
      academicProfile: {
        subjects: [
          { subjectName: "Mathematics", percentage: 99 },
          { subjectName: "Physics", percentage: 98 }
        ]
      }
    };

    const recsNo = generateCareerRecommendations({
      student: studentWithoutAcademics,
      assessment: sampleStudentAssessment,
      careers: [sampleSoftwareEngineer],
      preferences: {}
    });

    const recsLow = generateCareerRecommendations({
      student: studentWithLowAcademics,
      assessment: sampleStudentAssessment,
      careers: [sampleSoftwareEngineer],
      preferences: {}
    });

    const recsHigh = generateCareerRecommendations({
      student: studentWithHighAcademics,
      assessment: sampleStudentAssessment,
      careers: [sampleSoftwareEngineer],
      preferences: {}
    });

    const scoreNo = recsNo.recommendationTiers.pathwayCompatible[0].interest.score;
    const scoreLow = recsLow.recommendationTiers.pathwayCompatible[0].interest.score;
    const scoreHigh = recsHigh.recommendationTiers.pathwayCompatible[0].interest.score;

    assert.equal(scoreLow, scoreNo);
    assert.equal(scoreHigh, scoreNo);
  });

  // Scenario 14: Academic information does not alter career ordering
  it("Scenario 14: Career ordering within tiers remains strictly identical regardless of marks", () => {
    const multiCareers = [
      sampleSoftwareEngineer, // Higher RIASEC fit for assessment scores
      {
        ...sampleSoftwareEngineer,
        occupationId: "data-analyst",
        occupationTitle: "Data Analyst",
        riasec: {
          scores: { realistic: 30, investigative: 75, artistic: 30, social: 40, enterprising: 60, conventional: 85 }
        },
        educationPathways: {
          class10: { relevantSchoolSubjects: ["Mathematics", "Statistics"] },
          class12: { relevantStreams: ["Science (PCM)"] },
          college: { relevantDegrees: ["B.Sc Statistics", "BCA"] }
        }
      }
    ];

    // Case A: Student with marks inverted (99% in Data Analyst subjects, 40% in Software Engineer subjects)
    const invertedMarksStudent = {
      fullName: "Inverted Student",
      educationLevel: "Class 12",
      courseOrStream: "Science PCM",
      academicProfile: {
        subjects: [
          { subjectName: "Statistics", percentage: 99 },
          { subjectName: "Mathematics", percentage: 40 }
        ]
      }
    };

    const baselineStudent = {
      fullName: "Baseline Student",
      educationLevel: "Class 12",
      courseOrStream: "Science PCM",
      academicProfile: null
    };

    const recsBaseline = generateCareerRecommendations({
      student: baselineStudent,
      assessment: sampleStudentAssessment,
      careers: multiCareers,
      preferences: {}
    });

    const recsInverted = generateCareerRecommendations({
      student: invertedMarksStudent,
      assessment: sampleStudentAssessment,
      careers: multiCareers,
      preferences: {}
    });

    const baselineIds = recsBaseline.recommendationTiers.pathwayCompatible.map((c) => c.occupationId);
    const invertedIds = recsInverted.recommendationTiers.pathwayCompatible.map((c) => c.occupationId);

    // Assert that the exact ordering is preserved despite marks!
    assert.deepEqual(invertedIds, baselineIds);
  });

  // Scenario 15: Existing tier partitioning remains unchanged
  it("Scenario 15: Career tier distribution is identical with and without academic profile", () => {
    const student = {
      fullName: "Tier Test Student",
      educationLevel: "Class 12",
      courseOrStream: "Science PCM",
      academicProfile: {
        subjects: [
          { subjectName: "Mathematics", percentage: 90 },
          { subjectName: "Biology", percentage: 90 }
        ]
      }
    };

    const recsWith = generateCareerRecommendations({
      student,
      assessment: sampleStudentAssessment,
      careers: [sampleSoftwareEngineer, sampleGeneralPhysician, sampleCivilServicesOfficer],
      preferences: {}
    });

    const recsWithout = generateCareerRecommendations({
      student: { ...student, academicProfile: null },
      assessment: sampleStudentAssessment,
      careers: [sampleSoftwareEngineer, sampleGeneralPhysician, sampleCivilServicesOfficer],
      preferences: {}
    });

    assert.equal(
      recsWith.recommendationTiers.pathwayCompatible.length,
      recsWithout.recommendationTiers.pathwayCompatible.length
    );
    assert.equal(
      recsWith.recommendationTiers.prerequisiteGap.length,
      recsWithout.recommendationTiers.prerequisiteGap.length
    );
    assert.equal(
      recsWith.recommendationTiers.specializedIndianCadres.length,
      recsWithout.recommendationTiers.specializedIndianCadres.length
    );
  });

  // REST API End-to-End Verification
  it("REST API: Returns academicProfileSummary and enriched academicAlignment for authenticated student", async () => {
    // 1. Save academic profile for test student via PUT /api/academic/profile
    const saveProfileRes = await fetch(`${BACKEND_BASE}/academic/profile`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${authToken}`
      },
      body: JSON.stringify({
        educationLevel: "Class 12",
        stream: "Science PCM",
        boardOrUniversity: "CBSE",
        subjects: [
          { subjectName: "Mathematics", marksObtained: 94, maxMarks: 100, confidence: "High" },
          { subjectName: "Physics", marksObtained: 86, maxMarks: 100, confidence: "High" },
          { subjectName: "Chemistry", marksObtained: 58, maxMarks: 100, confidence: "Medium" }
        ],
        attendancePercentage: 90,
        dailyStudyHours: 4.5
      })
    });
    assert.equal(saveProfileRes.status, 200);

    // 2. Request recommendations via POST /api/recommendations/careers
    const recRes = await fetch(`${BACKEND_BASE}/recommendations/careers`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${authToken}`
      },
      body: JSON.stringify({})
    });

    assert.equal(recRes.status, 200);
    const recData = await recRes.json();
    assert.equal(recData.status, "ok");
    assert.ok(recData.data.academicProfileSummary);
    assert.equal(recData.data.academicProfileSummary.hasData, true);
    assert.equal(recData.data.academicProfileSummary.overallAveragePercentage, 79.3);

    // Check first career card
    const firstCareer = recData.data.recommendationTiers.pathwayCompatible[0];
    assert.ok(firstCareer);
    assert.ok(firstCareer.academicAlignment);
    assert.ok(["strong_alignment", "moderate_alignment", "developmental", "unmeasured"].includes(firstCareer.academicAlignment.status));
    assert.ok(firstCareer.explanation.matchFactors);
  });
});
