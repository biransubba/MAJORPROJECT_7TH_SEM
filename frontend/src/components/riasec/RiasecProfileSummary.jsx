import {
  AlertTriangle,
  Award,
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  History,
  RotateCcw,
  Sparkles
} from "lucide-react";
import { Link } from "react-router-dom";
import { analyzeRiasecScores } from "../../utils/riasecProfile";

/**
 * Top-level profile summary for RIASEC assessment results.
 * Displays the 3-letter Holland Code, handles boundary ties gracefully,
 * renders dominant interest badges, and provides history and retake controls.
 */
export default function RiasecProfileSummary({
  assessment,
  history = [],
  onSelectAssessment,
  onRetake,
  onBackToOverview
}) {
  const scores = assessment?.scores || [];
  const analysis = analyzeRiasecScores(scores);

  const hollandCode = assessment?.hollandCode || analysis.hollandCode;

  const completedDate = assessment?.completedAt
    ? new Date(assessment.completedAt).toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric"
      })
    : "Recently completed";

  // Filter completed assessments from history
  const completedHistory = (Array.isArray(history) ? history : []).filter(
    (a) => a.status === "completed"
  );

  // Determine top dimensions to highlight in summary
  // If there's a tie at the boundary, display all tied dimensions that share the top ranks
  const highlightedDimensions = analysis.hasBoundaryTie
    ? [...analysis.strictlyAboveBoundary, ...analysis.boundaryTiedDimensions]
    : analysis.sortedScores.slice(0, 3);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-7">
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
        {/* Left: Code, Title, and Explanation */}
        <div className="space-y-4 max-w-3xl">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
              <Sparkles className="h-3 w-3" />
              Official O*NET Mini-IP Assessment
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-600">
              <Calendar className="h-3 w-3 text-slate-400" />
              {completedDate}
            </span>
            {analysis.hasBoundaryTie && (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                <AlertTriangle className="h-3 w-3 text-amber-600" />
                Score Tie at Boundary
              </span>
            )}
          </div>

          <div>
            <div className="flex flex-wrap items-baseline gap-3">
              <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
                Holland Code:{" "}
                <span className="text-blue-700 font-black tracking-wider">
                  {hollandCode || "—"}
                </span>
              </h1>
              {analysis.hasBoundaryTie && (
                <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">
                  Simplified Summary
                </span>
              )}
            </div>

            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Your Holland Code summarizes your primary vocational personality based on Dr. John Holland’s RIASEC framework.
              {analysis.hasBoundaryTie
                ? " Because your scores include tied values at the selection boundary, this three-letter code serves as a simplified summary representing an equally matched set of top interests."
                : " The first letter represents your strongest interest orientation, followed by your second and third supporting preferences."}
            </p>
          </div>

          {/* Selection Boundary Tie Notice */}
          {analysis.hasBoundaryTie && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-4 text-xs text-amber-900">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                <div className="space-y-1">
                  <h4 className="font-bold text-amber-950">
                    Tie Notice: Boundary Affects 3-Letter Cutoff
                  </h4>
                  <p className="leading-relaxed">
                    {analysis.isAllTied ? (
                      `All six vocational dimensions received an identical score of ${analysis.tiedBoundaryScore} points. Your profile reflects equally balanced interest across all domains, and the three-letter code is a simplified summary.`
                    ) : (
                      <>
                        Dimensions sharing <strong>{analysis.tiedBoundaryScore} points</strong> extend across the 3rd-position boundary:{" "}
                        <span className="font-semibold text-amber-950">
                          {analysis.boundaryTiedDimensions.map((d) => `${d.title} (${d.letter})`).join(", ")}
                        </span>
                        . All tied dimensions reflect equally strong interest alignment, and the code{" "}
                        <strong>{hollandCode}</strong> is a simplified summary rather than an absolute hierarchical ranking.
                      </>
                    )}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Strongest Dimension Badges */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              {analysis.hasBoundaryTie ? "Tied Top Themes:" : "Dominant Themes:"}
            </span>
            {highlightedDimensions.map((dim) => {
              const rankLabel = dim.isTied ? `Rank #${dim.rank} (Tied)` : `Rank #${dim.rank}`;

              return (
                <div
                  key={dim.code}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-800"
                >
                  <span className="flex h-5 w-5 items-center justify-center rounded bg-blue-600 text-[10px] font-bold text-white">
                    {dim.letter}
                  </span>
                  <span className="font-semibold">{dim.title}</span>
                  <span className="text-[10px] text-slate-500">
                    ({dim.score} pts • {rankLabel})
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Actions & History Switcher */}
        <div className="flex flex-col gap-3 sm:flex-row lg:flex-col lg:items-end shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            {onBackToOverview && (
              <button
                type="button"
                onClick={onBackToOverview}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50 transition"
              >
                ← Overview Hub
              </button>
            )}
            <button
              type="button"
              onClick={onRetake}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50 transition"
            >
              <RotateCcw className="h-3.5 w-3.5 text-slate-500" />
              Retake Assessment
            </button>
            <Link
              to="/career-recommendations"
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-blue-700 transition"
            >
              Explore Careers
            </Link>
          </div>

          {/* Previous Assessments History Dropdown / Switcher if > 1 completed */}
          {completedHistory.length > 1 && (
            <div className="mt-2 w-full lg:w-auto">
              <label htmlFor="assessment-history-select" className="block text-[11px] font-medium text-slate-500 mb-1 flex items-center gap-1">
                <History className="h-3 w-3 text-slate-400" />
                Select Assessment Record:
              </label>
              <select
                id="assessment-history-select"
                value={assessment?.id || ""}
                onChange={(e) => onSelectAssessment && onSelectAssessment(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700 shadow-xs focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              >
                {completedHistory.map((item, idx) => {
                  const dateStr = item.completedAt
                    ? new Date(item.completedAt).toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric",
                        year: "numeric"
                      })
                    : `Session #${idx + 1}`;
                  return (
                    <option key={item.id} value={item.id}>
                      {idx === 0 ? `Latest: ${dateStr}` : `Previous: ${dateStr}`}
                    </option>
                  );
                })}
              </select>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
