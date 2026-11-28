# Flask Academic Performance Prediction API Documentation

**Task:** 5D — Flask Academic Prediction API Integration  
**Service Root:** `ml-service/`  
**Saved Model Artifact:** `ml-service/models/academic_performance_model.joblib`  
**Model Metadata:** `ml-service/models/academic_model_metadata.json`

> [!NOTE]
> The Flask ML microservice loads the pre-trained `HistGradientBoostingRegressor` (Configuration A) Joblib pipeline once at startup without refitting preprocessing or falling back to alternative models. React and Node backend integration are intentionally deferred until Task 5D review.

---

## 1. API Architecture

```text
ml-service/
├── app.py                                   # Flask app factory, /health, global JSON error handlers
├── routes/
│   ├── __init__.py
│   └── academic_routes.py                   # Blueprint: POST /api/academic/predict
├── services/
│   ├── __init__.py
│   ├── model_loader.py                      # Startup Joblib + metadata loader & schema check
│   ├── academic_validation.py               # Strict request validation aligned with ColumnTransformer
│   └── academic_prediction_service.py       # Inference execution & structured response formatting
└── tests/
    └── test_academic_api.py                 # 13 automated unittest cases
```

- **Startup Loading (`model_loader.py`):** Loads `academic_performance_model.joblib` and `academic_model_metadata.json` when `create_app()` runs, verifies `['preprocessor', 'regressor']` pipeline steps and exact `11` Configuration A `feature_names_in_`, and raises `ModelLoadError` immediately if missing or incompatible (no silent fallback).
- **Zero-Path / Zero-Secret Error Handling (`app.py`):** Global `HTTPException` and `Exception` handlers return structured JSON without stack traces, secrets, or local filesystem paths.

---

## 2. Endpoints

### A. `GET /health`
Reports Flask service status, runtime library versions, and loaded model state.

**Example Response (`200 OK`):**
```json
{
  "status": "ok",
  "service": "ai-career-recommendation-ml-service",
  "python_version": "3.11.4",
  "libraries": {
    "joblib": "1.6.0",
    "numpy": "2.4.6",
    "pandas": "2.3.3",
    "scikit_learn": "1.9.1"
  },
  "models_loaded": true,
  "model_name": "HistGradientBoostingRegressor"
}
```

### B. `POST /api/academic/predict`
Generates an experimental Saber Pro (`0–300`) composite score estimate from Configuration A's `11` pre-university features.

**Example Request:**
```json
{
  "CR.HS": 60.0,
  "MATH.HS": 52.0,
  "NS.HS": 61.0,
  "SC.HS": 47.0,
  "ENG.HS": 64.0,
  "gender": "F",
  "birthyear": 1995,
  "int.s": 1,
  "comp.s": 1,
  "wasm.s": 1,
  "car.s": 0
}
```

**Example Response (`200 OK`):**
```json
{
  "status": "ok",
  "predicted_score": 154.95,
  "score_scale": "0-300",
  "model_name": "HistGradientBoostingRegressor",
  "prediction_note": "Experimental estimate on the Colombian ICFES Saber Pro (0-300) composite scale based on historical Colombian Saber 11 exam patterns (2012-2019). Not calibrated or validated for Indian board examinations or university GPAs."
}
```

*(Note: `model_version` is included automatically if defined in `academic_model_metadata.json`; no probability or confidence percentage is invented.)*

**Example Validation Error Response (`400 Bad Request`):**
```json
{
  "status": "error",
  "message": "Validation failed for academic prediction input.",
  "errors": {
    "MATH.HS": "MATH.HS is required.",
    "gender": "gender must be 'F', 'M', or null."
  }
}
```

---

## 3. Input Validation Rules (`academic_validation.py`)

Rules are aligned directly with the fitted `ColumnTransformer` inside `academic_performance_model.joblib`:

| Feature | Requirement | Allowed Values | Fitted Pipeline Imputation Behavior |
| :--- | :--- | :--- | :--- |
| `CR.HS`, `MATH.HS`, `NS.HS`, `SC.HS`, `ENG.HS` | **Required, non-null** | Finite `int` or `float` in `[0, 100]` (booleans/strings rejected) | `0%` missing in training; strictly required in API |
| `birthyear` | **Required, non-null** | Integer in `[1950, 2010]` (booleans/decimals/strings rejected) | `0%` missing in training; strictly required in API |
| `gender` | Nullable | `"F"`, `"M"`, or `null` (arbitrary strings like `"Male"` rejected) | `SimpleImputer(fill_value="Missing")` → `OneHotEncoder(['F', 'M', 'Missing'])` |
| `int.s`, `comp.s`, `wasm.s`, `car.s` | Nullable | `0`, `1`, or `null` (booleans/strings/other numbers rejected) | `SimpleImputer(strategy="most_frequent")` (`[1.0, 1.0, 1.0, 0.0]`) |
| Request Body & Keys | Strict JSON object | Must be valid JSON `dict`; unknown/extra keys rejected (`400`) | Prevents silent typos |

---

## 4. How to Start the Flask Service

From `ml-service/` using the virtual environment:

```powershell
cd ml-service
.\.venv\Scripts\python.exe app.py
```

By default (per `ml-service/.env.example`), Flask listens on `http://127.0.0.1:5001`.

---

## 5. Testing Results

### Automated Unit Tests (`ml-service/tests/test_academic_api.py`)
Executed via `.\.venv\Scripts\python.exe -m unittest discover -s tests -v`: **`13` / `13` tests passed in `0.510s`**:
1. `test_health_endpoint` (`200`, `models_loaded: true`, `model_name: HistGradientBoostingRegressor`, no absolute paths) — **PASS**
2. `test_valid_prediction` (`200`, `predicted_score` in `[0, 300]`, no invented confidence) — **PASS**
3. `test_valid_prediction_with_nullable_pipeline_imputed_fields` (`200` when `gender` and `*.s` survey flags are `null`) — **PASS**
4. `test_missing_required_feature` (`400` on missing `MATH.HS`) — **PASS**
5. `test_null_required_feature` (`400` on `CR.HS: null`) — **PASS**
6. `test_invalid_numeric_input` (`400` on string, boolean, and non-integer `birthyear`) — **PASS**
7. `test_out_of_range_values` (`400` on `ENG.HS: 105`, `SC.HS: -1`, `birthyear: 2015`, `car.s: 2`) — **PASS**
8. `test_invalid_categorical_value` (`400` on `gender: "Male"`) — **PASS**
9. `test_unexpected_extra_field_rejected` (`400` on unknown key `hs_year`) — **PASS**
10. `test_invalid_json_body` (`400` on malformed JSON) — **PASS**
11. `test_non_object_json_body` (`400` on JSON array) — **PASS**
12. `test_missing_model_file_raises_startup_error` (`ModelLoadError` raised cleanly with no fallback) — **PASS**
13. `test_unknown_route_returns_json_404` (`404` JSON response) — **PASS**

### Live HTTP Verification (`http://127.0.0.1:5001`)
- `GET http://127.0.0.1:5001/health` → `200 OK` (`models_loaded: true`, `model_name: "HistGradientBoostingRegressor"`).
- `POST http://127.0.0.1:5001/api/academic/predict` → `200 OK` (`predicted_score: 154.95`, `score_scale: "0-300"`).

---

## 6. Model Limitations

- Trained exclusively on Colombian ICFES Saber 11 → Saber Pro exam records (`2012–2019`, excluding `2015`, `n = 277,900`; `9,606` rows with `0.0` Saber Pro sub-scores excluded).
- **Not** calibrated or validated for Indian school board exams (CBSE/ICSE/State) or Indian university grading systems.
- Held-out random-split test error is `MAE = 10.48`, `RMSE = 13.51`, `R² = 0.664` on the `0–300` scale, with regression-to-the-mean compression at extreme actual tails.

