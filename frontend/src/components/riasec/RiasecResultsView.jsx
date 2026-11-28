import { Compass, Sparkles } from "lucide-react";
import { analyzeRiasecScores } from "../../utils/riasecProfile";
import RiasecDimensionCard from "./RiasecDimensionCard";
import RiasecInterpretation from "./RiasecInterpretation";
import RiasecProfileSummary from "./RiasecProfileSummary";
import RiasecRadarChart from "./RiasecRadarChart";
import RiasecScoreComparison from "./RiasecScoreComparison";

/**
 * Complete RIASEC Results Dashboard.
 * Integrates profile summary, dual visualizations (Radar + Comparative Ranking),
 * individual dimension cards with dual explanations, and educational interpretation.
 */
export default function RiasecResultsView({
  assessment,
  history = [],
  onSelectAssessment,
  onRetake,
  onBackToOverview
}) {
  const scores = assessment?.scores || [];
  const analysis = analyzeRiasecScores(scores);
  const maxScore = Math.max(30, ...scores.map((s) => s.score || 0));

  return (
    <div className="space-y-6">
      {/* 1. Overall Profile Summary & History Selection */}
      <RiasecProfileSummary
        assessment={assessment}
        history={history}
        onSelectAssessment={onSelectAssessment}
        onRetake={onRetake}
        onBackToOverview={onBackToOverview}
      />

      {/* 2. Visualizations Grid: Radar Chart + Score Comparison Bar Chart */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <RiasecRadarChart scores={scores} />
        <RiasecScoreComparison scores={scores} />
      </section>

      {/* 3. Six RIASEC Dimensions Breakdown */}
      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            The Six Holland Dimensions (Ranked by Score)
          </h2>
          <p className="text-xs text-slate-500">
            Review your interest intensity across all six official dimensions with official O*NET descriptions and student takeaways.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {analysis.sortedScores.map((dim) => (
            <RiasecDimensionCard
              key={dim.code}
              dimension={dim}
              rank={dim.rank}
              isTied={dim.isTied}
              maxScore={maxScore}
            />
          ))}
        </div>
      </section>

      {/* 4. Interest Interpretation & Mandatory Disclaimer */}
      <RiasecInterpretation scores={scores} />
    </div>
  );
}
