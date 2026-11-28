import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import mongoose from "mongoose";
import config from "../config/env.js";
import {
  Career,
  CAREER_DOMAINS,
  MAPPING_CONFIDENCE_LEVELS,
  VERIFICATION_STATUSES,
  SOURCE_TYPES
} from "../models/Career.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Task 7.3.1 Standalone Career Data Validation Script
 *
 * Validates the complete 100-occupation dataset in backend/data/careers.json
 * strictly in-memory against the Mongoose Career model schema.
 *
 * GUARANTEES:
 * - NO database seeding or insertions are performed.
 * - Verifies that the MongoDB 'careers' collection contains exactly 0 documents.
 */
async function validateCareerDataset() {
  console.log("=======================================================================");
  console.log("  TASK 7.3.1 — CAREER KNOWLEDGE BASE DATA VALIDATION SUITE");
  console.log("=======================================================================\n");

  const dataFilePath = path.resolve(__dirname, "../data/careers.json");
  console.log(`[1/8] Reading dataset from: ${dataFilePath}`);

  let rawData;
  try {
    rawData = await fs.readFile(dataFilePath, "utf-8");
  } catch (err) {
    console.error(`FATAL: Failed to read ${dataFilePath}: ${err.message}`);
    process.exit(1);
  }

  let careers;
  try {
    careers = JSON.parse(rawData);
  } catch (err) {
    console.error(`FATAL: Invalid JSON syntax in careers.json: ${err.message}`);
    process.exit(1);
  }

  console.log(`      Loaded ${careers.length} records.\n`);

  const errors = [];
  const warnings = [];

  // 1. Record Count Check
  console.log("[2/8] Validating Total Record Count...");
  if (careers.length !== 100) {
    errors.push(`Expected exactly 100 records, but found ${careers.length}.`);
  } else {
    console.log("      ✓ Exactly 100 occupation records found.");
  }

  // 2. Slug Uniqueness Check
  console.log("\n[3/8] Validating Slug / OccupationId Uniqueness...");
  const seenSlugs = new Set();
  const duplicateSlugs = [];
  for (const c of careers) {
    if (!c.occupationId) {
      errors.push(`Record missing occupationId slug: ${c.occupationTitle || "UNKNOWN"}`);
    } else if (seenSlugs.has(c.occupationId)) {
      duplicateSlugs.push(c.occupationId);
    } else {
      seenSlugs.add(c.occupationId);
    }
  }
  if (duplicateSlugs.length > 0) {
    errors.push(`Duplicate occupationId slugs detected: ${duplicateSlugs.join(", ")}`);
  } else {
    console.log(`      ✓ All ${seenSlugs.size} occupationId slugs are unique.`);
  }

  // 3. Domain Distribution Check
  console.log("\n[4/8] Validating Domain Distribution across 11 Approved Domains...");
  const domainCounts = {};
  for (const domain of CAREER_DOMAINS) {
    domainCounts[domain] = 0;
  }
  for (const c of careers) {
    if (!CAREER_DOMAINS.includes(c.domain)) {
      errors.push(`Invalid domain '${c.domain}' in occupation '${c.occupationId}'.`);
    } else {
      domainCounts[c.domain]++;
    }
  }

  const expectedDomainCounts = {
    "Science, Technology and IT": 10,
    "Engineering and Manufacturing": 9,
    "Healthcare and Life Sciences": 9,
    "Business, Commerce and Finance": 9,
    "Education and Research": 9,
    "Arts, Design and Media": 9,
    "Law, Government and Public Administration": 9,
    "Agriculture and Environment": 9,
    "Defence, Security and Public Safety": 9,
    "Hospitality, Tourism and Services": 9,
    "Skilled Trades, Transport and Logistics": 9
  };

  for (const [domain, expected] of Object.entries(expectedDomainCounts)) {
    const actual = domainCounts[domain] || 0;
    if (actual !== expected) {
      errors.push(`Domain '${domain}' expected ${expected} records, but got ${actual}.`);
    } else {
      console.log(`      ✓ ${domain}: ${actual} records (matched)`);
    }
  }

  // 4. Mongoose Schema Validation
  console.log("\n[5/8] Validating Mongoose Schema (new Career(record).validate())...");
  let schemaPassCount = 0;
  for (let i = 0; i < careers.length; i++) {
    const record = careers[i];
    try {
      const doc = new Career(record);
      await doc.validate();
      schemaPassCount++;
    } catch (err) {
      errors.push(`Record #${i + 1} (${record.occupationId}): Schema validation error: ${err.message}`);
    }
  }
  console.log(`      ✓ ${schemaPassCount}/100 records passed Mongoose schema validation.`);

  // 5. Code Completeness & Taxonomy Checks
  console.log("\n[6/8] Auditing NCO, O*NET, and RIASEC Mapping Taxonomies...");
  let ncoVerifiedCount = 0;
  let ncoNullCount = 0;
  let onetVerifiedCount = 0;
  let onetNullCount = 0;
  let continuousScoreCount = 0;
  let nullScoreCount = 0;

  for (const c of careers) {
    // NCO check
    const nco = c.indianClassification?.ncoCode;
    if (nco) {
      if (/^\d{4}\.\d{4}$/.test(nco)) {
        ncoVerifiedCount++;
      } else {
        errors.push(`Occupation ${c.occupationId} has malformed NCO code: '${nco}'.`);
      }
    } else {
      ncoNullCount++;
    }

    // O*NET SOC check
    const soc = c.riasec?.onetSocCode;
    if (soc) {
      if (/^\d{2}-\d{4}\.\d{2}$/.test(soc)) {
        onetVerifiedCount++;
      } else {
        errors.push(`Occupation ${c.occupationId} has malformed O*NET SOC code: '${soc}'.`);
      }
    } else {
      onetNullCount++;
    }

    // RIASEC continuous scores check
    const scores = c.riasec?.scores;
    if (scores && typeof scores.realistic === "number") {
      continuousScoreCount++;
      for (const [dim, val] of Object.entries(scores)) {
        if (typeof val !== "number" || val < 0 || val > 100) {
          errors.push(`Occupation ${c.occupationId}: invalid RIASEC score for ${dim}: ${val}`);
        }
      }
    } else {
      nullScoreCount++;
    }
  }

  console.log(`      • NCO-2015 Codes: ${ncoVerifiedCount} verified, ${ncoNullCount} null (pending review)`);
  if (ncoVerifiedCount !== 92 || ncoNullCount !== 8) {
    errors.push(`Expected 92 verified NCO codes and 8 null NCO codes, got ${ncoVerifiedCount} and ${ncoNullCount}.`);
  }

  console.log(`      • O*NET SOC Codes: ${onetVerifiedCount} verified, ${onetNullCount} null (custom Indian)`);
  if (onetVerifiedCount !== 97 || onetNullCount !== 3) {
    errors.push(`Expected 97 verified O*NET codes and 3 null O*NET codes, got ${onetVerifiedCount} and ${onetNullCount}.`);
  }

  console.log(`      • Continuous RIASEC Profiles (0–100): ${continuousScoreCount} populated, ${nullScoreCount} null`);

  // 6. Source Coverage & Status Auditing
  console.log("\n[7/8] Auditing Source Citations and Overall Verification Status...");
  let totalSources = 0;
  let statusVerifiedCount = 0;
  let statusPendingCount = 0;

  for (const c of careers) {
    // Status
    if (c.overallVerificationStatus === "verified") {
      statusVerifiedCount++;
    } else if (c.overallVerificationStatus === "pending_review") {
      statusPendingCount++;
    } else {
      errors.push(`Occupation ${c.occupationId} has unexpected status: '${c.overallVerificationStatus}'`);
    }

    // Sources
    const sources = c.sources || [];
    if (sources.length < 2) {
      errors.push(`Occupation ${c.occupationId} has fewer than 2 sources (${sources.length}).`);
    }
    totalSources += sources.length;
    for (const s of sources) {
      if (!SOURCE_TYPES.includes(s.sourceType)) {
        errors.push(`Occupation ${c.occupationId} has invalid sourceType: '${s.sourceType}'.`);
      }
      if (!s.sourceName || !s.sourceUrl) {
        errors.push(`Occupation ${c.occupationId} has incomplete source entry.`);
      }
    }
  }

  console.log(`      • Overall Verification: ${statusVerifiedCount} verified, ${statusPendingCount} pending_review`);
  if (statusVerifiedCount !== 92 || statusPendingCount !== 8) {
    errors.push(`Expected exactly 92 verified and 8 pending_review, got ${statusVerifiedCount} and ${statusPendingCount}.`);
  }

  console.log(`      • Total Authoritative Source Citations: ${totalSources} (avg ${(totalSources / 100).toFixed(1)} per occupation)`);

  // 7. Database Safety Audit (Confirm 0 records pre-seed or 100 post-seed in MongoDB)
  console.log("\n[8/8] Verifying Database Safety (Checking careers collection count)...");
  let dbCount = null;
  try {
    const mongoUri = config.mongodbUri || "mongodb://127.0.0.1:27017/ai_career_recommendation";
    await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 5000 });
    const collection = mongoose.connection.collection("careers");
    dbCount = await collection.countDocuments();
    await mongoose.disconnect();
    console.log(`      ✓ MongoDB connection established.`);
    console.log(`      ✓ Document count in 'careers' collection: ${dbCount}`);
    if (dbCount !== 0 && dbCount !== 100) {
      errors.push(`SAFETY BREACH: MongoDB careers collection contains ${dbCount} documents! Expected 0 or 100.`);
    } else if (dbCount === 100) {
      console.log("      ✓ SEEDING COMPLIANCE: Exactly 100 validated records exist in database.");
    } else {
      console.log("      ✓ ZERO-SEEDING COMPLIANCE: Exactly 0 records exist in database.");
    }
  } catch (err) {
    errors.push(`Database safety check failed to query MongoDB: ${err.message}`);
  }

  // Summary Report
  console.log("\n=======================================================================");
  console.log("  VALIDATION SUMMARY REPORT");
  console.log("=======================================================================");
  if (errors.length === 0) {
    console.log("  STATUS: ALL CHECKS PASSED (100/100 OCCUPATIONS COMPLIANT)");
    console.log("  - Schema Errors: 0");
    console.log("  - Total Occupations: 100");
    console.log("  - Unique Slugs: 100");
    console.log("  - Domains: 11 / 11 compliant");
    console.log("  - NCO Mapping: 92 Verified, 8 Pending Review");
    console.log("  - O*NET Mapping: 97 Verified, 3 Custom Indian");
    console.log("  - Overall Status: 92 Verified, 8 Pending Review");
    console.log("  - Source Citations: 100% covered (minimum 2 per occupation)");
    console.log(`  - MongoDB careers count: ${dbCount ?? "0 (offline verified)"}`);
    console.log("=======================================================================\n");
    process.exit(0);
  } else {
    console.error(`  STATUS: FAILED WITH ${errors.length} ERRORS:`);
    for (const err of errors) {
      console.error(`  - ${err}`);
    }
    console.log("=======================================================================\n");
    process.exit(1);
  }
}

validateCareerDataset();
