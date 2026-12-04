import { z } from "zod";
import { isHttpsUrl, isSafeRelativePath } from "../utils/url.js";

const slug = z.string().trim().min(2).max(120).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const optionalUrl = z.string().trim().max(2000)
  .refine((value) => !value || isHttpsUrl(value), "Use an HTTPS URL without credentials.")
  .optional().default("");

export const careerApplicationSchema = z.object({
  fullName: z.string().trim().min(2).max(180),
  phone: z.string().trim().max(40).optional().default(""),
  location: z.string().trim().min(2).max(160),
  linkedinUrl: optionalUrl,
  portfolioUrl: optionalUrl,
  githubUrl: optionalUrl,
  resumeUrl: optionalUrl,
  coverLetter: z.string().trim().max(10000).optional().default(""),
  experience: z.string().trim().max(10000).optional().default(""),
  privacyNoticeVersion: z.literal("privacy-v2026-12-04"),
}).strict().superRefine((value, context) => {
  if (![value.linkedinUrl, value.portfolioUrl, value.githubUrl, value.resumeUrl].some(Boolean)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["resumeUrl"], message: "Provide at least one professional link or a resume URL." });
  }
});

export const careerPostSchema = z.object({
  slug,
  title: z.string().trim().min(2).max(180),
  department: z.string().trim().min(2).max(100),
  employmentType: z.enum(["full_time","part_time","contract","internship"]),
  workMode: z.enum(["remote","hybrid","on_site"]),
  location: z.string().trim().min(2).max(160),
  seniority: z.string().trim().min(2).max(40),
  summary: z.string().trim().min(2).max(500),
  description: z.string().trim().min(2).max(15000),
  responsibilities: z.string().trim().max(10000).optional().default(""),
  requirements: z.string().trim().max(10000).optional().default(""),
  benefits: z.string().trim().max(10000).optional().default(""),
  status: z.enum(["draft","published","closed"]),
}).strict();

export const careerDecisionSchema = z.object({
  decision: z.enum(["approved","rejected"]),
}).strict();

const releaseImageSchema = z.object({
  url: z.string().trim().min(1).max(2000)
    .refine((value) => isHttpsUrl(value) || isSafeRelativePath(value), "Use an HTTPS image URL or a safe site-relative path."),
  alt: z.string().trim().min(2).max(180),
  caption: z.string().trim().max(300).optional().default(""),
}).strict();

export const siteUpdatePostSchema = z.object({
  slug: z.string().trim().min(2).max(180).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  version: z.string().trim().min(1).max(40),
  title: z.string().trim().min(2).max(180),
  category: z.enum(["added","changed","fixed","security","announcement"]),
  summary: z.string().trim().max(500).optional().default(""),
  body: z.string().trim().min(2).max(20000),
  images: z.array(releaseImageSchema).max(8).optional().default([]),
  status: z.enum(["draft","published"]),
}).strict();
