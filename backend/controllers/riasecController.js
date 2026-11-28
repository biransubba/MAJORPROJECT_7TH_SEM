import {
  getAssessmentById as getAssessmentByIdService,
  getAssessmentHistory as getAssessmentHistoryService,
  getOfficialQuestions,
  saveAssessmentResponses,
  startAssessment as startAssessmentService,
  submitAssessment as submitAssessmentService
} from "../services/riasecAssessmentService.js";

/**
 * GET /api/riasec/questions
 * Retrieves the official 30 Mini-IP questions and 5 answer options.
 */
export async function getQuestions(req, res, next) {
  try {
    const data = await getOfficialQuestions();
    res.status(200).json({
      status: "ok",
      total: data.total,
      answer_options: data.answer_options,
      questions: data.questions
    });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/riasec/assessments
 * Starts a new assessment or returns an active in-progress assessment.
 */
export async function startAssessment(req, res, next) {
  try {
    const assessment = await startAssessmentService(req.student._id);
    res.status(201).json({
      status: "ok",
      assessment
    });
  } catch (error) {
    next(error);
  }
}

/**
 * PUT /api/riasec/assessments/:id/responses
 * Saves one or more question responses on an active assessment.
 */
export async function saveResponses(req, res, next) {
  try {
    const incoming = req.body.responses !== undefined ? req.body.responses : req.body;
    const assessment = await saveAssessmentResponses(req.student._id, req.params.id, incoming);
    res.status(200).json({
      status: "ok",
      message: "Responses saved successfully.",
      assessment
    });
  } catch (error) {
    next(error);
  }
}

/**
 * POST /api/riasec/assessments/:id/submit
 * Validates 30 answers, submits to O*NET for scoring, and marks assessment completed.
 */
export async function submitAssessment(req, res, next) {
  try {
    const assessment = await submitAssessmentService(req.student._id, req.params.id);
    res.status(200).json({
      status: "ok",
      message: "Assessment submitted and scored successfully.",
      assessment
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/riasec/assessments/history
 * Retrieves historical assessments for the authenticated student.
 */
export async function getAssessmentHistory(req, res, next) {
  try {
    const assessments = await getAssessmentHistoryService(req.student._id);
    res.status(200).json({
      status: "ok",
      total: assessments.length,
      assessments
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/riasec/assessments/:id
 * Retrieves details of a specific assessment for the authenticated student.
 */
export async function getAssessmentById(req, res, next) {
  try {
    const assessment = await getAssessmentByIdService(req.student._id, req.params.id);
    res.status(200).json({
      status: "ok",
      assessment
    });
  } catch (error) {
    next(error);
  }
}
