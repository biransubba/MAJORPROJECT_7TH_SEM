"""
Model loading utilities for the Academic Performance Prediction service.
Loads the saved Joblib scikit-learn Pipeline and its metadata at startup
without refitting or falling back to alternative models.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import joblib
from sklearn.pipeline import Pipeline

BASE_DIR = Path(__file__).resolve().parents[1]
DEFAULT_MODEL_PATH = BASE_DIR / "models" / "academic_performance_model.joblib"
DEFAULT_METADATA_PATH = BASE_DIR / "models" / "academic_model_metadata.json"

EXPECTED_FEATURES = [
    "CR.HS",
    "MATH.HS",
    "NS.HS",
    "SC.HS",
    "ENG.HS",
    "gender",
    "birthyear",
    "int.s",
    "comp.s",
    "wasm.s",
    "car.s",
]


class ModelLoadError(RuntimeError):
    """Raised when the saved model artifact or metadata is missing or incompatible."""


@dataclass(frozen=True)
class LoadedAcademicModel:
    pipeline: Pipeline
    metadata: dict[str, Any]
    model_name: str
    feature_names: list[str]
    model_version: str | None


def load_academic_model(
    model_path: Path | str | None = None,
    metadata_path: Path | str | None = None,
) -> LoadedAcademicModel:
    """
    Load and validate the saved Joblib pipeline and metadata JSON.

    Raises ModelLoadError on missing, unreadable, or incompatible artifacts.
    """
    resolved_model_path = Path(model_path) if model_path is not None else DEFAULT_MODEL_PATH
    resolved_metadata_path = (
        Path(metadata_path) if metadata_path is not None else DEFAULT_METADATA_PATH
    )

    if not resolved_model_path.is_file():
        raise ModelLoadError(
            f"Saved academic model artifact not found: {resolved_model_path.name}"
        )

    if not resolved_metadata_path.is_file():
        raise ModelLoadError(
            f"Saved academic model metadata not found: {resolved_metadata_path.name}"
        )

    try:
        metadata = json.loads(resolved_metadata_path.read_text(encoding="utf-8"))
    except Exception as exc:
        raise ModelLoadError("Failed to parse academic model metadata JSON.") from exc

    try:
        pipeline = joblib.load(resolved_model_path)
    except Exception as exc:
        raise ModelLoadError("Failed to deserialize saved academic Joblib pipeline.") from exc

    if not isinstance(pipeline, Pipeline):
        raise ModelLoadError("Loaded artifact is not a scikit-learn Pipeline.")

    if "preprocessor" not in pipeline.named_steps or "regressor" not in pipeline.named_steps:
        raise ModelLoadError(
            "Loaded pipeline must contain both 'preprocessor' and 'regressor' steps."
        )

    preprocessor = pipeline.named_steps["preprocessor"]
    if not hasattr(preprocessor, "feature_names_in_"):
        raise ModelLoadError("Loaded preprocessor is not fitted (missing feature_names_in_).")

    feature_names = [str(col) for col in preprocessor.feature_names_in_]
    if feature_names != EXPECTED_FEATURES:
        raise ModelLoadError(
            "Loaded pipeline features do not match expected Configuration A schema."
        )

    model_name = str(metadata.get("model_name") or type(pipeline.named_steps["regressor"]).__name__)
    raw_version = metadata.get("model_version")
    model_version = str(raw_version) if raw_version is not None else None

    return LoadedAcademicModel(
        pipeline=pipeline,
        metadata=metadata,
        model_name=model_name,
        feature_names=feature_names,
        model_version=model_version,
    )

