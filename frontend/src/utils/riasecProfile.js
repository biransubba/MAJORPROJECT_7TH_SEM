/**
 * RIASEC Profile & Holland Code Derivation Utilities.
 * Handles Holland Code derivation, score sorting, tie identification,
 * and boundary tie detection in accordance with Task 6A.5.1 specifications.
 */

export const DIMENSION_LETTERS = {
  realistic: "R",
  investigative: "I",
  artistic: "A",
  social: "S",
  enterprising: "E",
  conventional: "C"
};

export const DIMENSION_ORDER = [
  "realistic",
  "investigative",
  "artistic",
  "social",
  "enterprising",
  "conventional"
];

/**
 * Analyzes RIASEC scores from O*NET to identify rankings, ties, and boundary conditions.
 *
 * @param {Array<{ code: string, title: string, score: number, description?: string }>} rawScores
 * @returns {Object} Comprehensive profile analysis
 */
export function analyzeRiasecScores(rawScores = []) {
  if (!Array.isArray(rawScores) || rawScores.length === 0) {
    return {
      sortedScores: [],
      hollandCode: "",
      hasBoundaryTie: false,
      hasInternalTie: false,
      boundaryTiedDimensions: [],
      tiedBoundaryScore: null,
      topTiedDimensions: [],
      allTiedScoreGroups: [],
      primaryDimensions: [],
      isAllTied: false
    };
  }

  // Normalize scores with letter and ensure numeric score
  const normalized = rawScores.map((item) => {
    const code = String(item.code || "").toLowerCase().trim();
    const letter = DIMENSION_LETTERS[code] || code.charAt(0).toUpperCase();
    return {
      ...item,
      code,
      title: item.title || code.charAt(0).toUpperCase() + code.slice(1),
      score: Number(item.score ?? 0),
      letter
    };
  });

  // Sort descending by score.
  // For stable tie presentation, preserve official RIASEC canonical order when scores are equal.
  const sorted = [...normalized].sort((a, b) => {
    if (b.score !== a.score) {
      return b.score - a.score;
    }
    const idxA = DIMENSION_ORDER.indexOf(a.code);
    const idxB = DIMENSION_ORDER.indexOf(b.code);
    return (idxA !== -1 ? idxA : 99) - (idxB !== -1 ? idxB : 99);
  });

  // Group by score to identify all ties
  const scoreGroupMap = new Map();
  for (const dim of sorted) {
    if (!scoreGroupMap.has(dim.score)) {
      scoreGroupMap.set(dim.score, []);
    }
    scoreGroupMap.get(dim.score).push(dim);
  }

  // Assign competition rank (e.g. 1, 1, 1, 1, 5, 5)
  let currentRank = 1;
  const scoredWithRanks = [];
  for (const [scoreVal, group] of scoreGroupMap.entries()) {
    const isTied = group.length > 1;
    for (const item of group) {
      scoredWithRanks.push({
        ...item,
        rank: currentRank,
        isTied,
        tieCount: group.length
      });
    }
    currentRank += group.length;
  }

  // Check if all 6 dimensions have identical scores
  const isAllTied = scoreGroupMap.size === 1 && sorted.length === 6;

  // Check boundary tie at position 3 vs position 4
  // Position indices: 0 = #1, 1 = #2, 2 = #3 (3rd position), 3 = #4 (4th position)
  const thirdScore = sorted[2]?.score;
  const fourthScore = sorted[3]?.score;
  const hasBoundaryTie = sorted.length >= 4 && thirdScore !== undefined && thirdScore === fourthScore;

  // Dimensions involved in boundary tie
  const boundaryTiedDimensions = hasBoundaryTie
    ? sorted.filter((d) => d.score === thirdScore)
    : [];

  // Dimensions strictly above the boundary cutoff
  const strictlyAboveBoundary = hasBoundaryTie
    ? sorted.filter((d) => d.score > thirdScore)
    : sorted.slice(0, 3);

  // Top tied dimensions (all dimensions sharing the maximum score)
  const maxScore = sorted[0]?.score ?? 0;
  const topTiedDimensions = sorted.filter((d) => d.score === maxScore);

  // Check internal tie among top 3 (even if boundary is unaffected)
  const topThreeScores = sorted.slice(0, 3).map((d) => d.score);
  const hasInternalTie =
    topThreeScores.length >= 2 &&
    (topThreeScores[0] === topThreeScores[1] || topThreeScores[1] === topThreeScores[2]);

  // Derive 3-letter Holland Code
  // When there is a boundary tie, this code represents a simplified summary
  const hollandCode = sorted.slice(0, 3).map((d) => d.letter).join("");

  return {
    sortedScores: scoredWithRanks,
    hollandCode,
    hasBoundaryTie,
    hasInternalTie,
    isAllTied,
    boundaryTiedDimensions,
    tiedBoundaryScore: hasBoundaryTie ? thirdScore : null,
    strictlyAboveBoundary,
    topTiedDimensions,
    maxScore,
    scoreGroups: Array.from(scoreGroupMap.entries()).map(([score, dims]) => ({
      score,
      dimensions: dims
    }))
  };
}
