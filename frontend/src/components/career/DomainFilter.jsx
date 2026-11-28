import { ChevronLeft, ChevronRight, Filter } from "lucide-react";
import { useRef } from "react";

/**
 * Filter pills for Career Domains with live occupation counts.
 * Supports horizontal scrolling on desktop/tablet and clean touch scrolling on mobile.
 *
 * @param {{
 *   domains: Array<{ domain: string, count: number }>,
 *   selectedDomain: string,
 *   onSelectDomain: (domain: string) => void,
 *   totalCareers: number
 * }} props
 */
export default function DomainFilter({
  domains = [],
  selectedDomain = "",
  onSelectDomain,
  totalCareers = 0
}) {
  const scrollContainerRef = useRef(null);

  const scroll = (direction) => {
    if (scrollContainerRef.current) {
      const scrollAmount = direction === "left" ? -240 : 240;
      scrollContainerRef.current.scrollBy({ left: scrollAmount, behavior: "smooth" });
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
          <Filter className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          Filter by Domain
        </label>
        {selectedDomain && (
          <button
            type="button"
            onClick={() => onSelectDomain("")}
            className="text-xs font-medium text-blue-600 hover:text-blue-700 transition-colors"
          >
            Clear domain filter
          </button>
        )}
      </div>

      <div className="relative flex items-center">
        {/* Left Scroll Button */}
        <button
          type="button"
          onClick={() => scroll("left")}
          className="hidden sm:flex absolute -left-2 z-10 h-7 w-7 items-center justify-center rounded-full border border-slate-200 bg-white shadow-xs text-slate-600 hover:bg-slate-50 focus:outline-hidden"
          aria-label="Scroll domains left"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        {/* Scrollable Pills Container */}
        <div
          ref={scrollContainerRef}
          className="flex w-full gap-2 overflow-x-auto pb-1 pt-0.5 sm:px-6 no-scrollbar scroll-smooth"
          style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
        >
          {/* All Domains Pill */}
          <button
            type="button"
            onClick={() => onSelectDomain("")}
            className={`shrink-0 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-all ${
              selectedDomain === ""
                ? "bg-blue-600 text-white shadow-xs"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-300"
            }`}
          >
            <span>All Domains</span>
            <span
              className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                selectedDomain === "" ? "bg-blue-500 text-white" : "bg-slate-100 text-slate-600"
              }`}
            >
              {totalCareers}
            </span>
          </button>

          {/* Individual Domain Pills */}
          {domains.map((item) => {
            const isSelected = selectedDomain === item.domain;
            return (
              <button
                key={item.domain}
                type="button"
                onClick={() => onSelectDomain(isSelected ? "" : item.domain)}
                className={`shrink-0 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-all ${
                  isSelected
                    ? "bg-blue-600 text-white shadow-xs"
                    : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-300"
                }`}
              >
                <span>{item.domain}</span>
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                    isSelected ? "bg-blue-500 text-white" : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {item.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Right Scroll Button */}
        <button
          type="button"
          onClick={() => scroll("right")}
          className="hidden sm:flex absolute -right-2 z-10 h-7 w-7 items-center justify-center rounded-full border border-slate-200 bg-white shadow-xs text-slate-600 hover:bg-slate-50 focus:outline-hidden"
          aria-label="Scroll domains right"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
