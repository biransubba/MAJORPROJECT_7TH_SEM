import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import mongoose from "mongoose";
import config from "../config/env.js";
import Student from "../models/Student.js";
import { createApp } from "../server.js";
import { getCollegeSkillSuggestions } from "../services/studentService.js";
import {
  validateDeclaredSkillsInput,
  validateSingleDeclaredSkill
} from "../utils/validation.js";

let testServer;
let BACKEND_BASE = "";

const EMAIL_COLLEGE_A = `skills_col_a_${Date.now()}@example.com`;
const EMAIL_COLLEGE_B = `skills_col_b_${Date.now()}@example.com`;
const EMAIL_CLASS10 = `skills_c10_${Date.now()}@example.com`;
const EMAIL_CLASS12 = `skills_c12_${Date.now()}@example.com`;
const TEST_PASSWORD = "Password123!";

describe("Task 7.4: College Declared Skills Unit & REST API Suite", () => {
  let tokenCollegeA = "";
  let idCollegeA = "";
  let tokenCollegeB = "";
  let idCollegeB = "";
  let tokenClass10 = "";
  let tokenClass12 = "";

  before(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(config.mongodbUri);
    }

    const app = createApp();
    await new Promise((resolve) => {
      testServer = app.listen(0, () => {
        const port = testServer.address().port;
        BACKEND_BASE = `http://127.0.0.1:${port}/api`;
        resolve();
      });
    });

    async function registerHelper(payload) {
      const res = await fetch(`${BACKEND_BASE}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      assert.equal(res.status, 201);
      return res.json();
    }

    const colA = await registerHelper({
      fullName: "Meera Nair College",
      email: EMAIL_COLLEGE_A,
      password: TEST_PASSWORD,
      educationLevel: "College",
      institutionName: "NIT Trichy",
      courseOrStream: "B.Tech Computer Science"
    });
    tokenCollegeA = colA.token;
    idCollegeA = colA.student.id;

    const colB = await registerHelper({
      fullName: "Kabir Malhotra College",
      email: EMAIL_COLLEGE_B,
      password: TEST_PASSWORD,
      educationLevel: "College",
      institutionName: "SRCC Delhi",
      courseOrStream: "B.Com (Hons)"
    });
    tokenCollegeB = colB.token;
    idCollegeB = colB.student.id;

    const c10 = await registerHelper({
      fullName: "Riya Verma Class 10",
      email: EMAIL_CLASS10,
      password: TEST_PASSWORD,
      educationLevel: "Class 10",
      institutionName: "Kendriya Vidyalaya",
      courseOrStream: ""
    });
    tokenClass10 = c10.token;

    const c12 = await registerHelper({
      fullName: "Arjun Gupta Class 12",
      email: EMAIL_CLASS12,
      password: TEST_PASSWORD,
      educationLevel: "Class 12",
      institutionName: "DPS Noida",
      courseOrStream: "Science (PCM)"
    });
    tokenClass12 = c12.token;
  });

  after(async () => {
    await Student.deleteMany({
      email: { $in: [EMAIL_COLLEGE_A, EMAIL_COLLEGE_B, EMAIL_CLASS10, EMAIL_CLASS12] }
    });
    if (testServer) {
      await new Promise((resolve) => testServer.close(resolve));
    }
    await mongoose.disconnect();
  });

  describe("Suite 1: Validation, Sanitization & Suggestions", () => {
    it("1.1 trims, collapses whitespace, and accepts valid short and special-character skills", () => {
      assert.equal(validateSingleDeclaredSkill("  Python  "), "Python");
      assert.equal(validateSingleDeclaredSkill("  Node.js   Backend "), "Node.js Backend");
      assert.equal(validateSingleDeclaredSkill(" C "), "C");
      assert.equal(validateSingleDeclaredSkill("C++"), "C++");
      assert.equal(validateSingleDeclaredSkill("UI/UX Design"), "UI/UX Design");
    });

    it("1.2 rejects empty, non-string, symbol-only, oversized, and HTML-bracket inputs", () => {
      for (const bad of ["", "   ", 123, null, {}, "---", "!!!", "<script>", "a".repeat(61)]) {
        assert.throws(
          () => validateSingleDeclaredSkill(bad),
          (err) => err.statusCode === 400
        );
      }
    });

    it("1.3 prevents case-insensitive duplicates and enforces maximum array cap", () => {
      assert.deepEqual(validateDeclaredSkillsInput([" Python ", "SQL", "Git"]), [
        "Python",
        "SQL",
        "Git"
      ]);

      assert.throws(
        () => validateDeclaredSkillsInput(["Python", "  python  "]),
        (err) => err.statusCode === 400 && /duplicate/i.test(err.message)
      );

      const overLimit = Array.from({ length: 51 }, (_, i) => `Skill ${i + 1}`);
      assert.throws(
        () => validateDeclaredSkillsInput(overLimit),
        (err) => err.statusCode === 400
      );
    });

    it("1.4 prioritizes relevant College skill suggestions based on degree/stream", () => {
      const cseSug = getCollegeSkillSuggestions("B.Tech Computer Science");
      const comSug = getCollegeSkillSuggestions("B.Com");
      assert.equal(cseSug.categories[0].category, "Computing & Software");
      assert.equal(comSug.categories[0].category, "Commerce, Finance & Management");
    });
  });

  describe("Suite 2: Authentication, Isolation & College-Only Enforcement", () => {
    it("2.1 rejects unauthenticated requests with 401", async () => {
      for (const method of ["GET", "POST", "PUT", "DELETE"]) {
        const res = await fetch(`${BACKEND_BASE}/students/declared-skills`, { method });
        assert.equal(res.status, 401);
      }
    });

    it("2.2 blocks Class 10 and Class 12 students with 403 across all declared-skills routes", async () => {
      for (const [label, token] of [
        ["Class 10", tokenClass10],
        ["Class 12", tokenClass12]
      ]) {
        const getRes = await fetch(`${BACKEND_BASE}/students/declared-skills`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        assert.equal(getRes.status, 403, `${label} GET should return 403`);

        const postRes = await fetch(`${BACKEND_BASE}/students/declared-skills`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({ skill: "Python" })
        });
        assert.equal(postRes.status, 403, `${label} POST should return 403`);

        const putRes = await fetch(`${BACKEND_BASE}/students/declared-skills`, {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({ declaredSkills: ["Python"] })
        });
        assert.equal(putRes.status, 403, `${label} PUT should return 403`);

        const delRes = await fetch(`${BACKEND_BASE}/students/declared-skills?skill=Python`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` }
        });
        assert.equal(delRes.status, 403, `${label} DELETE should return 403`);

        // Also reject attempting to sneak declaredSkills through PUT /api/students/profile
        const profRes = await fetch(`${BACKEND_BASE}/students/profile`, {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({ declaredSkills: ["Python"] })
        });
        assert.equal(profRes.status, 403, `${label} profile update with declaredSkills must return 403`);
      }
    });

    it("2.3 enforces authenticated user isolation and ignores/rejects foreign studentId (403 IDOR)", async () => {
      const foreignPost = await fetch(`${BACKEND_BASE}/students/declared-skills`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tokenCollegeA}`
        },
        body: JSON.stringify({ studentId: idCollegeB, skill: "Financial Modeling" })
      });
      assert.equal(foreignPost.status, 403);

      // Verify Student B remained completely unmodified
      const resB = await fetch(`${BACKEND_BASE}/students/profile`, {
        headers: { Authorization: `Bearer ${tokenCollegeB}` }
      });
      assert.equal(resB.status, 200);
      const bodyB = await resB.json();
      assert.deepEqual(bodyB.student.declaredSkills, []);
    });
  });

  describe("Suite 3: College Student Add, Duplicate Check, Remove, Persistence & Non-Regression", () => {
    it("3.1 adds custom & suggested skills, trims input, and persists across profile/auth reloads", async () => {
      const res1 = await fetch(`${BACKEND_BASE}/students/declared-skills`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tokenCollegeA}`
        },
        body: JSON.stringify({ skill: "  Python  " })
      });
      assert.equal(res1.status, 200);
      const body1 = await res1.json();
      assert.deepEqual(body1.declaredSkills, ["Python"]);

      for (const skill of ["C++", "UI/UX Design", "  Node.js   APIs "]) {
        const res = await fetch(`${BACKEND_BASE}/students/declared-skills`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${tokenCollegeA}`
          },
          body: JSON.stringify({ skill })
        });
        assert.equal(res.status, 200);
      }

      // Confirm reload via GET /api/students/profile, GET /api/auth/me, and GET /api/students/declared-skills
      const profRes = await fetch(`${BACKEND_BASE}/students/profile`, {
        headers: { Authorization: `Bearer ${tokenCollegeA}` }
      });
      const profBody = await profRes.json();
      assert.deepEqual(profBody.student.declaredSkills, [
        "Python",
        "C++",
        "UI/UX Design",
        "Node.js APIs"
      ]);
      // Other profile fields preserved
      assert.equal(profBody.student.fullName, "Meera Nair College");
      assert.equal(profBody.student.institutionName, "NIT Trichy");
      assert.equal(profBody.student.courseOrStream, "B.Tech Computer Science");

      const meRes = await fetch(`${BACKEND_BASE}/auth/me`, {
        headers: { Authorization: `Bearer ${tokenCollegeA}` }
      });
      const meBody = await meRes.json();
      assert.deepEqual(meBody.student.declaredSkills, [
        "Python",
        "C++",
        "UI/UX Design",
        "Node.js APIs"
      ]);

      const skillsRes = await fetch(`${BACKEND_BASE}/students/declared-skills`, {
        headers: { Authorization: `Bearer ${tokenCollegeA}` }
      });
      const skillsBody = await skillsRes.json();
      assert.deepEqual(skillsBody.declaredSkills, [
        "Python",
        "C++",
        "UI/UX Design",
        "Node.js APIs"
      ]);
      assert.ok(Array.isArray(skillsBody.suggestions) && skillsBody.suggestions.length > 0);
    });

    it("3.2 rejects case-insensitive duplicate adds and invalid payloads cleanly", async () => {
      const dupRes = await fetch(`${BACKEND_BASE}/students/declared-skills`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tokenCollegeA}`
        },
        body: JSON.stringify({ skill: "  python " })
      });
      assert.equal(dupRes.status, 400);
      const dupBody = await dupRes.json();
      assert.ok(/already/i.test(dupBody.message));

      const emptyRes = await fetch(`${BACKEND_BASE}/students/declared-skills`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tokenCollegeA}`
        },
        body: JSON.stringify({ skill: "   " })
      });
      assert.equal(emptyRes.status, 400);

      const badPut = await fetch(`${BACKEND_BASE}/students/declared-skills`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tokenCollegeA}`
        },
        body: JSON.stringify({ declaredSkills: ["React", "react"] })
      });
      assert.equal(badPut.status, 400);
    });

    it("3.3 removes skills (including special chars like C++ and slashes) and preserves other fields", async () => {
      const delCpp = await fetch(
        `${BACKEND_BASE}/students/declared-skills?skill=${encodeURIComponent("C++")}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${tokenCollegeA}` }
        }
      );
      assert.equal(delCpp.status, 200);

      const delSlash = await fetch(
        `${BACKEND_BASE}/students/declared-skills?skill=${encodeURIComponent("UI/UX Design")}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${tokenCollegeA}` }
        }
      );
      assert.equal(delSlash.status, 200);
      const delBody = await delSlash.json();
      assert.deepEqual(delBody.declaredSkills, ["Python", "Node.js APIs"]);

      // Removing nonexistent skill returns 404
      const delMissing = await fetch(
        `${BACKEND_BASE}/students/declared-skills?skill=${encodeURIComponent("Nonexistent")}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${tokenCollegeA}` }
        }
      );
      assert.equal(delMissing.status, 404);
    });

    it("3.4 preserves declaredSkills when updating unrelated profile fields via PUT /profile", async () => {
      const updRes = await fetch(`${BACKEND_BASE}/students/profile`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tokenCollegeA}`
        },
        body: JSON.stringify({
          institutionName: "National Institute of Technology Trichy"
        })
      });
      assert.equal(updRes.status, 200);
      const updBody = await updRes.json();
      assert.equal(updBody.student.institutionName, "National Institute of Technology Trichy");
      assert.deepEqual(updBody.student.declaredSkills, ["Python", "Node.js APIs"]);

      // Also verify PUT /declared-skills batch update works cleanly
      const batchRes = await fetch(`${BACKEND_BASE}/students/declared-skills`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tokenCollegeA}`
        },
        body: JSON.stringify({ declaredSkills: ["Python", "SQL", "Git"] })
      });
      assert.equal(batchRes.status, 200);
      const batchBody = await batchRes.json();
      assert.deepEqual(batchBody.declaredSkills, ["Python", "SQL", "Git"]);

      // Switching away from College hides declaredSkills from safe profile and blocks declared-skills route
      const switchRes = await fetch(`${BACKEND_BASE}/students/profile`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tokenCollegeA}`
        },
        body: JSON.stringify({ educationLevel: "Class 12", courseOrStream: "Science (PCM)" })
      });
      assert.equal(switchRes.status, 200);
      const switchBody = await switchRes.json();
      assert.deepEqual(switchBody.student.declaredSkills, []);

      const blockedRes = await fetch(`${BACKEND_BASE}/students/declared-skills`, {
        headers: { Authorization: `Bearer ${tokenCollegeA}` }
      });
      assert.equal(blockedRes.status, 403);
    });
  });
});
