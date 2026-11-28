import { getSystemHealth } from "../services/healthService.js";

/**
 * GET /api/health
 * Reports backend Express availability and MongoDB connection state separately.
 */
export function getHealthStatus(req, res) {
  const health = getSystemHealth();
  res.status(200).json(health);
}
