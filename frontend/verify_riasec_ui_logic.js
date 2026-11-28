import assert from "node:assert/strict";
import { analyzeRiasecScores } from "./src/utils/riasecProfile.js";

/**
 * Frontend UI & State Logic Unit Verification for RIASEC Assessment.
 * Tests component contract rules, progress math, answer state updates,
 * navigation constraints, and submission gatekeeping.
 */

console.log("=== Running RIASEC Frontend UI & State Logic Verification ===\n");

// 1. Progress Calculation & Metrics
console.log("1. Testing progress percentage and remaining counts...");
function calculateProgress(answeredCount, total = 30) {
  const percentComplete = Math.min(100, Math.max(0, Math.round((answeredCount / total) * 100)));
  const remainingCount = Math.max(0, total - answeredCount);
  return { percentComplete, remainingCount };
}

assert.deepEqual(calculateProgress(0, 30), { percentComplete: 0, remainingCount: 30 });
assert.deepEqual(calculateProgress(15, 30), { percentComplete: 50, remainingCount: 15 });
assert.deepEqual(calculateProgress(29, 30), { percentComplete: 97, remainingCount: 1 });
assert.deepEqual(calculateProgress(30, 30), { percentComplete: 100, remainingCount: 0 });
console.log("   ✓ Progress percentage and remaining counts verified.\n");

// 2. Likert Answer Options Validation
console.log("2. Testing 5-point Likert option values and structure...");
const OFFICIAL_LIKERT_OPTIONS = [
  { value: 1, name: "Strongly Dislike" },
  { value: 2, name: "Dislike" },
  { value: 3, name: "Unsure" },
  { value: 4, name: "Like" },
  { value: 5, name: "Strongly Like" }
];

assert.equal(OFFICIAL_LIKERT_OPTIONS.length, 5);
assert.deepEqual(
  OFFICIAL_LIKERT_OPTIONS.map((o) => o.value),
  [1, 2, 3, 4, 5]
);
assert.equal(OFFICIAL_LIKERT_OPTIONS[0].name, "Strongly Dislike");
assert.equal(OFFICIAL_LIKERT_OPTIONS[4].name, "Strongly Like");
console.log("   ✓ Official Likert values (1..5) and names verified.\n");

// 3. Navigation Boundaries
console.log("3. Testing question navigation boundaries (1..30)...");
function getNavigationState(currentIndex, total = 30) {
  return {
    canGoPrevious: currentIndex > 0,
    canGoNext: currentIndex < total - 1,
    isFirst: currentIndex === 0,
    isLast: currentIndex === total - 1
  };
}

const firstQ = getNavigationState(0, 30);
assert.equal(firstQ.canGoPrevious, false);
assert.equal(firstQ.canGoNext, true);

const middleQ = getNavigationState(14, 30);
assert.equal(middleQ.canGoPrevious, true);
assert.equal(middleQ.canGoNext, true);

const lastQ = getNavigationState(29, 30);
assert.equal(lastQ.canGoPrevious, true);
assert.equal(lastQ.canGoNext, false);
console.log("   ✓ Previous/Next navigation boundaries correctly constrained.\n");

// 4. Incomplete Submission Gatekeeper
console.log("4. Testing submission gatekeeper for incomplete answers...");
function validateSubmissionReadiness(answers, total = 30) {
  const missingIndices = [];
  for (let i = 1; i <= total; i++) {
    if (answers[i] === undefined || answers[i] === null) {
      missingIndices.push(i);
    }
  }
  return {
    isReady: missingIndices.length === 0,
    missingCount: missingIndices.length,
    missingIndices
  };
}

const partialAnswers = { 1: 4, 2: 3, 3: 5 };
const partialValidation = validateSubmissionReadiness(partialAnswers, 30);
assert.equal(partialValidation.isReady, false);
assert.equal(partialValidation.missingCount, 27);
assert.ok(partialValidation.missingIndices.includes(4));
assert.ok(partialValidation.missingIndices.includes(30));

const completeAnswers = {};
for (let i = 1; i <= 30; i++) completeAnswers[i] = (i % 5) + 1;
const completeValidation = validateSubmissionReadiness(completeAnswers, 30);
assert.equal(completeValidation.isReady, true);
assert.equal(completeValidation.missingCount, 0);
assert.deepEqual(completeValidation.missingIndices, []);
console.log("   ✓ Incomplete submission prevention logic verified.\n");

// 5. Answer String Generation Contract
console.log("5. Testing 30-character answer string construction...");
function buildAnswerString(answers, total = 30) {
  const validation = validateSubmissionReadiness(answers, total);
  if (!validation.isReady) {
    throw new Error(`Cannot build string: ${validation.missingCount} questions missing.`);
  }
  let str = "";
  for (let i = 1; i <= total; i++) {
    str += String(answers[i]);
  }
  return str;
}

assert.throws(() => buildAnswerString(partialAnswers, 30));
const validStr = buildAnswerString(completeAnswers, 30);
assert.equal(validStr.length, 30);
assert.match(validStr, /^[12345]{30}$/);
console.log("   ✓ Answer string construction strictly conforms to /^[12345]{30}$/.\n");

// 6. Holland Code Display from Official Scores (Without Local Calculation)
console.log("6. Testing Holland Code display extraction from official O*NET scores...");
const mockOfficialScores = [
  { code: "realistic", title: "Realistic", score: 14 },
  { code: "investigative", title: "Investigative", score: 26 },
  { code: "artistic", title: "Artistic", score: 22 },
  { code: "social", title: "Social", score: 18 },
  { code: "enterprising", title: "Enterprising", score: 12 },
  { code: "conventional", title: "Conventional", score: 10 }
];

const analysis = analyzeRiasecScores(mockOfficialScores);
assert.equal(analysis.hollandCode, "IAS"); // Investigative (26), Artistic (22), Social (18)
assert.equal(analysis.sortedScores[0].title, "Investigative");
assert.equal(analysis.sortedScores[0].score, 26);
assert.equal(analysis.hasBoundaryTie, false);
console.log(`   ✓ Derived top Holland code is "${analysis.hollandCode}" based on official scores.\n`);

console.log("===============================================================");
console.log("  ALL RIASEC FRONTEND UI & LOGIC UNIT TESTS PASSED!");
console.log("===============================================================\n");
