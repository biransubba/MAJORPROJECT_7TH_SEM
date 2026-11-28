import { Check, CheckCircle2, Clock, CloudAlert, Loader2 } from "lucide-react";

/**
 * Progress bar and assessment state header for the RIASEC Assessment.
 * Displays current question position, percentage completion, answered/remaining counts,
 * and background synchronization status.
 */
export default function RiasecProgress({
  currentIndex = 0,
  totalQuestions = 30,
  answeredCount = 0,
  saveStatus = "saved" // "saved" | "saving" | "error"
}) {
  const percentComplete = Math.min(
    100,
    Math.max(0, Math.round((answeredCount / totalQuestions) * 100))
  );
  const remainingCount = Math.max(0, totalQuestions - answeredCount);

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Current Question Position */}
        <div className="flex items-center gap-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-xs font-bold text-blue-700">
            {currentIndex + 1}
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                Question {currentIndex + 1} of {totalQuestions}
              </h3>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                {percentComplete}% Complete
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Official O*NET Mini-Interest Profiler
            </p>
          </div>
        </div>

        {/* Counter Pills and Autosave Indicator */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-medium text-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5" />
            {answeredCount} Answered
          </span>

          {remainingCount > 0 ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 font-medium text-amber-700">
              <Clock className="h-3.5 w-3.5" />
              {remainingCount} Remaining
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 font-medium text-blue-700">
              <Check className="h-3.5 w-3.5" />
              All Answered
            </span>
          )}

          {/* Save Status Indicator */}
          <div className="ml-1 pl-2 border-l border-slate-200">
            {saveStatus === "saving" && (
              <span className="inline-flex items-center gap-1 text-slate-500 font-medium">
                <Loader2 className="h-3 w-3 animate-spin text-blue-600" />
                Saving...
              </span>
            )}
            {saveStatus === "saved" && (
              <span className="inline-flex items-center gap-1 text-slate-500 font-medium">
                <Check className="h-3 w-3 text-emerald-600" />
                Saved
              </span>
            )}
            {saveStatus === "error" && (
              <span className="inline-flex items-center gap-1 text-amber-700 font-medium" title="Could not save to server. Your answers are kept locally.">
                <CloudAlert className="h-3.5 w-3.5 text-amber-600" />
                Save pending
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Progress Bar Track */}
      <div className="mt-3">
        <div
          role="progressbar"
          aria-valuenow={percentComplete}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`Assessment progress: ${percentComplete}% completed`}
          className="h-2 w-full overflow-hidden rounded-full bg-slate-100"
        >
          <div
            className="h-full rounded-full bg-blue-600 transition-all duration-300 ease-out"
            style={{ width: `${percentComplete}%` }}
          />
        </div>
      </div>
    </div>
  );
}
