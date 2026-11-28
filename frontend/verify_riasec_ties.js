import assert from "node:assert/strict";
import { analyzeRiasecScores } from "./src/utils/riasecProfile.js";

console.log("=== Task 6A.5.1: Holland Code Tie Handling Comprehensive Verification ===\n");

// ---------------------------------------------------------------------------
// TEST 1: NO TIES
// ---------------------------------------------------------------------------
console.log("1. Testing Scenario 1: Clean score distribution with NO TIES...");
const noTiesScores = [
  { code: "realistic", title: "Realistic", score: 26 },
  { code: "investigative", title: "Investigative", score: 22 },
  { code: "artistic", title: "Artistic", score: 18 },
  { code: "social", title: "Social", score: 14 },
  { code: "enterprising", title: "Enterprising", score: 10 },
  { code: "conventional", title: "Conventional", score: 6 }
];

const res1 = analyzeRiasecScores(noTiesScores);
assert.equal(res1.hasBoundaryTie, false, "Should NOT have boundary tie");
assert.equal(res1.hasInternalTie, false, "Should NOT have internal tie");
assert.equal(res1.isAllTied, false, "Should NOT be all tied");
assert.equal(res1.hollandCode, "RIA", "Holland code should be RIA");
assert.equal(res1.topTiedDimensions.length, 1, "Only 1 dimension at top");
assert.equal(res1.topTiedDimensions[0].code, "realistic");
assert.deepEqual(
  res1.sortedScores.map((s) => s.rank),
  [1, 2, 3, 4, 5, 6],
  "Ranks should be 1 to 6 without ties"
);
console.log("   ✓ Scenario 1 passed: Clean hierarchy without ties handled correctly.\n");

// ---------------------------------------------------------------------------
// TEST 2: TIE AMONG THE TOP THREE (Boundary unaffected)
// ---------------------------------------------------------------------------
console.log("2. Testing Scenario 2: Tie among the top three (boundary unaffected)...");

// Case 2A: Tie for 1st place (1st and 2nd tied, 3rd strictly greater than 4th)
const topTwoTied = [
  { code: "realistic", title: "Realistic", score: 24 },
  { code: "investigative", title: "Investigative", score: 24 },
  { code: "artistic", title: "Artistic", score: 18 },
  { code: "social", title: "Social", score: 12 },
  { code: "enterprising", title: "Enterprising", score: 8 },
  { code: "conventional", title: "Conventional", score: 4 }
];

const res2A = analyzeRiasecScores(topTwoTied);
assert.equal(res2A.hasBoundaryTie, false, "3rd (18) > 4th (12), boundary tie must be false");
assert.equal(res2A.hasInternalTie, true, "1st and 2nd share score 24, internal tie must be true");
assert.equal(res2A.topTiedDimensions.length, 2, "Top tied dimensions should contain Realistic and Investigative");
assert.equal(res2A.hollandCode, "RIA");
assert.equal(res2A.sortedScores[0].rank, 1);
assert.equal(res2A.sortedScores[0].isTied, true);
assert.equal(res2A.sortedScores[1].rank, 1);
assert.equal(res2A.sortedScores[1].isTied, true);
assert.equal(res2A.sortedScores[2].rank, 3);
assert.equal(res2A.sortedScores[2].isTied, false);
assert.equal(res2A.sortedScores[3].rank, 4);

// Case 2B: All top 3 tied at 20, 4th is strictly lower (14)
const topThreeTied = [
  { code: "realistic", title: "Realistic", score: 20 },
  { code: "investigative", title: "Investigative", score: 20 },
  { code: "artistic", title: "Artistic", score: 20 },
  { code: "social", title: "Social", score: 14 },
  { code: "enterprising", title: "Enterprising", score: 10 },
  { code: "conventional", title: "Conventional", score: 5 }
];

const res2B = analyzeRiasecScores(topThreeTied);
assert.equal(res2B.hasBoundaryTie, false, "3rd (20) > 4th (14), boundary tie must be false");
assert.equal(res2B.hasInternalTie, true);
assert.equal(res2B.topTiedDimensions.length, 3);
assert.equal(res2B.hollandCode, "RIA");
assert.equal(res2B.sortedScores[0].rank, 1);
assert.equal(res2B.sortedScores[1].rank, 1);
assert.equal(res2B.sortedScores[2].rank, 1);
assert.equal(res2B.sortedScores[3].rank, 4);
console.log("   ✓ Scenario 2 passed: Internal ties among top three properly identified without false boundary alarms.\n");

// ---------------------------------------------------------------------------
// TEST 3: TIE AT THE THIRD-POSITION BOUNDARY
// ---------------------------------------------------------------------------
console.log("3. Testing Scenario 3: Tie at the third-position boundary...");

// Case 3A: User's exact test case (R:11, I:11, A:11, C:11, S:8, E:8)
const userTestCase = [
  { code: "realistic", title: "Realistic", score: 11 },
  { code: "investigative", title: "Investigative", score: 11 },
  { code: "artistic", title: "Artistic", score: 11 },
  { code: "social", title: "Social", score: 8 },
  { code: "enterprising", title: "Enterprising", score: 8 },
  { code: "conventional", title: "Conventional", score: 11 }
];

const res3A = analyzeRiasecScores(userTestCase);
assert.equal(res3A.hasBoundaryTie, true, "Must detect boundary tie (3rd score 11 == 4th score 11)");
assert.equal(res3A.tiedBoundaryScore, 11);
assert.equal(res3A.boundaryTiedDimensions.length, 4, "Must identify all 4 dimensions tied at 11");
assert.deepEqual(
  res3A.boundaryTiedDimensions.map((d) => d.code).sort(),
  ["artistic", "conventional", "investigative", "realistic"].sort()
);
assert.equal(res3A.topTiedDimensions.length, 4, "All 4 dimensions share the highest score 11");
assert.equal(res3A.hollandCode, "RIA", "Three-letter code is a simplified summary");

// Check ranks for Case 3A: all 4 top dimensions must be Rank 1 (Tied), remaining 2 are Rank 5 (Tied)
for (let i = 0; i < 4; i++) {
  assert.equal(res3A.sortedScores[i].rank, 1, `Dimension at index ${i} must have rank 1`);
  assert.equal(res3A.sortedScores[i].isTied, true);
}
assert.equal(res3A.sortedScores[4].rank, 5);
assert.equal(res3A.sortedScores[5].rank, 5);

// Case 3B: Boundary tie between 3rd and 4th place (1st: 24, 2nd: 20, 3rd: 15, 4th: 15)
const boundaryPairTied = [
  { code: "realistic", title: "Realistic", score: 24 },
  { code: "investigative", title: "Investigative", score: 20 },
  { code: "artistic", title: "Artistic", score: 15 },
  { code: "social", title: "Social", score: 15 },
  { code: "enterprising", title: "Enterprising", score: 10 },
  { code: "conventional", title: "Conventional", score: 5 }
];

const res3B = analyzeRiasecScores(boundaryPairTied);
assert.equal(res3B.hasBoundaryTie, true);
assert.equal(res3B.tiedBoundaryScore, 15);
assert.equal(res3B.strictlyAboveBoundary.length, 2, "Realistic (24) and Investigative (20) are strictly above");
assert.equal(res3B.boundaryTiedDimensions.length, 2, "Artistic (15) and Social (15) are tied at boundary");
assert.equal(res3B.hollandCode, "RIA");
assert.equal(res3B.sortedScores[0].rank, 1);
assert.equal(res3B.sortedScores[1].rank, 2);
assert.equal(res3B.sortedScores[2].rank, 3);
assert.equal(res3B.sortedScores[2].isTied, true);
assert.equal(res3B.sortedScores[3].rank, 3);
assert.equal(res3B.sortedScores[3].isTied, true);
assert.equal(res3B.sortedScores[4].rank, 5);
console.log("   ✓ Scenario 3 passed: Boundary ties accurately detected, tied boundary dimensions isolated, and simplified summary confirmed.\n");

// ---------------------------------------------------------------------------
// TEST 4: MULTIPLE DIMENSIONS WITH IDENTICAL SCORES
// ---------------------------------------------------------------------------
console.log("4. Testing Scenario 4: Multiple dimensions with identical scores...");

// Case 4A: ALL SIX dimensions have identical scores
const allSixTied = [
  { code: "realistic", title: "Realistic", score: 10 },
  { code: "investigative", title: "Investigative", score: 10 },
  { code: "artistic", title: "Artistic", score: 10 },
  { code: "social", title: "Social", score: 10 },
  { code: "enterprising", title: "Enterprising", score: 10 },
  { code: "conventional", title: "Conventional", score: 10 }
];

const res4A = analyzeRiasecScores(allSixTied);
assert.equal(res4A.isAllTied, true, "Must detect that all 6 dimensions are tied");
assert.equal(res4A.hasBoundaryTie, true, "Boundary tie is true when all 6 are tied");
assert.equal(res4A.tiedBoundaryScore, 10);
assert.equal(res4A.topTiedDimensions.length, 6, "All 6 dimensions are top tied");
assert.equal(res4A.boundaryTiedDimensions.length, 6, "All 6 dimensions are in boundary tie group");
assert.equal(res4A.hollandCode, "RIA");
for (const dim of res4A.sortedScores) {
  assert.equal(dim.rank, 1, "Every dimension must have rank 1 in full tie");
  assert.equal(dim.isTied, true);
}

// Case 4B: Five dimensions tied (1st is 25, remaining 5 are all 12)
const fiveTied = [
  { code: "realistic", title: "Realistic", score: 25 },
  { code: "investigative", title: "Investigative", score: 12 },
  { code: "artistic", title: "Artistic", score: 12 },
  { code: "social", title: "Social", score: 12 },
  { code: "enterprising", title: "Enterprising", score: 12 },
  { code: "conventional", title: "Conventional", score: 12 }
];

const res4B = analyzeRiasecScores(fiveTied);
assert.equal(res4B.isAllTied, false);
assert.equal(res4B.hasBoundaryTie, true);
assert.equal(res4B.tiedBoundaryScore, 12);
assert.equal(res4B.strictlyAboveBoundary.length, 1);
assert.equal(res4B.boundaryTiedDimensions.length, 5);
assert.equal(res4B.sortedScores[0].rank, 1);
assert.equal(res4B.sortedScores[0].isTied, false);
for (let i = 1; i <= 5; i++) {
  assert.equal(res4B.sortedScores[i].rank, 2);
  assert.equal(res4B.sortedScores[i].isTied, true);
}
console.log("   ✓ Scenario 4 passed: Full profile ties and 5-way identical score distributions handled cleanly.\n");

console.log("===============================================================");
console.log("  ALL RIASEC HOLLAND CODE TIE-HANDLING TESTS PASSED (4/4)!     ");
console.log("===============================================================\n");
