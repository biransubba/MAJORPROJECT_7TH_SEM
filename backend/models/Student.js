import bcrypt from "bcrypt";
import mongoose from "mongoose";

export const EDUCATION_LEVELS = ["Class 10", "Class 12", "College"];

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const subjectMarkSchema = new mongoose.Schema(
  {
    subjectName: {
      type: String,
      required: [true, "Subject name is required."],
      trim: true,
      maxlength: [100, "Subject name cannot exceed 100 characters."]
    },
    marksObtained: {
      type: Number,
      min: [0, "Marks obtained cannot be negative."],
      max: [1000, "Marks obtained cannot exceed 1000."],
      default: null
    },
    maxMarks: {
      type: Number,
      min: [1, "Maximum marks must be greater than zero."],
      max: [1000, "Maximum marks cannot exceed 1000."],
      default: null
    },
    percentage: {
      type: Number,
      min: [0, "Percentage cannot be less than 0."],
      max: [100, "Percentage cannot exceed 100."],
      default: null
    },
    confidence: {
      type: String,
      enum: {
        values: ["High", "Medium", "Low", "Not Specified"],
        message: "Confidence must be High, Medium, Low, or Not Specified."
      },
      default: "Not Specified"
    }
  },
  { _id: false }
);

const academicProfileSchema = new mongoose.Schema(
  {
    educationLevel: {
      type: String,
      trim: true,
      default: ""
    },
    stream: {
      type: String,
      trim: true,
      default: ""
    },
    boardOrUniversity: {
      type: String,
      trim: true,
      maxlength: [150, "Board or university cannot exceed 150 characters."],
      default: ""
    },
    subjects: {
      type: [subjectMarkSchema],
      default: []
    },
    attendancePercentage: {
      type: Number,
      min: [0, "Attendance cannot be less than 0%."],
      max: [100, "Attendance cannot exceed 100%."],
      default: null
    },
    dailyStudyHours: {
      type: Number,
      min: [0, "Study hours cannot be negative."],
      max: [24, "Study hours cannot exceed 24."],
      default: null
    },
    favoriteSubjects: {
      type: [String],
      default: []
    },
    academicGoals: {
      type: String,
      trim: true,
      maxlength: [500, "Academic goals cannot exceed 500 characters."],
      default: ""
    },
    lastUpdated: {
      type: Date,
      default: Date.now
    }
  },
  { _id: false }
);

const studentSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: [true, "Full name is required."],
      trim: true,
      minlength: [2, "Full name must be at least 2 characters."],
      maxlength: [100, "Full name cannot exceed 100 characters."]
    },
    email: {
      type: String,
      required: [true, "Email address is required."],
      unique: true,
      lowercase: true,
      trim: true,
      match: [EMAIL_REGEX, "Please provide a valid email address."]
    },
    passwordHash: {
      type: String,
      required: [true, "Password hash is required."],
      select: false
    },
    dateOfBirth: {
      type: Date,
      default: null
    },
    educationLevel: {
      type: String,
      required: [true, "Current education level is required."],
      enum: {
        values: EDUCATION_LEVELS,
        message: "Education level must be Class 10, Class 12, or College."
      }
    },
    institutionName: {
      type: String,
      trim: true,
      maxlength: [150, "Institution name cannot exceed 150 characters."],
      default: ""
    },
    courseOrStream: {
      type: String,
      trim: true,
      maxlength: [120, "Course or stream cannot exceed 120 characters."],
      default: ""
    },
    declaredSkills: {
      type: [
        {
          type: String,
          trim: true,
          minlength: [1, "Skill name cannot be empty."],
          maxlength: [60, "Skill name cannot exceed 60 characters."]
        }
      ],
      default: [],
      validate: {
        validator: (skills) => Array.isArray(skills) && skills.length <= 50,
        message: "Declared skills cannot exceed 50 entries."
      }
    },
    academicProfile: {
      type: academicProfileSchema,
      default: null
    }
  },
  {
    timestamps: true
  }
);

/**
 * Verifies a plain-text candidate password against the stored bcrypt hash.
 */
studentSchema.methods.comparePassword = function comparePassword(candidatePassword) {
  if (!candidatePassword || !this.passwordHash) {
    return Promise.resolve(false);
  }
  return bcrypt.compare(candidatePassword, this.passwordHash);
};

/**
 * Returns a sanitized student profile object without password hashes or internal fields.
 */
studentSchema.methods.toSafeProfile = function toSafeProfile() {
  return {
    id: this._id.toString(),
    fullName: this.fullName,
    email: this.email,
    dateOfBirth: this.dateOfBirth ? this.dateOfBirth.toISOString().split("T")[0] : null,
    educationLevel: this.educationLevel,
    institutionName: this.institutionName || "",
    courseOrStream: this.courseOrStream || "",
    declaredSkills:
      this.educationLevel === "College" && Array.isArray(this.declaredSkills)
        ? this.declaredSkills
        : [],
    academicProfile: this.academicProfile || null,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt
  };
};

const Student = mongoose.model("Student", studentSchema);

export default Student;

