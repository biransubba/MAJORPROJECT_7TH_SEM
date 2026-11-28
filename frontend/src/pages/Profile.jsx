import {
  AlertCircle,
  Check,
  CheckCircle2,
  Loader2,
  Plus,
  ShieldCheck,
  Sparkles,
  UserCircle,
  Wrench,
  X
} from "lucide-react";
import { useEffect, useState } from "react";
import PageHeader from "../components/PageHeader";
import { STUDENT_CATEGORIES } from "../constants/systemData";
import { useAuth } from "../hooks/useAuth";
import {
  addDeclaredSkill,
  getDeclaredSkills,
  getStudentProfile,
  removeDeclaredSkill,
  updateStudentProfile
} from "../services/studentService";

const MAX_DECLARED_SKILLS = 50;
const MAX_SKILL_LENGTH = 60;

function normalizeSkillInput(rawSkill) {
  if (typeof rawSkill !== "string") return "";
  return rawSkill.trim().replace(/\s+/g, " ");
}

/**
 * Authenticated Student Profile page backed by GET/PUT /api/students/profile.
 */
export default function Profile() {
  const { student, updateStudentState } = useAuth();

  const [formData, setFormData] = useState({
    fullName: student?.fullName || "",
    email: student?.email || "",
    dateOfBirth: student?.dateOfBirth || "",
    educationLevel: student?.educationLevel || "Class 12",
    institutionName: student?.institutionName || "",
    courseOrStream: student?.courseOrStream || ""
  });
  const [isLoadingProfile, setIsLoadingProfile] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [saveError, setSaveError] = useState("");
  const [saveSuccess, setSaveSuccess] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  // College-only declared skills state
  const [declaredSkills, setDeclaredSkills] = useState(() =>
    student?.educationLevel === "College" && Array.isArray(student?.declaredSkills)
      ? student.declaredSkills
      : []
  );
  const [skillCategories, setSkillCategories] = useState([]);
  const [isLoadingSkills, setIsLoadingSkills] = useState(false);
  const [newSkillInput, setNewSkillInput] = useState("");
  const [skillBusy, setSkillBusy] = useState("");
  const [skillError, setSkillError] = useState("");
  const [skillSuccess, setSkillSuccess] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadProfile() {
      setIsLoadingProfile(true);
      setLoadError("");
      try {
        const data = await getStudentProfile({ signal: controller.signal });
        if (data?.student) {
          updateStudentState(data.student);
          setFormData({
            fullName: data.student.fullName || "",
            email: data.student.email || "",
            dateOfBirth: data.student.dateOfBirth || "",
            educationLevel: data.student.educationLevel || "Class 12",
            institutionName: data.student.institutionName || "",
            courseOrStream: data.student.courseOrStream || ""
          });
          setDeclaredSkills(
            data.student.educationLevel === "College" && Array.isArray(data.student.declaredSkills)
              ? data.student.declaredSkills
              : []
          );
        }
        setIsLoadingProfile(false);
      } catch (error) {
        if (controller.signal.aborted || error?.isAborted) return;
        setLoadError(error?.message || "Unable to load profile details.");
        setIsLoadingProfile(false);
      }
    }

    loadProfile();
    return () => controller.abort();
  }, [updateStudentState]);

  const isPersistedCollege = student?.educationLevel === "College";
  const isSelectedCollege = formData.educationLevel === "College";

  // Fetch declared skills + curated suggestions ONLY for College students
  useEffect(() => {
    if (!isPersistedCollege) {
      setDeclaredSkills([]);
      setSkillCategories([]);
      setSkillError("");
      setSkillSuccess("");
      return undefined;
    }

    const controller = new AbortController();
    async function loadCollegeSkills() {
      setIsLoadingSkills(true);
      setSkillError("");
      try {
        const res = await getDeclaredSkills({ signal: controller.signal });
        if (Array.isArray(res?.declaredSkills)) {
          setDeclaredSkills(res.declaredSkills);
        }
        if (Array.isArray(res?.suggestionCategories)) {
          setSkillCategories(res.suggestionCategories);
        }
        setIsLoadingSkills(false);
      } catch (error) {
        if (controller.signal.aborted || error?.isAborted) return;
        setSkillError(error?.message || "Unable to load College declared skills.");
        setIsLoadingSkills(false);
      }
    }

    loadCollegeSkills();
    return () => controller.abort();
  }, [isPersistedCollege, student?.courseOrStream]);

  async function handleAddDeclaredSkill(rawSkill) {
    setSkillError("");
    setSkillSuccess("");

    if (!isPersistedCollege) {
      setSkillError("Declared skills are restricted to College students.");
      return;
    }

    const normalized = normalizeSkillInput(rawSkill);
    if (!normalized) {
      setSkillError("Please enter a valid skill before adding.");
      return;
    }
    if (normalized.length > MAX_SKILL_LENGTH) {
      setSkillError(`Skill name cannot exceed ${MAX_SKILL_LENGTH} characters.`);
      return;
    }
    if (/[<>]/.test(normalized) || !/[a-zA-Z0-9]/.test(normalized)) {
      setSkillError("Skill must contain letters or numbers and cannot include '<' or '>'.");
      return;
    }
    if (declaredSkills.length >= MAX_DECLARED_SKILLS) {
      setSkillError(`You can declare at most ${MAX_DECLARED_SKILLS} skills.`);
      return;
    }
    if (declaredSkills.some((s) => s.toLowerCase() === normalized.toLowerCase())) {
      setSkillError(`'${normalized}' is already in your declared skills list.`);
      return;
    }

    setSkillBusy(`add:${normalized}`);
    try {
      const res = await addDeclaredSkill(normalized);
      if (Array.isArray(res?.declaredSkills)) {
        setDeclaredSkills(res.declaredSkills);
      }
      if (res?.student) {
        updateStudentState(res.student);
      }
      setNewSkillInput("");
      setSkillSuccess(`Added '${normalized}' and saved to your profile.`);
    } catch (error) {
      const apiMsg =
        error?.details?.errors?.skill ||
        error?.details?.errors?.educationLevel ||
        error?.message ||
        "Failed to add declared skill.";
      setSkillError(apiMsg);
    } finally {
      setSkillBusy("");
    }
  }

  async function handleRemoveDeclaredSkill(skillToRemove) {
    setSkillError("");
    setSkillSuccess("");
    setSkillBusy(`remove:${skillToRemove}`);
    try {
      const res = await removeDeclaredSkill(skillToRemove);
      if (Array.isArray(res?.declaredSkills)) {
        setDeclaredSkills(res.declaredSkills);
      }
      if (res?.student) {
        updateStudentState(res.student);
      }
      setSkillSuccess(`Removed '${skillToRemove}' from your profile.`);
    } catch (error) {
      setSkillError(
        error?.details?.errors?.skill ||
          error?.message ||
          "Failed to remove declared skill."
      );
    } finally {
      setSkillBusy("");
    }
  }

  function updateField(field, value) {
    setFormData((prev) => ({ ...prev, [field]: value }));
    setSaveSuccess("");
    setSaveError("");
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: "" }));
    }
  }

  function validateProfileForm() {
    const errors = {};
    const trimmedName = formData.fullName.trim();
    if (!trimmedName) {
      errors.fullName = "Full name is required.";
    } else if (trimmedName.length < 2 || trimmedName.length > 100) {
      errors.fullName = "Full name must be between 2 and 100 characters.";
    }

    if (!["Class 10", "Class 12", "College"].includes(formData.educationLevel)) {
      errors.educationLevel = "Please select a valid education level.";
    }

    if (formData.dateOfBirth && new Date(formData.dateOfBirth) > new Date()) {
      errors.dateOfBirth = "Date of birth cannot be in the future.";
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSaveError("");
    setSaveSuccess("");

    if (!validateProfileForm()) {
      return;
    }

    setIsSaving(true);
    try {
      const response = await updateStudentProfile({
        fullName: formData.fullName.trim(),
        dateOfBirth: formData.dateOfBirth || null,
        educationLevel: formData.educationLevel,
        institutionName: formData.institutionName.trim(),
        courseOrStream: formData.courseOrStream.trim()
      });

      if (response?.student) {
        updateStudentState(response.student);
        setFormData({
          fullName: response.student.fullName || "",
          email: response.student.email || "",
          dateOfBirth: response.student.dateOfBirth || "",
          educationLevel: response.student.educationLevel || "Class 12",
          institutionName: response.student.institutionName || "",
          courseOrStream: response.student.courseOrStream || ""
        });
      }
      setSaveSuccess("Profile updated successfully.");
    } catch (error) {
      const apiErrors = error?.details?.errors;
      if (apiErrors && typeof apiErrors === "object") {
        setFieldErrors(apiErrors);
      }
      setSaveError(error?.message || "Failed to update profile.");
    } finally {
      setIsSaving(false);
    }
  }

  const formattedMemberSince = student?.createdAt
    ? new Date(student.createdAt).toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric"
      })
    : "Active";

  return (
    <div className="space-y-6">
      <PageHeader
        badge="Student Profile"
        title="My Profile"
        description="Manage your student details, education category, and academic background."
      />

      {loadError ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800 sm:text-sm"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
          <span>{loadError}</span>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <section className="space-y-6 lg:col-span-2">
          {/* Interactive Student Category Selector */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="text-base font-semibold text-slate-900">Student Category</h2>
            <p className="mt-1 text-xs text-slate-500">
              Select your current academic level to tailor future guidance modules.
            </p>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              {STUDENT_CATEGORIES.map((category) => {
                const isSelected = formData.educationLevel === category.value;
                return (
                  <button
                    key={category.id}
                    type="button"
                    onClick={() => updateField("educationLevel", category.value)}
                    className={`rounded-lg border p-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
                      isSelected
                        ? "border-blue-500 bg-blue-50/70 ring-1 ring-blue-500/30"
                        : "border-slate-200 bg-slate-50/60 hover:border-slate-300"
                    }`}
                  >
                    <span
                      className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                        isSelected
                          ? "border-blue-200 bg-blue-100 text-blue-800"
                          : "border-blue-100 bg-blue-50 text-blue-700"
                      }`}
                    >
                      {category.stage}
                    </span>
                    <h3 className="mt-2 text-sm font-semibold text-slate-900">{category.level}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">{category.focus}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Editable Academic & Personal Details Form */}
          <form
            onSubmit={handleSubmit}
            noValidate
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Academic &amp; Personal Details
                </h2>
                <p className="text-xs text-slate-500">
                  Changes are saved securely to your authenticated student profile.
                </p>
              </div>
              {isLoadingProfile ? (
                <Loader2 className="h-4 w-4 animate-spin text-blue-600" aria-label="Loading profile" />
              ) : (
                <span className="rounded-full border border-blue-100 bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">
                  Active
                </span>
              )}
            </div>

            {saveError ? (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
                <span>{saveError}</span>
              </div>
            ) : null}

            {saveSuccess ? (
              <div
                role="status"
                className="mt-4 flex items-start gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs text-blue-900"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
                <span>{saveSuccess}</span>
              </div>
            ) : null}

            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="profile-name" className="block text-xs font-medium text-slate-700">
                  Full Name
                </label>
                <input
                  id="profile-name"
                  name="fullName"
                  type="text"
                  value={formData.fullName}
                  onChange={(event) => updateField("fullName", event.target.value)}
                  className={`mt-1.5 w-full rounded-lg border px-3 py-2 text-sm text-slate-900 focus:outline-2 focus:outline-offset-0 focus:outline-blue-600 ${
                    fieldErrors.fullName
                      ? "border-red-300 bg-red-50/40"
                      : "border-slate-300 bg-white"
                  }`}
                />
                {fieldErrors.fullName ? (
                  <p className="mt-1 text-xs text-red-600">{fieldErrors.fullName}</p>
                ) : null}
              </div>

              <div>
                <label htmlFor="profile-email" className="block text-xs font-medium text-slate-700">
                  Email Address
                </label>
                <input
                  id="profile-email"
                  name="email"
                  type="email"
                  disabled
                  value={formData.email}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500"
                />
              </div>

              <div>
                <label htmlFor="profile-level" className="block text-xs font-medium text-slate-700">
                  Education Level
                </label>
                <select
                  id="profile-level"
                  name="educationLevel"
                  value={formData.educationLevel}
                  onChange={(event) => updateField("educationLevel", event.target.value)}
                  className={`mt-1.5 w-full rounded-lg border px-3 py-2 text-sm text-slate-900 focus:outline-2 focus:outline-offset-0 focus:outline-blue-600 ${
                    fieldErrors.educationLevel
                      ? "border-red-300 bg-red-50/40"
                      : "border-slate-300 bg-white"
                  }`}
                >
                  <option value="Class 10">Class 10</option>
                  <option value="Class 12">Class 12</option>
                  <option value="College">College</option>
                </select>
                {fieldErrors.educationLevel ? (
                  <p className="mt-1 text-xs text-red-600">{fieldErrors.educationLevel}</p>
                ) : null}
              </div>

              <div>
                <label htmlFor="profile-dob" className="block text-xs font-medium text-slate-700">
                  Date of Birth
                </label>
                <input
                  id="profile-dob"
                  name="dateOfBirth"
                  type="date"
                  value={formData.dateOfBirth}
                  onChange={(event) => updateField("dateOfBirth", event.target.value)}
                  className={`mt-1.5 w-full rounded-lg border px-3 py-2 text-sm text-slate-900 focus:outline-2 focus:outline-offset-0 focus:outline-blue-600 ${
                    fieldErrors.dateOfBirth
                      ? "border-red-300 bg-red-50/40"
                      : "border-slate-300 bg-white"
                  }`}
                />
                {fieldErrors.dateOfBirth ? (
                  <p className="mt-1 text-xs text-red-600">{fieldErrors.dateOfBirth}</p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="profile-institution"
                  className="block text-xs font-medium text-slate-700"
                >
                  Institution Name
                </label>
                <input
                  id="profile-institution"
                  name="institutionName"
                  type="text"
                  value={formData.institutionName}
                  onChange={(event) => updateField("institutionName", event.target.value)}
                  placeholder="School, junior college, or university"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-2 focus:outline-offset-0 focus:outline-blue-600"
                />
              </div>

              <div>
                <label htmlFor="profile-stream" className="block text-xs font-medium text-slate-700">
                  Course or Stream
                </label>
                <input
                  id="profile-stream"
                  name="courseOrStream"
                  type="text"
                  value={formData.courseOrStream}
                  onChange={(event) => updateField("courseOrStream", event.target.value)}
                  placeholder="e.g., Science, Commerce, B.Tech CSE"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-2 focus:outline-offset-0 focus:outline-blue-600"
                />
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end border-t border-slate-100 pt-4">
              <button
                type="submit"
                disabled={isSaving || isLoadingProfile}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white shadow-xs transition-colors hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <span>Save Changes</span>
                )}
              </button>
            </div>
          </form>

          {/* Unsaved College stage transition notice for Class 10/12 students */}
          {!isPersistedCollege && isSelectedCollege ? (
            <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 text-xs text-blue-900">
              <p className="font-semibold text-blue-950">College Declared Skills</p>
              <p className="mt-1 leading-relaxed text-blue-800">
                Declared Skills are available once your saved education level is{" "}
                <span className="font-semibold">College</span>. Click{" "}
                <span className="font-semibold">Save Changes</span> above to unlock this section.
              </p>
            </div>
          ) : null}

          {/* College-Only Declared Skills Management Section */}
          {isPersistedCollege && isSelectedCollege ? (
            <section
              data-testid="college-declared-skills-section"
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-start gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                    <Wrench className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      Declared Skills You Currently Possess
                    </h2>
                    <p className="text-xs text-slate-500">
                      Add technical, domain, tool, or soft skills you currently possess. Changes are saved to your College profile.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                    <Sparkles className="h-3 w-3" aria-hidden="true" />
                    College Only
                  </span>
                  <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                    {declaredSkills.length} / {MAX_DECLARED_SKILLS} skills
                  </span>
                </div>
              </div>

              {skillError ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
                  <span>{skillError}</span>
                </div>
              ) : null}

              {skillSuccess ? (
                <div
                  role="status"
                  className="flex items-start gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs text-blue-900"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
                  <span>{skillSuccess}</span>
                </div>
              ) : null}

              {/* Add Custom Skill Input */}
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  handleAddDeclaredSkill(newSkillInput);
                }}
                noValidate
                className="flex flex-col gap-2 sm:flex-row sm:items-end"
              >
                <div className="flex-1">
                  <label
                    htmlFor="declared-skill-input"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Add a skill you possess
                  </label>
                  <input
                    id="declared-skill-input"
                    name="declaredSkillInput"
                    type="text"
                    value={newSkillInput}
                    onChange={(event) => {
                      setNewSkillInput(event.target.value);
                      if (skillError) setSkillError("");
                      if (skillSuccess) setSkillSuccess("");
                    }}
                    placeholder="e.g., Python, SQL, AutoCAD, Financial Modeling, Communication"
                    maxLength={MAX_SKILL_LENGTH}
                    disabled={Boolean(skillBusy)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-2 focus:outline-offset-0 focus:outline-blue-600 disabled:bg-slate-50"
                  />
                </div>
                <button
                  type="submit"
                  disabled={Boolean(skillBusy) || isLoadingSkills}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white shadow-xs transition-colors hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-60 sm:h-[38px]"
                >
                  {skillBusy.startsWith("add:") ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      <span>Adding...</span>
                    </>
                  ) : (
                    <>
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Add Skill</span>
                    </>
                  )}
                </button>
              </form>

              {/* Currently Saved Skills */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-slate-700">
                  Saved Skills on Your Profile
                </h3>
                {isLoadingSkills && declaredSkills.length === 0 ? (
                  <div className="flex items-center gap-2 text-xs text-slate-500 py-2">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" aria-hidden="true" />
                    <span>Loading declared skills...</span>
                  </div>
                ) : declaredSkills.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 p-3.5 text-xs text-slate-500">
                    No declared skills saved yet. Type a custom skill above or select from the suggestions below.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2" data-testid="declared-skills-list">
                    {declaredSkills.map((skill) => {
                      const isRemoving = skillBusy === `remove:${skill}`;
                      return (
                        <span
                          key={skill}
                          data-testid={`declared-skill-chip-${skill}`}
                          className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50/80 pl-3 pr-1.5 py-1 text-xs font-medium text-blue-900"
                        >
                          <span>{skill}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveDeclaredSkill(skill)}
                            disabled={Boolean(skillBusy)}
                            aria-label={`Remove ${skill}`}
                            title={`Remove ${skill}`}
                            className="inline-flex h-4 w-4 items-center justify-center rounded-full text-blue-600 hover:bg-blue-200/70 hover:text-blue-900 focus-visible:outline-2 focus-visible:outline-blue-600 disabled:opacity-50"
                          >
                            {isRemoving ? (
                              <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                            ) : (
                              <X className="h-3 w-3" aria-hidden="true" />
                            )}
                          </button>
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Quick Skill Suggestions */}
              {skillCategories.length > 0 ? (
                <div className="space-y-3 border-t border-slate-100 pt-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold text-slate-700">
                      Suggested Skills to Consider
                    </h3>
                    <span className="text-[11px] text-slate-400">Click to add</span>
                  </div>
                  <div className="space-y-2.5">
                    {skillCategories.slice(0, 4).map((group) => (
                      <div key={group.category} className="space-y-1.5">
                        <p className="text-[11px] font-medium text-slate-500">{group.category}</p>
                        <div className="flex flex-wrap gap-1.5">
                          {group.skills.map((suggestion) => {
                            const alreadyDeclared = declaredSkills.some(
                              (s) => s.toLowerCase() === suggestion.toLowerCase()
                            );
                            return (
                              <button
                                key={suggestion}
                                type="button"
                                disabled={alreadyDeclared || Boolean(skillBusy)}
                                onClick={() => handleAddDeclaredSkill(suggestion)}
                                className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                                  alreadyDeclared
                                    ? "border-emerald-200 bg-emerald-50 text-emerald-700 cursor-default"
                                    : "border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                                } disabled:opacity-75`}
                              >
                                {alreadyDeclared ? (
                                  <Check className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                                ) : (
                                  <Plus className="h-3 w-3 text-slate-400" aria-hidden="true" />
                                )}
                                <span>{suggestion}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </section>
          ) : null}
        </section>

        {/* Right Sidebar: Account Summary & Privacy */}
        <aside className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-blue-100 bg-blue-50 text-blue-600">
                <UserCircle className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2 className="truncate text-sm font-semibold text-slate-900">
                  {student?.fullName || "Student Account"}
                </h2>
                <p className="truncate text-xs text-slate-500">{student?.email || ""}</p>
              </div>
            </div>

            <dl className="mt-4 divide-y divide-slate-100 text-xs">
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-slate-500">Account Status</dt>
                <dd className="font-medium text-blue-700">Authenticated</dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-slate-500">Education Level</dt>
                <dd className="font-medium text-slate-900">{student?.educationLevel || "—"}</dd>
              </div>
              {isPersistedCollege ? (
                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-slate-500">Declared Skills</dt>
                  <dd className="font-medium text-slate-900">{declaredSkills.length}</dd>
                </div>
              ) : null}
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-slate-500">Member Since</dt>
                <dd className="font-medium text-slate-900">{formattedMemberSince}</dd>
              </div>
            </dl>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-blue-600" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-slate-900">Data Usage &amp; Privacy</h2>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Your profile is accessible only to your authenticated session and is stored securely with hashed credentials.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
