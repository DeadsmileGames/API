import { z } from "zod";
import { SITE_PAGE_BY_KEY } from "../constants/sitePages.js";

export const sitePageKeySchema = z.object({
  pageKey: z.string().trim().min(2).max(40)
    .refine((value) => SITE_PAGE_BY_KEY.has(value), "Unknown site page."),
}).strict();

export const sitePageAccessSchema = z.object({
  restricted: z.boolean(),
}).strict();

export const siteReleaseVersionSchema = z.object({
  version: z.string().trim().min(1).max(40).regex(/^[A-Za-z0-9][A-Za-z0-9.+_-]{0,39}$/),
}).strict();
