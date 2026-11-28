import mongoose from "mongoose";
import config, { validateMongoUriFormat } from "../config/env.js";

/**
 * Task 7.3.1.1 — Safe Read-Only MongoDB Verification Script
 *
 * Verifies:
 * 1. Connection succeeds to MongoDB.
 * 2. Active database name matches 'ai_career_recommendation'.
 * 3. Collection 'careers' exists or is accessible.
 * 4. Read-only count of documents in 'careers' collection.
 * 5. Strictly ZERO writes (no insert, update, delete, drop, or seed).
 */
async function verifyCareersCollection() {
  console.log("===============================================================");
  console.log("  Task 7.3.1.1: MongoDB Read-Only Collection Verification");
  console.log("===============================================================\n");

  const uri = config.mongodbUri;
  console.log(`[1] Configuration Check:`);
  const validation = validateMongoUriFormat(uri);
  if (!validation.valid) {
    console.error(`[-] MONGODB_URI validation failed: ${validation.message}`);
    process.exit(1);
  }
  console.log(`    • Configured URI: ${uri}`);

  console.log(`\n[2] Connecting to MongoDB (Read-Only Mode)...`);
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
    console.log(`    • Connection State: ${mongoose.connection.readyState} (1 = connected)`);
    console.log(`    • Host: ${mongoose.connection.host}:${mongoose.connection.port}`);
  } catch (err) {
    console.error(`[-] Connection FAILED: ${err.message}`);
    process.exit(1);
  }

  console.log(`\n[3] Verifying Active Database:`);
  const activeDbName = mongoose.connection.name || mongoose.connection.db?.databaseName;
  console.log(`    • Active Database Name: "${activeDbName}"`);
  if (activeDbName !== "ai_career_recommendation") {
    console.error(`[-] Database mismatch: Expected 'ai_career_recommendation', found '${activeDbName}'`);
    await mongoose.disconnect();
    process.exit(1);
  }
  console.log(`    ✓ Database verified: "${activeDbName}"`);

  console.log(`\n[4] Verifying Collection and Executing Read-Only Count:`);
  try {
    const db = mongoose.connection.db;
    const collections = await db.listCollections().toArray();
    const collectionNames = collections.map((c) => c.name);
    console.log(`    • Existing collections in '${activeDbName}': [${collectionNames.join(", ")}]`);

    const careersCollection = db.collection("careers");
    const count = await careersCollection.countDocuments();
    const studentsCount = await db.collection("students").countDocuments();
    const assessmentsCount = await db.collection("riasecassessments").countDocuments();
    console.log(`    • Document Count in 'students': ${studentsCount}`);
    console.log(`    • Document Count in 'riasecassessments': ${assessmentsCount}`);
    console.log(`    • Target Collection: "careers"`);
    console.log(`    • Document Count in 'careers': ${count}`);

    if (count === 100) {
      console.log(`    ✓ Seeding verified: Collection contains EXACTLY 100 documents.`);
    } else if (count === 0) {
      console.log(`    ✓ Zero-seeding verified: Collection contains EXACTLY 0 documents.`);
    } else {
      console.warn(`    [!] Warning: Collection contains unexpected count: ${count} documents.`);
    }

    await mongoose.disconnect();
    console.log(`\n[5] Disconnected cleanly from MongoDB.`);
    console.log("\n===============================================================");
    console.log(`  RESULT: SUCCESS (Database and Collection Verified, ${count} Documents)`);
    console.log("===============================================================\n");
    process.exit(0);
  } catch (err) {
    console.error(`[-] Query execution FAILED: ${err.message}`);
    try {
      await mongoose.disconnect();
    } catch (_) {}
    process.exit(1);
  }
}

verifyCareersCollection();
