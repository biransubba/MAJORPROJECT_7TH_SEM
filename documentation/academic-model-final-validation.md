# Final Model Generalization & Validation Report

**Task:** 5C.1 — Final Model Generalization and Validation  
**Validated Model Artifact:** `ml-service/models/academic_performance_model.joblib`  
**Validated Metadata:** `ml-service/models/academic_model_metadata.json`  
**Evaluation Results:** `ml-service/evaluation/academic_evaluation_results.json`

> [!NOTE]
> All checks below were performed read-only on existing Task 5C artifacts and the prepared `277,900`-row dataset. No model retraining was performed, no original dataset files were modified, and Flask/React integration was not started.

---

## 1. Chronological Validation

### Exact Cohort Counts Inside Prepared Dataset (`n = 277,900`)

| High-School Cohort (`hs_year`) | Row Count | Share of `277,900` | Chronological Split Role |
| :---: | :---: | :---: | :--- |
| `2012` | `111,749` | `40.21%` | Chrono Train (`2012–2013`: `206,809`, `74.42%`) |
| `2013` | `95,060` | `34.21%` | Chrono Train |
| `2014` | `68,712` | `24.73%` | Chrono Test Main (`2014+`: `71,091`, `25.58%`) |
| `2016` | `1,654` | `0.60%` | Chrono Test Late (`2016–2019`: `2,379`, `0.86%`) |
| `2017` | `477` | `0.17%` | Chrono Test Late |
| `2018` | `235` | `0.08%` | Chrono Test Late |
| `2019` | `13` | `0.005%` | Chrono Test Late |

*(Cohort `2015` was excluded during Task 5B preprocessing because `SC.HS` is 100% missing in that year.)*

### Feature & Target Distribution Shifts Across Cohorts

| Metric / Feature | `2012–2013` (Chrono Train, `n=206,809`) | `2014` (Chrono Test Main, `n=68,712`) | `2016–2019` (Chrono Test Late, `n=2,379`) |
| :--- | :---: | :---: | :---: |
| `pro_mean` (mean ± std) | `155.14 ± 23.30` | `156.74 ± 23.14` | `151.45 ± 24.70` |
| `pro_mean` (median / min–max) | `154.2` (`81.4–267.4`) | `156.0` (`77.4–268.8`) | `148.6` (`91.2–246.2`) |
| `birthyear` (mean ± std) | `1995.61 ± 1.64` | `1997.10 ± 1.54` | `1998.35 ± 4.12` |
| `CR.HS` / `MATH.HS` / `ENG.HS` means | `58.09` / `57.60` / `58.24` | `58.47` / `57.77` / `59.61` | `56.27` / `56.84` / `58.63` |
| `gender == F` / `int.s == 1` | `60.80%` / `72.80%` | `63.31%` / `77.88%` | `57.21%` / `71.12%` |
| Delivery mode (`on-campus` / `distance` / `online`) | `93.1%` / `6.2%` / `0.7%` | `94.0%` / `5.1%` / `0.9%` | **`74.1%` / `18.8%` / `7.1%`** |

### Why `2016–2019` Has Only `2,379` Records & Temporal Split Validity
1. **Right-Censoring / Selection Bias in `2016–2019`:** Typical Colombian undergraduate degrees require 4–5+ years between Saber 11 (high school) and Saber Pro (final-year university exam). In a dataset snapshot ending around 2019–2020, most `2016–2019` high-schoolers had not yet reached university graduation. The `2,379` survivors are heavily skewed toward **non-traditional, distance/online (`25.9%` vs. `6.0%`–`6.9%`), older/wider-age (`birthyear std = 4.12` vs. `1.54`), or accelerated programs**.
2. **Can `hs_year` Reliably Represent University Exam Year?** **No.** Because university entry delays and degree durations vary by student (Task 5A.1 showed even `2007` Saber 11 takers appearing in `2016+` Saber Pro), `hs_year` does not map 1-to-1 to Saber Pro exam year.
3. **Validity as a Temporal Generalization Test:** Splitting `2012–2013` → `2014` (`68,712` test rows, `96.65%` of the chronological holdout) provides a **meaningful prospective cohort stress-test** (confirming stable generalization: `R² = 0.6464–0.6524`), whereas the `2016–2019` sub-slice (`n = 2,379`, `R² = 0.0064–0.0677`) is **not** a representative future-year test due to right-censoring truncation.

---

## 2. Multi-Criteria Model Selection (`Config A`, `11` Pre-University Features)

| Criterion | `LinearRegression` | `RandomForestRegressor` | `HistGradientBoostingRegressor` |
| :--- | :---: | :---: | :---: |
| **3-Fold CV RMSE (Train `222,320`)** | `13.6416` (±`0.0259`) | `13.5415` (±`0.0285`) | **`13.4703`** (±`0.0242`) |
| **3-Fold CV R²** | `0.6566` (±`0.0009`) | `0.6616` (±`0.0011`) | **`0.6652`** (±`0.0008`) |
| **Random Test RMSE / MAE / R² (`55,580`)** | `13.7127` / `10.6375` / `0.6539` | `13.5838` / `10.5336` / `0.6603` | **`13.5096`** / **`10.4753`** / **`0.6640`** |
| **Random Overfit Gap (`Test−Train RMSE`)** | **`+0.0717`** (`0.0027` R²) | `+0.5805` (`0.0277` R²) | `+0.1723` (`0.0077` R²) |
| **Chrono `2014+` Test RMSE / R² (`71,091`)** | `13.7677` / `0.6482` | **`13.6864`** / **`0.6524`** | `13.8032` / `0.6464` |
| **Chrono Overfit Gap (`Test−Train RMSE`)** | **`+0.1323`** (`0.0093` R²) | `+0.6818` (`0.0360` R²) | `+0.4481` (`0.0250` R²) |

### Does `HistGradientBoostingRegressor` Remain the Most Defensible Primary Candidate?
**Yes**, for the following combined reasons (without relying on random test R² alone):
1. **Best CV & Random-Split Generalization:** Lowest 3-fold CV RMSE (`13.4703`), lowest random-split RMSE (`13.5096`), and lowest MAE (`10.4753`).
2. **Strong Variance Control vs. Random Forest:** Overfitting gap (`+0.1723` RMSE) is **3.4× smaller** than `RandomForestRegressor` (`+0.5805` RMSE) while achieving better random-split test error and faster training/inference.
3. **Chronological Trade-off Explained:** On the `2014+` chronological split, `HistGradientBoostingRegressor` trails `RandomForestRegressor` by only `0.1168` RMSE (`0.0060` R²) and `LinearRegression` by `0.0355` RMSE (`0.0018` R²), mainly because `birthyear` shifts monotonically between `2012–2013` (`mean 1995.61`) and `2014` (`mean 1997.10`) where tree splits are step-constant beyond training leaf thresholds. This small difference does not outweigh `HistGradientBoostingRegressor`'s superior CV stability and accuracy across the full 2012–2019 span.

---

## 3. Residual & Prediction Analysis (`n = 55,580` Held-Out Test Set)

Running the saved `academic_performance_model.joblib` on the held-out 20% test split (`n = 55,580`) yields overall residual `mean = +0.0761`, `median = +0.1966`, `std = 13.5095` (`residual = actual − predicted`).

### A. Residuals by Predicted Score Range (Calibration Check)

| Predicted Score Bin | Count | Mean Actual | Mean Predicted | Mean Residual (`Actual−Pred`) | Bin RMSE |
| :--- | :---: | :---: | :---: | :---: | :---: |
| `< 130` | `4,943` | `125.13` | `125.11` | **`+0.02`** | `13.32` |
| `130 – 145` | `13,070` | `138.22` | `138.13` | **`+0.09`** | `12.94` |
| `145 – 160` | `15,316` | `152.43` | `152.33` | **`+0.10`** | `13.41` |
| `160 – 175` | `12,776` | `167.19` | `167.09` | **`+0.09`** | `13.92` |
| `>= 175` | `9,475` | `185.17` | `185.14` | **`+0.03`** | `13.96` |

- **Calibration Finding:** Near-zero mean residuals (`+0.02` to `+0.10`) across every predicted range confirm the model is **well-calibrated** across low, average, and high prediction bands.

### B. Residuals by Actual Score Range (Underprediction vs. Overprediction)

| Actual Score Bin | Count | Mean Actual | Mean Predicted | Mean Residual (`Actual−Pred`) | Bin RMSE |
| :--- | :---: | :---: | :---: | :---: | :---: |
| `< 130` | `7,830` | `120.16` | `133.58` | **`-13.41`** *(overprediction)* | `17.43` |
| `130 – 145` | `11,130` | `137.85` | `142.72` | **`-4.87`** *(mild overprediction)* | `11.87` |
| `145 – 160` | `13,289` | `152.33` | `152.39` | **`-0.06`** *(centered)* | `11.36` |
| `160 – 175` | `11,344` | `167.07` | `163.02` | **`+4.05`** *(mild underprediction)* | `11.98` |
| `>= 175` | `11,987` | `188.15` | `178.28` | **`+9.87`** *(underprediction)* | `15.43` |

- **Pattern:** Expected **regression-to-the-mean** effect for `R² = 0.664` (`33.6%` unexplained post-high-school variance pulls extreme actual scorers toward the conditional mean). Predictions for middle-range students (`145–160`) are tightest (`RMSE = 11.36`).

### C. Residuals Across Cohorts & Subgroups (`n = 55,580` Held-Out Test Set)
- **By `hs_year`:** `2012` (`n=22,187`, `mean_resid = +0.81`, `RMSE = 13.57`), `2013` (`n=19,044`, `mean_resid = -0.12`, `RMSE = 13.56`), and `2014` (`n=13,901`, `mean_resid = -0.66`, `RMSE = 12.96`) are well-aligned. In contrast, `2016`–`2018` (`n=447`) are systematically **overpredicted** (`mean_resid = -5.56` to `-6.24`, `RMSE = 20.67`–`26.22`), reflecting the right-censored accelerated/distance cohort shift.
- **By `gender`:** `F` (`n=34,255`, `mean_resid = +0.05`, `RMSE = 12.99`) and `M` (`n=21,310`, `mean_resid = +0.12`, `RMSE = 14.30`) show virtually zero mean bias (`0.07`-point gap), with slightly wider variance among male students. Missing `gender` (`n=15`, `mean_resid = +1.65`) is negligible (`0.03%`).
- **By `comp.s`:** `comp.s = 0.0` (`n=8,840`, `mean_resid = +0.04`, `RMSE = 13.66`) and `comp.s = 1.0` (`n=45,322`, `mean_resid = +0.03`, `RMSE = 13.47`) show virtually zero bias despite the large baseline group difference (`144.15` vs. `157.88` actual means). Missing `comp.s` (`n=1,418`, `mean_resid = +1.68`) reflects mode imputation to `1.0`.

---

## 4. Saved Model & Metadata Verification

Verified directly against `ml-service/models/academic_performance_model.joblib` and `ml-service/models/academic_model_metadata.json`:
- **Pipeline Steps:** `['preprocessor', 'regressor']` (`ColumnTransformer` + `HistGradientBoostingRegressor`).
- **Configuration A Confirmed:** `preprocessor.feature_names_in_` matches the exact `11` Configuration A features (`['CR.HS', 'MATH.HS', 'NS.HS', 'SC.HS', 'ENG.HS', 'gender', 'birthyear', 'int.s', 'comp.s', 'wasm.s', 'car.s']`).
- **Zero Target Leakage Confirmed:** No `.PRO` columns, `pro_mean`, `code`, `hs_year`, `degree.focus`, `degree.method`, `t.value`, `fefs`, `fems`, or post-university columns are present.
- **Metadata Consistency Confirmed:** `meta["features"]` and `meta["hyperparameters"]` (`learning_rate=0.05`, `max_iter=200`, `max_leaf_nodes=31`, `min_samples_leaf=50`) match the loaded Joblib model `True`/`True`.
- **Sample Inference Confirmed:** `model.predict(df.loc[[0, 1, 2], cols_a])` returned `[154.954, 143.3784, 194.4667]` against actuals `[155.4, 117.6, 200.0]`.

---

## 5. Final Recommendation & Project Report Claims

- **Ready for Flask Integration?** **Yes** — the saved Joblib pipeline (`academic_performance_model.joblib`) is validated, self-contained (includes preprocessing + estimator), leak-free, and ready for Flask `/predict-academic` API integration in the next task.
- **Selected Model:** **`HistGradientBoostingRegressor` (Configuration A, 11 pre-university features)**.
- **Appropriate Claims for Project Report:**
  - *Valid claim:* Predicts expected university Saber Pro composite performance (`0–300` scale, `MAE = 10.48`, `RMSE = 13.51`, `R² = 0.664` on 55,580 held-out Colombian records) from high-school subject scores and pre-university indicators, with strong calibration across predicted score bands.
  - *Invalid / Prohibited claims:* Do **not** claim validation or calibration for Indian board exams (CBSE/ICSE/State) or Indian university GPAs; do **not** present extreme individual predictions without noting regression-to-the-mean uncertainty (`±13.5` RMSE); and note that predictions rely on historical Colombian cohorts (`2012–2019`, excluding `2015`) with `9,606` zero-sub-score rows excluded.

Stopping here after Task 5C.1 validation and awaiting your approval before starting Flask integration.

