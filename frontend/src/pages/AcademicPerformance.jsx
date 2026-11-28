import {
  AlertCircle,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  GraduationCap,
  Heart,
  HelpCircle,
  Info,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Sparkles,
  Target,
  Trash2,
  TrendingDown,
  TrendingUp
} from "lucide-react";
import { useCallback, useEffect, useId, useMemo, useState } from "react";
import EmptyState from "../components/EmptyState";
import PageHeader from "../components/PageHeader";
import StatCard from "../components/StatCard";
import { useAuth } from "../hooks/useAuth";
import {
  getAcademicProfile,
  saveAcademicProfile
} from "../services/academicService";

/**
 * Common streams for Indian education system.
 */
const INDIAN_STREAMS = [
  "General / All Subjects (Class 10)",
  "Science PCM",
  "Science PCB",
  "Science PCMB",
  "Commerce with Mathematics",
  "Commerce without Mathematics",
  "Arts & Humanities",
  "Vocational",
  "Undergraduate",
  "Other"
];

/**
 * Standard subject presets for Indian educational streams.
 */
const STREAM_PRESETS = {
  "General / All Subjects (Class 10)": [
    { subjectName: "Mathematics", marksObtained: "", maxMarks: 100, percentage: "", confidence: "High" },
    { subjectName: "Science", marksObtained: "", maxMarks: 100, percentage: "", confidence: "High" },
    { subjectName: "Social Science", marksObtained: "", maxMarks: 100, percentage: "", confidence: "Medium" },
    { subjectName: "English", marksObtained: "", maxMarks: 100, percentage: "", confidence: "High" },
    { subjectName: "Regional Language / Hindi", marksObtained: "", maxMarks: 100, percentage: "", confidence: "Medium" }
  ],
  "Science PCM": [
    { subjectName: "Physics", marksObtained: "", maxMarks: 100, percentage: "", confidence: "High" },
    { subjectName: "Chemistry", marksObtained: "", maxMarks: 100, percentage: "", confidence: "Medium" },
    { subjectName: "Mathematics", marksObtained: "", maxMarks: 100, percentage: "", confidence: "High" },
    { subjectName: "English Core", marksObtained: "", maxMarks: 100, percentage: "", confidence: "High" },
    { subjectName: "Computer Science / Physical Ed.", marksObtained: "", maxMarks: 100, percentage: "", confidence: "Medium" }
  ],
  "Science PCB": [
    { subjectName: "Physics", marksObtained: "", maxMarks: 100, percentage: "", confidence: "Medium" },
    { subjectName: "Chemistry", marksObtained: "", maxMarks: 100, percentage: "", confidence: "High" },
    { subjectName: "Biology", marksObtained: "", maxMarks: 100, percentage: "", confidence: "High" },
    { subjectName: "English Core", marksObtained: "", maxMarks: 100, percentage: "", confidence: "High" },
    { subjectName: "Psychology / Elective", marksObtained: "", maxMarks: 100, percentage: "", confidence: "Medium" }
  ],
  "Science PCMB": [
    { subjectName: "Physics", marksObtained: "", maxMarks: 100, percentage: "", confidence: "Medium" },
    { subjectName: "Chemistry", marksObtained: "", maxMarks: 100, percentage: "", confidence: "Medium" },
    { subjectName: "Mathematics", marksObtained: "", maxMarks: 100, percentage: "", confidence: "High" },
    { subjectName: "Biology", marksObtained: "", maxMarks: 100, percentage: "", confidence: "High" },
    { subjectName: "English Core", marksObtained: "", maxMarks: 100, percentage: "", confidence: "High" }
  ],
  "Commerce with Mathematics": [
    { subjectName: "Accountancy", marksObtained: "", maxMarks: 100, percentage: "", confidence: "High" },
    { subjectName: "Business Studies", marksObtained: "", maxMarks: 100, percentage: "", confidence: "High" },
    { subjectName: "Economics", marksObtained: "", maxMarks: 100, percentage: "", confidence: "Medium" },
    { subjectName: "Mathematics", marksObtained: "", maxMarks: 100, percentage: "", confidence: "Medium" },
    { subjectName: "English Core", marksObtained: "", maxMarks: 100, percentage: "", confidence: "High" }
  ],
  "Commerce without Mathematics": [
    { subjectName: "Accountancy", marksObtained: "", maxMarks: 100, percentage: "", confidence: "High" },
    { subjectName: "Business Studies", marksObtained: "", maxMarks: 100, percentage: "", confidence: "High" },
    { subjectName: "Economics", marksObtained: "", maxMarks: 100, percentage: "", confidence: "High" },
    { subjectName: "Informatics Practices / Elective", marksObtained: "", maxMarks: 100, percentage: "", confidence: "Medium" },
    { subjectName: "English Core", marksObtained: "", maxMarks: 100, percentage: "", confidence: "High" }
  ],
  "Arts & Humanities": [
    { subjectName: "History", marksObtained: "", maxMarks: 100, percentage: "", confidence: "High" },
    { subjectName: "Political Science", marksObtained: "", maxMarks: 100, percentage: "", confidence: "High" },
    { subjectName: "Geography / Psychology", marksObtained: "", maxMarks: 100, percentage: "", confidence: "Medium" },
    { subjectName: "Economics", marksObtained: "", maxMarks: 100, percentage: "", confidence: "Medium" },
    { subjectName: "English Core", marksObtained: "", maxMarks: 100, percentage: "", confidence: "High" }
  ],
  "Undergraduate": [
    { subjectName: "Major / Core Course 1", marksObtained: "", maxMarks: 100, percentage: "", confidence: "High" },
    { subjectName: "Major / Core Course 2", marksObtained: "", maxMarks: 100, percentage: "", confidence: "High" },
    { subjectName: "Discipline Elective", marksObtained: "", maxMarks: 100, percentage: "", confidence: "Medium" },
    { subjectName: "General Elective / Skill", marksObtained: "", maxMarks: 100, percentage: "", confidence: "Medium" }
  ]
};

export default function AcademicPerformance() {
  const { student } = useAuth();
  const alertId = useId();

  // Page loading & saving states
  const [initialLoading, setInitialLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});

  // Analysis result from backend
  const [analysisResult, setAnalysisResult] = useState(null);
  const [lastSavedTimestamp, setLastSavedTimestamp] = useState(null);

  // Form state
  const [educationLevel, setEducationLevel] = useState(student?.educationLevel || "Class 12");
  const [stream, setStream] = useState(student?.courseOrStream || "Science PCM");
  const [boardOrUniversity, setBoardOrUniversity] = useState("");
  const [subjects, setSubjects] = useState([
    { subjectName: "Physics", marksObtained: "", maxMarks: 100, percentage: "", confidence: "High" },
    { subjectName: "Chemistry", marksObtained: "", maxMarks: 100, percentage: "", confidence: "Medium" },
    { subjectName: "Mathematics", marksObtained: "", maxMarks: 100, percentage: "", confidence: "High" },
    { subjectName: "English Core", marksObtained: "", maxMarks: 100, percentage: "", confidence: "High" }
  ]);
  const [attendancePercentage, setAttendancePercentage] = useState("");
  const [dailyStudyHours, setDailyStudyHours] = useState("");
  const [favoriteSubjects, setFavoriteSubjects] = useState([]);
  const [academicGoals, setAcademicGoals] = useState("");

  // Load existing saved profile on mount
  useEffect(() => {
    let isMounted = true;

    async function fetchProfile() {
      setInitialLoading(true);
      setErrorMessage(null);
      try {
        const response = await getAcademicProfile();
        if (isMounted && response?.status === "ok" && response?.data) {
          const profile = response.data.academicProfile;
          const analysis = response.data.analysis;

          if (profile) {
            if (profile.educationLevel) {
              setEducationLevel(
                profile.educationLevel === "Undergraduate" ? "College" : profile.educationLevel
              );
            }
            if (profile.stream) setStream(profile.stream);
            if (profile.boardOrUniversity) setBoardOrUniversity(profile.boardOrUniversity);
            if (Array.isArray(profile.subjects) && profile.subjects.length > 0) {
              setSubjects(
                profile.subjects.map((s) => ({
                  subjectName: s.subjectName || "",
                  marksObtained: s.marksObtained !== null && s.marksObtained !== undefined ? String(s.marksObtained) : "",
                  maxMarks: s.maxMarks !== null && s.maxMarks !== undefined ? String(s.maxMarks) : 100,
                  percentage: s.percentage !== null && s.percentage !== undefined ? String(s.percentage) : "",
                  confidence: s.confidence || "Not Specified"
                }))
              );
            }
            if (profile.attendancePercentage !== null && profile.attendancePercentage !== undefined) {
              setAttendancePercentage(String(profile.attendancePercentage));
            }
            if (profile.dailyStudyHours !== null && profile.dailyStudyHours !== undefined) {
              setDailyStudyHours(String(profile.dailyStudyHours));
            }
            if (Array.isArray(profile.favoriteSubjects)) {
              setFavoriteSubjects(profile.favoriteSubjects);
            }
            if (profile.academicGoals) {
              setAcademicGoals(profile.academicGoals);
            }
            if (profile.lastUpdated) {
              setLastSavedTimestamp(new Date(profile.lastUpdated).toLocaleString());
            }
          }

          if (analysis) {
            setAnalysisResult(analysis);
          }
        }
      } catch (err) {
        console.error("Failed to load academic profile:", err);
        // Fallback to student defaults if profile fetch fails
        if (isMounted) {
          if (student?.educationLevel) setEducationLevel(student.educationLevel);
          if (student?.courseOrStream) setStream(student.courseOrStream);
        }
      } finally {
        if (isMounted) setInitialLoading(false);
      }
    }

    fetchProfile();
    return () => {
      isMounted = false;
    };
  }, [student]);

  // Handle stream change & preset recommendation
  const handleApplyPreset = useCallback((presetStream) => {
    const preset = STREAM_PRESETS[presetStream];
    if (preset) {
      setSubjects(
        preset.map((s) => ({
          subjectName: s.subjectName,
          marksObtained: "",
          maxMarks: s.maxMarks || 100,
          percentage: "",
          confidence: s.confidence || "High"
        }))
      );
    }
  }, []);

  // Subject manipulation handlers
  const handleAddSubject = useCallback(() => {
    setSubjects((prev) => [
      ...prev,
      { subjectName: "", marksObtained: "", maxMarks: 100, percentage: "", confidence: "Medium" }
    ]);
  }, []);

  const handleRemoveSubject = useCallback((index) => {
    setSubjects((prev) => prev.filter((_, idx) => idx !== index));
  }, []);

  const handleSubjectChange = useCallback((index, field, value) => {
    setSubjects((prev) => {
      const next = [...prev];
      const current = { ...next[index], [field]: value };

      // Calculate percentage dynamically if marksObtained or maxMarks change
      if (field === "marksObtained" || field === "maxMarks") {
        const marks = Number(field === "marksObtained" ? value : current.marksObtained);
        const max = Number(field === "maxMarks" ? value : current.maxMarks);
        if (Number.isFinite(marks) && Number.isFinite(max) && max > 0 && marks >= 0) {
          current.percentage = String(Math.round((marks / max) * 1000) / 10);
        }
      }

      next[index] = current;
      return next;
    });

    // Clear specific field error
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next[`subjects[${index}].${field}`];
      return next;
    });
  }, []);

  // Toggle favorite subject
  const handleToggleFavorite = useCallback((subjectName) => {
    const trimmed = String(subjectName || "").trim();
    if (!trimmed) return;
    setFavoriteSubjects((prev) =>
      prev.includes(trimmed) ? prev.filter((s) => s !== trimmed) : [...prev, trimmed]
    );
  }, []);

  // Validate form client-side before sending
  const validateClientSide = useCallback(() => {
    const errors = {};

    subjects.forEach((subj, idx) => {
      if (!subj.subjectName || !subj.subjectName.trim()) {
        errors[`subjects[${idx}].subjectName`] = "Subject name is required.";
      }
      if (subj.marksObtained !== "" && subj.maxMarks !== "") {
        const marks = Number(subj.marksObtained);
        const max = Number(subj.maxMarks);
        if (Number.isNaN(marks) || marks < 0) {
          errors[`subjects[${idx}].marksObtained`] = "Marks cannot be negative.";
        }
        if (Number.isNaN(max) || max <= 0) {
          errors[`subjects[${idx}].maxMarks`] = "Maximum marks must be greater than 0.";
        }
        if (marks > max) {
          errors[`subjects[${idx}].marksObtained`] = "Marks obtained cannot exceed maximum marks.";
        }
      }
    });

    if (attendancePercentage !== "") {
      const att = Number(attendancePercentage);
      if (Number.isNaN(att) || att < 0 || att > 100) {
        errors.attendancePercentage = "Attendance must be between 0 and 100%.";
      }
    }

    if (dailyStudyHours !== "") {
      const hrs = Number(dailyStudyHours);
      if (Number.isNaN(hrs) || hrs < 0 || hrs > 24) {
        errors.dailyStudyHours = "Daily study hours must be between 0 and 24.";
      }
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }, [subjects, attendancePercentage, dailyStudyHours]);

  // Form submission / save handler
  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setErrorMessage(null);
    setSaveSuccess(false);

    if (!validateClientSide()) {
      return;
    }

    setIsSaving(true);
    try {
      const payload = {
        educationLevel,
        stream,
        boardOrUniversity,
        subjects: subjects.map((s) => ({
          subjectName: s.subjectName.trim(),
          marksObtained: s.marksObtained !== "" ? Number(s.marksObtained) : null,
          maxMarks: s.maxMarks !== "" ? Number(s.maxMarks) : null,
          percentage: s.percentage !== "" ? Number(s.percentage) : null,
          confidence: s.confidence || "Not Specified"
        })),
        attendancePercentage: attendancePercentage !== "" ? Number(attendancePercentage) : null,
        dailyStudyHours: dailyStudyHours !== "" ? Number(dailyStudyHours) : null,
        favoriteSubjects,
        academicGoals
      };

      const response = await saveAcademicProfile(payload);
      if (response?.status === "ok" && response?.data) {
        setSaveSuccess(true);
        if (response.data.analysis) {
          setAnalysisResult(response.data.analysis);
        }
        setLastSavedTimestamp(new Date().toLocaleString());
      } else {
        throw new Error(response?.message || "Failed to save academic profile.");
      }
    } catch (err) {
      console.error("Save profile error:", err);
      const apiDetails = err?.details && typeof err.details === "object" ? err.details : null;
      const apiFieldErrors =
        apiDetails?.errors && typeof apiDetails.errors === "object" ? apiDetails.errors : null;
      const baseMessage =
        apiDetails?.message || err?.message || "An error occurred while saving your academic profile.";
      const detailMessages = apiFieldErrors ? Object.values(apiFieldErrors).filter(Boolean) : [];
      setErrorMessage(
        detailMessages.length > 0 && !baseMessage.includes(detailMessages[0])
          ? `${baseMessage} (${detailMessages.join(" ")})`
          : baseMessage
      );
      if (apiFieldErrors) {
        setFieldErrors(apiFieldErrors);
      }
    } finally {
      setIsSaving(false);
    }
  };

  // Available subject names for favorite tags
  const enteredSubjectNames = useMemo(() => {
    return subjects.map((s) => s.subjectName.trim()).filter((n) => n.length > 0);
  }, [subjects]);

  if (initialLoading) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3">
        <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
        <p className="text-sm font-medium text-slate-600">Loading your academic profile...</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-8 pb-12">
      {/* Page Header */}
      <PageHeader
        title="Indian Student Academic Profile"
        description="Record your academic stream, subject performance, and study habits to receive a transparent academic strength analysis."
        badge="Academic Strengths"
        actions={
          <div className="flex items-center gap-3">
            {lastSavedTimestamp ? (
              <span className="text-xs text-slate-500">Last saved: {lastSavedTimestamp}</span>
            ) : null}
            <button
              type="button"
              onClick={handleSaveProfile}
              disabled={isSaving}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-xs hover:bg-blue-700 disabled:opacity-50"
            >
              {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              {isSaving ? "Saving..." : "Save Profile"}
            </button>
          </div>
        }
      />

      {/* Context Banner */}
      <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-4 text-sm text-blue-900">
        <div className="flex items-start gap-3">
          <Info className="mt-0.5 h-5 w-5 shrink-0 text-blue-600" />
          <div className="space-y-1">
            <p className="font-medium text-blue-950">Transparent Subject Performance Analysis</p>
            <p className="leading-relaxed text-blue-800">
              This module captures your actual school or college marks (CBSE, ICSE, State Boards, or University) to
              identify your strongest academic subjects and focus areas. All calculations are completely transparent
              descriptive analyses of your entered scores—no black-box estimates or foreign test predictions.
            </p>
          </div>
        </div>
      </div>

      {/* Notification Banners */}
      {saveSuccess && (
        <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-800">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
          <div>
            <p className="font-semibold text-emerald-950">Academic Profile Saved Successfully</p>
            <p className="text-sm text-emerald-800">
              Your subject performance and academic strengths have been updated.
            </p>
          </div>
        </div>
      )}

      {errorMessage && (
        <div className="flex items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-800">
          <AlertCircle className="h-5 w-5 shrink-0 text-rose-600" />
          <div>
            <p className="font-semibold text-rose-950">Unable to Save Profile</p>
            <p className="text-sm text-rose-800">{errorMessage}</p>
          </div>
        </div>
      )}

      {/* Main Grid: Form Left, Strength Summary Right */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left Column: Input Form (7 cols) */}
        <form onSubmit={handleSaveProfile} className="space-y-8 lg:col-span-7">
          {/* Section 1: Academic Stream & Education Level */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <GraduationCap className="h-5 w-5 text-blue-600" />
              1. Academic Stage &amp; Stream
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Specify your current education level and academic discipline.
            </p>

            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700">Education Level</label>
                <select
                  value={educationLevel}
                  onChange={(e) => setEducationLevel(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                >
                  <option value="Class 10">Class 10</option>
                  <option value="Class 12">Class 12</option>
                  <option value="College">Undergraduate / College</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">Academic Stream</label>
                <select
                  value={stream}
                  onChange={(e) => {
                    setStream(e.target.value);
                  }}
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                >
                  {INDIAN_STREAMS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700">
                  Board or University (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g., CBSE, CISCE, Maharashtra State Board, Mumbai University"
                  value={boardOrUniversity}
                  onChange={(e) => setBoardOrUniversity(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800 placeholder-slate-400 focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                />
              </div>
            </div>

            {/* Quick preset button */}
            {STREAM_PRESETS[stream] ? (
              <div className="mt-4 flex items-center justify-between rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
                <span>Want standard subjects for {stream}?</span>
                <button
                  type="button"
                  onClick={() => handleApplyPreset(stream)}
                  className="inline-flex items-center gap-1 font-medium text-blue-600 hover:text-blue-700"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Load Standard Subjects
                </button>
              </div>
            ) : null}
          </div>

          {/* Section 2: Subject-Wise Marks & Performance */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
                  <BookOpen className="h-5 w-5 text-blue-600" />
                  2. Subject Performance
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Enter your latest term, board exam, or internal marks.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddSubject}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-2xs hover:bg-slate-50"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Subject
              </button>
            </div>

            {/* Subject List */}
            <div className="mt-5 space-y-4">
              {subjects.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">
                  No subjects added yet. Click &quot;Add Subject&quot; or load stream presets above.
                </div>
              ) : (
                subjects.map((subj, idx) => (
                  <div
                    key={idx}
                    className="relative rounded-lg border border-slate-200 bg-slate-50/60 p-4 transition-colors hover:border-slate-300"
                  >
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                      {/* Subject Name */}
                      <div className="sm:col-span-5">
                        <label className="block text-[11px] font-medium text-slate-600">Subject Name</label>
                        <input
                          type="text"
                          placeholder="e.g., Mathematics"
                          value={subj.subjectName}
                          onChange={(e) => handleSubjectChange(idx, "subjectName", e.target.value)}
                          className={`mt-1 block w-full rounded-md border bg-white px-2.5 py-1.5 text-xs text-slate-800 ${
                            fieldErrors[`subjects[${idx}].subjectName`]
                              ? "border-rose-400 focus:ring-rose-500"
                              : "border-slate-300 focus:border-blue-500"
                          }`}
                        />
                        {fieldErrors[`subjects[${idx}].subjectName`] && (
                          <span className="mt-1 block text-[10px] text-rose-600">
                            {fieldErrors[`subjects[${idx}].subjectName`]}
                          </span>
                        )}
                      </div>

                      {/* Marks Obtained */}
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-medium text-slate-600">Marks</label>
                        <input
                          type="number"
                          placeholder="e.g. 88"
                          value={subj.marksObtained}
                          onChange={(e) => handleSubjectChange(idx, "marksObtained", e.target.value)}
                          className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-blue-500"
                          min="0"
                          max="1000"
                        />
                      </div>

                      {/* Max Marks */}
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-medium text-slate-600">Max</label>
                        <input
                          type="number"
                          placeholder="100"
                          value={subj.maxMarks}
                          onChange={(e) => handleSubjectChange(idx, "maxMarks", e.target.value)}
                          className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-blue-500"
                          min="1"
                          max="1000"
                        />
                      </div>

                      {/* Calculated Percentage Badge */}
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-medium text-slate-600">%</label>
                        <div className="mt-1 flex h-[31px] items-center justify-center rounded-md border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-700">
                          {subj.percentage ? `${subj.percentage}%` : "--"}
                        </div>
                      </div>

                      {/* Remove Button */}
                      <div className="flex items-end justify-end sm:col-span-1">
                        <button
                          type="button"
                          onClick={() => handleRemoveSubject(idx)}
                          className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          title="Remove subject"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {/* Secondary Row: Confidence Level */}
                    <div className="mt-3 flex items-center justify-between border-t border-slate-200/80 pt-2 text-[11px]">
                      <span className="text-slate-500">Academic Confidence:</span>
                      <div className="flex items-center gap-2">
                        {["High", "Medium", "Low"].map((level) => (
                          <button
                            key={level}
                            type="button"
                            onClick={() => handleSubjectChange(idx, "confidence", level)}
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-medium transition-colors ${
                              subj.confidence === level
                                ? level === "High"
                                  ? "bg-emerald-100 text-emerald-800"
                                  : level === "Medium"
                                  ? "bg-blue-100 text-blue-800"
                                  : "bg-amber-100 text-amber-800"
                                : "bg-white text-slate-500 hover:bg-slate-100"
                            }`}
                          >
                            {level}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Section 3: Study Habits & Academic Goals */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <Clock className="h-5 w-5 text-blue-600" />
              3. Study Habits &amp; Academic Goals (Optional)
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Provide context about your daily study routine and aspirations.
            </p>

            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Attendance Percentage (%)
                </label>
                <input
                  type="number"
                  placeholder="e.g., 85"
                  min="0"
                  max="100"
                  value={attendancePercentage}
                  onChange={(e) => setAttendancePercentage(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800 focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                />
                {fieldErrors.attendancePercentage && (
                  <span className="mt-1 block text-xs text-rose-600">
                    {fieldErrors.attendancePercentage}
                  </span>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Average Daily Study Hours (hrs/day)
                </label>
                <input
                  type="number"
                  placeholder="e.g., 3.5"
                  min="0"
                  max="24"
                  step="0.5"
                  value={dailyStudyHours}
                  onChange={(e) => setDailyStudyHours(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800 focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                />
                {fieldErrors.dailyStudyHours && (
                  <span className="mt-1 block text-xs text-rose-600">
                    {fieldErrors.dailyStudyHours}
                  </span>
                )}
              </div>

              {/* Favorite Subjects Tag Picker */}
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700">
                  Favorite Subjects (Click to select)
                </label>
                {enteredSubjectNames.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {enteredSubjectNames.map((name) => {
                      const isSelected = favoriteSubjects.includes(name);
                      return (
                        <button
                          key={name}
                          type="button"
                          onClick={() => handleToggleFavorite(name)}
                          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                            isSelected
                              ? "bg-rose-100 text-rose-800 ring-1 ring-rose-300"
                              : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                          }`}
                        >
                          <Heart
                            className={`h-3 w-3 ${
                              isSelected ? "fill-rose-500 text-rose-500" : "text-slate-400"
                            }`}
                          />
                          {name}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="mt-1 text-xs text-slate-400 italic">
                    Add subject names above to select your favorites.
                  </p>
                )}
              </div>

              {/* Academic Goals */}
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700">
                  Academic Aspirations &amp; Goals
                </label>
                <textarea
                  rows="3"
                  placeholder="e.g., Preparing for JEE Advanced / NEET; targeting 90%+ in CBSE Class 12; pursuing B.Tech in Computer Science."
                  value={academicGoals}
                  onChange={(e) => setAcademicGoals(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800 focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                />
              </div>
            </div>
          </div>

          {/* Form Actions */}
          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-blue-700 focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-50"
            >
              {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              {isSaving ? "Saving Academic Profile..." : "Save Academic Profile"}
            </button>
          </div>
        </form>

        {/* Right Column: Academic Strength Analysis Panel (5 cols) */}
        <div className="space-y-6 lg:col-span-5">
          <div className="sticky top-6 rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <Award className="h-5 w-5 text-indigo-600" />
              Academic Strength Summary
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Descriptive analysis computed directly from your saved marks.
            </p>

            {analysisResult && analysisResult.hasMarks ? (
              <div className="mt-5 space-y-5">
                {/* Overall Average Card */}
                <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-4 text-center">
                  <span className="text-xs font-medium uppercase tracking-wider text-indigo-600">
                    Overall Average Percentage
                  </span>
                  <div className="mt-1 text-3xl font-bold tracking-tight text-indigo-950">
                    {analysisResult.overallAveragePercentage}%
                  </div>
                  {analysisResult.performanceBand && (
                    <span className="mt-2 inline-flex items-center rounded-full bg-indigo-100 px-3 py-0.5 text-xs font-medium text-indigo-800">
                      {analysisResult.performanceBand}
                    </span>
                  )}
                  <p className="mt-2 text-[11px] text-slate-500">
                    Evaluated across {analysisResult.totalSubjectsWithMarks} subjects.
                  </p>
                </div>

                {/* Strongest Subjects */}
                <div className="rounded-lg border border-emerald-100 bg-emerald-50/40 p-4">
                  <h3 className="flex items-center gap-1.5 text-xs font-semibold text-emerald-950">
                    <TrendingUp className="h-4 w-4 text-emerald-600" />
                    Strongest Academic Subjects
                  </h3>
                  {analysisResult.strongestSubjects && analysisResult.strongestSubjects.length > 0 ? (
                    <ul className="mt-3 space-y-2">
                      {analysisResult.strongestSubjects.map((s, i) => (
                        <li
                          key={i}
                          className="flex items-center justify-between rounded-md bg-white p-2 text-xs shadow-2xs"
                        >
                          <span className="font-medium text-slate-800">{s.subjectName}</span>
                          <div className="flex items-center gap-2">
                            <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                              {s.percentage}%
                            </span>
                            {s.confidence && s.confidence !== "Not Specified" ? (
                              <span className="text-[10px] text-slate-400">({s.confidence} Conf.)</span>
                            ) : null}
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-2 text-xs text-slate-500">No high-scoring subjects identified yet.</p>
                  )}
                </div>

                {/* Focus / Improvement Areas */}
                {analysisResult.subjectsNeedingImprovement &&
                analysisResult.subjectsNeedingImprovement.length > 0 ? (
                  <div className="rounded-lg border border-amber-100 bg-amber-50/40 p-4">
                    <h3 className="flex items-center gap-1.5 text-xs font-semibold text-amber-950">
                      <TrendingDown className="h-4 w-4 text-amber-600" />
                      Subjects Needing Focus (&lt; 60%)
                    </h3>
                    <ul className="mt-3 space-y-2">
                      {analysisResult.subjectsNeedingImprovement.map((s, i) => (
                        <li
                          key={i}
                          className="flex items-center justify-between rounded-md bg-white p-2 text-xs shadow-2xs"
                        >
                          <span className="font-medium text-slate-800">{s.subjectName}</span>
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800">
                            {s.percentage}%
                          </span>
                        </li>
                      ))}
                    </ul>
                    <p className="mt-2 text-[11px] text-amber-800">
                      Targeted revision and practice tests can significantly lift scores in these areas.
                    </p>
                  </div>
                ) : null}

                {/* Study Habits Summary */}
                {analysisResult.studyHabits && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs">
                    <h3 className="flex items-center gap-1.5 font-semibold text-slate-900">
                      <Calendar className="h-4 w-4 text-slate-600" />
                      Study Habits Summary
                    </h3>
                    <div className="mt-3 space-y-2 text-slate-700">
                      {analysisResult.studyHabits.attendanceAssessment && (
                        <div className="flex justify-between">
                          <span className="text-slate-500">Attendance:</span>
                          <span className="font-medium text-slate-900">
                            {analysisResult.studyHabits.attendancePercentage}% (
                            {analysisResult.studyHabits.attendanceAssessment})
                          </span>
                        </div>
                      )}
                      {analysisResult.studyHabits.studyHoursAssessment && (
                        <div className="flex justify-between">
                          <span className="text-slate-500">Daily Study:</span>
                          <span className="font-medium text-slate-900">
                            {analysisResult.studyHabits.dailyStudyHours} hrs/day (
                            {analysisResult.studyHabits.studyHoursAssessment})
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Methodology Notice */}
                <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3 text-[11px] leading-relaxed text-slate-500">
                  <p className="font-medium text-slate-700">Descriptive Academic Signal</p>
                  <p className="mt-0.5">
                    This profile summarizes your verified school performance. In our system architecture, academic
                    scores provide developmental context and never act as an exclusionary career gatekeeper.
                  </p>
                </div>
              </div>
            ) : (
              <div className="mt-5 rounded-lg border border-dashed border-slate-200 p-8 text-center">
                <Target className="mx-auto h-8 w-8 text-slate-400" />
                <p className="mt-2 text-xs font-semibold text-slate-800">No Marks Recorded Yet</p>
                <p className="mt-1 text-xs text-slate-500">
                  Enter and save your subject marks on the left to compute your academic strength summary, overall
                  average, and strongest subjects.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
