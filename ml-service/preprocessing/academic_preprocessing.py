"""
Reproducible preprocessing and feature preparation pipeline for the Colombian
Student Exam Records dataset (Task 5B).

Reads HS_SCHOOL_DATA.csv directly from the original ZIP archive without
modifying or deleting source data, validates the Modern 0-300 Saber Pro
scoring regime for 2012+ (excluding 2015) Saber 11 cohorts, cleans invalid
values, defines the regression target pro_mean, and saves the prepared dataset
along with an unfitted scikit-learn ColumnTransformer factory for leak-free
training splits in Task 5C.
"""

from __future__ import annotations

import json
import zipfile
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

BASE_DIR = Path(__file__).resolve().parents[1]
DEFAULT_ZIP_PATH = (
    BASE_DIR
    / "datasets"
    / "Colombian Student Exam Records (High school & University)-1.zip"
)
CSV_MEMBER_PATH = (
    "Colombian Student Exam Records (High school & University)/HS_SCHOOL_DATA.csv"
)
PREPARED_DATASET_PATH = BASE_DIR / "datasets" / "prepared_academic_regression.csv"
PREPARED_METADATA_PATH = BASE_DIR / "datasets" / "prepared_academic_metadata.json"

HS_ACADEMIC_FEATURES = ["CR.HS", "MATH.HS", "NS.HS", "SC.HS", "ENG.HS"]
DEMOGRAPHIC_SURVEY_FEATURES = ["gender", "birthyear", "int.s", "comp.s", "wasm.s", "car.s"]
STUDY_CHOICE_FEATURES = ["degree.focus", "degree.method"]
PRO_TARGET_COMPONENTS = ["QR.PRO", "CR.PRO", "CS.PRO", "ENG.PRO", "WC.PRO"]
TARGET_COLUMN = "pro_mean"

# Legacy-only tuition brackets identified in Task 5A.1 (0 modern-scale records observed)
LEGACY_ONLY_TUITION_BRACKETS = {
    "Between 1 million and less than 3 million",
    "Between 3 million and less than 5 million",
    "More than 5 million",
}

MIN_HS_COHORT_YEAR = 2012
EXCLUDED_HS_COHORT_YEAR = 2015
MIN_BIRTHYEAR = 1950
MAX_BIRTHYEAR = 2010


def get_feature_columns(include_study_choice: bool = True) -> list[str]:
    """Return ordered input feature names for primary or HS-only model variants."""
    cols = list(HS_ACADEMIC_FEATURES) + list(DEMOGRAPHIC_SURVEY_FEATURES)
    if include_study_choice:
        cols.extend(STUDY_CHOICE_FEATURES)
    return cols


def build_preprocessing_pipeline(include_study_choice: bool = True) -> ColumnTransformer:
    """
    Build an unfitted scikit-learn ColumnTransformer.

    Must be fit exclusively on training splits inside Task 5C to prevent
    imputation, scaling, or category-encoding leakage.
    """
    numeric_continuous = list(HS_ACADEMIC_FEATURES) + ["birthyear"]
    binary_survey = ["int.s", "comp.s", "wasm.s", "car.s"]
    categorical_cols = ["gender"] + (list(STUDY_CHOICE_FEATURES) if include_study_choice else [])

    numeric_transformer = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="median")),
            ("scaler", StandardScaler()),
        ]
    )

    binary_transformer = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="most_frequent")),
        ]
    )

    categorical_transformer = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="constant", fill_value="Missing")),
            ("encoder", OneHotEncoder(handle_unknown="ignore", sparse_output=False)),
        ]
    )

    return ColumnTransformer(
        transformers=[
            ("hs_numeric", numeric_transformer, numeric_continuous),
            ("hs_survey_binary", binary_transformer, binary_survey),
            ("categorical", categorical_transformer, categorical_cols),
        ],
        remainder="drop",
    )


def load_raw_dataset(
    zip_path: Path = DEFAULT_ZIP_PATH,
    csv_member: str = CSV_MEMBER_PATH,
) -> pd.DataFrame:
    """Load HS_SCHOOL_DATA.csv directly from the source ZIP archive."""
    if not zip_path.exists():
        raise FileNotFoundError(f"Source dataset archive not found: {zip_path}")

    with zipfile.ZipFile(zip_path, "r") as zf:
        with zf.open(csv_member) as fh:
            return pd.read_csv(fh, encoding="utf-8", low_memory=False)


def extract_hs_cohort_year(code_series: pd.Series) -> pd.Series:
    """Extract the 4-digit Saber 11 exam year from the registration code."""
    extracted = code_series.astype(str).str.extract(r"(?:SABER11|SB11)(20\d{2})")[0]
    return pd.to_numeric(extracted, errors="coerce")


def filter_approved_cohorts_and_regime(
    df: pd.DataFrame,
    audit: dict[str, Any],
) -> pd.DataFrame:
    """
    Retain 2012+ Saber 11 cohorts (excluding 2015) and verify the Modern 0-300
    Saber Pro regime using survey schema (t.value) and integer score-granularity
    evidence rather than relying solely on an arbitrary composite cutoff.
    """
    audit["raw_rows"] = int(len(df))
    audit["raw_columns"] = int(df.shape[1])

    work = df.copy()
    work["_hs_year"] = extract_hs_cohort_year(work["code"])

    # 1. Cohort scope: 2012 onwards, excluding 2015 (SC.HS 100% missing)
    cohort_mask = (work["_hs_year"] >= MIN_HS_COHORT_YEAR) & (
        work["_hs_year"] != EXCLUDED_HS_COHORT_YEAR
    )
    work = work.loc[cohort_mask].copy()
    audit["after_cohort_2012_plus_excl_2015"] = int(len(work))

    # 2. Exclude legacy-only tuition survey brackets
    non_legacy_t_mask = ~work["t.value"].isin(LEGACY_ONLY_TUITION_BRACKETS)
    excluded_legacy_t = int((~non_legacy_t_mask).sum())
    work = work.loc[non_legacy_t_mask].copy()
    audit["excluded_legacy_tuition_rows"] = excluded_legacy_t
    audit["after_tuition_era_filter"] = int(len(work))

    # 3. Verify Modern 0-300 regime via integer score granularity and [0, 300] bounds
    pro_df = work[PRO_TARGET_COMPONENTS]
    all_finite_pro = pro_df.notna().all(axis=1)
    all_int_pro = (pro_df % 1 == 0).all(axis=1)
    in_bounds_pro = (pro_df >= 0).all(axis=1) & (pro_df <= 300).all(axis=1)
    modern_struct_mask = all_finite_pro & all_int_pro & in_bounds_pro

    excluded_non_integer_pro = int((~modern_struct_mask).sum())
    work = work.loc[modern_struct_mask].copy()
    audit["excluded_non_integer_legacy_pro_rows"] = excluded_non_integer_pro
    audit["after_structural_modern_regime_filter"] = int(len(work))
    audit["modern_with_pro_mean_ge_50"] = int(
        (work[PRO_TARGET_COMPONENTS].mean(axis=1) >= 50).sum()
    )

    return work


def clean_invalid_and_sentinel_values(
    df: pd.DataFrame,
    audit: dict[str, Any],
) -> pd.DataFrame:
    """
    Convert -1.0 sentinel values in HS scores to NaN, apply birthyear bounds,
    validate HS ranges, and audit/exclude invalid zero values in PRO modules.
    """
    work = df.copy()

    # 1. Convert -1.0 sentinel values in HS scores to NaN
    sentinel_counts: dict[str, int] = {}
    for col in HS_ACADEMIC_FEATURES:
        sentinel_mask = work[col] == -1.0
        count = int(sentinel_mask.sum())
        sentinel_counts[col] = count
        if count > 0:
            work.loc[sentinel_mask, col] = np.nan
    audit["hs_sentinel_minus1_converted_to_nan"] = sentinel_counts

    # 2. Apply approved birthyear validity range (1950-2010)
    birthyear_numeric = pd.to_numeric(work["birthyear"], errors="coerce")
    valid_by_mask = birthyear_numeric.between(MIN_BIRTHYEAR, MAX_BIRTHYEAR)
    audit["excluded_invalid_or_missing_birthyear"] = int((~valid_by_mask).sum())
    work = work.loc[valid_by_mask].copy()
    work["birthyear"] = birthyear_numeric.loc[work.index].astype(int)

    # 3. Verify HS scores are finite and within [0, 100]
    hs_df = work[HS_ACADEMIC_FEATURES]
    valid_hs_mask = hs_df.notna().all(axis=1) & (hs_df >= 0).all(axis=1) & (hs_df <= 100).all(axis=1)
    audit["excluded_invalid_or_missing_hs_scores"] = int((~valid_hs_mask).sum())
    work = work.loc[valid_hs_mask].copy()
    audit["after_birthyear_and_hs_quality_filters"] = int(len(work))

    # 4. Investigate and filter 0.0 values in PRO target modules
    pro_zero_breakdown: dict[str, Any] = {}
    for col in PRO_TARGET_COMPONENTS:
        zeros = int((work[col] == 0).sum())
        nonzero_vals = work.loc[work[col] > 0, col]
        other_cols = [c for c in PRO_TARGET_COMPONENTS if c != col]
        other4_mean_when_zero = (
            round(float(work.loc[work[col] == 0, other_cols].mean().mean()), 2)
            if zeros > 0
            else None
        )
        pro_zero_breakdown[col] = {
            "zero_count": zeros,
            "min_nonzero_score": int(nonzero_vals.min()),
            "other4_mean_when_zero": other4_mean_when_zero,
        }
    audit["pro_zero_investigation"] = pro_zero_breakdown

    all_pro_positive_mask = (work[PRO_TARGET_COMPONENTS] > 0).all(axis=1)
    audit["excluded_pro_zero_ungraded_rows"] = int((~all_pro_positive_mask).sum())
    work = work.loc[all_pro_positive_mask].copy()
    audit["final_clean_rows"] = int(len(work))

    return work


def compute_target_and_select_columns(df: pd.DataFrame) -> pd.DataFrame:
    """
    Validate all five PRO target components, compute pro_mean, and return only
    approved pre-university input features plus the target column.
    """
    pro_df = df[PRO_TARGET_COMPONENTS]
    if not (pro_df.notna().all().all() and (pro_df > 0).all().all() and (pro_df <= 300).all().all()):
        raise ValueError("Target PRO component validation failed prior to pro_mean computation.")

    prepared = df[get_feature_columns(include_study_choice=True)].copy()
    prepared[TARGET_COLUMN] = pro_df.mean(axis=1).round(4)

    return prepared.reset_index(drop=True)


def build_summary_metadata(prepared: pd.DataFrame, audit: dict[str, Any]) -> dict[str, Any]:
    """Generate reproducible summary statistics for documentation and verification."""
    missing_summary = {
        col: {
            "missing_count": int(prepared[col].isna().sum()),
            "missing_pct": round(float(prepared[col].isna().mean() * 100), 4),
            "dtype": str(prepared[col].dtype),
        }
        for col in prepared.columns
    }

    target_series = prepared[TARGET_COLUMN]
    target_stats = {
        "count": int(target_series.count()),
        "mean": round(float(target_series.mean()), 4),
        "std": round(float(target_series.std()), 4),
        "min": round(float(target_series.min()), 4),
        "q25": round(float(target_series.quantile(0.25)), 4),
        "median": round(float(target_series.median()), 4),
        "q75": round(float(target_series.quantile(0.75)), 4),
        "max": round(float(target_series.max()), 4),
    }

    return {
        "audit_counts": audit,
        "final_shape": {
            "rows": int(prepared.shape[0]),
            "columns": int(prepared.shape[1]),
        },
        "feature_groups": {
            "high_school_academic": HS_ACADEMIC_FEATURES,
            "verified_demographic_and_survey": DEMOGRAPHIC_SURVEY_FEATURES,
            "optional_study_choice": STUDY_CHOICE_FEATURES,
            "target": TARGET_COLUMN,
        },
        "column_missingness": missing_summary,
        "target_distribution": target_stats,
    }


def run_preprocessing(
    zip_path: Path = DEFAULT_ZIP_PATH,
    output_csv_path: Path = PREPARED_DATASET_PATH,
    output_meta_path: Path = PREPARED_METADATA_PATH,
) -> dict[str, Any]:
    """Execute end-to-end preprocessing and save prepared CSV + metadata report."""
    audit: dict[str, Any] = {}

    raw_df = load_raw_dataset(zip_path=zip_path)
    cohort_df = filter_approved_cohorts_and_regime(raw_df, audit)
    clean_df = clean_invalid_and_sentinel_values(cohort_df, audit)
    prepared_df = compute_target_and_select_columns(clean_df)

    # Verify unfitted scikit-learn ColumnTransformer construction for both variants
    _ = build_preprocessing_pipeline(include_study_choice=True)
    _ = build_preprocessing_pipeline(include_study_choice=False)

    output_csv_path.parent.mkdir(parents=True, exist_ok=True)
    prepared_df.to_csv(output_csv_path, index=False, encoding="utf-8")

    metadata = build_summary_metadata(prepared_df, audit)
    output_meta_path.write_text(json.dumps(metadata, indent=2), encoding="utf-8")

    return metadata


if __name__ == "__main__":
    summary = run_preprocessing()
    print(json.dumps(summary, indent=2))

