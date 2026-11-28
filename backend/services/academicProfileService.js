import Student from "../models/Student.js";

/**
 * Computes a transparent, deterministic descriptive analysis from a student's
 * self-reported academic profile.
 *
 * NOTE: This is a direct factual summary of student-entered grades and study habits.
 * It is NOT an ML prediction, does not fabricate scores, and uses no arbitrary weights.
 *
 * @param {Object|null} academicProfile
 * @returns {Object} Descriptive analysis breakdown
 */
export function analyzeAcademicProfile(academicProfile) {
  if (!academicProfile || typeof academicProfile !== "object") {
    return {
      hasData: false,
      hasMarks: false,
      overallAveragePercentage: null,
      performanceBand: null,
      strongestSubjects: [],
      subjectsNeedingImprovement: [],
      favoriteSubjects: [],
      studyHabits: null,
      academicGoals: "",
      summary: "No academic profile information provided yet.",
      methodologyNote:
        "Descriptive academic analysis computed directly from student-reported marks. No black-box ML estimation or arbitrary weighting."
    };
  }

  const {
    educationLevel = "",
    stream = "",
    boardOrUniversity = "",
    subjects = [],
    attendancePercentage = null,
    dailyStudyHours = null,
    favoriteSubjects = [],
    academicGoals = "",
    lastUpdated = null
  } = academicProfile;

  // Filter valid subjects that have a valid percentage or raw marks
  const validSubjects = (Array.isArray(subjects) ? subjects : [])
    .filter((s) => s && typeof s === "object" && s.subjectName && String(s.subjectName).trim().length > 0)
    .map((s) => {
      let pct = null;
      if (typeof s.percentage === "number" && !Number.isNaN(s.percentage)) {
        pct = Math.round(s.percentage * 10) / 10;
      } else if (
        typeof s.marksObtained === "number" &&
        typeof s.maxMarks === "number" &&
        s.maxMarks > 0 &&
        !Number.isNaN(s.marksObtained)
      ) {
        pct = Math.round((s.marksObtained / s.maxMarks) * 1000) / 10;
      }

      return {
        subjectName: String(s.subjectName).trim(),
        marksObtained: typeof s.marksObtained === "number" ? s.marksObtained : null,
        maxMarks: typeof s.maxMarks === "number" ? s.maxMarks : null,
        percentage: pct !== null && pct >= 0 && pct <= 100 ? pct : null,
        confidence: s.confidence || "Not Specified"
      };
    });

  const subjectsWithMarks = validSubjects.filter((s) => s.percentage !== null);
  const hasMarks = subjectsWithMarks.length > 0;

  let overallAverage = null;
  let strongestSubjects = [];
  let subjectsNeedingImprovement = [];
  let performanceBand = null;

  if (hasMarks) {
    const total = subjectsWithMarks.reduce((sum, s) => sum + s.percentage, 0);
    overallAverage = Math.round((total / subjectsWithMarks.length) * 10) / 10;

    // Sort descending by percentage
    const sorted = [...subjectsWithMarks].sort((a, b) => b.percentage - a.percentage);

    // Identify strongest subjects (>= 75% or top 2 subjects if none >= 75%)
    const highScoring = sorted.filter((s) => s.percentage >= 75);
    strongestSubjects = (highScoring.length > 0 ? highScoring : sorted.slice(0, 2)).map((s) => ({
      subjectName: s.subjectName,
      percentage: s.percentage,
      confidence: s.confidence
    }));

    // Identify subjects needing improvement (< 60% or lowest 1-2 if multiple subjects)
    const lowScoring = sorted.filter((s) => s.percentage < 60).reverse();
    subjectsNeedingImprovement = lowScoring.map((s) => ({
      subjectName: s.subjectName,
      percentage: s.percentage,
      confidence: s.confidence
    }));

    // Indian academic performance banding
    if (overallAverage >= 85) {
      performanceBand = "Distinction (>= 85%)";
    } else if (overallAverage >= 70) {
      performanceBand = "First Class / Strong (70% - 84.9%)";
    } else if (overallAverage >= 50) {
      performanceBand = "Moderate / Average (50% - 69.9%)";
    } else {
      performanceBand = "Pass / Foundational (< 50%)";
    }
  }

  // Study habit analysis
  let studyHabits = null;
  const hasAttendance = typeof attendancePercentage === "number" && !Number.isNaN(attendancePercentage);
  const hasStudyHours = typeof dailyStudyHours === "number" && !Number.isNaN(dailyStudyHours);

  if (hasAttendance || hasStudyHours) {
    studyHabits = {
      attendancePercentage: hasAttendance ? attendancePercentage : null,
      dailyStudyHours: hasStudyHours ? dailyStudyHours : null,
      attendanceAssessment: hasAttendance
        ? attendancePercentage >= 85
          ? "Consistent (>= 85%)"
          : attendancePercentage >= 75
          ? "Satisfactory (75% - 84%)"
          : "Low (< 75%, statutory requirement alert)"
        : null,
      studyHoursAssessment: hasStudyHours
        ? dailyStudyHours >= 4
          ? "Intensive (>= 4 hours/day)"
          : dailyStudyHours >= 2
          ? "Regular (2 - 4 hours/day)"
          : "Light (< 2 hours/day)"
        : null
    };
  }

  return {
    hasData: true,
    hasMarks,
    educationLevel: educationLevel || "Not Specified",
    stream: stream || "Not Specified",
    boardOrUniversity: boardOrUniversity || "",
    totalSubjectsEntered: validSubjects.length,
    totalSubjectsWithMarks: subjectsWithMarks.length,
    overallAveragePercentage: overallAverage,
    performanceBand,
    strongestSubjects,
    subjectsNeedingImprovement,
    favoriteSubjects: Array.isArray(favoriteSubjects) ? favoriteSubjects : [],
    studyHabits,
    academicGoals: academicGoals || "",
    lastUpdated: lastUpdated || null,
    methodologyNote:
      "Descriptive academic analysis computed directly from student-reported marks. No black-box ML estimation or arbitrary weighting."
  };
}

/**
 * Retrieves the academic profile and computed analysis for a given student.
 *
 * @param {string|mongoose.Types.ObjectId} studentId
 * @returns {Promise<{academicProfile: Object|null, analysis: Object}>}
 */
export async function getStudentAcademicProfile(studentId) {
  const student = await Student.findById(studentId);
  if (!student) {
    const error = new Error("Student profile not found.");
    error.statusCode = 404;
    throw error;
  }

  const profile = student.academicProfile || null;
  return {
    academicProfile: profile,
    analysis: analyzeAcademicProfile(profile)
  };
}

/**
 * Saves or updates the academic profile for an authenticated student.
 *
 * @param {string|mongoose.Types.ObjectId} studentId
 * @param {Object} validatedProfile
 * @returns {Promise<{academicProfile: Object, analysis: Object}>}
 */
export async function saveStudentAcademicProfile(studentId, validatedProfile) {
  const student = await Student.findById(studentId);
  if (!student) {
    const error = new Error("Student profile not found.");
    error.statusCode = 404;
    throw error;
  }

  // Update academicProfile
  student.academicProfile = {
    ...validatedProfile,
    lastUpdated: new Date()
  };

  // Sync educationLevel if provided and matches valid student enum
  if (
    validatedProfile.educationLevel &&
    ["Class 10", "Class 12", "College"].includes(validatedProfile.educationLevel)
  ) {
    student.educationLevel = validatedProfile.educationLevel;
  }

  // Sync courseOrStream if provided and student field is blank or generic
  if (
    validatedProfile.stream &&
    (!student.courseOrStream || student.courseOrStream === "Not Specified")
  ) {
    student.courseOrStream = validatedProfile.stream;
  }

  await student.save();

  return {
    academicProfile: student.academicProfile,
    analysis: analyzeAcademicProfile(student.academicProfile)
  };
}
