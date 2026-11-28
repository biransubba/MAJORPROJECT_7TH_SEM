import mongoose from "mongoose";
import Student from "../models/Student.js";
import { verifyAuthToken } from "../utils/jwt.js";

function createAuthError(message, statusCode = 401) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

/**
 * Verifies the Bearer JWT from the Authorization header and attaches the authenticated
 * student document (without passwordHash) to req.student.
 */
export async function protect(req, res, next) {
  try {
    const authHeader = req.headers.authorization || "";
    if (!authHeader.startsWith("Bearer ")) {
      throw createAuthError("Authentication required. Please provide a valid Bearer token.", 401);
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw createAuthError("Authentication required. Bearer token is missing.", 401);
    }

    let decoded;
    try {
      decoded = verifyAuthToken(token);
    } catch (jwtError) {
      const message =
        jwtError.name === "TokenExpiredError"
          ? "Session expired. Please sign in again."
          : "Invalid authentication token.";
      throw createAuthError(message, 401);
    }

    if (mongoose.connection.readyState !== 1) {
      throw createAuthError("Database service is unavailable.", 503);
    }

    const student = await Student.findById(decoded.sub);
    if (!student) {
      throw createAuthError("Authenticated student account was not found.", 401);
    }

    req.student = student;
    next();
  } catch (error) {
    next(error);
  }
}

