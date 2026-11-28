import { ArrowRight, CheckCircle2, Clock, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";

/**
 * Career card displayed in the career exploration grid.
 * @param {{ career: Object }} props
 */
export default function CareerCard({ career }) {
  const isVerified = career.overallVerificationStatus === "verified";
  const ncoCode = career.indianClassification?.ncoCode;
  const hollandCode = career.riasec?.riasecCode;
  const mappingConfidence = career.indianClassification?.mappingConfidence;

  // Confidence color map
  const confidenceColorMap = {
    direct: "bg-emerald-50 text-emerald-700 border-emerald-200",
    close: "bg-blue-50 text-blue-700 border-blue-200",
    broad: "bg-amber-50 text-amber-700 border-amber-200",
    custom_indian: "bg-purple-50 text-purple-700 border-purple-200"
  };

  const confidenceBadgeClass =
    confidenceColorMap[mappingConfidence] || "bg-slate-50 text-slate-700 border-slate-200";

  return (
    <div className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md">
      <div>
        {/* Top Badges Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
          <span className="inline-flex items-center rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
            {career.domain}
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
              isVerified
                ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20"
                : "bg-amber-50 text-amber-700 ring-1 ring-amber-600/20"
            }`}
          >
            {isVerified ? (
              <>
                <CheckCircle2 className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                Verified
              </>
            ) : (
              <>
                <Clock className="h-3 w-3 text-amber-600" aria-hidden="true" />
                Under Review
              </>
            )}
          </span>
        </div>

        {/* Title & SubDomain */}
        <h3 className="text-base font-bold text-slate-900 group-hover:text-blue-600 transition-colors">
          <Link to={`/careers/${career.occupationId}`} className="focus:outline-hidden">
            {career.occupationTitle}
          </Link>
        </h3>
        {career.subDomain && (
          <p className="mt-0.5 text-xs font-medium text-slate-500">
            {career.subDomain}
          </p>
        )}

        {/* Description */}
        <p className="mt-2.5 line-clamp-3 text-xs leading-relaxed text-slate-600">
          {career.shortDescription || career.detailedDescription}
        </p>

        {/* Alternative Titles (if any, max 2) */}
        {career.alternativeTitles && career.alternativeTitles.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1">
            {career.alternativeTitles.slice(0, 2).map((alt, idx) => (
              <span
                key={idx}
                className="inline-block truncate max-w-[180px] rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600"
                title={alt}
              >
                {alt}
              </span>
            ))}
            {career.alternativeTitles.length > 2 && (
              <span className="text-[10px] text-slate-400 self-center">
                +{career.alternativeTitles.length - 2} more
              </span>
            )}
          </div>
        )}
      </div>

      {/* Bottom Metadata & Link */}
      <div className="mt-5 border-t border-slate-100 pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
          <div className="flex flex-wrap items-center gap-1.5">
            {ncoCode && (
              <span
                className="font-mono rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-medium text-slate-700"
                title={`NCO-2015 Code: ${ncoCode}`}
              >
                NCO {ncoCode}
              </span>
            )}
            {hollandCode ? (
              <span
                className="font-mono inline-flex items-center gap-0.5 rounded border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 font-bold text-indigo-700"
                title={`RIASEC Code: ${hollandCode}`}
              >
                <Sparkles className="h-2.5 w-2.5 text-indigo-500" aria-hidden="true" />
                {hollandCode}
              </span>
            ) : (
              <span
                className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${confidenceBadgeClass}`}
                title="Specialized Indian Cadre (No US RIASEC equivalent)"
              >
                Custom Cadre
              </span>
            )}
          </div>

          <Link
            to={`/careers/${career.occupationId}`}
            className="inline-flex items-center gap-1 font-semibold text-blue-600 group-hover:text-blue-700 text-xs transition-colors"
          >
            Details
            <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </div>
  );
}
