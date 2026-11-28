"""Prediction service executing inference with the pre-loaded Joblib pipeline."""

from __future__ import annotations

from typing import Any

from services.academic_validation import validate_academic_payload
from services.model_loader import LoadedAcademicModel

PREDICTION_NOTE = (
    "Experimental estimate on the Colombian ICFES Saber Pro (0-300) composite scale "
    "based on historical Colombian Saber 11 exam patterns (2012-2019). "
    "Not calibrated or validated for Indian board examinations or university GPAs."
)


def predict_academic_performance(
    loaded_model: LoadedAcademicModel,
    payload: Any,
) -> dict[str, Any]:
    """
    Validate raw input JSON, execute the saved Joblib pipeline without refitting,
    and return a structured prediction payload.
    """
    input_df = validate_academic_payload(payload)
    raw_prediction = loaded_model.pipeline.predict(input_df)[0]
    predicted_score = round(float(raw_prediction), 2)

    response: dict[str, Any] = {
        "status": "ok",
        "predicted_score": predicted_score,
        "score_scale": "0-300",
        "model_name": loaded_model.model_name,
        "prediction_note": PREDICTION_NOTE,
    }
    if loaded_model.model_version is not None:
        response["model_version"] = loaded_model.model_version

    return response

