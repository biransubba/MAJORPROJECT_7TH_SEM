import assert from "node:assert/strict";
import http from "node:http";
import { after, before, describe, it } from "node:test";
import mongoose from "mongoose";
import config from "../config/env.js";
import Student from "../models/Student.js";
import { requestAcademicPrediction } from "../services/academicPredictionService.js";

const BACKEND_BASE = "http://127.0.0.1:5000/api";
const TEST_EMAIL = `academic_int_${Date.now()}@test.edu`;
const TEST_PASSWORD = "Password123";

function validPayload() {
  return {
    "CR.HS": 60.0,
    "MATH.HS": 52.0,
    "NS.HS": 61.0,
    "SC.HS": 47.0,
    "ENG.HS": 64.0,
    gender: "F",
    birthyear: 1995,
    "int.s": 1,
    "comp.s": 1,
    "wasm.s": 1,
    "car.s": 0
  };
}

describe("Task 5E: Node.js Backend <-> Flask ML Service Integration", () => {
  let authToken = "";

  before(async () => {
    await mongoose.connect(config.mongodbUri);
    const regRes = await fetch(`${BACKEND_BASE}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Task 5E Test Student",
        email: TEST_EMAIL,
        password: TEST_PASSWORD,
        educationLevel: "Class 12"
      })
    });
    assert.equal(regRes.status, 201);
    const regData = await regRes.json();
    authToken = regData.token;
    assert.ok(authToken);
  });

  after(async () => {
    await Student.deleteMany({ email: TEST_EMAIL });
    await mongoose.disconnect();
  });

  it("rejects unauthenticated requests with 401", async () => {
    const res = await fetch(`${BACKEND_BASE}/academic/predict`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(validPayload())
    });
    assert.equal(res.status, 401);
    const data = await res.json();
    assert.equal(data.status, "error");
  });

  it("returns valid prediction format for authenticated valid request", async () => {
    const res = await fetch(`${BACKEND_BASE}/academic/predict`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${authToken}`
      },
      body: JSON.stringify(validPayload())
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.status, "ok");
    assert.equal(typeof data.predicted_score, "number");
    assert.ok(data.predicted_score >= 0 && data.predicted_score <= 300);
    assert.equal(data.score_scale, "0-300");
    assert.equal(data.model_name, "HistGradientBoostingRegressor");
    assert.equal(typeof data.prediction_note, "string");
    assert.ok(data.prediction_note.includes("Colombian"));
    assert.ok(!JSON.stringify(data).includes("127.0.0.1:5001"));
  });

  it("accepts nullable pre-university survey fields via fitted pipeline", async () => {
    const payload = {
      ...validPayload(),
      gender: null,
      "int.s": null,
      "comp.s": null,
      "wasm.s": null,
      "car.s": null
    };
    const res = await fetch(`${BACKEND_BASE}/academic/predict`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${authToken}`
      },
      body: JSON.stringify(payload)
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.status, "ok");
    assert.equal(typeof data.predicted_score, "number");
  });

  it("rejects missing required feature with 400", async () => {
    const payload = validPayload();
    delete payload["CR.HS"];
    const res = await fetch(`${BACKEND_BASE}/academic/predict`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${authToken}`
      },
      body: JSON.stringify(payload)
    });
    assert.equal(res.status, 400);
    const data = await res.json();
    assert.equal(data.status, "error");
    assert.ok(data.errors?.["CR.HS"]);
  });

  it("rejects invalid scores, birthyear, and categories with 400", async () => {
    const payload = {
      ...validPayload(),
      "MATH.HS": 120,
      "ENG.HS": "abc",
      gender: "Male",
      birthyear: 2020,
      "int.s": 2
    };
    const res = await fetch(`${BACKEND_BASE}/academic/predict`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${authToken}`
      },
      body: JSON.stringify(payload)
    });
    assert.equal(res.status, 400);
    const data = await res.json();
    assert.ok(data.errors?.["MATH.HS"]);
    assert.ok(data.errors?.["ENG.HS"]);
    assert.ok(data.errors?.gender);
    assert.ok(data.errors?.birthyear);
    assert.ok(data.errors?.["int.s"]);
  });

  it("handles Flask service unavailable with 503", async () => {
    const closedServer = http.createServer();
    await new Promise((resolve) => closedServer.listen(0, "127.0.0.1", resolve));
    const unusedPort = closedServer.address().port;
    await new Promise((resolve) => closedServer.close(resolve));

    await assert.rejects(
      () =>
        requestAcademicPrediction(validPayload(), {
          flaskBaseUrl: `http://127.0.0.1:${unusedPort}`,
          timeoutMs: 2000
        }),
      (err) => {
        assert.equal(err.statusCode, 503);
        assert.ok(!err.message.includes("127.0.0.1"));
        return true;
      }
    );
  });

  it("handles Flask request timeout with 504", async () => {
    const slowServer = http.createServer((_req, res) => {
      setTimeout(() => {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ status: "ok" }));
      }, 400);
    });
    await new Promise((resolve) => slowServer.listen(0, "127.0.0.1", resolve));
    const port = slowServer.address().port;

    try {
      await assert.rejects(
        () =>
          requestAcademicPrediction(validPayload(), {
            flaskBaseUrl: `http://127.0.0.1:${port}`,
            timeoutMs: 100
          }),
        (err) => {
          assert.equal(err.statusCode, 504);
          return true;
        }
      );
    } finally {
      await new Promise((resolve) => slowServer.close(resolve));
    }
  });

  it("handles unexpected Flask JSON shape and non-JSON response with 502", async () => {
    const badJsonServer = http.createServer((_req, res) => {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ unexpected: "shape" }));
    });
    await new Promise((resolve) => badJsonServer.listen(0, "127.0.0.1", resolve));
    const badJsonPort = badJsonServer.address().port;

    const htmlServer = http.createServer((_req, res) => {
      res.writeHead(200, { "Content-Type": "text/html" });
      res.end("<html>not json</html>");
    });
    await new Promise((resolve) => htmlServer.listen(0, "127.0.0.1", resolve));
    const htmlPort = htmlServer.address().port;

    try {
      await assert.rejects(
        () =>
          requestAcademicPrediction(validPayload(), {
            flaskBaseUrl: `http://127.0.0.1:${badJsonPort}`,
            timeoutMs: 2000
          }),
        (err) => {
          assert.equal(err.statusCode, 502);
          return true;
        }
      );

      await assert.rejects(
        () =>
          requestAcademicPrediction(validPayload(), {
            flaskBaseUrl: `http://127.0.0.1:${htmlPort}`,
            timeoutMs: 2000
          }),
        (err) => {
          assert.equal(err.statusCode, 502);
          return true;
        }
      );
    } finally {
      await new Promise((resolve) => badJsonServer.close(resolve));
      await new Promise((resolve) => htmlServer.close(resolve));
    }
  });
});

