import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const envPath = path.resolve(__dirname, "../.env");

dotenv.config({ path: envPath });

const VALID_NODE_ENVS = new Set(["development", "test", "production"]);

function parsePort(rawPort) {
  if (rawPort === undefined || rawPort === "") {
    return 5000;
  }

  const parsed = Number(rawPort);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
    throw new Error(`Invalid PORT environment variable: "${rawPort}". Expected an integer between 1 and 65535.`);
  }

  return parsed;
}

function parseCorsOrigins(rawOrigin) {
  const source = rawOrigin && rawOrigin.trim() ? rawOrigin : "http://localhost:5173";
  const origins = source
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  for (const origin of origins) {
    let parsedUrl;
    try {
      parsedUrl = new URL(origin);
    } catch {
      throw new Error(`Invalid CORS_ORIGIN entry: "${origin}". Expected a valid HTTP/HTTPS URL.`);
    }

    if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
      throw new Error(`Invalid CORS_ORIGIN protocol for "${origin}". Expected http: or https:.`);
    }
  }

  return origins;
}

function parseNodeEnv(rawEnv) {
  const normalized = (rawEnv || "development").trim().toLowerCase();
  if (!VALID_NODE_ENVS.has(normalized)) {
    console.warn(`[env] Unrecognized NODE_ENV "${rawEnv}". Defaulting to "development".`);
    return "development";
  }
  return normalized;
}

export function validateMongoUriFormat(uri) {
  if (!uri || !uri.trim()) {
    return { valid: false, reason: "not_configured", message: "MONGODB_URI is not set." };
  }

  const trimmed = uri.trim();
  if (!trimmed.startsWith("mongodb://") && !trimmed.startsWith("mongodb+srv://")) {
    return {
      valid: false,
      reason: "invalid_configuration",
      message: "Invalid MONGODB_URI format. Must start with mongodb:// or mongodb+srv://."
    };
  }

  return { valid: true, uri: trimmed };
}

function parseServiceUrl(rawUrl, fallback, label) {
  const candidate = (rawUrl && rawUrl.trim()) || fallback;
  let parsedUrl;
  try {
    parsedUrl = new URL(candidate);
  } catch {
    throw new Error(`Invalid ${label} URL: "${candidate}". Expected a valid HTTP/HTTPS URL.`);
  }

  if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
    throw new Error(`Invalid ${label} protocol: "${candidate}". Expected http: or https:.`);
  }

  return candidate.replace(/\/+$/, "");
}

function parseTimeoutMs(rawTimeout, fallback = 10000) {
  if (rawTimeout === undefined || rawTimeout === "") {
    return fallback;
  }
  const parsed = Number(rawTimeout);
  if (!Number.isInteger(parsed) || parsed < 100 || parsed > 120000) {
    throw new Error(
      `Invalid FLASK_ML_TIMEOUT_MS: "${rawTimeout}". Expected integer milliseconds between 100 and 120000.`
    );
  }
  return parsed;
}

const nodeEnv = parseNodeEnv(process.env.NODE_ENV);
const port = parsePort(process.env.PORT);
const corsOrigins = parseCorsOrigins(process.env.CORS_ORIGIN);
const mongodbUri = (process.env.MONGODB_URI || "").trim();
const flaskMlServiceUrl = parseServiceUrl(
  process.env.FLASK_ML_SERVICE_URL || process.env.ML_SERVICE_URL,
  "http://127.0.0.1:5001",
  "FLASK_ML_SERVICE_URL"
);
const flaskMlTimeoutMs = parseTimeoutMs(process.env.FLASK_ML_TIMEOUT_MS, 10000);
const onetBaseUrl = parseServiceUrl(
  process.env.ONET_BASE_URL || process.env.ONET_API_BASE_URL,
  "https://api-v2.onetcenter.org",
  "ONET_BASE_URL"
);
const onetApiKey = (process.env.ONET_API_KEY || "").trim();

const config = {
  nodeEnv,
  port,
  mongodbUri,
  jwtSecret: process.env.JWT_SECRET || "",
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "7d",
  corsOrigin: corsOrigins[0],
  corsOrigins,
  flaskMlServiceUrl,
  flaskMlTimeoutMs,
  mlServiceUrl: flaskMlServiceUrl,
  onet: {
    baseUrl: onetBaseUrl,
    apiKey: onetApiKey
  }
};

export default config;
