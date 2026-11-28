import {
  Frown,
  Heart,
  HelpCircle,
  Meh,
  Smile,
  ThumbsDown,
  ThumbsUp
} from "lucide-react";

/**
 * Standard visual styling and icons mapped to the 5 official O*NET answer levels.
 */
const OPTION_THEMES = {
  1: {
    icon: Frown,
    activeClasses: "border-rose-500 bg-rose-50/80 text-rose-900 ring-2 ring-rose-500/20",
    badgeClasses: "bg-rose-100 text-rose-800 border-rose-300",
    dotActive: "bg-rose-600"
  },
  2: {
    icon: ThumbsDown,
    activeClasses: "border-orange-500 bg-orange-50/80 text-orange-900 ring-2 ring-orange-500/20",
    badgeClasses: "bg-orange-100 text-orange-800 border-orange-300",
    dotActive: "bg-orange-600"
  },
  3: {
    icon: Meh,
    activeClasses: "border-slate-500 bg-slate-100 text-slate-900 ring-2 ring-slate-400/20",
    badgeClasses: "bg-slate-200 text-slate-800 border-slate-300",
    dotActive: "bg-slate-700"
  },
  4: {
    icon: Smile,
    activeClasses: "border-emerald-500 bg-emerald-50/80 text-emerald-900 ring-2 ring-emerald-500/20",
    badgeClasses: "bg-emerald-100 text-emerald-800 border-emerald-300",
    dotActive: "bg-emerald-600"
  },
  5: {
    icon: Heart,
    activeClasses: "border-blue-600 bg-blue-50/80 text-blue-900 ring-2 ring-blue-600/20",
    badgeClasses: "bg-blue-100 text-blue-800 border-blue-300",
    dotActive: "bg-blue-600"
  }
};

/**
 * Reusable 5-point Likert option selector for RIASEC questions.
 */
export default function RiasecAnswerOptions({
  options = [],
  selectedValue = null,
  onSelect,
  disabled = false
}) {
  // Default to the 5 official O*NET options if list is not yet loaded
  const effectiveOptions =
    options.length === 5
      ? options
      : [
          { value: 1, name: "Strongly Dislike" },
          { value: 2, name: "Dislike" },
          { value: 3, name: "Unsure" },
          { value: 4, name: "Like" },
          { value: 5, name: "Strongly Like" }
        ];

  return (
    <div
      role="radiogroup"
      aria-label="Activity interest rating options (1 to 5)"
      className="grid grid-cols-1 gap-2.5 sm:grid-cols-5"
    >
      {effectiveOptions.map((opt) => {
        const val = Number(opt.value);
        const isSelected = selectedValue === val;
        const theme = OPTION_THEMES[val] || OPTION_THEMES[3];
        const Icon = theme.icon;

        return (
          <button
            key={val}
            type="button"
            role="radio"
            aria-checked={isSelected}
            disabled={disabled}
            onClick={() => onSelect(val)}
            className={`group relative flex flex-col items-center justify-center rounded-xl border p-3.5 text-center transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 ${
              isSelected
                ? `${theme.activeClasses} shadow-xs font-semibold`
                : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50/80"
            } ${disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"}`}
          >
            {/* Value Badge / Number Indicator */}
            <span
              className={`mb-2 flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold border transition-colors ${
                isSelected
                  ? theme.badgeClasses
                  : "bg-slate-100 text-slate-600 border-slate-200 group-hover:bg-slate-200"
              }`}
            >
              {val}
            </span>

            {/* Icon */}
            <Icon
              className={`mb-1.5 h-5 w-5 transition-transform group-hover:scale-110 ${
                isSelected ? "scale-105" : "text-slate-400 group-hover:text-slate-600"
              }`}
            />

            {/* Option Label */}
            <span className="text-xs leading-snug">
              {opt.name}
            </span>

            {/* Selected dot indicator */}
            <span
              className={`mt-2 h-1.5 w-1.5 rounded-full transition-opacity ${
                isSelected ? `${theme.dotActive} opacity-100` : "opacity-0"
              }`}
            />
          </button>
        );
      })}
    </div>
  );
}
