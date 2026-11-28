import os
import platform
from pathlib import Path
import joblib
import numpy as np
import pandas as pd
import sklearn
from flask import Flask, jsonify
from werkzeug.exceptions import HTTPException

from routes.academic_routes import academic_bp
from services.model_loader import load_academic_model


def create_app(
    model_path: Path | str | None = None,
    metadata_path: Path | str | None = None,
) -> Flask:
    """Create and configure the Flask application for the ML microservice."""
    app = Flask(__name__)

    # Load and validate the saved Joblib pipeline at startup (fails fast if missing/invalid)
    loaded_model = load_academic_model(model_path=model_path, metadata_path=metadata_path)
    app.extensions["academic_model"] = loaded_model

    app.register_blueprint(academic_bp)

    @app.get("/health")
    def health_check():
        """Return service health, runtime library versions, and model loading status."""
        model_state = app.extensions.get("academic_model")
        is_loaded = model_state is not None
        response = {
            "status": "ok",
            "service": "ai-career-recommendation-ml-service",
            "python_version": platform.python_version(),
            "libraries": {
                "pandas": pd.__version__,
                "numpy": np.__version__,
                "scikit_learn": sklearn.__version__,
                "joblib": joblib.__version__,
            },
            "models_loaded": is_loaded,
        }
        if is_loaded:
            response["model_name"] = model_state.model_name
        return jsonify(response), 200

    @app.errorhandler(HTTPException)
    def handle_http_exception(error: HTTPException):
        return (
            jsonify(
                {
                    "status": "error",
                    "message": error.name,
                }
            ),
            error.code or 500,
        )

    @app.errorhandler(Exception)
    def handle_unexpected_error(_error: Exception):
        return (
            jsonify(
                {
                    "status": "error",
                    "message": "Internal ML service error.",
                }
            ),
            500,
        )

    return app


if __name__ == "__main__":
    app = create_app()
    host = os.environ.get("ML_SERVICE_HOST", "127.0.0.1")
    port = int(os.environ.get("ML_SERVICE_PORT", "5001"))
    debug = os.environ.get("FLASK_DEBUG", "true").lower() == "true"
    app.run(host=host, port=port, debug=debug)
else:
    app = create_app()
