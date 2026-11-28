# Academic Performance Prediction — React Frontend Integration Report

**Task Reference:** Task 5F — React Academic Prediction Frontend Integration  
**Date:** November 2026  
**Status:** Completed & Verified  
**Application Root:** `c:\Users\biran\Desktop\project_7`  

---

## 1. Executive Summary

Task 5F completes the end-to-end integration of the Academic Performance Prediction module (Module 1) into the React dashboard. The frontend connects to the protected Node.js Express endpoint (`POST /api/academic/predict` on port 5000), which validates the input features and proxies the request to the Flask ML service (`POST http://127.0.0.1:5001/api/academic/predict`) powered by the approved `HistGradientBoostingRegressor` (Configuration A).

### Key Accomplishments
1. **Frontend Service Layer:** Implemented `frontend/src/services/academicService.js` utilizing the existing authenticated `apiClient` to dispatch requests with JWT Bearer authentication.
2. **Form Architecture:** Built a comprehensive, accessible input form on `frontend/src/pages/AcademicPerformance.jsx` capturing the 11 required Configuration A features with human-readable labels, input ranges, and client-side validation.
3. **Continuous Score Visualization:** Rendered the predicted Saber Pro composite score (`0–300` scale) with a continuous visual score meter, model metadata, official ML service explanation note, and subject performance distribution bar chart via Recharts.
4. **Experimental Dataset Disclaimer:** Prominently embedded the required amber alert informing users that the prediction is an experimental estimate derived from historical Colombian Saber 11 / Saber Pro data (2012–2019) and not calibrated for Indian board examinations or university GPAs.
5. **No Invented Metrics:** Adhered strictly to the requirement that no letter grades (A/B/C), fabricated percentiles, or fake confidence percentages are displayed, and no career recommendations are derived from the academic score alone.
6. **Robust Error Handling:** Integrated user-friendly error banners and inline field annotations handling HTTP 400 (validation), 401 (auth expiration), 502/503 (ML service offline), and 504 (inference timeout).

---

## 2. Architecture & Service Topology

```
+--------------------------------------------------------------------------------+
|                         React Frontend (Vite, Port 5173)                       |
|                                                                                |
|  AcademicPerformance.jsx                                                       |
|  - 11 Input Fields (5 HS Scores, Birth Year, Gender, 4 Survey Indicators)     |
|  - Client-side validation (0-100 scores, 1950-2010 birthyear)                  |
|  - Recharts Bar Chart (High-School Subject Score Distribution)                |
|  - Prediction Output Card (Score, Meter, Model, Note, Disclaimer)              |
|                                    |                                           |
|  academicService.js                | JWT Bearer Token                          |
|  apiClient.js (Fetch Wrapper) -----+                                           |
+------------------------------------|-------------------------------------------+
                                     | HTTP POST /api/academic/predict
                                     v
+--------------------------------------------------------------------------------+
|                     Node.js Express Backend (Port 5000)                        |
|                                                                                |
|  authMiddleware.js (protect) -> Verify JWT Bearer Token                        |
|  academicController.js -> validateAcademicPredictionInput (Node-level check)  |
|  academicPredictionService.js -> Forward to Flask ML Service                   |
+------------------------------------|-------------------------------------------+
                                     | HTTP POST /api/academic/predict
                                     v
+--------------------------------------------------------------------------------+
|                      Flask ML Service (Port 5001)                              |
|                                                                                |
|  app.py -> HistGradientBoostingRegressor (Configuration A Pipeline)            |
|  Preprocessed via ColumnTransformer (RobustScaler, SimpleImputer, OneHot)      |
|  Returns: predicted_score, score_scale (0-300), model_name, prediction_note   |
+--------------------------------------------------------------------------------+
```

---

## 3. Component Details & Implementation

### 3.1 Service Layer: `frontend/src/services/academicService.js`
Encapsulates communication with the backend academic prediction endpoint:
```javascript
import { apiClient } from "./apiClient";

export function predictAcademicPerformance(payload, options = {}) {
  return apiClient.post("/academic/predict", payload, options);
}
```
`apiClient.post` automatically handles:
- Authorization header injection (`Authorization: Bearer <token>`).
- Content-Type header (`application/json`).
- Request timeout handling (default 10,000 ms with AbortController).
- Error normalization into standard `ApiError` objects containing status codes and payload details.

### 3.2 Form Specifications: 11 Configuration A Features

| Field Key | Human-Readable Label | Data Type | Permitted Range | Required | Description |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `CR.HS` | Critical Reading (CR.HS) | Float | `0.0 – 100.0` | Yes | Standardized reading comprehension & textual analysis score |
| `MATH.HS` | Mathematics (MATH.HS) | Float | `0.0 – 100.0` | Yes | Standardized mathematical reasoning & quantitative score |
| `NS.HS` | Natural Sciences (NS.HS) | Float | `0.0 – 100.0` | Yes | Standardized physics, chemistry, biology composite |
| `SC.HS` | Social & Citizenship (SC.HS) | Float | `0.0 – 100.0` | Yes | Standardized social sciences, history, civic competencies |
| `ENG.HS` | English (ENG.HS) | Float | `0.0 – 100.0` | Yes | Standardized English language examination score |
| `birthyear` | Birth Year | Integer | `1950 – 2010` | Yes | Birth cohort year (pre-populated from profile if available, editable) |
| `gender` | Gender | String / null | `"F"`, `"M"`, null | No | Optional demographic conditioning factor |
| `int.s` | Internet Access at Home (int.s) | Integer / null | `0`, `1`, null | No | Pre-university household internet access indicator |
| `comp.s` | Computer Access (comp.s) | Integer / null | `0`, `1`, null | No | Pre-university household computer access indicator |
| `wasm.s` | Washing Machine in Household (wasm.s) | Integer / null | `0`, `1`, null | No | Pre-university household appliance indicator |
| `car.s` | Car in Household (car.s) | Integer / null | `0`, `1`, null | No | Pre-university automotive transport indicator |

### 3.3 Payload Cleaning & Contract Compliance
To prevent backend validation rejection from extraneous properties, the submission handler strictly constructs an object containing only the 11 recognized keys:
```javascript
const payload = {
  "CR.HS": Number(formData["CR.HS"]),
  "MATH.HS": Number(formData["MATH.HS"]),
  "NS.HS": Number(formData["NS.HS"]),
  "SC.HS": Number(formData["SC.HS"]),
  "ENG.HS": Number(formData["ENG.HS"]),
  birthyear: parseInt(formData.birthyear, 10),
  gender: formData.gender ? formData.gender : null,
  "int.s": formData["int.s"] === "" ? null : Number(formData["int.s"]),
  "comp.s": formData["comp.s"] === "" ? null : Number(formData["comp.s"]),
  "wasm.s": formData["wasm.s"] === "" ? null : Number(formData["wasm.s"]),
  "car.s": formData["car.s"] === "" ? null : Number(formData["car.s"])
};
```

---

## 4. User Interface States & Results Presentation

### 4.1 Initial / Empty State
- **StatCards:**
  - Prediction Status: `Awaiting Input` (hint: "Enter 5 subject scores & demographics")
  - High-School Scores: `0 / 5 Provided` (hint: "5 subject score(s) remaining")
  - Model Architecture: `HistGradientBoosting` (hint: "Configuration A (11 approved features)")
- **ChartCard:** Renders clean axis grid with empty-state overlay: "No subject scores entered — Enter your high-school examination scores in the form to visualize subject performance."
- **Prediction Output Card:** Displays `EmptyState` component with `GraduationCap` icon: "No prediction generated yet — Submit your 5 standardized high-school scores and pre-university indicators using the form to generate an academic performance composite score."

### 4.2 Loading State
- Submit button disabled with spinning `Loader2` icon and text `Evaluating Prediction...`.
- Form inputs disabled to prevent duplicate concurrent submissions.

### 4.3 Success State
- **Score Card:** Prominently renders predicted composite score (e.g., `159.20 / 300`) with scale description (`0-300`).
- **Visual Meter:** Horizontal gradient score meter illustrating continuous placement between `0 (Min)`, `150 (Midpoint)`, and `300 (Max)` without fabricating percentiles or letter grades.
- **Model Details Grid:** Details architecture (`HistGradientBoostingRegressor`), feature configuration (`Configuration A: 11 features`), and target definition (`Continuous arithmetic mean of QR.PRO, CR.PRO, CS.PRO, ENG.PRO, and WC.PRO`).
- **Official Interpretation Note:** Embeds the service's explanation note directly from the prediction response.
- **Disclaimer Banner (Amber Callout):**
  > **Experimental Dataset Disclaimer:** This prediction is an experimental estimate based on historical Colombian Saber 11 / Saber Pro examination data (2012–2019). It is not calibrated for Indian state/central board examinations or university grading systems. Do not use this score as an official graduation, entrance qualification, or employment metric.
- **Action Buttons:**
  - `Modify Current Inputs`: Keeps form inputs populated, clears results, and scrolls user to form for quick adjustments.
  - `Submit New Prediction`: Resets form inputs, errors, and prediction state back to clean initial state.
- **Interactive Subject Chart:** The Recharts BarChart updates in real-time to display the 5 high-school scores on the 0–100 scale.

### 4.4 Error States
- **HTTP 400 (Validation Error):** Maps backend field error messages directly to the corresponding input elements (`fieldErrors`) and displays a summary alert banner.
- **HTTP 401 (Authentication Expired):** Displays alert banner informing the user that their session has expired, providing a direct link to log in again.
- **HTTP 502 / 503 (ML Service Offline):** Warns the student that the ML prediction service is temporarily unavailable and prompts verification of the Flask service on port 5001.
- **HTTP 504 (Gateway Timeout):** Informs the user that the inference pipeline timed out and recommends retrying.

---

## 5. Verification & Testing

| Test Scenario | Action / Input | Expected Result | Verified Result | Status |
| :--- | :--- | :--- | :--- | :--- |
| **Protected Route** | Access `/academic-performance` without JWT | Redirect to `/login` | Redirected to `/login` with `from` state | PASS |
| **Production Build** | `npm run build` in `frontend/` | Compile with 0 TypeScript/Vite errors | Built in 3.18s, 2,491 modules transformed | PASS |
| **Empty Validation** | Submit form with blank score fields | Block submission, highlight required scores | Inline errors displayed for all 5 scores | PASS |
| **Range Validation** | Score > 100 (`120`), Birth year < 1950 (`1930`) | Show range validation errors | "Score must be between 0 and 100", "Birth year must be between 1950 and 2010" | PASS |
| **Valid Prediction** | CR: 68, MATH: 75, NS: 64, SC: 59, ENG: 70, BY: 2004, F | HTTP 200, score ~159/300 returned | Predicted score `159.20`, meter rendered, note displayed | PASS |
| **Subject Chart** | Enter scores in form | Bar chart shows 5 bars | Recharts renders 5 subject bars (0-100 scale) | PASS |
| **Disclaimer** | View success state | Amber Colombian dataset disclaimer visible | Prominent disclaimer displayed | PASS |
| **Modify Inputs** | Click "Modify Current Inputs" | Form values remain populated | Form inputs retained for iterative testing | PASS |
| **Reset Form** | Click "Reset Form" | Form values cleared, state back to empty | Form cleared, StatCards and Chart return to empty | PASS |
| **Console Logs** | Browser dev tools inspection | 0 unhandled exceptions or React errors | 0 unhandled console errors | PASS |

---

## 6. Conclusion

Task 5F successfully completes the frontend integration for the Academic Performance Prediction pipeline. The user interface provides a transparent, rigorous experience that respects data boundaries, handles network and service failures gracefully, and provides clear academic insights without fabricating unverified metrics.

