import bcrypt from "bcrypt";
import mongoose from "mongoose";
import Student from "../models/Student.js";
import { generateAuthToken } from "../utils/jwt.js";
import { validateLoginInput, validateRegistrationInput } from "../utils/validation.js";

const BCRYPT_SALT_ROUNDS = 10;

function ensureDatabaseConnected() {
  if (mongoose.connection.readyState !== 1) {
    const error = new Error("Database service is currently unavailable. Please try again later.");
    error.statusCode = 503;
    throw error;
  }
}

/**
 * Validates registration data, hashes the password with bcrypt, persists the student,
 * and returns a signed JWT alongside the safe profile.
 */
export async function registerStudent(payload) {
  const data = validateRegistrationInput(payload);
  ensureDatabaseConnected();

  const existingStudent = await Student.findOne({ email: data.email });
  if (existingStudent) {
    const error = new Error("An account with this email already exists.");
    error.statusCode = 409;
    error.errors = { email: "An account with this email already exists." };
    throw error;
  }

  const passwordHash = await bcrypt.hash(data.password, BCRYPT_SALT_ROUNDS);

  const student = await Student.create({
    fullName: data.fullName,
    email: data.email,
    passwordHash,
    dateOfBirth: data.dateOfBirth,
    educationLevel: data.educationLevel,
    institutionName: data.institutionName,
    courseOrStream: data.courseOrStream
  });

  const token = generateAuthToken(student._id);

  return {
    token,
    student: student.toSafeProfile()
  };
}

/**
 * Authenticates a student by email and password and returns a signed JWT + safe profile.
 */
export async function loginStudent(payload) {
  const { email, password } = validateLoginInput(payload);
  ensureDatabaseConnected();

  const student = await Student.findOne({ email }).select("+passwordHash");
  if (!student) {
    const error = new Error("Invalid email or password.");
    error.statusCode = 401;
    throw error;
  }

  const isPasswordValid = await student.comparePassword(password);
  if (!isPasswordValid) {
    const error = new Error("Invalid email or password.");
    error.statusCode = 401;
    throw error;
  }

  const token = generateAuthToken(student._id);

  return {
    token,
    student: student.toSafeProfile()
  };
}

