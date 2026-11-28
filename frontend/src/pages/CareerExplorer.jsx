import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Clock,
  Database,
  RefreshCw,
  RotateCcw,
  Search,
  X
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import CareerCard from "../components/career/CareerCard";
import DomainFilter from "../components/career/DomainFilter";
import EmptyState from "../components/EmptyState";
import PageHeader from "../components/PageHeader";
import { fetchCareerDomains, fetchCareers } from "../services/careerService";

export default function CareerExplorer() {
  const [careers, setCareers] = useState([]);
  const [domains, setDomains] = useState([]);
  const [totalDatabaseCareers, setTotalDatabaseCareers] = useState(100);
  const [selectedDomain, setSelectedDomain] = useState("");
  const [selectedStatus, setSelectedStatus] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(12);
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 12,
    totalPages: 1
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Debounce search query input (300ms)
  useEffect(() => {
    const handler = setTimeout(() => {
      setSearchQuery(searchInput);
      setPage(1);
    }, 300);
    return () => clearTimeout(handler);
  }, [searchInput]);

  // Load domain list with counts
  useEffect(() => {
    let isMounted = true;
    async function loadDomains() {
      try {
        const response = await fetchCareerDomains();
        if (isMounted && response?.success && Array.isArray(response.data)) {
          setDomains(response.data);
          const total = response.data.reduce((acc, curr) => acc + (curr.count || 0), 0);
          setTotalDatabaseCareers(total || 100);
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

  // Fetch paginated careers
  const loadCareers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetchCareers({
        page,
        limit,
        search: searchQuery,
        domain: selectedDomain,
        status: selectedStatus
      });

      if (response?.success) {
        setCareers(response.data || []);
        if (response.pagination) {
          setPagination(response.pagination);
        }
      } else {
        throw new Error(response?.message || "Failed to load careers from database.");
      }
    } catch (err) {
      console.error("Error fetching careers:", err);
      setError(err?.message || "Unable to reach career knowledge base.");
      setCareers([]);
    } finally {
      setLoading(false);
    }
  }, [page, limit, searchQuery, selectedDomain, selectedStatus]);

  useEffect(() => {
    loadCareers();
  }, [loadCareers]);

  // Reset all filters
  const handleResetFilters = () => {
    setSearchInput("");
    setSearchQuery("");
    setSelectedDomain("");
    setSelectedStatus("");
    setPage(1);
  };

  const hasActiveFilters = Boolean(
    searchQuery || selectedDomain || selectedStatus
  );

  return (
    <div className="space-y-6">
      <PageHeader
        badge="Module 3 • Career Knowledge Base"
        title="Explore Careers"
        description="Browse, filter, and search through our verified knowledge base of Indian and international occupations mapped to NCO-2015 and O*NET."
      />

      {/* Overview Stat Badges */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs flex items-center gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
            <Database className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Verified Occupations</p>
            <p className="text-xl font-bold tracking-tight text-slate-900">
              {totalDatabaseCareers}
            </p>
            <p className="text-[11px] text-slate-400">11 Career Domains</p>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs flex items-center gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
            <BookOpen className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Dual Classification</p>
            <p className="text-xl font-bold tracking-tight text-slate-900">
              NCO &amp; O*NET
            </p>
            <p className="text-[11px] text-slate-400">Indian &amp; Global Standards</p>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs flex items-center gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Filtered Matches</p>
            <p className="text-xl font-bold tracking-tight text-slate-900">
              {pagination.total}
            </p>
            <p className="text-[11px] text-slate-400">
              {hasActiveFilters ? "Filtered results" : "All records available"}
            </p>
          </div>
        </div>
      </section>

      {/* Main Filter & Search Control Panel */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        {/* Search Row + Verification Status Filter */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* Search Input */}
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="career-search-input"
              name="careerSearchInput"
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by occupation title, alternative title, or keywords (e.g. Software, IAS, Nurse)..."
              aria-label="Search careers by title or keyword"
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pr-9 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-hidden focus:ring-1 focus:ring-blue-500 transition-colors"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput("")}
                className="absolute top-1/2 right-3 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                aria-label="Clear search input"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Verification Status & Limit Selector */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1 rounded-lg border border-slate-200 p-1 bg-slate-50 text-xs">
              <button
                type="button"
                onClick={() => {
                  setSelectedStatus("");
                  setPage(1);
                }}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                  selectedStatus === ""
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                All Status
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedStatus("verified");
                  setPage(1);
                }}
                className={`flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition-colors ${
                  selectedStatus === "verified"
                    ? "bg-white text-emerald-700 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                Verified
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedStatus("pending_review");
                  setPage(1);
                }}
                className={`flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition-colors ${
                  selectedStatus === "pending_review"
                    ? "bg-white text-amber-700 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Clock className="h-3 w-3 text-amber-600" />
                Review
              </button>
            </div>

            {/* Per-Page Limit Selector */}
            <div className="flex items-center gap-1.5 text-xs text-slate-600">
              <label htmlFor="limit-select" className="hidden sm:inline">
                Show:
              </label>
              <select
                id="limit-select"
                value={limit}
                onChange={(e) => {
                  setLimit(Number(e.target.value));
                  setPage(1);
                }}
                className="rounded-lg border border-slate-200 bg-white py-1.5 px-2 text-xs text-slate-700 focus:border-blue-500 focus:outline-hidden"
              >
                <option value={6}>6</option>
                <option value={12}>12</option>
                <option value={24}>24</option>
                <option value={48}>48</option>
              </select>
            </div>

            {/* Reset Filters button if any active */}
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
                title="Reset all filters"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Reset</span>
              </button>
            )}
          </div>
        </div>

        {/* Domain Filter Pills Row */}
        <DomainFilter
          domains={domains}
          selectedDomain={selectedDomain}
          onSelectDomain={(dom) => {
            setSelectedDomain(dom);
            setPage(1);
          }}
          totalCareers={totalDatabaseCareers}
        />
      </section>

      {/* Error Banner */}
      {error && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="h-5 w-5 shrink-0 text-red-600 mt-0.5" />
            <div>
              <p className="font-semibold text-red-900">Knowledge Base Error</p>
              <p className="mt-0.5 text-xs text-red-700">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={loadCareers}
            className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700 transition-colors"
          >
            <RefreshCw className="h-3 w-3" />
            Retry
          </button>
        </div>
      )}

      {/* Careers Grid */}
      <section aria-label="Career Results" className="space-y-4">
        {/* Results Counter Bar */}
        <div className="flex items-center justify-between text-xs text-slate-500 px-1">
          <p>
            {loading ? (
              <span>Loading career records...</span>
            ) : pagination.total > 0 ? (
              <span>
                Showing{" "}
                <span className="font-semibold text-slate-800">
                  {(pagination.page - 1) * pagination.limit + 1}
                </span>{" "}
                to{" "}
                <span className="font-semibold text-slate-800">
                  {Math.min(pagination.page * pagination.limit, pagination.total)}
                </span>{" "}
                of{" "}
                <span className="font-semibold text-slate-800">
                  {pagination.total}
                </span>{" "}
                occupations
              </span>
            ) : (
              <span>No occupations found</span>
            )}
          </p>

          {pagination.totalPages > 1 && (
            <p>
              Page <span className="font-medium text-slate-700">{pagination.page}</span> of{" "}
              <span className="font-medium text-slate-700">{pagination.totalPages}</span>
            </p>
          )}
        </div>

        {/* Loading Skeletons */}
        {loading ? (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: limit > 6 ? 6 : limit }).map((_, i) => (
              <div
                key={i}
                className="animate-pulse rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3"
              >
                <div className="flex justify-between">
                  <div className="h-4 w-28 bg-slate-200 rounded-full" />
                  <div className="h-4 w-16 bg-slate-200 rounded-full" />
                </div>
                <div className="h-5 w-3/4 bg-slate-200 rounded-md" />
                <div className="h-3 w-1/2 bg-slate-100 rounded-md" />
                <div className="space-y-1.5 pt-2">
                  <div className="h-3 w-full bg-slate-100 rounded-md" />
                  <div className="h-3 w-5/6 bg-slate-100 rounded-md" />
                  <div className="h-3 w-4/6 bg-slate-100 rounded-md" />
                </div>
                <div className="pt-4 border-t border-slate-100 flex justify-between">
                  <div className="h-4 w-20 bg-slate-200 rounded-md" />
                  <div className="h-4 w-14 bg-slate-200 rounded-md" />
                </div>
              </div>
            ))}
          </div>
        ) : careers.length === 0 ? (
          /* Empty State */
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <EmptyState
              icon={Search}
              title="No careers matched your search"
              description={
                hasActiveFilters
                  ? "Try loosening your search terms or clearing domain/status filters to browse all 100 occupations."
                  : "No career records are currently available in the database."
              }
              actionLabel={hasActiveFilters ? "Clear All Filters" : "Refresh"}
              onAction={hasActiveFilters ? handleResetFilters : loadCareers}
            />
          </div>
        ) : (
          /* Cards Grid */
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {careers.map((career) => (
              <CareerCard key={career.occupationId} career={career} />
            ))}
          </div>
        )}

        {/* Pagination Controls */}
        {!loading && pagination.totalPages > 1 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-slate-200 pt-5">
            <div className="text-xs text-slate-500">
              Showing page {pagination.page} of {pagination.totalPages}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setPage((p) => Math.max(p - 1, 1));
                  window.scrollTo({ top: 180, behavior: "smooth" });
                }}
                disabled={pagination.page <= 1}
                className="rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                Previous
              </button>

              {/* Page Number Indicators */}
              <div className="hidden sm:flex items-center gap-1">
                {Array.from({ length: pagination.totalPages }).map((_, idx) => {
                  const pageNum = idx + 1;
                  // Show current page, first, last, and immediate neighbors
                  if (
                    pageNum === 1 ||
                    pageNum === pagination.totalPages ||
                    Math.abs(pageNum - pagination.page) <= 1
                  ) {
                    return (
                      <button
                        key={pageNum}
                        type="button"
                        onClick={() => {
                          setPage(pageNum);
                          window.scrollTo({ top: 180, behavior: "smooth" });
                        }}
                        className={`h-7 w-7 rounded-md text-xs font-semibold transition-colors ${
                          pagination.page === pageNum
                            ? "bg-blue-600 text-white"
                            : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        {pageNum}
                      </button>
                    );
                  }
                  if (
                    pageNum === 2 &&
                    pagination.page > 3
                  ) {
                    return <span key="ellipsis-1" className="px-1 text-slate-400 text-xs">...</span>;
                  }
                  if (
                    pageNum === pagination.totalPages - 1 &&
                    pagination.page < pagination.totalPages - 2
                  ) {
                    return <span key="ellipsis-2" className="px-1 text-slate-400 text-xs">...</span>;
                  }
                  return null;
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  setPage((p) => Math.min(p + 1, pagination.totalPages));
                  window.scrollTo({ top: 180, behavior: "smooth" });
                }}
                disabled={pagination.page >= pagination.totalPages}
                className="rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
