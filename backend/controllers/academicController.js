import { requestAcademicPrediction } from "../services/academicPredictionService.js";
import {
  getStudentAcademicProfile,
  saveStudentAcademicProfile
} from "../services/academicProfileService.js";
import {
  validateAcademicPredictionInput,
  validateAcademicProfileInput
} from "../utils/validation.js";

/**
 * POST /api/academic/predict
 * Validates student academic inputs in Node.js and forwards them to Flask ML service.
 * Preserved for legacy test coverage and benchmark comparability.
 */
export async function predictAcademic(req, res, next) {
  try {
    const validatedFeatures = validateAcademicPredictionInput(req.body);
    const prediction = await requestAcademicPrediction(validatedFeatures);
    res.status(200).json(prediction);
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/academic/profile
 * Returns the authenticated student's own Indian Academic Profile and descriptive analysis.
 */
export async function getAcademicProfile(req, res, next) {
  try {
    if (!req.student || !req.student._id) {
      const error = new Error("Authentication required.");
      error.statusCode = 401;
      return next(error);
    }

    const result = await getStudentAcademicProfile(req.student._id);
    res.status(200).json({
      status: "ok",
      data: result
    });
  } catch (error) {
    next(error);
  }
}

/**
 * PUT /api/academic/profile
 * Updates the authenticated student's own Indian Academic Profile and returns updated analysis.
 */
export async function updateAcademicProfile(req, res, next) {
  try {
    if (!req.student || !req.student._id) {
      const error = new Error("Authentication required.");
      error.statusCode = 401;
      return next(error);
    }

    const validatedProfile = validateAcademicProfileInput(req.body);
    const result = await saveStudentAcademicProfile(req.student._id, validatedProfile);

    res.status(200).json({
      status: "ok",
      message: "Academic profile updated successfully.",
      data: result
    });
  } catch (error) {
    next(error);
  }
}
