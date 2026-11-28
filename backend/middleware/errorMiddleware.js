import config from "../config/env.js";

/**
 * 404 handler for unmatched API routes.
 */
export function notFound(req, res, next) {
  const error = new Error(`Route not found: ${req.method} ${req.originalUrl}`);
  error.statusCode = 404;
  next(error);
}

/**
 * Centralized Express error handler.
 */
export function errorHandler(err, req, res, _next) {
  let statusCode = err.statusCode || (res.statusCode && res.statusCode !== 200 ? res.statusCode : 500);
  let message = err.message || "Internal Server Error";
  let errors = err.errors || null;

  // Handle malformed JSON request bodies cleanly
  if (err instanceof SyntaxError && err.type === "entity.parse.failed") {
    statusCode = 400;
    message = "Invalid JSON payload in request body.";
  } else if (err.code === 11000) {
    statusCode = 409;
    message = "An account with this email already exists.";
    errors = { email: message };
  } else if (err.name === "ValidationError") {
    statusCode = 400;
    const fieldErrors = {};
    for (const [field, detail] of Object.entries(err.errors || {})) {
      fieldErrors[field] = detail.message;
    }
    errors = Object.keys(fieldErrors).length > 0 ? fieldErrors : errors;
    message = "Validation failed. Please check your input.";
  } else if (err.name === "CastError") {
    statusCode = 400;
    message = "Invalid identifier format.";
  } else if (err.name === "JsonWebTokenError" || err.name === "TokenExpiredError") {
    statusCode = 401;
    message =
      err.name === "TokenExpiredError"
        ? "Session expired. Please sign in again."
        : "Invalid authentication token.";
  }

  if (statusCode >= 500 && config.nodeEnv === "production") {
    message = "Internal Server Error";
  }

  res.status(statusCode).json({
    success: false,
    status: "error",
    message,
    ...(errors ? { errors } : {}),
    ...(config.nodeEnv === "development" && { stack: err.stack })
  });
}
