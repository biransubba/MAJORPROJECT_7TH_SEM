import { BarChart3 } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import { ACADEMIC_PLACEHOLDER_AXES, RIASEC_DIMENSIONS } from "../constants/systemData";
import EmptyState from "./EmptyState";

/**
 * Recharts-backed visualization container ready for future academic and RIASEC data.
 * Renders structural chart axes with an empty-state overlay when no real data is available.
 */
export default function ChartCard({
  title,
  subtitle,
  chartType = "academic",
  data = [],
  emptyTitle = "No visualization data yet",
  emptyDescription = "Complete your assessment to see your results.",
  actionLabel,
  actionTo,
  badge = "Awaiting Data"
}) {
  const hasData = Array.isArray(data) && data.length > 0;
  const isRiasec = chartType === "riasec";

  return (
    <section className="flex flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-slate-900">{title}</h2>
          {subtitle ? <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p> : null}
        </div>
        <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-600">
          {hasData ? "Active" : badge}
        </span>
      </div>

      <div className="relative h-[260px] w-full min-w-0 overflow-hidden rounded-lg border border-slate-100 bg-slate-50/40 p-2">
        <ResponsiveContainer width="100%" height={240} minWidth={0}>
          {isRiasec ? (
            <RadarChart
              cx="50%"
              cy="50%"
              outerRadius="70%"
              data={hasData ? data : RIASEC_DIMENSIONS}
            >
              <PolarGrid stroke="#e2e8f0" />
              <PolarAngleAxis
                dataKey="name"
                tick={{ fill: "#64748b", fontSize: 12 }}
              />
              <PolarRadiusAxis
                angle={30}
                domain={[0, 100]}
                tick={false}
                axisLine={false}
              />
              {hasData ? (
                <>
                  <Radar
                    name="RIASEC Score"
                    dataKey="score"
                    stroke="#2563eb"
                    fill="#3b82f6"
                    fillOpacity={0.2}
                  />
                  <Tooltip />
                </>
              ) : null}
            </RadarChart>
          ) : (
            <BarChart
              data={hasData ? data : ACADEMIC_PLACEHOLDER_AXES}
              margin={{ top: 12, right: 16, left: -12, bottom: 4 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis
                dataKey="subject"
                tick={{ fill: "#94a3b8", fontSize: 12 }}
                axisLine={{ stroke: "#e2e8f0" }}
                tickLine={false}
              />
              <YAxis
                domain={[0, 100]}
                tick={{ fill: "#94a3b8", fontSize: 12 }}
                axisLine={false}
                tickLine={false}
              />
              {hasData ? (
                <>
                  <Tooltip />
                  <Bar dataKey="score" fill="#2563eb" radius={[6, 6, 0, 0]} />
                </>
              ) : null}
            </BarChart>
          )}
        </ResponsiveContainer>

        {!hasData ? (
          <div className="absolute inset-0 flex items-center justify-center bg-white/75 backdrop-blur-[1px]">
            <EmptyState
              icon={BarChart3}
              title={emptyTitle}
              description={emptyDescription}
              actionLabel={actionLabel}
              actionTo={actionTo}
              compact
            />
          </div>
        ) : null}
      </div>
    </section>
  );
}

