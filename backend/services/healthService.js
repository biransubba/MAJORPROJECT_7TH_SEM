import config from "../config/env.js";
import { getDatabaseStatus } from "../config/db.js";

/**
 * Aggregates backend service status and database connection status separately.
 */
export function getSystemHealth() {
  const database = getDatabaseStatus();

  return {
    status: "ok",
    service: "ai-career-recommendation-backend",
    environment: config.nodeEnv,
    timestamp: new Date().toISOString(),
    uptimeSeconds: Number(process.uptime().toFixed(2)),
    backend: {
      status: "ok",
      ready: true
    },
    database
  };
}

