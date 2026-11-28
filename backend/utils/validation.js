import { EDUCATION_LEVELS } from "../models/Student.js";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function createValidationError(message, errors) {
  const error = new Error(message);
  error.statusCode = 400;
  error.errors = errors;
  return error;
}

function parseOptionalDateOfBirth(rawDob, errors) {
  if (rawDob === undefined || rawDob === null || rawDob === "") {
    return null;
  }

  const parsed = new Date(rawDob);
  if (Number.isNaN(parsed.getTime())) {
    errors.dateOfBirth = "Date of birth must be a valid date.";
    return null;
  }

  const now = new Date();
  if (parsed > now) {
    errors.dateOfBirth = "Date of birth cannot be in the future.";
    return null;
  }

  if (parsed.getUTCFullYear() < 1940) {
    errors.dateOfBirth = "Please enter a valid date of birth.";
    return null;
  }

  return parsed;
}

export function validateRegistrationInput(payload = {}) {
  const errors = {};

  const fullName = typeof payload.fullName === "string" ? payload.fullName.trim() : "";
  if (!fullName) {
    errors.fullName = "Full name is required.";
  } else if (fullName.length < 2 || fullName.length > 100) {
    errors.fullName = "Full name must be between 2 and 100 characters.";
  }

  const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
  if (!email) {
    errors.email = "Email address is required.";
  } else if (!EMAIL_REGEX.test(email)) {
    errors.email = "Please provide a valid email address.";
  }

  const password = typeof payload.password === "string" ? payload.password : "";
  if (!password) {
    errors.password = "Password is required.";
  } else if (password.length < 8) {
    errors.password = "Password must be at least 8 characters long.";
  } else if (password.length > 128) {
    errors.password = "Password cannot exceed 128 characters.";
  }

  const educationLevel =
    typeof payload.educationLevel === "string" ? payload.educationLevel.trim() : "";
  if (!educationLevel) {
    errors.educationLevel = "Education level is required.";
  } else if (!EDUCATION_LEVELS.includes(educationLevel)) {
    errors.educationLevel = `Education level must be one of: ${EDUCATION_LEVELS.join(", ")}.`;
  }

  const dateOfBirth = parseOptionalDateOfBirth(payload.dateOfBirth, errors);

  const institutionName =
    typeof payload.institutionName === "string" ? payload.institutionName.trim() : "";
  if (institutionName.length > 150) {
    errors.institutionName = "Institution name cannot exceed 150 characters.";
  }

  const courseOrStream =
    typeof payload.courseOrStream === "string" ? payload.courseOrStream.trim() : "";
  if (courseOrStream.length > 120) {
    errors.courseOrStream = "Course or stream cannot exceed 120 characters.";
  }

  if (Object.keys(errors).length > 0) {
    throw createValidationError("Validation failed. Please check your input.", errors);
  }

  return {
    fullName,
    email,
    password,
    educationLevel,
    dateOfBirth,
    institutionName,
    courseOrStream
  };
}

export function validateLoginInput(payload = {}) {
  const errors = {};

  const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
  if (!email) {
    errors.email = "Email address is required.";
  } else if (!EMAIL_REGEX.test(email)) {
    errors.email = "Please provide a valid email address.";
  }

  const password = typeof payload.password === "string" ? payload.password : "";
  if (!password) {
    errors.password = "Password is required.";
  }

  if (Object.keys(errors).length > 0) {
    throw createValidationError("Email and password are required.", errors);
  }

  return { email, password };
}

export const MAX_DECLARED_SKILLS = 50;
export const MAX_DECLARED_SKILL_LENGTH = 60;

/**
 * Normalizes a skill string by trimming leading/trailing spaces and collapsing internal whitespace.
 */
export function normalizeDeclaredSkill(rawSkill) {
  if (typeof rawSkill !== "string") return "";
  return rawSkill.trim().replace(/\s+/g, " ");
}

/**
 * Validates and sanitizes a single declared skill string.
 */
export function validateSingleDeclaredSkill(rawSkill, fieldKey = "skill") {
  if (typeof rawSkill !== "string") {
    throw createValidationError("Declared skill must be a valid text string.", {
      [fieldKey]: "Skill must be a text string."
    });
  }

  const normalized = normalizeDeclaredSkill(rawSkill);
  if (!normalized) {
    throw createValidationError("Skill name cannot be empty.", {
      [fieldKey]: "Please enter a valid non-empty skill."
    });
  }

  if (normalized.length > MAX_DECLARED_SKILL_LENGTH) {
    throw createValidationError(
      `Skill name cannot exceed ${MAX_DECLARED_SKILL_LENGTH} characters.`,
      {
        [fieldKey]: `Skill name cannot exceed ${MAX_DECLARED_SKILL_LENGTH} characters.`
      }
    );
  }

  if (/[<>]/.test(normalized) || !/[a-zA-Z0-9]/.test(normalized)) {
    throw createValidationError("Skill name contains invalid characters.", {
      [fieldKey]: "Skill must include letters or numbers and cannot contain HTML brackets."
    });
  }

  return normalized;
}

/**
 * Validates an array of declared skills and prevents case-insensitive duplicates.
 */
export function validateDeclaredSkillsInput(rawSkills) {
  if (!Array.isArray(rawSkills)) {
    throw createValidationError("Declared skills must be provided as an array.", {
      declaredSkills: "Declared skills must be an array of skill names."
    });
  }

  if (rawSkills.length > MAX_DECLARED_SKILLS) {
    throw createValidationError(
      `You can declare at most ${MAX_DECLARED_SKILLS} skills.`,
      {
        declaredSkills: `Cannot declare more than ${MAX_DECLARED_SKILLS} skills.`
      }
    );
  }

  const cleaned = [];
  const seenLower = new Set();

  for (let i = 0; i < rawSkills.length; i++) {
    const validSkill = validateSingleDeclaredSkill(rawSkills[i], "declaredSkills");
    const lowerKey = validSkill.toLowerCase();
    if (seenLower.has(lowerKey)) {
      throw createValidationError(`Duplicate skill detected: '${validSkill}'.`, {
        declaredSkills: `Skill '${validSkill}' is duplicated (case-insensitive duplicates are not allowed).`
      });
    }
    seenLower.add(lowerKey);
    cleaned.push(validSkill);
  }

  return cleaned;
}

export function validateProfileUpdateInput(payload = {}) {
  const errors = {};
  const updates = {};

  if (payload.fullName !== undefined) {
    const fullName = typeof payload.fullName === "string" ? payload.fullName.trim() : "";
    if (!fullName) {
      errors.fullName = "Full name cannot be empty.";
    } else if (fullName.length < 2 || fullName.length > 100) {
      errors.fullName = "Full name must be between 2 and 100 characters.";
    } else {
      updates.fullName = fullName;
    }
  }

  if (payload.educationLevel !== undefined) {
    const educationLevel =
      typeof payload.educationLevel === "string" ? payload.educationLevel.trim() : "";
    if (!EDUCATION_LEVELS.includes(educationLevel)) {
      errors.educationLevel = `Education level must be one of: ${EDUCATION_LEVELS.join(", ")}.`;
    } else {
      updates.educationLevel = educationLevel;
    }
  }

  if (payload.dateOfBirth !== undefined) {
    updates.dateOfBirth = parseOptionalDateOfBirth(payload.dateOfBirth, errors);
  }

  if (payload.institutionName !== undefined) {
    const institutionName =
      typeof payload.institutionName === "string" ? payload.institutionName.trim() : "";
    if (institutionName.length > 150) {
      errors.institutionName = "Institution name cannot exceed 150 characters.";
    } else {
      updates.institutionName = institutionName;
    }
  }

  if (payload.courseOrStream !== undefined) {
    const courseOrStream =
      typeof payload.courseOrStream === "string" ? payload.courseOrStream.trim() : "";
    if (courseOrStream.length > 120) {
      errors.courseOrStream = "Course or stream cannot exceed 120 characters.";
    } else {
      updates.courseOrStream = courseOrStream;
    }
  }

  if (payload.declaredSkills !== undefined) {
    try {
      updates.declaredSkills = validateDeclaredSkillsInput(payload.declaredSkills);
    } catch (skillError) {
      errors.declaredSkills =
        skillError.errors?.declaredSkills || skillError.message || "Invalid declared skills.";
    }
  }

  if (Object.keys(errors).length > 0) {
    throw createValidationError("Profile update validation failed.", errors);
  }

  if (Object.keys(updates).length === 0) {
    throw createValidationError("No valid profile fields provided to update.", {
      general: "Provide at least one editable profile field."
    });
  }

  return updates;
}

const ACADEMIC_HS_SCORE_FIELDS = ["CR.HS", "MATH.HS", "NS.HS", "SC.HS", "ENG.HS"];
const ACADEMIC_BINARY_SURVEY_FIELDS = ["int.s", "comp.s", "wasm.s", "car.s"];
const ACADEMIC_ALLOWED_KEYS = new Set([
  ...ACADEMIC_HS_SCORE_FIELDS,
  "gender",
  "birthyear",
  ...ACADEMIC_BINARY_SURVEY_FIELDS
]);

function isFiniteRealNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}

/**
 * Validates the 11 Configuration A features required by the Flask academic ML service.
 */
export function validateAcademicPredictionInput(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw createValidationError("Request body must be a JSON object.", {
      body: "Expected a JSON object containing academic prediction features."
    });
  }

  const errors = {};
  const unknownKeys = Object.keys(payload).filter((key) => !ACADEMIC_ALLOWED_KEYS.has(key));
  if (unknownKeys.length > 0) {
    errors.unexpected_fields = `Unsupported fields provided: ${unknownKeys.sort().join(", ")}`;
  }

  const cleaned = {};

  for (const field of ACADEMIC_HS_SCORE_FIELDS) {
    if (!Object.prototype.hasOwnProperty.call(payload, field)) {
      errors[field] = `${field} is required.`;
      continue;
    }
    const val = payload[field];
    if (val === null) {
      errors[field] = `${field} cannot be null.`;
      continue;
    }
    if (!isFiniteRealNumber(val)) {
      errors[field] = `${field} must be a finite number.`;
      continue;
    }
    if (val < 0 || val > 100) {
      errors[field] = `${field} must be between 0 and 100.`;
      continue;
    }
    cleaned[field] = val;
  }

  if (!Object.prototype.hasOwnProperty.call(payload, "birthyear")) {
    errors.birthyear = "birthyear is required.";
  } else {
    const birthyear = payload.birthyear;
    if (birthyear === null) {
      errors.birthyear = "birthyear cannot be null.";
    } else if (typeof birthyear !== "number" || !Number.isInteger(birthyear)) {
      errors.birthyear = "birthyear must be an integer.";
    } else if (birthyear < 1950 || birthyear > 2010) {
      errors.birthyear = "birthyear must be between 1950 and 2010.";
    } else {
      cleaned.birthyear = birthyear;
    }
  }

  const gender = Object.prototype.hasOwnProperty.call(payload, "gender") ? payload.gender : null;
  if (gender === null) {
    cleaned.gender = null;
  } else if (gender !== "F" && gender !== "M") {
    errors.gender = "gender must be 'F', 'M', or null.";
  } else {
    cleaned.gender = gender;
  }

  for (const field of ACADEMIC_BINARY_SURVEY_FIELDS) {
    const val = Object.prototype.hasOwnProperty.call(payload, field) ? payload[field] : null;
    if (val === null) {
      cleaned[field] = null;
    } else if (!isFiniteRealNumber(val) || (val !== 0 && val !== 1)) {
      errors[field] = `${field} must be 0, 1, or null.`;
    } else {
      cleaned[field] = val;
    }
  }

  if (Object.keys(errors).length > 0) {
    throw createValidationError("Validation failed for academic prediction input.", errors);
  }

  return cleaned;
}

const VALID_CONFIDENCE_LEVELS = new Set(["High", "Medium", "Low", "Not Specified"]);

/**
 * Validates input for Indian Student Academic Profile creation and updates.
 *
 * @param {Object} payload
 * @returns {Object} Cleaned and validated academic profile object
 */
export function validateAcademicProfileInput(payload = {}) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw createValidationError("Academic profile payload must be a JSON object.", {
      general: "Payload must be a valid object."
    });
  }

  const errors = {};
  const cleaned = {};

  // 1. Education Level
  if (payload.educationLevel !== undefined && payload.educationLevel !== null) {
    const level = String(payload.educationLevel).trim();
    if (level.length > 50) {
      errors.educationLevel = "Education level cannot exceed 50 characters.";
    } else {
      cleaned.educationLevel = level;
    }
  } else {
    cleaned.educationLevel = "";
  }

  // 2. Stream
  if (payload.stream !== undefined && payload.stream !== null) {
    const stream = String(payload.stream).trim();
    if (stream.length > 100) {
      errors.stream = "Stream cannot exceed 100 characters.";
    } else {
      cleaned.stream = stream;
    }
  } else {
    cleaned.stream = "";
  }

  // 3. Board or University
  if (payload.boardOrUniversity !== undefined && payload.boardOrUniversity !== null) {
    const board = String(payload.boardOrUniversity).trim();
    if (board.length > 150) {
      errors.boardOrUniversity = "Board or university name cannot exceed 150 characters.";
    } else {
      cleaned.boardOrUniversity = board;
    }
  } else {
    cleaned.boardOrUniversity = "";
  }

  // 4. Subjects array
  cleaned.subjects = [];
  if (payload.subjects !== undefined && payload.subjects !== null) {
    if (!Array.isArray(payload.subjects)) {
      errors.subjects = "Subjects must be an array of subject entries.";
    } else {
      payload.subjects.forEach((subj, idx) => {
        if (!subj || typeof subj !== "object") {
          errors[`subjects[${idx}]`] = "Subject entry must be an object.";
          return;
        }

        const subjectName = String(subj.subjectName || "").trim();
        if (!subjectName) {
          errors[`subjects[${idx}].subjectName`] = "Subject name cannot be empty.";
          return;
        }
        if (subjectName.length > 100) {
          errors[`subjects[${idx}].subjectName`] = "Subject name cannot exceed 100 characters.";
          return;
        }

        let marksObtained = null;
        let maxMarks = null;
        let percentage = null;

        // Marks obtained check
        if (subj.marksObtained !== undefined && subj.marksObtained !== null && subj.marksObtained !== "") {
          const numMarks = Number(subj.marksObtained);
          if (!Number.isFinite(numMarks) || numMarks < 0 || numMarks > 1000) {
            errors[`subjects[${idx}].marksObtained`] = "Marks obtained must be between 0 and 1000.";
          } else {
            marksObtained = numMarks;
          }
        }

        // Max marks check
        if (subj.maxMarks !== undefined && subj.maxMarks !== null && subj.maxMarks !== "") {
          const numMax = Number(subj.maxMarks);
          if (!Number.isFinite(numMax) || numMax <= 0 || numMax > 1000) {
            errors[`subjects[${idx}].maxMarks`] = "Maximum marks must be greater than 0 and up to 1000.";
          } else {
            maxMarks = numMax;
          }
        }

        // Validate marksObtained <= maxMarks
        if (marksObtained !== null && maxMarks !== null) {
          if (marksObtained > maxMarks) {
            errors[`subjects[${idx}].marksObtained`] = "Marks obtained cannot exceed maximum marks.";
          } else {
            percentage = Math.round((marksObtained / maxMarks) * 1000) / 10;
          }
        }

        // Direct percentage check if provided directly without raw marks
        if (percentage === null && subj.percentage !== undefined && subj.percentage !== null && subj.percentage !== "") {
          const numPct = Number(subj.percentage);
          if (!Number.isFinite(numPct) || numPct < 0 || numPct > 100) {
            errors[`subjects[${idx}].percentage`] = "Percentage must be between 0 and 100.";
          } else {
            percentage = Math.round(numPct * 10) / 10;
          }
        }

        // Confidence
        let confidence = "Not Specified";
        if (subj.confidence !== undefined && subj.confidence !== null && subj.confidence !== "") {
          const confStr = String(subj.confidence).trim();
          if (VALID_CONFIDENCE_LEVELS.has(confStr)) {
            confidence = confStr;
          } else {
            errors[`subjects[${idx}].confidence`] = "Confidence must be High, Medium, Low, or Not Specified.";
          }
        }

        cleaned.subjects.push({
          subjectName,
          marksObtained,
          maxMarks,
          percentage,
          confidence
        });
      });
    }
  }

  // 5. Attendance Percentage
  if (
    payload.attendancePercentage !== undefined &&
    payload.attendancePercentage !== null &&
    payload.attendancePercentage !== ""
  ) {
    const numAtt = Number(payload.attendancePercentage);
    if (!Number.isFinite(numAtt) || numAtt < 0 || numAtt > 100) {
      errors.attendancePercentage = "Attendance percentage must be between 0 and 100.";
    } else {
      cleaned.attendancePercentage = Math.round(numAtt * 10) / 10;
    }
  } else {
    cleaned.attendancePercentage = null;
  }

  // 6. Daily Study Hours
  if (
    payload.dailyStudyHours !== undefined &&
    payload.dailyStudyHours !== null &&
    payload.dailyStudyHours !== ""
  ) {
    const numHours = Number(payload.dailyStudyHours);
    if (!Number.isFinite(numHours) || numHours < 0 || numHours > 24) {
      errors.dailyStudyHours = "Daily study hours must be between 0 and 24.";
    } else {
      cleaned.dailyStudyHours = Math.round(numHours * 10) / 10;
    }
  } else {
    cleaned.dailyStudyHours = null;
  }

  // 7. Favorite Subjects
  cleaned.favoriteSubjects = [];
  if (payload.favoriteSubjects !== undefined && payload.favoriteSubjects !== null) {
    if (!Array.isArray(payload.favoriteSubjects)) {
      errors.favoriteSubjects = "Favorite subjects must be an array of subject names.";
    } else {
      cleaned.favoriteSubjects = payload.favoriteSubjects
        .map((s) => String(s || "").trim())
        .filter((s) => s.length > 0 && s.length <= 100);
    }
  }

  // 8. Academic Goals
  if (payload.academicGoals !== undefined && payload.academicGoals !== null) {
    const goals = String(payload.academicGoals).trim();
    if (goals.length > 500) {
      errors.academicGoals = "Academic goals cannot exceed 500 characters.";
    } else {
      cleaned.academicGoals = goals;
    }
  } else {
    cleaned.academicGoals = "";
  }

  if (Object.keys(errors).length > 0) {
    throw createValidationError("Validation failed for academic profile input.", errors);
  }

  return cleaned;
}



