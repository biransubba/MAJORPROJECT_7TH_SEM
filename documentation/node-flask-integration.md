# Node.js Backend to Flask ML Service Integration

**Task:** 5E — Integrate Node.js Backend with Flask ML Service  
**Node Backend:** `http://localhost:5000` (`backend/`)  
**Flask ML Service:** `http://127.0.0.1:5001` (`ml-service/`)  
**Test Suite:** `backend/tests/academicIntegration.test.js`

> [!NOTE]
> No modifications were made to the trained Joblib model, preprocessing pipeline, Flask API, original ZIP dataset, or React frontend. Prediction history is not persisted yet.

---

## 1. Architecture & Request Flow

```text
Authenticated Client (JWT Bearer)
  │
  ▼  POST http://localhost:5000/api/academic/predict
Express Backend (backend/)
  ├── middleware/authMiddleware.js (protect: verifies JWT & attaches req.student)
  ├── controllers/academicController.js (predictAcademic)
  ├── utils/validation.js (validateAcademicPredictionInput: strict 11-feature check)
  └── services/academicPredictionService.js (fetch + AbortController timeout)
        │
        ▼  POST ${FLASK_ML_SERVICE_URL}/api/academic/predict
Flask ML Microservice (ml-service/, 127.0.0.1:5001)
  └── Pre-loaded HistGradientBoostingRegressor Joblib Pipeline (Config A)
```

- **Security & Isolation:**
  - `POST /api/academic/predict` is protected by [`protect`](file:///c:/Users/biran/Desktop/project_7/backend/middleware/authMiddleware.js#L15-L53) (Bearer JWT required).
  - Node.js validates all 11 Configuration A inputs independently before forwarding (`validateAcademicPredictionInput`).
  - Only `predicted_score`, `score_scale`, `model_name`, `model_version` (when present), and `prediction_note` are returned to the client; `FLASK_ML_SERVICE_URL` and internal Flask details are never exposed.

---

## 2. Environment Configuration

Configured in `backend/.env` and documented in `backend/.env.example`, validated on startup in `backend/config/env.js`:

- `FLASK_ML_SERVICE_URL=http://127.0.0.1:5001` (validated as `http:`/`https:` URL; falls back to `ML_SERVICE_URL` or `http://127.0.0.1:5001` if unset)
- `FLASK_ML_TIMEOUT_MS=10000` (optional timeout in ms, bounded `[100, 120000]`, default `10000`)

---

## 3. Endpoint Specification

### `POST /api/academic/predict` (Protected)

- **Headers:**
  - `Authorization: Bearer <jwt_token>`
  - `Content-Type: application/json`
- **Request Body (`11` Configuration A Features):**
  - **Required non-null:** `CR.HS`, `MATH.HS`, `NS.HS`, `SC.HS`, `ENG.HS` (`0`–`100` finite numbers), `birthyear` (integer `1950`–`2010`)
  - **Nullable (handled by fitted pipeline imputers):** `gender` (`"F"`, `"M"`, or `null`), `int.s`, `comp.s`, `wasm.s`, `car.s` (`0`, `1`, or `null`)
  - **Rejected:** Unknown/extra keys, booleans, non-numeric score strings, or invalid categories (`400 Bad Request`)

**Success Response (`200 OK`):**
```json
{
  "status": "ok",
  "predicted_score": 154.95,
  "score_scale": "0-300",
  "model_name": "HistGradientBoostingRegressor",
  "prediction_note": "Experimental estimate on the Colombian ICFES Saber Pro (0-300) composite scale based on historical Colombian Saber 11 exam patterns (2012-2019). Not calibrated or validated for Indian board examinations or university GPAs."
}
```

**Error Status Mapping (`academicPredictionService.js` + `errorMiddleware.js`):**
- `401 Unauthorized` — Missing, invalid, or expired Bearer JWT.
- `400 Bad Request` — Node validation failure (missing required fields, invalid types/ranges, invalid `gender`, extra fields, malformed JSON) or Flask `400`.
- `503 Service Unavailable` — Flask ML service unreachable / connection refused.
- `504 Gateway Timeout` — Flask ML request exceeded `timeoutMs`.
- `502 Bad Gateway` — Unexpected HTTP status, non-JSON payload, or malformed JSON structure from Flask.

---

## 4. Test Results

Executed via `node --test backend/tests/academicIntegration.test.js` against the live Express backend (`:5000`), live MongoDB (`127.0.0.1:27017`), and live Flask ML service (`:5001`):

**`8` / `8` tests passed (`0` failed, `0` skipped):**

1. `rejects unauthenticated requests with 401` — **PASS** (`401`)
2. `returns valid prediction format for authenticated valid request` — **PASS** (`200`, `predicted_score` float in `[0, 300]`, `score_scale: "0-300"`, `model_name: "HistGradientBoostingRegressor"`, `prediction_note`, no Flask URL leaked)
3. `accepts nullable pre-university survey fields via fitted pipeline` — **PASS** (`200` when `gender` and `*.s` are `null`)
4. `rejects missing required feature with 400` — **PASS** (`400`, field error on `CR.HS`)
5. `rejects invalid scores, birthyear, and categories with 400` — **PASS** (`400`, field errors on `MATH.HS`, `ENG.HS`, `gender`, `birthyear`, `int.s`)
6. `handles Flask service unavailable with 503` — **PASS** (`503`, internal host/port hidden)
7. `handles Flask request timeout with 504` — **PASS** (`504` against simulated slow mock server)
8. `handles unexpected Flask JSON shape and non-JSON response with 502` — **PASS** (`502` against invalid JSON shape and `text/html` mock responses)

