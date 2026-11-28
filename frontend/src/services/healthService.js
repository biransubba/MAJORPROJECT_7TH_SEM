import { apiClient } from "./apiClient";

/**
 * Fetches backend API and MongoDB health status from GET /api/health.
 */
export function getBackendHealth(options = {}) {
  return apiClient.get("/health", options);
}

