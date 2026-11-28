# Academic Dataset Preprocessing Report

**Task:** 5B — Academic Dataset Preprocessing and Preparation  
**Preprocessing Script:** `ml-service/preprocessing/academic_preprocessing.py`  
**Prepared Dataset:** `ml-service/datasets/prepared_academic_regression.csv` (`277,900` rows × `14` columns)  
**Audit Metadata:** `ml-service/datasets/prepared_academic_metadata.json`  
**Source Archive (Unmodified):** `ml-service/datasets/Colombian Student Exam Records (High school & University)-1.zip` (`HS_SCHOOL_DATA.csv`, `943,010` rows × `68` columns)

> [!NOTE]
> The original ZIP archive was read directly in memory without modification. No ML models were trained, no synthetic scores or labels were invented, and all `scikit-learn` imputers, scalers, and encoders remain **unfitted** until train/test splitting in Task 5C.

---

## 1. Step-by-Step Record Filtering & Audit Counts

| Step | Criterion Applied | Rows Excluded | Rows Remaining |
| :--- | :--- | :---: | :---: |
| **0. Raw Dataset** | `HS_SCHOOL_DATA.csv` loaded directly from ZIP | — | `943,010` |
| **1. Approved HS Cohort** | Extract `hs_year` from `code`; keep `hs_year >= 2012` and `hs_year != 2015` (excludes `2007`–`2011` non-100 `.HS` ceiling and `2015` where `SC.HS` is 100% missing) | `652,626` | `290,384` |
| **2. Survey Era Filter** | Exclude legacy-only `t.value` tuition brackets (`1–3M`, `3–5M`, `>5M`) | `1,701` | `288,683` |
| **3. Structural Modern Regime** | Verify all 5 core `.PRO` scores are finite integers in `[0, 300]` (confirms modern `0–300` regime without relying solely on a composite threshold; `288,237` have `pro_mean >= 50` + `18` partial-zero modern integer rows) | `428` | `288,255` |
| **4. HS Sentinels & `birthyear`** | Convert `-1.0` in `.HS` to `NaN` (`0` rows affected in `2012+`); enforce `birthyear` in `[1950, 2010]` (`749` invalid/missing excluded); verify `.HS` in `[0, 100]` (`0` excluded) | `749` | `287,506` |
| **5. `.PRO` Zero Investigation & Filtering** | Exclude records with `0.0` in any of the 5 `.PRO` target components (proven absent/ungraded rather than valid scores; see Section 2) | `9,606` | **`277,900`** |

---

## 2. Investigation of Zero Values in `.PRO` Modules

Before filtering `.PRO` zeros, every core Saber Pro module inside the clean cohort (`n = 287,506`) was audited:

| `.PRO` Module | `0.0` Count | Minimum Non-Zero Score | Mean of Other 4 Modules When Zero |
| :--- | :---: | :---: | :---: |
| `QR.PRO` | `50` | `66` | `111.88` |
| `CR.PRO` | `44` | `54` | `92.73` |
| `CS.PRO` | `200` | `56` | `119.27` |
| `ENG.PRO` | `540` | `72` | `130.14` |
| `WC.PRO` | `8,940` | `49` | `148.61` |

- **Finding:** Across `287,506` records, **not a single student scored between `1` and `48`** on any core `.PRO` module. Students with `WC.PRO == 0` average `148.61` across their other four modules (`QR`, `CR`, `CS`, `ENG`).
- **Conclusion:** `0.0` represents an absent, unsubmitted, or ungraded module rather than a valid proficiency score on the `0–300` scale. Including `0.0` in an unweighted 5-module average would artificially depress `pro_mean` by ~`30` points. Therefore, all `9,606` rows containing any `0.0` target component were explicitly excluded before computing `pro_mean`.

---

## 3. Target Variable Definition (`pro_mean`)

- **Definition:** `pro_mean = (QR.PRO + CR.PRO + CS.PRO + ENG.PRO + WC.PRO) / 5.0`
- **Validation:** Verified all 5 components are non-null integers strictly in `[1, 300]` across all `277,900` retained records (`0` missing).
- **Prepared Target Distribution (`n = 277,900`):**
  - **Mean:** `155.5018`
  - **Std Dev:** `23.2848`
  - **Min / Max:** `77.4` / `268.8`
  - **Quartiles (25% / 50% / 75%):** `138.6` / `154.6` / `171.8`

---

## 4. Feature Groups & Missing-Value Summary (`13` Input Features)

### Group 1 — High-School Academic Features (`5` columns)
| Column | Type | Missing (`Count` / `%`) | Role & Meaning |
| :--- | :--- | :---: | :--- |
| `CR.HS` | `float64` | `0` (`0.00%`) | Saber 11 Critical Reading score (`[0, 100]`) |
| `MATH.HS` | `float64` | `0` (`0.00%`) | Saber 11 Mathematics score (`[0, 100]`) |
| `NS.HS` | `float64` | `0` (`0.00%`) | Saber 11 Natural Sciences score (`[0, 100]`) |
| `SC.HS` | `float64` | `0` (`0.00%`) | Saber 11 Social & Citizenship score (`[0, 100]`) |
| `ENG.HS` | `float64` | `0` (`0.00%`) | Saber 11 English score (`[0, 100]`) |

### Group 2 — Verified Pre-University Demographic & Survey Features (`6` columns)
| Column | Type | Missing (`Count` / `%`) | Role & Meaning |
| :--- | :--- | :---: | :--- |
| `gender` | `object` | `58` (`0.0209%`) | Student sex (`F` / `M`) |
| `birthyear` | `int64` | `0` (`0.00%`) | Birth year filtered to `[1950, 2010]` |
| `int.s` | `float64` | `515` (`0.1853%`) | Home internet access at high school (`0.0` / `1.0`) |
| `comp.s` | `float64` | `7,314` (`2.6319%`) | Home computer access at high school (`0.0` / `1.0`) |
| `wasm.s` | `float64` | `492` (`0.1770%`) | Household washing machine at high school (`0.0` / `1.0`) |
| `car.s` | `float64` | `496` (`0.1785%`) | Household car at high school (`0.0` / `1.0`) |

### Group 3 — Optional Study-Choice Features (`2` columns)
| Column | Type | Missing (`Count` / `%`) | Role & Meaning |
| :--- | :--- | :---: | :--- |
| `degree.focus` | `object` | `0` (`0.00%`) | Academic field / major area (`55` categories) |
| `degree.method` | `object` | `0` (`0.00%`) | Delivery mode (`on-campus`, `distance learning`, `on-line`) |

*(Both `include_study_choice=True` (`13` features) and `include_study_choice=False` (`11` features, pre-major HS-only baseline) are supported by `build_preprocessing_pipeline()`.)*

---

## 5. Excluded Columns (`55` Raw Columns Excluded)

| Excluded Columns | Reason for Exclusion |
| :--- | :--- |
| `Unnamed: 0`, `code` | Sequential row index and registration identifier (non-predictive; `code` leaks cohort year). |
| `QR.PRO`, `CR.PRO`, `CS.PRO`, `ENG.PRO`, `WC.PRO` | Target components used only to compute `pro_mean`; excluded from `X` to prevent target leakage. |
| `EA.PRO`–`HPDPT.PRO` (`27` columns) | University-end field-specific exam modules (target-side leakage + `81%`–`100%` missing). |
| `scl`, `t.cred`, `t.parents`, `t.own`, `comp.u`, `wasm.u`, `car.u`, `int.u`, `fefu`, `femu`, `fofu`, `fomu` | Post-enrollment university survey/tuition variables (chronological leakage + `int.u` corruption + `87–88%` missingness in `fefu`/`femu`/`fofu`/`fomu`). |
| `fefs`, `fems`, `t.value` | Undocumented semantics (`fefs`/`fems` parent mapping unverified; `t.value` currency period unverified and post-enrollment). `t.value` was used solely to identify legacy survey rows before discarding. |
| `degree.level`, `inst_funding` | `degree.level` is constant (`"UNIVERSITY"`); `inst_funding` is an exact `100%` duplicate of `degree.method`. |
| `inst_name`, `degree`, `munres`, `depres` | High-cardinality institutional/geographic fields (`260` institutions, `450` degree strings, `1,403` accented/unaccented municipalities) excluded from the primary model to avoid overfitting and post-enrollment institution leakage. |

---

## 6. Reproducible `scikit-learn` Preprocessing Pipeline (Leak-Free)

Defined in [`build_preprocessing_pipeline`](file:///c:/Users/biran/Desktop/project_7/ml-service/preprocessing/academic_preprocessing.py#L62-L96) (`ColumnTransformer`, **unfitted** until train/test split in Task 5C):

- **`hs_numeric`** (`CR.HS`, `MATH.HS`, `NS.HS`, `SC.HS`, `ENG.HS`, `birthyear`): `SimpleImputer(strategy="median")` → `StandardScaler()`
- **`hs_survey_binary`** (`int.s`, `comp.s`, `wasm.s`, `car.s`): `SimpleImputer(strategy="most_frequent")`
- **`categorical`** (`gender`, plus `degree.focus` and `degree.method` when `include_study_choice=True`): `SimpleImputer(strategy="constant", fill_value="Missing")` → `OneHotEncoder(handle_unknown="ignore", sparse_output=False)`

All transformer statistics (`median`, `mean`, `std`, `most_frequent`, and category vocabularies) will be fit strictly on `X_train` in Task 5C.

---

## 7. Final Deliverables Summary

- **Preprocessing Script:** [academic_preprocessing.py](file:///c:/Users/biran/Desktop/project_7/ml-service/preprocessing/academic_preprocessing.py) ([`__init__.py`](file:///c:/Users/biran/Desktop/project_7/ml-service/preprocessing/__init__.py))
- **Prepared Modelling Dataset:** [prepared_academic_regression.csv](file:///c:/Users/biran/Desktop/project_7/ml-service/datasets/prepared_academic_regression.csv) — **`277,900` rows × `14` columns** (`24,397,860` bytes)
- **Audit Metadata:** [prepared_academic_metadata.json](file:///c:/Users/biran/Desktop/project_7/ml-service/datasets/prepared_academic_metadata.json)
- **Documentation Report:** [academic-data-preprocessing.md](file:///c:/Users/biran/Desktop/project_7/documentation/academic-data-preprocessing.md)

Stopping here after preprocessing and awaiting your approval before starting Task 5C (model training).

