import assert from "node:assert/strict";

const FRONTEND_URL = "http://localhost:5173";
const BACKEND_URL = "http://localhost:5000/api";
const FLASK_URL = "http://127.0.0.1:5001";

async function runTests() {
  console.log("=== Academic Prediction Frontend-Backend-ML Integration Tests ===\n");

  // 1. Verify Vite Frontend Server is serving index.html
  console.log("1. Checking Vite Frontend server (http://localhost:5173)...");
  const feRes = await fetch(FRONTEND_URL);
  assert.equal(feRes.status, 200, "Vite frontend should return 200");
  const html = await feRes.text();
  assert.ok(html.includes('<div id="root">'), "HTML must contain root div");
  assert.ok(html.includes("/src/main.jsx"), "HTML must reference main.jsx entry point");
  console.log("   ✓ Frontend server is up and serving index.html with React root.\n");

  // 2. Verify Flask ML Service health
  console.log("2. Checking Flask ML service health (http://127.0.0.1:5001/health)...");
  const flaskRes = await fetch(`${FLASK_URL}/health`);
  assert.equal(flaskRes.status, 200, "Flask health should return 200");
  const flaskData = await flaskRes.json();
  assert.equal(flaskData.status, "ok");
  assert.equal(flaskData.model_name, "HistGradientBoostingRegressor");
  assert.equal(flaskData.models_loaded, true);
  console.log("   ✓ Flask ML service is healthy and model is loaded.\n");

  // 3. Verify Express Backend health
  console.log("3. Checking Express backend health (http://localhost:5000/api/health)...");
  const beRes = await fetch(`${BACKEND_URL}/health`);
  assert.equal(beRes.status, 200, "Express health should return 200");
  const beData = await beRes.json();
  assert.equal(beData.status, "ok");
  assert.equal(beData.database?.status, "connected");
  console.log("   ✓ Express backend is up with MongoDB connected.\n");

  // 4. Test Unauthenticated access to /api/academic/predict (401)
  console.log("4. Testing unauthenticated request to POST /api/academic/predict...");
  const unauthRes = await fetch(`${BACKEND_URL}/academic/predict`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ "CR.HS": 65, "MATH.HS": 70, "NS.HS": 60, "SC.HS": 55, "ENG.HS": 68, birthyear: 2000 })
  });
  assert.equal(unauthRes.status, 401, "Unauthenticated request should return 401");
  console.log("   ✓ Backend properly rejected unauthenticated request with HTTP 401.\n");

  // 5. Authenticate a test user
  console.log("5. Authenticating test user for protected endpoint testing...");
  const testEmail = `verify_academic_${Date.now()}@example.com`;
  const regRes = await fetch(`${BACKEND_URL}/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      fullName: "Frontend QA Tester",
      email: testEmail,
      password: "Password123!",
      educationLevel: "Class 12"
    })
  });
  assert.equal(regRes.status, 201, "Registration should succeed");
  const { token } = await regRes.json();
  assert.ok(token, "JWT token must be present");
  console.log("   ✓ Registered test student and obtained JWT Bearer token.\n");

  // 6. Test Invalid Input (HTTP 400 validation error)
  console.log("6. Testing invalid scores (> 100) and birthyear (< 1950)...");
  const badRes = await fetch(`${BACKEND_URL}/academic/predict`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({
      "CR.HS": 125, // Invalid > 100
      "MATH.HS": -5, // Invalid < 0
      "NS.HS": 60,
      "SC.HS": 55,
      "ENG.HS": 68,
      birthyear: 1920 // Invalid < 1950
    })
  });
  assert.equal(badRes.status, 400, "Invalid input should return 400");
  const badData = await badRes.json();
  assert.equal(badData.status, "error");
  assert.ok(badData.errors?.["CR.HS"], "Should report CR.HS out of range");
  assert.ok(badData.errors?.["MATH.HS"], "Should report MATH.HS out of range");
  assert.ok(badData.errors?.birthyear, "Should report birthyear out of range");
  console.log("   ✓ Backend returned 400 with expected field validation errors:", Object.keys(badData.errors));

  // 7. Test Valid Prediction through full Node -> Flask -> ML pipeline
  console.log("\n7. Testing valid academic prediction request (all 11 features)...");
  const validPayload = {
    "CR.HS": 68.0,
    "MATH.HS": 75.0,
    "NS.HS": 64.0,
    "SC.HS": 59.0,
    "ENG.HS": 70.0,
    birthyear: 2004,
    gender: "F",
    "int.s": 1,
    "comp.s": 1,
    "wasm.s": 1,
    "car.s": 0
  };
  const predRes = await fetch(`${BACKEND_URL}/academic/predict`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify(validPayload)
  });
  assert.equal(predRes.status, 200, "Valid prediction should return 200");
  const predData = await predRes.json();
  assert.equal(predData.status, "ok");
  assert.equal(typeof predData.predicted_score, "number");
  assert.ok(predData.predicted_score >= 0 && predData.predicted_score <= 300, "Score in 0-300 range");
  assert.equal(predData.score_scale, "0-300");
  assert.equal(predData.model_name, "HistGradientBoostingRegressor");
  assert.ok(typeof predData.prediction_note === "string");
  assert.ok(predData.prediction_note.includes("Colombian ICFES Saber Pro (0-300)"));
  console.log(`   ✓ Received valid prediction response:`);
  console.log(`     - Predicted Score: ${predData.predicted_score}`);
  console.log(`     - Score Scale: ${predData.score_scale}`);
  console.log(`     - Model Name: ${predData.model_name}`);
  console.log(`     - Note: ${predData.prediction_note.substring(0, 80)}...`);

  // 8. Test Valid Prediction with Nullable Optional Features
  console.log("\n8. Testing valid prediction with null survey features & gender...");
  const nullSurveyPayload = {
    "CR.HS": 55.0,
    "MATH.HS": 50.0,
    "NS.HS": 52.0,
    "SC.HS": 48.0,
    "ENG.HS": 53.0,
    birthyear: 2002,
    gender: null,
    "int.s": null,
    "comp.s": null,
    "wasm.s": null,
    "car.s": null
  };
  const nullRes = await fetch(`${BACKEND_URL}/academic/predict`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify(nullSurveyPayload)
  });
  assert.equal(nullRes.status, 200, "Null optional fields should succeed");
  const nullData = await nullRes.json();
  assert.equal(nullData.status, "ok");
  console.log(`   ✓ Prediction with null survey values succeeded: ${nullData.predicted_score}`);

  console.log("\n=== ALL INTEGRATION TESTS PASSED SUCCESSFULLY! ===");
}

runTests().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
