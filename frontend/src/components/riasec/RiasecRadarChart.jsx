import { Compass } from "lucide-react";
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip
} from "recharts";

const CODE_MAP = {
  realistic: "R",
  investigative: "I",
  artistic: "A",
  social: "S",
  enterprising: "E",
  conventional: "C"
};

function CustomRadarTooltip({ active, payload }) {
  if (active && payload && payload.length) {
    const data = payload[0].payload;
    const letter = CODE_MAP[data.code] || "";

    return (
      <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-lg text-xs">
        <div className="flex items-center gap-2 mb-1">
          {letter && (
            <span className="flex h-5 w-5 items-center justify-center rounded bg-blue-600 text-[10px] font-bold text-white">
              {letter}
            </span>
          )}
          <span className="font-bold text-slate-900">{data.title}</span>
        </div>
        <p className="text-slate-600">
          Official Score: <span className="font-bold text-blue-700">{data.score}</span> points
        </p>
      </div>
    );
  }
  return null;
}

/**
 * Recharts radar chart displaying the 6 Holland dimension scores with responsive scaling.
 */
export default function RiasecRadarChart({ scores = [] }) {
  // Ensure we format the six dimensions for the radar axes
  const chartData = scores.map((dim) => {
    const letter = CODE_MAP[dim.code] || dim.code?.charAt(0).toUpperCase() || "";
    return {
      name: `${dim.title} (${letter})`,
      shortName: dim.title,
      code: dim.code,
      title: dim.title,
      score: Number(dim.score || 0)
    };
  });

  const maxVal = Math.max(30, ...chartData.map((d) => d.score));

  return (
    <div className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
            <Compass className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">RIASEC Interest Radar</h2>
            <p className="text-xs text-slate-500">
              Six-axis balance across all Holland vocational dimensions
            </p>
          </div>
        </div>
        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
          6 Dimensions
        </span>
      </div>

      <div className="relative h-[320px] w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <RadarChart cx="50%" cy="50%" outerRadius="68%" data={chartData}>
            <PolarGrid stroke="#e2e8f0" strokeDasharray="3 3" />
            <PolarAngleAxis
              dataKey="name"
              tick={{ fill: "#475569", fontSize: 11, fontWeight: 600 }}
            />
            <PolarRadiusAxis
              angle={30}
              domain={[0, maxVal]}
              tick={{ fill: "#94a3b8", fontSize: 10 }}
              stroke="#cbd5e1"
            />
            <Radar
              name="Official O*NET Score"
              dataKey="score"
              stroke="#2563eb"
              fill="#3b82f6"
              fillOpacity={0.28}
              strokeWidth={2}
            />
            <Tooltip content={<CustomRadarTooltip />} />
          </RadarChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-2 text-center text-[11px] text-slate-400">
        Hover or tap vertices to inspect dimension scores
      </div>
    </div>
  );
}
