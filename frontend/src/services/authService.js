import { apiClient } from "./apiClient";

/**
 * Registers a new student account.
 */
export function registerStudent(payload) {
  return apiClient.post("/auth/register", payload, { auth: false });
}

/**
 * Authenticates an existing student account.
 */
export function loginStudent(payload) {
  return apiClient.post("/auth/login", payload, { auth: false });
}

/**
 * Fetches the currently authenticated student's profile via GET /api/auth/me.
 */
export function getCurrentStudent(options = {}) {
  return apiClient.get("/auth/me", options);
}

