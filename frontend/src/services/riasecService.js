import { apiClient } from "./apiClient";

/**
 * RIASEC Assessment API Service
 * Interacts with the backend O*NET Mini-IP 30 endpoints.
 */

/**
 * Retrieves the 30 official Mini-IP questions and 5 answer options.
 * @param {Object} [options]
 * @returns {Promise<{ status: string, total: number, answer_options: Array, questions: Array }>}
 */
export async function getQuestions(options = {}) {
  return apiClient.get("/riasec/questions", options);
}

/**
 * Starts a new assessment or returns an active in_progress assessment for the authenticated student.
 * @param {Object} [options]
 * @returns {Promise<{ status: string, assessment: Object }>}
 */
export async function startAssessment(options = {}) {
  return apiClient.post("/riasec/assessments", {}, options);
}

/**
 * Saves one or more question responses on an active in_progress assessment.
 * @param {string} assessmentId
 * @param {Array<{ questionIndex: number, responseValue: number, questionId?: string }>} responses
 * @param {Object} [options]
 * @returns {Promise<{ status: string, message: string, assessment: Object }>}
 */
export async function saveResponses(assessmentId, responses, options = {}) {
  const payload = Array.isArray(responses) ? responses : [responses];
  return apiClient.put(`/riasec/assessments/${encodeURIComponent(assessmentId)}/responses`, { responses: payload }, options);
}

/**
 * Submits all 30 responses to O*NET Web Services for official scoring and marks assessment completed.
 * @param {string} assessmentId
 * @param {Object} [options]
 * @returns {Promise<{ status: string, message: string, assessment: Object }>}
 */
export async function submitAssessment(assessmentId, options = {}) {
  return apiClient.post(`/riasec/assessments/${encodeURIComponent(assessmentId)}/submit`, {}, options);
}

/**
 * Retrieves detailed data for a specific assessment (including responses array).
 * @param {string} assessmentId
 * @param {Object} [options]
 * @returns {Promise<{ status: string, assessment: Object }>}
 */
export async function getAssessment(assessmentId, options = {}) {
  return apiClient.get(`/riasec/assessments/${encodeURIComponent(assessmentId)}`, options);
}

/**
 * Retrieves chronological assessment history for the authenticated student.
 * @param {Object} [options]
 * @returns {Promise<{ status: string, total: number, assessments: Array }>}
 */
export async function getAssessmentHistory(options = {}) {
  return apiClient.get("/riasec/assessments/history", options);
}

export const riasecService = {
  getQuestions,
  startAssessment,
  saveResponses,
  submitAssessment,
  getAssessment,
  getAssessmentHistory
};

export default riasecService;
