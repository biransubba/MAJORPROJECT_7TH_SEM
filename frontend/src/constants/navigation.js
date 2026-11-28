import {
  BookOpen,
  Briefcase,
  Compass,
  GraduationCap,
  LayoutDashboard,
  Settings,
  TrendingUp,
  UserCircle
} from "lucide-react";

/**
 * Primary sidebar navigation items and route metadata.
 * Single source of truth used by Sidebar, Topbar breadcrumbs, and Router.
 */
export const NAV_ITEMS = [
  {
    id: "dashboard",
    label: "Dashboard",
    path: "/",
    title: "Student Dashboard",
    breadcrumb: "Dashboard",
    icon: LayoutDashboard
  },
  {
    id: "profile",
    label: "My Profile",
    path: "/profile",
    title: "My Profile",
    breadcrumb: "My Profile",
    icon: UserCircle
  },
  {
    id: "academic-performance",
    label: "Academic Performance",
    path: "/academic-performance",
    title: "Academic Performance",
    breadcrumb: "Academic Performance",
    icon: GraduationCap
  },
  {
    id: "riasec-assessment",
    label: "RIASEC Assessment",
    path: "/riasec-assessment",
    title: "RIASEC Assessment",
    breadcrumb: "RIASEC Assessment",
    icon: Compass
  },
  {
    id: "careers",
    label: "Explore Careers",
    path: "/careers",
    title: "Explore Careers",
    breadcrumb: "Explore Careers",
    icon: BookOpen
  },
  {
    id: "career-recommendations",
    label: "Career Recommendations",
    path: "/career-recommendations",
    title: "Career Recommendations",
    breadcrumb: "Career Recommendations",
    icon: Briefcase
  },
  {
    id: "progress",
    label: "My Progress",
    path: "/progress",
    title: "My Progress",
    breadcrumb: "My Progress",
    icon: TrendingUp
  },
  {
    id: "settings",
    label: "Settings",
    path: "/settings",
    title: "Settings",
    breadcrumb: "Settings",
    icon: Settings
  }
];

/**
 * Resolves Topbar title and breadcrumb trail from the current pathname.
 * @param {string} pathname
 */
export function getRouteMeta(pathname) {
  // Handle dynamic career details route
  if (pathname.startsWith("/careers/") && pathname !== "/careers") {
    return {
      title: "Career Details",
      breadcrumbs: [
        { label: "Dashboard", path: "/" },
        { label: "Explore Careers", path: "/careers" },
        { label: "Career Details", path: null }
      ]
    };
  }

  const matched = NAV_ITEMS.find((item) =>
    item.path === "/" ? pathname === "/" : pathname === item.path || pathname.startsWith(`${item.path}/`)
  );

  if (!matched) {
    return {
      title: "Page Not Found",
      breadcrumbs: [
        { label: "Dashboard", path: "/" },
        { label: "Not Found", path: null }
      ]
    };
  }

  if (matched.path === "/") {
    return {
      title: matched.title,
      breadcrumbs: [
        { label: "Student Portal", path: null },
        { label: "Dashboard", path: null }
      ]
    };
  }

  return {
    title: matched.title,
    breadcrumbs: [
      { label: "Dashboard", path: "/" },
      { label: matched.breadcrumb, path: null }
    ]
  };
}

