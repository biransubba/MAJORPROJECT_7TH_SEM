"""
Model training and evaluation script for Academic Performance Prediction (Task 5C).

Trains and compares 5 regression models across:
- Configuration A (11 primary pre-university features)
- Configuration B (13 pathway-conditioned features adding degree.focus, degree.method)
- 80/20 random train/test split (with 3-fold CV on training data for model selection)
- Chronological holdout split (2012-2013 train vs 2014+ test, plus 2016-2019 slice)

Saves evaluation metrics to ml-service/evaluation/academic_evaluation_results.json
and the recommended primary pipeline + metadata to ml-service/models/.
"""

from __future__ import annotations

import json
import sys
import time
import zipfile
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.dummy import DummyRegressor
from sklearn.ensemble import HistGradientBoostingRegressor, RandomForestRegressor
from sklearn.inspection import permutation_importance
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import KFold, cross_validate, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.tree import DecisionTreeRegressor

BASE_DIR = Path(__file__).resolve().parents[1]
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from preprocessing.academic_preprocessing import (
    CSV_MEMBER_PATH,
    DEFAULT_ZIP_PATH,
    HS_ACADEMIC_FEATURES,
    LEGACY_ONLY_TUITION_BRACKETS,
    MAX_BIRTHYEAR,
    MIN_BIRTHYEAR,
    MIN_HS_COHORT_YEAR,
    EXCLUDED_HS_COHORT_YEAR,
    PREPARED_DATASET_PATH,
    PRO_TARGET_COMPONENTS,
    TARGET_COLUMN,
    build_preprocessing_pipeline,
    extract_hs_cohort_year,
    get_feature_columns,
)

RANDOM_SEED = 42
EVALUATION_DIR = BASE_DIR / "evaluation"
MODELS_DIR = BASE_DIR / "models"
RESULTS_JSON_PATH = EVALUATION_DIR / "academic_evaluation_results.json"
PREDICTIONS_SAMPLE_PATH = EVALUATION_DIR / "test_predictions_sample.csv"
BEST_MODEL_PATH = MODELS_DIR / "academic_performance_model.joblib"
MODEL_METADATA_PATH = MODELS_DIR / "academic_model_metadata.json"


def compute_regression_metrics(y_true: pd.Series | np.ndarray, y_pred: np.ndarray) -> dict[str, float]:
    """Compute MAE, MSE, RMSE, and R2 score."""
    mae = float(mean_absolute_error(y_true, y_pred))
    mse = float(mean_squared_error(y_true, y_pred))
    rmse = float(np.sqrt(mse))
    r2 = float(r2_score(y_true, y_pred))
    return {
        "mae": round(mae, 4),
        "mse": round(mse, 4),
        "rmse": round(rmse, 4),
        "r2": round(r2, 4),
    }


def extract_aligned_hs_years(expected_len: int) -> pd.Series:
    """
    Derive hs_year row-aligned with prepared_academic_regression.csv from the
    original ZIP archive without modifying the prepared dataset or adding hs_year
    as a model feature.
    """
    usecols = ["code", "t.value", "birthyear"] + HS_ACADEMIC_FEATURES + PRO_TARGET_COMPONENTS
    with zipfile.ZipFile(DEFAULT_ZIP_PATH, "r") as zf:
        with zf.open(CSV_MEMBER_PATH) as fh:
            raw = pd.read_csv(fh, usecols=usecols, encoding="utf-8", low_memory=False)

    raw["_hs_year"] = extract_hs_cohort_year(raw["code"])
    mask = (
        (raw["_hs_year"] >= MIN_HS_COHORT_YEAR)
        & (raw["_hs_year"] != EXCLUDED_HS_COHORT_YEAR)
        & (~raw["t.value"].isin(LEGACY_ONLY_TUITION_BRACKETS))
    )
    sub = raw.loc[mask].copy()
    pro = sub[PRO_TARGET_COMPONENTS]
    sub = sub.loc[
        pro.notna().all(axis=1)
        & (pro % 1 == 0).all(axis=1)
        & (pro > 0).all(axis=1)
        & (pro <= 300).all(axis=1)
    ]
    by = pd.to_numeric(sub["birthyear"], errors="coerce")
    sub = sub.loc[
        by.between(MIN_BIRTHYEAR, MAX_BIRTHYEAR)
        & (sub[HS_ACADEMIC_FEATURES] >= 0).all(axis=1)
        & (sub[HS_ACADEMIC_FEATURES] <= 100).all(axis=1)
    ]

    hs_years = sub["_hs_year"].astype(int).reset_index(drop=True)
    if len(hs_years) != expected_len:
        raise ValueError(
            f"Aligned hs_year length ({len(hs_years)}) does not match prepared dataset ({expected_len})."
        )
    return hs_years


def select_tuned_hyperparameters(
    X_train: pd.DataFrame,
    y_train: pd.Series,
    include_study_choice: bool,
) -> dict[str, Any]:
    """
    Use 3-fold CV on training data only to select bounded tree/boosting
    hyperparameters and compare against baseline alternatives.
    """
    cv = KFold(n_splits=3, shuffle=True, random_state=RANDOM_SEED)
    tuning_results: dict[str, Any] = {}

    # 1. Decision Tree depth selection on training folds
    dt_candidates = [
        {"max_depth": 6, "min_samples_leaf": 50},
        {"max_depth": 10, "min_samples_leaf": 50},
        {"max_depth": 14, "min_samples_leaf": 50},
    ]
    dt_cv_records = []
    best_dt_params = dt_candidates[0]
    best_dt_rmse = float("inf")

    for params in dt_candidates:
        pipe = Pipeline(
            steps=[
                ("preprocessor", build_preprocessing_pipeline(include_study_choice=include_study_choice)),
                ("regressor", DecisionTreeRegressor(random_state=RANDOM_SEED, **params)),
            ]
        )
        scores = cross_validate(
            pipe,
            X_train,
            y_train,
            cv=cv,
            scoring={"neg_rmse": "neg_root_mean_squared_error", "r2": "r2"},
            n_jobs=-1,
        )
        mean_rmse = float(-scores["test_neg_rmse"].mean())
        mean_r2 = float(scores["test_r2"].mean())
        dt_cv_records.append({"params": params, "cv_rmse": round(mean_rmse, 4), "cv_r2": round(mean_r2, 4)})
        if mean_rmse < best_dt_rmse:
            best_dt_rmse = mean_rmse
            best_dt_params = params

    tuning_results["DecisionTreeRegressor"] = {
        "candidates": dt_cv_records,
        "selected_params": best_dt_params,
    }

    # 2. HistGradientBoostingRegressor selection on training folds
    hgb_candidates = [
        {"learning_rate": 0.05, "max_iter": 200, "max_leaf_nodes": 31, "min_samples_leaf": 50},
        {"learning_rate": 0.08, "max_iter": 250, "max_leaf_nodes": 63, "min_samples_leaf": 50},
    ]
    hgb_cv_records = []
    best_hgb_params = hgb_candidates[0]
    best_hgb_rmse = float("inf")

    for params in hgb_candidates:
        pipe = Pipeline(
            steps=[
                ("preprocessor", build_preprocessing_pipeline(include_study_choice=include_study_choice)),
                (
                    "regressor",
                    HistGradientBoostingRegressor(
                        random_state=RANDOM_SEED,
                        early_stopping=True,
                        validation_fraction=0.1,
                        n_iter_no_change=15,
                        **params,
                    ),
                ),
            ]
        )
        scores = cross_validate(
            pipe,
            X_train,
            y_train,
            cv=cv,
            scoring={"neg_rmse": "neg_root_mean_squared_error", "r2": "r2"},
            n_jobs=-1,
        )
        mean_rmse = float(-scores["test_neg_rmse"].mean())
        mean_r2 = float(scores["test_r2"].mean())
        hgb_cv_records.append({"params": params, "cv_rmse": round(mean_rmse, 4), "cv_r2": round(mean_r2, 4)})
        if mean_rmse < best_hgb_rmse:
            best_hgb_rmse = mean_rmse
            best_hgb_params = params

    tuning_results["HistGradientBoostingRegressor"] = {
        "candidates": hgb_cv_records,
        "selected_params": best_hgb_params,
    }

    return tuning_results


def build_candidate_models(tuning_results: dict[str, Any]) -> list[tuple[str, Any, dict[str, Any]]]:
    """Instantiate the 5 required regression models using training-CV-selected hyperparameters."""
    dt_params = tuning_results["DecisionTreeRegressor"]["selected_params"]
    hgb_params = tuning_results["HistGradientBoostingRegressor"]["selected_params"]
    rf_params = {
        "n_estimators": 80,
        "max_depth": 16,
        "min_samples_leaf": 25,
        "max_samples": 0.5,
        "n_jobs": -1,
    }

    return [
        ("DummyRegressor", DummyRegressor(strategy="mean"), {"strategy": "mean"}),
        ("LinearRegression", LinearRegression(), {}),
        ("DecisionTreeRegressor", DecisionTreeRegressor(random_state=RANDOM_SEED, **dt_params), dt_params),
        ("RandomForestRegressor", RandomForestRegressor(random_state=RANDOM_SEED, **rf_params), rf_params),
        (
            "HistGradientBoostingRegressor",
            HistGradientBoostingRegressor(
                random_state=RANDOM_SEED,
                early_stopping=True,
                validation_fraction=0.1,
                n_iter_no_change=15,
                **hgb_params,
            ),
            hgb_params,
        ),
    ]


def evaluate_split(
    X_train: pd.DataFrame,
    y_train: pd.Series,
    X_test: pd.DataFrame,
    y_test: pd.Series,
    include_study_choice: bool,
    run_cv: bool = True,
    extra_slices: dict[str, tuple[pd.DataFrame, pd.Series]] | None = None,
) -> tuple[dict[str, Any], dict[str, Pipeline], dict[str, np.ndarray]]:
    """Train all 5 models on X_train/y_train and evaluate on Train, CV (optional), and Test."""
    tuning_results = select_tuned_hyperparameters(X_train, y_train, include_study_choice)
    candidates = build_candidate_models(tuning_results)
    cv = KFold(n_splits=3, shuffle=True, random_state=RANDOM_SEED)

    model_reports: dict[str, Any] = {}
    fitted_pipelines: dict[str, Pipeline] = {}
    test_predictions: dict[str, np.ndarray] = {}

    for model_name, estimator, params in candidates:
        t0 = time.perf_counter()
        pipe = Pipeline(
            steps=[
                ("preprocessor", build_preprocessing_pipeline(include_study_choice=include_study_choice)),
                ("regressor", estimator),
            ]
        )

        cv_summary = None
        if run_cv:
            cv_scores = cross_validate(
                pipe,
                X_train,
                y_train,
                cv=cv,
                scoring={
                    "neg_mae": "neg_mean_absolute_error",
                    "neg_rmse": "neg_root_mean_squared_error",
                    "r2": "r2",
                },
                n_jobs=-1,
            )
            cv_summary = {
                "mae_mean": round(float(-cv_scores["test_neg_mae"].mean()), 4),
                "rmse_mean": round(float(-cv_scores["test_neg_rmse"].mean()), 4),
                "rmse_std": round(float(cv_scores["test_neg_rmse"].std()), 4),
                "r2_mean": round(float(cv_scores["test_r2"].mean()), 4),
                "r2_std": round(float(cv_scores["test_r2"].std()), 4),
            }

        pipe.fit(X_train, y_train)
        fit_seconds = round(time.perf_counter() - t0, 2)

        train_preds = pipe.predict(X_train)
        test_preds = pipe.predict(X_test)

        train_metrics = compute_regression_metrics(y_train, train_preds)
        test_metrics = compute_regression_metrics(y_test, test_preds)

        slice_metrics = {}
        if extra_slices:
            for slice_name, (X_slice, y_slice) in extra_slices.items():
                slice_preds = pipe.predict(X_slice)
                slice_metrics[slice_name] = {
                    "n_samples": int(len(X_slice)),
                    **compute_regression_metrics(y_slice, slice_preds),
                }

        model_reports[model_name] = {
            "params": params,
            "fit_and_cv_seconds": fit_seconds,
            "train": train_metrics,
            "cv_train": cv_summary,
            "test": test_metrics,
            "overfit_gap": {
                "rmse_diff_test_minus_train": round(test_metrics["rmse"] - train_metrics["rmse"], 4),
                "r2_diff_train_minus_test": round(train_metrics["r2"] - test_metrics["r2"], 4),
            },
            **({"slices": slice_metrics} if slice_metrics else {}),
        }

        fitted_pipelines[model_name] = pipe
        test_predictions[model_name] = test_preds
        print(
            f"  [{model_name:28s}] Train RMSE={train_metrics['rmse']:.3f} R2={train_metrics['r2']:.4f} | "
            f"Test RMSE={test_metrics['rmse']:.3f} R2={test_metrics['r2']:.4f} ({fit_seconds:.1f}s)"
        )

    return {"tuning": tuning_results, "models": model_reports}, fitted_pipelines, test_predictions


def compute_grouped_permutation_importance(
    pipeline: Pipeline,
    X_test: pd.DataFrame,
    y_test: pd.Series,
    sample_size: int = 25000,
) -> list[dict[str, float | str]]:
    """Compute permutation importance on a deterministic test subsample for readable feature ranking."""
    if len(X_test) > sample_size:
        X_eval = X_test.sample(n=sample_size, random_state=RANDOM_SEED)
        y_eval = y_test.loc[X_eval.index]
    else:
        X_eval = X_test
        y_eval = y_test

    perm = permutation_importance(
        pipeline,
        X_eval,
        y_eval,
        n_repeats=5,
        random_state=RANDOM_SEED,
        scoring="neg_root_mean_squared_error",
        n_jobs=-1,
    )

    rows = []
    for idx, feature in enumerate(X_eval.columns):
        rows.append(
            {
                "feature": feature,
                "importance_rmse_increase_mean": round(float(perm.importances_mean[idx]), 4),
                "importance_rmse_increase_std": round(float(perm.importances_std[idx]), 4),
            }
        )
    rows.sort(key=lambda r: r["importance_rmse_increase_mean"], reverse=True)
    return rows


def main():
    EVALUATION_DIR.mkdir(parents=True, exist_ok=True)
    MODELS_DIR.mkdir(parents=True, exist_ok=True)

    df = pd.read_csv(PREPARED_DATASET_PATH)
    hs_years = extract_aligned_hs_years(expected_len=len(df))

    y = df[TARGET_COLUMN]
    cols_a = get_feature_columns(include_study_choice=False)
    cols_b = get_feature_columns(include_study_choice=True)

    # 80/20 random train/test split (fixed seed)
    train_idx, test_idx = train_test_split(
        df.index,
        test_size=0.20,
        random_state=RANDOM_SEED,
    )

    print("=== EXPERIMENT 1: 80/20 RANDOM SPLIT — CONFIGURATION A (11 Pre-University Features) ===")
    X_a_train, X_a_test = df.loc[train_idx, cols_a], df.loc[test_idx, cols_a]
    y_train, y_test = y.loc[train_idx], y.loc[test_idx]
    rand_a_report, rand_a_pipes, rand_a_preds = evaluate_split(
        X_a_train, y_train, X_a_test, y_test, include_study_choice=False, run_cv=True
    )

    print("\n=== EXPERIMENT 2: 80/20 RANDOM SPLIT — CONFIGURATION B (13 Pathway-Conditioned Features) ===")
    X_b_train, X_b_test = df.loc[train_idx, cols_b], df.loc[test_idx, cols_b]
    rand_b_report, rand_b_pipes, rand_b_preds = evaluate_split(
        X_b_train, y_train, X_b_test, y_test, include_study_choice=True, run_cv=True
    )

    # Chronological Holdout: 2012-2013 Train vs 2014+ (excl 2015) Test, plus 2016-2019 sub-slice
    chrono_train_mask = hs_years.isin([2012, 2013])
    chrono_test_mask = hs_years >= 2014
    chrono_2016_plus_mask = hs_years >= 2016

    print("\n=== EXPERIMENT 3: CHRONOLOGICAL HOLDOUT (2012-2013 Train vs 2014+ Test) — CONFIG A ===")
    chrono_a_report, _, _ = evaluate_split(
        df.loc[chrono_train_mask, cols_a],
        y.loc[chrono_train_mask],
        df.loc[chrono_test_mask, cols_a],
        y.loc[chrono_test_mask],
        include_study_choice=False,
        run_cv=False,
        extra_slices={
            "cohorts_2016_2019": (df.loc[chrono_2016_plus_mask, cols_a], y.loc[chrono_2016_plus_mask])
        },
    )

    print("\n=== EXPERIMENT 4: CHRONOLOGICAL HOLDOUT (2012-2013 Train vs 2014+ Test) — CONFIG B ===")
    chrono_b_report, _, _ = evaluate_split(
        df.loc[chrono_train_mask, cols_b],
        y.loc[chrono_train_mask],
        df.loc[chrono_test_mask, cols_b],
        y.loc[chrono_test_mask],
        include_study_choice=True,
        run_cv=False,
        extra_slices={
            "cohorts_2016_2019": (df.loc[chrono_2016_plus_mask, cols_b], y.loc[chrono_2016_plus_mask])
        },
    )

    # Select best Configuration A model based on CV / Test generalization (HistGradientBoostingRegressor)
    best_a_name = min(
        rand_a_report["models"].keys(),
        key=lambda k: rand_a_report["models"][k]["cv_train"]["rmse_mean"],
    )
    best_b_name = min(
        rand_b_report["models"].keys(),
        key=lambda k: rand_b_report["models"][k]["cv_train"]["rmse_mean"],
    )

    print(f"\nComputing permutation importance for primary Config A ({best_a_name}) and Config B ({best_b_name})...")
    perm_a = compute_grouped_permutation_importance(rand_a_pipes[best_a_name], X_a_test, y_test)
    perm_b = compute_grouped_permutation_importance(rand_b_pipes[best_b_name], X_b_test, y_test)

    # Save recommended primary pipeline (Configuration A)
    recommended_pipeline = rand_a_pipes[best_a_name]
    joblib.dump(recommended_pipeline, BEST_MODEL_PATH, compress=3)

    # Save subsample of test predictions for plotting (Actual vs Predicted & Residuals)
    sample_positions = np.random.default_rng(RANDOM_SEED).choice(
        len(y_test), size=min(15000, len(y_test)), replace=False
    )
    preds_sample = pd.DataFrame(
        {
            "actual_pro_mean": y_test.iloc[sample_positions].to_numpy(),
            "pred_config_a": rand_a_preds[best_a_name][sample_positions],
            "pred_config_b": rand_b_preds[best_b_name][sample_positions],
        }
    )
    preds_sample.to_csv(PREDICTIONS_SAMPLE_PATH, index=False)

    evaluation_payload = {
        "dataset": {
            "path": str(PREPARED_DATASET_PATH.relative_to(BASE_DIR)),
            "rows": int(df.shape[0]),
            "columns": int(df.shape[1]),
            "target": TARGET_COLUMN,
            "target_definition": "Mean of QR.PRO, CR.PRO, CS.PRO, ENG.PRO, and WC.PRO (Modern 0-300 scale)",
        },
        "splits": {
            "random_80_20": {
                "random_seed": RANDOM_SEED,
                "train_count": int(len(train_idx)),
                "test_count": int(len(test_idx)),
            },
            "chronological_holdout": {
                "train_cohorts": [2012, 2013],
                "train_count": int(chrono_train_mask.sum()),
                "test_cohorts": [2014, 2016, 2017, 2018, 2019],
                "test_count": int(chrono_test_mask.sum()),
                "sub_slice_2016_2019_count": int(chrono_2016_plus_mask.sum()),
            },
        },
        "feature_configurations": {
            "config_a_primary": cols_a,
            "config_b_secondary": cols_b,
        },
        "experiments": {
            "random_split_config_a": rand_a_report,
            "random_split_config_b": rand_b_report,
            "chronological_config_a": chrono_a_report,
            "chronological_config_b": chrono_b_report,
        },
        "selected_models": {
            "primary_config_a": best_a_name,
            "secondary_config_b": best_b_name,
        },
        "permutation_importance": {
            "config_a_primary": perm_a,
            "config_b_secondary": perm_b,
        },
    }

    RESULTS_JSON_PATH.write_text(json.dumps(evaluation_payload, indent=2), encoding="utf-8")

    model_metadata = {
        "model_name": best_a_name,
        "artifact_file": BEST_MODEL_PATH.name,
        "configuration": "Configuration A (Primary Pre-University Model)",
        "target": TARGET_COLUMN,
        "target_definition": "Mean of QR.PRO, CR.PRO, CS.PRO, ENG.PRO, and WC.PRO (Modern 0-300 scale)",
        "features": cols_a,
        "hyperparameters": rand_a_report["models"][best_a_name]["params"],
        "training_config": {
            "split_strategy": "80/20 random train/test split",
            "random_seed": RANDOM_SEED,
            "train_rows": int(len(train_idx)),
            "test_rows": int(len(test_idx)),
            "cv_folds_on_train": 3,
        },
        "evaluation_metrics": {
            "random_split_train": rand_a_report["models"][best_a_name]["train"],
            "random_split_cv_train": rand_a_report["models"][best_a_name]["cv_train"],
            "random_split_test": rand_a_report["models"][best_a_name]["test"],
            "chronological_holdout_test": chrono_a_report["models"][best_a_name]["test"],
        },
        "limitations": [
            "Trained on Colombian ICFES Saber 11 -> Saber Pro exam records (2012-2019, excluding 2015).",
            "Not calibrated or validated for Indian board exams or Indian university grades.",
            "Target pro_mean excludes 9,606 rows with 0.0 PRO sub-scores whose exact meaning is undocumented.",
        ],
    }
    MODEL_METADATA_PATH.write_text(json.dumps(model_metadata, indent=2), encoding="utf-8")
    print(f"\nSaved evaluation results to {RESULTS_JSON_PATH}")
    print(f"Saved primary model pipeline to {BEST_MODEL_PATH}")
    print(f"Saved model metadata to {MODEL_METADATA_PATH}")


if __name__ == "__main__":
    main()
