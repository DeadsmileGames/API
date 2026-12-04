import test from "node:test";
import assert from "node:assert/strict";
import {
  careerApplicationSchema,
  careerPostSchema,
  careerDecisionSchema,
  siteUpdatePostSchema,
} from "../src/validators/careers.validators.js";

const application = {
  fullName: "Jordan Example",
  phone: "+1 555 0100",
  location: "Remote, United States",
  linkedinUrl: "https://www.linkedin.com/in/jordan-example",
  portfolioUrl: "",
  githubUrl: "",
  resumeUrl: "",
  coverLetter: "I have shipped two small games.",
  experience: "Gameplay programming and QA.",
  privacyNoticeVersion: "privacy-v2026-12-04",
};

const position = {
  slug: "gameplay-programmer",
  title: "Gameplay Programmer",
  department: "Engineering",
  employmentType: "full_time",
  workMode: "remote",
  location: "Remote",
  seniority: "Junior",
  summary: "Help build and maintain our games.",
  description: "Work with the studio on gameplay systems.",
  responsibilities: "Implement and test gameplay systems.",
  requirements: "Experience with C# or C++.",
  benefits: "Remote-first team.",
  status: "published",
};

test("career applications require the current privacy notice and a professional URL", () => {
  assert.equal(careerApplicationSchema.safeParse(application).success, true);
  assert.equal(
    careerApplicationSchema.safeParse({ ...application, linkedinUrl: "", githubUrl: "", portfolioUrl: "", resumeUrl: "" }).success,
    false,
  );
  assert.equal(
    careerApplicationSchema.safeParse({ ...application, linkedinUrl: "http://example.com" }).success,
    false,
  );
  assert.equal(
    careerApplicationSchema.safeParse({ ...application, privacyNoticeVersion: "old-version" }).success,
    false,
  );
  assert.equal(
    careerApplicationSchema.safeParse({ ...application, unexpected: "field" }).success,
    false,
  );
});

test("career job posts validate required role metadata and publication state", () => {
  assert.equal(careerPostSchema.safeParse(position).success, true);
  assert.equal(
    careerPostSchema.safeParse({ ...position, employmentType: "temporary" }).success,
    false,
  );
  assert.equal(
    careerPostSchema.safeParse({ ...position, workMode: "anywhere" }).success,
    false,
  );
  assert.equal(
    careerPostSchema.safeParse({ ...position, status: "visible" }).success,
    false,
  );
});

test("career decisions accept only approved or rejected", () => {
  assert.equal(careerDecisionSchema.safeParse({ decision: "approved" }).success, true);
  assert.equal(careerDecisionSchema.safeParse({ decision: "rejected" }).success, true);
  assert.equal(careerDecisionSchema.safeParse({ decision: "pending" }).success, false);
});

test("site updates validate release-note content and category", () => {
  const update = {
    slug: "launcher-1-0-5",
    version: "1.0.5",
    title: "Launcher 1.0.5",
    category: "fixed",
    summary: "Small improvements and fixes.",
    body: "## Fixed\n\nImproved startup reliability.",
    status: "published",
  };
  assert.equal(siteUpdatePostSchema.safeParse(update).success, true);
  assert.equal(siteUpdatePostSchema.safeParse({ ...update, category: "misc" }).success, false);
  assert.equal(siteUpdatePostSchema.safeParse({ ...update, body: "" }).success, false);
});
