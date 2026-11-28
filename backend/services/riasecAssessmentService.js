import mongoose from "mongoose";
import RiasecAssessment from "../models/RiasecAssessment.js";
import { getMiniIpQuestions, submitAnswersToOnet } from "./onetService.js";

function createServiceError(message, statusCode = 400, details = null) {
  const error = new Error(message);
  error.statusCode = statusCode;
  if (details) {
    error.details = details;
  }
  return error;
}

/**
 * Retrieves the 30 official Mini-IP questions and answer options.
 */
export async function getOfficialQuestions(options = {}) {
  return getMiniIpQuestions(options);
}

/**
 * Starts a new assessment or returns an existing in_progress assessment for the student.
 */
export async function startAssessment(studentId) {
  if (!studentId) {
    throw createServiceError("Student ID is required to start an assessment.", 400);
  }

  // Check for an existing in-progress session
  const existingActive = await RiasecAssessment.findOne({
    student: studentId,
    status: "in_progress"
  });

  if (existingActive) {
    return existingActive.toSummary();
  }

  const newAssessment = new RiasecAssessment({
    student: studentId,
    status: "in_progress",
    startedAt: new Date()
  });

  await newAssessment.save();
  return newAssessment.toSummary();
}

/**
 * Validates and records question responses on an active assessment.
 * Handles single answers or batches, prevents duplicates by question index,
 * and ensures answers cannot be modified once completed.
 */
export async function saveAssessmentResponses(studentId, assessmentId, incomingResponses) {
  if (!mongoose.Types.ObjectId.isValid(assessmentId)) {
    throw createServiceError("Invalid assessment identifier format.", 400);
  }

  const assessment = await RiasecAssessment.findById(assessmentId);
  if (!assessment) {
    throw createServiceError("Assessment not found.", 404);
  }

  if (assessment.student.toString() !== studentId.toString()) {
    throw createServiceError("Forbidden: You do not have permission to modify this assessment.", 403);
  }

  if (assessment.status === "completed") {
    throw createServiceError("Cannot modify a completed assessment.", 409);
  }

  if (assessment.status !== "in_progress") {
    throw createServiceError(`Cannot modify an assessment with status "${assessment.status}".`, 400);
  }

  const payload = Array.isArray(incomingResponses) ? incomingResponses : [incomingResponses];
  if (payload.length === 0 || !payload[0]) {
    throw createServiceError("At least one question response must be provided.", 400);
  }

  // Index existing responses in a Map
  const responseMap = new Map();
  for (const existing of assessment.responses) {
    responseMap.set(existing.questionIndex, {
      questionIndex: existing.questionIndex,
      questionId: existing.questionId || "",
      responseValue: existing.responseValue,
      answeredAt: existing.answeredAt
    });
  }

  // Validate and update incoming responses
  for (const item of payload) {
    if (!item || typeof item !== "object") {
      throw createServiceError("Each response item must be an object.", 400);
    }

    const qIndex = Number(item.questionIndex);
    if (!Number.isInteger(qIndex) || qIndex < 1 || qIndex > 30) {
      throw createServiceError(
        `Invalid question index "${item.questionIndex}". Must be an integer between 1 and 30.`,
        400
      );
    }

    const val = Number(item.responseValue);
    if (!Number.isInteger(val) || val < 1 || val > 5) {
      throw createServiceError(
        `Invalid response value "${item.responseValue}" for question index ${qIndex}. Must be an integer between 1 and 5.`,
        400
      );
    }

    responseMap.set(qIndex, {
      questionIndex: qIndex,
      questionId: item.questionId ? String(item.questionId).trim() : `q${qIndex}`,
      responseValue: val,
      answeredAt: new Date()
    });
  }

  // Sort responses by question index (1..30)
  const sortedResponses = Array.from(responseMap.values()).sort(
    (a, b) => a.questionIndex - b.questionIndex
  );

  assessment.responses = sortedResponses;
  await assessment.save();

  return {
    id: assessment._id.toString(),
    status: assessment.status,
    answeredCount: assessment.responses.length,
    responses: assessment.responses
  };
}

/**
 * Submits a completed 30-item assessment to O*NET for scoring and persistence.
 * If O*NET fails, the assessment status remains in_progress with responses intact.
 */
export async function submitAssessment(studentId, assessmentId, options = {}) {
  if (!mongoose.Types.ObjectId.isValid(assessmentId)) {
    throw createServiceError("Invalid assessment identifier format.", 400);
  }

  const assessment = await RiasecAssessment.findById(assessmentId);
  if (!assessment) {
    throw createServiceError("Assessment not found.", 404);
  }

  if (assessment.student.toString() !== studentId.toString()) {
    throw createServiceError("Forbidden: You do not have permission to submit this assessment.", 403);
  }

  if (assessment.status === "completed") {
    throw createServiceError("Assessment has already been completed.", 409);
  }

  if (assessment.status !== "in_progress") {
    throw createServiceError(`Cannot submit an assessment with status "${assessment.status}".`, 400);
  }

  // Validate that all 30 questions are answered
  const responses = assessment.responses || [];
  const answerMap = new Map();
  for (const r of responses) {
    answerMap.set(r.questionIndex, r.responseValue);
  }

  const missingIndices = [];
  for (let i = 1; i <= 30; i++) {
    if (!answerMap.has(i)) {
      missingIndices.push(i);
    }
  }

  if (missingIndices.length > 0) {
    throw createServiceError(
      `Cannot submit incomplete assessment. Missing responses for ${missingIndices.length} question(s): [${missingIndices.slice(0, 5).join(", ")}${missingIndices.length > 5 ? "..." : ""}].`,
      400,
      { missingIndices }
    );
  }

  // Build the 30-character answer string ordered by index 1 to 30
  let answerString = "";
  for (let i = 1; i <= 30; i++) {
    answerString += String(answerMap.get(i));
  }

  if (!/^[12345]{30}$/.test(answerString)) {
    throw createServiceError("Constructed answer string failed validation (must be 30 digits in 1-5).", 400);
  }

  // Send to official O*NET scoring endpoint
  // Note: If onetService throws an error, the assessment remains in_progress
  const onetResult = await submitAnswersToOnet(answerString, options);

  if (!onetResult || !Array.isArray(onetResult.scores) || onetResult.scores.length !== 6) {
    throw createServiceError("Invalid or incomplete scoring results returned by O*NET.", 502);
  }

  assessment.scores = onetResult.scores;
  assessment.resultMetadata = onetResult.resultMetadata;
  assessment.status = "completed";
  assessment.completedAt = new Date();

  await assessment.save();

  return assessment.toSummary();
}

/**
 * Retrieves a specific assessment by ID with student ownership enforcement.
 */
export async function getAssessmentById(studentId, assessmentId) {
  if (!mongoose.Types.ObjectId.isValid(assessmentId)) {
    throw createServiceError("Invalid assessment identifier format.", 400);
  }

  const assessment = await RiasecAssessment.findById(assessmentId);
  if (!assessment) {
    throw createServiceError("Assessment not found.", 404);
  }

  if (assessment.student.toString() !== studentId.toString()) {
    throw createServiceError("Forbidden: You do not have permission to view this assessment.", 403);
  }

  return {
    ...assessment.toSummary(),
    responses: assessment.responses
  };
}

/**
 * Retrieves assessment history for the authenticated student.
 */
export async function getAssessmentHistory(studentId) {
  if (!studentId) {
    throw createServiceError("Student ID is required.", 400);
  }

  const assessments = await RiasecAssessment.find({ student: studentId })
    .sort({ createdAt: -1 })
    .exec();

  return assessments.map((a) => a.toSummary());
}
