import { loginStudent, registerStudent } from "../services/authService.js";

/**
 * POST /api/auth/register
 */
export async function register(req, res, next) {
  try {
    const result = await registerStudent(req.body);
    res.status(201).json({
      status: "ok",
      message: "Student account registered successfully.",
      token: result.token,
      student: result.student
    });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/auth/login
 */
export async function login(req, res, next) {
  try {
    const result = await loginStudent(req.body);
    res.status(200).json({
      status: "ok",
      message: "Login successful.",
      token: result.token,
      student: result.student
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/auth/me
 */
export function getMe(req, res) {
  res.status(200).json({
    status: "ok",
    student: req.student.toSafeProfile()
  });
}

