import mongoose from "mongoose";
import config, { validateMongoUriFormat } from "./env.js";

const CONNECTION_STATE_MAP = {
  0: "disconnected",
  1: "connected",
  2: "connecting",
  3: "disconnecting"
};

let lastConnectionError = null;
let lastConfigurationState = null; // null | "not_configured" | "invalid_configuration"
let listenersRegistered = false;

function sanitizeErrorMessage(message) {
  if (!message) return "Unknown database connection error";
  // Redact any embedded credentials in connection strings if echoed in error text
  return String(message).replace(/(mongodb(?:\+srv)?:\/\/)([^@\s]+@)/gi, "$1***:***@");
}

function registerConnectionListeners() {
  if (listenersRegistered) return;
  listenersRegistered = true;

  mongoose.connection.on("connected", () => {
    lastConnectionError = null;
    lastConfigurationState = null;
  });

  mongoose.connection.on("disconnected", () => {
    console.warn("[db] MongoDB disconnected.");
  });

  mongoose.connection.on("error", (error) => {
    lastConnectionError = sanitizeErrorMessage(error?.message);
    console.error(`[db] MongoDB runtime error: ${lastConnectionError}`);
  });
}

/**
 * Establishes connection to MongoDB using the configured URI.
 * Handles missing, malformed, or unreachable database configurations gracefully.
 */
export async function connectDB(mongodbUri = config.mongodbUri) {
  registerConnectionListeners();

  const validation = validateMongoUriFormat(mongodbUri);
  if (!validation.valid) {
    lastConfigurationState = validation.reason;
    lastConnectionError = validation.reason === "invalid_configuration" ? validation.message : null;
    console.warn(`[db] ${validation.message} Skipping MongoDB connection.`);
    return {
      connected: false,
      status: validation.reason,
      error: lastConnectionError
    };
  }

  lastConfigurationState = null;
  lastConnectionError = null;

  try {
    const conn = await mongoose.connect(validation.uri, {
      serverSelectionTimeoutMS: 5000
    });
    console.log(`[db] MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);
    return {
      connected: true,
      status: "connected",
      host: conn.connection.host,
      name: conn.connection.name
    };
  } catch (error) {
    lastConnectionError = sanitizeErrorMessage(error?.message);
    console.error(`[db] MongoDB connection error: ${lastConnectionError}`);
    return {
      connected: false,
      status: "error",
      error: lastConnectionError
    };
  }
}

/**
 * Closes an active Mongoose connection cleanly during shutdown or tests.
 */
export async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

/**
 * Returns live database connection diagnostics without ever reporting connected when unavailable.
 */
export function getDatabaseStatus() {
  const readyState = mongoose.connection.readyState;
  const isConnected = readyState === 1;

  if (lastConfigurationState === "not_configured") {
    return {
      configured: false,
      connected: false,
      status: "not_configured",
      name: null,
      host: null,
      ...(config.nodeEnv === "development" && lastConnectionError ? { error: lastConnectionError } : {})
    };
  }

  if (lastConfigurationState === "invalid_configuration") {
    return {
      configured: true,
      connected: false,
      status: "invalid_configuration",
      name: null,
      host: null,
      ...(config.nodeEnv === "development" && lastConnectionError ? { error: lastConnectionError } : {})
    };
  }

  const mappedState = CONNECTION_STATE_MAP[readyState] || "unknown";
  const status = !isConnected && lastConnectionError ? "error" : mappedState;

  return {
    configured: Boolean(config.mongodbUri),
    connected: isConnected,
    status,
    name: isConnected ? mongoose.connection.name || null : null,
    host: isConnected ? mongoose.connection.host || null : null,
    ...(config.nodeEnv === "development" && !isConnected && lastConnectionError
      ? { error: lastConnectionError }
      : {})
  };
}
