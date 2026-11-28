import { apiClient } from "./apiClient";

/**
 * Service for interacting with the protected Node.js Academic Performance APIs.
 */

/**
 * Fetches the authenticated student's Indian Academic Profile and descriptive strength analysis.
 * Endpoint: GET /api/academic/profile
 *
 * @param {Object} [options]
 * @returns {Promise<{status: string, data: {academicProfile: Object|null, analysis: Object}}>}
 */
export function getAcademicProfile(options = {}) {
  return apiClient.get("/academic/profile", options);
}

/**
 * Saves or updates the authenticated student's Indian Academic Profile.
 * Endpoint: PUT /api/academic/profile
 *
 * @param {Object} payload Academic profile fields (stream, subjects, marks, study habits, goals)
 * @param {Object} [options]
 * @returns {Promise<{status: string, message: string, data: {academicProfile: Object, analysis: Object}}>}
 */
export function saveAcademicProfile(payload, options = {}) {
  return apiClient.put("/academic/profile", payload, options);
}

/**
 * Submits the 11 approved Configuration A academic and demographic features
 * to obtain an experimental Saber Pro composite score prediction from the Flask ML service.
 * Preserved for research and experimental benchmark evaluation.
 *
 * @param {Object} payload Configuration A features
 * @param {Object} [options]
 * @returns {Promise<Object>} Object containing predicted_score, score_scale, model_name, prediction_note
 */
export function predictAcademicPerformance(payload, options = {}) {
  return apiClient.post("/academic/predict", payload, options);
}
