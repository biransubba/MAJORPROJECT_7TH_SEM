import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import mongoose from "mongoose";
import config from "../config/env.js";
import Career, {
  CAREER_DOMAINS,
  MAPPING_CONFIDENCE_LEVELS,
  SOURCE_TYPES,
  VERIFICATION_STATUSES
} from "../models/Career.js";

function createValidCareerPayload(overrides = {}) {
  return {
    occupationId: "test-software-engineer-general",
    occupationTitle: "Software Engineer",
    alternativeTitles: ["Software Developer", "Full Stack Developer"],
    domain: "Science, Technology and IT",
    subDomain: "Software Development",
    shortDescription: "Designs, develops, tests, and maintains software applications and systems across platforms.",
    detailedDescription: "Software Engineers apply computer science principles and programming languages to architect, develop, test, and maintain robust software solutions for enterprise, web, mobile, and embedded platforms.",
    indianClassification: {
      country: "IN",
      ncoCode: "2512.0101",
      ncoTitle: "Software Developer",
      ncoDivision: "2",
      ncoSubDivision: "25",
      ncoGroup: "251",
      ncoUnitGroup: "2512",
      ncsJobRoleCode: "IT/SoftDev/01",
      ministryOrSector: "Ministry of Electronics and Information Technology",
      typicalEmployerTypes: ["IT Services", "Product Companies", "Startups", "Public Sector Enterprises"],
      mappingConfidence: "direct",
      mappingVerificationStatus: "verified",
      mappingEvidence: "Matched directly to official NCO-2015 8-digit code 2512.0101.",
      mappingReviewerNotes: "Direct alignment verified with DGE NCO-2015 Vol 1 & 2."
    },
    riasec: {
      onetSocCode: "15-1252.00",
      onetTitle: "Software Developers",
      riasecCode: "IRC",
      scores: {
        realistic: 38,
        investigative: 83,
        artistic: 41,
        social: 25,
        enterprising: 48,
        conventional: 60
      },
      riasecSource: "onet_web_services_v2",
      riasecSourceVersion: "O*NET 31.0",
      riasecVerificationStatus: "verified"
    },
    educationPathways: {
      class10: {
        streamChoices: ["Science (PCM preferred)"],
        nextStage: "Class 11 Science with Mathematics",
        relevantSchoolSubjects: ["Mathematics", "Computer Science", "Physics"],
        guidanceNotes: "Develop strong foundational competence in algebra, geometry, and basic programming logic."
      },
      class12: {
        relevantStreams: ["Science (PCM)"],
        undergraduatePathways: ["B.Tech / B.E. in Computer Science & Engineering", "BCA", "B.Sc Computer Science"],
        entranceExaminations: [
          {
            name: "JEE Main",
            conductingBody: "National Testing Agency (NTA)",
            frequency: "Annual (2 sessions)",
            scope: "National level engineering entrance",
            verified: true
          }
        ],
        alternativePathways: ["3-year Polytechnic Diploma in Computer Engineering with Lateral Entry to B.Tech 2nd year"],
        guidanceNotes: "Prepare for national/state engineering entrance exams (JEE Main, BITSAT, State CETs)."
      },
      college: {
        relevantDegrees: [
          "B.Tech in Computer Science and Engineering",
          "B.E. in Information Technology",
          "BCA followed by MCA"
        ],
        specializations: ["Cloud Computing", "Distributed Systems", "Full Stack Web Engineering"],
        postgraduateOptions: ["M.Tech in CSE", "MS in Computer Science"],
        certifications: ["AWS Certified Solutions Architect", "CKA - Certified Kubernetes Administrator"],
        professionalQualifications: [],
        guidanceNotes: "Build practical software projects, maintain GitHub portfolios, and secure software internships."
      }
    },
    skillsAndKnowledge: {
      technicalSkills: ["Data Structures & Algorithms", "JavaScript/TypeScript", "Python", "Database Design", "REST APIs"],
      softSkills: ["Analytical Thinking", "Complex Problem Solving", "Effective Communication", "Team Collaboration"],
      knowledgeAreas: ["Computer Science", "Software Engineering Methodologies", "Computer Networking"],
      workActivities: ["Writing clean, scalable code", "Conducting code reviews", "Troubleshooting production defects"],
      toolsAndTechnology: ["Git", "Docker", "Node.js", "PostgreSQL", "Linux CLI"]
    },
    careerInfo: {
      typicalResponsibilities: [
        "Design scalable microservices and database schemas",
        "Write unit, integration, and end-to-end tests",
        "Collaborate with product managers and UX designers"
      ],
      workEnvironment: {
        setting: "Corporate office or remote home office",
        physicalDemands: "Low (predominantly seated desk work)",
        workPace: "Moderate to fast-paced agile sprint cycles",
        travelRequirement: "Minimal to none"
      },
      employmentSectors: ["Information Technology", "Financial Technology", "E-Commerce", "Healthcare Technology"],
      progressionPaths: [
        {
          stage: "Entry Level",
          typicalRole: "Associate Software Engineer / Junior Developer",
          experienceYears: "0-2 years",
          keyResponsibilities: "Feature implementation, bug fixing, and unit test authoring under senior guidance."
        },
        {
          stage: "Mid Level",
          typicalRole: "Software Engineer / SDE-II",
          experienceYears: "2-5 years",
          keyResponsibilities: "End-to-end feature ownership, component architecture, and mentoring junior engineers."
        },
        {
          stage: "Senior Level",
          typicalRole: "Senior Software Engineer / Tech Lead",
          experienceYears: "5-8+ years",
          keyResponsibilities: "High-level architecture, system design, technical strategy, and engineering mentorship."
        }
      ],
      relatedOccupations: ["test-mobile-app-developer", "test-devops-engineer", "test-data-engineer"]
    },
    sources: [
      {
        sourceType: "nco_2015",
        sourceName: "National Classification of Occupations 2015 (DGE, MoLE)",
        sourceUrl: "https://www.dge.gov.in/nco-2015",
        publicationOrVersion: "NCO-2015 Vol 1 & 2",
        retrievalDate: new Date("2026-11-18"),
        fieldsSupported: ["indianClassification.ncoCode", "indianClassification.ncoTitle"]
      },
      {
        sourceType: "onet_v2",
        sourceName: "O*NET Web Services v2 API",
        sourceUrl: "https://api-v2.onetcenter.org/online/occupations/15-1252.00",
        publicationOrVersion: "O*NET 31.0 Database",
        retrievalDate: new Date("2026-11-18"),
        fieldsSupported: ["riasec.onetSocCode", "riasec.scores", "riasec.riasecCode"]
      }
    ],
    overallVerificationStatus: "verified",
    verifiedFields: [
      "occupationTitle",
      "indianClassification.ncoCode",
      "riasec.onetSocCode",
      "riasec.scores",
      "educationPathways.class12.entranceExaminations"
    ],
    reviewerNotes: "Validated against official DGE NCO-2015 and O*NET v2 API.",
    occupationDataVersion: "1.0.0",
    lastVerifiedAt: new Date("2026-11-18"),
    ...overrides
  };
}

describe("Task 7.2: Career Mongoose Model Schema & Validation Suite", () => {
  before(async () => {
    if (mongoose.connection.readyState !== 1) {
      await mongoose.connect(config.mongodbUri);
    }
    // Ensure all schema indexes are synced in MongoDB
    await Career.syncIndexes();
    // Clean any pre-existing test records
    await Career.deleteMany({ occupationId: /^test-/ });
  });

  after(async () => {
    // Delete all test documents created during testing
    await Career.deleteMany({ occupationId: /^test-/ });
    // Verify collection has no lingering test documents
    const remainingTestCount = await Career.countDocuments({ occupationId: /^test-/ });
    assert.equal(remainingTestCount, 0, "All test career records must be cleaned up");
    await mongoose.disconnect();
  });

  // Test 1: Verified occupation passes validation
  it("Scenario 1: Verified occupation passes schema validation", async () => {
    const payload = createValidCareerPayload();
    const career = new Career(payload);

    await career.validate();
    assert.equal(career.occupationId, "test-software-engineer-general");
    assert.equal(career.domain, "Science, Technology and IT");
    assert.equal(career.overallVerificationStatus, "verified");
    assert.equal(career.indianClassification.ncoCode, "2512.0101");
    assert.equal(career.riasec.onetSocCode, "15-1252.00");
    assert.equal(career.riasec.scores.investigative, 83);
  });

  // Test 2: Occupation with null NCO code passes validation when verification status is pending_review
  it("Scenario 2: Occupation with null NCO code passes validation when verification status is pending_review", async () => {
    const payload = createValidCareerPayload({
      occupationId: "test-data-scientist-emerging",
      occupationTitle: "Data Scientist",
      indianClassification: {
        country: "IN",
        ncoCode: null,
        ncoTitle: null,
        ncoDivision: null,
        ncoSubDivision: null,
        ncoGroup: null,
        ncoUnitGroup: null,
        ncsJobRoleCode: "",
        ministryOrSector: "Ministry of Electronics and Information Technology",
        typicalEmployerTypes: ["Tech Firms", "Analytics Consultancies"],
        mappingConfidence: "direct",
        mappingVerificationStatus: "pending_review",
        mappingEvidence: "No dedicated 8-digit NCO-2015 code published; categorized under broader computing professionals pending review.",
        mappingReviewerNotes: "NCO-2015 lacks granular 8-digit unit code for Data Scientist."
      },
      overallVerificationStatus: "pending_review"
    });

    const career = new Career(payload);
    await career.validate();
    assert.equal(career.indianClassification.ncoCode, null);
    assert.equal(career.indianClassification.mappingVerificationStatus, "pending_review");
    assert.equal(career.overallVerificationStatus, "pending_review");
  });

  // Test 3: Custom Indian occupation with null O*NET code passes validation
  it("Scenario 3: Custom Indian occupation with null O*NET code passes validation", async () => {
    const payload = createValidCareerPayload({
      occupationId: "test-civil-services-ias-officer",
      occupationTitle: "Civil Services Officer (IAS / IPS / IFS)",
      domain: "Law, Government and Public Administration",
      subDomain: "Public Administration & Governance",
      indianClassification: {
        country: "IN",
        ncoCode: "1112.0100",
        ncoTitle: "Senior Government Officials",
        ncoDivision: "1",
        ncoSubDivision: "11",
        ncoGroup: "111",
        ncoUnitGroup: "1112",
        ncsJobRoleCode: "",
        ministryOrSector: "Ministry of Personnel, Public Grievances and Pensions",
        typicalEmployerTypes: ["Union Government", "State Governments"],
        mappingConfidence: "custom_indian",
        mappingVerificationStatus: "verified",
        mappingEvidence: "NCO-2015 1112.0100 Senior Government Officials.",
        mappingReviewerNotes: "Indian constitutional civil service cadre with no US O*NET counterpart."
      },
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
        },
        riasecSource: "onet_web_services_v2",
        riasecSourceVersion: "O*NET 31.0",
        riasecVerificationStatus: "verified"
      },
      overallVerificationStatus: "verified"
    });

    const career = new Career(payload);
    await career.validate();
    assert.equal(career.riasec.onetSocCode, null);
    assert.equal(career.riasec.riasecCode, null);
    assert.equal(career.riasec.scores.realistic, null);
    assert.equal(career.indianClassification.mappingConfidence, "custom_indian");
    assert.equal(career.overallVerificationStatus, "verified");
  });

  // Test 4: Invalid career domain is rejected with ValidationError
  it("Scenario 4: Invalid career domain is rejected with ValidationError", async () => {
    const payload = createValidCareerPayload({
      occupationId: "test-invalid-domain",
      domain: "Intergalactic Space Mining" // Invalid domain not in CAREER_DOMAINS
    });

    const career = new Career(payload);
    await assert.rejects(
      async () => {
        await career.validate();
      },
      (err) => {
        assert.ok(err instanceof mongoose.Error.ValidationError);
        assert.ok(err.errors.domain);
        return true;
      }
    );
  });

  // Test 5: Invalid verification status is rejected with ValidationError
  it("Scenario 5: Invalid verification status is rejected with ValidationError", async () => {
    const payload = createValidCareerPayload({
      occupationId: "test-invalid-status",
      overallVerificationStatus: "definitely_approved" // Not in VERIFICATION_STATUSES
    });

    const career = new Career(payload);
    await assert.rejects(
      async () => {
        await career.validate();
      },
      (err) => {
        assert.ok(err instanceof mongoose.Error.ValidationError);
        assert.ok(err.errors.overallVerificationStatus);
        return true;
      }
    );

    // Also test invalid mappingConfidence
    const invalidMapping = createValidCareerPayload({
      occupationId: "test-invalid-mapping",
      indianClassification: {
        ...createValidCareerPayload().indianClassification,
        mappingConfidence: "somewhat_close"
      }
    });
    const careerMapping = new Career(invalidMapping);
    await assert.rejects(
      async () => {
        await careerMapping.validate();
      },
      (err) => {
        assert.ok(err instanceof mongoose.Error.ValidationError);
        assert.ok(err.errors["indianClassification.mappingConfidence"]);
        return true;
      }
    );
  });

  // Test 6: Invalid RIASEC scores are rejected
  it("Scenario 6: Invalid RIASEC scores (< 0 or > 100) are rejected with ValidationError", async () => {
    // Negative score
    const negativeScorePayload = createValidCareerPayload({
      occupationId: "test-negative-score",
      riasec: {
        ...createValidCareerPayload().riasec,
        scores: {
          ...createValidCareerPayload().riasec.scores,
          realistic: -5
        }
      }
    });

    const careerNegative = new Career(negativeScorePayload);
    await assert.rejects(
      async () => {
        await careerNegative.validate();
      },
      (err) => {
        assert.ok(err instanceof mongoose.Error.ValidationError);
        assert.ok(err.errors["riasec.scores.realistic"]);
        return true;
      }
    );

    // Score above 100
    const overMaxScorePayload = createValidCareerPayload({
      occupationId: "test-overmax-score",
      riasec: {
        ...createValidCareerPayload().riasec,
        scores: {
          ...createValidCareerPayload().riasec.scores,
          investigative: 105
        }
      }
    });

    const careerOverMax = new Career(overMaxScorePayload);
    await assert.rejects(
      async () => {
        await careerOverMax.validate();
      },
      (err) => {
        assert.ok(err instanceof mongoose.Error.ValidationError);
        assert.ok(err.errors["riasec.scores.investigative"]);
        return true;
      }
    );
  });

  // Test 7: Missing required occupation fields are rejected
  it("Scenario 7: Missing required occupation fields are rejected with ValidationError", async () => {
    const requiredFields = [
      "occupationId",
      "occupationTitle",
      "domain",
      "subDomain",
      "shortDescription",
      "detailedDescription"
    ];

    for (const field of requiredFields) {
      const payload = createValidCareerPayload();
      delete payload[field];
      const career = new Career(payload);

      await assert.rejects(
        async () => {
          await career.validate();
        },
        (err) => {
          assert.ok(err instanceof mongoose.Error.ValidationError);
          assert.ok(err.errors[field], `Expected ValidationError for missing field: ${field}`);
          return true;
        }
      );
    }

    // Short description exceeding 400 characters is rejected
    const longDescPayload = createValidCareerPayload({
      occupationId: "test-long-description",
      shortDescription: "A".repeat(401)
    });
    const careerLongDesc = new Career(longDescPayload);
    await assert.rejects(
      async () => {
        await careerLongDesc.validate();
      },
      (err) => {
        assert.ok(err instanceof mongoose.Error.ValidationError);
        assert.ok(err.errors.shortDescription);
        return true;
      }
    );
  });

  // Test 8: Duplicate prevention / index definitions are correct
  it("Scenario 8: Duplicate occupationId is rejected by MongoDB unique index", async () => {
    const dupOccupationId = "test-duplicate-slug";
    const doc1 = new Career(
      createValidCareerPayload({
        occupationId: dupOccupationId,
        occupationTitle: "Original Software Engineer"
      })
    );

    await doc1.save();

    const doc2 = new Career(
      createValidCareerPayload({
        occupationId: dupOccupationId,
        occupationTitle: "Duplicate Software Engineer"
      })
    );

    await assert.rejects(
      async () => {
        await doc2.save();
      },
      (err) => {
        // MongoDB duplicate key error code 11000
        assert.equal(err.code, 11000, "Expected MongoDB duplicate key error (code 11000)");
        assert.match(err.message, /occupationId/i);
        return true;
      }
    );

    // Clean up doc1
    await Career.deleteOne({ _id: doc1._id });
  });

  // Test 9: Shared O*NET codes for legitimate related occupations are handled correctly
  it("Scenario 9: Legitimate distinct occupations sharing the same O*NET code are both accepted", async () => {
    const sharedOnetSocCode = "15-1252.00"; // Software Developers code shared by Software Engineer and Mobile App Developer

    const careerA = new Career(
      createValidCareerPayload({
        occupationId: "test-shared-onet-software-engineer",
        occupationTitle: "Software Engineer",
        riasec: {
          ...createValidCareerPayload().riasec,
          onetSocCode: sharedOnetSocCode
        }
      })
    );

    const careerB = new Career(
      createValidCareerPayload({
        occupationId: "test-shared-onet-mobile-developer",
        occupationTitle: "Mobile App Developer",
        riasec: {
          ...createValidCareerPayload().riasec,
          onetSocCode: sharedOnetSocCode
        }
      })
    );

    // Save both documents: neither should throw a duplicate key error
    await careerA.save();
    await careerB.save();

    assert.equal(careerA.riasec.onetSocCode, sharedOnetSocCode);
    assert.equal(careerB.riasec.onetSocCode, sharedOnetSocCode);
    assert.notEqual(careerA._id.toString(), careerB._id.toString());

    // Clean up both documents
    await Career.deleteMany({ _id: { $in: [careerA._id, careerB._id] } });
  });

  // Test 10: Model helper toSummary() returns clean client-safe representation
  it("Scenario 10: toSummary() method produces clean summary object", () => {
    const payload = createValidCareerPayload();
    const career = new Career(payload);
    const summary = career.toSummary();

    assert.equal(summary.occupationId, "test-software-engineer-general");
    assert.equal(summary.occupationTitle, "Software Engineer");
    assert.equal(summary.domain, "Science, Technology and IT");
    assert.equal(summary.subDomain, "Software Development");
    assert.equal(summary.ncoCode, "2512.0101");
    assert.equal(summary.onetSocCode, "15-1252.00");
    assert.equal(summary.riasecCode, "IRC");
    assert.equal(summary.overallVerificationStatus, "verified");
  });

  // Test 11: Controlled enum exports are strictly defined
  it("Scenario 11: Controlled enum constants match architecture specifications", () => {
    assert.equal(CAREER_DOMAINS.length, 11, "Must have exactly 11 career domains");
    assert.ok(CAREER_DOMAINS.includes("Science, Technology and IT"));
    assert.ok(CAREER_DOMAINS.includes("Law, Government and Public Administration"));
    assert.ok(CAREER_DOMAINS.includes("Skilled Trades, Transport and Logistics"));

    assert.deepEqual(MAPPING_CONFIDENCE_LEVELS, ["direct", "close", "analogous", "custom_indian"]);
    assert.deepEqual(VERIFICATION_STATUSES, ["verified", "partially_verified", "pending_review", "rejected"]);
    assert.deepEqual(SOURCE_TYPES, [
      "nco_2015",
      "ncs_portal",
      "onet_v2",
      "ministry_guideline",
      "statutory_body",
      "expert_review"
    ]);
  });
});
