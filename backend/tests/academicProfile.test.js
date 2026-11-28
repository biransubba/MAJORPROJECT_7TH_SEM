import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import mongoose from "mongoose";
import config from "../config/env.js";
import Student from "../models/Student.js";
import {
  analyzeAcademicProfile,
  getStudentAcademicProfile,
  saveStudentAcademicProfile
} from "../services/academicProfileService.js";
import { validateAcademicProfileInput } from "../utils/validation.js";

const BACKEND_BASE = "http://127.0.0.1:5000/api";
const STUDENT_A_EMAIL = `acad_test_a_${Date.now()}@test.edu`;
const STUDENT_B_EMAIL = `acad_test_b_${Date.now()}@test.edu`;
const TEST_PASSWORD = "Password123";

describe("Phase 1: Indian Student Academic Profile & Strength Analysis", () => {
  let tokenA = "";
  let tokenB = "";
  let studentAId = "";
  let studentBId = "";

  before(async () => {
    await mongoose.connect(config.mongodbUri);

    // Register Student A
    const regResA = await fetch(`${BACKEND_BASE}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Aarav Sharma",
        email: STUDENT_A_EMAIL,
        password: TEST_PASSWORD,
        educationLevel: "Class 12"
      })
    });
    assert.equal(regResA.status, 201);
    const dataA = await regResA.json();
    tokenA = dataA.token;
    studentAId = dataA.student.id;

    // Register Student B
    const regResB = await fetch(`${BACKEND_BASE}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Diya Patel",
        email: STUDENT_B_EMAIL,
        password: TEST_PASSWORD,
        educationLevel: "Class 10"
      })
    });
    assert.equal(regResB.status, 201);
    const dataB = await regResB.json();
    tokenB = dataB.token;
    studentBId = dataB.student.id;
  });

  after(async () => {
    await Student.deleteMany({ email: { $in: [STUDENT_A_EMAIL, STUDENT_B_EMAIL] } });
    await mongoose.disconnect();
  });

  describe("1. Validation & Input Sanitation", () => {
    it("validates a full Indian student academic profile cleanly", () => {
      const input = {
        educationLevel: "Class 12",
        stream: "Science PCM",
        boardOrUniversity: "CBSE",
        subjects: [
          { subjectName: "Physics", marksObtained: 88, maxMarks: 100, confidence: "High" },
          { subjectName: "Chemistry", marksObtained: 76, maxMarks: 100, confidence: "Medium" },
          { subjectName: "Mathematics", marksObtained: 94, maxMarks: 100, confidence: "High" },
          { subjectName: "English Core", percentage: 82, confidence: "High" }
        ],
        attendancePercentage: 88.5,
        dailyStudyHours: 4.5,
        favoriteSubjects: ["Mathematics", "Physics"],
        academicGoals: "Aiming for JEE Advanced and CSE admission."
      };

      const validated = validateAcademicProfileInput(input);
      assert.equal(validated.educationLevel, "Class 12");
      assert.equal(validated.stream, "Science PCM");
      assert.equal(validated.boardOrUniversity, "CBSE");
      assert.equal(validated.subjects.length, 4);
      assert.equal(validated.subjects[0].percentage, 88);
      assert.equal(validated.subjects[2].percentage, 94);
      assert.equal(validated.subjects[3].percentage, 82);
      assert.equal(validated.attendancePercentage, 88.5);
      assert.equal(validated.dailyStudyHours, 4.5);
      assert.deepEqual(validated.favoriteSubjects, ["Mathematics", "Physics"]);
      assert.equal(validated.academicGoals, "Aiming for JEE Advanced and CSE admission.");
    });

    it("rejects marks obtained greater than maximum marks", () => {
      assert.throws(
        () => {
          validateAcademicProfileInput({
            subjects: [{ subjectName: "Mathematics", marksObtained: 105, maxMarks: 100 }]
          });
        },
        (err) => {
          assert.equal(err.statusCode, 400);
          assert.ok(err.errors["subjects[0].marksObtained"]);
          return true;
        }
      );
    });

    it("rejects negative study hours and invalid attendance percentages", () => {
      assert.throws(
        () => {
          validateAcademicProfileInput({
            attendancePercentage: 110,
            dailyStudyHours: -2
          });
        },
        (err) => {
          assert.equal(err.statusCode, 400);
          assert.ok(err.errors.attendancePercentage);
          assert.ok(err.errors.dailyStudyHours);
          return true;
        }
      );
    });

    it("handles empty and optional fields safely without fabricating defaults", () => {
      const validated = validateAcademicProfileInput({});
      assert.equal(validated.educationLevel, "");
      assert.equal(validated.stream, "");
      assert.equal(validated.boardOrUniversity, "");
      assert.deepEqual(validated.subjects, []);
      assert.equal(validated.attendancePercentage, null);
      assert.equal(validated.dailyStudyHours, null);
      assert.deepEqual(validated.favoriteSubjects, []);
      assert.equal(validated.academicGoals, "");
    });
  });

  describe("2. Descriptive Academic Strength Analysis Logic", () => {
    it("correctly identifies strongest subjects, subjects needing improvement, and performance band", () => {
      const profile = {
        educationLevel: "Class 12",
        stream: "Science PCM",
        subjects: [
          { subjectName: "Mathematics", percentage: 95, confidence: "High" },
          { subjectName: "Physics", percentage: 85, confidence: "High" },
          { subjectName: "Chemistry", percentage: 55, confidence: "Medium" },
          { subjectName: "English Core", percentage: 75, confidence: "Medium" }
        ],
        attendancePercentage: 90,
        dailyStudyHours: 5
      };

      const analysis = analyzeAcademicProfile(profile);
      assert.equal(analysis.hasData, true);
      assert.equal(analysis.hasMarks, true);
      assert.equal(analysis.overallAveragePercentage, 77.5);
      assert.equal(analysis.performanceBand, "First Class / Strong (70% - 84.9%)");

      // Strongest subjects (>= 75%)
      assert.equal(analysis.strongestSubjects.length, 3);
      assert.equal(analysis.strongestSubjects[0].subjectName, "Mathematics");
      assert.equal(analysis.strongestSubjects[0].percentage, 95);

      // Improvement subjects (< 60%)
      assert.equal(analysis.subjectsNeedingImprovement.length, 1);
      assert.equal(analysis.subjectsNeedingImprovement[0].subjectName, "Chemistry");
      assert.equal(analysis.subjectsNeedingImprovement[0].percentage, 55);

      // Study habits summary
      assert.equal(analysis.studyHabits.attendanceAssessment, "Consistent (>= 85%)");
      assert.equal(analysis.studyHabits.studyHoursAssessment, "Intensive (>= 4 hours/day)");
    });

    it("handles empty marks gracefully without fabricating strengths or arbitrary scores", () => {
      const profile = {
        educationLevel: "Class 10",
        stream: "General",
        subjects: [],
        attendancePercentage: null,
        dailyStudyHours: null
      };

      const analysis = analyzeAcademicProfile(profile);
      assert.equal(analysis.hasData, true);
      assert.equal(analysis.hasMarks, false);
      assert.equal(analysis.overallAveragePercentage, null);
      assert.equal(analysis.performanceBand, null);
      assert.deepEqual(analysis.strongestSubjects, []);
      assert.deepEqual(analysis.subjectsNeedingImprovement, []);
      assert.equal(analysis.studyHabits, null);
    });
  });

  describe("3. REST API & Ownership Protection", () => {
    it("rejects unauthenticated GET /api/academic/profile with 401", async () => {
      const res = await fetch(`${BACKEND_BASE}/academic/profile`);
      assert.equal(res.status, 401);
    });

    it("rejects unauthenticated PUT /api/academic/profile with 401", async () => {
      const res = await fetch(`${BACKEND_BASE}/academic/profile`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ educationLevel: "Class 12" })
      });
      assert.equal(res.status, 401);
    });

    it("allows authenticated student to save and retrieve their Indian academic profile", async () => {
      const payload = {
        educationLevel: "Class 12",
        stream: "Science PCM",
        boardOrUniversity: "CBSE",
        subjects: [
          { subjectName: "Mathematics", marksObtained: 92, maxMarks: 100, confidence: "High" },
          { subjectName: "Physics", marksObtained: 85, maxMarks: 100, confidence: "High" },
          { subjectName: "Chemistry", marksObtained: 78, maxMarks: 100, confidence: "Medium" }
        ],
        attendancePercentage: 92,
        dailyStudyHours: 4,
        favoriteSubjects: ["Mathematics"],
        academicGoals: "Crack JEE Main and Advanced."
      };

      // Save Student A profile
      const saveRes = await fetch(`${BACKEND_BASE}/academic/profile`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tokenA}`
        },
        body: JSON.stringify(payload)
      });

      assert.equal(saveRes.status, 200);
      const saveData = await saveRes.json();
      assert.equal(saveData.status, "ok");
      assert.equal(saveData.data.academicProfile.stream, "Science PCM");
      assert.equal(saveData.data.analysis.overallAveragePercentage, 85);
      assert.equal(saveData.data.analysis.performanceBand, "Distinction (>= 85%)");

      // Fetch Student A profile
      const getRes = await fetch(`${BACKEND_BASE}/academic/profile`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${tokenA}`
        }
      });

      assert.equal(getRes.status, 200);
      const getData = await getRes.json();
      assert.equal(getData.status, "ok");
      assert.equal(getData.data.academicProfile.boardOrUniversity, "CBSE");
      assert.equal(getData.data.analysis.strongestSubjects[0].subjectName, "Mathematics");
    });

    it("strictly isolates Student B from Student A (ownership protection)", async () => {
      // Student B fetches their own profile; should NOT see Student A's data
      const getResB = await fetch(`${BACKEND_BASE}/academic/profile`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${tokenB}`
        }
      });

      assert.equal(getResB.status, 200);
      const getDataB = await getResB.json();
      assert.equal(getDataB.data.academicProfile, null);
      assert.equal(getDataB.data.analysis.hasData, false);
      assert.equal(getDataB.data.analysis.overallAveragePercentage, null);
    });

    it("allows student to update and edit existing academic profile", async () => {
      // Student A updates Mathematics score from 92 to 98
      const updatePayload = {
        educationLevel: "Class 12",
        stream: "Science PCM",
        boardOrUniversity: "CBSE",
        subjects: [
          { subjectName: "Mathematics", marksObtained: 98, maxMarks: 100, confidence: "High" },
          { subjectName: "Physics", marksObtained: 85, maxMarks: 100, confidence: "High" },
          { subjectName: "Chemistry", marksObtained: 78, maxMarks: 100, confidence: "Medium" }
        ],
        attendancePercentage: 95,
        dailyStudyHours: 5,
        favoriteSubjects: ["Mathematics", "Physics"],
        academicGoals: "Securing Top 500 Rank in JEE."
      };

      const updateRes = await fetch(`${BACKEND_BASE}/academic/profile`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tokenA}`
        },
        body: JSON.stringify(updatePayload)
      });

      assert.equal(updateRes.status, 200);
      const updateData = await updateRes.json();
      assert.equal(updateData.data.academicProfile.subjects[0].marksObtained, 98);
      assert.equal(updateData.data.academicProfile.attendancePercentage, 95);
      assert.equal(updateData.data.analysis.overallAveragePercentage, 87);
    });
  });
});
