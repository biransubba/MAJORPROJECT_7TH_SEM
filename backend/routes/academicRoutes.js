import { Router } from "express";
import {
  predictAcademic,
  getAcademicProfile,
  updateAcademicProfile
} from "../controllers/academicController.js";
import { protect } from "../middleware/authMiddleware.js";

const router = Router();

// Preserved experimental ML microservice prediction (Configuration A / Saber Pro benchmark)
router.post("/predict", protect, predictAcademic);

// Indian Student Academic Profile CRUD endpoints
router.get("/profile", protect, getAcademicProfile);
router.put("/profile", protect, updateAcademicProfile);
router.post("/profile", protect, updateAcademicProfile);

export default router;
