import {
  Bell,
  ChevronDown,
  ChevronRight,
  LogOut,
  Menu,
  Settings,
  TrendingUp,
  User,
  UserCircle
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";

/**
 * Top navigation header displaying contextual page title, breadcrumbs,
 * visual notification popover, and student profile menu.
 */
export default function Topbar({ title, breadcrumbs = [], onMenuOpen }) {
  const { student, logout } = useAuth();
  const navigate = useNavigate();
  const [openMenu, setOpenMenu] = useState(null); // "notifications" | "profile" | null
  const actionsRef = useRef(null);

  function handleLogout() {
    setOpenMenu(null);
    logout();
    navigate("/login", { replace: true });
  }

  useEffect(() => {
    if (!openMenu) return undefined;

    function handleClickOutside(event) {
      if (actionsRef.current && !actionsRef.current.contains(event.target)) {
        setOpenMenu(null);
      }
    }

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setOpenMenu(null);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [openMenu]);

  function toggleMenu(name) {
    setOpenMenu((prev) => (prev === name ? null : name));
  }

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-xs sm:px-6 lg:px-8">
      {/* Left: Mobile Trigger + Breadcrumb & Page Title */}
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onMenuOpen}
          className="inline-flex items-center justify-center rounded-lg border border-slate-200 p-2 text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 lg:hidden"
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="min-w-0">
          {breadcrumbs.length > 0 ? (
            <nav aria-label="Breadcrumb" className="hidden items-center gap-1 text-xs text-slate-500 sm:flex">
              {breadcrumbs.map((crumb, index) => {
                const isLast = index === breadcrumbs.length - 1;
                return (
                  <span key={`${crumb.label}-${index}`} className="flex items-center gap-1">
                    {index > 0 ? (
                      <ChevronRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    ) : null}
                    {crumb.path && !isLast ? (
                      <Link
                        to={crumb.path}
                        className="rounded transition-colors hover:text-blue-600 focus-visible:outline-2 focus-visible:outline-blue-600"
                      >
                        {crumb.label}
                      </Link>
                    ) : (
                      <span className={isLast ? "font-medium text-slate-700" : ""}>
                        {crumb.label}
                      </span>
                    )}
                  </span>
                );
              })}
            </nav>
          ) : null}
          <p className="truncate text-sm font-semibold text-slate-900 sm:text-base">{title}</p>
        </div>
      </div>

      {/* Right: Visual Notification Icon & Student Profile Menu */}
      <div ref={actionsRef} className="relative flex shrink-0 items-center gap-2 sm:gap-3">
        {/* Notifications (visual only) */}
        <div className="relative">
          <button
            type="button"
            onClick={() => toggleMenu("notifications")}
            aria-label="Notifications"
            aria-expanded={openMenu === "notifications"}
            aria-haspopup="true"
            className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            <Bell className="h-4 w-4" aria-hidden="true" />
          </button>

          {openMenu === "notifications" ? (
            <div
              role="dialog"
              aria-label="Notifications"
              className="absolute right-0 mt-2 w-72 rounded-xl border border-slate-200 bg-white p-4 shadow-lg"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <p className="text-sm font-semibold text-slate-900">Notifications</p>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                  0 unread
                </span>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-slate-600">
                No notifications yet. Reminders for profile setup, assessment milestones, and career updates will appear here.
              </p>
            </div>
          ) : null}
        </div>

        {/* Student Profile Menu */}
        <div className="relative">
          <button
            type="button"
            onClick={() => toggleMenu("profile")}
            aria-expanded={openMenu === "profile"}
            aria-haspopup="menu"
            className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-left transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-50 text-blue-600">
              <User className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <span className="hidden max-w-36 truncate text-xs font-medium text-slate-700 sm:inline">
              {student?.fullName || "Student Menu"}
            </span>
            <ChevronDown className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          </button>

          {openMenu === "profile" ? (
            <div
              role="menu"
              aria-label="Student profile menu"
              className="absolute right-0 mt-2 w-60 rounded-xl border border-slate-200 bg-white py-1.5 shadow-lg"
            >
              <div className="border-b border-slate-100 px-3.5 py-2.5">
                <p className="truncate text-xs font-semibold text-slate-900">
                  {student?.fullName || "Student Workspace"}
                </p>
                <p className="mt-0.5 truncate text-[11px] text-slate-500">
                  {student?.email || "Authenticated"}
                </p>
              </div>
              <div className="py-1">
                <Link
                  to="/profile"
                  role="menuitem"
                  onClick={() => setOpenMenu(null)}
                  className="flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-blue-600"
                >
                  <UserCircle className="h-4 w-4 text-slate-400" aria-hidden="true" />
                  <span>My Profile</span>
                </Link>
                <Link
                  to="/progress"
                  role="menuitem"
                  onClick={() => setOpenMenu(null)}
                  className="flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-blue-600"
                >
                  <TrendingUp className="h-4 w-4 text-slate-400" aria-hidden="true" />
                  <span>My Progress</span>
                </Link>
                <Link
                  to="/settings"
                  role="menuitem"
                  onClick={() => setOpenMenu(null)}
                  className="flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-blue-600"
                >
                  <Settings className="h-4 w-4 text-slate-400" aria-hidden="true" />
                  <span>Settings</span>
                </Link>
              </div>
              <div className="border-t border-slate-100 pt-1">
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleLogout}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-medium text-red-600 transition-colors hover:bg-red-50"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}

