import { Router } from "express";
import { getCareerRecommendations } from "../controllers/recommendationController.js";
import { protect } from "../middleware/authMiddleware.js";

const router = Router();

// Enforce authentication on all recommendation endpoints
router.use(protect);

// POST /api/recommendations/careers (Primary approved endpoint)
router.post("/careers", getCareerRecommendations);

// GET /api/recommendations/careers (Convenience endpoint for simple queries)
router.get("/careers", getCareerRecommendations);

export default router;
