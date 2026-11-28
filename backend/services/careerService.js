import Career, { CAREER_DOMAINS, VERIFICATION_STATUSES } from "../models/Career.js";

/**
 * Escapes special regular expression characters in user input to prevent ReDoS and regex errors.
 */
export function escapeRegex(text) {
  if (typeof text !== "string") return "";
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Validates and sanitizes query parameters for career listing, searching, and filtering.
 */
export function validateCareerQueryParams(query = {}) {
  // 1. Page validation
  let page = 1;
  if (query.page !== undefined && query.page !== "") {
    const parsedPage = Number(query.page);
    if (!Number.isInteger(parsedPage) || parsedPage < 1) {
      const err = new Error("Page must be a positive integer greater than or equal to 1.");
      err.statusCode = 400;
      throw err;
    }
    page = parsedPage;
  }

  // 2. Limit validation (Default 10, Maximum 50, Minimum 1)
  let limit = 10;
  if (query.limit !== undefined && query.limit !== "") {
    const parsedLimit = Number(query.limit);
    if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 50) {
      const err = new Error("Limit must be an integer between 1 and 50.");
      err.statusCode = 400;
      throw err;
    }
    limit = parsedLimit;
  }

  // 3. Domain validation
  let domain = null;
  if (query.domain !== undefined && query.domain !== "") {
    const candidateDomain = String(query.domain).trim();
    if (!CAREER_DOMAINS.includes(candidateDomain)) {
      const err = new Error(
        `Invalid career domain: '${candidateDomain}'. Must be one of the 11 defined CAREER_DOMAINS.`
      );
      err.statusCode = 400;
      throw err;
    }
    domain = candidateDomain;
  }

  // 4. Sub-domain validation
  let subDomain = null;
  if (query.subDomain !== undefined && query.subDomain !== "") {
    subDomain = String(query.subDomain).trim();
  }

  // 5. Verification Status validation
  let status = null;
  if (query.status !== undefined && query.status !== "") {
    const candidateStatus = String(query.status).trim();
    if (!VERIFICATION_STATUSES.includes(candidateStatus)) {
      const err = new Error(
        `Invalid verification status: '${candidateStatus}'. Must be one of: ${VERIFICATION_STATUSES.join(", ")}.`
      );
      err.statusCode = 400;
      throw err;
    }
    status = candidateStatus;
  }

  // 6. Search validation
  let search = null;
  if (query.search !== undefined && query.search !== "") {
    search = String(query.search).trim();
  }

  return { page, limit, domain, subDomain, status, search };
}

/**
 * Retrieves paginated careers with optional search, domain, subdomain, and status filters.
 */
export async function getCareers(queryParams = {}) {
  const { page, limit, domain, subDomain, status, search } = validateCareerQueryParams(queryParams);

  const filter = {};

  if (domain) {
    filter.domain = domain;
  }

  if (subDomain) {
    // Case-insensitive exact match for subdomain
    filter.subDomain = { $regex: new RegExp(`^${escapeRegex(subDomain)}$`, "i") };
  }

  if (status) {
    filter.overallVerificationStatus = status;
  }

  if (search) {
    const safeRegex = new RegExp(escapeRegex(search), "i");
    filter.$or = [
      { occupationTitle: { $regex: safeRegex } },
      { alternativeTitles: { $regex: safeRegex } },
      { subDomain: { $regex: safeRegex } }
    ];
  }

  const skip = (page - 1) * limit;

  // Stable sort by occupationTitle and occupationId
  const [careers, total] = await Promise.all([
    Career.find(filter)
      .sort({ occupationTitle: 1, occupationId: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Career.countDocuments(filter)
  ]);

  const totalPages = Math.ceil(total / limit) || (total === 0 ? 0 : 1);

  return {
    data: careers,
    pagination: {
      page,
      limit,
      total,
      totalPages
    }
  };
}

/**
 * Retrieves all 11 standardized career domains with real-time occupation counts from the database.
 */
export async function getCareerDomains() {
  const domainAgg = await Career.aggregate([
    { $group: { _id: "$domain", count: { $sum: 1 } } }
  ]);

  const countMap = new Map();
  for (const item of domainAgg) {
    countMap.set(item._id, item.count);
  }

  return CAREER_DOMAINS.map((domain) => ({
    domain,
    count: countMap.get(domain) || 0
  }));
}

/**
 * Retrieves complete details for a single career by its unique occupationId slug.
 */
export async function getCareerBySlug(occupationId) {
  if (!occupationId || typeof occupationId !== "string" || !occupationId.trim()) {
    const err = new Error("Occupation ID is required.");
    err.statusCode = 400;
    throw err;
  }

  const slug = occupationId.trim().toLowerCase();
  const career = await Career.findOne({ occupationId: slug }).lean();

  if (!career) {
    const err = new Error(`Career occupation not found: '${slug}'`);
    err.statusCode = 404;
    throw err;
  }

  return career;
}
