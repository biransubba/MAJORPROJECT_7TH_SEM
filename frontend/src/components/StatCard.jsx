import { Link } from "react-router-dom";

const TONE_STYLES = {
  blue: "border-blue-100 bg-blue-50 text-blue-600",
  neutral: "border-slate-200 bg-slate-50 text-slate-600"
};

/**
 * Reusable metric or status summary card.
 */
export default function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "blue",
  to
}) {
  const iconStyle = TONE_STYLES[tone] || TONE_STYLES.neutral;

  const content = (
    <div className="flex h-full items-start justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition-colors hover:border-slate-300">
      <div className="min-w-0">
        <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">{label}</p>
        <p className="mt-2 truncate text-lg font-semibold text-slate-900">{value}</p>
        {hint ? <p className="mt-1 text-xs text-slate-500">{hint}</p> : null}
      </div>

      {Icon ? (
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border ${iconStyle}`}
          aria-hidden="true"
        >
          <Icon className="h-5 w-5" />
        </div>
      ) : null}
    </div>
  );

  if (to) {
    return (
      <Link
        to={to}
        className="block rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
      >
        {content}
      </Link>
    );
  }

  return content;
}

