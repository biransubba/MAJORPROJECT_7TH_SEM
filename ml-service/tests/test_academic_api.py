"""Automated tests for the Flask Academic Prediction API (Task 5D)."""

from __future__ import annotations

import json
import sys
import unittest
from pathlib import Path

ML_SERVICE_DIR = Path(__file__).resolve().parents[1]
if str(ML_SERVICE_DIR) not in sys.path:
    sys.path.insert(0, str(ML_SERVICE_DIR))

from app import create_app
from services.model_loader import ModelLoadError


def valid_payload() -> dict:
    return {
        "CR.HS": 60.0,
        "MATH.HS": 52.0,
        "NS.HS": 61.0,
        "SC.HS": 47.0,
        "ENG.HS": 64.0,
        "gender": "F",
        "birthyear": 1995,
        "int.s": 1,
        "comp.s": 1,
        "wasm.s": 1,
        "car.s": 0,
    }


class AcademicFlaskApiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.app = create_app()
        cls.client = cls.app.test_client()

    def test_health_endpoint(self):
        res = self.client.get("/health")
        self.assertEqual(res.status_code, 200)
        data = res.get_json()
        self.assertEqual(data["status"], "ok")
        self.assertTrue(data["models_loaded"])
        self.assertEqual(data["model_name"], "HistGradientBoostingRegressor")
        self.assertNotIn("C:\\", json.dumps(data))

    def test_valid_prediction(self):
        res = self.client.post("/api/academic/predict", json=valid_payload())
        self.assertEqual(res.status_code, 200)
        data = res.get_json()
        self.assertEqual(data["status"], "ok")
        self.assertIsInstance(data["predicted_score"], float)
        self.assertGreaterEqual(data["predicted_score"], 0.0)
        self.assertLessEqual(data["predicted_score"], 300.0)
        self.assertEqual(data["score_scale"], "0-300")
        self.assertEqual(data["model_name"], "HistGradientBoostingRegressor")
        self.assertIn("Colombian", data["prediction_note"])
        self.assertNotIn("probability", data)
        self.assertNotIn("confidence", data)

    def test_valid_prediction_with_nullable_pipeline_imputed_fields(self):
        payload = valid_payload()
        payload.update({"gender": None, "int.s": None, "comp.s": None, "wasm.s": None, "car.s": None})
        res = self.client.post("/api/academic/predict", json=payload)
        self.assertEqual(res.status_code, 200)
        data = res.get_json()
        self.assertEqual(data["status"], "ok")
        self.assertIsInstance(data["predicted_score"], float)

    def test_missing_required_feature(self):
        payload = valid_payload()
        del payload["MATH.HS"]
        res = self.client.post("/api/academic/predict", json=payload)
        self.assertEqual(res.status_code, 400)
        data = res.get_json()
        self.assertEqual(data["status"], "error")
        self.assertIn("MATH.HS", data["errors"])

    def test_null_required_feature(self):
        payload = valid_payload()
        payload["CR.HS"] = None
        res = self.client.post("/api/academic/predict", json=payload)
        self.assertEqual(res.status_code, 400)
        data = res.get_json()
        self.assertIn("CR.HS", data["errors"])

    def test_invalid_numeric_input(self):
        payload = valid_payload()
        payload["CR.HS"] = "sixty"
        payload["NS.HS"] = True
        payload["birthyear"] = 1995.5
        payload["int.s"] = "1"
        res = self.client.post("/api/academic/predict", json=payload)
        self.assertEqual(res.status_code, 400)
        data = res.get_json()
        self.assertIn("CR.HS", data["errors"])
        self.assertIn("NS.HS", data["errors"])
        self.assertIn("birthyear", data["errors"])
        self.assertIn("int.s", data["errors"])

    def test_out_of_range_values(self):
        payload = valid_payload()
        payload["ENG.HS"] = 105.0
        payload["SC.HS"] = -1.0
        payload["birthyear"] = 2015
        payload["car.s"] = 2
        res = self.client.post("/api/academic/predict", json=payload)
        self.assertEqual(res.status_code, 400)
        data = res.get_json()
        self.assertIn("ENG.HS", data["errors"])
        self.assertIn("SC.HS", data["errors"])
        self.assertIn("birthyear", data["errors"])
        self.assertIn("car.s", data["errors"])

    def test_invalid_categorical_value(self):
        payload = valid_payload()
        payload["gender"] = "Male"
        res = self.client.post("/api/academic/predict", json=payload)
        self.assertEqual(res.status_code, 400)
        data = res.get_json()
        self.assertIn("gender", data["errors"])

    def test_unexpected_extra_field_rejected(self):
        payload = valid_payload()
        payload["hs_year"] = 2014
        res = self.client.post("/api/academic/predict", json=payload)
        self.assertEqual(res.status_code, 400)
        data = res.get_json()
        self.assertIn("unexpected_fields", data["errors"])

    def test_invalid_json_body(self):
        res = self.client.post(
            "/api/academic/predict",
            data="{malformed-json",
            content_type="application/json",
        )
        self.assertEqual(res.status_code, 400)
        data = res.get_json()
        self.assertEqual(data["status"], "error")

    def test_non_object_json_body(self):
        res = self.client.post("/api/academic/predict", json=[1, 2, 3])
        self.assertEqual(res.status_code, 400)
        data = res.get_json()
        self.assertEqual(data["status"], "error")

    def test_missing_model_file_raises_startup_error(self):
        with self.assertRaises(ModelLoadError):
            create_app(model_path=ML_SERVICE_DIR / "models" / "does_not_exist.joblib")

    def test_unknown_route_returns_json_404(self):
        res = self.client.get("/api/does-not-exist")
        self.assertEqual(res.status_code, 404)
        data = res.get_json()
        self.assertEqual(data["status"], "error")


if __name__ == "__main__":
    unittest.main()

