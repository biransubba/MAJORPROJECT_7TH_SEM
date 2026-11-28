import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import mongoose from "mongoose";
import config, { validateMongoUriFormat } from "../config/env.js";
import Career, { CAREER_DOMAINS } from "../models/Career.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Checks for conflict between an existing database career document and the incoming source record.
 * Returns null if they match, or an array of conflicting field descriptions if they differ.
 */
export function detectRecordConflict(existingDoc, sourceRecord) {
  const conflicts = [];

  if (existingDoc.occupationTitle !== sourceRecord.occupationTitle) {
    conflicts.push({
      field: "occupationTitle",
      existing: existingDoc.occupationTitle,
      source: sourceRecord.occupationTitle
    });
  }

  if (existingDoc.domain !== sourceRecord.domain) {
    conflicts.push({
      field: "domain",
      existing: existingDoc.domain,
      source: sourceRecord.domain
    });
  }

  if (existingDoc.subDomain !== sourceRecord.subDomain) {
    conflicts.push({
      field: "subDomain",
      existing: existingDoc.subDomain,
      source: sourceRecord.subDomain
    });
  }

  const existingNco = existingDoc.indianClassification?.ncoCode || null;
  const sourceNco = sourceRecord.indianClassification?.ncoCode || null;
  if (existingNco !== sourceNco) {
    conflicts.push({
      field: "indianClassification.ncoCode",
      existing: existingNco,
      source: sourceNco
    });
  }

  const existingSoc = existingDoc.riasec?.onetSocCode || null;
  const sourceSoc = sourceRecord.riasec?.onetSocCode || null;
  if (existingSoc !== sourceSoc) {
    conflicts.push({
      field: "riasec.onetSocCode",
      existing: existingSoc,
      source: sourceSoc
    });
  }

  const existingStatus = existingDoc.overallVerificationStatus;
  const sourceStatus = sourceRecord.overallVerificationStatus;
  if (existingStatus !== sourceStatus) {
    conflicts.push({
      field: "overallVerificationStatus",
      existing: existingStatus,
      source: sourceStatus
    });
  }

  return conflicts.length > 0 ? conflicts : null;
}

/**
 * Validates the in-memory career dataset against business rules and the Mongoose Career model.
 */
export async function validateDataset(records, CareerModel = Career) {
  if (!Array.isArray(records) || records.length === 0) {
    throw new Error("Dataset is empty or not an array.");
  }

  const seenSlugs = new Set();
  const errors = [];

  for (let i = 0; i < records.length; i++) {
    const r = records[i];
    const slug = r.occupationId;

    if (!slug || typeof slug !== "string" || !slug.trim()) {
      errors.push(`Record #${i + 1}: Missing or invalid occupationId slug.`);
      continue;
    }

    if (seenSlugs.has(slug)) {
      errors.push(`Record #${i + 1}: Duplicate occupationId slug detected: '${slug}'.`);
    }
    seenSlugs.add(slug);

    try {
      const doc = new CareerModel(r);
      await doc.validate();
    } catch (valErr) {
      errors.push(`Record #${i + 1} (${slug}): Validation failed: ${valErr.message}`);
    }
  }

  if (errors.length > 0) {
    const errorMsg = `Dataset validation failed with ${errors.length} error(s):\n  - ` + errors.join("\n  - ");
    const err = new Error(errorMsg);
    err.validationErrors = errors;
    throw err;
  }

  return { valid: true, count: records.length, uniqueSlugs: seenSlugs.size };
}

/**
 * Core seeding function supporting both DRY RUN and APPLY modes.
 *
 * @param {Object} options
 * @param {boolean} [options.apply=false] - Whether to write to database
 * @param {string} [options.datasetPath] - Path to JSON dataset file
 * @param {Array} [options.customDataset] - Custom dataset array for testing
 * @param {string} [options.collectionName="careers"] - Target collection name
 * @param {string} [options.expectedDbName="ai_career_recommendation"] - Expected database name
 * @param {boolean} [options.silent=false] - Suppress console output
 * @param {string} [options.mongoUri] - MongoDB URI (defaults to config.mongodbUri)
 * @param {boolean} [options.disconnectOnFinish=true] - Disconnect after operation
 */
export async function seedCareers(options = {}) {
  const isApply = Boolean(options.apply);
  const isSilent = Boolean(options.silent);
  const collectionName = options.collectionName || "careers";
  const expectedDbName = options.expectedDbName || "ai_career_recommendation";
  const disconnectOnFinish = options.disconnectOnFinish !== false;
  const mongoUri = options.mongoUri || config.mongodbUri;

  const log = (...args) => {
    if (!isSilent) console.log(...args);
  };
  const logError = (...args) => {
    if (!isSilent) console.error(...args);
  };

  log("=======================================================================");
  log(`  CAREER KNOWLEDGE BASE SEEDING SCRIPT [Mode: ${isApply ? "APPLY (LIVE WRITE)" : "DRY RUN (READ ONLY)"}]`);
  log("=======================================================================\n");

  // Phase 1: Load Dataset
  let dataset = options.customDataset;
  if (!dataset) {
    const filePath = options.datasetPath || path.resolve(__dirname, "../data/careers.json");
    log(`[1/6] Loading dataset from: ${filePath}`);
    try {
      const rawData = await fs.readFile(filePath, "utf-8");
      dataset = JSON.parse(rawData);
    } catch (err) {
      logError(`[-] FATAL: Failed to read/parse dataset file: ${err.message}`);
      throw err;
    }
  } else {
    log(`[1/6] Using custom dataset array (${dataset.length} records)`);
  }

  log(`      Loaded ${dataset.length} records in memory.`);

  // Phase 2: Pre-validate entire dataset against Career schema
  log(`\n[2/6] Pre-validating all ${dataset.length} records using Career model schema...`);
  await validateDataset(dataset, Career);
  log(`      ✓ All ${dataset.length} records passed Mongoose schema validation.`);
  log(`      ✓ All ${dataset.length} occupationId slugs are unique.`);

  // Phase 3: Connect to MongoDB & Verify Target
  log(`\n[3/6] Connecting to MongoDB and verifying target database...`);
  const uriValidation = validateMongoUriFormat(mongoUri);
  if (!uriValidation.valid) {
    throw new Error(`Invalid MongoDB URI: ${uriValidation.message}`);
  }

  let connection = mongoose.connection;
  if (connection.readyState !== 1) {
    await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 5000 });
    connection = mongoose.connection;
  }

  const activeDbName = connection.name || connection.db?.databaseName;
  log(`      • Connected Host: ${connection.host}:${connection.port}`);
  log(`      • Active Database: "${activeDbName}"`);
  log(`      • Target Collection: "${collectionName}"`);

  if (activeDbName !== expectedDbName) {
    const mismatchError = new Error(
      `Database safety violation: Expected database '${expectedDbName}', but connected to '${activeDbName}'. Aborting.`
    );
    if (disconnectOnFinish) await mongoose.disconnect();
    throw mismatchError;
  }
  log(`      ✓ Target database confirmed: "${activeDbName}"`);

  const db = connection.db;
  const targetColl = db.collection(collectionName);

  // Snapshot non-target collections to ensure they are untouched
  const studentsColl = db.collection("students");
  const assessmentsColl = db.collection("riasecassessments");
  let studentsCountBefore = 0;
  let assessmentsCountBefore = 0;
  const shouldCheckNonTarget = options.checkNonTargetCollections ?? (collectionName === "careers");
  if (shouldCheckNonTarget) {
    try {
      studentsCountBefore = await studentsColl.countDocuments();
      assessmentsCountBefore = await assessmentsColl.countDocuments();
    } catch (_) {}
  }

  // Phase 4: Read current collection state & conflict detection
  const preCount = await targetColl.countDocuments();
  log(`\n[4/6] Inspecting current collection state (Pre-seed document count: ${preCount})...`);

  const existingDocs = await targetColl.find({}, { projection: { occupationId: 1, occupationTitle: 1, domain: 1, subDomain: 1, indianClassification: 1, riasec: 1, overallVerificationStatus: 1 } }).toArray();
  const existingMap = new Map();
  for (const doc of existingDocs) {
    existingMap.set(doc.occupationId, doc);
  }

  const toInsert = [];
  const toSkip = [];
  const conflicts = [];

  for (const record of dataset) {
    const slug = record.occupationId;
    if (existingMap.has(slug)) {
      const existing = existingMap.get(slug);
      const diff = detectRecordConflict(existing, record);
      if (diff) {
        conflicts.push({
          occupationId: slug,
          conflicts: diff
        });
      } else {
        toSkip.push(slug);
      }
    } else {
      toInsert.push(record);
    }
  }

  log(`      • Existing records matching source: ${toSkip.length}`);
  log(`      • Missing records to insert:       ${toInsert.length}`);
  log(`      • Conflicting records detected:    ${conflicts.length}`);

  if (conflicts.length > 0) {
    logError(`\n[-] CONFLICT ERROR: Detected ${conflicts.length} conflicting occupation(s):`);
    for (const c of conflicts) {
      logError(`    - ${c.occupationId}:`);
      for (const f of c.conflicts) {
        logError(`        field: ${f.field} | existing in DB: "${f.existing}" vs source: "${f.source}"`);
      }
    }
    const conflictError = new Error(
      `Seeding aborted: ${conflicts.length} conflicting occupation(s) exist in '${collectionName}'.`
    );
    conflictError.conflicts = conflicts;
    if (disconnectOnFinish) await mongoose.disconnect();
    throw conflictError;
  }

  // Phase 5: Execute Operation or Display Dry-Run
  if (!isApply) {
    log("\n[5/6] DRY RUN EXECUTION SUMMARY (Zero writes performed):");
    log(`      • Target Database:        ${activeDbName}`);
    log(`      • Target Collection:      ${collectionName}`);
    log(`      • Current Count:          ${preCount}`);
    log(`      • Records to Insert:      ${toInsert.length}`);
    log(`      • Records to Skip:        ${toSkip.length}`);
    log(`      • Expected Final Count:   ${preCount + toInsert.length}`);
    log("\n[!] NOTICE: This was a DRY RUN. No documents were inserted or modified.");
    log("    To apply changes to MongoDB, run with the --apply flag:");
    log("    node backend/scripts/seedCareers.js --apply\n");

    if (disconnectOnFinish) await mongoose.disconnect();
    return {
      mode: "dry_run",
      database: activeDbName,
      collection: collectionName,
      preCount,
      insertedCount: 0,
      skippedCount: toSkip.length,
      conflictCount: 0,
      postCount: preCount,
      expectedFinalCount: preCount + toInsert.length,
      toInsertCount: toInsert.length
    };
  }

  // APPLY MODE
  log(`\n[5/6] APPLYING SEED TO DATABASE (${toInsert.length} documents to insert)...`);
  let insertedCount = 0;
  if (toInsert.length > 0) {
    // Insert using Career model or collection.insertMany with ordered: true
    const result = await targetColl.insertMany(toInsert, { ordered: true });
    insertedCount = result.insertedCount;
    log(`      ✓ Successfully inserted ${insertedCount} career documents.`);
  } else {
    log(`      ✓ Database already contains all matching records. 0 inserts required.`);
  }

  // Phase 6: Post-seeding Verification
  log(`\n[6/6] Verifying database integrity and distributions post-seeding...`);
  const postCount = await targetColl.countDocuments();
  log(`      • Post-seeding total document count: ${postCount}`);

  if (postCount !== preCount + insertedCount) {
    throw new Error(
      `Count mismatch post-seeding! Expected ${preCount + insertedCount}, found ${postCount}.`
    );
  }

  // Unique IDs check
  const distinctIds = await targetColl.distinct("occupationId");
  log(`      • Distinct occupationId slugs: ${distinctIds.length}`);
  if (distinctIds.length !== postCount) {
    throw new Error(
      `Duplicate occupationId detected in database! Total: ${postCount}, Distinct: ${distinctIds.length}`
    );
  }

  // Domain distribution verification
  const domainAgg = await targetColl
    .aggregate([{ $group: { _id: "$domain", count: { $sum: 1 } } }])
    .toArray();
  const domainCounts = {};
  for (const d of CAREER_DOMAINS) domainCounts[d] = 0;
  for (const item of domainAgg) domainCounts[item._id] = item.count;

  log(`\n      Domain Distribution in MongoDB:`);
  for (const [dom, count] of Object.entries(domainCounts)) {
    log(`        - ${dom.padEnd(45)}: ${count}`);
  }

  // Verification status distribution
  const statusAgg = await targetColl
    .aggregate([{ $group: { _id: "$overallVerificationStatus", count: { $sum: 1 } } }])
    .toArray();
  const statusCounts = {};
  for (const item of statusAgg) statusCounts[item._id] = item.count;

  log(`\n      Verification Status Distribution in MongoDB:`);
  for (const [status, count] of Object.entries(statusCounts)) {
    log(`        - ${status.padEnd(20)}: ${count}`);
  }

  // Null classification checks
  const ncoNullCount = await targetColl.countDocuments({
    "indianClassification.ncoCode": null
  });
  const socNullCount = await targetColl.countDocuments({
    "riasec.onetSocCode": null
  });
  log(`\n      Classification Mapping Null Counts:`);
  log(`        - Null NCO Codes (pending review): ${ncoNullCount}`);
  log(`        - Null O*NET SOC (custom Indian):   ${socNullCount}`);

  // Non-target collections safety check
  if (shouldCheckNonTarget) {
    let studentsCountAfter = 0;
    let assessmentsCountAfter = 0;
    try {
      studentsCountAfter = await studentsColl.countDocuments();
      assessmentsCountAfter = await assessmentsColl.countDocuments();
    } catch (_) {}

    log(`\n      Non-Target Collection Integrity:`);
    log(`        - 'students' count before: ${studentsCountBefore}, after: ${studentsCountAfter}`);
    log(`        - 'riasecassessments' count before: ${assessmentsCountBefore}, after: ${assessmentsCountAfter}`);

    if (studentsCountBefore !== studentsCountAfter || assessmentsCountBefore !== assessmentsCountAfter) {
      throw new Error("CRITICAL SAFETY BREACH: Non-target collection document counts changed!");
    }
    log(`        ✓ Zero side-effects: Non-target collections remained strictly untouched.`);
  }

  log("\n=======================================================================");
  log("  SEEDING OPERATION COMPLETED SUCCESSFULLY");
  log("=======================================================================\n");

  if (disconnectOnFinish) await mongoose.disconnect();

  return {
    mode: "apply",
    database: activeDbName,
    collection: collectionName,
    preCount,
    insertedCount,
    skippedCount: toSkip.length,
    conflictCount: 0,
    postCount,
    distinctIdsCount: distinctIds.length,
    domainCounts,
    statusCounts,
    ncoNullCount,
    socNullCount
  };
}

// CLI Execution entrypoint
const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isMain) {
  const args = process.argv.slice(2);
  const applyFlag = args.includes("--apply");

  seedCareers({ apply: applyFlag, disconnectOnFinish: true })
    .then((result) => {
      process.exit(0);
    })
    .catch((err) => {
      console.error("\n[-] SEEDING FAILED:", err.message);
      process.exit(1);
    });
}
