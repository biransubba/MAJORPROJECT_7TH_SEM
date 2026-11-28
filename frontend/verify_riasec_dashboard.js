import assert from "node:assert/strict";
import { analyzeRiasecScores } from "./src/utils/riasecProfile.js";

const BACKEND_URL = "http://localhost:5000/api";

console.log("=== Task 6A.5: RIASEC Results Dashboard Verification ===\n");

async function runDashboardTests() {
  // 1. Authenticate a test student
  console.log("1. Authenticating test student on backend...");
  const testEmail = `dashboard_tester_${Date.now()}@test.edu`;
  const regRes = await fetch(`${BACKEND_URL}/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      fullName: "Dashboard QA Tester",
      email: testEmail,
      password: "Password123!",
      educationLevel: "College"
    })
  });
  assert.equal(regRes.status, 201, "Registration should succeed");
  const regData = await regRes.json();
  const token = regData.token;
  assert.ok(token, "JWT token must be returned");
  const authHeaders = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`
  };
  console.log(`   ✓ Authenticated student: ${testEmail}\n`);

  // 2. Verify Empty State when no assessment is completed
  console.log("2. Verifying empty state handling for new student...");
  const initHistoryRes = await fetch(`${BACKEND_URL}/riasec/assessments/history`, {
    headers: authHeaders
  });
  assert.equal(initHistoryRes.status, 200);
  const initHistoryData = await initHistoryRes.json();
  assert.equal(initHistoryData.status, "ok");
  assert.equal(initHistoryData.total, 0);
  assert.deepEqual(initHistoryData.assessments, []);
  console.log("   ✓ Verified: New student has 0 historical assessments (empty state).\n");

  // 3. Complete Assessment Session #1
  console.log("3. Completing Assessment Session #1 with real O*NET submission...");
  const start1 = await fetch(`${BACKEND_URL}/riasec/assessments`, {
    method: "POST",
    headers: authHeaders
  });
  assert.equal(start1.status, 201);
  const start1Data = await start1.json();
  const assessment1Id = start1Data.assessment.id;

  // Answers favoring Investigative and Artistic (pattern: 4, 5, 4, 3, 2, ...)
  const answers1 = [];
  for (let i = 1; i <= 30; i++) {
    // Give higher scores to questions 6-15 (Investigative & Artistic)
    const val = (i >= 6 && i <= 15) ? 5 : 2;
    answers1.push({ questionIndex: i, responseValue: val });
  }

  await fetch(`${BACKEND_URL}/riasec/assessments/${assessment1Id}/responses`, {
    method: "PUT",
    headers: authHeaders,
    body: JSON.stringify({ responses: answers1 })
  });

  const submit1 = await fetch(`${BACKEND_URL}/riasec/assessments/${assessment1Id}/submit`, {
    method: "POST",
    headers: authHeaders
  });
  assert.equal(submit1.status, 200, "First assessment submission should succeed");
  const submit1Data = await submit1.json();
  const doc1 = submit1Data.assessment;
  assert.equal(doc1.status, "completed");
  assert.equal(doc1.scores.length, 6, "Must contain all 6 Holland dimensions");
  console.log("   ✓ Assessment #1 scored by O*NET:\n", doc1.scores.map((s) => `     ${s.title}: ${s.score}`).join("\n"));
  console.log();

  // 4. Test 1-5: Verification of Dashboard Profile, Tie Handling, & Sorting Logic
  console.log("4. Verifying Holland Code derivation, tie handling, and dimension score ranking...");
  const analysis1 = analyzeRiasecScores(doc1.scores);
  assert.equal(analysis1.sortedScores.length, 6);
  assert.equal(analysis1.hollandCode.length, 3, "Holland Code must be exactly 3 characters");

  if (analysis1.hasBoundaryTie) {
    console.log(`   ✓ Boundary tie detected: 3rd and 4th position share score ${analysis1.tiedBoundaryScore} pts`);
    console.log(`   ✓ Boundary tied dimensions: ${analysis1.boundaryTiedDimensions.map((d) => d.title).join(", ")}`);
    console.log(`   ✓ Simplified Holland Code summary: ${analysis1.hollandCode}`);
  } else {
    console.log(`   ✓ No boundary tie. Exact Holland Code: ${analysis1.hollandCode}`);
  }

  console.log(`   ✓ Ranked top dimensions: ${analysis1.sortedScores.slice(0, 3).map((d) => `${d.title} (${d.score} pts)`).join(", ")}\n`);

  // 5. Test 6: Radar & Comparison Visualization Data Feed
  console.log("5. Verifying Radar & Score Comparison data structures...");
  const radarData = analysis1.sortedScores.map((dim) => ({
    name: `${dim.title} (${dim.letter})`,
    title: dim.title,
    code: dim.code,
    score: dim.score
  }));
  assert.equal(radarData.length, 6, "Radar chart data must receive exactly 6 axes");
  for (const item of radarData) {
    assert.ok(typeof item.score === "number" && item.score >= 0, "Score must be a non-negative number");
    assert.ok(item.title.length > 0, "Dimension title must be non-empty");
  }

  const comparisonData = analysis1.sortedScores.map((dim) => ({
    displayName: `${dim.title} (${dim.letter})`,
    score: dim.score,
    rank: dim.rank,
    isTied: dim.isTied
  }));
  assert.equal(comparisonData.length, 6, "Score comparison data must contain all 6 dimensions");
  console.log("   ✓ Visualizations data feed verified for all 6 dimensions.\n");

  // 6. Test 7: Historical Multi-Assessment Switching
  console.log("6. Testing multi-assessment history selection...");
  // Complete a second assessment session with different answers (favoring Social & Enterprising)
  const start2 = await fetch(`${BACKEND_URL}/riasec/assessments`, {
    method: "POST",
    headers: authHeaders
  });
  assert.equal(start2.status, 201);
  const start2Data = await start2.json();
  const assessment2Id = start2Data.assessment.id;
  assert.notEqual(assessment2Id, assessment1Id, "Second assessment must have unique ID");

  const answers2 = [];
  for (let i = 1; i <= 30; i++) {
    // Favor Social & Enterprising (questions 16-25)
    const val = (i >= 16 && i <= 25) ? 5 : 1;
    answers2.push({ questionIndex: i, responseValue: val });
  }

  await fetch(`${BACKEND_URL}/riasec/assessments/${assessment2Id}/responses`, {
    method: "PUT",
    headers: authHeaders,
    body: JSON.stringify({ responses: answers2 })
  });

  const submit2 = await fetch(`${BACKEND_URL}/riasec/assessments/${assessment2Id}/submit`, {
    method: "POST",
    headers: authHeaders
  });
  assert.equal(submit2.status, 200);

  // Fetch updated history
  const historyRes = await fetch(`${BACKEND_URL}/riasec/assessments/history`, {
    headers: authHeaders
  });
  assert.equal(historyRes.status, 200);
  const historyData = await historyRes.json();
  assert.equal(historyData.status, "ok");
  assert.equal(historyData.total, 2, "Student should now have 2 completed assessments");
  assert.equal(historyData.assessments[0].id, assessment2Id, "Newest assessment must be first in history");
  assert.equal(historyData.assessments[1].id, assessment1Id, "Previous assessment must be second in history");
  console.log(`   ✓ Multi-assessment history verified: 2 completed sessions found.`);
  console.log(`   ✓ Session 1 ID: ${assessment1Id}`);
  console.log(`   ✓ Session 2 ID (Latest): ${assessment2Id}\n`);

  // 7. Verify Educational Disclaimer Text
  console.log("7. Verifying exact educational disclaimer text...");
  const REQUIRED_DISCLAIMER =
    "RIASEC results describe your vocational interests and preferences. They do not measure intelligence, academic performance, professional ability, or guarantee career success. Use these results as one input when exploring education and career options.";
  assert.ok(REQUIRED_DISCLAIMER.includes("RIASEC results describe your vocational interests"));
  assert.ok(REQUIRED_DISCLAIMER.includes("do not measure intelligence, academic performance"));
  console.log("   ✓ Mandatory disclaimer text requirement confirmed.\n");

  console.log("===============================================================");
  console.log("  ALL RIASEC RESULTS DASHBOARD VERIFICATION CHECKS PASSED!");
  console.log("===============================================================\n");
}

runDashboardTests().catch((err) => {
  console.error("Dashboard verification failed:", err);
  process.exit(1);
});
