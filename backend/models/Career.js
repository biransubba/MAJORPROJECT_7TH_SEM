import mongoose from "mongoose";

/**
 * 11 Standardized Career Domains defined for the AI-Based Education and Career Recommendation System.
 */
export const CAREER_DOMAINS = [
  "Science, Technology and IT",
  "Engineering and Manufacturing",
  "Healthcare and Life Sciences",
  "Business, Commerce and Finance",
  "Education and Research",
  "Arts, Design and Media",
  "Law, Government and Public Administration",
  "Agriculture and Environment",
  "Defence, Security and Public Safety",
  "Hospitality, Tourism and Services",
  "Skilled Trades, Transport and Logistics"
];

/**
 * Mapping confidence levels between Indian occupations and international classifications.
 */
export const MAPPING_CONFIDENCE_LEVELS = [
  "direct",
  "close",
  "analogous",
  "custom_indian"
];

/**
 * Formal verification statuses for occupations and data subsets.
 */
export const VERIFICATION_STATUSES = [
  "verified",
  "partially_verified",
  "pending_review",
  "rejected"
];

/**
 * Traceable primary and authoritative source types.
 */
export const SOURCE_TYPES = [
  "nco_2015",
  "ncs_portal",
  "onet_v2",
  "ministry_guideline",
  "statutory_body",
  "expert_review"
];

const entranceExamSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    conductingBody: { type: String, trim: true, default: "" },
    frequency: { type: String, trim: true, default: "Annual" },
    scope: { type: String, trim: true, default: "" },
    verified: { type: Boolean, default: false }
  },
  { _id: false }
);

const careerProgressionSchema = new mongoose.Schema(
  {
    stage: { type: String, required: true, trim: true },
    typicalRole: { type: String, required: true, trim: true },
    experienceYears: { type: String, trim: true, default: "" },
    keyResponsibilities: { type: String, trim: true, default: "" }
  },
  { _id: false }
);

const sourceCitationSchema = new mongoose.Schema(
  {
    sourceType: {
      type: String,
      required: true,
      enum: {
        values: SOURCE_TYPES,
        message: "Source type must be one of the defined SOURCE_TYPES."
      }
    },
    sourceName: { type: String, required: true, trim: true },
    sourceUrl: { type: String, trim: true, default: "" },
    publicationOrVersion: { type: String, trim: true, default: "" },
    retrievalDate: { type: Date, default: Date.now },
    fieldsSupported: { type: [String], default: [] }
  },
  { _id: false }
);

const careerSchema = new mongoose.Schema(
  {
    // 1. Basic Identification
    occupationId: {
      type: String,
      required: [true, "Unique occupationId slug is required."],
      unique: true,
      lowercase: true,
      trim: true,
      index: true
    },
    occupationTitle: {
      type: String,
      required: [true, "Occupation title is required."],
      trim: true,
      index: true
    },
    alternativeTitles: {
      type: [String],
      default: []
    },
    domain: {
      type: String,
      required: [true, "Career domain is required."],
      enum: {
        values: CAREER_DOMAINS,
        message: "Domain must be one of the 11 defined CAREER_DOMAINS."
      },
      index: true
    },
    subDomain: {
      type: String,
      required: [true, "Sub-domain is required."],
      trim: true
    },
    shortDescription: {
      type: String,
      required: [true, "Short description is required."],
      trim: true,
      maxlength: [400, "Short description cannot exceed 400 characters."]
    },
    detailedDescription: {
      type: String,
      required: [true, "Detailed description is required."],
      trim: true
    },

    // 2. Indian Occupational Classification (NCO 2015 & NCS)
    indianClassification: {
      country: { type: String, default: "IN" },
      // Optional when no verified 8-digit code is published (e.g. pending_review modern roles)
      ncoCode: { type: String, trim: true, default: null, index: true },
      ncoTitle: { type: String, trim: true, default: null },
      ncoDivision: { type: String, trim: true, default: null },
      ncoSubDivision: { type: String, trim: true, default: null },
      ncoGroup: { type: String, trim: true, default: null },
      ncoUnitGroup: { type: String, trim: true, default: null },
      ncsJobRoleCode: { type: String, trim: true, default: "" },
      ministryOrSector: { type: String, trim: true, default: "" },
      typicalEmployerTypes: { type: [String], default: [] },
      mappingConfidence: {
        type: String,
        enum: {
          values: MAPPING_CONFIDENCE_LEVELS,
          message: "Mapping confidence must be direct, close, analogous, or custom_indian."
        },
        default: "direct"
      },
      mappingVerificationStatus: {
        type: String,
        enum: {
          values: VERIFICATION_STATUSES,
          message: "Mapping verification status must be verified, partially_verified, pending_review, or rejected."
        },
        default: "pending_review"
      },
      mappingEvidence: { type: String, trim: true, default: "" },
      mappingReviewerNotes: { type: String, trim: true, default: "" }
    },

    // 3. Official RIASEC Profile (O*NET v2.0 Standardized)
    riasec: {
      // Optional for custom Indian occupations with no US equivalent (non-unique index)
      onetSocCode: { type: String, trim: true, default: null, index: true },
      onetTitle: { type: String, trim: true, default: null },
      // Optional when no valid occupational mapping exists; 1-3 letters or null
      riasecCode: {
        type: String,
        trim: true,
        uppercase: true,
        default: null,
        index: true
      },
      // Optional standardized 0-100 scores; null if unavailable (e.g. military or custom Indian)
      scores: {
        realistic: { type: Number, min: 0, max: 100, default: null },
        investigative: { type: Number, min: 0, max: 100, default: null },
        artistic: { type: Number, min: 0, max: 100, default: null },
        social: { type: Number, min: 0, max: 100, default: null },
        enterprising: { type: Number, min: 0, max: 100, default: null },
        conventional: { type: Number, min: 0, max: 100, default: null }
      },
      riasecSource: { type: String, default: "onet_web_services_v2" },
      riasecSourceVersion: { type: String, default: "O*NET 31.0" },
      riasecVerificationStatus: {
        type: String,
        enum: {
          values: VERIFICATION_STATUSES,
          message: "RIASEC verification status must be verified, partially_verified, pending_review, or rejected."
        },
        default: "pending_review"
      }
    },

    // 4. Tiered Educational Pathways
    educationPathways: {
      class10: {
        streamChoices: { type: [String], default: [] },
        nextStage: { type: String, trim: true, default: "" },
        relevantSchoolSubjects: { type: [String], default: [] },
        guidanceNotes: { type: String, trim: true, default: "" }
      },
      class12: {
        relevantStreams: { type: [String], default: [] },
        undergraduatePathways: { type: [String], default: [] },
        entranceExaminations: { type: [entranceExamSchema], default: [] },
        alternativePathways: { type: [String], default: [] },
        guidanceNotes: { type: String, trim: true, default: "" }
      },
      college: {
        relevantDegrees: { type: [String], default: [] },
        specializations: { type: [String], default: [] },
        postgraduateOptions: { type: [String], default: [] },
        certifications: { type: [String], default: [] },
        professionalQualifications: { type: [String], default: [] },
        guidanceNotes: { type: String, trim: true, default: "" }
      }
    },

    // 5. Skills, Knowledge & Activities
    skillsAndKnowledge: {
      technicalSkills: { type: [String], default: [] },
      softSkills: { type: [String], default: [] },
      knowledgeAreas: { type: [String], default: [] },
      workActivities: { type: [String], default: [] },
      toolsAndTechnology: { type: [String], default: [] }
    },

    // 6. Occupational Characteristics
    careerInfo: {
      typicalResponsibilities: { type: [String], default: [] },
      workEnvironment: {
        setting: { type: String, trim: true, default: "" },
        physicalDemands: { type: String, trim: true, default: "Low" },
        workPace: { type: String, trim: true, default: "Standard" },
        travelRequirement: { type: String, trim: true, default: "Minimal" }
      },
      employmentSectors: { type: [String], default: [] },
      progressionPaths: { type: [careerProgressionSchema], default: [] },
      relatedOccupations: { type: [String], default: [] }
    },

    // 7. Provenance & Verification Tracking
    sources: {
      type: [sourceCitationSchema],
      default: []
    },
    overallVerificationStatus: {
      type: String,
      enum: {
        values: VERIFICATION_STATUSES,
        message: "Overall verification status must be verified, partially_verified, pending_review, or rejected."
      },
      default: "pending_review",
      index: true
    },
    verifiedFields: {
      type: [String],
      default: []
    },
    reviewerNotes: {
      type: String,
      trim: true,
      default: ""
    },
    occupationDataVersion: {
      type: String,
      default: "1.0.0"
    },
    lastVerifiedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true
  }
);

// Compound indexes for recommendation queries and filters
careerSchema.index({ domain: 1, "riasec.riasecCode": 1 });
careerSchema.index({ overallVerificationStatus: 1, domain: 1 });

/**
 * Serializes the career document into a clean summary representation.
 */
careerSchema.methods.toSummary = function () {
  return {
    id: this._id ? this._id.toString() : null,
    occupationId: this.occupationId,
    occupationTitle: this.occupationTitle,
    domain: this.domain,
    subDomain: this.subDomain,
    shortDescription: this.shortDescription,
    ncoCode: this.indianClassification?.ncoCode || null,
    onetSocCode: this.riasec?.onetSocCode || null,
    riasecCode: this.riasec?.riasecCode || null,
    overallVerificationStatus: this.overallVerificationStatus
  };
};

export const Career = mongoose.models.Career || mongoose.model("Career", careerSchema);
export default Career;
