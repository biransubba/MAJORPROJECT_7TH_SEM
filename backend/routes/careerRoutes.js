import { Router } from "express";
import {
  listCareers,
  getDomains,
  getCareerById
} from "../controllers/careerController.js";

const router = Router();

// 1. GET /api/careers (with pagination, search, domain, subdomain, status filters)
router.get("/", listCareers);

// 2. GET /api/careers/domains (MUST be registered before /:occupationId to prevent route conflict)
router.get("/domains", getDomains);

// 3. GET /api/careers/:occupationId (Complete details for single career by slug)
router.get("/:occupationId", getCareerById);

export default router;
