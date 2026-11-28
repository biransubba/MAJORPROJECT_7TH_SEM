import { AlertCircle, HelpCircle, Info } from "lucide-react";

const RIASEC_DIMENSIONS = [
  {
    key: "realistic",
    letter: "R",
    name: "Realistic",
    description: "Hands-on, physical, mechanical, outdoor tasks",
    barColor: "bg-emerald-500",
    badgeColor: "bg-emerald-50 text-emerald-700 border-emerald-200"
  },
  {
    key: "investigative",
    letter: "I",
    name: "Investigative",
    description: "Analytical, research, problem-solving, intellectual tasks",
    barColor: "bg-blue-500",
    badgeColor: "bg-blue-50 text-blue-700 border-blue-200"
  },
  {
    key: "artistic",
    letter: "A",
    name: "Artistic",
    description: "Creative, expressive, design, unstructured work",
    barColor: "bg-purple-500",
    badgeColor: "bg-purple-50 text-purple-700 border-purple-200"
  },
  {
    key: "social",
    letter: "S",
    name: "Social",
    description: "Helping, teaching, mentoring, human interaction",
    barColor: "bg-amber-500",
    badgeColor: "bg-amber-50 text-amber-700 border-amber-200"
  },
  {
    key: "enterprising",
    letter: "E",
    name: "Enterprising",
    description: "Leadership, persuasion, project direction, business",
    barColor: "bg-rose-500",
    badgeColor: "bg-rose-50 text-rose-700 border-rose-200"
  },
  {
    key: "conventional",
    letter: "C",
    name: "Conventional",
    description: "Organized, detail-oriented, systematic data processes",
    barColor: "bg-indigo-500",
    badgeColor: "bg-indigo-50 text-indigo-700 border-indigo-200"
  }
];

/**
 * Renders the occupational RIASEC benchmark interest profile with 6 continuous score meters (0-100).
 * Handles null scores gracefully for custom Indian cadres without US SOC mappings.
 *
 * @param {{
 *   riasec: {
 *     onetSocCode?: string,
 *     onetTitle?: string,
 *     riasecCode?: string,
 *     scores?: {
 *       realistic: number|null,
 *       investigative: number|null,
 *       artistic: number|null,
 *       social: number|null,
 *       enterprising: number|null,
 *       conventional: number|null
 *     },
 *     riasecSource?: string,
 *     riasecSourceVersion?: string
 *   }
 * }} props
 */
export default function RiasecBenchmarkBar({ riasec }) {
  const scores = riasec?.scores || {};
  const hasValidScores =
    scores.realistic !== null &&
    scores.realistic !== undefined &&
    typeof scores.realistic === "number";

  return (
    <div className="space-y-4">
      {/* Benchmark Disclaimer Notice */}
      <div className="flex items-start gap-3 rounded-lg border border-blue-200 bg-blue-50/70 p-3.5 text-xs text-blue-900">
        <Info className="h-4 w-4 shrink-0 text-blue-600 mt-0.5" aria-hidden="true" />
        <div className="space-y-1">
          <p className="font-semibold text-blue-900">
            Occupational Interest Benchmark
          </p>
          <p className="text-blue-800 leading-relaxed">
            These scores represent the standardized occupational interest profile for this career based on{" "}
            <span className="font-medium">
              {riasec?.riasecSourceVersion || "O*NET Web Services v2 / verified Indian occupational data"}
            </span>
            . Compare this benchmark against your own student RIASEC profile to determine your personal alignment.
          </p>
        </div>
      </div>

      {/* Case 1: Custom Indian Cadre / No numerical scores */}
      {!hasValidScores ? (
        <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50/60 p-4 text-xs text-amber-900">
          <AlertCircle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-semibold text-amber-900">
              Not Applicable for this Specialized Indian Cadre
            </p>
            <p className="text-amber-800 leading-relaxed">
              This occupation is a specialized Indian administrative or government service cadre without a direct US O*NET RIASEC mapping. Admission and recruitment into this career are governed strictly by statutory competitive examinations (e.g. UPSC CSE, State PSC, or Defense Boards) rather than psychometric interest benchmarks.
            </p>
          </div>
        </div>
      ) : (
        /* Case 2: 6 RIASEC Dimension Score Meters (0-100) */
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {RIASEC_DIMENSIONS.map((dim) => {
            const rawScore = scores[dim.key];
            const score = typeof rawScore === "number" ? Math.min(Math.max(rawScore, 0), 100) : 0;

            return (
              <div
                key={dim.key}
                className="rounded-lg border border-slate-200 bg-slate-50/50 p-3 transition-colors hover:border-slate-300 hover:bg-slate-50"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex h-6 w-6 items-center justify-center rounded-md border font-bold text-xs ${dim.badgeColor}`}
                    >
                      {dim.letter}
                    </span>
                    <div>
                      <p className="text-xs font-semibold text-slate-900">{dim.name}</p>
                      <p className="text-[10px] text-slate-500">{dim.description}</p>
                    </div>
                  </div>
                  <span className="font-mono text-xs font-bold text-slate-800">
                    {score} <span className="text-[10px] text-slate-400 font-normal">/ 100</span>
                  </span>
                </div>

                {/* Continuous Progress Bar (0-100) */}
                <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ease-out ${dim.barColor}`}
                    style={{ width: `${score}%` }}
                    role="progressbar"
                    aria-valuenow={score}
                    aria-valuemin="0"
                    aria-valuemax="100"
                    aria-label={`${dim.name} score: ${score} out of 100`}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
