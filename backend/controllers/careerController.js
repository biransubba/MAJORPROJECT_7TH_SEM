import {
  getCareers as getCareersService,
  getCareerDomains as getCareerDomainsService,
  getCareerBySlug as getCareerBySlugService
} from "../services/careerService.js";

/**
 * GET /api/careers
 * Retrieves paginated careers with optional search, domain, subdomain, and status filters.
 */
export async function listCareers(req, res, next) {
  try {
    const result = await getCareersService(req.query);
    res.status(200).json({
      success: true,
      data: result.data,
      pagination: result.pagination
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/careers/domains
 * Returns all 11 standardized domains with live database counts.
 */
export async function getDomains(req, res, next) {
  try {
    const domains = await getCareerDomainsService();
    res.status(200).json({
      success: true,
      data: domains
    });
  } catch (error) {
    next(error);
  }
}

/**
 * GET /api/careers/:occupationId
 * Returns complete details for a matching occupation ID slug.
 */
export async function getCareerById(req, res, next) {
  try {
    const career = await getCareerBySlugService(req.params.occupationId);
    res.status(200).json({
      success: true,
      data: career
    });
  } catch (error) {
    next(error);
  }
}
