import Student from "../models/Student.js";
import {
  MAX_DECLARED_SKILLS,
  validateDeclaredSkillsInput,
  validateProfileUpdateInput,
  validateSingleDeclaredSkill
} from "../utils/validation.js";

const COLLEGE_SKILL_CATALOG = [
  {
    category: "Computing & Software",
    keywords: ["cse", "computer", "it", "software", "bca", "mca", "ai", "data"],
    skills: ["Python", "JavaScript", "SQL", "Git", "Node.js", "React", "Data Structures & Algorithms", "REST APIs"]
  },
  {
    category: "Core Engineering & Tools",
    keywords: ["mechanical", "civil", "electrical", "ece", "electronics", "automobile", "aerospace", "b.tech", "b.e."],
    skills: ["AutoCAD", "MATLAB", "SolidWorks", "ANSYS Fluent", "CAD/CAM", "Circuit Analysis"]
  },
  {
    category: "Commerce, Finance & Management",
    keywords: ["b.com", "m.com", "bba", "mba", "commerce", "finance", "accounting", "ca", "economics"],
    skills: ["Excel", "Financial Modeling", "Accounting", "Data Analysis", "SQL", "Tally / ERP"]
  },
  {
    category: "Healthcare, Science & Lab",
    keywords: ["mbbs", "bds", "nursing", "pharm", "bpt", "biotech", "biology", "b.sc", "agriculture"],
    skills: ["Laboratory Safety", "Research Methodology", "Statistical Analysis", "Clinical Documentation", "HPLC / Spectroscopy", "Technical Reporting"]
  },
  {
    category: "Design, Media & Communication",
    keywords: ["b.des", "bfa", "b.a.", "ba ", "arts", "history", "psychology", "journalism", "media"],
    skills: ["Figma", "Content Writing", "UX Research", "Adobe Illustrator", "Public Speaking", "Qualitative Research"]
  },
  {
    category: "General Professional Skills",
    keywords: [],
    skills: ["Problem Solving", "Communication", "Team Collaboration", "Project Management", "Critical Thinking"]
  }
];

function createServiceError(message, statusCode = 400, errors = null) {
  const error = new Error(message);
  error.statusCode = statusCode;
  if (errors) error.errors = errors;
  return error;
}

/**
 * Ensures the student account exists and is enrolled at the College education stage.
 */
function assertCollegeStudent(student) {
  if (!student) {
    throw createServiceError("Student profile not found.", 404);
  }
  if (student.educationLevel !== "College") {
    throw createServiceError(
      "Declared skills are available only for College students.",
      403,
      { educationLevel: "Declared skills are restricted to College students." }
    );
  }
}

/**
 * Returns categorized skill suggestions with relevant tracks ordered first for the student's major.
 */
export function getCollegeSkillSuggestions(courseOrStream = "") {
  const lower = String(courseOrStream || "").toLowerCase();
  const prioritized = [];
  const general = [];

  for (const group of COLLEGE_SKILL_CATALOG) {
    const isMatch = group.keywords.length > 0 && group.keywords.some((kw) => lower.includes(kw));
    if (isMatch) {
      prioritized.push(group);
    } else {
      general.push(group);
    }
  }

  const orderedGroups = [...prioritized, ...general].map(({ category, skills }) => ({
    category,
    skills
  }));
  const flat = [...new Set(orderedGroups.flatMap((g) => g.skills))];

  return { flat, categories: orderedGroups };
}

/**
 * Fetches the authenticated student's own safe profile.
 */
export async function getOwnProfile(studentId) {
  const student = await Student.findById(studentId);
  if (!student) {
    throw createServiceError("Student profile not found.", 404);
  }
  return student.toSafeProfile();
}

/**
 * Updates only editable allowlisted fields on the authenticated student's own record.
 */
export async function updateOwnProfile(studentId, payload) {
  const currentStudent = await Student.findById(studentId);
  if (!currentStudent) {
    throw createServiceError("Student profile not found.", 404);
  }

  // Enforce College-only restriction before modifying declaredSkills via profile update
  if (payload && payload.declaredSkills !== undefined) {
    const nextEducationLevel =
      typeof payload.educationLevel === "string"
        ? payload.educationLevel.trim()
        : currentStudent.educationLevel;

    if (nextEducationLevel !== "College") {
      throw createServiceError(
        "Declared skills are available only for College students.",
        403,
        { declaredSkills: "Declared skills are restricted to College students." }
      );
    }
  }

  const updates = validateProfileUpdateInput(payload);

  const updatedStudent = await Student.findByIdAndUpdate(
    studentId,
    { $set: updates },
    { new: true, runValidators: true }
  );

  if (!updatedStudent) {
    throw createServiceError("Student profile not found.", 404);
  }

  return updatedStudent.toSafeProfile();
}

/**
 * Returns saved declared skills and curated suggestions for an authenticated College student.
 */
export async function getOwnDeclaredSkills(studentId) {
  const student = await Student.findById(studentId);
  assertCollegeStudent(student);

  const suggestions = getCollegeSkillSuggestions(student.courseOrStream);
  return {
    declaredSkills: Array.isArray(student.declaredSkills) ? student.declaredSkills : [],
    suggestions: suggestions.flat,
    suggestionCategories: suggestions.categories
  };
}

/**
 * Replaces the full declaredSkills list for an authenticated College student.
 */
export async function replaceOwnDeclaredSkills(studentId, payload = {}) {
  const student = await Student.findById(studentId);
  assertCollegeStudent(student);

  const validatedSkills = validateDeclaredSkillsInput(payload?.declaredSkills);
  const updatedStudent = await Student.findByIdAndUpdate(
    studentId,
    { $set: { declaredSkills: validatedSkills } },
    { new: true, runValidators: true }
  );

  return updatedStudent.toSafeProfile();
}

/**
 * Adds a single declared skill to an authenticated College student's profile.
 */
export async function addOwnDeclaredSkill(studentId, payload = {}) {
  const student = await Student.findById(studentId);
  assertCollegeStudent(student);

  const candidateSkill = validateSingleDeclaredSkill(payload?.skill, "skill");
  const existing = Array.isArray(student.declaredSkills) ? student.declaredSkills : [];

  if (existing.some((s) => s.toLowerCase() === candidateSkill.toLowerCase())) {
    throw createServiceError(
      `Skill '${candidateSkill}' is already in your declared skills list.`,
      400,
      { skill: `Skill '${candidateSkill}' is already in your declared skills list.` }
    );
  }

  if (existing.length >= MAX_DECLARED_SKILLS) {
    throw createServiceError(
      `You can declare at most ${MAX_DECLARED_SKILLS} skills.`,
      400,
      { skill: `Maximum limit of ${MAX_DECLARED_SKILLS} skills reached.` }
    );
  }

  const nextSkills = [...existing, candidateSkill];
  const updatedStudent = await Student.findByIdAndUpdate(
    studentId,
    { $set: { declaredSkills: nextSkills } },
    { new: true, runValidators: true }
  );

  return updatedStudent.toSafeProfile();
}

/**
 * Removes a declared skill (case-insensitively) from an authenticated College student's profile.
 */
export async function removeOwnDeclaredSkill(studentId, rawSkill) {
  const student = await Student.findById(studentId);
  assertCollegeStudent(student);

  const skillToRemove = validateSingleDeclaredSkill(rawSkill, "skill");
  const existing = Array.isArray(student.declaredSkills) ? student.declaredSkills : [];
  const lowerTarget = skillToRemove.toLowerCase();

  const nextSkills = existing.filter((s) => s.toLowerCase() !== lowerTarget);
  if (nextSkills.length === existing.length) {
    throw createServiceError(
      `Declared skill '${skillToRemove}' was not found on your profile.`,
      404,
      { skill: `Declared skill '${skillToRemove}' was not found.` }
    );
  }

  const updatedStudent = await Student.findByIdAndUpdate(
    studentId,
    { $set: { declaredSkills: nextSkills } },
    { new: true, runValidators: true }
  );

  return updatedStudent.toSafeProfile();
}

