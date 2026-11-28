import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import mongoose from "mongoose";
import config from "../config/env.js";
import RiasecAssessment from "../models/RiasecAssessment.js";
import Student from "../models/Student.js";
import Career from "../models/Career.js";
import { createApp } from "../server.js";
import { getRecommendationsForStudent } from "../services/careerRecommendationService.js";

let testServer;
let BACKEND_BASE = "";

const TEST_EMAIL_ALPHA = `rec_student_a_${Date.now()}@example.com`;
const TEST_EMAIL_BETA = `rec_student_b_${Date.now()}@example.com`;
const TEST_EMAIL_GAMMA = `rec_student_c_${Date.now()}@example.com`;
const TEST_PASSWORD = "Password123!";

describe("Task 7.3.6B: Career Recommendation REST API Integration Test Suite", () => {
  let tokenAlpha = "";
  let studentAlphaId = "";
  let tokenBeta = "";
  let studentBetaId = "";
  let tokenGamma = "";
  let studentGammaId = "";

  before(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(config.mongodbUri);
    }

    // Launch test server on an ephemeral port
    const app = createApp();
    await new Promise((resolve) => {
      testServer = app.listen(0, () => {
        const port = testServer.address().port;
        BACKEND_BASE = `http://127.0.0.1:${port}/api`;
        resolve();
      });
    });

    // 1. Register Student Alpha: Class 12 Science (PCM)
    const resA = await fetch(`${BACKEND_BASE}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Rohit Sharma Alpha",
        email: TEST_EMAIL_ALPHA,
        password: TEST_PASSWORD,
        educationLevel: "Class 12",
        institutionName: "Delhi Public School RK Puram",
        courseOrStream: "Science (PCM)"
      })
    });
    assert.equal(resA.status, 201);
    const dataA = await resA.json();
    tokenAlpha = dataA.token;
    studentAlphaId = dataA.student.id;

    // 2. Register Student Beta: College B.Tech CSE
    const resB = await fetch(`${BACKEND_BASE}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Ananya Iyer Beta",
        email: TEST_EMAIL_BETA,
        password: TEST_PASSWORD,
        educationLevel: "College",
        institutionName: "IIT Madras",
        courseOrStream: "B.Tech Computer Science"
      })
    });
    assert.equal(resB.status, 201);
    const dataB = await resB.json();
    tokenBeta = dataB.token;
    studentBetaId = dataB.student.id;

    // 3. Register Student Gamma: Class 10 (no assessment yet)
    const resC = await fetch(`${BACKEND_BASE}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Aditya Verma Gamma",
        email: TEST_EMAIL_GAMMA,
        password: TEST_PASSWORD,
        educationLevel: "Class 10",
        institutionName: "National Public School",
        courseOrStream: "General"
      })
    });
    assert.equal(resC.status, 201);
    const dataC = await resC.json();
    tokenGamma = dataC.token;
    studentGammaId = dataC.student.id;

    // 4. Create completed RIASEC Assessment for Student Alpha
    // Realistic: 12, Investigative: 23, Artistic: 9, Social: 8, Enterprising: 10, Conventional: 20
    const assessmentAlpha = new RiasecAssessment({
      student: studentAlphaId,
      provider: "onet_web_services",
      assessmentType: "mini_ip_30",
      status: "completed",
      scores: [
        { code: "realistic", title: "Realistic", score: 12 },
        { code: "investigative", title: "Investigative", score: 23 },
        { code: "artistic", title: "Artistic", score: 9 },
        { code: "social", title: "Social", score: 8 },
        { code: "enterprising", title: "Enterprising", score: 10 },
        { code: "conventional", title: "Conventional", score: 20 }
      ],
      completedAt: new Date()
    });
    await assessmentAlpha.save();

    // 5. Create in-progress RIASEC Assessment for Student Gamma
    const assessmentGamma = new RiasecAssessment({
      student: studentGammaId,
      provider: "onet_web_services",
      assessmentType: "mini_ip_30",
      status: "in_progress",
      startedAt: new Date()
    });
    await assessmentGamma.save();
  });

  after(async () => {
    await Student.deleteMany({
      email: { $in: [TEST_EMAIL_ALPHA, TEST_EMAIL_BETA, TEST_EMAIL_GAMMA] }
    });
    await RiasecAssessment.deleteMany({
      student: { $in: [studentAlphaId, studentBetaId, studentGammaId] }
    });
    if (testServer) {
      await new Promise((resolve) => testServer.close(resolve));
    }
    await mongoose.disconnect();
  });

  // Test 1: Unauthenticated request rejected
  it("1. Unauthenticated request to recommendation endpoint is rejected with 401", async () => {
    const postRes = await fetch(`${BACKEND_BASE}/recommendations/careers`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({})
    });
    assert.equal(postRes.status, 401);
    const postBody = await postRes.json();
    assert.equal(postBody.success, false);
    assert.ok(postBody.message.includes("Authentication required"));

    const getRes = await fetch(`${BACKEND_BASE}/recommendations/careers`, {
      method: "GET"
    });
    assert.equal(getRes.status, 401);
  });

  // Test 2: Authenticated request succeeds
  it("2. Authenticated request succeeds with 200 OK and recommendation payload", async () => {
    const res = await fetch(`${BACKEND_BASE}/recommendations/careers`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenAlpha}`
      },
      body: JSON.stringify({})
    });

    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.status, "ok");
    assert.ok(body.data);
    assert.ok(body.data.recommendationTiers);
  });

  // Test 3: Student profile retrieval works and contains only safe non-sensitive fields
  it("3. Student profile retrieval works and contains only safe non-sensitive fields", async () => {
    const res = await fetch(`${BACKEND_BASE}/recommendations/careers`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenAlpha}`
      },
      body: JSON.stringify({})
    });

    assert.equal(res.status, 200);
    const body = await res.json();
    const summary = body.data.studentSummary;

    assert.equal(summary.fullName, "Rohit Sharma Alpha");
    assert.equal(summary.educationLevel, "Class 12");
    assert.equal(summary.courseOrStream, "Science (PCM)");
    assert.equal(summary.assessmentStatus, "completed");

    // Strictly ensure no private fields leaked
    assert.equal(summary.passwordHash, undefined);
    assert.equal(summary.email, undefined);
    assert.equal(summary.__v, undefined);
  });

  // Test 4: Completed RIASEC assessment is correctly used
  it("4. Completed RIASEC assessment is correctly used in interest calculations", async () => {
    const res = await fetch(`${BACKEND_BASE}/recommendations/careers`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenAlpha}`
      },
      body: JSON.stringify({})
    });

    assert.equal(res.status, 200);
    const body = await res.json();
    const { pathwayCompatible } = body.data.recommendationTiers;

    assert.ok(pathwayCompatible.length > 0);
    const topPick = pathwayCompatible[0];
    assert.ok(typeof topPick.interest.score === "number");
    assert.ok(topPick.interest.score >= 0 && topPick.interest.score <= 100);
    assert.equal(topPick.interest.isAvailable, true);
    assert.equal(topPick.interest.method, "pearson");
  });

  // Test 5: Recommendation service receives the expected data and creates discrete tiers
  it("5. Recommendation service receives data and creates discrete non-overlapping tiers", async () => {
    const res = await fetch(`${BACKEND_BASE}/recommendations/careers`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenAlpha}`
      },
      body: JSON.stringify({})
    });

    assert.equal(res.status, 200);
    const body = await res.json();
    const { pathwayCompatible, examGated, prerequisiteGap, specializedIndianCadres } =
      body.data.recommendationTiers;

    const total =
      pathwayCompatible.length +
      examGated.length +
      prerequisiteGap.length +
      specializedIndianCadres.length;

    assert.equal(total, 100, "All 100 occupations accounted for across tiers");
    assert.equal(specializedIndianCadres.length, 7, "Exactly 7 specialized Indian cadres");

    for (const cadre of specializedIndianCadres) {
      assert.equal(cadre.interest.score, null, "Cadres have null interest score (zero fabrication)");
      assert.equal(cadre.isSpecialCadre, true);
    }
  });

  // Test 6: Valid domain preference accepted
  it("6. Valid domain preference is accepted and evaluates domain alignment", async () => {
    const res = await fetch(`${BACKEND_BASE}/recommendations/careers`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenAlpha}`
      },
      body: JSON.stringify({
        targetDomain: "Science, Technology and IT"
      })
    });

    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.data.studentSummary.targetDomain, "Science, Technology and IT");

    // Software engineer in pathwayCompatible tier should have isMatch = true
    const se = body.data.recommendationTiers.pathwayCompatible.find(
      (c) => c.occupationId === "software-engineer"
    );
    assert.ok(se);
    assert.equal(se.domainPreference.isMatch, true);
    assert.equal(se.domainPreference.status, "match");
  });

  // Test 7: Invalid domain preference handled safely with 400 Bad Request
  it("7. Invalid domain preference is handled safely with 400 Bad Request", async () => {
    const res = await fetch(`${BACKEND_BASE}/recommendations/careers`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenAlpha}`
      },
      body: JSON.stringify({
        targetDomain: "Astrology and Wizardry"
      })
    });

    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.success, false);
    assert.ok(body.message.includes("Invalid career domain"));
    assert.ok(body.message.includes("CAREER_DOMAINS"));
  });

  // Test 8: Skills input handled correctly
  it("8. Skills input is handled correctly with Jaccard coverage and 400 on invalid format", async () => {
    // Valid skills array
    const validRes = await fetch(`${BACKEND_BASE}/recommendations/careers`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenAlpha}`
      },
      body: JSON.stringify({
        declaredSkills: ["JavaScript", "Python", "Problem Solving", "Data Analysis"]
      })
    });

    assert.equal(validRes.status, 200);
    const validBody = await validRes.json();
    assert.equal(validBody.data.studentSummary.declaredSkillsCount, 4);

    const se = validBody.data.recommendationTiers.pathwayCompatible.find(
      (c) => c.occupationId === "software-engineer"
    );
    assert.ok(se);
    assert.equal(se.skills.isAvailable, true);
    assert.ok(se.skills.score > 0);
    assert.ok(se.skills.matchedCount > 0);

    // Invalid skills input (string instead of array)
    const invalidRes = await fetch(`${BACKEND_BASE}/recommendations/careers`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenAlpha}`
      },
      body: JSON.stringify({
        declaredSkills: "not-an-array"
      })
    });

    assert.equal(invalidRes.status, 400);
    const invalidBody = await invalidRes.json();
    assert.equal(invalidBody.success, false);
    assert.ok(invalidBody.message.includes("declaredSkills must be an array"));
  });

  // Test 9: Missing/incomplete RIASEC handled gracefully
  it("9. Missing/incomplete RIASEC returns 422, or 200 when allowIncomplete: true", async () => {
    // Student Gamma has in-progress assessment -> 422
    const res422 = await fetch(`${BACKEND_BASE}/recommendations/careers`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenGamma}`
      },
      body: JSON.stringify({})
    });

    assert.equal(res422.status, 422);
    const body422 = await res422.json();
    assert.equal(body422.success, false);
    assert.ok(body422.message.includes("in progress") || body422.message.includes("complete"));

    // Student Gamma with allowIncomplete: true -> succeeds with 200 and unmeasured interest
    const res200 = await fetch(`${BACKEND_BASE}/recommendations/careers`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenGamma}`
      },
      body: JSON.stringify({ allowIncomplete: true })
    });

    assert.equal(res200.status, 200);
    const body200 = await res200.json();
    assert.equal(body200.data.studentSummary.assessmentStatus, "not_completed");
    assert.ok(body200.data.recommendationTiers.pathwayCompatible.length > 0);
  });

  // Test 10: Empty career database handled gracefully
  it("10. Empty career database is handled gracefully without crash", async () => {
    // Invoke service directly with careers: [] to test empty DB behavior
    const result = await getRecommendationsForStudent(studentAlphaId, {
      careers: []
    });

    assert.ok(result);
    assert.equal(result.metadata.totalOccupationsEvaluated, 0);
    assert.equal(result.recommendationTiers.pathwayCompatible.length, 0);
    assert.equal(result.recommendationTiers.examGated.length, 0);
    assert.equal(result.recommendationTiers.prerequisiteGap.length, 0);
    assert.equal(result.recommendationTiers.specializedIndianCadres.length, 0);
  });

  // Test 11: Student cannot access another student's data (IDOR Protection)
  it("11. Student cannot access another student's data via studentId parameter (403 Forbidden)", async () => {
    // Student Alpha attempts to pass Student Beta's ID
    const res = await fetch(`${BACKEND_BASE}/recommendations/careers`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenAlpha}`
      },
      body: JSON.stringify({
        studentId: studentBetaId
      })
    });

    assert.equal(res.status, 403);
    const body = await res.json();
    assert.equal(body.success, false);
    assert.ok(body.message.includes("Access denied"));
  });

  // Test 12: Academic prediction missing does not break recommendations
  it("12. Missing academic prediction works gracefully, and supplied prediction attaches cleanly", async () => {
    // Missing academic prediction
    const resNoAcad = await fetch(`${BACKEND_BASE}/recommendations/careers`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenAlpha}`
      },
      body: JSON.stringify({})
    });

    assert.equal(resNoAcad.status, 200);
    const bodyNoAcad = await resNoAcad.json();
    assert.equal(bodyNoAcad.data.academicIndicator.isAvailable, false);
    assert.ok(bodyNoAcad.data.academicIndicator.developmentalInsight.includes("not supplied"));

    // Supplied academic prediction
    const resWithAcad = await fetch(`${BACKEND_BASE}/recommendations/careers`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenAlpha}`
      },
      body: JSON.stringify({
        academicPrediction: {
          predicted_score: 218.4,
          score_scale: "0-300",
          model_name: "Saber Pro Ridge Benchmark"
        }
      })
    });

    assert.equal(resWithAcad.status, 200);
    const bodyWithAcad = await resWithAcad.json();
    assert.equal(bodyWithAcad.data.academicIndicator.isAvailable, true);
    assert.equal(bodyWithAcad.data.academicIndicator.predictedScore, 218.4);
    assert.equal(bodyWithAcad.data.academicIndicator.scoreScale, "0-300");
  });

  // Test 13: Recommendation response structure is correct
  it("13. Complete recommendation response schema adheres to API specifications", async () => {
    const res = await fetch(`${BACKEND_BASE}/recommendations/careers`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenAlpha}`
      },
      body: JSON.stringify({})
    });

    assert.equal(res.status, 200);
    const body = await res.json();

    assert.equal(body.success, true);
    assert.equal(body.status, "ok");
    assert.ok(body.data);

    // Verify root sections
    const data = body.data;
    assert.ok(data.studentSummary);
    assert.ok(data.recommendationTiers);
    assert.ok(data.academicIndicator);
    assert.ok(data.metadata);

    // Verify career item shape
    const sampleItem = data.recommendationTiers.pathwayCompatible[0];
    assert.ok(sampleItem.occupationId);
    assert.ok(sampleItem.occupationTitle);
    assert.ok(sampleItem.domain);
    assert.ok(sampleItem.interest);
    assert.ok(sampleItem.pathway);
    assert.ok(sampleItem.skills);
    assert.ok(sampleItem.domainPreference);
    assert.ok(sampleItem.explanation);
    assert.ok(sampleItem.explanation.matchFactors);
  });

  // Test 14: GET convenience endpoint works identically
  it("14. GET /api/recommendations/careers convenience endpoint functions with query parameters", async () => {
    const res = await fetch(
      `${BACKEND_BASE}/recommendations/careers?targetDomain=Science%2C%20Technology%20and%20IT`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${tokenAlpha}`
        }
      }
    );

    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.data.studentSummary.targetDomain, "Science, Technology and IT");
    assert.ok(body.data.recommendationTiers.pathwayCompatible.length > 0);
  });

  // Test 15: POST returns exactly 10 ranked career recommendations sorted descending
  it("15. POST /api/recommendations/careers returns topRecommendations capped at 10 and ranked #1-#10", async () => {
    const res = await fetch(`${BACKEND_BASE}/recommendations/careers`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenAlpha}`
      },
      body: JSON.stringify({})
    });

    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.ok(Array.isArray(body.data.topRecommendations));
    assert.equal(body.data.topRecommendations.length, 10);
    assert.equal(body.data.metadata.topRecommendationsCount, 10);
    assert.equal(body.data.metadata.totalOccupationsEvaluated, 100);

    for (let i = 0; i < body.data.topRecommendations.length; i++) {
      const rec = body.data.topRecommendations[i];
      assert.equal(rec.rank, i + 1);
      assert.notEqual(rec.isSpecialCadre, true);
      assert.ok(
        [
          "eligible_direct_pathway",
          "pathway_compatible_education_required",
          "exam_gated_open_stream"
        ].includes(rec.pathway.status)
      );
      if (i > 0) {
        assert.ok(body.data.topRecommendations[i - 1].interest.score >= rec.interest.score);
      }
    }
  });

  // Test 16: Domain filter with fewer than 10 eligible careers handles < 10 gracefully
  it("16. GET /api/recommendations/careers handles fewer than 10 eligible careers when domain-filtered", async () => {
    const domain = "Defence, Security and Public Safety";
    const res = await fetch(
      `${BACKEND_BASE}/recommendations/careers?targetDomain=${encodeURIComponent(domain)}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${tokenAlpha}`
        }
      }
    );

    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.ok(Array.isArray(body.data.topRecommendations));
    assert.ok(body.data.topRecommendations.length > 0);
    assert.ok(body.data.topRecommendations.length < 10);
    assert.equal(body.data.metadata.topRecommendationsCount, body.data.topRecommendations.length);

    body.data.topRecommendations.forEach((rec, index) => {
      assert.equal(rec.rank, index + 1);
      assert.equal(rec.domain, domain);
    });
  });

  // Test 17: allowIncomplete returns deterministic ranked Top 10 via query/POST
  it("17. POST /api/recommendations/careers supports Top 10 alongside allowIncomplete and skills", async () => {
    const res = await fetch(`${BACKEND_BASE}/recommendations/careers`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenAlpha}`
      },
      body: JSON.stringify({
        allowIncomplete: true,
        declaredSkills: ["Python", "SQL"]
      })
    });

    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.data.topRecommendations.length, 10);
    body.data.topRecommendations.forEach((rec, index) => {
      assert.equal(rec.rank, index + 1);
      assert.ok(rec.skills);
      assert.ok(rec.academicAlignment);
    });
  });
});
