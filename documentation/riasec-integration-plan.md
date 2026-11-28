# O*NET RIASEC Interest Assessment — Integration Architecture Plan (Version 2.0)

**Task Reference:** TASK 6A.1.1 — Correct and Finalize O*NET API Architecture  
**Date:** November 2026  
**Status:** Architecture Specification & Foundation Plan (Aligned with O*NET Web Services API v2.0)  
**Project Root:** `c:\Users\biran\Desktop\project_7`  

---

## 1. Executive Summary & Version 2.0 Architectural Realignment

Following review of the official **O*NET Web Services API Version 2.0** documentation, this plan supersedes legacy v1 assumptions (HTTP Basic Authentication with username/password) and establishes the corrected architectural blueprint for integrating the official **30-question Mini Interest Profiler (Mini-IP)** into the AI-Based Education and Career Recommendation System.

### Key Realignment Summary

| Architectural Dimension | Legacy Assumption (v1) | Confirmed O*NET API Version 2.0 | Status |
| :--- | :--- | :--- | :--- |
| **Base URL** | `https://services.onetcenter.org/ws/` | `https://api-v2.onetcenter.org` | **Confirmed** |
| **Authentication Scheme** | HTTP Basic Auth (`Authorization: Basic <base64>`) | `X-API-Key` Custom HTTP Header | **Confirmed** |
| **Credential Management** | `ONET_USERNAME` + `ONET_PASSWORD` | Single token: `ONET_API_KEY` | **Confirmed** |
| **Questions Endpoint** | Undocumented generic path | `GET /mnm/interestprofiler/questions_30` | **Confirmed** |
| **Pagination Handling** | Assumed single-page response | Paginated response (`start`, `end`, `total`); iterative retrieval | **Confirmed** |
| **Documented Likert Scale** | 1 to 5 Likert scale | `1`: Strongly Dislike, `2`: Dislike, `3`: Unsure, `4`: Like, `5`: Strongly Like | **Confirmed** |
| **Scoring / Results Endpoint**| Assumed POST payload | `GET /mnm/interestprofiler/results?answers=[answer string]` | **Confirmed** |
| **Answer String Length** | Assumed 30 digits | **Uncertain:** Documentation cites 30 questions but references 60-character answer strings | **Pending Integration Test** |
| **Holland Code Field** | Assumed returned by API | Result returns six dimension entries; Holland code presence unconfirmed | **Flexible Schema** |
| **Score Range** | Assumed 0–100 scale | Documented only as numeric `score` per dimension | **Flexible Schema** |

> [!IMPORTANT]
> **Strict Non-Guessing Policy:** In accordance with architectural guidelines, the backend will **not guess** the answer string length (30 vs 60 characters), will **not calculate scores locally**, and will **not hardcode mock questions or unverified responses**. An automated integration verification test will be executed immediately upon credential approval before implementing answer submission.

---

## 2. Existing Architecture Inspected

The project codebase was thoroughly inspected to ensure alignment with existing conventions and absolute non-disruption of Module 1 (Academic Performance Prediction):

### 2.1 Backend Architecture (`backend/`)
- **Runtime & Framework:** Node.js (v20+) with Express (v4.21.2) using native ES Modules (`"type": "module"`).
- **Database & ODM:** MongoDB (v8.10.0 Mongoose) connected via `backend/config/db.js` to database `ai_career_recommendation`.
- **Environment & Configuration:** `backend/config/env.js` validates environment variables with fallbacks.
  - *Configuration Update Required for v2.0:* Transition from `ONET_USERNAME` / `ONET_PASSWORD` to `ONET_API_KEY` and update the base URL to `https://api-v2.onetcenter.org`.
- **Authentication Middleware:** `backend/middleware/authMiddleware.js` implements `protect`, verifying Bearer JWT tokens via `jsonwebtoken` and attaching `req.student`.
- **Error Normalization:** `backend/middleware/errorMiddleware.js` formats error responses as `{ status: "error", message, errors }`.
- **Existing Routes:** Mounted in `backend/server.js`:
  - `/api/health` -> `healthRoutes.js`
  - `/api/auth` -> `authRoutes.js`
  - `/api/students` -> `studentRoutes.js`
  - `/api/academic` -> `academicRoutes.js`

### 2.2 Frontend Architecture (`frontend/`)
- **Framework & Tooling:** React (v19) bundled with Vite (v8) and styled via Tailwind CSS (v4).
- **Routing & State:** `react-router-dom` (v7) with `<ProtectedRoute />` guarding private routes. Global auth state is handled by `frontend/src/context/AuthContext.jsx`.
- **API Client:** `frontend/src/services/apiClient.js` provides a centralized Fetch wrapper with Bearer token injection and `AbortController` timeout management.
- **Design System & Components:**
  - `PageHeader.jsx`: Standardized module header.
  - `StatCard.jsx`: Reusable metric cards.
  - `ChartCard.jsx`: Recharts container already configured with `RadarChart` for RIASEC dimensions.
  - `EmptyState.jsx`: Standardized empty state containers.
- **Existing Shell Page:** `frontend/src/pages/RiasecAssessment.jsx` already renders the visual shell for Module 2.

---

## 3. Confirmed O*NET Web Services API v2.0 Specifications

### 3.1 Authentication & Endpoint Topology
- **Base URL:** `https://api-v2.onetcenter.org`
- **Authentication Header:**
  ```http
  X-API-Key: <ONET_API_KEY>
  ```
- **Content Negotiation:**
  ```http
  Accept: application/json
  ```
- **Security Rule:** The API key is stored exclusively in `backend/.env` as `ONET_API_KEY` and is never exposed to the React frontend or included in API responses.

### 3.2 Confirmed Questions Endpoint
- **HTTP Method:** `GET`
- **Path:** `/mnm/interestprofiler/questions_30`
- **Full URL:** `https://api-v2.onetcenter.org/mnm/interestprofiler/questions_30`
- **Documented Response Fields:**
  - `total`: Total number of questions in the pool (30 for Mini-IP).
  - `start`: Pagination start index.
  - `end`: Pagination end index.
  - `question`: Array of question items containing:
    - `index`: Numeric 1-based question sequence number.
    - `area`: RIASEC dimension code or descriptor.
    - `text`: Work activity description (e.g., "Build kitchen cabinets").
  - `answer_option`: Documented 5-option response scale with numeric values and human labels:
    - `1` = *Strongly Dislike*
    - `2` = *Dislike*
    - `3` = *Unsure*
    - `4` = *Like*
    - `5` = *Strongly Like*
  - `link`: Pagination navigation links.
- **Backend Retrieval Strategy:** The backend `onetService.js` will fetch the complete question set by following pagination parameters (`start` and `end`), ensuring all 30 questions are retrieved even if the API paginates in batches (e.g., 10 or 20 per page). Questions will be cached in-memory on the backend to avoid exceeding rate quotas.

### 3.3 Confirmed Results & Scoring Endpoint
- **HTTP Method:** `GET`
- **Path:** `/mnm/interestprofiler/results?answers=[answer string]`
- **Full URL:** `https://api-v2.onetcenter.org/mnm/interestprofiler/results?answers=[answer string]`
- **Documented Response Structure:**
  - Contains six RIASEC interest area entries:
    - `code`: Holland code identifier (e.g., `"R"`, `"I"`, `"A"`, `"S"`, `"E"`, `"C"`).
    - `title`: Name of the dimension (e.g., `"Realistic"`).
    - `description`: Formal summary of the vocational interest area.
    - `score`: Numeric score generated by the official scoring engine.
- **Scoring Rule:** All scoring is delegated exclusively to this official O*NET endpoint. The backend will **never calculate or approximate scores locally**.

---

## 4. Unresolved Integration Tests & Pending Validations

The following items are officially documented as **unresolved** and will be verified through live automated integration tests once API credentials (`ONET_API_KEY`) are active:

```
+-----------------------------------------------------------------------------------+
|                        Pending Technical Confirmations                            |
+-----------------------------------------------------------------------------------+
  [RESOLVED in Task 6A.2.2] Answer-String Format (30 vs 60 Characters)
      - The O*NET API server enforces regex: "^[12345]{30}([12345]{30})?$"
      - Confirmed: Exactly 30 characters consisting of digits 1-5 is accepted for Mini-IP 30.
      - Exactly 60 characters is also accepted for standard IP 60 items.
      - Resolution: Construct a 30-character string of digits 1-5 ordered by question index 1..30.

  [RESOLVED in Task 6A.2.2] Question Area Attribute Format
      - Live response confirmed: question.area returns full lowercase dimension names:
        "realistic", "investigative", "artistic", "social", "enterprising", "conventional".
      - Verified distribution: exactly 5 questions per dimension (5 * 6 = 30).

  [?] Exact Score Scale Bounds
      - O*NET returns numeric scores per dimension, but the scale range (raw 5–25,
        0–40, or normalized 0–100) must be confirmed from live response data.
      - Action: Store raw numeric score and scale metadata flexibly.

  [?] Holland Code Derivation
      - Confirm whether the results API response provides a pre-assembled top Holland
        Code (e.g., "RIA") or if the client application must sort the six official
        dimension scores by value descending to derive the top 2- or 3-letter code.
      - Action: Make `hollandCode` field in schema optional and compute only if absent.

  [?] Rate Limits & Quota Specifications
      - Inspect response headers for `X-RateLimit-*` or API tier limits.
      - Action: Permanent in-memory caching of the 30 question definitions.
+-----------------------------------------------------------------------------------+
```

---

## 5. Backend Architecture Proposal

The backend architecture preserves existing conventions and adds a clean service separation:

```
backend/
├── config/
│   └── env.js (update config.onet to use ONET_API_KEY and api-v2 baseUrl)
├── models/
│   ├── Student.js (existing)
│   └── RiasecAssessment.js (proposed flexible schema)
├── controllers/
│   ├── academicController.js (existing)
│   └── riasecController.js (proposed)
├── routes/
│   ├── academicRoutes.js (existing)
│   └── riasecRoutes.js (proposed)
└── services/
    ├── academicPredictionService.js (existing)
    ├── onetService.js (proposed - O*NET v2.0 GET requests via X-API-Key)
    └── riasecAssessmentService.js (proposed - lifecycle, validation, persistence)
```

### 5.1 Environment Configuration Update (`config/env.js`)
Update the O*NET configuration block to Version 2.0:

```javascript
// In backend/config/env.js
const config = {
  // ... existing fields ...
  onet: {
    baseUrl: (process.env.ONET_API_BASE_URL || "https://api-v2.onetcenter.org").replace(/\/+$/, ""),
    apiKey: (process.env.ONET_API_KEY || "").trim(),
    timeoutMs: parseTimeoutMs(process.env.ONET_TIMEOUT_MS, 10000)
  }
};
```

Environment file definition (`backend/.env` / `backend/.env.example`):
```env
# O*NET Web Services API Version 2.0 (Keep strictly on backend)
ONET_API_BASE_URL=https://api-v2.onetcenter.org
ONET_API_KEY=your_onet_v2_api_key_here
```

### 5.2 Service Layer Design

#### `services/onetService.js` (External Gateway)
- Dispatches HTTP `GET` requests to `https://api-v2.onetcenter.org`.
- Attaches the required headers:
  ```javascript
  const headers = {
    "X-API-Key": config.onet.apiKey,
    "Accept": "application/json"
  };
  ```
- **`fetchQuestions30()`:** Iteratively retrieves all 30 questions from `GET /mnm/interestprofiler/questions_30` using pagination controls. Caches the resulting array in-memory.
- **`calculateResults(answerString)`:** Dispatches `GET /mnm/interestprofiler/results?answers=${encodeURIComponent(answerString)}` and returns the official six dimension results.
- **Timeout & Error Handling:** Protects requests with `AbortController` (10s default), mapping external failures to sanitized HTTP error statuses (401 invalid API key, 429 rate limit, 502 unexpected O*NET payload, 503 O*NET unavailable, 504 timeout).

#### `services/riasecAssessmentService.js` (Internal Lifecycle Coordinator)
- **`getOrStartAssessment(studentId)`:** Finds an existing `in_progress` assessment or creates a new one.
- **`submitAssessment(studentId, assessmentId, responses)`:**
  - Verifies student ownership (`assessment.student.equals(studentId)`).
  - Validates that responses contain 30 answered items with valid Likert integers (1–5).
  - Constructs the validated answer string (once the 30 vs 60 format is confirmed via integration test).
  - Calls `onetService.calculateResults(answerString)`.
  - Persists the official scores, updates status to `completed`, and records `completedAt`.
- **`getStudentHistory(studentId)`:** Queries all completed assessments for the authenticated student sorted by `completedAt` descending.

---

## 6. Flexible MongoDB Schema Proposal (`models/RiasecAssessment.js`)

In accordance with Section 5 of the requirements, the schema avoids rigid assumptions regarding score scales, enum restrictions, or metadata shapes, maintaining flexibility until live API responses are verified:

```javascript
import mongoose from "mongoose";

const RIASEC_STATUSES = ["in_progress", "completed", "abandoned"];

const responseItemSchema = new mongoose.Schema(
  {
    questionIndex: {
      type: Number,
      required: [true, "Question index is required."],
      min: 1,
      max: 30
    },
    questionId: {
      type: String,
      required: [true, "Question identifier is required."],
      trim: true
    },
    // Documented 5-point Likert scale: 1=Strongly Dislike, 2=Dislike, 3=Unsure, 4=Like, 5=Strongly Like
    responseValue: {
      type: Number,
      required: [true, "Response value is required."],
      min: 1,
      max: 5
    },
    // Stored as a flexible string to accommodate either "R" or "Realistic" as returned by API
    area: {
      type: String,
      trim: true,
      default: null
    },
    answeredAt: {
      type: Date,
      default: Date.now
    }
  },
  { _id: false }
);

// Individual official dimension result entry as returned by O*NET v2.0 results endpoint
const dimensionScoreSchema = new mongoose.Schema(
  {
    code: { type: String, trim: true, required: true }, // e.g. "R", "I", "A", "S", "E", "C"
    title: { type: String, trim: true, required: true }, // e.g. "Realistic"
    description: { type: String, trim: true, default: "" },
    score: { type: Number, required: true } // Documented numeric score (no arbitrary 0-100 min/max enforced)
  },
  { _id: false }
);

const riasecAssessmentSchema = new mongoose.Schema(
  {
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Student",
      required: [true, "Assessment must belong to a student."],
      index: true
    },
    provider: {
      type: String,
      required: true,
      default: "onet_web_services_v2",
      trim: true
    },
    assessmentType: {
      type: String,
      required: true,
      default: "mini_ip_30",
      trim: true
    },
    status: {
      type: String,
      enum: RIASEC_STATUSES,
      default: "in_progress",
      index: true
    },
    // Captured student responses
    responses: {
      type: [responseItemSchema],
      default: []
    },
    // Array of the six official dimension entries returned by O*NET results endpoint
    scores: {
      type: [dimensionScoreSchema],
      default: []
    },
    // Optional derived or API-provided Holland Code (e.g., "RIA")
    // Populated only after verifying whether O*NET returns it or if sorted locally
    hollandCode: {
      type: String,
      default: null,
      trim: true,
      uppercase: true,
      maxlength: 6
    },
    // Flexible container for complete unadulterated O*NET scoring response for auditability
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

const RiasecAssessment = mongoose.model("RiasecAssessment", riasecAssessmentSchema);

export default RiasecAssessment;
```

---

## 7. API Endpoint Specifications

### 7.1 Protocol Mapping Overview

```
[React Frontend]                [Node.js Express Backend]              [O*NET Web Services v2.0]
       │                                   │                                      │
       │─── GET /api/riasec/questions ────►│                                      │
       │                                   │─── GET /mnm/.../questions_30 ───────►│
       │                                   │    (Header: X-API-Key)               │
       │                                   │◄── 30 Questions (Paginated JSON) ────│
       │◄── Normalized Questions Array ────│                                      │
       │                                   │                                      │
       │─── POST .../assessments/:id/submit│                                      │
       │    (JSON: 30 Likert answers)      │─── GET /mnm/.../results?answers=... ─►│
       │                                   │    (Header: X-API-Key)               │
       │                                   │◄── 6 RIASEC Scores (JSON) ───────────│
       │                                   │    [Persists in MongoDB]             │
       │◄── Completed Assessment & Scores ─│                                      │
```

### 7.2 Student-Facing Endpoint Specifications

#### `GET /api/riasec/questions`
- **Responsibility:** Serves the 30 Mini-IP questions and documented Likert options.
- **Node-to-O*NET Interaction:** Node backend issues `GET https://api-v2.onetcenter.org/mnm/interestprofiler/questions_30` with `X-API-Key`.
- **Auth:** Required (`protect` middleware).
- **Expected Response (HTTP 200):**
  ```json
  {
    "status": "ok",
    "provider": "onet_web_services_v2",
    "assessment_type": "mini_ip_30",
    "total_questions": 30,
    "scale": [
      { "value": 1, "label": "Strongly Dislike" },
      { "value": 2, "label": "Dislike" },
      { "value": 3, "label": "Unsure" },
      { "value": 4, "label": "Like" },
      { "value": 5, "label": "Strongly Like" }
    ],
    "questions": [
      {
        "index": 1,
        "id": "q1",
        "area": "Realistic",
        "text": "Build kitchen cabinets"
      }
    ]
  }
  ```

#### `POST /api/riasec/assessments`
- **Responsibility:** Initializes a new session or retrieves existing `in_progress` session.
- **Auth:** Required (`protect`).
- **Response (HTTP 201 Created):**
  ```json
  {
    "status": "ok",
    "assessment": {
      "id": "6738b9...",
      "status": "in_progress",
      "answered_count": 0,
      "started_at": "2026-11-17T15:00:00.000Z"
    }
  }
  ```

#### `POST /api/riasec/assessments/:id/submit`
- **Responsibility:** Frontend submits student's 30 answers via HTTP POST. Node backend validates all 30 responses, formats the verified answer string, issues HTTP `GET /mnm/interestprofiler/results?answers=[string]` to O*NET v2.0 using `X-API-Key`, persists official scores, and marks assessment `completed`.
- **Auth:** Required (`protect`). Strict ownership validation.
- **Request Body (JSON from React Frontend):**
  ```json
  {
    "responses": [
      { "question_index": 1, "question_id": "q1", "value": 4 },
      { "question_index": 2, "question_id": "q2", "value": 2 },
      "... 30 responses with values 1 to 5 ..."
    ]
  }
  ```
- **Response (HTTP 200 OK):**
  ```json
  {
    "status": "ok",
    "assessment": {
      "id": "6738b9...",
      "status": "completed",
      "holland_code": "RIA",
      "scores": [
        { "code": "R", "title": "Realistic", "score": 24, "description": "..." },
        { "code": "I", "title": "Investigative", "score": 28, "description": "..." },
        { "code": "A", "title": "Artistic", "score": 22, "description": "..." },
        { "code": "S", "title": "Social", "score": 14, "description": "..." },
        { "code": "E", "title": "Enterprising", "score": 11, "description": "..." },
        { "code": "C", "title": "Conventional", "score": 16, "description": "..." }
      ],
      "completed_at": "2026-11-17T15:10:00.000Z"
    }
  }
  ```

#### `GET /api/riasec/assessments/:id`
- **Responsibility:** Retrieves a specific assessment session by ID.
- **Auth:** Required (`protect`). Verifies `assessment.student.equals(req.student._id)`.

#### `GET /api/riasec/assessments/history`
- **Responsibility:** Returns completed historical assessments for the student.
- **Auth:** Required (`protect`).

---

## 8. Security & Privacy Architecture

1. **API Key Isolation:**
   - `ONET_API_KEY` is loaded exclusively on the backend from `backend/.env`.
   - Never referenced in client-side code, Vite configuration, or React build assets.
   - Never serialized in student-facing API responses or debugging logs.
2. **Zero Student PII Transmission:**
   - O*NET v2.0 requests transmit only `X-API-Key` and the numeric answer query string.
   - Student identities, names, emails, dates of birth, and institution records are never shared with O*NET.
3. **Data Ownership Enforcement:**
   - Every database query binds to `req.student._id`. Direct lookups by assessment ID verify student ownership with strict 403 Forbidden handling.
4. **Resilient Session State:**
   - Incomplete assessments remain `in_progress` without generating partial or misleading scores.

---

## 9. Implementation Sequence After Credential Approval (Task 6A.2+)

```
[Step 1: Credential Injection & Environment Verification]
├── Add approved ONET_API_KEY to backend/.env
└── Update backend/config/env.js to expose config.onet.apiKey & v2 baseUrl

[Step 2: Live O*NET Integration Verification Test]
├── Create temporary test script calling GET /mnm/interestprofiler/questions_30
│   └── Verify X-API-Key authentication
│   └── Verify question pagination and response structure
├── Test GET /mnm/interestprofiler/results?answers=...
│   └── Determine exact accepted answer string length (30 vs 60 characters)
│   └── Confirm response payload schema, dimension fields, and score ranges

[Step 3: Model & Backend Service Implementation]
├── Create backend/models/RiasecAssessment.js using verified response structure
├── Implement backend/services/onetService.js with X-API-Key and GET endpoints
├── Implement backend/services/riasecAssessmentService.js with lifecycle validation
├── Implement backend/controllers/riasecController.js
└── Implement backend/routes/riasecRoutes.js and mount in backend/server.js

[Step 4: Automated Backend Test Suite]
└── Create backend/tests/riasecIntegration.test.js covering auth, validation, and lifecycle

[Step 5: Frontend UI & Radar Visualization]
├── Implement frontend/src/services/riasecService.js
└── Build interactive 30-item runner, Likert cards, progress bar, and Recharts Radar
```

---

## 10. Baseline Verification & Stability

As this task is strictly an architectural correction and documentation finalization:
- **Zero application code was modified.**
- **Zero database schemas were altered.**
- **Zero new dependencies were installed.**
- **Existing tests verified:** `academicIntegration.test.js` passed (8/8 tests).
- **Existing build verified:** `npm run build` compiled 2,491 modules cleanly with 0 errors.
- **Academic Performance ML pipeline remains fully operational.**
