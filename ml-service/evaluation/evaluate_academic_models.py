"""
Generates evaluation visualizations from saved Task 5C results in
ml-service/evaluation/academic_evaluation_results.json and
ml-service/evaluation/test_predictions_sample.csv.
"""

from __future__ import annotations

import json
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

EVALUATION_DIR = Path(__file__).resolve().parent
RESULTS_JSON_PATH = EVALUATION_DIR / "academic_evaluation_results.json"
PREDICTIONS_SAMPLE_PATH = EVALUATION_DIR / "test_predictions_sample.csv"

MODEL_ORDER = [
    ("DummyRegressor", "Dummy\nBaseline"),
    ("LinearRegression", "Linear\nRegression"),
    ("DecisionTreeRegressor", "Decision\nTree"),
    ("RandomForestRegressor", "Random\nForest"),
    ("HistGradientBoostingRegressor", "HistGradient\nBoosting"),
]


def plot_model_comparison(results: dict, output_path: Path) -> None:
    models_a = results["experiments"]["random_split_config_a"]["models"]
    models_b = results["experiments"]["random_split_config_b"]["models"]

    labels = [display for _, display in MODEL_ORDER]
    rmse_a = [models_a[key]["test"]["rmse"] for key, _ in MODEL_ORDER]
    rmse_b = [models_b[key]["test"]["rmse"] for key, _ in MODEL_ORDER]
    r2_a = [models_a[key]["test"]["r2"] for key, _ in MODEL_ORDER]
    r2_b = [models_b[key]["test"]["r2"] for key, _ in MODEL_ORDER]

    x = np.arange(len(labels))
    width = 0.36

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(13, 5))

    bars_a1 = ax1.bar(x - width / 2, rmse_a, width, label="Config A (Pre-University, 11)", color="#2563eb")
    bars_b1 = ax1.bar(x + width / 2, rmse_b, width, label="Config B (+ Study Choice, 13)", color="#64748b")
    ax1.set_title("Test RMSE Comparison (Lower is Better)")
    ax1.set_ylabel("RMSE (0-300 Saber Pro scale)")
    ax1.set_xticks(x)
    ax1.set_xticklabels(labels, fontsize=9)
    ax1.grid(axis="y", linestyle="--", alpha=0.4)
    ax1.legend(fontsize=8)
    for bar in list(bars_a1) + list(bars_b1):
        h = bar.get_height()
        ax1.text(bar.get_x() + bar.get_width() / 2, h + 0.25, f"{h:.2f}", ha="center", va="bottom", fontsize=7.5)

    bars_a2 = ax2.bar(x - width / 2, r2_a, width, label="Config A (Pre-University, 11)", color="#2563eb")
    bars_b2 = ax2.bar(x + width / 2, r2_b, width, label="Config B (+ Study Choice, 13)", color="#64748b")
    ax2.set_title("Test R² Comparison (Higher is Better)")
    ax2.set_ylabel("R² Score")
    ax2.set_ylim(0, max(max(r2_a), max(r2_b)) * 1.18)
    ax2.set_xticks(x)
    ax2.set_xticklabels(labels, fontsize=9)
    ax2.grid(axis="y", linestyle="--", alpha=0.4)
    ax2.legend(fontsize=8)
    for bar in list(bars_a2) + list(bars_b2):
        h = bar.get_height()
        ax2.text(bar.get_x() + bar.get_width() / 2, h + 0.01, f"{h:.3f}", ha="center", va="bottom", fontsize=7.5)

    fig.suptitle("Academic Performance Regression — Model Comparison (80/20 Test Set)", fontsize=12, fontweight="bold")
    fig.tight_layout()
    fig.savefig(output_path, dpi=150)
    plt.close(fig)


def plot_actual_vs_predicted(preds_df: pd.DataFrame, model_name: str, output_path: Path) -> None:
    y_true = preds_df["actual_pro_mean"].to_numpy()
    y_pred = preds_df["pred_config_a"].to_numpy()

    fig, ax = plt.subplots(figsize=(7, 6))
    ax.scatter(y_true, y_pred, s=8, alpha=0.22, color="#2563eb", edgecolors="none")

    min_val = float(min(y_true.min(), y_pred.min()))
    max_val = float(max(y_true.max(), y_pred.max()))
    ax.plot([min_val, max_val], [min_val, max_val], color="#dc2626", linestyle="--", linewidth=1.5, label="Ideal Fit (y = x)")

    ax.set_title(f"Actual vs. Predicted Composite Score\nConfig A — {model_name} (n={len(preds_df):,} test sample)")
    ax.set_xlabel("Actual Saber Pro Mean (pro_mean)")
    ax.set_ylabel("Predicted Saber Pro Mean")
    ax.grid(True, linestyle="--", alpha=0.35)
    ax.legend()
    fig.tight_layout()
    fig.savefig(output_path, dpi=150)
    plt.close(fig)


def plot_residual_distribution(preds_df: pd.DataFrame, model_name: str, output_path: Path) -> None:
    residuals = (preds_df["actual_pro_mean"] - preds_df["pred_config_a"]).to_numpy()

    fig, ax = plt.subplots(figsize=(7.5, 5))
    ax.hist(residuals, bins=50, color="#3b82f6", edgecolor="#ffffff", alpha=0.85)
    ax.axvline(0.0, color="#dc2626", linestyle="--", linewidth=1.5, label="Zero Residual (0.0)")
    ax.axvline(float(residuals.mean()), color="#0f172a", linestyle=":", linewidth=1.3, label=f"Mean Residual ({residuals.mean():.2f})")

    ax.set_title(f"Test Residual Distribution (Actual - Predicted)\nConfig A — {model_name}")
    ax.set_xlabel("Residual (points on 0-300 scale)")
    ax.set_ylabel("Frequency")
    ax.grid(axis="y", linestyle="--", alpha=0.35)
    ax.legend()
    fig.tight_layout()
    fig.savefig(output_path, dpi=150)
    plt.close(fig)


def plot_feature_importance(results: dict, output_path: Path) -> None:
    imp_a = results["permutation_importance"]["config_a_primary"]
    features = [row["feature"] for row in imp_a][::-1]
    means = [row["importance_rmse_increase_mean"] for row in imp_a][::-1]
    stds = [row["importance_rmse_increase_std"] for row in imp_a][::-1]

    fig, ax = plt.subplots(figsize=(8, 5))
    ax.barh(features, means, xerr=stds, color="#2563eb", alpha=0.9, capsize=3)
    ax.set_title(
        f"Permutation Feature Importance — Config A ({results['selected_models']['primary_config_a']})"
    )
    ax.set_xlabel("Mean RMSE Increase When Feature Permuted (higher = more important)")
    ax.grid(axis="x", linestyle="--", alpha=0.35)
    fig.tight_layout()
    fig.savefig(output_path, dpi=150)
    plt.close(fig)


def main():
    results = json.loads(RESULTS_JSON_PATH.read_text(encoding="utf-8"))
    preds_df = pd.read_csv(PREDICTIONS_SAMPLE_PATH)
    primary_model = results["selected_models"]["primary_config_a"]

    plot_model_comparison(results, EVALUATION_DIR / "model_comparison.png")
    plot_actual_vs_predicted(preds_df, primary_model, EVALUATION_DIR / "actual_vs_predicted.png")
    plot_residual_distribution(preds_df, primary_model, EVALUATION_DIR / "residual_distribution.png")
    plot_feature_importance(results, EVALUATION_DIR / "feature_importance.png")
    print("Generated all 4 evaluation charts in", EVALUATION_DIR)


if __name__ == "__main__":
    main()

