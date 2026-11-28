import config from "../config/env.js";

/**
 * Service for interacting with official O*NET Web Services API Version 2.0.
 *
 * Security & Design Rules:
 * - Reads base URL and API key exclusively from backend environment config.
 * - Authenticates requests using the `X-API-Key` custom header.
 * - Caches static Mini-IP questions in-memory with a 24-hour expiration.
 * - Never caches student-specific scoring results.
 * - Never logs or leaks API credentials or request headers.
 */

const DEFAULT_TIMEOUT_MS = 15000;
const QUESTIONS_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

let questionsCache = {
  data: null,
  cachedAt: 0
};

let mockFetchFn = null;

/**
 * Sets a custom mock fetch function for testing external O*NET calls.
 * Pass null to restore default global fetch.
 */
export function setOnetFetchMock(fn) {
  mockFetchFn = typeof fn === "function" ? fn : null;
}

/**
 * Clears the in-memory questions cache (useful for testing or cache refresh).
 */
export function clearQuestionsCache() {
  questionsCache = { data: null, cachedAt: 0 };
}

/**
 * Helper to create an operational error with HTTP status code.
 */
function createServiceError(message, statusCode = 500, details = null) {
  const error = new Error(message);
  error.statusCode = statusCode;
  if (details) {
    error.details = details;
  }
  return error;
}

/**
 * Dispatches an HTTP request with timeout protection and X-API-Key authentication.
 */
async function onetFetch(endpoint, options = {}, { fetchFn = fetch, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  const effectiveFetch = mockFetchFn || fetchFn || fetch;
  const apiKey = config.onet?.apiKey;
  const baseUrl = config.onet?.baseUrl || "https://api-v2.onetcenter.org";

  if (!apiKey || typeof apiKey !== "string" || apiKey.trim().length === 0) {
    throw createServiceError(
      "O*NET API key is not configured on the server. Please check ONET_API_KEY.",
      500
    );
  }

  const url = endpoint.startsWith("http://") || endpoint.startsWith("https://")
    ? endpoint
    : `${baseUrl.replace(/\/+$/, "")}/${endpoint.replace(/^\/+/, "")}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const headers = {
    "X-API-Key": apiKey.trim(),
    Accept: "application/json",
    ...(options.headers || {})
  };

  try {
    const response = await effectiveFetch(url, {
      ...options,
      headers,
      signal: controller.signal
    });

    if (!response.ok) {
      let errorBody = null;
      try {
        errorBody = await response.json();
      } catch {
        // Body was not JSON
      }

      if (response.status === 401 || response.status === 403) {
        throw createServiceError(
          "Authentication failed with O*NET Web Services. Please verify the API key.",
          502,
          errorBody
        );
      }

      if (response.status === 422) {
        throw createServiceError(
          (errorBody && errorBody.error) || "Validation error from O*NET Web Services.",
          422,
          errorBody
        );
      }

      if (response.status === 429) {
        throw createServiceError(
          "O*NET Web Services rate limit exceeded. Please try again shortly.",
          503,
          errorBody
        );
      }

      if (response.status >= 500) {
        throw createServiceError(
          "O*NET Web Services is temporarily unavailable. Please try again later.",
          503,
          errorBody
        );
      }

      throw createServiceError(
        `O*NET Web Services returned error HTTP ${response.status}`,
        response.status,
        errorBody
      );
    }

    return await response.json();
  } catch (err) {
    if (err.statusCode) {
      throw err;
    }
    if (err.name === "AbortError") {
      throw createServiceError("Request to O*NET Web Services timed out.", 504);
    }
    throw createServiceError(
      `Failed to communicate with O*NET Web Services: ${err.message}`,
      503
    );
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Retrieves the complete set of 30 official Mini-IP questions.
 * Results are cached in memory for 24 hours.
 *
 * @param {Object} [options] Optional configuration (fetchFn, bypassCache)
 * @returns {Promise<{ total: number, answer_options: Array, questions: Array }>}
 */
export async function getMiniIpQuestions({ fetchFn = fetch, bypassCache = false } = {}) {
  const now = Date.now();
  if (
    !bypassCache &&
    questionsCache.data &&
    now - questionsCache.cachedAt < QUESTIONS_CACHE_TTL_MS
  ) {
    return questionsCache.data;
  }

  // Request all 30 questions directly using start=1&end=30 parameter
  const data = await onetFetch("/mnm/interestprofiler/questions_30?start=1&end=30", { method: "GET" }, { fetchFn });

  const rawQuestions = Array.isArray(data.question) ? data.question : [];
  const rawOptions = Array.isArray(data.answer_option) ? data.answer_option : [];

  if (rawQuestions.length !== 30) {
    // If start=1&end=30 did not return all 30, traverse pagination
    const allQuestionsMap = new Map();
    let currentData = data;
    let nextUrl = currentData.next;

    for (const q of rawQuestions) {
      if (q && typeof q.index === "number") {
        allQuestionsMap.set(q.index, q);
      }
    }

    while (nextUrl && allQuestionsMap.size < 30) {
      currentData = await onetFetch(nextUrl, { method: "GET" }, { fetchFn });
      const nextBatch = Array.isArray(currentData.question) ? currentData.question : [];
      for (const q of nextBatch) {
        if (q && typeof q.index === "number") {
          allQuestionsMap.set(q.index, q);
        }
      }
      nextUrl = currentData.next;
    }

    rawQuestions.length = 0;
    for (let i = 1; i <= 30; i++) {
      if (allQuestionsMap.has(i)) {
        rawQuestions.push(allQuestionsMap.get(i));
      }
    }
  }

  // Format and sanitize questions and answer options
  const sanitizedQuestions = rawQuestions.map((q) => ({
    index: q.index,
    area: q.area || null,
    text: q.text || ""
  }));

  const sanitizedOptions = rawOptions.map((opt) => ({
    value: opt.value,
    name: opt.name
  }));

  const result = {
    total: sanitizedQuestions.length,
    answer_options: sanitizedOptions,
    questions: sanitizedQuestions
  };

  questionsCache = {
    data: result,
    cachedAt: now
  };

  return result;
}

/**
 * Submits a 30-character answer string to the official O*NET results endpoint.
 *
 * @param {string} answerString 30-character string matching /^[12345]{30}$/
 * @param {Object} [options] Optional configuration (fetchFn)
 * @returns {Promise<{ scores: Array, resultMetadata: Object }>}
 */
export async function submitAnswersToOnet(answerString, { fetchFn = fetch } = {}) {
  if (typeof answerString !== "string" || !/^[12345]{30}$/.test(answerString)) {
    throw createServiceError(
      "Answer string must be exactly 30 characters consisting of digits 1-5.",
      400
    );
  }

  const endpoint = `/mnm/interestprofiler/results?answers=${encodeURIComponent(answerString)}`;
  const data = await onetFetch(endpoint, { method: "GET" }, { fetchFn });

  const rawResults = Array.isArray(data.result) ? data.result : [];
  if (rawResults.length !== 6) {
    throw createServiceError(
      "Unexpected scoring format received from O*NET Web Services. Expected 6 interest area results.",
      502,
      data
    );
  }

  const scores = rawResults.map((item) => ({
    code: String(item.code || "").trim(),
    title: String(item.title || "").trim(),
    description: String(item.description || "").trim(),
    score: Number(item.score)
  }));

  return {
    scores,
    resultMetadata: {
      careers_url: data.careers || null,
      retrieved_at: new Date().toISOString()
    }
  };
}
