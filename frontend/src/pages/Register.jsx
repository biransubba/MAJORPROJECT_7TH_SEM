import { AlertCircle, Eye, EyeOff, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import AuthLayout from "../layouts/AuthLayout";

const EDUCATION_OPTIONS = ["Class 10", "Class 12", "College"];

/**
 * Student Registration page integrating with POST /api/auth/register.
 */
export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    fullName: "",
    email: "",
    password: "",
    confirmPassword: "",
    educationLevel: "Class 12",
    dateOfBirth: "",
    institutionName: "",
    courseOrStream: ""
  });
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    document.title = "Create Account | CareerPath AI";
  }, []);

  function updateField(field, value) {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: "" }));
    }
  }

  function validateForm() {
    const errors = {};

    const trimmedName = formData.fullName.trim();
    if (!trimmedName) {
      errors.fullName = "Full name is required.";
    } else if (trimmedName.length < 2) {
      errors.fullName = "Full name must be at least 2 characters.";
    }

    const trimmedEmail = formData.email.trim();
    if (!trimmedEmail) {
      errors.email = "Email address is required.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      errors.email = "Please enter a valid email address.";
    }

    if (!formData.password) {
      errors.password = "Password is required.";
    } else if (formData.password.length < 8) {
      errors.password = "Password must be at least 8 characters long.";
    }

    if (formData.confirmPassword !== formData.password) {
      errors.confirmPassword = "Passwords do not match.";
    }

    if (!EDUCATION_OPTIONS.includes(formData.educationLevel)) {
      errors.educationLevel = "Please select your education level.";
    }

    if (formData.dateOfBirth && new Date(formData.dateOfBirth) > new Date()) {
      errors.dateOfBirth = "Date of birth cannot be in the future.";
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setServerError("");

    if (!validateForm()) {
      return;
    }

    setIsSubmitting(true);
    try {
      await register({
        fullName: formData.fullName.trim(),
        email: formData.email.trim(),
        password: formData.password,
        educationLevel: formData.educationLevel,
        dateOfBirth: formData.dateOfBirth || null,
        institutionName: formData.institutionName.trim(),
        courseOrStream: formData.courseOrStream.trim()
      });
      navigate("/", { replace: true });
    } catch (error) {
      const apiFieldErrors = error?.details?.errors;
      if (apiFieldErrors && typeof apiFieldErrors === "object") {
        setFieldErrors(apiFieldErrors);
      }
      setServerError(error?.message || "Registration failed. Please review your details.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Create your student account"
      subtitle="Register to save your academic profile and access your student dashboard."
      footer={
        <>
          Already have an account?{" "}
          <Link to="/login" className="font-medium text-blue-600 hover:text-blue-700">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {serverError ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
            <span>{serverError}</span>
          </div>
        ) : null}

        <div>
          <label htmlFor="register-fullname" className="block text-xs font-medium text-slate-700">
            Full Name <span className="text-red-500">*</span>
          </label>
          <input
            id="register-fullname"
            name="fullName"
            type="text"
            autoComplete="name"
            value={formData.fullName}
            onChange={(event) => updateField("fullName", event.target.value)}
            placeholder="e.g., Aarav Sharma"
            className={`mt-1.5 w-full rounded-lg border px-3 py-2 text-sm text-slate-900 focus:outline-2 focus:outline-offset-0 focus:outline-blue-600 ${
              fieldErrors.fullName ? "border-red-300 bg-red-50/40" : "border-slate-300 bg-white"
            }`}
          />
          {fieldErrors.fullName ? (
            <p className="mt-1 text-xs text-red-600">{fieldErrors.fullName}</p>
          ) : null}
        </div>

        <div>
          <label htmlFor="register-email" className="block text-xs font-medium text-slate-700">
            Email Address <span className="text-red-500">*</span>
          </label>
          <input
            id="register-email"
            name="email"
            type="email"
            autoComplete="email"
            value={formData.email}
            onChange={(event) => updateField("email", event.target.value)}
            placeholder="student@example.edu"
            className={`mt-1.5 w-full rounded-lg border px-3 py-2 text-sm text-slate-900 focus:outline-2 focus:outline-offset-0 focus:outline-blue-600 ${
              fieldErrors.email ? "border-red-300 bg-red-50/40" : "border-slate-300 bg-white"
            }`}
          />
          {fieldErrors.email ? (
            <p className="mt-1 text-xs text-red-600">{fieldErrors.email}</p>
          ) : null}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="register-level" className="block text-xs font-medium text-slate-700">
              Education Level <span className="text-red-500">*</span>
            </label>
            <select
              id="register-level"
              name="educationLevel"
              value={formData.educationLevel}
              onChange={(event) => updateField("educationLevel", event.target.value)}
              className={`mt-1.5 w-full rounded-lg border px-3 py-2 text-sm text-slate-900 focus:outline-2 focus:outline-offset-0 focus:outline-blue-600 ${
                fieldErrors.educationLevel
                  ? "border-red-300 bg-red-50/40"
                  : "border-slate-300 bg-white"
              }`}
            >
              {EDUCATION_OPTIONS.map((level) => (
                <option key={level} value={level}>
                  {level}
                </option>
              ))}
            </select>
            {fieldErrors.educationLevel ? (
              <p className="mt-1 text-xs text-red-600">{fieldErrors.educationLevel}</p>
            ) : null}
          </div>

          <div>
            <label htmlFor="register-dob" className="block text-xs font-medium text-slate-700">
              Date of Birth <span className="text-slate-400">(optional)</span>
            </label>
            <input
              id="register-dob"
              name="dateOfBirth"
              type="date"
              value={formData.dateOfBirth}
              onChange={(event) => updateField("dateOfBirth", event.target.value)}
              className={`mt-1.5 w-full rounded-lg border px-3 py-2 text-sm text-slate-900 focus:outline-2 focus:outline-offset-0 focus:outline-blue-600 ${
                fieldErrors.dateOfBirth ? "border-red-300 bg-red-50/40" : "border-slate-300 bg-white"
              }`}
            />
            {fieldErrors.dateOfBirth ? (
              <p className="mt-1 text-xs text-red-600">{fieldErrors.dateOfBirth}</p>
            ) : null}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="register-institution"
              className="block text-xs font-medium text-slate-700"
            >
              Institution <span className="text-slate-400">(optional)</span>
            </label>
            <input
              id="register-institution"
              name="institutionName"
              type="text"
              value={formData.institutionName}
              onChange={(event) => updateField("institutionName", event.target.value)}
              placeholder="School or college"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-2 focus:outline-offset-0 focus:outline-blue-600"
            />
          </div>

          <div>
            <label htmlFor="register-stream" className="block text-xs font-medium text-slate-700">
              Course / Stream <span className="text-slate-400">(optional)</span>
            </label>
            <input
              id="register-stream"
              name="courseOrStream"
              type="text"
              value={formData.courseOrStream}
              onChange={(event) => updateField("courseOrStream", event.target.value)}
              placeholder="e.g., Science, B.Tech"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-2 focus:outline-offset-0 focus:outline-blue-600"
            />
          </div>
        </div>

        <div>
          <label htmlFor="register-password" className="block text-xs font-medium text-slate-700">
            Password <span className="text-red-500">*</span>
          </label>
          <div className="relative mt-1.5">
            <input
              id="register-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              value={formData.password}
              onChange={(event) => updateField("password", event.target.value)}
              placeholder="Minimum 8 characters"
              className={`w-full rounded-lg border py-2 pr-10 pl-3 text-sm text-slate-900 focus:outline-2 focus:outline-offset-0 focus:outline-blue-600 ${
                fieldErrors.password ? "border-red-300 bg-red-50/40" : "border-slate-300 bg-white"
              }`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-600"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {fieldErrors.password ? (
            <p className="mt-1 text-xs text-red-600">{fieldErrors.password}</p>
          ) : null}
        </div>

        <div>
          <label htmlFor="register-confirm" className="block text-xs font-medium text-slate-700">
            Confirm Password <span className="text-red-500">*</span>
          </label>
          <input
            id="register-confirm"
            name="confirmPassword"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            value={formData.confirmPassword}
            onChange={(event) => updateField("confirmPassword", event.target.value)}
            placeholder="Re-enter your password"
            className={`mt-1.5 w-full rounded-lg border px-3 py-2 text-sm text-slate-900 focus:outline-2 focus:outline-offset-0 focus:outline-blue-600 ${
              fieldErrors.confirmPassword
                ? "border-red-300 bg-red-50/40"
                : "border-slate-300 bg-white"
            }`}
          />
          {fieldErrors.confirmPassword ? (
            <p className="mt-1 text-xs text-red-600">{fieldErrors.confirmPassword}</p>
          ) : null}
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Creating account...</span>
            </>
          ) : (
            <span>Create Student Account</span>
          )}
        </button>
      </form>
    </AuthLayout>
  );
}

