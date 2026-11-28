import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Award,
  BookOpen,
  Briefcase,
  CheckCircle2,
  Clock,
  Compass,
  Database,
  Filter,
  GraduationCap,
  Info,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  TrendingUp,
  UserCheck,
  X
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import EmptyState from "../components/EmptyState";
import PageHeader from "../components/PageHeader";
import StatCard from "../components/StatCard";
import { useAuth } from "../hooks/useAuth";
import { fetchCareerDomains, fetchCareerRecommendations } from "../services/careerService";

/**
 * Maps categorical pathway states to readable labels and tone styling.
 */
const PATHWAY_CONFIG = {
  eligible_direct_pathway: {
    label: "Direct Pathway Eligible",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200 ring-1 ring-emerald-600/20",
    barClass: "bg-emerald-500",
    icon: CheckCircle2
  },
  pathway_compatible_education_required: {
    label: "Pathway Compatible (Degree Required)",
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200 ring-1 ring-blue-600/20",
    barClass: "bg-blue-500",
    icon: GraduationCap
  },
  exam_gated_open_stream: {
    label: "Open Across Streams (Exam Gated)",
    badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200 ring-1 ring-indigo-600/20",
    barClass: "bg-indigo-500",
    icon: Award
  },
  prerequisite_gap_ineligible_stream: {
    label: "Prerequisite Gap (Transition Required)",
    badgeClass: "bg-amber-50 text-amber-700 border-amber-200 ring-1 ring-amber-600/20",
    barClass: "bg-amber-500",
    icon: AlertTriangle
  },
  verification_required_provisional: {
    label: "Verification Pending (Provisional)",
    badgeClass: "bg-slate-50 text-slate-700 border-slate-200 ring-1 ring-slate-600/20",
    barClass: "bg-slate-500",
    icon: Clock
  }
};

/**
 * Priority order for Top 10 eligible pathway states when breaking Hybrid Score ties.
 */
const TOP_ELIGIBLE_PATHWAY_PRIORITY = {
  eligible_direct_pathway: 0,
  pathway_compatible_education_required: 1,
  exam_gated_open_stream: 2
};

/**
 * Shared client-side filter predicate applied consistently across Top 10 and operational tier tabs.
 */
function matchesCareerFilters(career, { selectedDomain, searchQuery, academicFilterActive }) {
  if (selectedDomain && career.domain !== selectedDomain) {
    return false;
  }

  if (academicFilterActive && career.academicAlignment?.status !== "strong_alignment") {
    return false;
  }

  if (searchQuery?.trim()) {
    const query = searchQuery.toLowerCase().trim();
    const titleMatch = career.occupationTitle?.toLowerCase().includes(query);
    const domainMatch = career.domain?.toLowerCase().includes(query);
    const subDomainMatch = career.subDomain?.toLowerCase().includes(query);
    const skillsMatch = career.skills?.matchedSkills?.some((s) => s.toLowerCase().includes(query));
    if (!titleMatch && !domainMatch && !subDomainMatch && !skillsMatch) {
      return false;
    }
  }

  return true;
}

/**
 * Deterministic comparator matching backend `compareEligibleCareersForRanking`.
 */
function compareTopEligibleCareers(a, b) {
  const aScore = a?.heuristicCompositeScore;
  const bScore = b?.heuristicCompositeScore;
  const aHasScore = Number.isFinite(aScore);
  const bHasScore = Number.isFinite(bScore);

  if (aHasScore !== bHasScore) {
    return aHasScore ? -1 : 1;
  }

  if (aHasScore && bHasScore && aScore !== bScore) {
    return bScore - aScore;
  }

  const priorityA = TOP_ELIGIBLE_PATHWAY_PRIORITY[a?.pathway?.status] ?? 99;
  const priorityB = TOP_ELIGIBLE_PATHWAY_PRIORITY[b?.pathway?.status] ?? 99;
  if (priorityA !== priorityB) {
    return priorityA - priorityB;
  }

  const domainMatchA = Boolean(a?.domainPreference?.isMatch);
  const domainMatchB = Boolean(b?.domainPreference?.isMatch);
  if (domainMatchA !== domainMatchB) {
    return domainMatchA ? -1 : 1;
  }

  return (a?.occupationTitle || "").localeCompare(b?.occupationTitle || "");
}

/**
 * Tab configuration for Top 10 and the 4 operational tiers.
 */
const TIER_TABS = [
  {
    id: "topRecommendations",
    label: "Top 10 Matches",
    shortLabel: "Top 10",
    description: "Your highest-ranked eligible career recommendations use a provisional Hybrid Score combining interests, academic alignment, and stage-applicable skills and preferences.",
    icon: Sparkles
  },
  {
    id: "pathwayCompatible",
    label: "Pathway-Compatible",
    shortLabel: "Compatible",
    description: "Careers directly aligned with your current educational stream and degree pipeline",
    icon: CheckCircle2
  },
  {
    id: "examGated",
    label: "Competitive Exam Pathways",
    shortLabel: "Exam-Gated",
    description: "Accessible across all Class 12 streams via national competitive entrance examinations (e.g. Law, Design, Management)",
    icon: Award
  },
  {
    id: "prerequisiteGap",
    label: "Prerequisite Gaps",
    shortLabel: "Prerequisite Gap",
    description: "Careers requiring specific statutory subject prerequisites or educational stream transitions",
    icon: AlertTriangle
  },
  {
    id: "specializedIndianCadres",
    label: "Specialized Indian Careers",
    shortLabel: "Public Cadres",
    description: "Civil services, defence commissions, and public service cadres recruited via statutory commissions (UPSC/SSB)",
    icon: Briefcase
  }
];

export default function CareerRecommendations() {
  const { student: authStudent } = useAuth();

  // Data and UI states
  const [recommendationData, setRecommendationData] = useState(null);
  const [domains, setDomains] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState(null);

  // Filter and view controls
  const [activeTab, setActiveTab] = useState("topRecommendations");
  const [selectedDomain, setSelectedDomain] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [allowIncomplete, setAllowIncomplete] = useState(false);
  const [academicFilterActive, setAcademicFilterActive] = useState(false);
  const [assessmentMissing, setAssessmentMissing] = useState(false);
  const [assessmentMissingMessage, setAssessmentMissingMessage] = useState("");

  // Load domain list for optional filter
  useEffect(() => {
    let isMounted = true;
    async function loadDomains() {
      try {
        const res = await fetchCareerDomains();
        if (isMounted && res?.success && Array.isArray(res.data)) {
          setDomains(res.data);
        }
      } catch (err) {
        console.warn("Could not load domains list:", err);
      }
    }
    loadDomains();
    return () => {
      isMounted = false;
    };
  }, []);

  // Primary fetch recommendations handler
  const loadRecommendations = useCallback(
    async (isManualRefresh = false) => {
      if (isManualRefresh) {
        setIsRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const payload = {};
        if (selectedDomain) {
          payload.targetDomain = selectedDomain;
        }
        if (allowIncomplete) {
          payload.allowIncomplete = true;
        }

        const res = await fetchCareerRecommendations(payload);

        if (res?.success && res?.data) {
          setRecommendationData(res.data);
          setAssessmentMissing(false);
          setError(null);
        } else {
          throw new Error(res?.message || "Invalid response received from recommendation service.");
        }
      } catch (err) {
        if (err.status === 422) {
          setAssessmentMissing(true);
          setAssessmentMissingMessage(
            err.details?.message ||
              err.message ||
              "Your RIASEC assessment is incomplete. Please complete all 30 questions to receive personalized recommendations."
          );
        } else {
          setError(err.message || "Failed to load personalized career recommendations. Please try again.");
        }
      } finally {
        setLoading(false);
        setIsRefreshing(false);
      }
    },
    [selectedDomain, allowIncomplete]
  );

  useEffect(() => {
    loadRecommendations();
  }, [loadRecommendations]);

  // Active tier items
  const tiers = recommendationData?.recommendationTiers || {
    pathwayCompatible: [],
    examGated: [],
    prerequisiteGap: [],
    specializedIndianCadres: []
  };

  const filterCriteria = useMemo(
    () => ({ selectedDomain, searchQuery, academicFilterActive }),
    [selectedDomain, searchQuery, academicFilterActive]
  );

  // Full ranked eligible pool used for Top 10 filtering before truncation
  const rankedEligiblePool = useMemo(() => {
    const combined = [...(tiers.pathwayCompatible || []), ...(tiers.examGated || [])].filter(
      (career) =>
        career &&
        !career.isSpecialCadre &&
        Object.hasOwn(TOP_ELIGIBLE_PATHWAY_PRIORITY, career?.pathway?.status)
    );
    return combined.sort(compareTopEligibleCareers);
  }, [tiers]);

  const topRecommendationItems = useMemo(() => {
    const hasClientSideFilter = Boolean(searchQuery.trim() || academicFilterActive);
    const backendTop = recommendationData?.topRecommendations;
    const rawTargetDomain = recommendationData?.studentSummary?.targetDomain;
    const backendDomain = rawTargetDomain && rawTargetDomain !== "Not Specified" ? rawTargetDomain : "";

    if (!hasClientSideFilter && Array.isArray(backendTop) && backendDomain === selectedDomain) {
      return backendTop.map((career, idx) => ({
        ...career,
        rank: career.rank ?? idx + 1
      }));
    }

    return rankedEligiblePool
      .filter((career) => matchesCareerFilters(career, filterCriteria))
      .slice(0, 10)
      .map((career, idx) => ({
        ...career,
        rank: idx + 1
      }));
  }, [
    recommendationData?.topRecommendations,
    recommendationData?.studentSummary?.targetDomain,
    rankedEligiblePool,
    filterCriteria,
    selectedDomain,
    searchQuery,
    academicFilterActive
  ]);

  const activeTierItems = useMemo(() => {
    if (activeTab === "topRecommendations") {
      return topRecommendationItems;
    }

    const items = tiers[activeTab] || [];
    return items.filter((career) => matchesCareerFilters(career, filterCriteria));
  }, [activeTab, topRecommendationItems, tiers, filterCriteria]);

  // Raw counts across the 4 operational tiers (preserved for summary metrics)
  const tierCounts = useMemo(
    () => ({
      topRecommendations: topRecommendationItems.length,
      pathwayCompatible: tiers.pathwayCompatible?.length || 0,
      examGated: tiers.examGated?.length || 0,
      prerequisiteGap: tiers.prerequisiteGap?.length || 0,
      specializedIndianCadres: tiers.specializedIndianCadres?.length || 0
    }),
    [topRecommendationItems, tiers]
  );

  // Persistent-filter-aware counts for navigation tab badges
  const tabBadgeCounts = useMemo(() => {
    const persistentFilters = { selectedDomain, searchQuery: "", academicFilterActive };
    const countFilteredTier = (list) =>
      (list || []).filter((career) => matchesCareerFilters(career, persistentFilters)).length;

    return {
      topRecommendations: topRecommendationItems.length,
      pathwayCompatible:
        activeTab === "pathwayCompatible" && searchQuery.trim()
          ? activeTierItems.length
          : countFilteredTier(tiers.pathwayCompatible),
      examGated:
        activeTab === "examGated" && searchQuery.trim()
          ? activeTierItems.length
          : countFilteredTier(tiers.examGated),
      prerequisiteGap:
        activeTab === "prerequisiteGap" && searchQuery.trim()
          ? activeTierItems.length
          : countFilteredTier(tiers.prerequisiteGap),
      specializedIndianCadres:
        activeTab === "specializedIndianCadres" && searchQuery.trim()
          ? activeTierItems.length
          : countFilteredTier(tiers.specializedIndianCadres)
    };
  }, [
    topRecommendationItems.length,
    tiers,
    selectedDomain,
    academicFilterActive,
    activeTab,
    searchQuery,
    activeTierItems.length
  ]);

  const studentSummary = recommendationData?.studentSummary || {
    fullName: authStudent?.fullName || "Student",
    educationLevel: authStudent?.educationLevel || "Class 12",
    courseOrStream: authStudent?.courseOrStream || "Not Specified",
    assessmentStatus: "completed"
  };

  const academicIndicator = recommendationData?.academicIndicator || null;

  return (
    <div className="space-y-6">
      {/* 1. Header Section */}
      <PageHeader
        badge="Module 4 • Multi-Signal Recommendation Engine"
        title="Personalized Career Recommendations"
        description="Evidence-based career recommendations synthesized from your psychometric RIASEC profile, statutory Indian educational pathway eligibility, and optional skill preferences."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => loadRecommendations(true)}
              disabled={loading || isRefreshing}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-blue-600 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-slate-500 ${isRefreshing ? "animate-spin" : ""}`} />
              Recalculate
            </button>
            <Link
              to="/careers"
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white shadow-xs transition-colors hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-blue-600"
            >
              <BookOpen className="h-3.5 w-3.5" />
              Explore All Careers
            </Link>
          </div>
        }
      />

      {/* 2. Advisory / Ethical Disclaimer Banner */}
      <div className="flex items-start gap-3 rounded-xl border border-blue-200/70 bg-blue-50/60 p-4 text-xs text-blue-900 shadow-2xs">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
        <div className="space-y-1">
          <p className="font-semibold text-blue-950">Statutory Guidance & Methodology Disclaimer</p>
          <p className="leading-relaxed text-blue-800">
            Recommendations reflect standardized vocational interest congruence (O*NET Holland model) and statutory
            Indian educational pathway rules (NCO-2015, NEP 2020, UGC, NMC, AICTE, BCI). They provide evidence-based
            educational roadmaps and do not guarantee college admission or employment outcomes.
          </p>
        </div>
      </div>

      {/* 3. Incomplete RIASEC Assessment Alert State */}
      {assessmentMissing && !loading && (
        <section className="rounded-xl border border-amber-200 bg-amber-50/70 p-6 shadow-xs">
          <div className="flex flex-col items-center text-center sm:flex-row sm:items-start sm:text-left gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-600">
              <Compass className="h-6 w-6" />
            </div>
            <div className="flex-1 space-y-2">
              <h3 className="text-base font-bold text-amber-900">Vocational Assessment Required</h3>
              <p className="text-xs leading-relaxed text-amber-800 max-w-2xl">
                {assessmentMissingMessage ||
                  "To calculate accurate, personalized career matches, you must first complete the 30-question official O*NET Mini-IP RIASEC assessment. This measures your vocational interests across Realistic, Investigative, Artistic, Social, Enterprising, and Conventional areas."}
              </p>
              <div className="pt-2 flex flex-wrap items-center gap-3">
                <Link
                  to="/riasec-assessment"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white shadow-xs hover:bg-blue-700 transition-colors"
                >
                  <Compass className="h-3.5 w-3.5" />
                  Take RIASEC Assessment (10 mins)
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setAllowIncomplete(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 shadow-xs hover:bg-slate-50 transition-colors"
                >
                  <Sparkles className="h-3.5 w-3.5 text-slate-500" />
                  Preview Educational Pathways Without Scores
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 4. General Error State */}
      {error && !loading && !assessmentMissing && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-5 text-center">
          <AlertCircle className="mx-auto h-8 w-8 text-rose-500" />
          <h3 className="mt-2 text-sm font-semibold text-rose-900">Unable to Load Recommendations</h3>
          <p className="mt-1 text-xs text-rose-700 max-w-md mx-auto">{error}</p>
          <button
            type="button"
            onClick={() => loadRecommendations(false)}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-medium text-white shadow-xs hover:bg-rose-700 transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Try Again
          </button>
        </div>
      )}

      {/* 5. Loading State */}
      {loading && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-24 animate-pulse rounded-xl bg-slate-100 border border-slate-200" />
            ))}
          </div>
          <div className="h-12 animate-pulse rounded-xl bg-slate-100 border border-slate-200" />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-64 animate-pulse rounded-xl bg-slate-100 border border-slate-200" />
            ))}
          </div>
        </div>
      )}

      {/* 6. Success State Content */}
      {!loading && !error && recommendationData && (
        <>
          {/* Summary Metric Cards */}
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatCard
              label="Occupations Evaluated"
              value={recommendationData.metadata?.totalOccupationsEvaluated || 100}
              hint="Indian & O*NET Knowledge Base"
              icon={Database}
              tone="neutral"
            />
            <StatCard
              label="Pathway-Compatible"
              value={tierCounts.pathwayCompatible}
              hint="Direct stream/degree pipeline"
              icon={CheckCircle2}
              tone="blue"
            />
            <StatCard
              label="Competitive Exam Pathways"
              value={tierCounts.examGated}
              hint="Open via national entrance exams"
              icon={Award}
              tone="blue"
            />
            <StatCard
              label="Prerequisite Gaps"
              value={tierCounts.prerequisiteGap}
              hint="Subject transition required"
              icon={AlertTriangle}
              tone="neutral"
            />
          </section>

          {/* Student Profile Context & Domain Filter Bar */}
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              {/* Profile Context Pill */}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-semibold text-slate-700">Evaluating Profile:</span>
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-800">
                  <UserCheck className="h-3 w-3 text-slate-500" />
                  {studentSummary.fullName}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 font-medium text-blue-700">
                  <GraduationCap className="h-3 w-3 text-blue-500" />
                  {studentSummary.educationLevel}
                  {studentSummary.courseOrStream ? ` • ${studentSummary.courseOrStream}` : ""}
                </span>
                {studentSummary.assessmentStatus === "completed" ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 font-medium text-emerald-700">
                    <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                    RIASEC Interest Measured
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 font-medium text-amber-700">
                    <Clock className="h-3 w-3 text-amber-500" />
                    Interest Scores Unmeasured
                  </span>
                )}
              </div>

              {/* Optional Domain Filter, Academic Strength Filter & Search Bar */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                {/* Domain Selector */}
                <div className="relative">
                  <select
                    id="domain-filter-select"
                    aria-label="Filter recommendations by domain"
                    value={selectedDomain}
                    onChange={(e) => setSelectedDomain(e.target.value)}
                    className="w-full sm:w-52 appearance-none rounded-lg border border-slate-200 bg-white py-1.5 pr-8 pl-3 text-xs font-medium text-slate-700 shadow-2xs focus:border-blue-500 focus:outline-hidden"
                  >
                    <option value="">All Career Domains (11)</option>
                    {domains.map((d) => (
                      <option key={d.domain} value={d.domain}>
                        {d.domain} ({d.count})
                      </option>
                    ))}
                  </select>
                  <Filter className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                </div>

                {/* Optional Academic Strength Filter Toggle */}
                <button
                  type="button"
                  onClick={() => setAcademicFilterActive((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors shadow-2xs ${
                    academicFilterActive
                      ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                  title="Filter to show careers supported by strong recorded academic marks"
                >
                  <Award className={`h-3.5 w-3.5 ${academicFilterActive ? "text-emerald-600" : "text-slate-400"}`} />
                  <span>Strong Academic Match</span>
                  {academicFilterActive && (
                    <span className="rounded-full bg-emerald-200 px-1 text-[10px] font-bold">ON</span>
                  )}
                </button>

                {/* Search within active tier */}
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder={activeTab === "topRecommendations" ? "Filter Top 10 matches..." : "Search in this tier..."}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full sm:w-44 rounded-lg border border-slate-200 bg-white py-1.5 pr-8 pl-8 text-xs text-slate-700 placeholder-slate-400 shadow-2xs focus:border-blue-500 focus:outline-hidden"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* 7. Category Navigation Tabs (Top 10 + 4 Operational Tiers) */}
          <section className="space-y-4">
            <div className="flex border-b border-slate-200 overflow-x-auto no-scrollbar">
              {TIER_TABS.map((tab) => {
                const count = tabBadgeCounts[tab.id];
                const isActive = activeTab === tab.id;
                const IconComponent = tab.icon;

                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(tab.id);
                      setSearchQuery("");
                    }}
                    className={`flex items-center gap-2 shrink-0 border-b-2 px-4 py-3 text-xs font-semibold transition-colors ${
                      isActive
                        ? "border-blue-600 text-blue-600"
                        : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800"
                    }`}
                  >
                    <IconComponent className={`h-4 w-4 ${isActive ? "text-blue-600" : "text-slate-400"}`} />
                    <span>{tab.label}</span>
                    <span
                      className={`ml-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                        isActive ? "bg-blue-100 text-blue-700" : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Tab Description Callout */}
            <div className="text-xs text-slate-600 px-1 flex flex-wrap items-center justify-between gap-2">
              <p>{TIER_TABS.find((t) => t.id === activeTab)?.description}</p>
              <div className="flex items-center gap-3">
                {activeTab === "topRecommendations" && activeTierItems.length > 0 && (
                  <span className="inline-flex items-center font-semibold text-slate-700">
                    Showing #{1}–#{activeTierItems.length}
                    {activeTierItems.length < 10 ? " (all matching eligible careers)" : ""}
                  </span>
                )}
                {selectedDomain && (
                  <span className="inline-flex items-center gap-1 font-semibold text-blue-600">
                    <Filter className="h-3 w-3" />
                    Domain filtered: {selectedDomain}
                  </span>
                )}
              </div>
            </div>

            {/* Empty State for Active Tier */}
            {activeTierItems.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-8">
                <EmptyState
                  icon={Briefcase}
                  title={`No ${TIER_TABS.find((t) => t.id === activeTab)?.label} Found`}
                  description={
                    searchQuery
                      ? `No occupations match the query "${searchQuery}" in this view. Try clearing your search.`
                      : academicFilterActive
                      ? "No occupations in this view have strong academic alignment matching your active filters."
                      : selectedDomain
                      ? `No occupations match domain "${selectedDomain}" in this view.`
                      : "There are currently no occupations categorized under this pathway tier for your profile."
                  }
                  actionLabel={searchQuery || selectedDomain || academicFilterActive ? "Clear Filters" : null}
                  onAction={() => {
                    setSearchQuery("");
                    setSelectedDomain("");
                    setAcademicFilterActive(false);
                  }}
                />
              </div>
            ) : (
              /* Career Cards Grid */
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                {activeTierItems.map((career) => (
                  <RecommendationCard
                    key={career.occupationId}
                    career={career}
                    studentStage={studentSummary.educationLevel}
                    rank={activeTab === "topRecommendations" ? career.rank : null}
                    isSpecialCadre={career.isSpecialCadre || activeTab === "specializedIndianCadres"}
                  />
                ))}
              </div>
            )}
          </section>

          {/* 8. Indian Student Academic Profile & Subject Alignment Summary */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between border-b border-slate-100 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <GraduationCap className="h-5 w-5 text-indigo-600" />
                  <h3 className="text-sm font-bold text-slate-900">
                    Indian Academic Profile &amp; Subject Alignment
                  </h3>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Descriptive comparison between your verified school/college marks and foundational career subject requirements.
                </p>
              </div>

              {recommendationData?.academicProfileSummary?.hasMarks ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 border border-indigo-200 px-3 py-1 text-xs font-bold text-indigo-800">
                  Overall Average: {recommendationData.academicProfileSummary.overallAveragePercentage}%
                  {recommendationData.academicProfileSummary.performanceBand ? ` • ${recommendationData.academicProfileSummary.performanceBand}` : ""}
                </span>
              ) : null}
            </div>

            <div className="mt-4 text-xs text-slate-600 leading-relaxed space-y-3">
              {recommendationData?.academicProfileSummary?.hasData ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-lg bg-slate-50 p-3.5 border border-slate-100">
                    <p className="font-semibold text-slate-800 flex items-center gap-1.5">
                      <GraduationCap className="h-4 w-4 text-slate-600" />
                      Stage &amp; Stream
                    </p>
                    <p className="mt-1 text-slate-700 font-medium">
                      {recommendationData.academicProfileSummary.educationLevel} • {recommendationData.academicProfileSummary.stream || "General"}
                    </p>
                    {recommendationData.academicProfileSummary.boardOrUniversity ? (
                      <p className="text-[11px] text-slate-500 mt-0.5">{recommendationData.academicProfileSummary.boardOrUniversity}</p>
                    ) : null}
                  </div>

                  <div className="rounded-lg bg-emerald-50/50 p-3.5 border border-emerald-100">
                    <p className="font-semibold text-emerald-950 flex items-center gap-1.5">
                      <TrendingUp className="h-4 w-4 text-emerald-600" />
                      Strongest Subjects
                    </p>
                    {recommendationData.academicProfileSummary.strongestSubjects &&
                    recommendationData.academicProfileSummary.strongestSubjects.length > 0 ? (
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {recommendationData.academicProfileSummary.strongestSubjects.map((s, i) => (
                          <span key={i} className="rounded-md bg-white px-2 py-0.5 text-[11px] font-semibold text-emerald-800 shadow-2xs">
                            {s.subjectName} ({s.percentage}%)
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-1 text-slate-500 italic">No subject marks recorded yet.</p>
                    )}
                  </div>

                  <div className="rounded-lg bg-slate-50 p-3.5 border border-slate-100 flex flex-col justify-between">
                    <div>
                      <p className="font-semibold text-slate-800 flex items-center gap-1.5">
                        <BookOpen className="h-4 w-4 text-slate-600" />
                        Manage Profile
                      </p>
                      <p className="mt-1 text-[11px] text-slate-500">
                        Evaluated across {recommendationData.academicProfileSummary.totalSubjectsWithMarks || 0} recorded subjects.
                      </p>
                    </div>
                    <Link
                      to="/academic-performance"
                      className="mt-2 inline-flex items-center gap-1 font-semibold text-blue-600 hover:text-blue-700"
                    >
                      Edit Academic Marks <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg bg-slate-50 p-4 border border-slate-100">
                  <div>
                    <p className="font-semibold text-slate-800">No Academic Profile on File</p>
                    <p className="text-slate-500 mt-0.5">
                      Record your actual school or college subject marks to see which career options directly align with your academic strengths.
                    </p>
                  </div>
                  <Link
                    to="/academic-performance"
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white shadow-xs hover:bg-blue-700 transition-colors"
                  >
                    Add Academic Marks
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              )}

              <p className="text-[11px] text-slate-500 italic pt-1">
                * Note: Academic subject alignment provides transparent preparation context and does NOT alter, gate, or penalize career interest congruence or statutory educational pathway compatibility.
              </p>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

/**
 * Individual Career Recommendation Card
 */
function RecommendationCard({ career, isSpecialCadre, rank = null, studentStage = "" }) {
  const pathwayConfig = PATHWAY_CONFIG[career.pathway?.status] || PATHWAY_CONFIG.verification_required_provisional;
  const isVerified = career.overallVerificationStatus === "verified";
  const interest = career.interest || {};
  const hasInterestScore = interest.isAvailable && interest.score !== null;

  // Visual score strength color
  const score = interest.score;
  const scoreColor =
    score >= 85
      ? "text-emerald-700 bg-emerald-50 border-emerald-200"
      : score >= 65
      ? "text-blue-700 bg-blue-50 border-blue-200"
      : "text-amber-700 bg-amber-50 border-amber-200";

  const barColor = score >= 85 ? "bg-emerald-500" : score >= 65 ? "bg-blue-500" : "bg-amber-500";

  return (
    <div className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition-all hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md">
      <div className="space-y-4">
        {/* Top Badges Row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {Number.isInteger(rank) && rank > 0 && (
              <span
                data-testid={`career-rank-badge-${rank}`}
                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                  rank <= 3
                    ? "border-amber-300 bg-amber-50 text-amber-800"
                    : "border-slate-300 bg-slate-100 text-slate-700"
                }`}
              >
                #{rank}
              </span>
            )}
            <span className="inline-flex items-center rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
              {career.domain}
            </span>
            {career.domainPreference?.isMatch && (
              <span className="inline-flex items-center gap-1 rounded-full bg-purple-50 px-2 py-0.5 text-[11px] font-semibold text-purple-700">
                <Sparkles className="h-3 w-3" />
                Domain Aligned
              </span>
            )}
          </div>

          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
              isVerified
                ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20"
                : "bg-amber-50 text-amber-700 ring-1 ring-amber-600/20"
            }`}
          >
            {isVerified ? (
              <>
                <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                Verified
              </>
            ) : (
              <>
                <Clock className="h-3 w-3 text-amber-600" />
                Under Review
              </>
            )}
          </span>
        </div>

        {/* Title & Subdomain */}
        <div>
          <h4 className="text-base font-bold text-slate-900 group-hover:text-blue-600 transition-colors">
            <Link to={`/careers/${career.occupationId}`}>{career.occupationTitle}</Link>
          </h4>
          {career.subDomain && <p className="mt-0.5 text-xs font-medium text-slate-500">{career.subDomain}</p>}
        </div>

        {/* Interest Alignment Section */}
        <div className="rounded-lg bg-slate-50 p-3 border border-slate-100 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-700 flex items-center gap-1">
              <Compass className="h-3.5 w-3.5 text-slate-500" />
              Vocational Interest Fit:
            </span>
            {hasInterestScore ? (
              <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold border ${scoreColor}`}>
                {interest.score} / 100
              </span>
            ) : isSpecialCadre ? (
              <span className="text-[11px] font-medium text-slate-500 italic">
                Interest alignment not available
              </span>
            ) : (
              <span className="text-[11px] font-medium text-amber-600">
                Assessment not completed
              </span>
            )}
          </div>

          {/* Score Visual Bar */}
          {hasInterestScore && (
            <div className="space-y-1">
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className={`h-full transition-all duration-500 ${barColor}`}
                  style={{ width: `${Math.max(5, Math.min(100, interest.score))}%` }}
                />
              </div>
              <div className="flex justify-between text-[10px] text-slate-600">
                <span>Method: {interest.method === "pearson" ? "Pearson correlation (r)" : interest.method}</span>
                <span>{interest.score >= 85 ? "High Congruence" : interest.score >= 65 ? "Moderate Fit" : "Developing"}</span>
              </div>
            </div>
          )}

          {isSpecialCadre && (
            <p className="text-[11px] text-slate-600 leading-tight">
              Recruitment is governed by competitive examination / statutory cadre commission rather than psychometric matching.
            </p>
          )}
        </div>

        {/* Educational Pathway Badge & Stage-Specific Guidance */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold border ${pathwayConfig.badgeClass}`}
            >
              <pathwayConfig.icon className="h-3 w-3" />
              {career.pathway?.label || pathwayConfig.label}
            </span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">{career.pathway?.evidence}</p>

          {/* Class 10 Stage-Specific Next Step & Subjects */}
          {studentStage === "Class 10" && (
            <div className="space-y-1 pt-0.5">
              {career.pathway?.recommendedStreams?.length > 0 && (
                <div className="flex flex-wrap items-center gap-1">
                  <span className="text-[11px] font-semibold text-slate-500">Recommended Stream:</span>
                  {career.pathway.recommendedStreams.slice(0, 2).map((streamName, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center rounded-md bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700"
                    >
                      {streamName}
                    </span>
                  ))}
                </div>
              )}
              {career.pathway?.relevantSubjects?.length > 0 && (
                <div className="flex flex-wrap items-center gap-1">
                  <span className="text-[11px] font-semibold text-slate-500">Focus Subjects:</span>
                  {career.pathway.relevantSubjects.slice(0, 4).map((subj, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-700"
                    >
                      {subj}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Class 12 Undergraduate Pathways & Entrance Exams */}
          {studentStage === "Class 12" && career.pathway?.undergraduatePathways?.length > 0 && (
            <div className="flex flex-wrap items-center gap-1 pt-0.5">
              <span className="text-[11px] font-semibold text-slate-500">UG Pathways:</span>
              {career.pathway.undergraduatePathways.slice(0, 2).map((ug, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center rounded-md bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700"
                >
                  {ug}
                </span>
              ))}
            </div>
          )}

          {/* Entrance Examination Tags (Class 12 primary, later milestone for Class 10, graduate/recruitment exams for College) */}
          {(() => {
            const rawExams = career.pathway?.entranceExaminations || [];
            const displayedExams =
              studentStage === "College"
                ? rawExams.filter((exam) => {
                    const name = (typeof exam === "string" ? exam : exam?.name || "").toLowerCase();
                    return (
                      name &&
                      !/^(jee main|jee advanced|bitsat|neet ug|cuet ug|cuet icar ug|nata|uceed|nchmct jee|10\+2|state iti|state engineering|state pharmacy|state allied|state agriculture|state veterinary|state nursing|ipmat)/.test(
                        name
                      )
                    );
                  })
                : rawExams;

            if (displayedExams.length === 0) return null;
            return (
              <div className="space-y-0.5 pt-0.5">
                <div className="flex flex-wrap items-center gap-1">
                  <span className="text-[11px] font-semibold text-slate-500">
                    {studentStage === "Class 10"
                      ? "Later Exams:"
                      : studentStage === "College"
                      ? "Graduate / Recruitment Exams:"
                      : "Target Exams:"}
                  </span>
                  {displayedExams.slice(0, 3).map((exam, idx) => {
                    const examName = typeof exam === "string" ? exam : exam?.name || "Exam";
                    return (
                      <span
                        key={idx}
                        className="inline-flex items-center rounded-md bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700"
                      >
                        {examName}
                      </span>
                    );
                  })}
                </div>
                {studentStage === "Class 12" && career.pathway?.caveat && (
                  <p className="text-[10px] text-slate-500 italic">{career.pathway.caveat}</p>
                )}
              </div>
            );
          })()}

          {/* Target Degrees Tags */}
          {career.pathway?.targetDegrees && career.pathway.targetDegrees.length > 0 && (
            <div className="flex flex-wrap items-center gap-1 pt-0.5">
              <span className="text-[11px] font-semibold text-slate-500">Target Degrees:</span>
              {career.pathway.targetDegrees.slice(0, 2).map((deg, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-700"
                >
                  {deg}
                </span>
              ))}
            </div>
          )}

          {/* College Stage-Specific Skills, Certifications, Higher Studies & Entry Role */}
          {studentStage === "College" && (
            <div className="space-y-1 pt-0.5">
              {career.pathway?.topSkills?.length > 0 && (
                <div className="flex flex-wrap items-center gap-1">
                  <span className="text-[11px] font-semibold text-slate-500">Key Role Skills:</span>
                  {career.pathway.topSkills.slice(0, 3).map((sk, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-800"
                    >
                      {sk}
                    </span>
                  ))}
                </div>
              )}
              {(career.pathway?.certifications?.length > 0 ||
                career.pathway?.postgraduateOptions?.length > 0) && (
                <p className="text-[11px] text-slate-600">
                  {career.pathway?.certifications?.[0] && (
                    <>
                      <span className="font-semibold text-slate-700">Cert / Prep:</span>{" "}
                      {career.pathway.certifications[0]}
                    </>
                  )}
                  {career.pathway?.certifications?.[0] && career.pathway?.postgraduateOptions?.[0]
                    ? " • "
                    : ""}
                  {career.pathway?.postgraduateOptions?.[0] && (
                    <>
                      <span className="font-semibold text-slate-700">Higher Study:</span>{" "}
                      {career.pathway.postgraduateOptions[0]}
                    </>
                  )}
                </p>
              )}
              {career.pathway?.entryRoles?.[0]?.typicalRole && (
                <p className="text-[11px] text-slate-600">
                  <span className="font-semibold text-slate-700">Entry Role:</span>{" "}
                  {career.pathway.entryRoles[0].typicalRole}
                  {career.pathway.entryRoles[0].experienceYears
                    ? ` (${career.pathway.entryRoles[0].experienceYears})`
                    : ""}
                </p>
              )}
            </div>
          )}

          {/* Career-Specific Next Step Guidance */}
          {career.pathway?.guidanceNote && (
            <p className="rounded-md bg-slate-50 border border-slate-100 px-2.5 py-1.5 text-[11px] text-slate-600 leading-relaxed">
              <span className="font-semibold text-slate-700">Next Step: </span>
              {career.pathway.guidanceNote}
            </p>
          )}
        </div>

        {/* Skills Match (if measured) */}
        {career.skills?.isAvailable && career.skills?.score !== null && (
          <div className="rounded-lg bg-emerald-50/50 p-2.5 border border-emerald-100 text-xs text-emerald-900 space-y-1">
            <div className="flex items-center justify-between font-semibold">
              <span>Declared Skill Overlap</span>
              <span>{career.skills.score}% Match</span>
            </div>
            {career.skills.matchedSkills && career.skills.matchedSkills.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-0.5">
                {career.skills.matchedSkills.map((sk) => (
                  <span key={sk} className="rounded bg-emerald-100 px-1.5 py-0.2 text-[10px] font-medium text-emerald-800">
                    {sk}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Academic Alignment Indicator & Breakdown */}
        {career.academicAlignment && career.academicAlignment.status !== "not_applicable" && (
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-700 flex items-center gap-1.5">
                <GraduationCap className="h-3.5 w-3.5 text-indigo-600" />
                Academic Subject Fit:
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold border ${
                  career.academicAlignment.status === "strong_alignment"
                    ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                    : career.academicAlignment.status === "developmental"
                    ? "bg-amber-100 text-amber-800 border-amber-300"
                    : career.academicAlignment.status === "moderate_alignment"
                    ? "bg-blue-100 text-blue-800 border-blue-300"
                    : "bg-slate-100 text-slate-600 border-slate-300"
                }`}
              >
                {career.academicAlignment.statusLabel}
              </span>
            </div>

            {/* Supporting Subjects Pills */}
            {career.academicAlignment.matchedSubjects && career.academicAlignment.matchedSubjects.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <span className="text-[10px] font-semibold text-slate-500">Supporting Subjects:</span>
                {career.academicAlignment.matchedSubjects.map((s, idx) => (
                  <span
                    key={idx}
                    className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                      s.percentage >= 75
                        ? "bg-emerald-100 text-emerald-800"
                        : s.percentage < 60
                        ? "bg-amber-100 text-amber-800"
                        : "bg-blue-100 text-blue-800"
                    }`}
                  >
                    {s.subjectName} {s.percentage !== null ? `(${s.percentage}%)` : ""}
                  </span>
                ))}
              </div>
            ) : null}

            {/* Development / Focus Notice if any */}
            {career.academicAlignment.developmentalSubjects &&
            career.academicAlignment.developmentalSubjects.length > 0 ? (
              <p className="text-[11px] text-amber-800 bg-amber-50 rounded-md p-1.5 border border-amber-200">
                Focus recommended in{" "}
                {career.academicAlignment.developmentalSubjects
                  .map((d) => `${d.subjectName} (${d.percentage}%)`)
                  .join(", ")}{" "}
                for competitive exam preparation.
              </p>
            ) : null}

            {/* Plain-Language Explanation */}
            <p className="text-[11px] text-slate-600 leading-relaxed">
              {career.academicAlignment.explanation}
            </p>
          </div>
        )}

        {/* Factual Match Factors (Why This Matches) */}
        {career.explanation?.matchFactors && career.explanation.matchFactors.length > 0 && (
          <div className="border-t border-slate-100 pt-3 space-y-1.5">
            <p className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">Why This Matches:</p>
            <ul className="space-y-1 text-xs text-slate-600">
              {career.explanation.matchFactors.slice(0, 3).map((factor, idx) => (
                <li key={idx} className="flex items-start gap-1.5 leading-relaxed">
                  <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-500" />
                  <span>{factor.summary}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Card Action Footer */}
      <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between">
        <Link
          to={`/careers/${career.occupationId}`}
          className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 transition-colors group-hover:translate-x-0.5"
        >
          Explore Career Roadmap
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
        <span className="text-[11px] text-slate-600">ID: {career.occupationId}</span>
      </div>
    </div>
  );
}
