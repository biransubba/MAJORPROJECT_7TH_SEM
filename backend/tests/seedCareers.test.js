import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import mongoose from "mongoose";
import config from "../config/env.js";
import {
  seedCareers,
  validateDataset,
  detectRecordConflict
} from "../scripts/seedCareers.js";
import Career from "../models/Career.js";

function getSampleRecord(idSuffix = "1") {
  return {
    occupationId: `test-seed-career-${idSuffix}`,
    occupationTitle: `Test Career ${idSuffix}`,
    alternativeTitles: ["Test Alt Title"],
    domain: "Science, Technology and IT",
    subDomain: "Test SubDomain",
    shortDescription: "A valid short description for seed testing purposes.",
    detailedDescription: "A comprehensive detailed description for test career seeding validation.",
    indianClassification: {
      country: "IN",
      ncoCode: "2512.0201",
      ncoTitle: "Test NCO Title",
      ncoDivision: "2",
      ncoSubDivision: "25",
      ncoGroup: "251",
      ncoUnitGroup: "2512",
      ncsJobRoleCode: "",
      ministryOrSector: "Test Ministry",
      typicalEmployerTypes: ["IT Services"],
      mappingConfidence: "direct",
      mappingVerificationStatus: "verified",
      mappingEvidence: "Test evidence",
      mappingReviewerNotes: "Test notes"
    },
    riasec: {
      onetSocCode: "15-1252.00",
      onetTitle: "Software Developers",
      riasecCode: "IC",
      scores: {
        realistic: 40,
        investigative: 80,
        artistic: 20,
        social: 15,
        enterprising: 15,
        conventional: 70
      },
      riasecSource: "onet_web_services_v2",
      riasecSourceVersion: "O*NET 31.0",
      riasecVerificationStatus: "verified"
    },
    educationPathways: {
      class10: {
        streamChoices: ["Science"],
        nextStage: "Class 11 Science",
        relevantSchoolSubjects: ["Math", "Physics"],
        guidanceNotes: "Study hard"
      },
      class12: {
        relevantStreams: ["Science PCM"],
        undergraduatePathways: ["B.Tech"],
        entranceExaminations: [
          {
            name: "JEE Main",
            conductingBody: "NTA",
            frequency: "Annual",
            scope: "National",
            verified: true
          }
        ],
        alternativePathways: ["BCA"],
        guidanceNotes: "Clear entrances"
      },
      college: {
        relevantDegrees: ["B.Tech Computer Science"],
        specializations: ["Software Engineering"],
        postgraduateOptions: ["M.Tech"],
        certifications: ["AWS"],
        professionalQualifications: ["Engineer"],
        guidanceNotes: "Build projects"
      }
    },
    skillsAndKnowledge: {
      technicalSkills: ["Programming", "Databases"],
      softSkills: ["Communication", "Problem Solving"],
      knowledgeAreas: ["Computer Science"],
      workActivities: ["Writing Code"],
      toolsAndTechnology: ["VS Code", "Git"]
    },
    careerInfo: {
      typicalResponsibilities: ["Develop software"],
      workEnvironment: {
        setting: "Office",
        physicalDemands: "Low",
        workPace: "Standard",
        travelRequirement: "Minimal"
      },
      employmentSectors: ["IT"],
      progressionPaths: [
        {
          stage: "Entry Level",
          typicalRole: "Junior Developer",
          experienceYears: "0-2 years",
          keyResponsibilities: "Bug fixing"
        }
      ],
      relatedOccupations: ["data-scientist"]
    },
    sources: [
      {
        sourceType: "nco_2015",
        sourceName: "DGE NCO-2015",
        sourceUrl: "https://www.dge.gov.in/nco-2015",
        publicationOrVersion: "Vol 1 & 2",
        retrievalDate: new Date(),
        fieldsSupported: ["indianClassification.ncoCode"]
      },
      {
        sourceType: "onet_v2",
        sourceName: "O*NET OnLine",
        sourceUrl: "https://www.onetonline.org/link/summary/15-1252.00",
        publicationOrVersion: "O*NET 31.0",
        retrievalDate: new Date(),
        fieldsSupported: ["riasec.onetSocCode"]
      }
    ],
    overallVerificationStatus: "verified",
    verifiedFields: ["occupationTitle", "domain"],
    reviewerNotes: "Verified test record",
    occupationDataVersion: "1.0.0",
    lastVerifiedAt: new Date()
  };
}

describe("Task 7.3.2: Career Knowledge Base Seeding Test Suite", () => {
  const TEST_COLL_DRYRUN = "test_careers_dryrun";
  const TEST_COLL_APPLY = "test_careers_apply";
  const TEST_COLL_UNRELATED = "test_careers_unrelated";

  before(async () => {
    if (mongoose.connection.readyState !== 1) {
      await mongoose.connect(config.mongodbUri, { serverSelectionTimeoutMS: 5000 });
    }
    const db = mongoose.connection.db;
    try { await db.collection(TEST_COLL_DRYRUN).drop(); } catch (_) {}
    try { await db.collection(TEST_COLL_APPLY).drop(); } catch (_) {}
    try { await db.collection(TEST_COLL_UNRELATED).drop(); } catch (_) {}
  });

  after(async () => {
    if (mongoose.connection.readyState === 1) {
      const db = mongoose.connection.db;
      try { await db.collection(TEST_COLL_DRYRUN).drop(); } catch (_) {}
      try { await db.collection(TEST_COLL_APPLY).drop(); } catch (_) {}
      try { await db.collection(TEST_COLL_UNRELATED).drop(); } catch (_) {}
      await mongoose.disconnect();
    }
  });

  // Test 1: Dry-run does not write
  it("Scenario 1: Dry-run mode performs zero writes to database", async () => {
    const record = getSampleRecord("dryrun");
    const result = await seedCareers({
      apply: false,
      silent: true,
      customDataset: [record],
      collectionName: TEST_COLL_DRYRUN,
      disconnectOnFinish: false
    });

    assert.equal(result.mode, "dry_run");
    assert.equal(result.insertedCount, 0);
    assert.equal(result.preCount, 0);
    assert.equal(result.expectedFinalCount, 1);

    const db = mongoose.connection.db;
    const actualCount = await db.collection(TEST_COLL_DRYRUN).countDocuments();
    assert.equal(actualCount, 0, "Dry-run collection must remain empty");
  });

  // Test 2: Source dataset validation fails safely when invalid
  it("Scenario 2: Source dataset validation fails safely when record is invalid", async () => {
    const invalidRecord = getSampleRecord("invalid");
    invalidRecord.domain = "Invalid Nonexistent Domain"; // Schema violation

    await assert.rejects(
      async () => {
        await seedCareers({
          apply: false,
          silent: true,
          customDataset: [invalidRecord],
          collectionName: TEST_COLL_DRYRUN,
          disconnectOnFinish: false
        });
      },
      /Domain must be one of the 11 defined CAREER_DOMAINS/,
      "Must reject invalid domain enum"
    );
  });

  // Test 3: Duplicate occupation IDs are detected
  it("Scenario 3: Duplicate occupation IDs within source dataset are detected and aborted", async () => {
    const rec1 = getSampleRecord("dup");
    const rec2 = getSampleRecord("dup"); // Same occupationId

    await assert.rejects(
      async () => {
        await seedCareers({
          apply: false,
          silent: true,
          customDataset: [rec1, rec2],
          collectionName: TEST_COLL_DRYRUN,
          disconnectOnFinish: false
        });
      },
      /Duplicate occupationId slug detected: 'test-seed-career-dup'/,
      "Must abort on duplicate slug in dataset"
    );
  });

  // Test 4: Empty collection seeding inserts records
  it("Scenario 4: Empty collection seeding inserts records correctly when --apply is set", async () => {
    const rec1 = getSampleRecord("apply-1");
    const rec2 = getSampleRecord("apply-2");

    const result = await seedCareers({
      apply: true,
      silent: true,
      customDataset: [rec1, rec2],
      collectionName: TEST_COLL_APPLY,
      disconnectOnFinish: false
    });

    assert.equal(result.mode, "apply");
    assert.equal(result.preCount, 0);
    assert.equal(result.insertedCount, 2);
    assert.equal(result.postCount, 2);

    const db = mongoose.connection.db;
    const countInDb = await db.collection(TEST_COLL_APPLY).countDocuments();
    assert.equal(countInDb, 2);
  });

  // Test 5 & 6: Re-running does not create duplicates & matching existing records are skipped
  it("Scenario 5 & 6: Re-running with existing records skips matching docs and creates no duplicates", async () => {
    const rec1 = getSampleRecord("apply-1"); // already in DB
    const rec2 = getSampleRecord("apply-2"); // already in DB
    const rec3 = getSampleRecord("apply-3"); // new record

    const result = await seedCareers({
      apply: true,
      silent: true,
      customDataset: [rec1, rec2, rec3],
      collectionName: TEST_COLL_APPLY,
      disconnectOnFinish: false
    });

    assert.equal(result.mode, "apply");
    assert.equal(result.preCount, 2);
    assert.equal(result.skippedCount, 2, "Must skip rec1 and rec2");
    assert.equal(result.insertedCount, 1, "Must insert only rec3");
    assert.equal(result.postCount, 3);

    const db = mongoose.connection.db;
    const countInDb = await db.collection(TEST_COLL_APPLY).countDocuments();
    assert.equal(countInDb, 3);
    const distinctSlugs = await db.collection(TEST_COLL_APPLY).distinct("occupationId");
    assert.equal(distinctSlugs.length, 3, "All slugs must remain unique");
  });

  // Test 7: Conflicting records cause an abort
  it("Scenario 7: Conflicting existing record content causes seeding to abort immediately", async () => {
    const conflictingRec = getSampleRecord("apply-1");
    conflictingRec.occupationTitle = "Conflicting Title Mutation"; // Differs from DB

    await assert.rejects(
      async () => {
        await seedCareers({
          apply: true,
          silent: true,
          customDataset: [conflictingRec],
          collectionName: TEST_COLL_APPLY,
          disconnectOnFinish: false
        });
      },
      /Seeding aborted: 1 conflicting occupation\(s\) exist/,
      "Must abort when existing occupation content conflicts with incoming data"
    );

    // Verify DB was NOT modified by the aborted operation
    const db = mongoose.connection.db;
    const docInDb = await db.collection(TEST_COLL_APPLY).findOne({ occupationId: "test-seed-career-apply-1" });
    assert.equal(docInDb.occupationTitle, "Test Career apply-1", "Existing document must remain unaltered");
  });

  // Test 8: Existing unrelated data is preserved
  it("Scenario 8: Existing unrelated collections and documents are preserved untouched", async () => {
    const db = mongoose.connection.db;
    await db.collection(TEST_COLL_UNRELATED).insertOne({
      testKey: "unrelated-data-sample",
      importantValue: 42
    });

    const preCount = await db.collection(TEST_COLL_UNRELATED).countDocuments();
    assert.equal(preCount, 1);

    // Run seed on TEST_COLL_APPLY
    const rec4 = getSampleRecord("apply-4");
    await seedCareers({
      apply: true,
      silent: true,
      customDataset: [rec4],
      collectionName: TEST_COLL_APPLY,
      disconnectOnFinish: false
    });

    const postCount = await db.collection(TEST_COLL_UNRELATED).countDocuments();
    assert.equal(postCount, 1, "Unrelated collection count must not change");
    const doc = await db.collection(TEST_COLL_UNRELATED).findOne({ testKey: "unrelated-data-sample" });
    assert.equal(doc.importantValue, 42, "Unrelated document must remain intact");
  });

  // Test 9: Database failure / invalid URI is reported correctly
  it("Scenario 9: Database connection failures are handled safely and reported", async () => {
    const rec = getSampleRecord("conn-fail");

    await assert.rejects(
      async () => {
        await seedCareers({
          apply: true,
          silent: true,
          customDataset: [rec],
          mongoUri: "invalid-protocol://localhost:9999/test",
          disconnectOnFinish: false
        });
      },
      /Invalid MONGODB_URI format/,
      "Must reject invalid connection URI format"
    );
  });
});
