"""Academic Performance Prediction HTTP route blueprint."""

from __future__ import annotations

from flask import Blueprint, current_app, jsonify, request
from werkzeug.exceptions import BadRequest, UnsupportedMediaType

from services.academic_prediction_service import predict_academic_performance
from services.academic_validation import InputValidationError

academic_bp = Blueprint("academic", __name__, url_prefix="/api/academic")


@academic_bp.post("/predict")
def predict_academic():
    """Handle POST /api/academic/predict using the pre-loaded Joblib pipeline."""
    loaded_model = current_app.extensions.get("academic_model")
    if loaded_model is None:
        return (
            jsonify(
                {
                    "status": "error",
                    "message": "Academic prediction model is not loaded.",
                }
            ),
            503,
        )

    try:
        payload = request.get_json(force=False, silent=False)
    except (BadRequest, UnsupportedMediaType):
        return (
            jsonify(
                {
                    "status": "error",
                    "message": "Invalid or malformed JSON request body.",
                }
            ),
            400,
        )

    try:
        result = predict_academic_performance(loaded_model, payload)
        return jsonify(result), 200
    except InputValidationError as exc:
        return (
            jsonify(
                {
                    "status": "error",
                    "message": exc.message,
                    "errors": exc.errors,
                }
            ),
            400,
        )

