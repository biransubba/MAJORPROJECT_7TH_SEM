import { Router } from "express";
import {
  addDeclaredSkill,
  getDeclaredSkills,
  getProfile,
  removeDeclaredSkill,
  updateDeclaredSkills,
  updateProfile
} from "../controllers/studentController.js";
import { protect } from "../middleware/authMiddleware.js";

const router = Router();

router.use(protect);

router.get("/profile", getProfile);
router.put("/profile", updateProfile);

router.get("/declared-skills", getDeclaredSkills);
router.put("/declared-skills", updateDeclaredSkills);
router.post("/declared-skills", addDeclaredSkill);
router.delete("/declared-skills", removeDeclaredSkill);
router.delete("/declared-skills/:skill", removeDeclaredSkill);

function enforceOwnProfileAccess(req, res, next) {
  if (req.params.id && req.params.id !== req.student._id.toString()) {
    const error = new Error("Access denied. You can only access your own student profile.");
    error.statusCode = 403;
    return next(error);
  }
  return next();
}

router.get("/profile/:id", enforceOwnProfileAccess, getProfile);
router.put("/profile/:id", enforceOwnProfileAccess, updateProfile);
router.all("/:id", enforceOwnProfileAccess, (req, res, next) => {
  const error = new Error(`Route not found: ${req.method} ${req.originalUrl}`);
  error.statusCode = 404;
  next(error);
});

export default router;

