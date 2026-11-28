const DEFAULT_API_BASE_URL = "http://localhost:5000/api";
const DEFAULT_TIMEOUT_MS = 10000;
const AUTH_TOKEN_KEY = "careerpath_auth_token";

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || DEFAULT_API_BASE_URL
).replace(/\/+$/, "");

let unauthorizedHandler = null;

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = typeof handler === "function" ? handler : null;
}

export function getAuthToken() {
  try {
    return window.localStorage.getItem(AUTH_TOKEN_KEY) || "";
  } catch {
    return "";
  }
}

export function setAuthToken(token) {
  try {
    if (token) {
      window.localStorage.setItem(AUTH_TOKEN_KEY, token);
    } else {
      window.localStorage.removeItem(AUTH_TOKEN_KEY);
    }
  } catch {
    // Ignore storage access errors in restricted environments
  }
}

export function clearAuthToken() {
  setAuthToken("");
}

/**
 * Standardized API error wrapper for HTTP and network failures.
 */
export class ApiError extends Error {
  constructor(message, { status = 0, details = null, isNetworkError = false, isAborted = false } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
    this.isNetworkError = isNetworkError;
    this.isAborted = isAborted;
  }
}

function buildUrl(endpoint) {
  const normalizedEndpoint = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
  return `${API_BASE_URL}${normalizedEndpoint}`;
}

async function parseResponseBody(response) {
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    try {
      return await response.json();
    } catch {
      return null;
    }
  }
  const text = await response.text();
  return text || null;
}

/**
 * Reusable Fetch wrapper configured for backend API requests with optional Bearer JWT auth.
 */
export async function apiRequest(endpoint, options = {}) {
  const {
    method = "GET",
    body,
    headers = {},
    timeoutMs = DEFAULT_TIMEOUT_MS,
    signal: externalSignal,
    auth = true
  } = options;

  const controller = new AbortController();
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  const token = auth ? getAuthToken() : "";
  const requestHeaders = {
    Accept: "application/json",
    ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...headers
  };

  try {
    const response = await fetch(buildUrl(endpoint), {
      method,
      headers: requestHeaders,
      credentials: "include",
      signal: controller.signal,
      ...(body !== undefined ? { body: typeof body === "string" ? body : JSON.stringify(body) } : {})
    });

    const data = await parseResponseBody(response);

    if (!response.ok) {
      if (response.status === 401 && auth && unauthorizedHandler) {
        unauthorizedHandler();
      }
      const errorMessage =
        (data && typeof data === "object" && data.message) ||
        `Request failed with status ${response.status}`;
      throw new ApiError(errorMessage, {
        status: response.status,
        details: data
      });
    }

    return data;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    if (error?.name === "AbortError") {
      throw new ApiError(timedOut ? "Request timed out." : "Request was cancelled.", {
        isNetworkError: true,
        isAborted: !timedOut
      });
    }

    throw new ApiError(error?.message || "Unable to reach backend service.", {
      isNetworkError: true
    });
  } finally {
    clearTimeout(timeoutId);
    if (externalSignal) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }
}

export const apiClient = {
  get: (endpoint, options) => apiRequest(endpoint, { ...options, method: "GET" }),
  post: (endpoint, body, options) => apiRequest(endpoint, { ...options, method: "POST", body }),
  put: (endpoint, body, options) => apiRequest(endpoint, { ...options, method: "PUT", body }),
  patch: (endpoint, body, options) => apiRequest(endpoint, { ...options, method: "PATCH", body }),
  delete: (endpoint, options) => apiRequest(endpoint, { ...options, method: "DELETE" })
};
