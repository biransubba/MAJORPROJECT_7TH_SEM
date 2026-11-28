# Final Preprocessing Validation Report

**Task:** 5B.1 — Final Preprocessing Validation  
**Reviewed Artifacts:**
- Script: `ml-service/preprocessing/academic_preprocessing.py`
- Prepared Dataset: `ml-service/datasets/prepared_academic_regression.csv`
- Metadata: `ml-service/datasets/prepared_academic_metadata.json`
- Prior Report: [academic-data-preprocessing.md](./academic-data-preprocessing.md)

> [!NOTE]
> All checks below were executed read-only against the original ZIP archive and `prepared_academic_regression.csv`. No ML models were trained, no original files were modified, and no existing Task 5B deliverables were overwritten.

---

## 1. Zero Saber Pro (`.PRO`) Scores Investigation

### Per-Module Zero Counts (`n = 287,506` Pre-Zero-Filter Cohort)
Inside the `2012+` (excluding `2015`) Modern regime after `birthyear` (`1950–2010`) and `.HS` (`[0, 100]`) validation (`n = 287,506`):

| `.PRO` Module | Zero Count | Share of `287,506` | Min Non-Zero Score | Other 4 `.PRO` Mean (When `0.0`) | `.HS` Mean (When `0.0` vs. `> 0`) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| `QR.PRO` | `50` | `0.017%` | `66` | `111.88` | `52.20` vs. `58.03` |
| `CR.PRO` | `44` | `0.015%` | `54` | `92.73` | `54.39` vs. `58.03` |
| `CS.PRO` | `200` | `0.070%` | `56` | `119.27` | `54.44` vs. `58.04` |
| `ENG.PRO` | `540` | `0.188%` | `72` | `130.14` | `52.61` vs. `58.04` |
| `WC.PRO` | `8,940` | `3.110%` | `49` | `148.61` | `56.42` vs. `58.09` |

Zero-module overlap per student row across the `287,506` records:
- `0` zero modules: `277,900` rows (`96.66%`)
- `1` zero module: `9,476` rows
- `2` zero modules: `108` rows
- `3` zero modules: `8` rows
- `4` zero modules: `12` rows
- `5` zero modules: `2` rows
- **Total rows excluded (`>= 1` zero module):** `9,606` (`3.34%`)

### Documentation Verification & Limitation
- **Does official documentation establish the meaning of `0.0`?** **No.** Neither the source ZIP archive nor any file in `ml-service/datasets/` includes an ICFES codebook or data dictionary explaining whether `0.0` denotes an absent examinee, an ungraded/blank essay (notably `WC.PRO` at `3.110%`), or a legitimate zero score.
- **Empirical Evidence vs. Documentation Gap:** Although the complete absence of scores in `[1, 48]` across all five modules and the `148.61` other-4 mean for `WC.PRO == 0` students (with `.HS` mean `56.42` vs. `58.09`) strongly indicate `0.0` functions as an ungraded/absent code rather than a continuous performance score, **this cannot be proven from dataset documentation alone**.
- **Decision Status:** The existing Task 5B filtering decision (`9,606` rows excluded, retaining `277,900` rows with all 5 `.PRO` modules in `[1, 300]`) is **preserved unchanged** and this documentation limitation is explicitly recorded. (If future domain review requires sensitivity testing on `WC.PRO == 0` rows, a sensitivity run can compare `277,900` vs. the 4-module mean on `287,506` rows without overwriting the primary dataset.)

---

## 2. Tuition Filter (`t.value`) Validation

### Why `t.value` Was Used & Empirical Comparison
In Task 5B, `~work["t.value"].isin(LEGACY_ONLY_TUITION_BRACKETS)` was included as a non-score era check before checking integer `.PRO` granularity in `[0, 300]`. Testing the `2012+` (excluding `2015`) cohort (`290,384` rows) **with vs. without** `t.value` reveals:

| Filter Pipeline (`hs_year >= 2012`, `!= 2015`) | With `t.value` Filter | Without `t.value` Filter | Difference |
| :--- | :---: | :---: | :---: |
| Initial `2012+` (excl. `2015`) rows | `290,384` | `290,384` | `0` |
| Legacy `t.value` brackets removed | `288,683` (`-1,701`) | Not applied | — |
| All 5 `.PRO` finite integers in `[0, 300]` | `288,255` | `288,255` | **`0`** |
| Rows caught *only* by `t.value` despite integer `.PRO` | — | `0` | **`0`** |
| Final clean rows (`birthyear` `1950–2010`, `.HS` `[0, 100]`, `.PRO > 0`) | **`277,900`** | **`277,900`** | **`0`** |

### Recommendation
- **More Defensible Approach:** Identify the Modern `0–300` regime using **cohort (`hs_year >= 2012, != 2015`) + score-granularity & bounds (`all 5 .PRO are integers in [1, 300]`) alone**, **without** relying on undocumented `t.value` tuition strings.
- **Why:** Every single one of the `1,701` legacy-tuition rows in `2012+` already has non-integer legacy `.PRO` scores (`0` rows depend uniquely on `t.value`), so omitting `t.value` yields the **exact same `277,900` rows** while keeping undocumented variables completely out of the preprocessing logic.
- **Note on Existing Deliverables:** Because the resulting `277,900` dataset is bit-for-bit identical (`0` row difference), `academic_preprocessing.py` and `prepared_academic_regression.csv` were **not overwritten**; removing the redundant `t.value` step can be folded cleanly into any future preprocessing revision.

---

## 3. Feature Configurations (A & B) Verification

### Verified Feature Availability & Missingness (`prepared_academic_regression.csv`, `n = 277,900`)

| Feature | Config | Dtype | Missing Count | Missing % | Unique Values |
| :--- | :---: | :--- | :---: | :---: | :---: |
| `CR.HS` | A, B | `float64` | `0` | `0.0000%` | `86` |
| `MATH.HS` | A, B | `float64` | `0` | `0.0000%` | `87` |
| `NS.HS` | A, B | `float64` | `0` | `0.0000%` | `86` |
| `SC.HS` | A, B | `float64` | `0` | `0.0000%` | `87` |
| `ENG.HS` | A, B | `float64` | `0` | `0.0000%` | `80` |
| `gender` | A, B | `object` | `58` | `0.0209%` | `2` (`F`, `M`) |
| `birthyear` | A, B | `int64` | `0` | `0.0000%` | `60` (`1950–2010`) |
| `int.s` | A, B | `float64` | `515` | `0.1853%` | `2` (`0.0`, `1.0`) |
| `comp.s` | A, B | `float64` | `7,314` | `2.6319%` | `2` (`0.0`, `1.0`) |
| `wasm.s` | A, B | `float64` | `492` | `0.1770%` | `2` (`0.0`, `1.0`) |
| `car.s` | A, B | `float64` | `496` | `0.1785%` | `2` (`0.0`, `1.0`) |
| `degree.focus` | B only | `object` | `0` | `0.0000%` | `55` |
| `degree.method` | B only | `object` | `0` | `0.0000%` | `3` |
| `pro_mean` *(Target)* | — | `float64` | `0` | `0.0000%` | `820` |

### When Each Configuration Is Appropriate
- **Configuration A (`11` features — HS Academic + Verified Demographic & Pre-University Survey):**
  - **Use when:** Predicting academic readiness for **Class 10 or Class 12 students** who have not yet selected a university specialization (`degree.focus`) or study modality (`degree.method`), or when avoiding Colombian higher-education program taxonomy in general cross-domain inference.
  - **Strength:** Strictly pre-university inputs with zero post-enrollment program dependency.
- **Configuration B (`13` features — Configuration A + `degree.focus` & `degree.method`):**
  - **Use when:** Evaluating **pathway-conditioned** university performance expectations once a student has a target discipline (`degree.focus`) and study modality (`degree.method`), or benchmarking whether intended major/modality improves predictive accuracy over Configuration A in Task 5C.
  - **Caution:** In the historical dataset, `degree.focus` and `degree.method` reflect the student's actual enrolled program at university rather than unfulfilled pre-enrollment preferences, and `55` Colombian field labels require explicit mapping before user-facing integration.

---

## 4. Final Dataset Integrity & Remaining Limitations

### Confirmed Verification Checks
- **Final Dataset Dimensions:** Confirmed `(277900, 14)` in `ml-service/datasets/prepared_academic_regression.csv`.
- **Target Calculation Confirmed:** Recomputing `(QR.PRO + CR.PRO + CS.PRO + ENG.PRO + WC.PRO) / 5.0` from the source archive and comparing against `pro_mean` in `prepared_academic_regression.csv` gave **`max_abs_diff = 0.0`**.
- **No Direct Target Leakage Confirmed:** All 5 `*.PRO` core scores, all 27 specific `*.PRO` modules, `code`, `Unnamed: 0`, `t.value`, `fefs`, `fems`, and all post-university survey/tuition variables (`scl`, `t.cred`, `t.parents`, `t.own`, `*.u`) are absent from `prepared_academic_regression.csv` and both `get_feature_columns()` configurations.

### Remaining Limitations
1. **No Official Upstream Codebook:** `0.0` `.PRO` meanings, `fefs`/`fems` parent mapping, `t.value` currency/period definitions, and exact ICFES scaling notes are unverified by an official codebook.
2. **Cohort Selection & Exclusions:** `2007`–`2011` (`>100` `.HS` ceiling / legacy `.PRO`), `2015` (`SC.HS` 100% missing), and `9,606` `.PRO == 0` rows are excluded; `2017`–`2019` cohorts represent only `759` rows before filtering (early university finishers).
3. **Cross-Region Transferability:** The dataset captures Colombian ICFES Saber 11 → Saber Pro exam records (`2012`–`2019`), so predicting for Indian students requires careful score normalization/mapping and transparent framing in the UI.
4. **Subtle Proxy Variables:** `birthyear` (without `hs_year`) spans `1950–2010`, and `degree.focus`/`degree.method` in Configuration B reflect realized university enrollment rather than purely pre-admission intent; Task 5C should compare Configuration A vs. Configuration B explicitly.

Stopping here after Task 5B.1 validation and awaiting your approval before starting Task 5C (model training).

