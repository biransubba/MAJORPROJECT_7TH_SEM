import { useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import Sidebar from "../components/Sidebar";
import Topbar from "../components/Topbar";
import { getRouteMeta } from "../constants/navigation";

/**
 * Shared application layout combining the collapsible Sidebar, sticky Topbar,
 * and responsive main content canvas.
 */
export default function DashboardLayout({ children }) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const { pathname } = useLocation();
  const routeMeta = getRouteMeta(pathname);

  useEffect(() => {
    setMobileNavOpen(false);
    document.title = `${routeMeta.title} | CareerPath AI`;
  }, [pathname, routeMeta.title]);

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-blue-600 focus:px-3 focus:py-2 focus:text-xs focus:font-medium focus:text-white"
      >
        Skip to main content
      </a>

      <Sidebar isOpen={mobileNavOpen} onClose={() => setMobileNavOpen(false)} />

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          title={routeMeta.title}
          breadcrumbs={routeMeta.breadcrumbs}
          onMenuOpen={() => setMobileNavOpen(true)}
        />

        <main id="main-content" className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children || <Outlet />}
        </main>
      </div>
    </div>
  );
}
