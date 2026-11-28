# Academic Performance Prediction — Model Training & Evaluation Report

**Task:** 5C — Model Training and Evaluation  
**Prepared Dataset:** `ml-service/datasets/prepared_academic_regression.csv` (`277,900` rows × `14` columns)  
**Training Script:** `ml-service/training/train_academic_models.py`  
**Evaluation Script:** `ml-service/evaluation/evaluate_academic_models.py`  
**Evaluation JSON:** `ml-service/evaluation/academic_evaluation_results.json`  
**Saved Model Pipeline:** `ml-service/models/academic_performance_model.joblib`  
**Model Metadata:** `ml-service/models/academic_model_metadata.json`

> [!NOTE]
> All preprocessing transformers (`SimpleImputer`, `StandardScaler`, `OneHotEncoder`) were fit strictly on training data. The original ZIP archive was never modified, no post-university leakage features or undocumented fields (`fefs`, `fems`, `t.value`) were used, and the model is **not** calibrated or validated for Indian students.

---

## 1. Experiment Design & Split Counts

- **Target (`pro_mean`):** Continuous mean of `QR.PRO`, `CR.PRO`, `CS.PRO`, `ENG.PRO`, and `WC.PRO` on the Modern `0–300` Saber Pro scale.
- **Configuration A (Primary — 11 Pre-University Features):** `CR.HS`, `MATH.HS`, `NS.HS`, `SC.HS`, `ENG.HS`, `gender`, `birthyear`, `int.s`, `comp.s`, `wasm.s`, `car.s`.
- **Configuration B (Secondary — 13 Pathway-Conditioned Features):** Configuration A + `degree.focus` + `degree.method`.
- **80/20 Random Split (`random_state=42`):**
  - Training set: `222,320` rows
  - Held-out test set: `55,580` rows
  - Hyperparameter selection & CV: 3-fold `KFold` (`shuffle=True, random_state=42`) on the `222,320` training rows only.
- **Chronological Holdout Split (using `code`-derived `hs_year`, excluded from model features):**
  - Training cohorts (`2012`–`2013`): `206,809` rows
  - Future holdout test cohorts (`2014`, `2016`–`2019`): `71,091` rows (`68,712` in `2014` + `2,379` in `2016`–`2019`)

---

## 2. Evaluation Metrics Explained

- **MAE (Mean Absolute Error):** Average absolute point difference between predicted and actual `pro_mean` on the `0–300` scale. Lower is better.
- **MSE (Mean Squared Error):** Average squared prediction error; penalizes large errors more heavily than MAE. Lower is better.
- **RMSE (Root Mean Squared Error):** Square root of MSE, expressed in the same `0–300` point units as `pro_mean`. Lower is better.
- **R² Score (Coefficient of Determination):** Proportion of target variance explained by the model relative to predicting the training mean (`0.0` = baseline mean predictor; `1.0` = exact fit). Higher is better.

---

## 3. Model Comparison — 80/20 Random Split (`222,320` Train / `55,580` Test)

### Configuration A (Primary Pre-University Model — 11 Features)

| Model | Train RMSE | Train R² | 3-Fold CV RMSE (±std) | Test MAE | Test MSE | Test RMSE | Test R² | Overfit Gap (`Test−Train RMSE`) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `DummyRegressor` | `23.2789` | `0.0000` | `23.2789` (±`0.0413`) | `18.9718` | `543.2582` | `23.3079` | `-0.0001` | `+0.0290` |
| `LinearRegression` | `13.6410` | `0.6566` | `13.6416` (±`0.0259`) | `10.6375` | `188.0388` | `13.7127` | `0.6539` | `+0.0717` |
| `DecisionTreeRegressor` | `13.5384` | `0.6618` | `13.8951` (±`0.0207`) | `10.8239` | `193.6625` | `13.9163` | `0.6435` | `+0.3779` |
| `RandomForestRegressor` | `13.0033` | `0.6880` | `13.5415` (±`0.0285`) | `10.5336` | `184.5199` | `13.5838` | `0.6603` | `+0.5805` |
| **`HistGradientBoostingRegressor`** | `13.3373` | `0.6717` | **`13.4703`** (±`0.0242`) | **`10.4753`** | **`182.5088`** | **`13.5096`** | **`0.6640`** | `+0.1723` |

### Configuration B (Secondary Pathway-Conditioned Model — 13 Features)

| Model | Train RMSE | Train R² | 3-Fold CV RMSE (±std) | Test MAE | Test MSE | Test RMSE | Test R² | Overfit Gap (`Test−Train RMSE`) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `DummyRegressor` | `23.2789` | `0.0000` | `23.2789` (±`0.0413`) | `18.9718` | `543.2582` | `23.3079` | `-0.0001` | `+0.0290` |
| `LinearRegression` | `13.4399` | `0.6667` | `13.4453` (±`0.0234`) | `10.4616` | `182.0628` | `13.4931` | `0.6649` | `+0.0532` |
| `DecisionTreeRegressor` | `13.5227` | `0.6626` | `13.8791` (±`0.0275`) | `10.8079` | `193.1305` | `13.8971` | `0.6445` | `+0.3744` |
| `RandomForestRegressor` | `12.9415` | `0.6909` | `13.4893` (±`0.0296`) | `10.4835` | `182.7724` | `13.5193` | `0.6635` | `+0.5778` |
| **`HistGradientBoostingRegressor`** | `13.1377` | `0.6815` | **`13.2696`** (±`0.0235`) | **`10.2952`** | **`176.5745`** | **`13.2881`** | **`0.6750`** | `+0.1504` |

### 3-Fold Training CV Hyperparameter Selection Results
- **DecisionTreeRegressor (`max_depth` in `[6, 10, 14]`, `min_samples_leaf=50`):** Selected `max_depth=10` (Config A CV RMSE `13.8951` vs `14.2020` at depth 6 and `13.9225` at depth 14; Config B CV RMSE `13.8791`).
- **HistGradientBoostingRegressor (`learning_rate=0.05, max_iter=200, max_leaf_nodes=31` vs `0.08, 250, 63`):** Selected `{learning_rate: 0.05, max_iter: 200, max_leaf_nodes: 31, min_samples_leaf: 50}` (Config A CV RMSE `13.4703` vs `13.4750`; Config B CV RMSE `13.2696` vs `13.2699`).
- **RandomForestRegressor (`n_estimators=80, max_depth=16, min_samples_leaf=25, max_samples=0.5`):** Bounded depth/leaf size for computational tractability on `222,320` rows (`32.6s` Config A, `85.9s` Config B).

---

## 4. Chronological Holdout Results (`2012–2013` Train `206,809` → `2014+` Test `71,091`)

| Model | Config A Test MAE | Config A Test RMSE | Config A Test R² | Config B Test MAE | Config B Test RMSE | Config B Test R² |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `DummyRegressor` | `18.9287` | `23.2573` | `-0.0038` | `18.9287` | `23.2573` | `-0.0038` |
| `LinearRegression` | `10.5659` | `13.7677` | `0.6482` | **`10.4014`** | **`13.5690`** | **`0.6583`** |
| `DecisionTreeRegressor` | `10.7879` | `14.0089` | `0.6358` | `10.7582` | `13.9787` | `0.6374` |
| `RandomForestRegressor` | **`10.4910`** | **`13.6864`** | **`0.6524`** | `10.4403` | `13.6289` | `0.6553` |
| `HistGradientBoostingRegressor` | `10.5680` | `13.8032` | `0.6464` | `10.3919` | `13.5825` | `0.6577` |

- **Sub-slice Analysis (`cohorts_2016_2019`, `n = 2,379`):** Across all models, performance drops sharply on the `2016`–`2019` slice (`Config A RMSE = 23.85–24.62`, `R² = 0.0064–0.0677`; `Dummy RMSE = 24.9742`). Students who took Saber 11 in `2016`–`2019` and already completed Saber Pro by the snapshot are an atypical accelerated/fast-track subset (`0.86%` of clean rows) whose score distribution diverges from typical 4–5 year cohorts.
- **Temporal Shift Insight:** On the `2014+` chronological holdout (`Config A`), `RandomForestRegressor` (`R² = 0.6524`) and `LinearRegression` (`R² = 0.6482`) slightly outperformed `HistGradientBoostingRegressor` (`R² = 0.6464`) because `birthyear` shifts forward chronologically between `2012–2013` and `2014+` cohorts.

---

## 5. Overfitting Analysis & Generalization

- **Highest Overfit Gap:** `RandomForestRegressor` showed the largest train-to-test gap (`+0.5805` RMSE and `0.0277` R² in Config A; `+0.6818` RMSE on chronological holdout), followed by `DecisionTreeRegressor` (`+0.3779` RMSE).
- **Lowest Overfit Gap:** `LinearRegression` (`+0.0717` RMSE / `0.0027` R² in Config A) and `HistGradientBoostingRegressor` (`+0.1723` RMSE / `0.0077` R² in Config A) generalized cleanly without memorizing training noise.
- **Configuration A vs. Configuration B:** Adding `degree.focus` (`55` fields) and `degree.method` (`3` modes) improves `HistGradientBoostingRegressor` random-split Test R² by only `+0.0110` (`0.6640` → `0.6750`) and reduces RMSE by `0.2215` points (`13.5096` → `13.2881`). Because `degree.focus` reflects historical Colombian university enrollment rather than pre-university student inputs, **Configuration A** is selected for the primary integration model.

---

## 6. Permutation Feature Importance (Config A — `HistGradientBoostingRegressor`)

Measured as mean RMSE increase on a deterministic `n = 25,000` test sample (`5` repeats, `random_state=42`):

| Rank | Feature | Mean RMSE Increase | Std Dev |
| :---: | :--- | :---: | :---: |
| 1 | `ENG.HS` | `+2.7864` | `±0.0284` |
| 2 | `NS.HS` | `+1.3098` | `±0.0171` |
| 3 | `CR.HS` | `+1.0276` | `±0.0143` |
| 4 | `SC.HS` | `+1.0101` | `±0.0167` |
| 5 | `MATH.HS` | `+0.4911` | `±0.0074` |
| 6 | `birthyear` | `+0.2067` | `±0.0077` |
| 7 | `int.s` | `+0.0198` | `±0.0028` |
| 8 | `comp.s` | `+0.0085` | `±0.0021` |
| 9 | `gender` | `+0.0081` | `±0.0015` |
| 10 | `wasm.s` | `+0.0049` | `±0.0008` |
| 11 | `car.s` | `+0.0039` | `±0.0011` |

*(In Config B, `degree.focus` ranked 6th at `+0.3413` and `degree.method` 8th at `+0.1202`, while the five high-school subject scores remained the top 5 drivers.)*

---

## 7. Visualizations Generated

All four diagnostic charts were generated in `ml-service/evaluation/` by `evaluate_academic_models.py`:

- **Model Performance Comparison (`Config A vs Config B`):** [model_comparison.png](file:///c:/Users/biran/Desktop/project_7/ml-service/evaluation/model_comparison.png)
- **Actual vs. Predicted Scatter (`Config A — HistGradientBoostingRegressor`):** [actual_vs_predicted.png](file:///c:/Users/biran/Desktop/project_7/ml-service/evaluation/actual_vs_predicted.png)
- **Test Residual Distribution (`mean residual = 0.21`):** [residual_distribution.png](file:///c:/Users/biran/Desktop/project_7/ml-service/evaluation/residual_distribution.png)
- **Permutation Feature Importance (`Config A`):** [feature_importance.png](file:///c:/Users/biran/Desktop/project_7/ml-service/evaluation/feature_importance.png)

---

## 8. Recommended Model & Saved Artifacts

- **Selected Model for Next Integration Phase:** `HistGradientBoostingRegressor` (**Configuration A**, 11 pre-university features).
  - **Rationale:** Best 3-fold CV RMSE (`13.4703 ± 0.0242`) and random-split test performance (`RMSE = 13.5096`, `MAE = 10.4753`, `R² = 0.6640`), minimal overfitting (`+0.1723` RMSE gap), avoids reliance on post-enrollment Colombian degree labels, and captures non-linear subject interactions within a compact `scikit-learn` `Pipeline`.
- **Saved Joblib Pipeline (includes unfitted-then-train-fit `ColumnTransformer` + `HistGradientBoostingRegressor`):**
  - [academic_performance_model.joblib](file:///c:/Users/biran/Desktop/project_7/ml-service/models/academic_performance_model.joblib)
- **Saved Metadata:**
  - [academic_model_metadata.json](file:///c:/Users/biran/Desktop/project_7/ml-service/models/academic_model_metadata.json)

---

## 9. Limitations & Caveats

1. **Regional / Domain Transfer:** Trained strictly on Colombian ICFES Saber 11 → Saber Pro exam records (`2012`–`2019`, excluding `2015`); **not** calibrated or validated for Indian board examinations or Indian university GPAs.
2. **Accelerated Late-Cohort Drift:** `2016`–`2019` holdout slice (`n = 2,379`) exhibits severe selection bias (`R² ~ 0.01–0.09`).
3. **Target Exclusions:** `9,606` rows with `0.0` Saber Pro sub-scores were excluded during Task 5B preprocessing without an official upstream codebook confirming `0.0` semantics.
4. **Compute & Tuning Scope:** `RandomForestRegressor` was bounded (`n_estimators=80, max_depth=16, max_samples=0.5`) and 3-fold CV (rather than exhaustive grid search across all 5 estimators) was used for runtime feasibility on `222,320` training rows.

