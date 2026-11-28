import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  HelpCircle,
  Sparkles
} from "lucide-react";
import RiasecAnswerOptions from "./RiasecAnswerOptions";

const AREA_LABELS = {
  realistic: { name: "Realistic Activity", tone: "bg-blue-50 text-blue-700 border-blue-200" },
  investigative: { name: "Investigative Activity", tone: "bg-indigo-50 text-indigo-700 border-indigo-200" },
  artistic: { name: "Artistic Activity", tone: "bg-purple-50 text-purple-700 border-purple-200" },
  social: { name: "Social Activity", tone: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  enterprising: { name: "Enterprising Activity", tone: "bg-amber-50 text-amber-700 border-amber-200" },
  conventional: { name: "Conventional Activity", tone: "bg-slate-100 text-slate-700 border-slate-300" }
};

/**
 * Main card displaying a single RIASEC question, answer choices, and navigation buttons.
 */
export default function RiasecQuestionCard({
  question,
  currentIndex,
  totalQuestions,
  answerOptions = [],
  selectedValue = null,
  onSelectAnswer,
  onPrevious,
  onNext,
  onReview,
  answers = {},
  onJumpToQuestion,
  isLastQuestion = false,
  allAnswered = false,
  isSaving = false
}) {
  if (!question) {
    return (
      <div className="flex min-h-[300px] items-center justify-center rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <p className="text-sm text-slate-500">Loading question...</p>
      </div>
    );
  }

  const areaKey = (question.area || "").toLowerCase();
  const areaInfo = AREA_LABELS[areaKey] || {
    name: "Work Activity",
    tone: "bg-slate-100 text-slate-700 border-slate-200"
  };

  return (
    <div className="flex flex-col rounded-xl border border-slate-200 bg-white shadow-xs">
      {/* Question Header */}
      <div className="border-b border-slate-100 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${areaInfo.tone}`}
          >
            <Sparkles className="h-3 w-3" />
            {areaInfo.name}
          </span>
          <span className="text-xs font-medium text-slate-400">
            Official O*NET Question #{question.index}
          </span>
        </div>

        {/* Question Prompt */}
        <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
          Would you like or dislike to:
        </p>

        {/* Official Question Text */}
        <h2 className="mt-1.5 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
          "{question.text}"
        </h2>
      </div>

      {/* Answer Selector Section */}
      <div className="p-5 sm:p-6">
        <div className="mb-3 flex items-center justify-between text-xs text-slate-500">
          <span>Choose your interest level:</span>
          <span className="hidden sm:inline text-slate-400">
            Keys 1–5 on keyboard can also be used
          </span>
        </div>

        <RiasecAnswerOptions
          options={answerOptions}
          selectedValue={selectedValue}
          onSelect={onSelectAnswer}
          disabled={isSaving}
        />
      </div>

      {/* Navigation Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/50 p-4 sm:p-5">
        <button
          type="button"
          onClick={onPrevious}
          disabled={currentIndex === 0}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 shadow-xs transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Previous
        </button>

        <div className="flex items-center gap-2">
          {allAnswered && (
            <button
              type="button"
              onClick={onReview}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600 bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Review & Submit
            </button>
          )}

          {!isLastQuestion ? (
            <button
              type="button"
              onClick={onNext}
              className="inline-flex items-center gap-2 rounded-lg border border-blue-600 bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
            >
              Next
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            !allAnswered && (
              <button
                type="button"
                onClick={onReview}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
              >
                Review Unanswered
              </button>
            )
          )}
        </div>
      </div>

      {/* Question Grid Navigator */}
      <div className="border-t border-slate-100 p-4">
        <div className="mb-2.5 flex items-center justify-between text-xs text-slate-500">
          <span className="font-semibold text-slate-700">Question Palette</span>
          <div className="flex items-center gap-3 text-[11px]">
            <span className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-blue-600" /> Current
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-emerald-500" /> Answered
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-slate-200" /> Unanswered
            </span>
          </div>
        </div>

        <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-10 md:grid-cols-15">
          {Array.from({ length: totalQuestions }, (_, i) => {
            const qNum = i + 1;
            const isAnswered = answers[qNum] !== undefined && answers[qNum] !== null;
            const isCurrent = currentIndex === i;

            return (
              <button
                key={qNum}
                type="button"
                onClick={() => onJumpToQuestion(i)}
                aria-label={`Jump to question ${qNum}${isAnswered ? " (answered)" : " (unanswered)"}`}
                className={`flex h-7 w-full items-center justify-center rounded text-xs font-medium transition ${
                  isCurrent
                    ? "border-2 border-blue-600 bg-blue-50 font-bold text-blue-700 shadow-xs"
                    : isAnswered
                    ? "border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                    : "border border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100"
                }`}
              >
                {qNum}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
