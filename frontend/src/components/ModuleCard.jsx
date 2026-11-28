import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";

/**
 * Reusable module overview card with status badge, empty-state notice, and route link.
 */
export default function ModuleCard({
  moduleTag,
  title,
  description,
  status = "Pending",
  icon: Icon,
  emptyMessage,
  actionLabel = "Open module",
  actionTo
}) {
  return (
    <article className="flex h-full flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
      <div>
        <div className="flex flex-wrap items-start justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-3">
            {Icon ? (
              <div
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-blue-100 bg-blue-50 text-blue-600"
                aria-hidden="true"
              >
                <Icon className="h-5 w-5" />
              </div>
            ) : null}
            <div>
              {moduleTag ? (
                <span className="block text-xs font-medium text-blue-600">{moduleTag}</span>
              ) : null}
              <h2 className="text-base font-semibold text-slate-900">{title}</h2>
            </div>
          </div>

          <span className="inline-flex shrink-0 items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-600">
            {status}
          </span>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-slate-600">{description}</p>

        {emptyMessage ? (
          <div className="mt-4 rounded-lg border border-dashed border-slate-200 bg-slate-50 px-3.5 py-3 text-xs leading-relaxed text-slate-600">
            {emptyMessage}
          </div>
        ) : null}
      </div>

      {actionTo ? (
        <div className="mt-5 border-t border-slate-100 pt-3.5">
          <Link
            to={actionTo}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 transition-colors hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            <span>{actionLabel}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      ) : null}
    </article>
  );
}

