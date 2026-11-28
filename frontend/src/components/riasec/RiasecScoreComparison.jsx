import { BarChart3, TrendingUp } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import { analyzeRiasecScores } from "../../utils/riasecProfile";

const DIMENSION_COLORS = {
  realistic: "#2563eb",     // blue
  investigative: "#4f46e5", // indigo
  artistic: "#9333ea",      // purple
  social: "#059669",        // emerald
  enterprising: "#d97706",  // amber
  conventional: "#475569"   // slate
};

const CODE_MAP = {
  realistic: "R",
  investigative: "I",
  artistic: "A",
  social: "S",
  enterprising: "E",
  conventional: "C"
};

function CustomBarTooltip({ active, payload }) {
  if (active && payload && payload.length) {
    const data = payload[0].payload;
    const color = DIMENSION_COLORS[data.code] || "#2563eb";
    const rankLabel = data.isTied ? `Ranking: #${data.rank} (Tied)` : `Ranking: #${data.rank} of 6`;

    return (
      <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-lg text-xs">
        <div className="flex items-center gap-2 mb-1">
          <span
            className="h-3 w-3 rounded-full"
            style={{ backgroundColor: color }}
          />
          <span className="font-bold text-slate-900">{data.title}</span>
          <span className="text-slate-500 font-medium">({data.letter})</span>
        </div>
        <p className="text-slate-600">
          Official Score: <span className="font-bold text-slate-900">{data.score}</span> points
        </p>
        <p className="text-[11px] text-slate-400 mt-0.5">
          {rankLabel}
        </p>
      </div>
    );
  }
  return null;
}

/**
 * Comparative bar visualization displaying all 6 RIASEC dimension scores ranked from highest to lowest.
 */
export default function RiasecScoreComparison({ scores = [] }) {
  const analysis = analyzeRiasecScores(scores);

  const chartData = analysis.sortedScores.map((dim) => ({
    title: dim.title,
    letter: dim.letter,
    displayName: `${dim.title} (${dim.letter})`,
    code: dim.code,
    score: dim.score,
    rank: dim.rank,
    isTied: dim.isTied
  }));

  const maxVal = Math.max(30, ...chartData.map((d) => d.score));

  return (
    <div className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-700">
            <BarChart3 className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">Score Comparison Ranking</h2>
            <p className="text-xs text-slate-500">
              Ranked from strongest interest alignment to lowest
            </p>
          </div>
        </div>
        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
          Descending
        </span>
      </div>

      <div className="relative h-[320px] w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <BarChart
            data={chartData}
            layout="vertical"
            margin={{ top: 10, right: 30, left: 15, bottom: 5 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
            <XAxis
              type="number"
              domain={[0, maxVal]}
              tick={{ fill: "#94a3b8", fontSize: 11 }}
              axisLine={{ stroke: "#e2e8f0" }}
            />
            <YAxis
              type="category"
              dataKey="displayName"
              tick={{ fill: "#334155", fontSize: 11, fontWeight: 600 }}
              axisLine={{ stroke: "#e2e8f0" }}
              tickLine={false}
              width={120}
            />
            <Tooltip content={<CustomBarTooltip />} />
            <Bar dataKey="score" radius={[0, 6, 6, 0]} barSize={18}>
              {chartData.map((entry) => (
                <Cell
                  key={entry.code}
                  fill={DIMENSION_COLORS[entry.code] || "#3b82f6"}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-2 text-center text-[11px] text-slate-400">
        Bars indicate raw official point scores returned by O*NET
      </div>
    </div>
  );
}
