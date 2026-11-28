import assert from "node:assert/strict";

const FRONTEND_URL = "http://localhost:5173";
const BACKEND_URL = "http://localhost:5000/api";

async function runRiasecIntegrationTests() {
  console.log("=== RIASEC Assessment Frontend-to-Backend End-to-End Integration Tests ===\n");

  // 1. Verify Vite Frontend Server
  console.log("1. Checking Vite Frontend server (http://localhost:5173)...");
  const feRes = await fetch(FRONTEND_URL);
  assert.equal(feRes.status, 200, "Vite frontend server must return 200");
  const feHtml = await feRes.text();
  assert.ok(feHtml.includes('<div id="root">'), "Frontend HTML must contain React root div");
  console.log("   ✓ Vite frontend server is up and serving index.html.\n");

  // 2. Verify Backend Server Health
  console.log("2. Checking Backend server health (http://localhost:5000/api/health)...");
  const beRes = await fetch(`${BACKEND_URL}/health`);
  assert.equal(beRes.status, 200, "Backend health endpoint must return 200");
  const beData = await beRes.json();
  assert.equal(beData.status, "ok");
  assert.equal(beData.database?.status, "connected");
  console.log("   ✓ Backend server is up and connected to MongoDB.\n");

  // 3. Test Unauthenticated Access Protection
  console.log("3. Verifying unauthenticated access to RIASEC endpoints returns 401...");
  const unauthQuestions = await fetch(`${BACKEND_URL}/riasec/questions`);
  assert.equal(unauthQuestions.status, 401, "GET /riasec/questions without token should return 401");

  const unauthStart = await fetch(`${BACKEND_URL}/riasec/assessments`, { method: "POST" });
  assert.equal(unauthStart.status, 401, "POST /riasec/assessments without token should return 401");
  console.log("   ✓ RIASEC endpoints properly reject unauthenticated requests with HTTP 401.\n");

  // 4. Authenticate Test Student
  console.log("4. Registering fresh test student for RIASEC assessment session...");
  const testEmail = `riasec_e2e_${Date.now()}@test.edu`;
  const regRes = await fetch(`${BACKEND_URL}/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      fullName: "RIASEC Integration Student",
      email: testEmail,
      password: "Password123!",
      educationLevel: "College"
    })
  });
  assert.equal(regRes.status, 201, "Registration should succeed with 201");
  const regData = await regRes.json();
  const token = regData.token;
  assert.ok(token, "Auth token must be returned");
  console.log(`   ✓ Student registered and authenticated (${testEmail}).\n`);

  const authHeaders = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`
  };

  // 5. Retrieve Official Questions
  console.log("5. Calling GET /api/riasec/questions (O*NET Mini-IP 30)...");
  const qRes = await fetch(`${BACKEND_URL}/riasec/questions`, { headers: authHeaders });
  assert.equal(qRes.status, 200, "GET /riasec/questions should return 200");
  const qData = await qRes.json();
  assert.equal(qData.status, "ok");
  assert.equal(qData.total, 30, "Must return exactly 30 questions");
  assert.equal(qData.questions.length, 30);
  assert.equal(qData.answer_options.length, 5, "Must return 5 Likert options");
  assert.equal(qData.questions[0].index, 1);
  assert.equal(qData.questions[29].index, 30);
  console.log(`   ✓ Retrieved 30 official questions and 5 Likert answer options from O*NET cache.\n`);

  // 6. Start Assessment
  console.log("6. Calling POST /api/riasec/assessments to start in_progress session...");
  const startRes = await fetch(`${BACKEND_URL}/riasec/assessments`, {
    method: "POST",
    headers: authHeaders
  });
  assert.equal(startRes.status, 201, "POST /riasec/assessments should return 201");
  const startData = await startRes.json();
  assert.equal(startData.status, "ok");
  const assessmentId = startData.assessment.id;
  assert.ok(assessmentId, "Assessment ID must be returned");
  assert.equal(startData.assessment.status, "in_progress");
  console.log(`   ✓ Assessment started with ID ${assessmentId} (status: in_progress).\n`);

  // 7. Incremental Autosave (Questions 1 to 15)
  console.log("7. Calling PUT /api/riasec/assessments/:id/responses with first 15 answers...");
  const firstBatch = [];
  for (let i = 1; i <= 15; i++) {
    firstBatch.push({ questionIndex: i, responseValue: (i % 5) + 1 });
  }
  const saveRes1 = await fetch(`${BACKEND_URL}/riasec/assessments/${assessmentId}/responses`, {
    method: "PUT",
    headers: authHeaders,
    body: JSON.stringify({ responses: firstBatch })
  });
  assert.equal(saveRes1.status, 200, "PUT responses should return 200");
  const save1Data = await saveRes1.json();
  assert.equal(save1Data.status, "ok");
  assert.equal(save1Data.assessment.answeredCount, 15);
  console.log("   ✓ Saved responses for questions 1..15 cleanly.\n");

  // 8. Restore Saved Answers on Resume
  console.log("8. Verifying session restore via GET /api/riasec/assessments/:id ...");
  const detailRes = await fetch(`${BACKEND_URL}/riasec/assessments/${assessmentId}`, {
    headers: authHeaders
  });
  assert.equal(detailRes.status, 200);
  const detailData = await detailRes.json();
  assert.equal(detailData.status, "ok");
  assert.equal(detailData.assessment.responses.length, 15);
  assert.equal(detailData.assessment.responses[0].questionIndex, 1);
  assert.equal(detailData.assessment.responses[0].responseValue, 2);
  console.log("   ✓ Resume verification successful: 15 answers restored from database.\n");

  // 9. Incomplete Submission Rejection (Gatekeeper Test)
  console.log("9. Attempting submission of incomplete assessment (15 of 30 answered)...");
  const incompleteSubmitRes = await fetch(`${BACKEND_URL}/riasec/assessments/${assessmentId}/submit`, {
    method: "POST",
    headers: authHeaders
  });
  assert.equal(incompleteSubmitRes.status, 400, "Submitting incomplete assessment should return 400");
  const incompleteSubmitData = await incompleteSubmitRes.json();
  assert.equal(incompleteSubmitData.status, "error");
  assert.ok(incompleteSubmitData.message.includes("Cannot submit incomplete assessment"));
  console.log("   ✓ Incomplete submission properly blocked by backend with HTTP 400.\n");

  // 10. Save Remaining Answers (Questions 16 to 30)
  console.log("10. Saving remaining 15 answers (questions 16 to 30)...");
  const secondBatch = [];
  for (let i = 16; i <= 30; i++) {
    secondBatch.push({ questionIndex: i, responseValue: ((i * 2) % 5) + 1 });
  }
  const saveRes2 = await fetch(`${BACKEND_URL}/riasec/assessments/${assessmentId}/responses`, {
    method: "PUT",
    headers: authHeaders,
    body: JSON.stringify({ responses: secondBatch })
  });
  assert.equal(saveRes2.status, 200);
  const save2Data = await saveRes2.json();
  assert.equal(save2Data.assessment.answeredCount, 30);
  console.log("   ✓ All 30 question responses saved to active session.\n");

  // 11. Final Submission to Official O*NET API
  console.log("11. Submitting complete 30-item assessment for official O*NET scoring...");
  const finalSubmitRes = await fetch(`${BACKEND_URL}/riasec/assessments/${assessmentId}/submit`, {
    method: "POST",
    headers: authHeaders
  });
  assert.equal(finalSubmitRes.status, 200, "Submission should return 200 OK");
  const finalSubmitData = await finalSubmitRes.json();
  assert.equal(finalSubmitData.status, "ok");
  const completedAssessment = finalSubmitData.assessment;
  assert.equal(completedAssessment.status, "completed");
  assert.ok(completedAssessment.completedAt);
  assert.equal(completedAssessment.scores.length, 6, "Must contain exactly 6 Holland dimensions");

  const dimensionCodes = completedAssessment.scores.map((s) => s.code);
  assert.deepEqual(
    dimensionCodes.sort(),
    ["artistic", "conventional", "enterprising", "investigative", "realistic", "social"].sort()
  );

  console.log("   ✓ Official O*NET results received:");
  for (const dim of completedAssessment.scores) {
    console.log(`     - ${dim.title.padEnd(14)} (${dim.code}): score ${dim.score}`);
  }
  console.log();

  // 12. Completed Assessment Immutability Check
  console.log("12. Verifying completed assessment cannot be modified via PUT /responses...");
  const modifyAttempt = await fetch(`${BACKEND_URL}/riasec/assessments/${assessmentId}/responses`, {
    method: "PUT",
    headers: authHeaders,
    body: JSON.stringify({ responses: [{ questionIndex: 1, responseValue: 5 }] })
  });
  assert.equal(modifyAttempt.status, 409, "Modifying completed assessment should return 409 Conflict");
  console.log("   ✓ Completed assessment is immutable.\n");

  // 13. Verify Assessment History
  console.log("13. Checking assessment history via GET /api/riasec/assessments/history...");
  const historyRes = await fetch(`${BACKEND_URL}/riasec/assessments/history`, {
    headers: authHeaders
  });
  assert.equal(historyRes.status, 200);
  const historyData = await historyRes.json();
  assert.equal(historyData.status, "ok");
  assert.equal(historyData.total, 1);
  assert.equal(historyData.assessments[0].id, assessmentId);
  assert.equal(historyData.assessments[0].status, "completed");
  console.log("   ✓ Assessment history successfully verified.\n");

  console.log("===============================================================");
  console.log("  ALL RIASEC FRONTEND-BACKEND INTEGRATION TESTS PASSED!");
  console.log("===============================================================\n");
}

runRiasecIntegrationTests().catch((err) => {
  console.error("Test failed with error:", err);
  process.exit(1);
});
