import { CheckCircle2, FileText, Info, Sparkles, User } from "lucide-react";

const DIMENSION_CONFIG = {
  realistic: {
    letter: "R",
    name: "Realistic",
    badgeClasses: "bg-blue-600 text-white",
    cardTone: "border-blue-200 bg-white",
    accentTone: "text-blue-700 bg-blue-50 border-blue-200",
    barColor: "bg-blue-600",
    studentExplanation:
      "You enjoy practical, hands-on tasks where you work with tools, machinery, materials, or the outdoors. You prefer tangible results and solving concrete physical problems rather than purely abstract theory."
  },
  investigative: {
    letter: "I",
    name: "Investigative",
    badgeClasses: "bg-indigo-600 text-white",
    cardTone: "border-indigo-200 bg-white",
    accentTone: "text-indigo-700 bg-indigo-50 border-indigo-200",
    barColor: "bg-indigo-600",
    studentExplanation:
      "You enjoy analytical thinking, researching questions, conducting scientific inquiry, and solving complex intellectual puzzles. You like digging deep into data and logic to understand how things work."
  },
  artistic: {
    letter: "A",
    name: "Artistic",
    badgeClasses: "bg-purple-600 text-white",
    cardTone: "border-purple-200 bg-white",
    accentTone: "text-purple-700 bg-purple-50 border-purple-200",
    barColor: "bg-purple-600",
    studentExplanation:
      "You enjoy creative self-expression, innovative designs, writing, visual arts, and unstructured environments where you can experiment freely without rigid formulas or rules."
  },
  social: {
    letter: "S",
    name: "Social",
    badgeClasses: "bg-emerald-600 text-white",
    cardTone: "border-emerald-200 bg-white",
    accentTone: "text-emerald-700 bg-emerald-50 border-emerald-200",
    barColor: "bg-emerald-600",
    studentExplanation:
      "You enjoy collaborating with people, mentoring, teaching, counseling, and helping others succeed. You thrive in team settings that prioritize community welfare and interpersonal connection."
  },
  enterprising: {
    letter: "E",
    name: "Enterprising",
    badgeClasses: "bg-amber-600 text-white",
    cardTone: "border-amber-200 bg-white",
    accentTone: "text-amber-700 bg-amber-50 border-amber-200",
    barColor: "bg-amber-600",
    studentExplanation:
      "You enjoy leading projects, persuading others, taking business initiative, making key decisions, and driving ambitious goals. You are comfortable taking calculated risks to create new opportunities."
  },
  conventional: {
    letter: "C",
    name: "Conventional",
    badgeClasses: "bg-slate-700 text-white",
    cardTone: "border-slate-200 bg-white",
    accentTone: "text-slate-800 bg-slate-100 border-slate-300",
    barColor: "bg-slate-700",
    studentExplanation:
      "You enjoy structured systems, detailed records, organized data, and systematic processes. You value precision, clear guidelines, schedules, and reliability in executing operational workflows."
  }
};

/**
 * Individual RIASEC dimension card displaying official score, title, official description,
 * and a distinctly separated student-friendly explanation.
 */
export default function RiasecDimensionCard({
  dimension,
  rank = 1,
  isTied = false,
  maxScore = 30
}) {
  const codeKey = (dimension?.code || "").toLowerCase();
  const config = DIMENSION_CONFIG[codeKey] || {
    letter: codeKey.charAt(0).toUpperCase(),
    name: dimension?.title || "Dimension",
    badgeClasses: "bg-slate-600 text-white",
    cardTone: "border-slate-200 bg-white",
    accentTone: "text-slate-700 bg-slate-50 border-slate-200",
    barColor: "bg-slate-600",
    studentExplanation: "Vocational interest dimension."
  };

  const score = Number(dimension?.score ?? 0);
  const percentScore = maxScore > 0 ? Math.min(100, Math.round((score / maxScore) * 100)) : 0;
  const isTopThree = rank <= 3;
  const rankDisplay = isTied ? `Rank #${rank} (Tied)` : `Rank #${rank} of 6 Dimensions`;

  return (
    <div
      className={`flex flex-col rounded-2xl border p-5 shadow-xs transition hover:shadow-sm ${
        isTopThree ? config.cardTone : "border-slate-200 bg-white"
      }`}
    >
      {/* Header Row: Letter, Title, Rank Badge, & Score Badge */}
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-3">
          <span
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-base font-black shadow-xs ${config.badgeClasses}`}
          >
            {config.letter}
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold text-slate-900">{dimension.title}</h3>
              {rank === 1 && (
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  isTied ? "bg-amber-100 text-amber-800" : "bg-blue-100 text-blue-800"
                }`}>
                  {isTied ? "Top Match (Tied)" : "Primary"}
                </span>
              )}
            </div>
            <span className="text-xs font-medium text-slate-500">
              {rankDisplay}
            </span>
          </div>
        </div>

        <div className="text-right">
          <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-sm font-extrabold text-slate-900 shadow-2xs">
            {score} <span className="text-[11px] font-normal text-slate-500">pts</span>
          </div>
        </div>
      </div>

      {/* Visual Relative Score Bar */}
      <div className="pt-3 pb-2">
        <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1">
          <span>Relative Interest Intensity</span>
          <span className="font-semibold">{score} points</span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className={`h-full rounded-full transition-all duration-500 ${config.barColor}`}
            style={{ width: `${Math.max(5, percentScore)}%` }}
          />
        </div>
      </div>

      {/* Content Section: Dual Explanations */}
      <div className="mt-3 flex-1 space-y-3 pt-1">
        {/* 1. Official O*NET Description */}
        {dimension.description ? (
          <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3 text-xs">
            <div className="flex items-center gap-1.5 text-slate-500 font-semibold mb-1">
              <FileText className="h-3.5 w-3.5 text-slate-400" />
              <span>Official O*NET Description</span>
            </div>
            <p className="text-slate-700 leading-relaxed">
              {dimension.description}
            </p>
          </div>
        ) : null}

        {/* 2. Student-Friendly Explanation (Clearly Distinguished) */}
        <div className="rounded-xl border border-blue-100 bg-blue-50/40 p-3 text-xs">
          <div className="flex items-center gap-1.5 text-blue-800 font-semibold mb-1">
            <Info className="h-3.5 w-3.5 text-blue-600" />
            <span>Student Takeaway • What This Means for You</span>
          </div>
          <p className="text-slate-700 leading-relaxed">
            {config.studentExplanation}
          </p>
        </div>
      </div>
    </div>
  );
}
