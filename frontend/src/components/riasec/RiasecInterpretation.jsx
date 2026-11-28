import { AlertTriangle, BookOpen, Compass, HelpCircle, Lightbulb, ShieldAlert, Sparkles } from "lucide-react";
import { analyzeRiasecScores } from "../../utils/riasecProfile";

const THEME_SUMMARIES = {
  realistic: {
    title: "Hands-on & Practical Execution",
    focus: "working directly with physical tools, machinery, materials, or nature",
    environment: "practical, active environments where concrete problems are solved through direct action"
  },
  investigative: {
    title: "Analytical Inquiry & Intellectual Problem-Solving",
    focus: "researching, analyzing complex questions, and using scientific or logical methods",
    environment: "inquiry-driven environments where in-depth thinking, data, and curiosity are prioritized"
  },
  artistic: {
    title: "Creative Expression & Innovation",
    focus: "creative writing, visual arts, design, and original self-expression",
    environment: "unstructured, flexible settings where originality and novel ideas are encouraged"
  },
  social: {
    title: "Helping, Teaching & Cooperative Service",
    focus: "mentoring, communicating, counseling, and supporting personal development",
    environment: "collaborative, people-centered environments focused on community well-being"
  },
  enterprising: {
    title: "Leadership, Initiative & Persuasion",
    focus: "leading teams, pitching ideas, taking risks, and driving business initiatives",
    environment: "dynamic, goal-oriented settings where decision-making and influence matter"
  },
  conventional: {
    title: "Organization, Data Precision & Structured Systems",
    focus: "managing records, organizing details, tracking data, and following clear rules",
    environment: "structured, orderly environments with defined standards and high accuracy"
  }
};

/**
 * Thematic interest interpretation and educational disclaimer.
 * Dynamically synthesizes the student's top dimensions, explicitly identifying
 * all tied dimensions and explaining boundary effects without prescribing specific occupations.
 */
export default function RiasecInterpretation({ scores = [] }) {
  const analysis = analyzeRiasecScores(scores);
  const {
    sortedScores,
    hasBoundaryTie,
    isAllTied,
    boundaryTiedDimensions,
    tiedBoundaryScore,
    topTiedDimensions,
    hollandCode
  } = analysis;

  const topOne = sortedScores[0];
  const topTwo = sortedScores[1];
  const topThree = sortedScores[2];

  const primaryKey = (topOne?.code || "").toLowerCase();
  const secondaryKey = (topTwo?.code || "").toLowerCase();
  const tertiaryKey = (topThree?.code || "").toLowerCase();

  const primaryTheme = THEME_SUMMARIES[primaryKey];
  const secondaryTheme = THEME_SUMMARIES[secondaryKey];
  const tertiaryTheme = THEME_SUMMARIES[tertiaryKey];

  return (
    <div className="space-y-4">
      {/* Dynamic Profile Synthesis Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="mb-4 flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
            <Lightbulb className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Interest Profile Interpretation
            </h2>
            <p className="text-xs text-slate-500">
              Understanding your unique vocational interest pattern and score distribution
            </p>
          </div>
        </div>

        <div className="space-y-4 text-xs sm:text-sm text-slate-600 leading-relaxed">
          {/* Case 1: All 6 dimensions tied */}
          {isAllTied ? (
            <p>
              Your assessment reflects an unusually balanced vocational profile: all six Holland dimensions (
              <span className="font-semibold text-slate-900">
                {sortedScores.map((s) => s.title).join(", ")}
              </span>
              ) received an identical score of{" "}
              <span className="font-bold text-slate-900">{topOne?.score} points</span>. You have broad, flexible interests across hands-on work, scientific analysis, creative arts, people-oriented service, organizational leadership, and structured data systems.
            </p>
          ) : topTiedDimensions.length > 1 ? (
            /* Case 2: Multiple dimensions tied for the highest score */
            <p>
              Your strongest vocational interests are tied among{" "}
              <span className="font-semibold text-slate-900">
                {topTiedDimensions.map((d) => d.title).join(", ")}
              </span>
              , each receiving an identical top score of{" "}
              <span className="font-bold text-slate-900">{topOne?.score} points</span>. This indicates dual or multiple primary affinities—for example, balancing {topTiedDimensions.map((d) => THEME_SUMMARIES[d.code]?.focus || d.title).join(" alongside ")}.
            </p>
          ) : (
            /* Case 3: Clear single top dimension */
            topOne && primaryTheme ? (
              <p>
                Your strongest vocational interest is{" "}
                <span className="font-semibold text-slate-900">{topOne.title}</span> (
                {topOne.score} pts). This suggests a natural inclination toward{" "}
                <span className="font-medium text-slate-800">{primaryTheme.focus}</span>. You are likely to feel most engaged in {primaryTheme.environment}.
              </p>
            ) : null
          )}

          {/* Secondary and Supporting dimension explanation when not all tied */}
          {!isAllTied && topTwo && topThree && secondaryTheme && tertiaryTheme && topTiedDimensions.length <= 1 ? (
            <p>
              Your profile is complemented by supporting interests in{" "}
              <span className="font-semibold text-slate-900">{topTwo.title}</span> (
              {topTwo.score} pts) and{" "}
              <span className="font-semibold text-slate-900">{topThree.title}</span> (
              {topThree.score} pts). Combining these themes indicates an interest in environments where you can balance {primaryTheme?.focus} alongside {secondaryTheme.focus}.
            </p>
          ) : null}

          {/* Explicit Selection Boundary Tie Explanation */}
          {hasBoundaryTie && !isAllTied && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-900">
              <span className="font-bold text-amber-950">Understanding Boundary Ties: </span>
              Dimensions tied at {tiedBoundaryScore} points ({boundaryTiedDimensions.map((d) => `${d.title} [${d.letter}]`).join(", ")}) span the cutoff between the top three and lower ranks. When exploring career fields, consider occupations aligned with <em>any</em> of these tied dimensions rather than focusing exclusively on the three letters in the code summary ({hollandCode}).
            </div>
          )}

          {/* Key Takeaway */}
          <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 text-xs text-slate-600">
            <span className="font-semibold text-slate-900">Key Takeaway: </span>
            Interests represent your personal preferences for how you like to spend your time and energy. They do not measure your skill, professional training, or guaranteed ability. In the next stage (Career Recommendations), your interest profile will be synthesized with your academic performance indicators to explore suitable career pathways.
          </div>
        </div>
      </section>

      {/* Mandatory Educational Disclaimer */}
      <section className="rounded-2xl border border-amber-200 bg-amber-50/80 p-5 shadow-xs">
        <div className="flex items-start gap-3">
          <ShieldAlert className="h-5 w-5 shrink-0 text-amber-700 mt-0.5" />
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-amber-900">
              Important Educational & Advisory Notice
            </h3>
            <p className="mt-1 text-xs sm:text-sm font-medium text-amber-950 leading-relaxed">
              RIASEC results describe your vocational interests and preferences. They do not measure intelligence, academic performance, professional ability, or guarantee career success. Use these results as one input when exploring education and career options.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
