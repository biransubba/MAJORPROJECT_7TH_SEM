"""Preprocessing utilities for the Academic Performance Prediction module."""

from .academic_preprocessing import (
    DEMOGRAPHIC_SURVEY_FEATURES,
    HS_ACADEMIC_FEATURES,
    PRO_TARGET_COMPONENTS,
    STUDY_CHOICE_FEATURES,
    TARGET_COLUMN,
    build_preprocessing_pipeline,
    get_feature_columns,
    run_preprocessing,
)

__all__ = [
    "HS_ACADEMIC_FEATURES",
    "DEMOGRAPHIC_SURVEY_FEATURES",
    "STUDY_CHOICE_FEATURES",
    "PRO_TARGET_COMPONENTS",
    "TARGET_COLUMN",
    "get_feature_columns",
    "build_preprocessing_pipeline",
    "run_preprocessing",
]

