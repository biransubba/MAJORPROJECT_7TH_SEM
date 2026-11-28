import { CheckCircle2, Clock, Flag, ListChecks, Sparkles, TrendingUp } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import EmptyState from "../components/EmptyState";
import PageHeader from "../components/PageHeader";
import StatCard from "../components/StatCard";
import { PROJECT_MILESTONES } from "../constants/systemData";
import { useAuth } from "../hooks/useAuth";
import { getAcademicProfile } from "../services/academicService";
import { getAssessmentHistory } from "../services/riasecService";

function formatEventDate(isoDate) {
  if (!isoDate) return "";
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

/**
 * Student Progress tracking page covering milestones and historical readiness logs.
 */
export default function Progress() {
  const { student } = useAuth();
  const [academicData, setAcademicData] = useState(null);
  const [assessments, setAssessments] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    if (!student) {
      setIsLoading(false);
      return undefined;
    }

    const controller = new AbortController();
    let isMounted = true;

    async function loadProgressData() {
      setIsLoading(true);
      setLoadError("");

      const [academicResult, riasecResult] = await Promise.allSettled([
        getAcademicProfile({ signal: controller.signal }),
        getAssessmentHistory({ signal: controller.signal })
      ]);

      if (!isMounted || controller.signal.aborted) {
        return;
      }

      if (academicResult.status === "fulfilled") {
        setAcademicData(academicResult.value?.data || null);
      } else if (!academicResult.reason?.isAborted) {
        setLoadError((prev) => prev || academicResult.reason?.message || "Unable to load academic progress.");
      }

      if (riasecResult.status === "fulfilled") {
        setAssessments(Array.isArray(riasecResult.value?.assessments) ? riasecResult.value.assessments : []);
      } else if (!riasecResult.reason?.isAborted) {
        setLoadError((prev) => prev || riasecResult.reason?.message || "Unable to load assessment progress.");
      }

      setIsLoading(false);
    }

    loadProgressData();
    return () => {
      isMounted = false;
      controller.abort();
    };
  }, [student]);

  const isProfileComplete = Boolean(student?.fullName && student?.educationLevel);

  const effectiveAcademicProfile = academicData?.academicProfile ?? student?.academicProfile ?? null;
  const isAcademicComplete = Boolean(
    academicData?.analysis?.hasData ||
      (Array.isArray(effectiveAcademicProfile?.subjects) && effectiveAcademicProfile.subjects.length > 0)
  );

  const completedAssessments = useMemo(
    () => assessments.filter((item) => item?.status === "completed"),
    [assessments]
  );
  const inProgressAssessment = useMemo(
    () => assessments.find((item) => item?.status === "in_progress") || null,
    [assessments]
  );
  const hasCompletedRiasec = completedAssessments.length > 0;
  const isRecommendationsReady = isProfileComplete && hasCompletedRiasec;

  // Recommendations milestone is Ready/Unlocked when prerequisites are met,
  // but is not marked Completed unless genuinely completed.
  const completedCount = [isProfileComplete, isAcademicComplete, hasCompletedRiasec].filter(Boolean).length;
  const progressPercent = Math.round((completedCount / PROJECT_MILESTONES.length) * 100);

  let currentStageValue = "Onboarding";
  let currentStageHint = "Next step: Student Profile";
  let currentStagePath = "/profile";
  let currentStageTone = "neutral";

  if (isProfileComplete) {
    if (isRecommendationsReady && isAcademicComplete) {
      currentStageValue = "Recommendations Ready";
      currentStageHint = "Next step: Explore Career Recommendations";
      currentStagePath = "/career-recommendations";
      currentStageTone = "blue";
    } else if (isRecommendationsReady && !isAcademicComplete) {
      currentStageValue = "Academic Records Pending";
      currentStageHint = "Recommendations ready — add academic records";
      currentStagePath = "/academic-performance";
      currentStageTone = "blue";
    } else if (!isAcademicComplete && !hasCompletedRiasec) {
      currentStageValue = inProgressAssessment ? "RIASEC In Progress" : "Assessment Pending";
      currentStageHint = "Next step: Academic / RIASEC";
      currentStagePath = "/riasec-assessment";
    } else if (!hasCompletedRiasec) {
      currentStageValue = inProgressAssessment ? "RIASEC In Progress" : "Assessment Pending";
      currentStageHint = "Next step: Take RIASEC Assessment";
      currentStagePath = "/riasec-assessment";
    } else {
      currentStageValue = "Academic Records Pending";
      currentStageHint = "Next step: Submit Academic Records";
      currentStagePath = "/academic-performance";
    }
  }

  const readinessValue = isRecommendationsReady ? "Ready" : "Not Ready";
  const readinessHint = isRecommendationsReady
    ? isAcademicComplete
      ? "Profile, academic & RIASEC ready"
      : "RIASEC complete (academic optional)"
    : "Requires profile & RIASEC assessment";

  const milestonesHint = isRecommendationsReady && isAcademicComplete
    ? "All prerequisites met — explore careers"
    : isProfileComplete
      ? "Profile active — complete remaining steps"
      : "Begin with your student profile";

  const historyEvents = useMemo(() => {
    const events = [];

    for (const assessment of completedAssessments) {
      const timestamp = assessment.completedAt || assessment.updatedAt || assessment.createdAt;
      if (timestamp) {
        events.push({
          id: `riasec-completed-${assessment._id || assessment.id || timestamp}`,
          title: "Completed RIASEC Interest Assessment",
          detail: assessment.hollandCode
            ? `Holland Code: ${assessment.hollandCode}`
            : "30-question O*NET Mini-IP scored",
          timestamp,
          tone: "blue"
        });
      }
    }

    if (inProgressAssessment) {
      const timestamp = inProgressAssessment.updatedAt || inProgressAssessment.createdAt;
      if (timestamp) {
        events.push({
          id: `riasec-progress-${inProgressAssessment._id || inProgressAssessment.id || timestamp}`,
          title: "Started RIASEC Interest Assessment",
          detail: `${inProgressAssessment.answeredCount ?? inProgressAssessment.responses?.length ?? 0} of 30 responses saved`,
          timestamp,
          tone: "neutral"
        });
      }
    }

    if (isAcademicComplete && effectiveAcademicProfile?.lastUpdated) {
      const subjectCount = Array.isArray(effectiveAcademicProfile.subjects)
        ? effectiveAcademicProfile.subjects.length
        : 0;
      events.push({
        id: "academic-profile-updated",
        title: "Saved Academic Performance Profile",
        detail: subjectCount > 0 ? `${subjectCount} subject record(s) saved` : "Academic records saved",
        timestamp: effectiveAcademicProfile.lastUpdated,
        tone: "blue"
      });
    }

    if (isProfileComplete && student?.createdAt) {
      events.push({
        id: "student-profile-created",
        title: "Registered Student Profile",
        detail: `${student.educationLevel}${student.courseOrStream ? ` — ${student.courseOrStream}` : ""}`,
        timestamp: student.createdAt,
        tone: "blue"
      });
    }

    return events.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }, [completedAssessments, inProgressAssessment, isAcademicComplete, effectiveAcademicProfile, isProfileComplete, student]);

  return (
    <div className="space-y-6">
      <PageHeader
        badge="Student Journey"
        title="My Progress"
        description="Track your progress across profile setup, academic evaluation, RIASEC assessment, and career recommendations."
      />

      {loadError ? (
        <div
          role="alert"
          className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800"
        >
          {loadError}
        </div>
      ) : null}

      {/* Progress Summary Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="Milestones Completed"
          value={isLoading ? "Loading..." : `${completedCount} of ${PROJECT_MILESTONES.length}`}
          hint={milestonesHint}
          icon={ListChecks}
          tone="blue"
        />
        <StatCard
          label="Current Stage"
          value={isLoading ? "Loading..." : currentStageValue}
          hint={currentStageHint}
          icon={Flag}
          tone={currentStageTone}
          to={currentStagePath}
        />
        <StatCard
          label="Recommendation Readiness"
          value={isLoading ? "Loading..." : readinessValue}
          hint={readinessHint}
          icon={TrendingUp}
          tone={isRecommendationsReady ? "blue" : "neutral"}
          to={isRecommendationsReady ? "/career-recommendations" : undefined}
        />
      </section>

      {/* Milestone Checklist */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Guided Onboarding Checklist</h2>
            <p className="text-xs text-slate-500">
              Follow each milestone in order to generate complete career insights.
            </p>
          </div>
          <span className="rounded-full border border-blue-100 bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">
            {progressPercent}% Complete
          </span>
        </div>

        <ol className="mt-4 space-y-3">
          {PROJECT_MILESTONES.map((milestone) => {
            let done = false;
            let unlocked = false;
            let statusLabel = milestone.status;
            let ctaLabel = milestone.cta;

            if (milestone.id === "profile") {
              done = isProfileComplete;
              statusLabel = done ? "Completed" : milestone.status;
              ctaLabel = done ? "View profile" : milestone.cta;
            } else if (milestone.id === "academic") {
              done = isAcademicComplete;
              statusLabel = done ? "Completed" : milestone.status;
              ctaLabel = done ? "View records" : milestone.cta;
            } else if (milestone.id === "riasec") {
              done = hasCompletedRiasec;
              statusLabel = done ? "Completed" : inProgressAssessment ? "In Progress" : milestone.status;
              ctaLabel = done ? "View results" : inProgressAssessment ? "Resume assessment" : milestone.cta;
            } else if (milestone.id === "recommendations") {
              unlocked = isRecommendationsReady;
              statusLabel = unlocked ? "Ready / Unlocked" : milestone.status;
              ctaLabel = unlocked ? "Explore careers" : milestone.cta;
            }

            const badgeStyle = done
              ? "border-blue-100 bg-blue-50 text-blue-700"
              : unlocked
                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                : "border-slate-200 bg-white text-slate-600";

            return (
              <li
                key={milestone.id}
                className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-slate-50/50 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-3">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-blue-100 bg-blue-50 text-xs font-semibold text-blue-700">
                    {milestone.step}
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">{milestone.title}</h3>
                    <p className="mt-0.5 text-xs text-slate-600">{milestone.description}</p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-3 pl-10 sm:pl-0">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${badgeStyle}`}
                  >
                    {unlocked && !done ? (
                      <Sparkles className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                    ) : (
                      <CheckCircle2
                        className={`h-3.5 w-3.5 ${done ? "text-blue-600" : "text-slate-400"}`}
                        aria-hidden="true"
                      />
                    )}
                    {statusLabel}
                  </span>
                  <Link
                    to={milestone.path}
                    className="rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-xs font-medium text-blue-600 transition-colors hover:bg-blue-50"
                  >
                    {ctaLabel}
                  </Link>
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      {/* Activity & Milestone Log */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="border-b border-slate-100 pb-3">
          <h2 className="text-base font-semibold text-slate-900">Progress History</h2>
          <p className="text-xs text-slate-500">Timeline of completed assessments and system events</p>
        </div>

        {historyEvents.length > 0 ? (
          <ul className="mt-4 divide-y divide-slate-100">
            {historyEvents.map((event) => (
              <li
                key={event.id}
                className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-2.5">
                  <Clock
                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                      event.tone === "blue" ? "text-blue-600" : "text-slate-400"
                    }`}
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-sm font-medium text-slate-900">{event.title}</p>
                    <p className="text-xs text-slate-600">{event.detail}</p>
                  </div>
                </div>
                <time className="pl-6 text-xs text-slate-500 sm:pl-0" dateTime={event.timestamp}>
                  {formatEventDate(event.timestamp)}
                </time>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            icon={TrendingUp}
            title="No progress history recorded yet"
            description="Complete your assessment to see your results and track milestone completion over time."
            actionLabel="Configure Student Profile"
            actionTo="/profile"
          />
        )}
      </section>
    </div>
  );
}

