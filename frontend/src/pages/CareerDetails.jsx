import {
  AlertCircle,
  ArrowLeft,
  Award,
  BookOpen,
  Briefcase,
  Building,
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  ExternalLink,
  GraduationCap,
  Layers,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Wrench
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import RiasecBenchmarkBar from "../components/career/RiasecBenchmarkBar";
import EmptyState from "../components/EmptyState";
import { useAuth } from "../hooks/useAuth";
import { fetchCareerBySlug } from "../services/careerService";

/**
 * Safely normalizes a value that could be an Array of strings/objects, a single string, or undefined.
 * Filters out blank/empty entries so empty containers never render blank headings.
 * @param {Array|string|null|undefined} value
 * @returns {string[]}
 */
function toArray(value) {
  if (!value) return [];
  if (Array.isArray(value)) {
    return value
      .map((item) => {
        if (!item) return "";
        if (typeof item === "string") return item.trim();
        if (typeof item === "object") {
          return String(
            item.name ||
              item.examName ||
              item.streamName ||
              item.degreeName ||
              item.certificationName ||
              item.qualificationName ||
              item.title ||
              item.typicalRole ||
              ""
          ).trim();
        }
        return String(item).trim();
      })
      .filter(Boolean);
  }
  if (typeof value === "string") {
    if (value.includes("\n")) {
      return value.split("\n").map((s) => s.trim()).filter(Boolean);
    }
    return value.trim() ? [value.trim()] : [];
  }
  return [String(value)].filter(Boolean);
}

/**
 * Safely resolves a raw array without coercing valid structured items into strings.
 * @param {any} value
 * @returns {Array}
 */
function toItemList(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value.filter(Boolean);
  return [value];
}

/**
 * Safely resolves a human-readable display string from an item that could be a string or object.
 * @param {any} item
 * @returns {string}
 */
function getEntityName(item) {
  if (!item) return "";
  if (typeof item === "string") return item;
  if (typeof item === "object") {
    return (
      item.name ||
      item.examName ||
      item.streamName ||
      item.degreeName ||
      item.certificationName ||
      item.qualificationName ||
      item.typicalRole ||
      item.typicalDesignation ||
      item.title ||
      ""
    );
  }
  return String(item);
}

export default function CareerDetails() {
  const { occupationId } = useParams();
  const navigate = useNavigate();
  const { student } = useAuth();

  const [career, setCareer] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    let isMounted = true;
    async function loadCareerDetails() {
      if (!occupationId) return;
      setLoading(true);
      setError(null);
      setNotFound(false);

      try {
        const response = await fetchCareerBySlug(occupationId);
        if (isMounted) {
          if (response?.success && response.data) {
            setCareer(response.data);
          } else {
            setNotFound(true);
          }
        }
      } catch (err) {
        if (isMounted) {
          if (err.status === 404) {
            setNotFound(true);
          } else {
            setError(err.message || "Failed to load career details.");
          }
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    loadCareerDetails();
    window.scrollTo({ top: 0, behavior: "smooth" });

    return () => {
      isMounted = false;
    };
  }, [occupationId]);

  // Loading State
  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-6 w-32 animate-pulse rounded bg-slate-200" />
        <div className="h-40 animate-pulse rounded-2xl bg-white p-6 shadow-xs border border-slate-200" />
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          <div className="h-64 animate-pulse rounded-2xl bg-white shadow-xs border border-slate-200" />
          <div className="h-64 animate-pulse rounded-2xl bg-white shadow-xs border border-slate-200" />
          <div className="h-64 animate-pulse rounded-2xl bg-white shadow-xs border border-slate-200" />
        </div>
      </div>
    );
  }

  // 404 Not Found State
  if (notFound) {
    return (
      <div className="space-y-6">
        <Link
          to="/careers"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-blue-600 transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Career Explorer
        </Link>
        <div className="rounded-2xl border border-slate-200 bg-white p-10 shadow-xs text-center">
          <EmptyState
            icon={BookOpen}
            title="Career Occupation Not Found"
            description={`We could not locate an occupation record with identifier '${occupationId}'. It may have been renamed or moved.`}
            actionLabel="Return to All Careers"
            actionTo="/careers"
          />
        </div>
      </div>
    );
  }

  // Network / Server Error State
  if (error || !career) {
    return (
      <div className="space-y-6">
        <Link
          to="/careers"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-blue-600 transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Career Explorer
        </Link>
        <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-red-900 flex items-start gap-3">
          <AlertCircle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
          <div className="flex-1">
            <h3 className="font-semibold text-red-900">Error Loading Career Record</h3>
            <p className="mt-1 text-xs text-red-700">{error || "Unknown server error."}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700"
            >
              <RefreshCw className="h-3 w-3" />
              Reload Record
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isVerified = career.overallVerificationStatus === "verified";
  const nco = career.indianClassification || {};
  const riasec = career.riasec || {};
  const pathways = career.educationPathways || {};
  const skills = career.skillsAndKnowledge || {};
  const info = career.careerInfo || {};
  const sources = career.sources || [];
  const studentStage = student?.educationLevel || "";
  const studentStream = student?.courseOrStream || "";

  const class10StreamChoices = toItemList(pathways.class10?.streamChoices);
  const class10Subjects = toArray(pathways.class10?.relevantSchoolSubjects);
  const hasClass10Data = Boolean(
    pathways.class10?.nextStage ||
      class10StreamChoices.length > 0 ||
      class10Subjects.length > 0 ||
      pathways.class10?.guidanceNotes
  );

  const class12Exams = toItemList(pathways.class12?.entranceExaminations);
  const class12Streams = toItemList(pathways.class12?.relevantStreams);
  const class12UgPathways = toArray(pathways.class12?.undergraduatePathways);
  const class12AltPathways = toArray(pathways.class12?.alternativePathways);
  const hasClass12Data = Boolean(
    class12Streams.length > 0 ||
      class12UgPathways.length > 0 ||
      class12Exams.length > 0 ||
      class12AltPathways.length > 0 ||
      pathways.class12?.guidanceNotes
  );

  const collegeDegrees = toItemList(pathways.college?.relevantDegrees);
  const collegeSpecs = toArray(pathways.college?.specializations);
  const collegePgOptions = toArray(pathways.college?.postgraduateOptions);
  const collegeCerts = toItemList(pathways.college?.certifications);
  const collegeProfQuals = toItemList(pathways.college?.professionalQualifications);
  const hasCollegeData = Boolean(
    collegeDegrees.length > 0 ||
      collegeSpecs.length > 0 ||
      collegePgOptions.length > 0 ||
      collegeCerts.length > 0 ||
      collegeProfQuals.length > 0 ||
      pathways.college?.guidanceNotes
  );

  const isStage1Active = studentStage === "Class 10";
  const isStage2Active = studentStage === "Class 12";
  const isStage3Active = studentStage === "College";

  return (
    <div className="space-y-8 pb-12">
      {/* Top Back Navigation Links */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <Link
            to="/career-recommendations"
            className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/60 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100 transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Recommendations
          </Link>
          <Link
            to="/careers"
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Career Explorer
          </Link>
        </div>
      </div>

      {/* =========================================================================
          SECTION 1: CAREER OVERVIEW HEADER
          ========================================================================= */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                {career.domain}
              </span>
              {career.subDomain && (
                <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                  {career.subDomain}
                </span>
              )}
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                  isVerified
                    ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20"
                    : "bg-amber-50 text-amber-700 ring-1 ring-amber-600/20"
                }`}
              >
                {isVerified ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    Verified Knowledge Base Record
                  </>
                ) : (
                  <>
                    <Clock className="h-3.5 w-3.5 text-amber-600" />
                    Under Expert Review
                  </>
                )}
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
              {career.occupationTitle}
            </h1>

            {/* Alternative Titles */}
            {career.alternativeTitles && career.alternativeTitles.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-xs font-medium text-slate-400">Also known as:</span>
                {career.alternativeTitles.map((alt, i) => (
                  <span
                    key={i}
                    className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600"
                  >
                    {alt}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Quick Badges / Classification Pill */}
          <div className="flex sm:flex-col items-end gap-2 shrink-0">
            {nco.ncoCode && (
              <div className="text-right">
                <span className="block text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                  National Code
                </span>
                <span className="font-mono text-xs font-bold text-slate-800 bg-slate-100 rounded px-2 py-0.5 inline-block">
                  NCO {nco.ncoCode}
                </span>
              </div>
            )}
            {riasec.riasecCode && (
              <div className="text-right">
                <span className="block text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                  RIASEC Code
                </span>
                <span className="font-mono text-xs font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded px-2 py-0.5 inline-flex items-center gap-1">
                  <Sparkles className="h-3 w-3 text-indigo-500" />
                  {riasec.riasecCode}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Detailed Description */}
        <div className="border-t border-slate-100 pt-5 space-y-3">
          <p className="text-sm sm:text-base leading-relaxed text-slate-700 font-normal">
            {career.detailedDescription || career.shortDescription}
          </p>
          {career.shortDescription && career.shortDescription !== career.detailedDescription && (
            <p className="text-xs text-slate-500 italic">
              Summary: {career.shortDescription}
            </p>
          )}
        </div>

        {/* Key Governance & Ministry Highlights */}
        {(nco.ministryOrSector || nco.typicalEmployerTypes) && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl bg-slate-50/70 p-4 border border-slate-200 text-xs">
            {nco.ministryOrSector && (
              <div>
                <span className="font-semibold text-slate-700 block">Ministry / Regulating Sector:</span>
                <span className="text-slate-600 mt-0.5 block">{nco.ministryOrSector}</span>
              </div>
            )}
            {nco.typicalEmployerTypes && (
              <div>
                <span className="font-semibold text-slate-700 block">Typical Employers / Organizations:</span>
                <span className="text-slate-600 mt-0.5 block">
                  {Array.isArray(nco.typicalEmployerTypes)
                    ? nco.typicalEmployerTypes.join(", ")
                    : nco.typicalEmployerTypes}
                </span>
              </div>
            )}
          </div>
        )}
      </section>

      {/* =========================================================================
          SECTION 2: EDUCATIONAL PATHWAYS (INDIA-ORIENTED)
          ========================================================================= */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
              <GraduationCap className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Indian Educational Pathways &amp; Progression Stages
              </h2>
              <p className="text-xs text-slate-500">
                Recommended academic choices from Secondary School (Class 10) through University, Skills, and Professional Licensure.
              </p>
            </div>
          </div>

          {studentStage && (
            <div className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-800 shrink-0">
              <Sparkles className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
              <span>
                Your Current Stage: {studentStage}
                {studentStream ? ` (${studentStream})` : ""}
              </span>
            </div>
          )}
        </div>

        {/* Personalized Current-Stage Practical Next-Step Callout */}
        {studentStage && (
          <div
            data-testid="stage-guidance-callout"
            className="rounded-xl border border-blue-200 bg-blue-50/50 p-4 text-xs text-slate-700 space-y-1.5"
          >
            <p className="font-bold text-blue-950">
              {isStage1Active && "Stage Focus (Class 10 — Beginner): Choosing Your Class 11 Stream & Foundation Subjects"}
              {isStage2Active && "Stage Focus (Class 12 — Intermediate): Subject Eligibility, Entrance Pathways & Undergraduate Degrees"}
              {isStage3Active && "Stage Focus (College — Advanced): Specializations, Certifications, Higher Studies & Job Preparation"}
            </p>
            {isStage1Active && (
              <p className="leading-relaxed">
                {pathways.class10?.nextStage
                  ? `Immediate Next Step: ${pathways.class10.nextStage}. `
                  : ""}
                {class10StreamChoices.length > 0
                  ? `Target Stream(s): ${class10StreamChoices.map(getEntityName).join(", ")}. `
                  : ""}
                {class10Subjects.length > 0
                  ? `Key School Subjects: ${class10Subjects.join(", ")}.`
                  : "Focus on core foundation subjects and confirm your Class 11 stream choice carefully as it shapes Class 12 degree eligibility."}
              </p>
            )}
            {isStage2Active && (
              <p className="leading-relaxed">
                {class12Streams.length > 0
                  ? `Required Class 12 Stream(s): ${class12Streams.map(getEntityName).join(", ")}. `
                  : ""}
                {class12UgPathways.length > 0
                  ? `Immediate Post-12th Degrees: ${class12UgPathways.slice(0, 2).join("; ")}. `
                  : ""}
                {class12Exams.length > 0
                  ? `Relevant Entrance Exams: ${class12Exams.map(getEntityName).slice(0, 3).join(", ")}.`
                  : ""}
              </p>
            )}
            {isStage3Active && (
              <p className="leading-relaxed">
                {collegeDegrees.length > 0
                  ? `Target Qualification(s): ${collegeDegrees.map(getEntityName).slice(0, 2).join("; ")}. `
                  : ""}
                {collegeSpecs.length > 0
                  ? `Specializations: ${collegeSpecs.slice(0, 2).join(", ")}. `
                  : ""}
                {toArray(skills.technicalSkills).length > 0
                  ? `Core Job-Prep Skills: ${toArray(skills.technicalSkills).slice(0, 3).join(", ")}.`
                  : ""}
              </p>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Pathway Stage 1: Class 10 (Secondary) */}
          <div
            data-testid="pathway-stage-class10"
            className={`flex flex-col justify-between rounded-xl border p-5 space-y-4 ${
              isStage1Active
                ? "border-blue-400 bg-white ring-2 ring-blue-500/20 shadow-xs"
                : "border-slate-200 bg-slate-50/40"
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center rounded-md bg-blue-100 px-2 py-0.5 text-xs font-bold text-blue-800">
                  Stage 1: Class 10
                </span>
                <span className="text-[11px] font-semibold text-blue-700">
                  {isStage1Active ? "Your Current Stage" : "Foundation"}
                </span>
              </div>

              <h3 className="mt-3 text-sm font-bold text-slate-900">
                Stream Selection &amp; Next Stage
              </h3>

              {!hasClass10Data ? (
                <p className="mt-3 rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-500 italic">
                  Class 10 pathway guidance for this occupation is not yet recorded in the knowledge base.
                </p>
              ) : (
                <>
                  {pathways.class10?.nextStage && (
                    <div className="mt-2 rounded-lg bg-white p-3 border border-slate-200 text-xs text-slate-700">
                      <span className="font-semibold text-slate-900 block">Recommended Next Step:</span>
                      <p className="mt-1 leading-relaxed">{pathways.class10.nextStage}</p>
                    </div>
                  )}

                  {class10StreamChoices.length > 0 && (
                    <div className="mt-3 text-xs space-y-1.5">
                      <span className="font-semibold text-slate-800 block">Stream Choices for Class 11:</span>
                      <ul className="space-y-2">
                        {class10StreamChoices.map((sc, i) => (
                          <li key={i} className="rounded border border-slate-200 bg-white p-2">
                            <p className="font-semibold text-blue-700">{getEntityName(sc)}</p>
                            {sc?.suitability && (
                              <p className="text-[11px] text-slate-500 mt-0.5">Suitability: {sc.suitability}</p>
                            )}
                            {sc?.notes && (
                              <p className="text-[11px] text-slate-600 mt-1 italic">{sc.notes}</p>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {class10Subjects.length > 0 && (
                    <div className="mt-3 text-xs">
                      <span className="font-semibold text-slate-800 block mb-1">Key School Subjects:</span>
                      <div className="flex flex-wrap gap-1">
                        {class10Subjects.map((subj, i) => (
                          <span key={i} className="rounded bg-slate-200/70 px-2 py-0.5 text-[11px] text-slate-700">
                            {subj}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            {pathways.class10?.guidanceNotes && (
              <div className="border-t border-slate-200 pt-3 text-[11px] text-slate-600 italic leading-relaxed">
                <span className="font-semibold not-italic text-slate-700">Guidance Note: </span>
                {pathways.class10.guidanceNotes}
              </div>
            )}
          </div>

          {/* Pathway Stage 2: Class 12 (Higher Secondary & Entrance Exams) */}
          <div
            data-testid="pathway-stage-class12"
            className={`flex flex-col justify-between rounded-xl border p-5 space-y-4 ${
              isStage2Active
                ? "border-indigo-400 bg-white ring-2 ring-indigo-500/20 shadow-xs"
                : "border-slate-200 bg-slate-50/40"
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center rounded-md bg-indigo-100 px-2 py-0.5 text-xs font-bold text-indigo-800">
                  Stage 2: Class 12
                </span>
                <span className="text-[11px] font-semibold text-indigo-700">
                  {isStage2Active ? "Your Current Stage" : "Intermediate"}
                </span>
              </div>

              <h3 className="mt-3 text-sm font-bold text-slate-900">
                Undergraduate Degrees, Exams &amp; Streams
              </h3>

              {!hasClass12Data ? (
                <p className="mt-3 rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-500 italic">
                  Class 12 pathway guidance for this occupation is not yet recorded in the knowledge base.
                </p>
              ) : (
                <>
                  {/* Relevant Streams */}
                  {class12Streams.length > 0 && (
                    <div className="mt-3 text-xs space-y-1.5">
                      <span className="font-semibold text-slate-800 block">Eligible Streams &amp; Subject Requirements:</span>
                      <ul className="space-y-1.5">
                        {class12Streams.map((st, i) => (
                          <li key={i} className="rounded bg-white p-2 border border-slate-200">
                            <p className="font-semibold text-slate-800">{getEntityName(st)}</p>
                            {st?.minimumMarksPercentage && (
                              <p className="text-[10px] text-slate-500 mt-0.5">
                                Min Marks: {st.minimumMarksPercentage}%
                              </p>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Undergraduate Pathways (immediate next step after Class 12) */}
                  {class12UgPathways.length > 0 && (
                    <div className="mt-3 text-xs space-y-1.5">
                      <span className="font-semibold text-slate-800 block">Undergraduate Degree Pathways:</span>
                      <ul className="space-y-1">
                        {class12UgPathways.map((ug, i) => (
                          <li key={i} className="rounded bg-white p-2 border border-slate-200 font-medium text-indigo-800">
                            {ug}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Entrance Examinations */}
                  {class12Exams.length > 0 && (
                    <div className="mt-3 space-y-2">
                      <span className="font-semibold text-slate-800 text-xs block">
                        Relevant Entrance Examinations:
                      </span>
                      <div className="space-y-2">
                        {class12Exams.map((exam, i) => (
                          <div key={i} className="rounded-lg bg-white p-2.5 border border-slate-200 text-xs">
                            <div className="flex items-start justify-between gap-1">
                              <p className="font-bold text-indigo-700">{getEntityName(exam)}</p>
                              {exam?.websiteUrl && (
                                <a
                                  href={exam.websiteUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-slate-400 hover:text-indigo-600 transition-colors"
                                  title="Official Exam Website"
                                >
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              )}
                            </div>
                            {exam?.conductingBody && (
                              <p className="text-[10px] text-slate-500 mt-0.5">
                                Conducting Body: <span className="font-medium text-slate-700">{exam.conductingBody}</span>
                              </p>
                            )}
                            {(exam?.frequency || exam?.typicalMonthOrTimeline) && (
                              <p className="text-[10px] text-slate-500">
                                Timeline / Frequency: <span className="font-medium text-slate-700">{exam.frequency || exam.typicalMonthOrTimeline}</span>
                              </p>
                            )}
                            {exam?.scope && (
                              <p className="text-[10px] text-slate-600 mt-0.5 italic">
                                Scope: {exam.scope}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                      <p className="text-[10px] text-slate-500 italic leading-snug">
                        Note: Exam applicability, state quotas, and percentage cutoffs vary by course and university.
                      </p>
                    </div>
                  )}

                  {/* Alternative / Lateral Entry Pathways */}
                  {class12AltPathways.length > 0 && (
                    <div className="mt-3 text-xs space-y-1.5">
                      <span className="font-semibold text-slate-800 block">Alternative &amp; Bridge Pathways:</span>
                      <ul className="space-y-1">
                        {class12AltPathways.map((alt, i) => (
                          <li key={i} className="rounded bg-white p-2 border border-slate-200 text-[11px] text-slate-700">
                            {alt}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              )}
            </div>

            {pathways.class12?.guidanceNotes && (
              <div className="border-t border-slate-200 pt-3 text-[11px] text-slate-600 italic leading-relaxed">
                <span className="font-semibold not-italic text-slate-700">Guidance Note: </span>
                {pathways.class12.guidanceNotes}
              </div>
            )}
          </div>

          {/* Pathway Stage 3: College & Degree Qualifications */}
          <div
            data-testid="pathway-stage-college"
            className={`flex flex-col justify-between rounded-xl border p-5 space-y-4 ${
              isStage3Active
                ? "border-emerald-400 bg-white ring-2 ring-emerald-500/20 shadow-xs"
                : "border-slate-200 bg-slate-50/40"
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center rounded-md bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-800">
                  Stage 3: College &amp; Advanced
                </span>
                <span className="text-[11px] font-semibold text-emerald-700">
                  {isStage3Active ? "Your Current Stage" : "Higher Education"}
                </span>
              </div>

              <h3 className="mt-3 text-sm font-bold text-slate-900">
                Degrees, Specializations, Higher Studies &amp; Job Prep
              </h3>

              {!hasCollegeData ? (
                <p className="mt-3 rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-500 italic">
                  College-level pathway guidance for this occupation is not yet recorded in the knowledge base.
                </p>
              ) : (
                <>
                  {/* Target Degrees */}
                  {collegeDegrees.length > 0 && (
                    <div className="mt-3 space-y-1.5 text-xs">
                      <span className="font-semibold text-slate-800 block">Relevant Degrees:</span>
                      <ul className="space-y-1.5">
                        {collegeDegrees.map((deg, i) => (
                          <li key={i} className="rounded bg-white p-2 border border-slate-200">
                            <p className="font-semibold text-emerald-700">{getEntityName(deg)}</p>
                            {deg?.durationYears && (
                              <p className="text-[10px] text-slate-500">Duration: {deg.durationYears} Years</p>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Specializations */}
                  {collegeSpecs.length > 0 && (
                    <div className="mt-3 space-y-1.5 text-xs">
                      <span className="font-semibold text-slate-800 block">Specializations &amp; Focus Areas:</span>
                      <div className="flex flex-wrap gap-1">
                        {collegeSpecs.map((spec, i) => (
                          <span key={i} className="rounded bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-medium text-emerald-900">
                            {spec}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Higher Studies / Postgraduate Options */}
                  {collegePgOptions.length > 0 && (
                    <div className="mt-3 space-y-1.5 text-xs">
                      <span className="font-semibold text-slate-800 block">Higher Studies &amp; Postgraduate Options:</span>
                      <ul className="space-y-1">
                        {collegePgOptions.map((pg, i) => (
                          <li key={i} className="rounded bg-white p-2 border border-slate-200 text-[11px] text-slate-700">
                            {pg}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Certifications */}
                  {collegeCerts.length > 0 && (
                    <div className="mt-3 space-y-1.5 text-xs">
                      <span className="font-semibold text-slate-800 block">Industry Certifications:</span>
                      <ul className="space-y-1">
                        {collegeCerts.map((cert, i) => (
                          <li key={i} className="rounded bg-white p-2 border border-slate-200 text-[11px]">
                            <span className="font-semibold text-slate-800">{getEntityName(cert)}</span>
                            {cert?.issuingBody && (
                              <span className="text-slate-500 block text-[10px]">Body: {cert.issuingBody}</span>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Statutory / Professional Qualifications */}
                  {collegeProfQuals.length > 0 && (
                    <div className="mt-3 space-y-1.5 text-xs">
                      <span className="font-semibold text-slate-800 block">
                        Professional Licensure &amp; Statutory Registrations:
                      </span>
                      <ul className="space-y-1">
                        {collegeProfQuals.map((pq, i) => (
                          <li key={i} className="rounded bg-white p-2 border border-emerald-200 text-[11px] font-medium text-emerald-900">
                            {getEntityName(pq)}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              )}
            </div>

            {pathways.college?.guidanceNotes && (
              <div className="border-t border-slate-200 pt-3 text-[11px] text-slate-600 italic leading-relaxed">
                <span className="font-semibold not-italic text-slate-700">Job Prep &amp; Next-Step Note: </span>
                {pathways.college.guidanceNotes}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* =========================================================================
          SECTION 3: SKILLS & KNOWLEDGE PROFILE
          ========================================================================= */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs space-y-6">
        <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
            <Wrench className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Required Skills, Knowledge &amp; Tools
            </h2>
            <p className="text-xs text-slate-500">
              Technical proficiencies, soft skills, and domain knowledge needed to succeed in this role.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Technical Skills */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-blue-600" />
              Technical &amp; Functional Skills
            </h3>
            {toArray(skills.technicalSkills).length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {toArray(skills.technicalSkills).map((skill, idx) => (
                  <span
                    key={idx}
                    className="rounded-md border border-blue-200 bg-white px-2.5 py-1 text-xs font-medium text-blue-900 shadow-2xs"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500 italic">No specific technical skills recorded.</p>
            )}
          </div>

          {/* Soft Skills */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-600" />
              Interpersonal &amp; Soft Skills
            </h3>
            {toArray(skills.softSkills).length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {toArray(skills.softSkills).map((skill, idx) => (
                  <span
                    key={idx}
                    className="rounded-md border border-emerald-200 bg-white px-2.5 py-1 text-xs font-medium text-emerald-900 shadow-2xs"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500 italic">No soft skills recorded.</p>
            )}
          </div>

          {/* Knowledge Areas */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-purple-600" />
              Foundational Knowledge Areas
            </h3>
            {toArray(skills.knowledgeAreas).length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {toArray(skills.knowledgeAreas).map((area, idx) => (
                  <span
                    key={idx}
                    className="rounded-md border border-purple-200 bg-white px-2.5 py-1 text-xs font-medium text-purple-900 shadow-2xs"
                  >
                    {area}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500 italic">No knowledge areas recorded.</p>
            )}
          </div>

          {/* Tools & Technology */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-amber-600" />
              Tools, Hardware &amp; Technologies
            </h3>
            {toArray(skills.toolsAndTechnology).length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {toArray(skills.toolsAndTechnology).map((tool, idx) => (
                  <span
                    key={idx}
                    className="rounded-md border border-amber-200 bg-white px-2.5 py-1 text-xs font-medium text-amber-900 shadow-2xs"
                  >
                    {tool}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500 italic">No specific tools or software recorded.</p>
            )}
          </div>
        </div>

        {/* Work Activities / Responsibilities */}
        {toArray(skills.workActivities).length > 0 && (
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2">
            <h3 className="text-xs font-bold text-slate-900">Typical Work Activities:</h3>
            <ul className="list-disc pl-5 text-xs text-slate-600 space-y-1">
              {toArray(skills.workActivities).map((act, i) => (
                <li key={i}>{act}</li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* =========================================================================
          SECTION 4: OCCUPATIONAL RIASEC INTEREST PROFILE
          ========================================================================= */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-purple-50 text-purple-600">
              <Compass className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Occupational RIASEC Interest Benchmark
              </h2>
              <p className="text-xs text-slate-500">
                Standardized Holland Code profile benchmarked from O*NET and authentic occupational data.
              </p>
            </div>
          </div>

          {riasec.riasecCode && (
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-xs text-slate-500">Benchmark Holland Code:</span>
              <span className="font-mono text-sm font-extrabold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg px-2.5 py-1">
                {riasec.riasecCode}
              </span>
            </div>
          )}
        </div>

        {/* Riasec Score Bars Component */}
        <RiasecBenchmarkBar riasec={riasec} />
      </section>

      {/* =========================================================================
          SECTION 5: CAREER INFORMATION & PROGRESSION
          ========================================================================= */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs space-y-6">
        <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
            <TrendingUp className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Career Environment &amp; Progression Ladder
            </h2>
            <p className="text-xs text-slate-500">
              Work conditions, employment sectors, and typical promotional milestones from entry to executive leadership.
            </p>
          </div>
        </div>

        {/* Work Environment Attributes */}
        {info.workEnvironment && (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 space-y-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
                Work Setting
              </span>
              <p className="text-xs text-slate-700 font-medium">{info.workEnvironment.setting || "Standard Office"}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 space-y-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
                Physical Demands
              </span>
              <p className="text-xs text-slate-700 font-medium">{info.workEnvironment.physicalDemands || "Low / Moderate"}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 space-y-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
                Work Pace
              </span>
              <p className="text-xs text-slate-700 font-medium">{info.workEnvironment.workPace || "Dynamic / Project-based"}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 space-y-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
                Travel Requirement
              </span>
              <p className="text-xs text-slate-700 font-medium">{info.workEnvironment.travelRequirement || "Occasional"}</p>
            </div>
          </div>
        )}

        {/* Employment Sectors */}
        {toArray(info.employmentSectors).length > 0 && (
          <div className="space-y-2">
            <h3 className="text-xs font-bold text-slate-800">Key Employment Sectors:</h3>
            <div className="flex flex-wrap gap-2">
              {toArray(info.employmentSectors).map((sector, i) => (
                <span
                  key={i}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 shadow-2xs"
                >
                  {sector}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Progression Paths Ladder */}
        <div className="space-y-3">
          <h3 className="text-xs font-bold text-slate-800">
            Career Progression Ladder:
          </h3>

          {Array.isArray(info.progressionPaths) && info.progressionPaths.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {info.progressionPaths.map((stage, i) => (
                <div
                  key={i}
                  className="relative rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-700 uppercase">
                      {stage?.stage || stage?.level || `Stage ${i + 1}`}
                    </span>
                    <span className="text-[11px] font-medium text-slate-400">
                      {stage?.experienceYears || stage?.experienceRangeYears || ""}
                    </span>
                  </div>

                  <h4 className="text-sm font-bold text-slate-900">
                    {stage?.typicalRole || stage?.typicalDesignation || stage?.title || "Progression Role"}
                  </h4>

                  {stage?.keyResponsibilities && (
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {stage.keyResponsibilities}
                    </p>
                  )}

                  {stage?.prerequisitesToAdvance && (
                    <p className="text-[11px] text-slate-500 pt-2 border-t border-slate-100">
                      <span className="font-semibold text-slate-700">Advance: </span>
                      {stage.prerequisitesToAdvance}
                    </p>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500 bg-slate-50 p-3 rounded-lg border border-slate-200 italic">
              Structured career progression stages for this occupation are not yet recorded.
            </p>
          )}
        </div>

        {/* Related Occupations */}
        {toArray(info.relatedOccupations).length > 0 && (
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <h3 className="text-xs font-bold text-slate-800">Related Occupations in Knowledge Base:</h3>
            <div className="flex flex-wrap gap-2">
              {toArray(info.relatedOccupations).map((relSlug, i) => (
                <Link
                  key={i}
                  to={`/careers/${relSlug}`}
                  className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50/50 px-3 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100 transition-colors"
                >
                  <Briefcase className="h-3 w-3" />
                  {relSlug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}
                </Link>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* =========================================================================
          SECTION 6: INDIAN NCO CLASSIFICATION & ALIGNMENT
          ========================================================================= */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs space-y-6">
        <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
            <Building className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              National Classification of Occupations (NCO-2015) &amp; Global Crosswalk
            </h2>
            <p className="text-xs text-slate-500">
              Official Indian Directorate General of Employment (DGE) hierarchical coding aligned with US O*NET-SOC standard.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Indian NCO Classification Column */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-5 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center justify-between">
              <span>Indian NCO-2015 Standard</span>
              <span className="font-mono text-xs font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                Code: {nco.ncoCode || "N/A"}
              </span>
            </h3>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between py-1 border-b border-slate-200/60">
                <span className="text-slate-500">Official NCO Title:</span>
                <span className="font-semibold text-slate-800 text-right">{nco.ncoTitle || "N/A"}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-200/60">
                <span className="text-slate-500">Division:</span>
                <span className="font-medium text-slate-700 text-right">{nco.ncoDivision || "N/A"}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-200/60">
                <span className="text-slate-500">Sub-Division:</span>
                <span className="font-medium text-slate-700 text-right">{nco.ncoSubDivision || "N/A"}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-200/60">
                <span className="text-slate-500">Group:</span>
                <span className="font-medium text-slate-700 text-right">{nco.ncoGroup || "N/A"}</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-slate-500">Unit Group:</span>
                <span className="font-medium text-slate-700 text-right">{nco.ncoUnitGroup || "N/A"}</span>
              </div>
            </div>
          </div>

          {/* O*NET & Crosswalk Column */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-5 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center justify-between">
              <span>Global O*NET Crosswalk</span>
              <span className="font-mono text-xs font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
                {riasec.onetSocCode ? `SOC: ${riasec.onetSocCode}` : "Custom Indian Cadre"}
              </span>
            </h3>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between py-1 border-b border-slate-200/60">
                <span className="text-slate-500">O*NET Official Title:</span>
                <span className="font-semibold text-slate-800 text-right">{riasec.onetTitle || "N/A"}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-200/60">
                <span className="text-slate-500">Mapping Confidence:</span>
                <span className="font-bold text-slate-800 capitalize text-right">
                  {nco.mappingConfidence || "close"}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-200/60">
                <span className="text-slate-500">Verification Status:</span>
                <span className="font-bold text-emerald-700 capitalize text-right">
                  {nco.mappingVerificationStatus || career.overallVerificationStatus}
                </span>
              </div>
              {nco.mappingEvidence && (
                <div className="pt-2 text-[11px] text-slate-600">
                  <span className="font-semibold text-slate-700 block mb-0.5">Mapping Evidence:</span>
                  <p className="leading-relaxed bg-white p-2 rounded border border-slate-200">
                    {nco.mappingEvidence}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Reviewer Notes */}
        {(career.reviewerNotes || nco.mappingReviewerNotes) && (
          <div className="rounded-xl bg-slate-50 p-4 border border-slate-200 text-xs text-slate-700 space-y-1">
            <span className="font-semibold text-slate-900 block flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5 text-blue-600" />
              Auditor / Reviewer Notes:
            </span>
            <p className="text-slate-600 leading-relaxed">
              {career.reviewerNotes || nco.mappingReviewerNotes}
            </p>
          </div>
        )}
      </section>

      {/* =========================================================================
          SECTION 7: PROVENANCE SOURCES & CITATIONS
          ========================================================================= */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs space-y-6">
        <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
            <Layers className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Authoritative Provenance Sources &amp; Citations
            </h2>
            <p className="text-xs text-slate-500">
              Official Indian ministry portals, gazette notifications, and international databases backing this record.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {sources.map((src, i) => (
            <div
              key={i}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-3"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="rounded bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-700 uppercase">
                    {src.sourceType || "Official Source"}
                  </span>
                  {src.publicationOrVersion && (
                    <span className="text-[10px] font-medium text-slate-500">
                      {src.publicationOrVersion}
                    </span>
                  )}
                </div>

                <h3 className="mt-2 text-xs font-bold text-slate-900">
                  {src.sourceName}
                </h3>

                {src.fieldsSupported && (
                  <p className="mt-1 text-[10px] text-slate-500">
                    Fields: {Array.isArray(src.fieldsSupported) ? src.fieldsSupported.join(", ") : src.fieldsSupported}
                  </p>
                )}
              </div>

              {src.sourceUrl && (
                <div className="border-t border-slate-200/60 pt-2">
                  <a
                    href={src.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-800 transition-colors"
                  >
                    <span>Visit Source Website</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Bottom Back Buttons */}
      <div className="flex flex-wrap justify-between items-center gap-3 pt-2">
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/career-recommendations"
            className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-semibold text-blue-700 shadow-xs hover:bg-blue-100 transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Recommendations
          </Link>
          <Link
            to="/careers"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50 transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Career Explorer
          </Link>
        </div>
        <span className="text-xs text-slate-400">
          Occupation ID: <span className="font-mono text-slate-600">{career.occupationId}</span>
        </span>
      </div>
    </div>
  );
}
