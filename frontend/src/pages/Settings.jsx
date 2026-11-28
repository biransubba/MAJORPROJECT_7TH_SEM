import { Bell, Info, Lock, LogOut, UserCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import PageHeader from "../components/PageHeader";
import { useAuth } from "../hooks/useAuth";
import { getBackendHealth } from "../services/healthService";

/**
 * Settings page providing account summary, backend health status, visual notification toggles, and privacy information.
 */
export default function Settings() {
  const { student, logout } = useAuth();
  const navigate = useNavigate();
  const [assessmentReminders, setAssessmentReminders] = useState(true);
  const [recommendationAlerts, setRecommendationAlerts] = useState(true);
  const [serviceHealth, setServiceHealth] = useState({
    loading: true,
    backendStatus: "Checking...",
    databaseStatus: "Checking..."
  });

  useEffect(() => {
    const controller = new AbortController();

    async function checkHealth() {
      try {
        const data = await getBackendHealth({ signal: controller.signal });
        setServiceHealth({
          loading: false,
          backendStatus: data?.backend?.ready ? "Connected" : "Unavailable",
          databaseStatus: data?.database?.connected
            ? `Connected (${data.database.name || "MongoDB"})`
            : `Unavailable (${data?.database?.status || "disconnected"})`
        });
      } catch (error) {
        if (controller.signal.aborted) return;
        setServiceHealth({
          loading: false,
          backendStatus: "Unavailable",
          databaseStatus: "Unavailable (backend unreachable)"
        });
      }
    }

    checkHealth();
    return () => controller.abort();
  }, []);

  return (
    <div className="space-y-6">
      <PageHeader
        badge="Preferences"
        title="Settings"
        description="Review account preferences, notification options, and data privacy controls."
      />

      <div className="flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3.5 text-sm text-blue-900">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
        <p className="text-xs leading-relaxed sm:text-sm">
          Settings preferences operate as a local UI preview until user authentication and backend persistence are enabled.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Account Overview */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
            <UserCheck className="h-4 w-4 text-blue-600" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-900">Account &amp; Workspace</h2>
          </div>

          <dl className="mt-4 divide-y divide-slate-100 text-xs">
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-slate-500">Signed-In Student</dt>
              <dd className="font-medium text-slate-900">{student?.email || "—"}</dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-slate-500">Authentication Status</dt>
              <dd className="font-medium text-blue-700">Authenticated (JWT)</dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-slate-500">Backend API</dt>
              <dd className="font-medium text-slate-700">
                {serviceHealth.loading ? "Checking..." : serviceHealth.backendStatus}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-slate-500">Database Connection</dt>
              <dd className="font-medium text-slate-700">
                {serviceHealth.loading ? "Checking..." : serviceHealth.databaseStatus}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-slate-500">Linked Profile</dt>
              <dd>
                <Link to="/profile" className="font-medium text-blue-600 hover:text-blue-700">
                  Go to My Profile
                </Link>
              </dd>
            </div>
          </dl>

          <div className="mt-4 flex justify-end border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={() => {
                logout();
                navigate("/login", { replace: true });
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-600 transition-colors hover:bg-red-50"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        </section>

        {/* Notification Preferences */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2.5">
              <Bell className="h-4 w-4 text-blue-600" aria-hidden="true" />
              <h2 className="text-base font-semibold text-slate-900">Notification Preferences</h2>
            </div>
            <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-500">
              Preview Only
            </span>
          </div>

          <div className="mt-4 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-slate-900">Assessment Reminders</p>
                <p className="text-xs text-slate-500">
                  Receive prompts for incomplete academic or RIASEC steps.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={assessmentReminders}
                aria-label="Toggle Assessment Reminders"
                onClick={() => setAssessmentReminders((prev) => !prev)}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
                  assessmentReminders ? "bg-blue-600" : "bg-slate-200"
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    assessmentReminders ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </button>
            </div>

            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-slate-900">Recommendation Updates</p>
                <p className="text-xs text-slate-500">
                  Notify when new career matches or insights are generated.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={recommendationAlerts}
                aria-label="Toggle Recommendation Updates"
                onClick={() => setRecommendationAlerts((prev) => !prev)}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
                  recommendationAlerts ? "bg-blue-600" : "bg-slate-200"
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    recommendationAlerts ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </button>
            </div>
          </div>
        </section>

        {/* Security & Privacy */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-2">
          <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
            <Lock className="h-4 w-4 text-blue-600" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-900">Security &amp; Integration Architecture</h2>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-slate-600 sm:text-sm">
            External service credentials (such as O*NET Web Services keys and database URIs) are stored exclusively on the backend server. No sensitive credentials or unverified predictions are stored or synthesized in the browser client.
          </p>
        </section>
      </div>
    </div>
  );
}

