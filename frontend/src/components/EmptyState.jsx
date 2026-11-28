import { Inbox } from "lucide-react";
import { Link } from "react-router-dom";

/**
 * Reusable empty state block for unavailable metrics, charts, and workflow modules.
 */
export default function EmptyState({
  icon: Icon = Inbox,
  title = "No data available yet",
  description = "Complete your assessment to see your results.",
  actionLabel,
  actionTo,
  onAction,
  compact = false,
  className = ""
}) {
  const paddingClass = compact ? "px-4 py-5" : "px-6 py-10";
  const iconBoxClass = compact ? "h-10 w-10" : "h-12 w-12";
  const iconSizeClass = compact ? "h-5 w-5" : "h-6 w-6";

  return (
    <div
      className={`flex flex-col items-center justify-center text-center ${paddingClass} ${className}`.trim()}
    >
      <div
        className={`flex items-center justify-center rounded-full border border-blue-100 bg-blue-50 text-blue-600 ${iconBoxClass}`}
        aria-hidden="true"
      >
        <Icon className={iconSizeClass} />
      </div>

      <h3 className="mt-3 text-sm font-semibold text-slate-900">{title}</h3>
      {description ? (
        <p className="mt-1 max-w-md text-sm leading-relaxed text-slate-600">{description}</p>
      ) : null}

      {actionLabel && actionTo ? (
        <Link
          to={actionTo}
          className="mt-4 inline-flex items-center justify-center rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white shadow-xs transition-colors hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
        >
          {actionLabel}
        </Link>
      ) : null}

      {actionLabel && !actionTo && onAction ? (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 inline-flex items-center justify-center rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white shadow-xs transition-colors hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
        >
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
}

