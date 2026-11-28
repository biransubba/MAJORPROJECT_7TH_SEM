# Academic Dataset Methodology Decisions

**Task:** 5A.1 — Resolve Academic Dataset Methodology Questions  
**Source Dataset:** `ml-service/datasets/Colombian Student Exam Records (High school & University)-1.zip` (`HS_SCHOOL_DATA.csv`, `943,010` rows × `68` columns)  
**Prior Analysis:** [academic-dataset-analysis.md](./academic-dataset-analysis.md)

> [!NOTE]
> All counts, distributions, and cross-tabulations below were observed directly from read-only Pandas inspection of `HS_SCHOOL_DATA.csv`. No original records were modified, no models were trained, and no labels were created.

---

## 1. Saber Pro Scoring Regimes

### Exam-Year Cohorts Belonging to Legacy vs. Modern Regimes
The `code` column encodes the **Saber 11 (High School)** exam year and semester (`2007-1` through `2019-1`), **not** the later **Saber Pro (University)** exam year. Because students take different durations to reach the final year of university, individual Saber 11 cohorts span **both** Saber Pro scoring regimes:

| Saber 11 Cohort (`code` year) | Legacy Scale (`pro_mean <= 25`) | Gap (`25 < pro_mean < 50`) | Modern `0–300` Scale (`pro_mean >= 50`) | Dominant Regime |
| :--- | :---: | :---: | :---: | :--- |
| `2007` (`1` & `2`) | `90,490` | `1` | `30,729` | Mixed (`74.7%` legacy) |
| `2008` (`1` & `2`) | `89,578` | `3` | `37,809` | Mixed (`70.3%` legacy) |
| `2009` (`1` & `2`) | `77,228` | `2` | `49,948` | Mixed (`60.7%` legacy) |
| `2010` (`1` & `2`) | `55,370` | `4` | `74,047` | Mixed (`57.2%` modern) |
| `2011` (`1` & `2`) | `15,086` | `2` | `111,337` | Mostly modern (`88.1%`) |
| `2012` (`1` & `2`) | `1,496` | `6` | `115,975` | Modern (`98.7%`) |
| `2013` (`1` & `2`) | `452` | `3` | `98,907` | Modern (`99.5%`) |
| `2014` (`1` & `2`) | `189` | `1` | `70,897` | Modern (`99.7%`) |
| `2015` (`1` & `2`) | `18` | `1` | `20,974` | Modern (`99.9%`) |
| `2016`–`2019` (`2,458` rows) | `0` | `0` | `2,458` | **100.0% Modern** |
| **Total (`943,010`)** | **`329,907` (`34.98%`)** | **`23` (`0.002%`)** | **`613,080` (`65.01%`)** | — |

*(Note: All `23` rows in `25 < pro_mean < 50` are modern `0–300` integer-scale rows where 3–4 core modules are `0.0` and 1–2 modules are `81`–`143`.)*

### Does `code` or Another Documented Field Reliably Identify the Regime?
- **`code` alone cannot identify the Saber Pro regime** because `2007`–`2015` Saber 11 cohorts overlap across both regimes (`1,496` legacy rows still exist in `2012`, `452` in `2013`, `189` in `2014`, and `18` in `2015`). There is no explicit `saber_pro_year` column in `HS_SCHOOL_DATA.csv`.
- **Survey tuition brackets (`t.value`) identify ~71% of rows without scores:**
  - **Legacy-exclusive brackets (`237,774` legacy vs. `0` modern):**
    - `"Between 1 million and less than 3 million"` (`89,431` legacy, `0` modern)
    - `"Between 3 million and less than 5 million"` (`69,104` legacy, `0` modern)
    - `"More than 5 million"` (`79,239` legacy, `0` modern)
  - **Modern-exclusive brackets (`434,080` modern vs. `13` legacy, `16` gap):**
    - `"Between 1 million and less than 2.5 million"` (`132,474` modern, `5` legacy)
    - `"Between 2.5 million and less than 4 million"` (`119,624` modern, `4` legacy)
    - `"Between 4 million and less than 5.5 million"` (`72,427` modern, `2` legacy)
    - `"Between 5.5 million and less than 7 million"` (`40,800` modern, `0` legacy)
    - `"More than 7 million"` (`68,755` modern, `2` legacy)
  - **Shared lower-tuition brackets (`271,127` rows total):** `"0"`, `"Didn't pay tuition"`, `"Less than 500 thousand"`, and `"Between 500 thousand and less than 1 million"` were used in **both** survey eras and therefore cannot separate the regime by themselves.

### How to Distinguish the Two Regimes Without Relying Only on a Score Threshold
Use a **multi-signal structural identification rule** combining:
1. **Survey Schema Signature (`t.value`):** Assign legacy-only tuition strings to Legacy and modern-only tuition strings to Modern.
2. **Saber 11 Cohort Constraint (`code`):** Cohorts `2016`–`2019` (`2,458` rows) are 100% Modern; restricting the modeling cohort to `hs_year >= 2012` already eliminates `99.36%` of legacy rows (`327,752` of `329,907`), leaving only `2,155` legacy rows out of `311,379` rows (`0.69%`).
3. **Score Granularity & Range Check (Target-Side Validation Only):** In the Modern `0–300` regime, **100.00% (`613,080 / 613,080`)** of rows have strictly integer values across all 5 core `.PRO` columns, whereas Legacy scores are 1-decimal continuous floats (`mean ~10.1–10.7`, only `31 / 329,907` rows happen to be integer-valued). Excluding `t.value` legacy-only brackets, `11` mixed-scale rows (`pro_mean <= 25` with any sub-score `> 25`), and non-integer `.PRO` rows cleanly isolates the modern `0–300` scale.

---

## 2. Saber 11 High-School Scores (`*.HS`)

### Exact Cohorts with Comparable `0–100` Scoring
Cross-tabulating `CR.HS`, `MATH.HS`, `NS.HS`, `SC.HS`, and `ENG.HS` across `hs_year` (`2007`–`2019`) and semester (`hs_term` `1` & `2`) reveals two distinct `.HS` regimes:
- **`2007`–`2011` (`631,633` rows):** Scores are **not** bounded at `100` (observed maxima reach `100.49` to `123.00`, e.g. `2010-2` `CR.HS max = 113.19`, `2010-1` `MATH.HS max = 120.39`, `2010-2` `NS.HS max = 123.00`, `2011-1` `SC.HS max = 108.28`).
- **`2012`–`2019` (`311,377` rows):** All five `.HS` subjects are strictly bounded within `[0, 100]` (`max <= 100.00` in every term from `2012-1` through `2019-1`), aside from sentinel `-1.0` invalid codes (`28` rows in `SC.HS`, `55` rows in `ENG.HS` across the full file).

### Recommended Cohorts to Retain for a Consistent Prediction Experiment
- **Retain `2012`–`2019` Saber 11 cohorts (`hs_year >= 2012`) within the Modern `0–300` Saber Pro regime**, **excluding `2015`** (`n = 288,237` before outlier/zero filtering).
- **Rationale:**
  1. Both inputs (`*.HS` on `[0, 100]`) and targets (`*.PRO` on `[0, 300]`) lie on consistent, well-defined scales.
  2. Preserves `288,237` linked student records — more than sufficient statistical power while avoiding cross-era score distortion from `2007`–`2011` (`> 100` `.HS` scale and ~35% legacy `.PRO` scale).
  3. Notice that within `2017`–`2019` (`759` rows total), sample sizes are very small and means are slightly lower (`CR.HS mean ~52.4–55.9`) due to fast-track/early-graduation selection; cohort sensitivity checks should be run during Task 5B/5C evaluation.

### Impact of Missing `SC.HS` Values in the 2015 Cohort
- All `20,993` missing values of `SC.HS` (`Social & Citizenship Competencies`) occur exclusively in the **`2015` cohort** (`3,520` in `2015-1` and `17,473` in `2015-2` — **100% missingness** for `2015`).
- **Risks if kept:**
  1. **Imputation bias / loss of signal:** Imputing `20,993` completely missing `SC.HS` scores from the other 4 subjects or median removes true Social/Citizenship variance for an entire cohort.
  2. **Cohort-leakage indicator:** Adding a `SC.HS_was_missing` indicator flag would uniquely identify the `2015` cohort (`100%` correlated with `hs_year == 2015`), leaking exam-year metadata rather than academic capability.
- **Recommendation:** **Exclude the `2015` cohort (`20,993` rows)** from the primary modeling dataset rather than imputing `100%` missing `SC.HS` values across that year.

---

## 3. Regression vs. Classification Evaluation

### Evaluating Continuous Composite Regression
- Within the Modern `0–300` regime (`n = 613,080`), the unweighted 5-module Saber Pro composite (`mean(QR.PRO, CR.PRO, CS.PRO, ENG.PRO, WC.PRO)`) has:
  - `mean = 151.867`, `std = 23.937`, `skew = 0.096` (nearly symmetric bell shape)
  - `min = 50.0`, `25% = 135.0`, `50% = 151.0`, `75% = 168.4`, `max = 268.8`
- **Strengths of Regression:**
  - Preserves full continuous precision on a natural `0–300` scale without arbitrary boundary artifacts (e.g. a student scoring `150.8` vs. `151.2` is treated nearly identically instead of jumping classes).
  - Supports transparent error metrics (`MAE`, `RMSE`, `R²`) and natural score-band interpretation alongside feature explanations.
- **Caveat on `0.0` sub-scores:** `19,220` rows in `modern >= 50` have at least one sub-score `<= 25` (predominantly `WC.PRO == 0.0`, which affects `20,747` rows overall). Whether `0.0` represents an ungraded/absent essay or a true zero should be checked; excluding rows with `min(PRO_core) == 0` yields `277,900` clean `2012+` (excl. `2015`) records vs. `287,488` if retained.

### Deriving Four Relative Performance Categories Using Training-Data Quartiles
If 4-class classification (`Low`, `Average`, `Good`, `Excellent`) is used, relative categories can be derived **strictly without test leakage** as follows:
1. Perform the train / validation / test split **first** (stratified by `degree.focus` or `hs_year` if needed).
2. Compute the `25th`, `50th`, and `75th` percentiles (`Q1`, `Q2`, `Q3`) **exclusively on `y_train`** (the composite Saber Pro score of the training fold).
3. Apply those exact frozen `(Q1, Q2, Q3)` cutoffs to discretize `y_train`, `y_val`, and `y_test` into 4 relative quartiles (`<= Q1` = Relative Bottom 25%, `(Q1, Q2]` = Lower-Middle 25%, `(Q2, Q3]` = Upper-Middle 25%, `> Q3` = Top 25%).

### Limitations of Calling Quartile Categories "Official Performance Levels"
- **Not official ICFES proficiency standards:** Official ICFES Saber Pro performance levels (*Niveles de Desempeño 1–4*) are defined **per individual module** using criterion-referenced psychometric thresholds (e.g., separate cutoffs for Quantitative Reasoning, Critical Reading, English CEFR levels A1–B2, etc.), **not** by taking quartiles of an unweighted 5-module average.
- **Sample-dependent boundaries:** Quartiles depend on the specific sample distribution (`~25%` per bin by construction), so a boundary like `151.0` represents the cohort median—not an official pass/fail or mastery standard.
- **Boundary instability:** Small prediction errors near `Q1`, `Q2`, or `Q3` cause abrupt class flips even when underlying academic ability is virtually identical.

### Defensible Methodology Recommendation
- **Primary Recommendation: Continuous Regression** predicting the composite 5-module Saber Pro core score (`0–300` scale) within the clean `2012+` (excl. `2015`) Modern regime.
  - **Why:** It avoids inventing non-official classification labels, preserves full score granularity, eliminates artificial boundary flips, and aligns directly with transparent prediction outputs (e.g. predicted composite score + percentile band relative to the training cohort).
  - *(If a 4-tier badge is strictly needed for the student UI later, it must be explicitly labeled **"Cohort Quartile Tier (Relative)"** computed strictly from `y_train` quartiles—never presented as an official ICFES certification level.)*

---

## 4. Dataset Documentation & Verified Column Meanings

### Archive & Metadata Search
- Inspected `ml-service/datasets/Colombian Student Exam Records (High school & University)-1.zip` (`zipfile.ZipFile` archive comments and member comments):
  - `zf.comment`: empty (`b''`)
  - `HS_SCHOOL_DATA.csv` member comment: empty (`b''`), timestamp `(2024, 8, 6, 21, 24, 22)`
  - No codebook, PDF, README, or data dictionary exists inside `ml-service/datasets/` or the zip archive.

### Verified Meanings Supported by Observed Values Only

| Column | Observed Values / Structure | Verified Meaning (Supported by Data) | Unverified / Missing Documentation |
| :--- | :--- | :--- | :--- |
| **`fefs`** | `41.59%` missing; `11` unique strings: `'primary school complete'`, `'incomplete primary school'`, `'incomplete secondary school'`, `'complete secondary school'`, `'incomplete technical degree'`, `'complete Technical degree'`, `'Incomplete professional education'`, `'complete professional education'`, `'Postgraduate'`, `'Does not know'`, `'does not apply'` | **High-school survey (`.s`) parental education level** (same 11-level educational attainment taxonomy as `fems`/`fefu`/`femu`; naming pattern `fefs` vs `fems` matches Father vs Mother Education at School, analogous to `fefu`/`femu` at University, though `f` vs `m` gender assignment cannot be proven from the file alone without an upstream codebook). | Exact survey question wording and whether `fe` = Father vs Mother (`fefs` vs `fems`) cannot be independently proven without the upstream codebook (in `fomu`, `"Stay-at-home dad"` indicates an upstream Spanish-to-English translation bug). |
| **`fems`** | `42.11%` missing; exact same `11` education attainment strings as `fefs` | **High-school survey (`.s`) parental education level** (paired with `fefs`). | Same as `fefs`: exact parent mapping (`mother` vs `father`) requires upstream codebook confirmation. |
| **`t.value`** | `0.00%` missing; `12` unique strings across two bracket sets: `0`, `"Didn't pay tuition"`, `"Less than 500 thousand"`, `"Between 500 thousand and less than 1 million"`, plus legacy brackets (`1–3M`, `3–5M`, `>5M`) and modern brackets (`1–2.5M`, `2.5–4M`, `4–5.5M`, `5.5–7M`, `>7M`) | **University tuition fee bracket** paid by/for the student (paired with tuition-funding source indicators `scl`, `t.cred`, `t.parents`, `t.own`, and `"Didn't pay tuition"`). Brackets reflect Colombian Pesos (COP) ranges per university semester/period. | Exact currency unit label (assumed COP from Colombian dataset context) and whether the bracket represents **per-semester** vs **annual** tuition cannot be proven without the upstream codebook. |

---

## 5. Final Recommendation (Ready for Task 5B Approval)

| Component | Recommended Decision |
| :--- | :--- |
| **ML Problem Type** | **Supervised Continuous Regression** (with optional post-hoc cohort-quartile display clearly labeled as *relative cohort tier*, not official ICFES level). |
| **Target Variable** | `pro_composite = mean(QR.PRO, CR.PRO, CS.PRO, ENG.PRO, WC.PRO)` on the **`0–300` Modern Saber Pro scale** (reported with cohort percentile context). |
| **Cohort Scope** | Retain **`hs_year >= 2012` (`2012`–`2019`), excluding `2015`** (`SC.HS` 100% missing), within the **Modern `0–300` Saber Pro regime** (`t.value` not in legacy-only brackets, all 5 `.PRO` values integer and `pro_mean >= 50`, excluding `11` mixed-scale rows). |
| **Record Exclusions** | Exclude: (1) all Legacy-scale rows (`329,907`), (2) `2007`–`2011` Saber 11 cohorts (non-100 `.HS` ceiling), (3) `2015` cohort (`20,993` rows missing `SC.HS`), (4) sentinel `-1.0` `.HS` rows (`SC.HS < 0` or `ENG.HS < 0`), (5) impossible `birthyear` (`< 1950` or `> 2010`), and (6) evaluate excluding `min(PRO_core) == 0` absent/unscored rows (`~9,588` rows in `2012+` excl. `2015`), leaving **`277,900` clean rows** (or `287,488` if zeros are retained). |
| **Input Features (Pre-University Only)** | • **High-School Academic (`5`):** `CR.HS`, `MATH.HS`, `NS.HS`, `SC.HS`, `ENG.HS`<br>• **Demographics (`2`):** `gender`, cleaned `birthyear` (or derived `age_at_hs` using `hs_year - birthyear`? Wait: avoid leaking `hs_year` if cohort shift exists; `birthyear` or standardized inputs only)<br>• **High-School Household/Tech (`4`):** `int.s`, `comp.s`, `wasm.s`, `car.s`<br>• **High-School Parental Education (`2`, optional with `"Missing"` category):** `fefs`, `fems`<br>• **Planned Academic Pathway (`2`, if applicable at prediction time):** `degree.focus`, `degree.method` *(evaluate with and without university program fields so high-school-only predictions remain valid for Class 10/12 students who have not chosen a major yet)*. |
| **Excluded Columns** | `Unnamed: 0`, `code`, all `27` specific `*.PRO` modules (leakage + 81–100% missing), the 5 individual `*.PRO` core scores as inputs (target leakage), `degree.level` (constant), `inst_funding` (exact duplicate of `degree.method`), `int.u` (corrupted), post-enrollment university tuition/survey fields (`t.value`, `scl`, `t.cred`, `t.parents`, `t.own`, `comp.u`, `wasm.u`, `car.u`, `fefu`, `femu`, `fofu`, `fomu`), and `inst_name`/`degree` (high-cardinality post-enrollment specifics; use `degree.focus` only if pathway-conditioned). |

Stopping here after Task 5A.1 and awaiting your approval before starting preprocessing or model training in Task 5B.

