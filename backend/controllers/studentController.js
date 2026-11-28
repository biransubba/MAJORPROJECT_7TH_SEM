import {
  addOwnDeclaredSkill,
  getOwnDeclaredSkills,
  getOwnProfile,
  removeOwnDeclaredSkill,
  replaceOwnDeclaredSkills,
  updateOwnProfile
} from "../services/studentService.js";

/**
 * Enforces that any explicit studentId in body/query cannot target another account.
 */
function assertNoForeignStudentId(req) {
  const suppliedId = req.body?.studentId || req.query?.studentId;
  if (suppliedId && String(suppliedId) !== req.student._id.toString()) {
    const error = new Error("Access denied. You can only access or modify your own profile.");
    error.statusCode = 403;
    throw error;
  }
}

/**
 * GET /api/students/profile
 * Returns only the authenticated student's own profile.
 */
export async function getProfile(req, res, next) {
  try {
    assertNoForeignStudentId(req);
    const student = await getOwnProfile(req.student._id);
    res.status(200).json({
      status: "ok",
      student
    });
  } catch (error) {
    next(error);
  }
}

/**
 * PUT /api/students/profile
 * Updates only the authenticated student's own profile.
 */
export async function updateProfile(req, res, next) {
  try {
    assertNoForeignStudentId(req);
    const student = await updateOwnProfile(req.student._id, req.body);
    res.status(200).json({
      status: "ok",
      message: "Profile updated successfully.",
      student
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/students/declared-skills
 * Returns College-only declared skills and curated suggestions.
 */
export async function getDeclaredSkills(req, res, next) {
  try {
    assertNoForeignStudentId(req);
    const result = await getOwnDeclaredSkills(req.student._id);
    res.status(200).json({
      status: "ok",
      ...result
    });
  } catch (error) {
    next(error);
  }
}

/**
 * PUT /api/students/declared-skills
 * Replaces the College student's declared skills list.
 */
export async function updateDeclaredSkills(req, res, next) {
  try {
    assertNoForeignStudentId(req);
    const student = await replaceOwnDeclaredSkills(req.student._id, req.body);
    res.status(200).json({
      status: "ok",
      message: "Declared skills updated successfully.",
      declaredSkills: student.declaredSkills,
      student
    });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/students/declared-skills
 * Adds a single declared skill to the College student's profile.
 */
export async function addDeclaredSkill(req, res, next) {
  try {
    assertNoForeignStudentId(req);
    const student = await addOwnDeclaredSkill(req.student._id, req.body);
    res.status(200).json({
      status: "ok",
      message: "Skill added to your profile.",
      declaredSkills: student.declaredSkills,
      student
    });
  } catch (error) {
    next(error);
  }
}

/**
 * DELETE /api/students/declared-skills
 * Removes a declared skill specified via query (?skill=...) or request body ({ skill }).
 */
export async function removeDeclaredSkill(req, res, next) {
  try {
    assertNoForeignStudentId(req);
    const targetSkill =
      req.query?.skill !== undefined
        ? req.query.skill
        : req.params?.skill !== undefined
        ? req.params.skill
        : req.body?.skill;

    const student = await removeOwnDeclaredSkill(req.student._id, targetSkill);
    res.status(200).json({
      status: "ok",
      message: "Skill removed from your profile.",
      declaredSkills: student.declaredSkills,
      student
    });
  } catch (error) {
    next(error);
  }
}

