import {
  ArrowRight,
  Briefcase,
  CheckCircle2,
  Clock,
  Compass,
  GraduationCap,
  UserCircle
} from "lucide-react";
import { Link } from "react-router-dom";
import ChartCard from "../components/ChartCard";
import EmptyState from "../components/EmptyState";
import ModuleCard from "../components/ModuleCard";
import PageHeader from "../components/PageHeader";
import StatCard from "../components/StatCard";
import { PROJECT_MILESTONES, STUDENT_CATEGORIES } from "../constants/systemData";
import { useAuth } from "../hooks/useAuth";

/**
 * Primary Student Dashboard overview.
 * Displays authenticated student profile info and honest module empty states.
 */
export default function Dashboard() {
  const { student } = useAuth();
  const firstName = student?.fullName ? student.fullName.split(" ")[0] : "";
  const isProfileComplete = Boolean(student?.fullName && student?.educationLevel);
  const completedCount = isProfileComplete ? 1 : 0;
  const progressPercent = Math.round((completedCount / PROJECT_MILESTONES.length) * 100);

  return (
    <div className="space-y-6">
      {/* Welcome Header */}
      <PageHeader
        badge="Student Guidance Portal"
        title={firstName ? `Welcome back, ${firstName}` : "Welcome to Your Student Dashboard"}
        description="AI-Based Education and Career Recommendation System — review your student profile, complete the RIASEC interest assessment, and prepare for personalized career insights."
        actions={
          <>
            <Link
              to="/profile"
              className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            >
              {isProfileComplete ? "Manage Profile" : "Complete Profile"}
            </Link>
            <Link
              to="/riasec-assessment"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white shadow-xs transition-colors hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            >
              <span>Start Assessment</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </>
        }
      />

      {/* Top Status Summary */}
      <section aria-label="Workspace status summary">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Profile Status"
            value={isProfileComplete ? "Active" : "Setup Pending"}
            hint={student?.educationLevel || "Select your student category"}
            icon={UserCircle}
            tone="blue"
            to="/profile"
          />
          <StatCard
            label="Academic Performance"
            value="Not Assessed"
            hint="No exam records submitted"
            icon={GraduationCap}
            tone="neutral"
            to="/academic-performance"
          />
          <StatCard
            label="RIASEC Assessment"
            value="0 / 30 Questions"
            hint="O*NET Mini-IP not started"
            icon={Compass}
            tone="neutral"
            to="/riasec-assessment"
          />
          <StatCard
            label="Career Matches"
            value="Pending"
            hint="Complete assessments to unlock"
            icon={Briefcase}
            tone="neutral"
            to="/career-recommendations"
          />
        </div>
      </section>

      {/* Student Profile Overview & Project Progress */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        {/* Student Profile Overview */}
        <article className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-2">
          <div>
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-blue-100 bg-blue-50 text-blue-600">
                  <UserCircle className="h-6 w-6" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Student Profile Overview</h2>
                  <p className="text-xs text-slate-500">Account &amp; category configuration</p>
                </div>
              </div>
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                  isProfileComplete
                    ? "border-blue-100 bg-blue-50 text-blue-700"
                    : "border-slate-200 bg-slate-50 text-slate-600"
                }`}
              >
                {isProfileComplete ? "Configured" : "Not Configured"}
              </span>
            </div>

            <dl className="mt-5 divide-y divide-slate-100 rounded-lg border border-slate-100 bg-slate-50/60 px-4">
              <div className="flex items-center justify-between gap-3 py-2.5 text-xs">
                <dt className="text-slate-500">Student Name</dt>
                <dd className="truncate font-medium text-slate-900">
                  {student?.fullName || "Not set"}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3 py-2.5 text-xs">
                <dt className="text-slate-500">Education Category</dt>
                <dd className="font-medium text-slate-900">
                  {student?.educationLevel || "Not selected"}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3 py-2.5 text-xs">
                <dt className="text-slate-500">Course / Stream</dt>
                <dd className="truncate font-medium text-slate-700">
                  {student?.courseOrStream || "Not specified"}
                </dd>
              </div>
            </dl>

            <div className="mt-4">
              <p className="text-xs font-medium text-slate-500">Supported Student Categories</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {STUDENT_CATEGORIES.map((category) => (
                  <span
                    key={category.id}
                    className="inline-flex items-center rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-600"
                  >
                    {category.level} ({category.stage})
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-5 border-t border-slate-100 pt-3.5">
            <Link
              to="/profile"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 transition-colors hover:text-blue-700"
            >
              <span>{isProfileComplete ? "Edit student profile" : "Configure student profile"}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </article>

        {/* Project Progress Section */}
        <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Project Progress</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Complete each stage sequentially to unlock personalized career guidance
              </p>
            </div>
            <span className="rounded-full border border-blue-100 bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">
              {completedCount} of {PROJECT_MILESTONES.length} Completed
            </span>
          </div>

          <div className="mt-4">
            <div
              className="h-2 w-full overflow-hidden rounded-full bg-slate-100"
              role="progressbar"
              aria-valuenow={progressPercent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Overall guidance completion"
            >
              <div
                className="h-full rounded-full bg-blue-600 transition-all"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>

          <ul className="mt-4 divide-y divide-slate-100">
            {PROJECT_MILESTONES.map((milestone) => {
              const done = milestone.id === "profile" && isProfileComplete;
              const statusLabel = done ? "Completed" : milestone.status;
              return (
                <li
                  key={milestone.id}
                  className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-3">
                    <span
                      className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold ${
                        done
                          ? "border-blue-200 bg-blue-50 text-blue-700"
                          : "border-slate-200 bg-slate-50 text-slate-600"
                      }`}
                    >
                      {milestone.step}
                    </span>
                    <div>
                      <p className="text-sm font-medium text-slate-900">{milestone.title}</p>
                      <p className="text-xs text-slate-500">{milestone.description}</p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-3 pl-9 sm:pl-0">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                        done
                          ? "border-blue-100 bg-blue-50 text-blue-700"
                          : "border-slate-200 bg-slate-50 text-slate-600"
                      }`}
                    >
                      <CheckCircle2
                        className={`h-3 w-3 ${done ? "text-blue-600" : "text-slate-400"}`}
                        aria-hidden="true"
                      />
                      {statusLabel}
                    </span>
                    <Link
                      to={milestone.path}
                      className="text-xs font-medium text-blue-600 transition-colors hover:text-blue-700"
                    >
                      {done ? "View profile" : milestone.cta}
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>
        </article>
      </section>

      {/* Core Module Cards */}
      <section aria-label="Core guidance modules">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">Core Guidance Modules</h2>
          <span className="text-xs text-slate-500">Ready for integration</span>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
          <ModuleCard
            moduleTag="Module 1"
            title="Academic Performance"
            status="Pending Input"
            icon={GraduationCap}
            description="Analyze subject strengths and generate ML-assisted academic performance insights from verified exam records."
            emptyMessage="No academic records submitted yet. Add your academic information to see performance predictions."
            actionLabel="Go to Academic Performance"
            actionTo="/academic-performance"
          />

          <ModuleCard
            moduleTag="Module 2"
            title="RIASEC Assessment"
            status="Not Started"
            icon={Compass}
            description="Identify your occupational interests across Realistic, Investigative, Artistic, Social, Enterprising, and Conventional dimensions."
            emptyMessage="Complete your assessment to see your results."
            actionLabel="Open RIASEC Assessment"
            actionTo="/riasec-assessment"
          />

          <ModuleCard
            moduleTag="Module 3 & 4"
            title="Career Recommendations"
            status="Awaiting Prerequisites"
            icon={Briefcase}
            description="Explore ranked career options combining academic fit and RIASEC alignment across O*NET and Indian NCS/NCO pathways."
            emptyMessage="Complete your academic profile and RIASEC assessment to unlock tailored career recommendations."
            actionLabel="View Career Recommendations"
            actionTo="/career-recommendations"
          />
        </div>
      </section>

      {/* Recharts Visualization Placeholders */}
      <section aria-label="Analytics visualizations" className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ChartCard
          chartType="academic"
          title="Academic Performance Overview"
          subtitle="Subject scores and performance trends (Recharts ready)"
          emptyTitle="No academic metrics yet"
          emptyDescription="Submit your academic records to visualize subject analytics."
          actionLabel="Open Academic Module"
          actionTo="/academic-performance"
        />

        <ChartCard
          chartType="riasec"
          title="RIASEC Interest Profile"
          subtitle="Six-dimension Holland Code radar visualization (Recharts ready)"
          emptyTitle="No assessment results yet"
          emptyDescription="Complete your assessment to see your results."
          actionLabel="Open RIASEC Assessment"
          actionTo="/riasec-assessment"
        />
      </section>

      {/* Recent Activity Section */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Recent Activity</h2>
            <p className="text-xs text-slate-500">
              Latest updates from your profile, assessments, and recommendations
            </p>
          </div>
          <span className="shrink-0 whitespace-nowrap text-xs text-slate-400">0 events</span>
        </div>

        <EmptyState
          icon={Clock}
          title="No recent activity yet"
          description="Your profile updates, assessment completions, and generated recommendations will appear here once you begin."
          actionLabel="Set Up My Profile"
          actionTo="/profile"
        />
      </section>
    </div>
  );
}

