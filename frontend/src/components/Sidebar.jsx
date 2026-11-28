import { Compass, User, X } from "lucide-react";
import { useEffect } from "react";
import { Link, NavLink } from "react-router-dom";
import { NAV_ITEMS } from "../constants/navigation";
import { useAuth } from "../hooks/useAuth";

/**
 * Primary navigation sidebar with collapsible drawer behavior on tablet and mobile viewports.
 */
export default function Sidebar({ isOpen, onClose }) {
  const { student } = useAuth();
  useEffect(() => {
    if (!isOpen) return undefined;

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  return (
    <>
      {/* Mobile / tablet backdrop */}
      {isOpen ? (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 transition-opacity lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      ) : null}

      <aside
        aria-label="Sidebar navigation"
        className={`fixed inset-y-0 left-0 z-40 flex w-68 max-w-[85vw] flex-col border-r border-slate-200 bg-white transition-transform duration-200 ease-out lg:sticky lg:top-0 lg:z-10 lg:h-screen lg:w-64 lg:shrink-0 lg:translate-x-0 ${
          isOpen ? "translate-x-0 shadow-lg lg:shadow-none" : "-translate-x-full"
        }`}
      >
        {/* Brand Header */}
        <div className="flex h-16 items-center justify-between gap-3 border-b border-slate-200 px-5">
          <Link
            to="/"
            onClick={onClose}
            className="flex min-w-0 items-center gap-2.5 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            title="AI-Based Education and Career Recommendation System"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white shadow-xs">
              <Compass className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold tracking-tight text-slate-900">
                CareerPath AI
              </p>
              <p className="truncate text-[11px] text-slate-500">
                Education &amp; Career System
              </p>
            </div>
          </Link>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 lg:hidden"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav aria-label="Primary navigation" className="flex-1 overflow-y-auto px-3 py-4">
          <p className="mb-2 px-3 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
            Student Workspace
          </p>
          <ul className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.id}>
                  <NavLink
                    to={item.path}
                    end={item.path === "/"}
                    onClick={onClose}
                    className={({ isActive }) =>
                      `group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
                        isActive
                          ? "bg-blue-50 text-blue-700"
                          : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <Icon
                          className={`h-4 w-4 shrink-0 transition-colors ${
                            isActive ? "text-blue-600" : "text-slate-400 group-hover:text-slate-600"
                          }`}
                          aria-hidden="true"
                        />
                        <span className="truncate">{item.label}</span>
                      </>
                    )}
                  </NavLink>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* Bottom User Profile Summary */}
        <div className="border-t border-slate-200 p-3">
          <Link
            to="/profile"
            onClick={onClose}
            className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5 transition-colors hover:border-blue-200 hover:bg-blue-50/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-blue-100 bg-blue-50 text-blue-600">
              <User className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-slate-900">
                {student?.fullName || "Student Account"}
              </p>
              <p className="truncate text-xs text-slate-500">
                {student?.educationLevel || "Profile active"}
              </p>
            </div>
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${
                student ? "bg-blue-600" : "bg-slate-300"
              }`}
              title={student ? "Signed in" : "Profile incomplete"}
              aria-hidden="true"
            />
          </Link>
        </div>
      </aside>
    </>
  );
}

