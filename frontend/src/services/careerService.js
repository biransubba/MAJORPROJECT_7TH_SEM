import { apiClient } from "./apiClient";

/**
 * Career Knowledge Base API Service
 * Handles read-only retrieval of verified career records and domains.
 */

/**
 * Fetches paginated career records with optional search, domain, subdomain, and status filters.
 * @param {Object} [params]
 * @param {number} [params.page=1]
 * @param {number} [params.limit=10]
 * @param {string} [params.search=""]
 * @param {string} [params.domain=""]
 * @param {string} [params.subDomain=""]
 * @param {string} [params.status=""]
 * @param {Object} [options]
 * @returns {Promise<{ success: boolean, data: Array, pagination: { total: number, page: number, limit: number, totalPages: number } }>}
 */
export async function fetchCareers(params = {}, options = {}) {
  const query = new URLSearchParams();

  if (params.page !== undefined && params.page !== null && params.page !== "") {
    query.set("page", String(params.page));
  }
  if (params.limit !== undefined && params.limit !== null && params.limit !== "") {
    query.set("limit", String(params.limit));
  }
  if (params.search && typeof params.search === "string" && params.search.trim()) {
    query.set("search", params.search.trim());
  }
  if (params.domain && typeof params.domain === "string" && params.domain.trim()) {
    query.set("domain", params.domain.trim());
  }
  if (params.subDomain && typeof params.subDomain === "string" && params.subDomain.trim()) {
    query.set("subDomain", params.subDomain.trim());
  }
  if (params.status && typeof params.status === "string" && params.status.trim()) {
    query.set("status", params.status.trim());
  }

  const queryString = query.toString();
  const endpoint = queryString ? `/careers?${queryString}` : "/careers";

  return apiClient.get(endpoint, options);
}

/**
 * Fetches all 11 career domains with their respective occupation counts.
 * @param {Object} [options]
 * @returns {Promise<{ success: boolean, data: Array<{ domain: string, count: number }> }>}
 */
export async function fetchCareerDomains(options = {}) {
  return apiClient.get("/careers/domains", options);
}

/**
 * Fetches full details for a single career by its unique occupationId slug.
 * @param {string} occupationId
 * @param {Object} [options]
 * @returns {Promise<{ success: boolean, data: Object }>}
 */
export async function fetchCareerBySlug(occupationId, options = {}) {
  if (!occupationId || typeof occupationId !== "string") {
    throw new Error("A valid occupationId slug is required.");
  }
  return apiClient.get(`/careers/${encodeURIComponent(occupationId.trim())}`, options);
}

/**
 * Fetches personalized career recommendations for the authenticated student.
 * @param {Object} [payload]
 * @param {string} [payload.targetDomain]
 * @param {string[]} [payload.declaredSkills]
 * @param {Object} [payload.academicPrediction]
 * @param {boolean} [payload.allowIncomplete]
 * @param {string} [payload.scoringMethod]
 * @param {Object} [options]
 * @returns {Promise<{ success: boolean, status: string, data: Object }>}
 */
export async function fetchCareerRecommendations(payload = {}, options = {}) {
  return apiClient.post("/recommendations/careers", payload, options);
}

export const careerService = {
  fetchCareers,
  fetchCareerDomains,
  fetchCareerBySlug,
  fetchCareerRecommendations
};

export default careerService;
