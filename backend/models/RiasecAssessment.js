import mongoose from "mongoose";

export const ASSESSMENT_STATUSES = ["in_progress", "completed", "abandoned"];

const responseItemSchema = new mongoose.Schema(
  {
    questionIndex: {
      type: Number,
      required: [true, "Question index is required."],
      min: [1, "Question index must be at least 1."],
      max: [30, "Question index cannot exceed 30."]
    },
    questionId: {
      type: String,
      trim: true,
      default: ""
    },
    responseValue: {
      type: Number,
      required: [true, "Response value is required."],
      min: [1, "Response value must be between 1 and 5."],
      max: [5, "Response value must be between 1 and 5."]
    },
    answeredAt: {
      type: Date,
      default: Date.now
    }
  },
  { _id: false }
);

const dimensionScoreSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      trim: true
    },
    title: {
      type: String,
      required: true,
      trim: true
    },
    description: {
      type: String,
      trim: true,
      default: ""
    },
    score: {
      type: Number,
      required: true
    }
  },
  { _id: false }
);

const riasecAssessmentSchema = new mongoose.Schema(
  {
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Student",
      required: [true, "Assessment must be associated with a student."],
      index: true
    },
    provider: {
      type: String,
      required: true,
      default: "onet_web_services",
      trim: true
    },
    assessmentType: {
      type: String,
      required: true,
      default: "mini_ip_30",
      trim: true
    },
    questionSetVersion: {
      type: String,
      default: "official_mini_ip_30",
      trim: true
    },
    status: {
      type: String,
      enum: {
        values: ASSESSMENT_STATUSES,
        message: "Status must be in_progress, completed, or abandoned."
      },
      default: "in_progress",
      index: true
    },
    responses: {
      type: [responseItemSchema],
      default: []
    },
    scores: {
      type: [dimensionScoreSchema],
      default: []
    },
    resultMetadata: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    },
    startedAt: {
      type: Date,
      default: Date.now,
      required: true
    },
    completedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true
  }
);

// Compound indexes for history queries and active session resolution
riasecAssessmentSchema.index({ student: 1, createdAt: -1 });
riasecAssessmentSchema.index({ student: 1, status: 1 });

/**
 * Serializes the assessment into a clean, client-safe representation.
 */
riasecAssessmentSchema.methods.toSummary = function () {
  return {
    id: this._id.toString(),
    status: this.status,
    assessmentType: this.assessmentType,
    answeredCount: Array.isArray(this.responses) ? this.responses.length : 0,
    startedAt: this.startedAt,
    completedAt: this.completedAt,
    scores: this.status === "completed" ? this.scores : [],
    resultMetadata: this.status === "completed" ? this.resultMetadata : null,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt
  };
};

const RiasecAssessment = mongoose.model("RiasecAssessment", riasecAssessmentSchema);

export default RiasecAssessment;
