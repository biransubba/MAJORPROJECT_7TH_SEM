import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Loader2,
  Send,
  Sparkles,
  X
} from "lucide-react";

/**
 * Confirmation and Review modal before final submission to O*NET.
 * Displays completion status, highlights any missing questions, and handles submission states.
 */
export default function RiasecReviewModal({
  isOpen,
  onClose,
  totalQuestions = 30,
  answers = {},
  onSubmit,
  onJumpToQuestion,
  isSubmitting = false,
  submitError = null
}) {
  if (!isOpen) return null;

  const answeredIndices = Object.keys(answers)
    .map(Number)
    .filter((k) => answers[k] !== undefined && answers[k] !== null);
  const answeredCount = answeredIndices.length;
  const isComplete = answeredCount === totalQuestions;

  const missingIndices = [];
  for (let i = 1; i <= totalQuestions; i++) {
    if (answers[i] === undefined || answers[i] === null) {
      missingIndices.push(i);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="review-modal-title"
        className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-xl sm:p-7"
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${
              isComplete ? "bg-emerald-50 text-emerald-600" : "bg-amber-50 text-amber-600"
            }`}>
              {isComplete ? <CheckCircle2 className="h-5 w-5" /> : <Clock className="h-5 w-5" />}
            </div>
            <div>
              <h2 id="review-modal-title" className="text-lg font-bold text-slate-900">
                {isComplete ? "Ready for Official Submission" : "Assessment Review"}
              </h2>
              <p className="text-xs text-slate-500">
                {isComplete
                  ? "All 30 questions answered. Submit to receive official Holland scores."
                  : `${missingIndices.length} question(s) remaining before submission.`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close review dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Content Section */}
        <div className="py-5 space-y-4">
          {/* Status Metrics Box */}
          <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 text-center">
            <div>
              <span className="text-xs font-medium text-slate-500">Answered</span>
              <p className="text-xl font-bold text-slate-900">{answeredCount} / {totalQuestions}</p>
            </div>
            <div>
              <span className="text-xs font-medium text-slate-500">Remaining</span>
              <p className={`text-xl font-bold ${missingIndices.length > 0 ? "text-amber-600" : "text-emerald-600"}`}>
                {missingIndices.length}
              </p>
            </div>
          </div>

          {/* Missing Questions Alert if Incomplete */}
          {!isComplete && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-4 text-xs text-amber-800">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                <div className="space-y-2">
                  <p className="font-semibold text-amber-900">
                    O*NET requires all 30 questions to be answered for official scoring.
                  </p>
                  <p className="text-amber-700">
                    Click any question number below to jump directly to it:
                  </p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {missingIndices.map((qNum) => (
                      <button
                        key={qNum}
                        type="button"
                        onClick={() => {
                          onClose();
                          onJumpToQuestion(qNum - 1);
                        }}
                        className="rounded-md border border-amber-300 bg-white px-2 py-1 text-xs font-bold text-amber-900 shadow-2xs hover:bg-amber-100 transition"
                      >
                        Q{qNum}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Complete Confirmation Notice */}
          {isComplete && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-emerald-800">
              <div className="flex items-start gap-2.5">
                <Sparkles className="h-4 w-4 shrink-0 text-emerald-600 mt-0.5" />
                <div>
                  <p className="font-semibold text-emerald-950">
                    30 of 30 answers validated.
                  </p>
                  <p className="mt-1 text-emerald-700 leading-relaxed">
                    Upon clicking Submit, your responses will be securely transmitted to O*NET Web Services API v2.0 for standardized Holland Code scoring.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Error Banner if submission failed */}
          {submitError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" />
                <div>
                  <p className="font-semibold text-rose-950">Submission Failed</p>
                  <p className="mt-0.5 text-rose-700">{submitError}</p>
                  <p className="mt-1 text-[11px] text-rose-600">
                    Your answers are safely preserved in our system. Please check your connection and try again.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 shadow-xs hover:bg-slate-50 transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Return to Questions
          </button>

          <button
            type="button"
            onClick={onSubmit}
            disabled={!isComplete || isSubmitting}
            className={`inline-flex items-center gap-2 rounded-lg px-5 py-2 text-xs font-semibold text-white shadow-xs transition ${
              isComplete && !isSubmitting
                ? "bg-blue-600 hover:bg-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                : "bg-slate-300 cursor-not-allowed text-slate-500"
            }`}
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Scoring via O*NET API...
              </>
            ) : (
              <>
                <Send className="h-3.5 w-3.5" />
                Submit Official Assessment
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
