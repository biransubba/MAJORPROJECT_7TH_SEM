import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Compass,
  FileCheck2,
  HelpCircle,
  Info,
  ListChecks,
  Loader2,
  Play,
  RotateCcw,
  Sparkles
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import PageHeader from "../components/PageHeader";
import StatCard from "../components/StatCard";
import RiasecProgress from "../components/riasec/RiasecProgress";
import RiasecQuestionCard from "../components/riasec/RiasecQuestionCard";
import RiasecResultsView from "../components/riasec/RiasecResultsView";
import RiasecReviewModal from "../components/riasec/RiasecReviewModal";
import { RIASEC_DIMENSIONS } from "../constants/systemData";
import {
  getAssessment,
  getAssessmentHistory,
  getQuestions,
  saveResponses,
  startAssessment,
  submitAssessment
} from "../services/riasecService";

const STORAGE_KEY_PREFIX = "careerpath_riasec_answers_";

/**
 * Module 2: Official O*NET 30-Question Mini-IP RIASEC Assessment.
 * Coordinates introduction, question execution, debounced autosave, review modal, and official results view.
 */
export default function RiasecAssessment() {
  // Assessment lifecycle modes: "intro" | "assessment" | "results"
  const [viewMode, setViewMode] = useState("intro");

  // Questions and official answer options from O*NET via backend
  const [questions, setQuestions] = useState([]);
  const [answerOptions, setAnswerOptions] = useState([]);
  const [isLoadingQuestions, setIsLoadingQuestions] = useState(false);
  const [questionsError, setQuestionsError] = useState(null);

  // Active Assessment document data
  const [activeAssessmentId, setActiveAssessmentId] = useState(null);
  const [activeAssessmentDoc, setActiveAssessmentDoc] = useState(null);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);

  // Local answers dictionary: { [questionIndex (1..30)]: responseValue (1..5) }
  const [answers, setAnswers] = useState({});

  // Past completed assessment (if any) and history
  const [history, setHistory] = useState([]);
  const [latestCompleted, setLatestCompleted] = useState(null);
  const [existingInProgress, setExistingInProgress] = useState(null);
  const [isLoadingHistory, setIsLoadingHistory] = useState(true);

  // Autosave and networking states
  const [saveStatus, setSaveStatus] = useState("saved"); // "saved" | "saving" | "error"
  const [isStarting, setIsStarting] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [isReviewOpen, setIsReviewOpen] = useState(false);

  // Debounce save reference
  const pendingSavesRef = useRef(new Map());
  const saveTimeoutRef = useRef(null);

  // 1. Load assessment history and questions on mount
  useEffect(() => {
    let isMounted = true;

    async function loadInitialData() {
      setIsLoadingHistory(true);
      try {
        const histData = await getAssessmentHistory();
        if (!isMounted) return;

        const list = Array.isArray(histData?.assessments) ? histData.assessments : [];
        setHistory(list);

        const inProgress = list.find((a) => a.status === "in_progress");
        const completed = list.find((a) => a.status === "completed");

        setExistingInProgress(inProgress || null);
        setLatestCompleted(completed || null);
      } catch (err) {
        console.warn("Could not fetch assessment history:", err);
      } finally {
        if (isMounted) setIsLoadingHistory(false);
      }
    }

    loadInitialData();

    return () => {
      isMounted = false;
    };
  }, []);

  // 2. Fetch official questions from backend (cached by onetService)
  const ensureQuestionsLoaded = useCallback(async () => {
    if (questions.length === 30) return questions;

    setIsLoadingQuestions(true);
    setQuestionsError(null);
    try {
      const data = await getQuestions();
      const qList = Array.isArray(data?.questions) ? data.questions : [];
      const optList = Array.isArray(data?.answer_options) ? data.answer_options : [];

      // Sort questions strictly by index 1 to 30
      qList.sort((a, b) => a.index - b.index);

      setQuestions(qList);
      setAnswerOptions(optList);
      return qList;
    } catch (err) {
      const msg = err?.message || "Failed to load official O*NET questions. Please retry.";
      setQuestionsError(msg);
      throw err;
    } finally {
      setIsLoadingQuestions(false);
    }
  }, [questions.length]);

  // 3. Flush pending unsaved answers to backend
  const flushPendingSaves = useCallback(async (assessmentId = activeAssessmentId) => {
    if (!assessmentId || pendingSavesRef.current.size === 0) return;

    const itemsToSave = Array.from(pendingSavesRef.current.values());
    pendingSavesRef.current.clear();
    setSaveStatus("saving");

    try {
      await saveResponses(assessmentId, itemsToSave);
      setSaveStatus("saved");
    } catch (err) {
      console.warn("Autosave failed, will retry:", err);
      // Put unsaved items back in the pending map
      for (const item of itemsToSave) {
        if (!pendingSavesRef.current.has(item.questionIndex)) {
          pendingSavesRef.current.set(item.questionIndex, item);
        }
      }
      setSaveStatus("error");
    }
  }, [activeAssessmentId]);

  // 4. Start new assessment or resume existing
  const handleStartOrResume = useCallback(async () => {
    setIsStarting(true);
    setQuestionsError(null);
    try {
      await ensureQuestionsLoaded();

      const startRes = await startAssessment();
      const assessment = startRes?.assessment;
      if (!assessment?.id) {
        throw new Error("Invalid assessment session response from server.");
      }

      setActiveAssessmentId(assessment.id);

      // Fetch complete details including existing responses array
      const detailRes = await getAssessment(assessment.id);
      const detailedAssessment = detailRes?.assessment || assessment;
      setActiveAssessmentDoc(detailedAssessment);

      // Populate local answers map from saved backend responses
      const restoredAnswers = {};
      if (Array.isArray(detailedAssessment.responses)) {
        for (const r of detailedAssessment.responses) {
          if (r.questionIndex && r.responseValue) {
            restoredAnswers[r.questionIndex] = r.responseValue;
          }
        }
      }

      setAnswers(restoredAnswers);

      // Position student on first unanswered question
      let firstUnanswered = 0;
      for (let i = 1; i <= 30; i++) {
        if (restoredAnswers[i] === undefined) {
          firstUnanswered = i - 1;
          break;
        }
      }
      setCurrentQuestionIndex(firstUnanswered);
      setViewMode("assessment");
    } catch (err) {
      setQuestionsError(err?.message || "Unable to start assessment session. Please try again.");
    } finally {
      setIsStarting(false);
    }
  }, [ensureQuestionsLoaded]);

  // 5. Select answer for current question with debounced auto-persistence
  const handleSelectAnswer = useCallback(
    (responseValue) => {
      const questionNumber = currentQuestionIndex + 1;

      // Update state locally immediately
      setAnswers((prev) => {
        const next = { ...prev, [questionNumber]: responseValue };
        try {
          if (activeAssessmentId) {
            window.sessionStorage.setItem(
              `${STORAGE_KEY_PREFIX}${activeAssessmentId}`,
              JSON.stringify(next)
            );
          }
        } catch {
          // Ignore storage quota
        }
        return next;
      });

      // Queue for background network save
      pendingSavesRef.current.set(questionNumber, {
        questionIndex: questionNumber,
        responseValue
      });

      setSaveStatus("saving");

      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
      }

      saveTimeoutRef.current = setTimeout(() => {
        flushPendingSaves(activeAssessmentId);
      }, 600);
    },
    [currentQuestionIndex, activeAssessmentId, flushPendingSaves]
  );

  // 6. Navigation handlers
  const handleNext = useCallback(() => {
    // Flush any pending saves immediately before moving
    flushPendingSaves();
    if (currentQuestionIndex < questions.length - 1) {
      setCurrentQuestionIndex((prev) => prev + 1);
    }
  }, [currentQuestionIndex, questions.length, flushPendingSaves]);

  const handlePrevious = useCallback(() => {
    flushPendingSaves();
    if (currentQuestionIndex > 0) {
      setCurrentQuestionIndex((prev) => prev - 1);
    }
  }, [currentQuestionIndex, flushPendingSaves]);

  const handleJumpToQuestion = useCallback((targetIndex) => {
    flushPendingSaves();
    if (targetIndex >= 0 && targetIndex < 30) {
      setCurrentQuestionIndex(targetIndex);
    }
  }, [flushPendingSaves]);

  // Keyboard navigation listener (Keys 1-5 for options, Left/Right arrows)
  useEffect(() => {
    if (viewMode !== "assessment" || isReviewOpen) return;

    function handleKeyDown(e) {
      // Don't trigger if user is in an input or modal
      if (e.target && ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName)) return;

      if (["1", "2", "3", "4", "5"].includes(e.key)) {
        e.preventDefault();
        handleSelectAnswer(Number(e.key));
      } else if (e.key === "ArrowRight" && currentQuestionIndex < 29) {
        e.preventDefault();
        handleNext();
      } else if (e.key === "ArrowLeft" && currentQuestionIndex > 0) {
        e.preventDefault();
        handlePrevious();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [viewMode, isReviewOpen, currentQuestionIndex, handleSelectAnswer, handleNext, handlePrevious]);

  // 7. Assessment submission handler
  const handleSubmitAssessment = useCallback(async () => {
    if (!activeAssessmentId) return;

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      // Ensure all queued responses are saved first
      await flushPendingSaves(activeAssessmentId);

      const result = await submitAssessment(activeAssessmentId);
      const completedDoc = result?.assessment;

      if (!completedDoc || !Array.isArray(completedDoc.scores)) {
        throw new Error("Scoring completed, but returned an invalid results shape.");
      }

      setActiveAssessmentDoc(completedDoc);
      setLatestCompleted(completedDoc);
      setExistingInProgress(null);
      setIsReviewOpen(false);
      setViewMode("results");
    } catch (err) {
      setSubmitError(err?.message || "Failed to submit assessment to O*NET. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }, [activeAssessmentId, flushPendingSaves]);

  // Switch between historical completed assessments
  const handleSelectHistoricalAssessment = useCallback(
    async (assessmentId) => {
      try {
        const found = history.find((h) => h.id === assessmentId);
        if (found && found.scores && found.scores.length === 6) {
          setActiveAssessmentDoc(found);
        } else {
          const detailRes = await getAssessment(assessmentId);
          if (detailRes?.assessment) {
            setActiveAssessmentDoc(detailRes.assessment);
          }
        }
      } catch (err) {
        console.warn("Could not switch to historical assessment:", err);
      }
    },
    [history]
  );

  // Derived counts
  const answeredCount = Object.keys(answers).filter(
    (k) => answers[k] !== undefined && answers[k] !== null
  ).length;
  const isAllAnswered = answeredCount === 30;

  // Render active question
  const currentQuestion = questions[currentQuestionIndex] || null;

  return (
    <div className="space-y-6">
      {/* Page Header (Consistent across views) */}
      <PageHeader
        badge="Module 2 • Official O*NET 30-Question Mini-IP"
        title="RIASEC Assessment"
        description="Discover your career interests across the six Holland Code dimensions (Realistic, Investigative, Artistic, Social, Enterprising, Conventional)."
      />

      {/* VIEW MODE 1: INTRODUCTION & DASHBOARD OVERVIEW */}
      {viewMode === "intro" && (
        <>
          {/* Assessment Overview Metric Cards */}
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <StatCard
              label="Assessment Status"
              value={
                existingInProgress
                  ? "In Progress"
                  : latestCompleted
                  ? "Completed"
                  : "Not Started"
              }
              hint={
                existingInProgress
                  ? `${existingInProgress.answeredCount || 0} of 30 questions saved`
                  : latestCompleted
                  ? "Official Holland Code active"
                  : "Official 30-item profiler ready"
              }
              icon={Compass}
              tone={existingInProgress ? "amber" : latestCompleted ? "emerald" : "blue"}
            />
            <StatCard
              label="Questions Answered"
              value={
                existingInProgress
                  ? `${existingInProgress.answeredCount || 0} / 30`
                  : latestCompleted
                  ? "30 / 30"
                  : "0 / 30"
              }
              hint="Official 30-item interest profiler"
              icon={ListChecks}
              tone="neutral"
            />
            <StatCard
              label="Estimated Time"
              value="~5–10 mins"
              hint="Clearly labelled estimate"
              icon={Clock}
              tone="neutral"
            />
          </section>

          {/* Active Session Resume Banner if an in-progress session exists */}
          {existingInProgress && (
            <div className="flex flex-col gap-4 rounded-2xl border border-amber-200 bg-amber-50/70 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white shadow-xs">
                  <Play className="h-5 w-5 fill-current" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-amber-950">
                    Active Assessment in Progress
                  </h2>
                  <p className="mt-0.5 text-xs text-amber-800">
                    You have an unfinished assessment with{" "}
                    <span className="font-semibold">
                      {existingInProgress.answeredCount || 0} of 30 questions
                    </span>{" "}
                    saved. You can pick up right where you left off.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleStartOrResume}
                disabled={isStarting}
                className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-amber-700 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 self-start sm:self-auto"
              >
                {isStarting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Resuming Session...
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5 fill-current" />
                    Resume Assessment
                  </>
                )}
              </button>
            </div>
          )}

          {/* Main Introduction Card */}
          <section className="flex flex-col rounded-xl border border-slate-200 bg-white p-6 shadow-xs sm:p-7">
            <div className="max-w-3xl space-y-4">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                <Sparkles className="h-3 w-3" />
                O*NET Web Services Version 2.0 Integration
              </div>

              <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                Discover Your Vocational Profile with the Official Mini-IP
              </h2>

              <p className="text-sm leading-relaxed text-slate-600">
                The O*NET Interest Profiler (Mini-IP) measures your level of interest in 30 diverse work activities. By rating how much you would enjoy each activity, the system identifies your unique combination of vocational traits based on Dr. John Holland’s respected RIASEC model.
              </p>

              {/* Guidelines Grid */}
              <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-3">
                <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                    <ListChecks className="h-4 w-4 text-blue-600" />
                    30 Work Activities
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    Rate each task on a 5-point scale from Strongly Dislike to Strongly Like.
                  </p>
                </div>

                <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                    <HelpCircle className="h-4 w-4 text-emerald-600" />
                    Interests, Not Skills
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    Focus on whether you would enjoy the activity, regardless of current training or salary.
                  </p>
                </div>

                <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                    <Clock className="h-4 w-4 text-amber-600" />
                    ~5–10 Minutes
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    Clearly labelled estimate. You can save your progress and return anytime.
                  </p>
                </div>
              </div>

              {/* Start / Action Controls */}
              <div className="flex flex-wrap items-center gap-3 pt-4">
                <button
                  type="button"
                  onClick={handleStartOrResume}
                  disabled={isStarting}
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-xs hover:bg-blue-700 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
                >
                  {isStarting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Loading Official Questions...
                    </>
                  ) : existingInProgress ? (
                    <>
                      <Play className="h-4 w-4 fill-current" />
                      Resume Assessment ({existingInProgress.answeredCount || 0}/30)
                    </>
                  ) : (
                    <>
                      Start Assessment
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>

                {latestCompleted && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveAssessmentDoc(latestCompleted);
                      setViewMode("results");
                    }}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 shadow-xs hover:bg-slate-50 transition"
                  >
                    <FileCheck2 className="h-4 w-4 text-slate-500" />
                    View Latest Results
                  </button>
                )}
              </div>

              {questionsError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{questionsError}</span>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Six Dimensions Breakdown Cards */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
            <div className="mb-4">
              <h2 className="text-base font-semibold text-slate-900">
                The Six Holland (RIASEC) Dimensions
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Your answers determine your alignment with each of these six vocational interest areas.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {RIASEC_DIMENSIONS.map((dimension) => (
                <div
                  key={dimension.code}
                  className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 transition hover:bg-slate-50"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-50 text-xs font-bold text-blue-700 border border-blue-200">
                      {dimension.code}
                    </span>
                    <h3 className="text-sm font-semibold text-slate-900">
                      {dimension.name}
                    </h3>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-600">
                    {dimension.summary}
                  </p>
                </div>
              ))}
            </div>
          </section>
        </>
      )}

      {/* VIEW MODE 2: ACTIVE QUESTION RUNNER */}
      {viewMode === "assessment" && (
        <div className="space-y-5">
          {/* Top Progress and Autosave status */}
          <RiasecProgress
            currentIndex={currentQuestionIndex}
            totalQuestions={questions.length || 30}
            answeredCount={answeredCount}
            saveStatus={saveStatus}
          />

          {/* Question Card */}
          <RiasecQuestionCard
            question={currentQuestion}
            currentIndex={currentQuestionIndex}
            totalQuestions={questions.length || 30}
            answerOptions={answerOptions}
            selectedValue={answers[currentQuestionIndex + 1] ?? null}
            onSelectAnswer={handleSelectAnswer}
            onPrevious={handlePrevious}
            onNext={handleNext}
            onReview={() => setIsReviewOpen(true)}
            answers={answers}
            onJumpToQuestion={handleJumpToQuestion}
            isLastQuestion={currentQuestionIndex === (questions.length || 30) - 1}
            allAnswered={isAllAnswered}
            isSaving={saveStatus === "saving"}
          />

          {/* Exit / Save for Later Action */}
          <div className="flex items-center justify-between text-xs text-slate-500 px-1">
            <button
              type="button"
              onClick={() => {
                flushPendingSaves();
                setViewMode("intro");
              }}
              className="inline-flex items-center gap-1.5 text-slate-600 hover:text-slate-900 font-medium transition"
            >
              ← Save & Return to Overview
            </button>

            <span className="text-[11px] text-slate-400">
              Progress is continuously autosaved to your student profile
            </span>
          </div>
        </div>
      )}

      {/* VIEW MODE 3: RESULTS COMPLETION VIEW */}
      {viewMode === "results" && (
        <RiasecResultsView
          assessment={activeAssessmentDoc}
          history={history}
          onSelectAssessment={handleSelectHistoricalAssessment}
          onRetake={handleStartOrResume}
          onBackToOverview={() => setViewMode("intro")}
        />
      )}

      {/* Review & Confirmation Modal */}
      <RiasecReviewModal
        isOpen={isReviewOpen}
        onClose={() => setIsReviewOpen(false)}
        totalQuestions={questions.length || 30}
        answers={answers}
        onSubmit={handleSubmitAssessment}
        onJumpToQuestion={handleJumpToQuestion}
        isSubmitting={isSubmitting}
        submitError={submitError}
      />
    </div>
  );
}
