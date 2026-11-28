import { apiClient } from "./apiClient";

/**
 * Fetches the authenticated student's profile via GET /api/students/profile.
 */
export function getStudentProfile(options = {}) {
  return apiClient.get("/students/profile", options);
}

/**
 * Updates the authenticated student's own profile via PUT /api/students/profile.
 */
export function updateStudentProfile(payload) {
  return apiClient.put("/students/profile", payload);
}

/**
 * Fetches College-only declared skills and suggested skills for the authenticated student.
 */
export function getDeclaredSkills(options = {}) {
  return apiClient.get("/students/declared-skills", options);
}

/**
 * Adds a single declared skill to the authenticated College student's profile.
 */
export function addDeclaredSkill(skill) {
  return apiClient.post("/students/declared-skills", { skill });
}

/**
 * Replaces the full declared skills list for the authenticated College student.
 */
export function replaceDeclaredSkills(declaredSkills) {
  return apiClient.put("/students/declared-skills", { declaredSkills });
}

/**
 * Removes a single declared skill from the authenticated College student's profile.
 */
export function removeDeclaredSkill(skill) {
  return apiClient.delete(`/students/declared-skills?skill=${encodeURIComponent(skill)}`);
}

