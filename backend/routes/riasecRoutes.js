import { Router } from "express";
import {
  getAssessmentById,
  getAssessmentHistory,
  getQuestions,
  saveResponses,
  startAssessment,
  submitAssessment
} from "../controllers/riasecController.js";
import { protect } from "../middleware/authMiddleware.js";

const router = Router();

// Enforce JWT authentication on all RIASEC endpoints
router.use(protect);

// Retrieve official Mini-IP questions
router.get("/questions", getQuestions);

// Start assessment or resume active in-progress assessment
router.post("/assessments", startAssessment);

// Assessment history for authenticated student (MUST precede /:id)
router.get("/assessments/history", getAssessmentHistory);

// Retrieve specific assessment by ID
router.get("/assessments/:id", getAssessmentById);

// Save question responses (single or batch)
router.put("/assessments/:id/responses", saveResponses);

// Submit assessment for official O*NET scoring
router.post("/assessments/:id/submit", submitAssessment);

export default router;
