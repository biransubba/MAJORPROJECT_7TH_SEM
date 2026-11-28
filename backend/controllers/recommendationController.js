import { getRecommendationsForStudent } from "../services/careerRecommendationService.js";

/**
 * POST /api/recommendations/careers
 * GET /api/recommendations/careers
 * Generates personalized career recommendations for the authenticated student.
 */
export async function getCareerRecommendations(req, res, next) {
  try {
    // 1. Verify student is authenticated
    if (!req.student || !req.student._id) {
      const error = new Error("Authentication required. Please provide a valid Bearer token.");
      error.statusCode = 401;
      return next(error);
    }

    // 2. Strict IDOR protection: prohibit requesting recommendations for another student account
    const requestedStudentId = req.body?.studentId || req.query?.studentId;
    if (requestedStudentId && requestedStudentId.toString() !== req.student._id.toString()) {
      const error = new Error("Access denied. You can only request recommendations for your own student profile.");
      error.statusCode = 403;
      return next(error);
    }

    // 3. Extract request parameters
    const targetDomain = req.body?.targetDomain !== undefined ? req.body.targetDomain : req.query?.targetDomain;
    const declaredSkills = req.body?.declaredSkills !== undefined ? req.body.declaredSkills : undefined;
    const academicPrediction = req.body?.academicPrediction || null;
    const academicProfile = req.body?.academicProfile !== undefined ? req.body.academicProfile : undefined;
    const allowIncomplete =
      req.body?.allowIncomplete === true ||
      req.query?.allowIncomplete === "true" ||
      req.query?.allowIncomplete === "1";
    const scoringMethod = req.body?.scoringMethod || req.query?.scoringMethod;

    // 4. Generate recommendations via service orchestration
    const result = await getRecommendationsForStudent(req.student._id, {
      targetDomain,
      declaredSkills,
      academicPrediction,
      academicProfile,
      allowIncomplete,
      scoringMethod
    });

    // 5. Send clean response
    res.status(200).json({
      success: true,
      status: "ok",
      data: result
    });
  } catch (error) {
    next(error);
  }
}
