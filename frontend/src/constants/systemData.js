/**
 * Static domain definitions for student categories, RIASEC framework, and onboarding milestones.
 * Contains no invented user scores, predictions, or mock recommendations.
 */

export const STUDENT_CATEGORIES = [
  {
    id: "class-10",
    value: "Class 10",
    level: "Class 10",
    stage: "Beginner",
    focus: "Stream & foundational career exploration"
  },
  {
    id: "class-12",
    value: "Class 12",
    level: "Class 12",
    stage: "Intermediate",
    focus: "Degree, entrance & specialization planning"
  },
  {
    id: "college",
    value: "College",
    level: "College Students",
    stage: "Advanced",
    focus: "Role targeting, skill gaps & career transitions"
  }
];

export const RIASEC_DIMENSIONS = [
  {
    code: "R",
    name: "Realistic",
    summary: "Hands-on, practical, technical, and tool-oriented activities."
  },
  {
    code: "I",
    name: "Investigative",
    summary: "Analytical inquiry, research, science, and problem-solving."
  },
  {
    code: "A",
    name: "Artistic",
    summary: "Creative expression, visual design, writing, and originality."
  },
  {
    code: "S",
    name: "Social",
    summary: "Teaching, mentoring, helping, and collaborative service."
  },
  {
    code: "E",
    name: "Enterprising",
    summary: "Leadership, persuasion, business initiative, and management."
  },
  {
    code: "C",
    name: "Conventional",
    summary: "Structured systems, data accuracy, planning, and organization."
  }
];

export const PROJECT_MILESTONES = [
  {
    step: 1,
    id: "profile",
    title: "Complete Student Profile",
    description: "Select your education category (Class 10, Class 12, or College) and academic background.",
    status: "Pending",
    path: "/profile",
    cta: "Set up profile"
  },
  {
    step: 2,
    id: "academic",
    title: "Submit Academic Records",
    description: "Provide subject performance records to enable ML-assisted academic insights.",
    status: "Pending",
    path: "/academic-performance",
    cta: "Open module"
  },
  {
    step: 3,
    id: "riasec",
    title: "Take RIASEC Interest Assessment",
    description: "Answer the 30-question O*NET Mini-IP to map your six vocational interest dimensions.",
    status: "Not Started",
    path: "/riasec-assessment",
    cta: "View assessment"
  },
  {
    step: 4,
    id: "recommendations",
    title: "Explore Career Recommendations",
    description: "Review ranked O*NET and Indian NCS/NCO career pathways once assessments are complete.",
    status: "Awaiting Prerequisites",
    path: "/career-recommendations",
    cta: "View page"
  }
];

/**
 * Structural placeholder axis categories for Recharts containers before user data exists.
 * Note: No numeric scores are assigned when rendering empty chart grids.
 */
export const ACADEMIC_PLACEHOLDER_AXES = [
  { subject: "Subject 1" },
  { subject: "Subject 2" },
  { subject: "Subject 3" },
  { subject: "Subject 4" },
  { subject: "Subject 5" }
];

