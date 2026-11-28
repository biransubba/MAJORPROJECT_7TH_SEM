import { Compass } from "lucide-react";

/**
 * Shared centered authentication shell matching the dashboard's blue/white/slate palette.
 */
export default function AuthLayout({ title, subtitle, children, footer }) {
  return (
    <div className="flex min-h-screen flex-col justify-center bg-slate-50 px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600 text-white shadow-xs">
            <Compass className="h-6 w-6" aria-hidden="true" />
          </div>
          <p className="mt-3 text-xs font-semibold tracking-wider text-blue-600 uppercase">
            CareerPath AI
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
          {subtitle ? (
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{subtitle}</p>
          ) : null}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs sm:p-7">
          {children}
        </div>

        {footer ? <div className="mt-5 text-center text-sm text-slate-600">{footer}</div> : null}
      </div>
    </div>
  );
}

