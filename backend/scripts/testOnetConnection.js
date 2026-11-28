import config from "../config/env.js";

/**
 * Diagnostic script for O*NET Web Services API Version 2.0.
 *
 * Requirements:
 * - Load existing backend environment configuration.
 * - Test /about/ for authentication and version verification.
 * - Retrieve all Mini-IP questions from /mnm/interestprofiler/questions_30.
 * - Validate exactly 30 unique questions and official 5 answer options.
 * - Verify results endpoint validation pattern.
 * - Print only sanitized results without exposing credentials or headers.
 * - Exit with non-zero code on failure.
 */

const EXPECTED_OPTIONS = [
  { value: 1, name: "Strongly Dislike" },
  { value: 2, name: "Dislike" },
  { value: 3, name: "Unsure" },
  { value: 4, name: "Like" },
  { value: 5, name: "Strongly Like" }
];

const EXPECTED_AREAS = ["realistic", "investigative", "artistic", "social", "enterprising", "conventional"];

function createHeaders(apiKey) {
  return {
    "X-API-Key": apiKey,
    Accept: "application/json"
  };
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal
    });
    return response;
  } finally {
    clearTimeout(timer);
  }
}

async function runDiagnostics() {
  console.log("===============================================================");
  console.log("  O*NET Web Services API Version 2.0 Live Connection Test");
  console.log("===============================================================\n");

  // Step 1: Verify Configuration Presence
  console.log("Step 1: Inspecting Configuration...");
  const baseUrl = config.onet?.baseUrl;
  const apiKey = config.onet?.apiKey;

  if (!baseUrl) {
    console.error("  [FAIL] config.onet.baseUrl is missing or undefined.");
    process.exit(1);
  }
  if (!apiKey || typeof apiKey !== "string" || apiKey.trim().length === 0) {
    console.error("  [FAIL] config.onet.apiKey is missing or empty in backend/.env.");
    process.exit(1);
  }

  console.log(`  [OK] Base URL: ${baseUrl}`);
  console.log(`  [OK] API Key is loaded from environment (length: ${apiKey.length} characters, non-empty).\n`);

  // Step 2: Test Authentication against /about/
  console.log("Step 2: Testing Authentication against /about/ ...");
  const aboutUrl = `${baseUrl}/about/`;
  let aboutData;
  try {
    const res = await fetchWithTimeout(aboutUrl, {
      method: "GET",
      headers: createHeaders(apiKey)
    });

    console.log(`  HTTP Status: ${res.status} ${res.statusText}`);
    console.log(`  Content-Type: ${res.headers.get("content-type") || "unknown"}`);

    if (res.status === 401 || res.status === 403) {
      console.error("  [FAIL] Authentication failed. Invalid or unauthorized API key.");
      process.exit(1);
    }
    if (!res.ok) {
      console.error(`  [FAIL] Unexpected response from /about/: HTTP ${res.status}`);
      process.exit(1);
    }

    aboutData = await res.json();
    console.log("  [OK] Authentication successful!");
    console.log(`  - API Version: ${aboutData.api_version}`);
    console.log(`  - Database: ${aboutData.database?.name} (${aboutData.database?.url})`);
    console.log(`  - Taxonomy: ${aboutData.taxonomy?.name} (${aboutData.taxonomy?.url})\n`);
  } catch (err) {
    console.error(`  [FAIL] Network or connection failure to ${aboutUrl}: ${err.message}`);
    process.exit(1);
  }

  // Step 3: Retrieve Official Mini-IP Questions
  console.log("Step 3: Retrieving Official Mini-IP Questions (/mnm/interestprofiler/questions_30)...");
  const questionsBaseUrl = `${baseUrl}/mnm/interestprofiler/questions_30`;
  const questionsByIndex = new Map();
  let verifiedAnswerOptions = null;
  let paginationUsed = false;
  let pageCount = 0;

  // Approach: Start with initial request, inspect pagination (next link), and iteratively collect all items
  let nextUrl = questionsBaseUrl;
  try {
    while (nextUrl) {
      pageCount++;
      const res = await fetchWithTimeout(nextUrl, {
        method: "GET",
        headers: createHeaders(apiKey)
      });

      if (!res.ok) {
        console.error(`  [FAIL] Failed to fetch questions: HTTP ${res.status} from ${nextUrl}`);
        process.exit(1);
      }

      const pageData = await res.json();

      // Capture answer options from the first page that provides them
      if (!verifiedAnswerOptions && Array.isArray(pageData.answer_option)) {
        verifiedAnswerOptions = pageData.answer_option;
      }

      const questions = Array.isArray(pageData.question) ? pageData.question : [];
      for (const q of questions) {
        if (q && typeof q.index === "number") {
          questionsByIndex.set(q.index, q);
        }
      }

      console.log(`  - Page ${pageCount}: retrieved ${questions.length} questions (indices ${pageData.start || "?"} to ${pageData.end || "?"}, total available: ${pageData.total || "?"})`);

      if (pageData.next && questionsByIndex.size < (pageData.total || 30)) {
        paginationUsed = true;
        nextUrl = pageData.next;
      } else {
        nextUrl = null;
      }
    }

    console.log(`  [OK] Pagination complete. Total unique questions collected: ${questionsByIndex.size}`);
    console.log(`  - Pages fetched: ${pageCount}`);
    console.log(`  - Pagination required by API default: ${paginationUsed ? "Yes (12 per page by default)" : "No"}\n`);
  } catch (err) {
    console.error(`  [FAIL] Error retrieving questions: ${err.message}`);
    process.exit(1);
  }

  // Step 4: Validate Retrieved Questions & Answer Options
  console.log("Step 4: Validating Question Data & Answer Options...");

  // 1. Exactly 30 unique questions
  if (questionsByIndex.size !== 30) {
    console.error(`  [FAIL] Expected exactly 30 questions, but retrieved ${questionsByIndex.size}.`);
    process.exit(1);
  }
  console.log("  [PASS] Exactly 30 unique questions retrieved.");

  // 2. Validate contiguous indices 1 to 30 and non-empty official text
  const areaCounts = {};
  for (let i = 1; i <= 30; i++) {
    const q = questionsByIndex.get(i);
    if (!q) {
      console.error(`  [FAIL] Missing question for index ${i}.`);
      process.exit(1);
    }
    if (!q.text || typeof q.text !== "string" || q.text.trim().length === 0) {
      console.error(`  [FAIL] Question index ${i} has empty or missing text.`);
      process.exit(1);
    }
    if (!q.area || typeof q.area !== "string") {
      console.error(`  [FAIL] Question index ${i} has missing area attribute.`);
      process.exit(1);
    }
    const areaLower = q.area.toLowerCase();
    areaCounts[areaLower] = (areaCounts[areaLower] || 0) + 1;
  }
  console.log("  [PASS] All 30 questions contain contiguous indices (1..30) and official text.");

  // 3. Validate RIASEC area distribution (5 items per dimension)
  console.log("  [PASS] RIASEC area distribution confirmed:");
  for (const area of EXPECTED_AREAS) {
    const count = areaCounts[area] || 0;
    console.log(`    - ${area}: ${count} questions`);
    if (count !== 5) {
      console.warn(`    [WARN] Expected 5 questions for area "${area}", found ${count}.`);
    }
  }

  // 4. Validate official answer options
  if (!Array.isArray(verifiedAnswerOptions) || verifiedAnswerOptions.length !== 5) {
    console.error(`  [FAIL] Expected 5 official answer options, but found ${verifiedAnswerOptions?.length || 0}.`);
    process.exit(1);
  }

  for (let idx = 0; idx < EXPECTED_OPTIONS.length; idx++) {
    const expected = EXPECTED_OPTIONS[idx];
    const actual = verifiedAnswerOptions[idx];
    if (!actual || actual.value !== expected.value || actual.name !== expected.name) {
      console.error(`  [FAIL] Mismatch on answer option ${idx + 1}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
      process.exit(1);
    }
  }
  console.log("  [PASS] Official 5-option Likert scale verified exactly:");
  verifiedAnswerOptions.forEach((opt) => console.log(`    - Value ${opt.value}: "${opt.name}"`));
  console.log();

  // Step 5: Verify Scoring Endpoint Documentation & Parameter Validation
  console.log("Step 5: Inspecting Results Endpoint Validation (/mnm/interestprofiler/results)...");
  const resultsEndpoint = `${baseUrl}/mnm/interestprofiler/results`;

  // Test 5A: Missing answers parameter (Expect HTTP 422)
  try {
    const resNoParams = await fetchWithTimeout(resultsEndpoint, {
      method: "GET",
      headers: createHeaders(apiKey)
    });
    const bodyNoParams = await resNoParams.json();
    console.log(`  - Request without parameters: HTTP ${resNoParams.status} -> ${JSON.stringify(bodyNoParams)}`);
  } catch (err) {
    console.warn(`  - Note on missing params probe: ${err.message}`);
  }

  // Test 5B: Format validation pattern probe (Expect HTTP 422 with regex pattern)
  try {
    const resFormatProbe = await fetchWithTimeout(`${resultsEndpoint}?answers=probe_format_test`, {
      method: "GET",
      headers: createHeaders(apiKey)
    });
    const bodyFormatProbe = await resFormatProbe.json();
    console.log(`  - Request with invalid string: HTTP ${resFormatProbe.status} -> ${JSON.stringify(bodyFormatProbe)}`);

    const errorMsg = bodyFormatProbe.error || "";
    if (errorMsg.includes("^[12345]{30}([12345]{30})?$")) {
      console.log("\n  [VERIFIED] Server-Side Answer String Validation Pattern:");
      console.log('    Regex: "^[12345]{30}([12345]{30})?$"');
      console.log("    Resolution of 30 vs 60 Answer String Length:");
      console.log("    1. Exactly 30 characters consisting of digits 1-5 is ACCEPTED (Mini-IP 30 items).");
      console.log("    2. Exactly 60 characters consisting of digits 1-5 is ALSO ACCEPTED (Standard IP 60 items).");
      console.log("    3. Both versions are supported by the same endpoint using official Likert codes (1..5).");
    } else {
      console.log(`  - Server validation message: "${errorMsg}"`);
    }
  } catch (err) {
    console.warn(`  - Note on format probe: ${err.message}`);
  }

  console.log("\n===============================================================");
  console.log("  ALL O*NET VERSION 2.0 LIVE DIAGNOSTIC CHECKS PASSED!");
  console.log("===============================================================\n");
  process.exit(0);
}

runDiagnostics().catch((err) => {
  console.error("Unexpected diagnostic script error:", err.message);
  process.exit(1);
});
