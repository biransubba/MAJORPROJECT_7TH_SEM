"""
Strict input validation for POST /api/academic/predict.

Aligned directly with the fitted Configuration A ColumnTransformer:
- Core academic scores (CR.HS, MATH.HS, NS.HS, SC.HS, ENG.HS) and birthyear had 0%
  missingness in training and are strictly required and non-null.
- Pre-university demographic/survey fields (gender, int.s, comp.s, wasm.s, car.s)
  had 0.02%-2.63% missingness in training and have fitted SimpleImputers in the
  saved pipeline, so explicit null (or omitted optional survey fields) map safely
  to np.nan while invalid non-null values are strictly rejected.
"""

from __future__ import annotations

import math
from typing import Any

import numpy as np
import pandas as pd

from services.model_loader import EXPECTED_FEATURES

HS_SCORE_FIELDS = ("CR.HS", "MATH.HS", "NS.HS", "SC.HS", "ENG.HS")
REQUIRED_NON_NULL_FIELDS = (*HS_SCORE_FIELDS, "birthyear")
BINARY_SURVEY_FIELDS = ("int.s", "comp.s", "wasm.s", "car.s")
SUPPORTED_GENDERS = ("F", "M")

SCORE_MIN = 0.0
SCORE_MAX = 100.0
BIRTHYEAR_MIN = 1950
BIRTHYEAR_MAX = 2010


class InputValidationError(ValueError):
    """Raised when request JSON fails schema, range, or category validation."""

    def __init__(self, message: str, errors: dict[str, str]):
        super().__init__(message)
        self.message = message
        self.errors = errors


def _is_valid_real_number(value: Any) -> bool:
    if isinstance(value, bool):
        return False
    if not isinstance(value, (int, float)):
        return False
    return math.isfinite(float(value))


def validate_academic_payload(payload: Any) -> pd.DataFrame:
    """
    Validate incoming prediction JSON and return a single-row DataFrame
    with columns ordered identically to the saved Configuration A pipeline.
    """
    if not isinstance(payload, dict):
        raise InputValidationError(
            "Request body must be a JSON object.",
            {"body": "Expected a JSON object containing academic prediction features."},
        )

    errors: dict[str, str] = {}

    # Reject unknown keys so misspelled feature names (e.g. 'math.hs') are never ignored
    allowed_keys = set(EXPECTED_FEATURES)
    unknown_keys = sorted(str(k) for k in payload.keys() if k not in allowed_keys)
    if unknown_keys:
        errors["unexpected_fields"] = (
            f"Unsupported fields provided: {', '.join(unknown_keys)}"
        )

    cleaned: dict[str, Any] = {}

    # 1. Required non-null HS academic scores [0, 100]
    for field in HS_SCORE_FIELDS:
        if field not in payload:
            errors[field] = f"{field} is required."
            continue
        val = payload[field]
        if val is None:
            errors[field] = f"{field} cannot be null."
            continue
        if not _is_valid_real_number(val):
            errors[field] = f"{field} must be a finite number."
            continue
        numeric_val = float(val)
        if numeric_val < SCORE_MIN or numeric_val > SCORE_MAX:
            errors[field] = f"{field} must be between {int(SCORE_MIN)} and {int(SCORE_MAX)}."
            continue
        cleaned[field] = numeric_val

    # 2. Required non-null birthyear integer in [1950, 2010]
    if "birthyear" not in payload:
        errors["birthyear"] = "birthyear is required."
    else:
        by_val = payload["birthyear"]
        if by_val is None:
            errors["birthyear"] = "birthyear cannot be null."
        elif isinstance(by_val, bool) or not isinstance(by_val, int):
            if isinstance(by_val, float) and math.isfinite(by_val) and by_val.is_integer():
                by_int = int(by_val)
                if by_int < BIRTHYEAR_MIN or by_int > BIRTHYEAR_MAX:
                    errors["birthyear"] = (
                        f"birthyear must be between {BIRTHYEAR_MIN} and {BIRTHYEAR_MAX}."
                    )
                else:
                    cleaned["birthyear"] = by_int
            else:
                errors["birthyear"] = "birthyear must be an integer."
        elif by_val < BIRTHYEAR_MIN or by_val > BIRTHYEAR_MAX:
            errors["birthyear"] = (
                f"birthyear must be between {BIRTHYEAR_MIN} and {BIRTHYEAR_MAX}."
            )
        else:
            cleaned["birthyear"] = int(by_val)

    # 3. Gender: nullable (handled by fitted SimpleImputer -> 'Missing'), else strictly 'F' or 'M'
    gender_val = payload.get("gender", None)
    if gender_val is None:
        cleaned["gender"] = np.nan
    elif not isinstance(gender_val, str) or gender_val not in SUPPORTED_GENDERS:
        errors["gender"] = "gender must be 'F', 'M', or null."
    else:
        cleaned["gender"] = gender_val

    # 4. Binary pre-university survey flags: nullable (handled by fitted most_frequent imputer), else 0 or 1
    for field in BINARY_SURVEY_FIELDS:
        val = payload.get(field, None)
        if val is None:
            cleaned[field] = np.nan
        elif not _is_valid_real_number(val) or float(val) not in (0.0, 1.0):
            errors[field] = f"{field} must be 0, 1, or null."
        else:
            cleaned[field] = float(val)

    if errors:
        raise InputValidationError(
            "Validation failed for academic prediction input.",
            errors,
        )

    return pd.DataFrame([cleaned], columns=EXPECTED_FEATURES)

