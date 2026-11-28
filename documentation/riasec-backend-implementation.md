# RIASEC Assessment Backend Implementation Documentation

**Project**: AI-Based Education and Career Recommendation System  
**Task**: Task 6A.3 — Backend RIASEC Assessment Model & Services  
**Date**: November 2026  
**Status**: Completed and Verified  

---

## 1. Architecture Overview

The RIASEC Assessment module enables students to take the official O*NET Mini-Interest Profiler (Mini-IP 30-item assessment) and obtain standardized vocational interest scores across the six Holland codes:
- **Realistic (R)**
- **Investigative (I)**
- **Artistic (A)**
- **Social (S)**
- **Enterprising (E)**
- **Conventional (C)**

### High-Level Architecture Diagram

```mermaid
flowchart TD
    Client["React Frontend (Client)"]
    AuthMW["Auth Middleware (JWT Protect)"]
    Router["Express Router (/api/riasec)"]
    Controller["riasecController.js"]
    Service["riasecAssessmentService.js"]
    OnetSvc["onetService.js (Cache & Adapter)"]
    Mongo[("MongoDB (RiasecAssessment)")]
    OnetAPI["O*NET Web Services v2.0 API (api-v2.onetcenter.org)"]

    Client -->|"HTTP + Bearer JWT"| AuthMW
    AuthMW --> Router
    Router --> Controller
    Controller --> Service
    Service --> Mongo
    Service --> OnetSvc
    OnetSvc -->|"X-API-Key"| OnetAPI
```

### Key Architectural Tenets
1. **Delegated Scoring**: Our backend **never** computes RIASEC scores locally. The official score calculation is delegated exclusively to O*NET Web Services Version 2.0.
2. **Stateful In-Progress Persistence**: Students can answer questions incrementally in multiple sessions or save progress intermittently (`status: "in_progress"`). Responses are stored safely in MongoDB.
3. **Strict Ownership Isolation**: Each assessment belongs to a specific student (`student: req.student._id`). Students can never view, mutate, or submit assessments owned by other students.
4. **Credential Encapsulation**: The `ONET_API_KEY` exists strictly within backend environment configuration. It is never logged, never exposed to clients, and never included in error responses.

---

## 2. MongoDB Schema Design & Validation Rules

The schema is defined in [RiasecAssessment.js](file:///C:/Users/biran/Desktop/project_7/backend/models/RiasecAssessment.js) using Mongoose.

### Data Model Schema

| Field | Type | Required | Default / Validation | Description |
| :--- | :--- | :--- | :--- | :--- |
| `student` | `ObjectId` | Yes | `ref: "Student"`, indexed | Reference to the owning student document |
| `provider` | `String` | Yes | `"onet"` | Source provider of the assessment |
| `assessmentType` | `String` | Yes | `"mini_ip_30"` | Assessment instrument variant |
| `questionSetVersion`| `String` | Yes | `"v2.0"` | O*NET API version and taxonomy version |
| `status` | `String` | Yes | Enum: `["in_progress", "completed", "abandoned"]`, default: `"in_progress"` | Assessment state |
| `responses` | `[ResponseSubdocument]` | No | Array of question responses (max 30) | Stores user answers |
| `responses[].questionIndex` | `Number` | Yes | `min: 1`, `max: 30` | 1-based question number |
| `responses[].questionId` | `Number` | No | Contiguous question index | Identifier |
| `responses[].responseValue` | `Number` | Yes | `min: 1`, `max: 5` | Likert answer option (1=Strongly Dislike, 5=Strongly Like) |
| `responses[].answeredAt` | `Date` | No | `Date.now` | Timestamp when question was answered |
| `scores` | `[ScoreSubdocument]` | No | Array of 6 Holland dimension scores | Stored upon successful submission |
| `scores[].code` | `String` | Yes | Enum: `["realistic", "investigative", "artistic", "social", "enterprising", "conventional"]` | Dimension slug |
| `scores[].title` | `String` | Yes | Dimension title (e.g., "Realistic") | Readable title |
| `scores[].description` | `String`| No | Official dimension description from O*NET | Narrative |
| `scores[].score` | `Number` | Yes | Integer score from O*NET | Dimension score |
| `resultMetadata` | `Object` | No | Stores `rawOnetResponse`, `answerString`, `taxonomy`, etc. | Audit metadata |
| `startedAt` | `Date` | Yes | `Date.now` | Initiation timestamp |
| `completedAt` | `Date` | No | `null` until submitted | Completion timestamp |
| `createdAt` / `updatedAt` | `Date` | Auto | Mongoose timestamps | Audit timestamps |

### Indexes
- `{ student: 1, createdAt: -1 }`: Optimizes assessment history queries.
- `{ student: 1, status: 1 }`: Optimizes looking up existing `in_progress` assessments for resume functionality.

---

## 3. O*NET Service Layer & Caching Strategy

The integration with O*NET Web Services v2.0 is encapsulated in [onetService.js](file:///C:/Users/biran/Desktop/project_7/backend/services/onetService.js).

### Endpoints Called
- **Questions**: `GET https://api-v2.onetcenter.org/mnm/interestprofiler/questions_30?start={start}&end={end}`
- **Submission**: `GET https://api-v2.onetcenter.org/mnm/interestprofiler/results?answers={30_char_string}`

### Caching Strategy
- The 30 official Mini-IP questions and answer options are cached in-memory with a **24-hour Time-To-Live (TTL)**.
- Subsequent calls to `GET /api/riasec/questions` are served immediately from cache without consuming external O*NET rate limits or introducing latency.
- Pagination is handled transparently: the service fetches pages (12 items per page by default) until all 30 questions are accumulated and validated before caching.
- Cache invalidation helper `clearQuestionsCache()` is exported for testing and maintenance.

### Mock Support
- `setOnetFetchMock(mockFn)` provides a zero-leakage mock injection point for unit and integration testing without exposing credentials or requiring internet access during test runs.

---

## 4. API Endpoints Documentation

All endpoints are mounted under `/api/riasec` and require JWT authentication via `Authorization: Bearer <token>`.

### 1. `GET /api/riasec/questions`
Retrieves the 30 official Mini-IP questions and the 5-point Likert scale.
- **Auth**: Required (`protect`)
- **Response**: `200 OK`
```json
{
  "status": "ok",
  "total": 30,
  "answerOptions": [
    { "value": 1, "name": "Strongly Dislike" },
    { "value": 2, "name": "Dislike" },
    { "value": 3, "name": "Unsure" },
    { "value": 4, "name": "Like" },
    { "value": 5, "name": "Strongly Like" }
  ],
  "questions": [
    { "index": 1, "area": "realistic", "text": "Build kitchen cabinets" },
    { "index": 2, "area": "realistic", "text": "Lay brick or tile" },
    ...
  ]
}
```

### 2. `POST /api/riasec/assessments`
Starts a new assessment or returns an active `in_progress` assessment.
- **Auth**: Required
- **Response**: `201 Created` (new) or `200 OK` (resumed)
```json
{
  "status": "ok",
  "isExisting": false,
  "assessment": {
    "id": "673998f483c6ddb1c9012345",
    "status": "in_progress",
    "assessmentType": "mini_ip_30",
    "responses": [],
    "scores": [],
    "startedAt": "2026-11-17T17:00:00.000Z",
    "completedAt": null
  }
}
```

### 3. `PUT /api/riasec/assessments/:id/responses`
Saves one or more responses incrementally. Duplicate responses for the same question index are updated in place.
- **Auth**: Required (Ownership enforced)
- **Request Body**:
```json
{
  "responses": [
    { "questionIndex": 1, "responseValue": 4 },
    { "questionIndex": 2, "responseValue": 2 }
  ]
}
```
- **Validation Rules**:
  - `questionIndex`: Integer between 1 and 30.
  - `responseValue`: Integer between 1 and 5.
  - Assessment must be `in_progress`.
- **Response**: `200 OK`
```json
{
  "status": "ok",
  "answeredCount": 2,
  "isComplete": false,
  "assessment": { ... }
}
```

### 4. `POST /api/riasec/assessments/:id/submit`
Validates all 30 responses, formats the 30-character answer string, submits to O*NET, and marks the assessment `completed`.
- **Auth**: Required (Ownership enforced)
- **Request Body**: Empty (or optional final batch in `{ responses: [...] }`)
- **Preconditions**:
  - Exactly 30 unique questions answered.
  - All values between 1 and 5.
  - Assessment must currently be `in_progress`.
- **Response**: `200 OK`
```json
{
  "status": "ok",
  "message": "RIASEC assessment successfully submitted and scored by O*NET.",
  "assessment": {
    "id": "673998f483c6ddb1c9012345",
    "status": "completed",
    "scores": [
      { "code": "realistic", "title": "Realistic", "score": 14, "description": "..." },
      { "code": "investigative", "title": "Investigative", "score": 22, "description": "..." },
      { "code": "artistic", "title": "Artistic", "score": 18, "description": "..." },
      { "code": "social", "title": "Social", "score": 12, "description": "..." },
      { "code": "enterprising", "title": "Enterprising", "score": 10, "description": "..." },
      { "code": "conventional", "title": "Conventional", "score": 16, "description": "..." }
    ],
    "completedAt": "2026-11-17T17:05:00.000Z"
  }
}
```

### 5. `GET /api/riasec/assessments/history`
Returns chronological assessment history for the authenticated student.
- **Auth**: Required
- **Response**: `200 OK`
```json
{
  "status": "ok",
  "total": 1,
  "assessments": [ ... ]
}
```

### 6. `GET /api/riasec/assessments/:id`
Retrieves full details of a specific assessment.
- **Auth**: Required (Ownership enforced)
- **Response**: `200 OK`

---

## 5. Answer String Construction Algorithm

O*NET Web Services v2.0 requires a contiguous string of Likert scores passed via query parameter:
`GET /mnm/interestprofiler/results?answers={answerString}`

### Construction Steps
1. Filter and deduplicate responses by `questionIndex` (1 to 30).
2. Validate that exactly 30 distinct questions (indices 1 through 30) have answers.
3. Sort responses numerically in ascending order: `questionIndex` from 1 to 30.
4. Extract each `responseValue` as a string digit (`"1"` to `"5"`).
5. Join the digits into a contiguous 30-character string:
   ```javascript
   const answerMap = new Map();
   for (const resp of assessment.responses) {
     answerMap.set(resp.questionIndex, resp.responseValue);
   }
   let answerString = "";
   for (let i = 1; i <= 30; i++) {
     answerString += String(answerMap.get(i));
   }
   ```
6. Validate against official regex: `/^[12345]{30}$/`.

---

## 6. Error Handling & Recovery

| Failure Mode | HTTP Status | Response Payload | Assessment State |
| :--- | :--- | :--- | :--- |
| Unauthenticated request | `401 Unauthorized` | `{ status: "error", message: "Not authorized, no token" }` | Unchanged |
| Access another student's assessment | `403 Forbidden` | `{ status: "error", message: "You are not authorized to access this assessment." }` | Unchanged |
| Non-existent assessment ID | `404 Not Found` | `{ status: "error", message: "Assessment not found." }` | Unchanged |
| Invalid inputs (<1, >5, or index >30) | `400 Bad Request` | `{ status: "error", message: "Validation error: ..." }` | Unchanged |
| Incomplete submission (< 30 answers) | `400 Bad Request` | `{ status: "error", message: "Cannot submit incomplete assessment. Answered 24 of 30." }` | In progress |
| Submit already completed assessment | `400 Bad Request` | `{ status: "error", message: "Assessment has already been submitted and completed." }` | Completed |
| O*NET Service Down / Unavailable | `503 Service Unavailable`| `{ status: "error", message: "O*NET Web Services is temporarily unavailable." }` | **Preserved in_progress** |
| O*NET Gateway Timeout (>10s) | `504 Gateway Timeout` | `{ status: "error", message: "O*NET request timed out." }` | **Preserved in_progress** |
| Invalid response payload from O*NET | `502 Bad Gateway` | `{ status: "error", message: "O*NET returned an invalid result format." }` | **Preserved in_progress** |

**Crucial Recovery Safeguard**: If O*NET fails or times out during submission, the assessment document remains in `in_progress` status and all 30 student responses remain fully preserved in MongoDB. The student can retry submission without re-entering answers.

---

## 7. Security Safeguards

1. **No Frontend Exposure**: `ONET_API_KEY` is never sent to the browser or returned in API responses.
2. **Credential Sanitization in Error Logs**: `onetService.js` intercepts network and API errors, sanitizing any references to API keys or raw header objects before propagating.
3. **Strict Student Ownership**: Authorization checks verify `assessment.student.toString() === req.student._id.toString()`.
4. **Input Sanitization**: All response payloads are validated using strict numeric range constraints before database write.

---

## 8. Test Results and Verification Evidence

### 1. Dedicated Test Suite: `backend/tests/riasecAssessment.test.js`
Ran with `node --test backend/tests/riasecAssessment.test.js`:
- Total tests: **15**
- Passed: **15**
- Failed: **0**
- Test scenarios verified:
  1. Unauthenticated access returns `401 Unauthorized`.
  2. Authenticated student retrieves official 30 questions & 5 Likert options.
  3. Student starts a new `in_progress` assessment.
  4. Resuming an active session returns existing document without duplication.
  5. Invalid answer values (<1 or >5) rejected with `400 Bad Request`.
  6. Invalid question indices (<1 or >30) rejected with `400 Bad Request`.
  7. Duplicate question responses in batch or sequential calls are updated cleanly.
  8. Submitting incomplete assessment (<30 answers) rejected with `400 Bad Request`.
  9. Complete assessment constructs a valid 30-character regex-compliant answer string.
  10. O*NET result submission updates assessment to `completed` and stores 6 official scores.
  11. External O*NET failure leaves assessment `in_progress` with responses intact.
  12. Completed assessment cannot be modified via `PUT /responses`.
  13. Cross-student access is blocked with `403 Forbidden`.
  14. Assessment history is strictly isolated per student.
  15. Corrupted O*NET scoring structures (<6 dimensions) return `502 Bad Gateway`.

### 2. Regression Test: `backend/tests/academicIntegration.test.js`
Ran with `node --test backend/tests/academicIntegration.test.js`:
- Total tests: **8**
- Passed: **8**
- Failed: **0**
- Confirmed that Academic Performance ML module and Flask integration remain completely unaffected.

### 3. Live Diagnostic Script: `backend/scripts/testOnetConnection.js`
- API Key loaded securely: Verified (`length: 23`).
- `GET /about/`: `200 OK` (API Version 2.0.0, Database O*NET 31.0).
- `GET /mnm/interestprofiler/questions_30`: 30 official questions retrieved and distributed across 6 RIASEC domains (5 each).
- Results endpoint answer validation: Confirmed official regex `^[12345]{30}([12345]{30})?$`.
