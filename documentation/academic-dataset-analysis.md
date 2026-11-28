# Colombian Student Exam Records — Dataset Inspection & Validation Report

**Task:** 5A — Dataset Inspection and Validation  
**Dataset Location:** `ml-service/datasets/Colombian Student Exam Records (High school & University)-1.zip`  
**Inner Data File:** `Colombian Student Exam Records (High school & University)/HS_SCHOOL_DATA.csv`  
**Inspection Script:** `ml-service/notebooks/inspect_academic_dataset.py`

> [!NOTE]
> All findings below come directly from read-only Pandas inspection of the unmodified source archive. No records were modified or deleted, no ML models were trained, and no synthetic labels or accuracy figures are claimed.

---

## 1. Dataset Overview

| Property | Observed Value |
| :--- | :--- |
| Archive File | `Colombian Student Exam Records (High school & University)-1.zip` (`49,986,298` bytes) |
| Inner File & Format | `HS_SCHOOL_DATA.csv` (UTF-8 CSV, `435,837,804` bytes uncompressed) |
| Dimensions | `943,010` rows × `68` columns |
| Unique Record Identifier | `code` (`943,010` unique values, `0` nulls, e.g. `SABER1120072031620`, `SB11201120083097`) |
| Exact Duplicate Rows | `0` (both across all 68 columns and excluding `Unnamed: 0`) |
| Linkage Structure | Each row already pairs one student's High School (`*.HS`, Saber 11) record with their later University (`*.PRO`, Saber Pro) record (`degree.level = UNIVERSITY` for all `943,010` rows) |

### Sample Records (First 3 Rows, Selected Columns)

| `Unnamed: 0` | `CR.HS` | `MATH.HS` | `NS.HS` | `SC.HS` | `ENG.HS` | `QR.PRO` | `CR.PRO` | `CS.PRO` | `ENG.PRO` | `WC.PRO` | `gender` | `birthyear` | `degree` | `code` |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- | :--- |
| `1` | `57.32` | `58.13` | `51.92` | `55.90` | `54.57` | `12.2` | `12.2` | `11.1` | `12.8` | `9.2` | `M` | `1991` | `ECONOMY` | `SABER1120072031620` |
| `2` | `51.21` | `36.38` | `43.37` | `52.23` | `45.98` | `9.3` | `9.9` | `10.1` | `10.3` | `10.1` | `F` | `1990` | `BUSINESS ADMINISTRATION` | `SABER1120072214474` |
| `3` | `45.01` | `44.48` | `40.94` | `43.06` | `35.21` | `10.5` | `9.4` | `9.8` | `9.7` | `9.8` | `M` | `1991` | `INTERNATIONAL BUSINESS` | `SABER1120072297325` |

---

## 2. Column Descriptions & Grouping (`68` Columns)

No separate data dictionary or README accompanies the zip archive; column semantics below are inferred from standard Colombian **ICFES Saber 11 (High School)** and **ICFES Saber Pro (University)** naming conventions and observed column values.

### A. Identifiers & Index (`2` columns)
- `Unnamed: 0` (`int64`, 0% missing): Sequential R-export row index (`1` to `943,010`). Not a feature.
- `code` (`object`, 0% missing): Unique Saber 11 registration code encoding exam year (`2007`–`2019`). Identifier only; must not be used as an ML feature.

### B. High School Examination Features — ICFES Saber 11 (`5` columns)
- `CR.HS` (`float64`, 0.00% missing): Critical Reading / Language score.
- `MATH.HS` (`float64`, 0.00% missing): Mathematics score.
- `NS.HS` (`float64`, 0.00% missing): Natural Sciences score.
- `SC.HS` (`float64`, 2.23% missing — `20,993` rows): Social & Citizenship Competencies score.
- `ENG.HS` (`float64`, 0.00% missing): English score.

### C. University Core Examination Features — ICFES Saber Pro Generic Modules (`5` columns)
- `QR.PRO` (`float64`, 0.00% missing): Quantitative Reasoning (*Razonamiento Cuantitativo*).
- `CR.PRO` (`float64`, 0.00% missing): Critical Reading (*Lectura Crítica*).
- `CS.PRO` (`float64`, 0.00% missing): Citizenship Competencies (*Competencias Ciudadanas*).
- `ENG.PRO` (`float64`, 0.00% missing): English (*Inglés*).
- `WC.PRO` (`float64`, 0.00% missing): Written Communication (*Comunicación Escrita*).

### D. University Field-Specific Saber Pro Modules (`27` columns)
- `EA.PRO`, `HA.PRO`, `AD.PRO`, `IPD.PRO`, `DCS.PRO`, `MSD.PRO`, `DPLS.PRO`, `TEACH.PRO`, `EVAL.PRO`, `TRAIN.PRO`, `FEP.PRO`, `FMDT.PRO`, `OM.PRO`, `FM.PRO`, `ISP.PRO`, `RSS.PRO`, `LI.PRO`, `STSC.PRO`, `STEA.PRO`, `STPA.PRO`, `STMS.PRO`, `STCH.PRO`, `AGP.PRO`, `LP.PRO`, `HPDP.PRO`, `MISH.PRO`, `HPDPT.PRO` (`float64`).
- Each module is taken only by students in specific university majors (`81.04%` to `99.55%` missing across 25 modules; `MISH.PRO` and `HPDPT.PRO` are **100.00% missing**).

### E. Demographics & Socioeconomic / Household Survey (`17` columns)
- `gender` (`object`, 0.11% missing): `F` (`561,698`), `M` (`380,299`).
- `birthyear` (`float64`, 0.10% missing): Student birth year (contains anomalous outliers; see Section 3).
- `munres`, `depres` (`object`, 0.73% missing): Municipality (`1,403` unique) and department (`44` unique) of residence.
- High-school survey indicators (`*.s` / `*s`): `int.s` (15.45% missing), `comp.s` (14.99% missing), `wasm.s` (14.18% missing), `car.s` (14.19% missing), `fefs` (41.59% missing — father's education), `fems` (42.11% missing — mother's education).
- University survey indicators (`*.u` / `*u`): `int.u` (49.49% missing), `comp.u` (26.26% missing), `wasm.u` (26.26% missing), `car.u` (26.26% missing), `fefu` (87.64% missing), `femu` (87.42% missing), `fofu` (88.47% missing), `fomu` (88.47% missing).

### F. University Program & Tuition Variables (`12` columns)
- `t.value` (`object`, 0% missing, 12 categories): Reported university tuition bracket.
- `scl`, `t.cred`, `t.parents`, `t.own` (`int64`, 0% missing, binary `0`/`1`): Tuition funded via scholarship, credit, parents, or student's own earnings.
- `inst_name` (`object`, 0% missing, 260 unique), `degree` (`object`, 0% missing, 450 unique), `degree.level` (`object`, 0% missing, constant `"UNIVERSITY"`), `degree.method` (`object`, 0% missing, 3 values: `on-campus`, `distance learning`, `on-line`), `degree.focus` (`object`, 0% missing, 55 academic areas), `inst_funding` (`object`, 0% missing, exact duplicate of `degree.method`).

---

## 3. Data Quality Findings

### Missing Value Summary
- **Complete (0.00% missing):** `Unnamed: 0`, `CR.HS`, `MATH.HS`, `NS.HS`, `ENG.HS`, all 5 `*.PRO` core scores (`QR.PRO`, `CR.PRO`, `CS.PRO`, `ENG.PRO`, `WC.PRO`), `t.value`, `scl`, `t.cred`, `t.parents`, `t.own`, `inst_name`, `degree`, `degree.level`, `degree.method`, `degree.focus`, `inst_funding`, `code`.
- **Cohort-Specific Missingness:** `SC.HS` is missing in `20,993` rows (`2.23%`), and **all `20,993` missing rows belong to the `2015` Saber 11 cohort** (`20,993` of `20,993` rows in `2015`).
- **Moderate-to-High Missingness:** `int.s`–`car.s` (`14.18%`–`15.45%`), `comp.u`/`wasm.u`/`car.u` (`26.26%`), `fefs`/`fems` (`41.59%`–`42.11%`), `int.u` (`49.49%`), `fefu`/`femu`/`fofu`/`fomu` (`87.42%`–`88.47%`).
- **Sparse / Empty Specific `.PRO` Modules:** `81.04%`–`99.55%` missing across 25 modules; `100.00%` missing for `MISH.PRO` and `HPDPT.PRO`.

### Statistical Summaries — Core Numeric Scores (`n = 943,010`, `SC.HS` `n = 922,017`)

| Column | Mean | Std Dev | Min | 25% | 50% | 75% | Max |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `CR.HS` | `53.841` | `9.581` | `0.000` | `47.240` | `53.220` | `59.480` | `113.190` |
| `MATH.HS` | `53.728` | `11.665` | `0.000` | `46.000` | `53.000` | `60.490` | `121.490` |
| `NS.HS` | `53.195` | `10.199` | `0.000` | `46.340` | `51.940` | `59.000` | `123.000` |
| `SC.HS` | `53.090` | `9.994` | `-1.000` | `46.110` | `53.000` | `59.760` | `108.280` |
| `ENG.HS` | `53.461` | `14.113` | `-1.000` | `43.480` | `50.000` | `60.000` | `117.290` |
| `QR.PRO` | `103.211` | `72.663` | `0.000` | `10.800` | `129.000` | `163.000` | `300.000` |
| `CR.PRO` | `104.129` | `73.205` | `0.000` | `11.000` | `130.000` | `165.000` | `300.000` |
| `CS.PRO` | `99.478` | `70.791` | `0.000` | `10.700` | `121.000` | `160.000` | `300.000` |
| `ENG.PRO` | `105.699` | `74.457` | `0.000` | `11.300` | `131.000` | `165.000` | `300.000` |
| `WC.PRO` | `99.257` | `72.776` | `0.000` | `10.500` | `128.000` | `159.000` | `300.000` |

### Critical Anomalies & Scale Regimes Discovered

1. **Bimodal Scale Shift in Saber Pro (`*.PRO`) Scores:**  
   The dataset mixes two incompatible ICFES Saber Pro scoring scales:
   - **Legacy scale (`pro_mean <= 25`, `n = 329,907`, `34.98%`):** Means `10.08`–`10.74`, medians `10.2`–`10.5`, std `1.03`–`1.55` (predominantly earlier `2007`–`2011` Saber 11 cohorts who took Saber Pro before the 2016 rescaling). Within this subset, `11` rows contain anomalous mixed scores `> 25` (up to `121.0` in `QR.PRO`/`WC.PRO`).
   - **Modern `0–300` scale (`pro_mean >= 50`, `n = 613,080`, `65.01%`; `25 < pro_mean < 50`, `n = 23`):** Means `147.24`–`156.80`, medians `148.0`–`155.0`, std `31.29`–`39.54`, max `300.0`.
   - **Impact:** Computing raw averages or training models across unseparated `*.PRO` scales mixes `~10`-point and `~150`-point distributions, invalidating target labels and metrics.

2. **Saber 11 (`*.HS`) Historical Scale Shift & Sentinel `-1.0` Values:**  
   - `2007`–`2011` cohorts reach `100.49`–`123.00`; `2012`–`2019` cohorts are capped at `100.00`.
   - `28` rows in `SC.HS` and `55` rows in `ENG.HS` contain `-1.0` (invalid/sentinel missing values).

3. **Corrupted or Duplicated Categorical Columns:**  
   - `inst_funding` matches `degree.method` for **`943,010` of `943,010` rows (`100.00%`)** (`on-campus`, `distance learning`, `on-line`) — it does **not** record public vs. private institutional funding.
   - `degree.level` is constant (`"UNIVERSITY"` across all `943,010` rows) — zero variance.
   - `int.u` contains `24` mixed values combining `"Si"`/`"No"`/`"0"` with Spanish occupational labels (`"Trabajador por cuenta propia"`, etc.).
   - `fomu` (mother's occupation) contains `"Stay-at-home dad"` (`32,892` occurrences — upstream Spanish `"Hogar"` mistranslation).
   - `munres` / `depres` contain inconsistent Spanish accenting/naming (e.g., `"MEDELLÍN"` `29,271` vs. `"MEDELLIN"` `21,360`).

4. **Invalid `birthyear` Values:**  
   - `572` records have `birthyear < 1950` (down to `1.0`) and `229` records have `birthyear > 2010` (up to `2016.0`), which are chronologically impossible for university exam takers.

---

## 4. Target Variable Investigation & Leakage Analysis

### Existing Target Availability
- **No pre-existing target column** (e.g., `Low`, `Average`, `Good`, `Excellent`, GPA, or pass/fail label) exists in the dataset.
- All `943,010` rows already link High School (`*.HS`) and University (`*.PRO`) records at the individual student level (`922,017` rows = `97.77%` have all 5 `.HS` and all 5 `.PRO` core scores complete).

### Chronological Validity & Data Leakage Risks
1. **Future-to-Past / Same-Exam Leakage:**  
   - Saber Pro (`QR.PRO`, `CR.PRO`, `CS.PRO`, `ENG.PRO`, `WC.PRO`, and all `27` specific `*.PRO` modules) are taken **at the end of university**. Using any `.PRO` column (or post-enrollment tuition/university survey fields) as an input to predict another `.PRO` score or a `.HS` score constitutes severe leakage.
2. **Cohort / Scale-Regime Leakage:**  
   - Including `code` (encodes exam year `2007`–`2019`) or missingness patterns (`fefu`/`femu` missingness, `SC.HS` 2015 missingness) allows a model to infer whether a student belongs to the `~10` vs. `0–300` `.PRO` scale regime rather than learning academic performance.
3. **Preprocessing & Binning Leakage:**  
   - Computing imputation statistics, feature scalers, target encoders (`inst_name`, `degree`, `munres`), or quantile discretization boundaries on the combined train+test dataset leaks test distribution information.
4. **Domain-Alignment Caution (Indian Career Guidance Context):**  
   - This dataset reflects Colombian national exams (`Saber 11` → `Saber Pro` in universities). Predictions generalize to relative academic readiness patterns when inputs are mapped compatibly, and should not be mislabeled as Indian board marks or GPA without explicit calibration/documentation.

---

## 5. Recommended ML Problem Formulation

### Recommended Problem
- **Task:** Predict **University Core Academic Performance** (derived from the 5 Saber Pro generic modules: `QR.PRO`, `CR.PRO`, `CS.PRO`, `ENG.PRO`, `WC.PRO`) from **High School academic & pre-university background features** (`CR.HS`, `MATH.HS`, `NS.HS`, `SC.HS`, `ENG.HS`, `gender`, cleaned `birthyear`, high-school tech/household indicators `int.s`, `comp.s`, `wasm.s`, `car.s`, `fefs`, `fems`, and intended `degree.focus` / `degree.method`).
- **Classification vs. Regression Recommendation:**
  - **Primary recommendation:** **Regression** on a composite Saber Pro core score (mean of the 5 `0–300` `.PRO` core modules) **or** **Classification** into performance tiers (`Low`, `Average`, `Good`, `Excellent`) **only after** restricting to a single scoring regime (`0–300` modern scale) and **formally approving** an objective tier definition (e.g., official ICFES Saber Pro performance cutoffs or training-set-only quartiles). Do **not** invent arbitrary score cutoffs.

### Cohort Selection, Exclusions & Cleaning Strategy
1. **Restrict Target Scale Regime (or Standardize Within Cohort):**  
   - Recommended clean modeling cohort: **Modern `0–300` Saber Pro regime (`pro_mean >= 50`, `n = 613,080`)**, optionally restricted further to `2012+` Saber 11 takers (`0–100` capped `.HS` scale) or z-standardized `.HS` scores within Saber 11 year so `.HS` inputs are scale-consistent.
2. **Records & Columns to Exclude:**
   - Drop `Unnamed: 0`, `code` (identifier), `MISH.PRO`, `HPDPT.PRO` (100% missing), `degree.level` (constant), `inst_funding` (exact duplicate of `degree.method`), `int.u` (corrupted mixed values), and all 25 sparse specific `*.PRO` modules (`81%`–`99.6%` missing, and target-side leakage).
   - Exclude or replace invalid sentinel `-1.0` scores (`28` in `SC.HS`, `55` in `ENG.HS`), `11` mixed-scale rows in the legacy regime, and impossible `birthyear` outliers (`< 1950` or `> 2010`).
3. **Missing-Value Handling Strategy:**
   - Replace `-1.0` in `SC.HS` / `ENG.HS` with `NaN`.
   - For numeric `.HS` features (including `2015` `SC.HS` missingness), either drop `2015` or apply fit-on-train-only median imputation + missingness indicator (careful to avoid cohort leakage).
   - For categorical survey columns (`fefs`, `fems`, `gender`, etc.), impute `"Missing"` / `"Unknown"` cleanly inside a `scikit-learn` `Pipeline` fit strictly on training folds.
4. **Class Imbalance Consideration:**
   - If discretized using training-set quartiles, classes are balanced (`~25%` each); if using official fixed score thresholds (e.g., ICFES levels), inspect class proportions on the training split and use stratified splitting (`StratifiedKFold`) + `class_weight="balanced"` and macro-F1 evaluation if imbalanced.

---

## 6. Additional Dataset Documentation Required

Before starting Task 5B (Preprocessing & Training), confirm/obtain:
1. **Approved Target Definition:** Confirm whether the team prefers **continuous regression** (`0–300` Saber Pro composite) or **4-class classification** (`Low`, `Average`, `Good`, `Excellent`) and approve the exact threshold rule (official ICFES Saber Pro performance bands vs. training-split quartiles).
2. **Cohort Scope Decision:** Confirm restricting training to the modern `0–300` Saber Pro regime (`n = 613,080`) vs. within-year z-score normalization across all cohorts.
3. **Upstream Codebook:** Original dataset repository citation/codebook to verify exact definitions of `t.value` currency units (COP brackets) and `fefs`/`fems` category mappings for the frontend input form.
