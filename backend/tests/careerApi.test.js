import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import mongoose from "mongoose";
import config from "../config/env.js";
import Career, { CAREER_DOMAINS } from "../models/Career.js";
import { createApp } from "../server.js";

let testServer;
let BASE_URL = "";

describe("Task 7.3.3: Career Knowledge Base Read-Only REST API Test Suite", () => {
  before(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(config.mongodbUri, { serverSelectionTimeoutMS: 5000 });
    }

    // Launch Express test server on an ephemeral port
    const app = createApp();
    await new Promise((resolve) => {
      testServer = app.listen(0, () => {
        const port = testServer.address().port;
        BASE_URL = `http://127.0.0.1:${port}/api/careers`;
        resolve();
      });
    });
  });

  after(async () => {
    if (testServer) {
      await new Promise((resolve) => testServer.close(resolve));
    }
    await mongoose.disconnect();
  });

  // 1. Get careers with default pagination
  it("Scenario 1: GET /api/careers returns default pagination (page 1, limit 10, total 100)", async () => {
    const res = await fetch(BASE_URL);
    assert.equal(res.status, 200);

    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(Array.isArray(body.data), true);
    assert.equal(body.data.length, 10);
    assert.equal(body.pagination.page, 1);
    assert.equal(body.pagination.limit, 10);
    assert.equal(body.pagination.total, 100);
    assert.equal(body.pagination.totalPages, 10);
  });

  // 2. Custom pagination
  it("Scenario 2: GET /api/careers with custom page and limit parameters", async () => {
    const resPage1 = await fetch(`${BASE_URL}?page=1&limit=5`);
    assert.equal(resPage1.status, 200);
    const body1 = await resPage1.json();
    assert.equal(body1.data.length, 5);
    assert.equal(body1.pagination.page, 1);
    assert.equal(body1.pagination.limit, 5);
    assert.equal(body1.pagination.totalPages, 20);

    const resPage2 = await fetch(`${BASE_URL}?page=2&limit=5`);
    assert.equal(resPage2.status, 200);
    const body2 = await resPage2.json();
    assert.equal(body2.data.length, 5);
    assert.equal(body2.pagination.page, 2);

    // Verify page 2 has different records than page 1
    const page1Slugs = new Set(body1.data.map((c) => c.occupationId));
    const page2Slugs = new Set(body2.data.map((c) => c.occupationId));
    for (const slug of page2Slugs) {
      assert.equal(page1Slugs.has(slug), false, `Slug '${slug}' should not appear on both pages`);
    }
  });

  // 3. Search by occupation title
  it("Scenario 3: Search careers by occupation title", async () => {
    const res = await fetch(`${BASE_URL}?search=Software`);
    assert.equal(res.status, 200);

    const body = await res.json();
    assert.equal(body.success, true);
    assert.ok(body.data.length > 0);
    const foundSoftware = body.data.some((c) => c.occupationId === "software-engineer");
    assert.equal(foundSoftware, true, "Search for 'Software' must find software-engineer");
  });

  // 4. Search by alternative title
  it("Scenario 4: Search careers by alternative title", async () => {
    // 'District Magistrate' is an alternativeTitle for civil-services-ias-officer
    const res = await fetch(`${BASE_URL}?search=District%20Magistrate`);
    assert.equal(res.status, 200);

    const body = await res.json();
    assert.equal(body.success, true);
    assert.ok(body.data.length > 0);
    const foundIas = body.data.some((c) => c.occupationId === "civil-services-ias-officer");
    assert.equal(foundIas, true, "Search for 'District Magistrate' must match Civil Services Officer");
  });

  // 5. Domain filter
  it("Scenario 5: Filter careers by valid domain", async () => {
    const domainName = encodeURIComponent("Science, Technology and IT");
    const res = await fetch(`${BASE_URL}?domain=${domainName}`);
    assert.equal(res.status, 200);

    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.pagination.total, 10, "Science & IT domain must have exactly 10 occupations");
    for (const c of body.data) {
      assert.equal(c.domain, "Science, Technology and IT");
    }
  });

  // 6. Sub-domain filter
  it("Scenario 6: Filter careers by sub-domain", async () => {
    const subDomainName = encodeURIComponent("Software Development & Architecture");
    const res = await fetch(`${BASE_URL}?subDomain=${subDomainName}`);
    assert.equal(res.status, 200);

    const body = await res.json();
    assert.equal(body.success, true);
    assert.ok(body.data.length > 0);
    for (const c of body.data) {
      assert.equal(c.subDomain.toLowerCase(), "software development & architecture");
    }
  });

  // 7. Verification status filter
  it("Scenario 7: Filter careers by verification status", async () => {
    const res = await fetch(`${BASE_URL}?status=pending_review`);
    assert.equal(res.status, 200);

    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.pagination.total, 8, "Must return exactly 8 pending_review occupations");
    for (const c of body.data) {
      assert.equal(c.overallVerificationStatus, "pending_review");
    }
  });

  // 8. Combined filters
  it("Scenario 8: Filter careers by combined domain and status filters", async () => {
    const domainName = encodeURIComponent("Science, Technology and IT");
    // 10 in Science/IT: 8 verified, 2 pending review
    const res = await fetch(`${BASE_URL}?domain=${domainName}&status=verified`);
    assert.equal(res.status, 200);

    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.pagination.total, 8, "Science & IT verified must equal 8");
    for (const c of body.data) {
      assert.equal(c.domain, "Science, Technology and IT");
      assert.equal(c.overallVerificationStatus, "verified");
    }
  });

  // 9. Get career by valid occupationId
  it("Scenario 9: GET /api/careers/:occupationId returns complete career details", async () => {
    const res = await fetch(`${BASE_URL}/software-engineer`);
    assert.equal(res.status, 200);

    const body = await res.json();
    assert.equal(body.success, true);
    const career = body.data;
    assert.equal(career.occupationId, "software-engineer");
    assert.equal(career.occupationTitle, "Software Engineer / Developer");
    assert.equal(career.domain, "Science, Technology and IT");
    assert.equal(career.indianClassification.ncoCode, "2512.0201");
    assert.equal(career.riasec.onetSocCode, "15-1252.00");
    assert.equal(career.riasec.riasecCode, "IC");

    // Tiered pathways presence
    assert.ok(career.educationPathways.class10.streamChoices.length > 0);
    assert.ok(career.educationPathways.class12.entranceExaminations.length > 0);
    assert.ok(career.educationPathways.college.relevantDegrees.length > 0);

    // Skills & Knowledge presence
    assert.ok(career.skillsAndKnowledge.technicalSkills.length > 0);
    assert.ok(career.skillsAndKnowledge.softSkills.length > 0);
    assert.ok(career.skillsAndKnowledge.toolsAndTechnology.length > 0);

    // Career info & progression
    assert.ok(career.careerInfo.typicalResponsibilities.length > 0);
    assert.ok(career.careerInfo.progressionPaths.length > 0);
    assert.ok(career.sources.length >= 2);
  });

  // 10. Career not found — 404
  it("Scenario 10: GET /api/careers/:occupationId returns 404 when not found", async () => {
    const res = await fetch(`${BASE_URL}/nonexistent-career-slug-999`);
    assert.equal(res.status, 404);

    const body = await res.json();
    assert.equal(body.success, false);
    assert.ok(body.message.includes("Career occupation not found"));
  });

  // 11. Invalid page/limit
  it("Scenario 11: Invalid page and limit parameters return 400 Bad Request", async () => {
    const resNegativePage = await fetch(`${BASE_URL}?page=-1`);
    assert.equal(resNegativePage.status, 400);
    const bodyNegPage = await resNegativePage.json();
    assert.equal(bodyNegPage.success, false);
    assert.ok(bodyNegPage.message.includes("Page must be a positive integer"));

    const resZeroPage = await fetch(`${BASE_URL}?page=0`);
    assert.equal(resZeroPage.status, 400);

    const resNonNumericPage = await fetch(`${BASE_URL}?page=abc`);
    assert.equal(resNonNumericPage.status, 400);

    const resExceededLimit = await fetch(`${BASE_URL}?limit=51`);
    assert.equal(resExceededLimit.status, 400);
    const bodyExLimit = await resExceededLimit.json();
    assert.equal(bodyExLimit.success, false);
    assert.ok(bodyExLimit.message.includes("Limit must be an integer between 1 and 50"));

    const resZeroLimit = await fetch(`${BASE_URL}?limit=0`);
    assert.equal(resZeroLimit.status, 400);
  });

  // 12. Invalid domain
  it("Scenario 12: Invalid domain parameter returns 400 Bad Request", async () => {
    const res = await fetch(`${BASE_URL}?domain=Fictional%20Magic%20Domain`);
    assert.equal(res.status, 400);

    const body = await res.json();
    assert.equal(body.success, false);
    assert.ok(body.message.includes("Invalid career domain"));
  });

  // 13. Invalid verification status
  it("Scenario 13: Invalid verification status returns 400 Bad Request", async () => {
    const res = await fetch(`${BASE_URL}?status=invalid_status_xyz`);
    assert.equal(res.status, 400);

    const body = await res.json();
    assert.equal(body.success, false);
    assert.ok(body.message.includes("Invalid verification status"));
  });

  // 14. Empty search results
  it("Scenario 14: Search with no matching occupations returns empty array and total 0", async () => {
    const res = await fetch(`${BASE_URL}?search=XyZ999UnmatchedSearchTermNeverFound`);
    assert.equal(res.status, 200);

    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.data.length, 0);
    assert.equal(body.pagination.total, 0);
    assert.equal(body.pagination.totalPages, 0);
  });

  // 15. GET /api/careers/domains and route ordering
  it("Scenario 15: GET /api/careers/domains returns all 11 domains with live counts and is not eclipsed by :occupationId", async () => {
    const res = await fetch(`${BASE_URL}/domains`);
    assert.equal(res.status, 200);

    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(Array.isArray(body.data), true);
    assert.equal(body.data.length, 11);

    let totalOccupations = 0;
    for (const item of body.data) {
      assert.ok(CAREER_DOMAINS.includes(item.domain));
      assert.ok(typeof item.count === "number");
      totalOccupations += item.count;
      if (item.domain === "Science, Technology and IT") {
        assert.equal(item.count, 10);
      } else {
        assert.equal(item.count, 9);
      }
    }
    assert.equal(totalOccupations, 100);
  });

  // 16. Database error handling
  it("Scenario 16: Database unexpected error is captured cleanly by controller and error handler", async () => {
    // Temporarily stub Career.find to throw an unexpected error
    const originalFind = Career.find;
    Career.find = () => {
      throw new Error("Simulated database failure during query execution");
    };

    try {
      const res = await fetch(BASE_URL);
      assert.equal(res.status, 500);

      const body = await res.json();
      assert.equal(body.success, false);
      assert.equal(body.status, "error");
      assert.ok(body.message);
    } finally {
      // Restore original Career.find
      Career.find = originalFind;
    }
  });
});
