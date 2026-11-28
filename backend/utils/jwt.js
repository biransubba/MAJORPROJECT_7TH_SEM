import jwt from "jsonwebtoken";
import config from "../config/env.js";

function getJwtSecret() {
  if (!config.jwtSecret) {
    const error = new Error("JWT_SECRET is not configured on the backend server.");
    error.statusCode = 500;
    throw error;
  }
  return config.jwtSecret;
}

/**
 * Generates a signed JWT containing only the student's unique subject ID.
 */
export function generateAuthToken(studentId) {
  return jwt.sign({ sub: String(studentId) }, getJwtSecret(), {
    expiresIn: config.jwtExpiresIn || "7d"
  });
}

/**
 * Verifies a JWT signature and expiration.
 */
export function verifyAuthToken(token) {
  return jwt.verify(token, getJwtSecret());
}

