import config from "../config/env.js";

function createServiceError(message, statusCode, errors = null) {
  const error = new Error(message);
  error.statusCode = statusCode;
  if (errors) {
    error.errors = errors;
  }
  return error;
}

function normalizeFlaskUrl(baseUrl) {
  return String(baseUrl || config.flaskMlServiceUrl).replace(/\/+$/, "");
}

/**
 * Forwards validated Configuration A features to the Flask ML service and returns
 * a sanitized prediction response without exposing internal service details.
 */
export async function requestAcademicPrediction(
  validatedFeatures,
  {
    flaskBaseUrl = config.flaskMlServiceUrl,
    timeoutMs = config.flaskMlTimeoutMs
  } = {}
) {
  const endpoint = `${normalizeFlaskUrl(flaskBaseUrl)}/api/academic/predict`;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  let response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json"
      },
      body: JSON.stringify(validatedFeatures),
      signal: controller.signal
    });
  } catch (error) {
    if (error?.name === "AbortError") {
      throw createServiceError("Academic prediction request timed out. Please try again.", 504);
    }
    throw createServiceError(
      "Academic prediction service is currently unavailable. Please try again later.",
      503
    );
  } finally {
    clearTimeout(timeoutId);
  }

  let data = null;
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    try {
      data = await response.json();
    } catch {
      throw createServiceError("Unexpected response from academic prediction service.", 502);
    }
  } else {
    throw createServiceError("Unexpected response format from academic prediction service.", 502);
  }

  if (!response.ok) {
    if (response.status === 400) {
      throw createServiceError(
        data?.message || "Invalid academic prediction input.",
        400,
        data?.errors || null
      );
    }
    if (response.status === 503) {
      throw createServiceError(
        "Academic prediction service is currently unavailable. Please try again later.",
        503
      );
    }
    throw createServiceError("Unexpected error from academic prediction service.", 502);
  }

  if (
    !data ||
    data.status !== "ok" ||
    typeof data.predicted_score !== "number" ||
    !Number.isFinite(data.predicted_score) ||
    typeof data.score_scale !== "string" ||
    typeof data.model_name !== "string" ||
    typeof data.prediction_note !== "string"
  ) {
    throw createServiceError("Unexpected response structure from academic prediction service.", 502);
  }

  return {
    status: "ok",
    predicted_score: data.predicted_score,
    score_scale: data.score_scale,
    model_name: data.model_name,
    ...(data.model_version !== undefined && data.model_version !== null
      ? { model_version: data.model_version }
      : {}),
    prediction_note: data.prediction_note
  };
}

