import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import mongoose from "mongoose";
import config from "../config/env.js";
import RiasecAssessment from "../models/RiasecAssessment.js";
import Student from "../models/Student.js";
import { createApp } from "../server.js";
import { setOnetFetchMock } from "../services/onetService.js";
import {
  getAssessmentById,
  getAssessmentHistory,
  getOfficialQuestions,
  saveAssessmentResponses,
  startAssessment,
  submitAssessment
} from "../services/riasecAssessmentService.js";

let testServer;
let BACKEND_BASE = "";
const STUDENT_A_EMAIL = `riasec_test_a_${Date.now()}@example.com`;
const STUDENT_B_EMAIL = `riasec_test_b_${Date.now()}@example.com`;
const TEST_PASSWORD = "Password123!";

function generateMockOnetQuestions() {
  const areas = ["realistic", "investigative", "artistic", "social", "enterprising", "conventional"];
  const questions = [];
  for (let i = 1; i <= 30; i++) {
    const area = areas[Math.floor((i - 1) / 5)];
    questions.push({
      index: i,
      area,
      text: `Mock Work Activity Question ${i}`
    });
  }
  return {
    start: 1,
    end: 30,
    total: 30,
    answer_option: [
      { value: 1, name: "Strongly Dislike" },
      { value: 2, name: "Dislike" },
      { value: 3, name: "Unsure" },
      { value: 4, name: "Like" },
      { value: 5, name: "Strongly Like" }
    ],
    question: questions
  };
}

function generateMockOnetResults(scores = [14, 22, 18, 12, 10, 16]) {
  const codes = ["realistic", "investigative", "artistic", "social", "enterprising", "conventional"];
  const titles = ["Realistic", "Investigative", "Artistic", "Social", "Enterprising", "Conventional"];
  return {
    careers: "https://api-v2.onetcenter.org/mnm/interestprofiler/careers?realistic=14",
    result: codes.map((code, idx) => ({
      code,
      title: titles[idx],
      description: `Official description for ${titles[idx]} interests.`,
      score: scores[idx]
    }))
  };
}

describe("Task 6A.3: Backend RIASEC Assessment Model & Services", () => {
  let tokenA = "";
  let studentAId = "";
  let tokenB = "";
  let studentBId = "";
  let assessmentAId = "";

  before(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(config.mongodbUri);
    }

    // Launch test server on an ephemeral port in the same process
    const app = createApp();
    await new Promise((resolve) => {
      testServer = app.listen(0, () => {
        const port = testServer.address().port;
        BACKEND_BASE = `http://127.0.0.1:${port}/api`;
        resolve();
      });
    });

    // Register Student A
    const resA = await fetch(`${BACKEND_BASE}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "RIASEC Student Alpha",
        email: STUDENT_A_EMAIL,
        password: TEST_PASSWORD,
        educationLevel: "Class 12"
      })
    });
    assert.equal(resA.status, 201, "Student A registration should succeed");
    const dataA = await resA.json();
    tokenA = dataA.token;
    studentAId = dataA.student.id;

    // Register Student B
    const resB = await fetch(`${BACKEND_BASE}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "RIASEC Student Beta",
        email: STUDENT_B_EMAIL,
        password: TEST_PASSWORD,
        educationLevel: "College"
      })
    });
    assert.equal(resB.status, 201, "Student B registration should succeed");
    const dataB = await resB.json();
    tokenB = dataB.token;
    studentBId = dataB.student.id;

    // Install controlled mock fetch for O*NET requests to avoid external dependency in unit tests
    setOnetFetchMock(async (url) => {
      if (url.includes("/questions_30")) {
        return {
          ok: true,
          status: 200,
          json: async () => generateMockOnetQuestions()
        };
      }
      if (url.includes("/results?answers=")) {
        return {
          ok: true,
          status: 200,
          json: async () => generateMockOnetResults()
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ api_version: "2.0.0" })
      };
    });
  });

  after(async () => {
    setOnetFetchMock(null); // Restore default fetch
    await Student.deleteMany({ email: { $in: [STUDENT_A_EMAIL, STUDENT_B_EMAIL] } });
    await RiasecAssessment.deleteMany({ student: { $in: [studentAId, studentBId] } });
    if (testServer) {
      await new Promise((resolve) => testServer.close(resolve));
    }
    await mongoose.disconnect();
  });

  // 1. Unauthenticated access returns 401
  it("1. Unauthenticated access to RIASEC endpoints returns 401", async () => {
    const endpoints = [
      { method: "GET", path: "/questions" },
      { method: "POST", path: "/assessments" },
      { method: "GET", path: "/assessments/history" }
    ];

    for (const ep of endpoints) {
      const res = await fetch(`${BACKEND_BASE}/riasec${ep.path}`, {
        method: ep.method,
        headers: { "Content-Type": "application/json" }
      });
      assert.equal(res.status, 401, `${ep.method} /riasec${ep.path} should require auth`);
      const body = await res.json();
      assert.equal(body.status, "error");
    }
  });

  // 2. Authenticated student can retrieve questions
  it("2. Authenticated student can retrieve official 30 questions and 5 answer options", async () => {
    const res = await fetch(`${BACKEND_BASE}/riasec/questions`, {
      method: "GET",
      headers: { Authorization: `Bearer ${tokenA}` }
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.status, "ok");
    assert.equal(data.total, 30);
    assert.equal(data.questions.length, 30);
    assert.equal(data.answer_options.length, 5);
    assert.equal(data.questions[0].index, 1);
    assert.equal(data.questions[29].index, 30);
    assert.equal(data.answer_options[0].value, 1);
    assert.equal(data.answer_options[4].value, 5);
  });

  // 3. Student can start an assessment
  it("3. Student can start a new in_progress assessment", async () => {
    const res = await fetch(`${BACKEND_BASE}/riasec/assessments`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenA}` }
    });
    assert.equal(res.status, 201);
    const data = await res.json();
    assert.equal(data.status, "ok");
    assert.ok(data.assessment?.id);
    assert.equal(data.assessment.status, "in_progress");
    assert.equal(data.assessment.answeredCount, 0);
    assessmentAId = data.assessment.id;
  });

  // 4. Existing active assessment is handled correctly (resumed, not duplicated)
  it("4. Calling startAssessment with existing active session returns existing assessment", async () => {
    const res = await fetch(`${BACKEND_BASE}/riasec/assessments`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenA}` }
    });
    assert.equal(res.status, 201);
    const data = await res.json();
    assert.equal(data.assessment.id, assessmentAId, "Should return existing active assessment ID");
    assert.equal(data.assessment.status, "in_progress");

    // Verify in DB that only 1 assessment exists for student A
    const count = await RiasecAssessment.countDocuments({ student: studentAId });
    assert.equal(count, 1, "Only one assessment record should exist for Student A");
  });

  // 5. Invalid answer values are rejected
  it("5. Invalid answer values (< 1 or > 5 or non-numeric) are rejected with 400", async () => {
    const testCases = [
      { questionIndex: 1, responseValue: 0 },
      { questionIndex: 1, responseValue: 6 },
      { questionIndex: 1, responseValue: "strongly_like" },
      { questionIndex: 1, responseValue: null }
    ];

    for (const tc of testCases) {
      const res = await fetch(`${BACKEND_BASE}/riasec/assessments/${assessmentAId}/responses`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tokenA}`
        },
        body: JSON.stringify({ responses: [tc] })
      });
      assert.equal(res.status, 400, `Response value ${tc.responseValue} should be rejected with 400`);
      const body = await res.json();
      assert.equal(body.status, "error");
    }
  });

  // 6. Invalid question identifiers are rejected
  it("6. Invalid question identifiers (< 1 or > 30) are rejected with 400", async () => {
    const testCases = [
      { questionIndex: 0, responseValue: 3 },
      { questionIndex: 31, responseValue: 3 },
      { questionIndex: -5, responseValue: 3 },
      { questionIndex: "q99", responseValue: 3 }
    ];

    for (const tc of testCases) {
      const res = await fetch(`${BACKEND_BASE}/riasec/assessments/${assessmentAId}/responses`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tokenA}`
        },
        body: JSON.stringify({ responses: [tc] })
      });
      assert.equal(res.status, 400, `Question index ${tc.questionIndex} should be rejected with 400`);
      const body = await res.json();
      assert.equal(body.status, "error");
    }
  });

  // 7. Duplicate question responses are handled safely
  it("7. Duplicate question responses in payload or sequential calls are updated cleanly", async () => {
    // Send two responses for question 1 in a single payload
    const res = await fetch(`${BACKEND_BASE}/riasec/assessments/${assessmentAId}/responses`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenA}`
      },
      body: JSON.stringify({
        responses: [
          { questionIndex: 1, responseValue: 2 },
          { questionIndex: 1, responseValue: 4 }, // Later value overrides earlier value
          { questionIndex: 2, responseValue: 5 }
        ]
      })
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.assessment.answeredCount, 2);

    const doc = await RiasecAssessment.findById(assessmentAId);
    assert.equal(doc.responses.length, 2);
    assert.equal(doc.responses[0].questionIndex, 1);
    assert.equal(doc.responses[0].responseValue, 4, "Latest value 4 should override 2");
    assert.equal(doc.responses[1].questionIndex, 2);
    assert.equal(doc.responses[1].responseValue, 5);
  });

  // 8. Incomplete assessment cannot be submitted
  it("8. Submitting an incomplete assessment (< 30 answers) returns 400", async () => {
    const res = await fetch(`${BACKEND_BASE}/riasec/assessments/${assessmentAId}/submit`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenA}` }
    });
    assert.equal(res.status, 400);
    const data = await res.json();
    assert.equal(data.status, "error");
    assert.ok(data.message.includes("Cannot submit incomplete assessment"));

    // Ensure status remains in_progress
    const doc = await RiasecAssessment.findById(assessmentAId);
    assert.equal(doc.status, "in_progress");
  });

  // 9. Complete assessment builds the correct 30-character answer string matching /^[12345]{30}$/
  it("9. Complete assessment constructs a valid 30-character answer string", async () => {
    // Fill remaining questions 3 through 30
    const remainingResponses = [];
    for (let i = 3; i <= 30; i++) {
      remainingResponses.push({
        questionIndex: i,
        responseValue: ((i % 5) + 1) // Generates values 1..5
      });
    }

    const saveRes = await fetch(`${BACKEND_BASE}/riasec/assessments/${assessmentAId}/responses`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenA}`
      },
      body: JSON.stringify({ responses: remainingResponses })
    });
    assert.equal(saveRes.status, 200);
    const saveData = await saveRes.json();
    assert.equal(saveData.assessment.answeredCount, 30);

    const doc = await RiasecAssessment.findById(assessmentAId);
    assert.equal(doc.responses.length, 30);

    const answerString = doc.responses.map((r) => r.responseValue).join("");
    assert.equal(answerString.length, 30);
    assert.match(answerString, /^[12345]{30}$/);
  });

  // 10. O*NET result submission works using mocked external responses
  it("10. O*NET result submission marks assessment completed and stores official 6 scores", async () => {
    let capturedUrl = "";
    setOnetFetchMock(async (url) => {
      capturedUrl = url;
      return {
        ok: true,
        status: 200,
        json: async () => generateMockOnetResults([18, 24, 20, 15, 12, 16])
      };
    });

    const res = await fetch(`${BACKEND_BASE}/riasec/assessments/${assessmentAId}/submit`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenA}` }
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.status, "ok");
    assert.equal(data.assessment.status, "completed");
    assert.ok(data.assessment.completedAt);
    assert.equal(data.assessment.scores.length, 6);

    // Verify official dimension scores persisted
    const doc = await RiasecAssessment.findById(assessmentAId);
    assert.equal(doc.status, "completed");
    assert.equal(doc.scores.length, 6);
    assert.equal(doc.scores[0].code, "realistic");
    assert.equal(doc.scores[0].score, 18);
    assert.equal(doc.scores[1].code, "investigative");
    assert.equal(doc.scores[1].score, 24);

    // Verify captured URL has ?answers={30-chars}
    assert.ok(capturedUrl.includes("/results?answers="));
  });

  // 11. O*NET failure does not mark the assessment completed
  it("11. External O*NET failure leaves assessment in_progress with responses intact", async () => {
    // Start a fresh assessment for Student B
    const startRes = await fetch(`${BACKEND_BASE}/riasec/assessments`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenB}` }
    });
    assert.equal(startRes.status, 201);
    const startData = await startRes.json();
    const assessmentBId = startData.assessment.id;

    // Fill all 30 questions for Student B
    const all30 = [];
    for (let i = 1; i <= 30; i++) {
      all30.push({ questionIndex: i, responseValue: 3 });
    }
    await fetch(`${BACKEND_BASE}/riasec/assessments/${assessmentBId}/responses`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenB}`
      },
      body: JSON.stringify({ responses: all30 })
    });

    // Mock O*NET returning 503 Service Unavailable
    setOnetFetchMock(async () => {
      return {
        ok: false,
        status: 503,
        json: async () => ({ error: "O*NET Service Maintenance" })
      };
    });

    const submitRes = await fetch(`${BACKEND_BASE}/riasec/assessments/${assessmentBId}/submit`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenB}` }
    });
    assert.equal(submitRes.status, 503);

    // Verify assessment B is still in_progress and all 30 answers are intact
    const docB = await RiasecAssessment.findById(assessmentBId);
    assert.equal(docB.status, "in_progress");
    assert.equal(docB.responses.length, 30);
    assert.equal(docB.completedAt, null);
  });

  // 12. Completed assessment cannot be modified
  it("12. Completed assessment cannot be modified via PUT /responses", async () => {
    const res = await fetch(`${BACKEND_BASE}/riasec/assessments/${assessmentAId}/responses`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenA}`
      },
      body: JSON.stringify({ responses: [{ questionIndex: 1, responseValue: 5 }] })
    });
    assert.equal(res.status, 409, "Modifying completed assessment should return 409 Conflict");
    const data = await res.json();
    assert.equal(data.status, "error");
  });

  // 13. Student cannot access another student's assessment
  it("13. Student B cannot access, modify, or submit Student A's assessment (403 Forbidden)", async () => {
    // Student B attempts GET Student A's assessment
    const getRes = await fetch(`${BACKEND_BASE}/riasec/assessments/${assessmentAId}`, {
      method: "GET",
      headers: { Authorization: `Bearer ${tokenB}` }
    });
    assert.equal(getRes.status, 403, "Student B should be forbidden from reading Student A's assessment");

    // Student B attempts PUT responses on Student A's assessment
    const putRes = await fetch(`${BACKEND_BASE}/riasec/assessments/${assessmentAId}/responses`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenB}`
      },
      body: JSON.stringify({ responses: [{ questionIndex: 1, responseValue: 5 }] })
    });
    assert.equal(putRes.status, 403, "Student B should be forbidden from modifying Student A's assessment");

    // Student B attempts POST submit on Student A's assessment
    const submitRes = await fetch(`${BACKEND_BASE}/riasec/assessments/${assessmentAId}/submit`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenB}` }
    });
    assert.equal(submitRes.status, 403, "Student B should be forbidden from submitting Student A's assessment");
  });

  // 14. Assessment history is isolated by student
  it("14. Assessment history is strictly isolated by student", async () => {
    const resA = await fetch(`${BACKEND_BASE}/riasec/assessments/history`, {
      method: "GET",
      headers: { Authorization: `Bearer ${tokenA}` }
    });
    assert.equal(resA.status, 200);
    const dataA = await resA.json();
    assert.equal(dataA.status, "ok");
    assert.equal(dataA.total, 1);
    assert.equal(dataA.assessments[0].id, assessmentAId);

    const resB = await fetch(`${BACKEND_BASE}/riasec/assessments/history`, {
      method: "GET",
      headers: { Authorization: `Bearer ${tokenB}` }
    });
    assert.equal(resB.status, 200);
    const dataB = await resB.json();
    assert.equal(dataB.status, "ok");
    // Student B's assessment is still in_progress
    assert.equal(dataB.assessments[0].id !== assessmentAId, true);
  });

  // 15. Invalid O*NET result structures are rejected
  it("15. Invalid O*NET scoring structures (< 6 dimension items) are rejected with 502", async () => {
    // Create an assessment directly for unit testing
    const testDoc = new RiasecAssessment({
      student: studentAId,
      status: "in_progress",
      responses: Array.from({ length: 30 }, (_, i) => ({
        questionIndex: i + 1,
        responseValue: 3
      }))
    });
    await testDoc.save();

    // Mock O*NET returning invalid structure (only 2 dimensions instead of 6)
    setOnetFetchMock(async () => {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          result: [
            { code: "realistic", title: "Realistic", score: 10 },
            { code: "investigative", title: "Investigative", score: 10 }
          ]
        })
      };
    });

    const submitRes = await fetch(`${BACKEND_BASE}/riasec/assessments/${testDoc._id}/submit`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenA}` }
    });
    assert.equal(submitRes.status, 502, "Incomplete O*NET result format should return 502 Bad Gateway");
    const body = await submitRes.json();
    assert.equal(body.status, "error");

    // Clean up testDoc
    await RiasecAssessment.findByIdAndDelete(testDoc._id);
  });
});
