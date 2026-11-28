# RIASEC Assessment Frontend Implementation Documentation

**Project**: AI-Based Education and Career Recommendation System  
**Task**: Task 6A.4 — React RIASEC Mini-IP 30 Assessment Interface  
**Date**: November 2026  
**Status**: Completed and Verified  

---

## 1. Components Created & Architecture

The frontend assessment interface is structured in a modular, accessible, and reactive hierarchy within `frontend/src/`:

```
frontend/src/
├── services/
│   └── riasecService.js              # Dedicated API client service for RIASEC endpoints
├── components/
│   └── riasec/
│       ├── RiasecProgress.jsx        # Question counter, progress bar, & autosave indicator
│       ├── RiasecAnswerOptions.jsx   # 5-point Likert option selector with keyboard support
│       ├── RiasecQuestionCard.jsx    # Question runner card with navigation & palette
│       ├── RiasecReviewModal.jsx     # Pre-submission confirmation & validation summary
│       └── RiasecResultsView.jsx     # Post-submission official O*NET results display
└── pages/
    └── RiasecAssessment.jsx          # Coordinator page managing intro, runner, & results
```

### Component Details
1. **[riasecService.js](file:///C:/Users/biran/Desktop/project_7/frontend/src/services/riasecService.js)**:
   Authenticated client service wrapping `apiClient`. Exposes `getQuestions()`, `startAssessment()`, `saveResponses()`, `submitAssessment()`, `getAssessment()`, and `getAssessmentHistory()`.
2. **[RiasecAssessment.jsx](file:///C:/Users/biran/Desktop/project_7/frontend/src/pages/RiasecAssessment.jsx)**:
   The main stateful page component managing three view modes:
   - `intro`: Explains RIASEC Holland dimensions, assessment purpose, guidelines, estimated completion time (~5–10 minutes), and provides "Resume Assessment" or "Start Assessment" CTAs.
   - `assessment`: Active 30-question interactive runner with debounced autosaving and question palette.
   - `results`: Post-completion view showing official O*NET scores, Holland profile code, and radar chart.
3. **[RiasecProgress.jsx](file:///C:/Users/biran/Desktop/project_7/frontend/src/components/riasec/RiasecProgress.jsx)**:
   Displays active question number (`Question X of 30`), completion percentage, answered count (`X Answered`), remaining count (`Y Remaining`), and an autosave status badge (`Saved`, `Saving...`, or `Save pending`).
4. **[RiasecAnswerOptions.jsx](file:///C:/Users/biran/Desktop/project_7/frontend/src/components/riasec/RiasecAnswerOptions.jsx)**:
   Renders the 5 official Likert choices (1: Strongly Dislike, 2: Dislike, 3: Unsure, 4: Like, 5: Strongly Like). Features distinct visual tones, icons, active focus rings, and ARIA radio semantics.
5. **[RiasecQuestionCard.jsx](file:///C:/Users/biran/Desktop/project_7/frontend/src/components/riasec/RiasecQuestionCard.jsx)**:
   Displays the official question text exactly as received, current Holland domain tag, previous/next buttons, and a 30-node quick-jump question palette.
6. **[RiasecReviewModal.jsx](file:///C:/Users/biran/Desktop/project_7/frontend/src/components/riasec/RiasecReviewModal.jsx)**:
   Accessible modal dialog shown before final submission. If incomplete, lists unanswered questions as one-click jump buttons and disables submission. If all 30 are answered, enables final O*NET submission.
7. **[RiasecResultsView.jsx](file:///C:/Users/biran/Desktop/project_7/frontend/src/components/riasec/RiasecResultsView.jsx)**:
   Displays official O*NET Holland dimensions, top 3 Holland Code (e.g. `IAS`), radar chart, score rankings, and guidance disclaimer. Does not compute scores locally.

---

## 2. API Integration

All endpoints correspond to the protected routes mounted at `/api/riasec` and use `apiClient` with Bearer JWT tokens.

| Function | Endpoint | HTTP Method | Payload | Response Data |
| :--- | :--- | :--- | :--- | :--- |
| `getQuestions()` | `/api/riasec/questions` | `GET` | — | `{ status, total: 30, questions, answer_options }` |
| `startAssessment()` | `/api/riasec/assessments` | `POST` | `{}` | `{ status, assessment }` |
| `saveResponses(id, responses)` | `/api/riasec/assessments/:id/responses` | `PUT` | `{ responses: [...] }` | `{ status, message, assessment }` |
| `submitAssessment(id)` | `/api/riasec/assessments/:id/submit` | `POST` | `{}` | `{ status, message, assessment }` |
| `getAssessment(id)` | `/api/riasec/assessments/:id` | `GET` | — | `{ status, assessment }` |
| `getAssessmentHistory()` | `/api/riasec/assessments/history` | `GET` | — | `{ status, total, assessments }` |

---

## 3. Assessment Lifecycle & User Flow

```mermaid
flowchart TD
    A["Student visits /riasec-assessment"] --> B{"Assessment State Check"}
    B -->|"Active in_progress exists"| C["Show Resume Assessment Banner"]
    B -->|"Past completed exists"| D["Show View Results & Retake Options"]
    B -->|"No history"| E["Show Start Assessment Intro"]

    C & D & E -->|"Click Start / Resume"| F["Fetch 30 Official Questions (Cached)"]
    F --> G["Open RiasecQuestionCard (Q1..Q30)"]
    G --> H["Student Selects Likert Option (1..5)"]
    H --> I["Update Local State Instantly"]
    I --> J["Debounce 600ms & Autosave (PUT /responses)"]
    J --> K{"All 30 Answered?"}
    K -->|"No"| G
    K -->|"Yes"| L["Review & Submit Button Enabled"]
    L --> M["Open RiasecReviewModal"]
    M --> N["Submit to O*NET (POST /submit)"]
    N -->|"Success"| O["Display RiasecResultsView (Official Scores)"]
    N -->|"Failure"| P["Show Error Alert & Retain Answers"]
```

---

## 4. Save and Resume Behavior

- **Instant Local Feedback**: Answering a question updates the React state map `{ [questionNumber]: responseValue }` immediately so the UI responds without latency.
- **Debounced Network Synchronization**: A 600ms timer debounces rapid answers, accumulating answers into `pendingSavesRef` and batch-persisting them via `PUT /api/riasec/assessments/:id/responses`.
- **Navigation Flush**: When the student clicks "Next", "Previous", or a question from the palette, any queued responses are flushed to the backend immediately.
- **Session Recovery**: When a student returns to the assessment page, the system calls `startAssessment()` which resolves their active `in_progress` session, calls `getAssessment(id)` to restore all saved responses, and positions them on the first unanswered question.
- **Storage Redundancy**: Active answers are also mirrored in `window.sessionStorage` as a safeguard against transient client connection dropouts.

---

## 5. Validation Rules

- **Question Index**: Must be a valid integer strictly between 1 and 30.
- **Answer Values**: Must strictly match official O*NET Likert values:
  - `1`: Strongly Dislike
  - `2`: Dislike
  - `3`: Unsure
  - `4`: Like
  - `5`: Strongly Like
- **Ordering**: Questions are never shuffled; the official ordering (1 to 30) is preserved.
- **Pre-Submission Gatekeeper**:
  - The "Submit" button in `RiasecReviewModal` remains strictly disabled until exactly 30 unique questions have valid responses.
  - The modal explicitly counts and lists missing question indices as clickable buttons.
- **Answer String Regex**: The backend enforces `^[12345]{30}$` before dispatching to O*NET Web Services.

---

## 6. Error Handling & Resilience

- **O*NET or Network Failure during Submission**:
  - If external O*NET scoring encounters a timeout (504) or downtime (503), the assessment status remains `in_progress`.
  - All 30 answers remain safely stored in MongoDB.
  - The review modal displays a clear error alert informing the student that their answers are preserved and allows safe retry without re-entering answers.
- **Autosave Network Glitch**:
  - The progress header displays a "Save pending" badge.
  - Unsaved items remain queued in memory and retry automatically on subsequent navigations or exit.
- **Session Expiration / 401 Unauthorized**:
  - Intercepted by `apiClient`, automatically clearing stale tokens and redirecting to the login flow via `AuthContext`.

---

## 7. Verification & Test Evidence

### 1. UI Logic Unit Verification (`frontend/verify_riasec_ui_logic.js`)
- Progress calculation (0%, 50%, 97%, 100%) and remaining counts: **PASS**
- 5-point Likert option values and names: **PASS**
- Question navigation boundaries (1..30): **PASS**
- Incomplete submission gatekeeper and missing question isolation: **PASS**
- 30-character regex `/^[12345]{30}$/` answer string construction: **PASS**
- Holland Code extraction from official scores: **PASS**

### 2. Full End-to-End Integration Verification (`frontend/verify_riasec_integration.js`)
- Vite dev server serves bundle and index.html: **PASS**
- Express backend health and MongoDB connection: **PASS**
- Unauthenticated requests rejected with 401: **PASS**
- Student registration and JWT authentication: **PASS**
- `GET /api/riasec/questions` returns 30 questions and 5 answer options: **PASS**
- `POST /api/riasec/assessments` initializes `in_progress` session: **PASS**
- `PUT /api/riasec/assessments/:id/responses` incrementally saves batch answers: **PASS**
- Session resume restores 15 saved answers intact: **PASS**
- Incomplete submission rejected with 400: **PASS**
- Saving remaining answers achieves 30/30: **PASS**
- Final submission to official O*NET API returns 6 dimension scores: **PASS**
- Completed assessment is immutable (PUT rejected with 409): **PASS**
- Assessment history successfully isolated and verified: **PASS**

### 3. Production Build (`npm run build`)
- Transformed 2497 modules cleanly in 3.11s.
- Zero JSX, syntax, or styling bundle errors.

### 4. Regression Test Suites
- `node --test backend/tests/riasecAssessment.test.js`: **15 / 15 PASS**
- `node --test backend/tests/academicIntegration.test.js`: **8 / 8 PASS**
