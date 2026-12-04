import { env } from "../config/env.js";
import { query } from "../config/database.js";
import { SITE_PAGE_BY_KEY } from "../constants/sitePages.js";
import { sendError, sendSuccess } from "../utils/apiResponse.js";
import { AppError } from "../utils/AppError.js";
import { asyncHandler } from "../utils/asyncHandler.js";

function requestOrigin(req) {
  const origin = req.get("origin");
  if (origin) return origin;
  try {
    return req.get("referer") ? new URL(req.get("referer")).origin : null;
  } catch {
    return null;
  }
}

export function isWebsiteRequest(req) {
  const origin = requestOrigin(req);
  return Boolean(origin && env.frontendOrigins.includes(origin));
}

async function isVerifiedAdmin(req) {
  const userId = req.session?.userId;
  if (!userId) return false;
  const { rows } = await query(
    "SELECT role, email_verified_at FROM users WHERE id = $1 LIMIT 1",
    [userId],
  );
  return rows[0]?.role === "admin" && Boolean(rows[0]?.email_verified_at);
}

async function isRestricted(pageKey) {
  const { rows } = await query(
    "SELECT restricted FROM site_page_access WHERE page_key = $1 LIMIT 1",
    [pageKey],
  );
  if (!rows[0]) throw new AppError(404, "NOT_FOUND");
  return rows[0].restricted === true;
}

export async function getPageAccessStatus(req, pageKey) {
  if (!SITE_PAGE_BY_KEY.has(pageKey)) throw new AppError(404, "NOT_FOUND");
  if (!isWebsiteRequest(req)) return { pageKey, restricted: false, allowed: true };
  const restricted = await isRestricted(pageKey);
  const admin = restricted ? await isVerifiedAdmin(req) : false;
  return { pageKey, restricted, allowed: !restricted || admin };
}

export function requirePageAccess(pageKey) {
  if (!SITE_PAGE_BY_KEY.has(pageKey)) throw new Error(`Unknown site page key: ${pageKey}`);
  return asyncHandler(async (req, res, next) => {
    if (!isWebsiteRequest(req)) return next();
    const status = await getPageAccessStatus(req, pageKey);
    if (!status.allowed) return sendError(res, 404, "PAGE_UNAVAILABLE");
    return next();
  });
}

export async function getRestrictedSearchTypes(req) {
  if (!isWebsiteRequest(req)) return [];
  const restricted = await query(
    "SELECT page_key FROM site_page_access WHERE restricted = true",
  );
  if (!restricted.rows.length || await isVerifiedAdmin(req)) return [];
  const contentTypes = new Set();
  for (const row of restricted.rows) {
    if (row.page_key === "games") contentTypes.add("game");
    if (row.page_key === "newswire") contentTypes.add("news");
    if (row.page_key === "videos") contentTypes.add("video");
  }
  return [...contentTypes];
}

export const publicPageAccess = asyncHandler(async (req, res) => {
  const status = await getPageAccessStatus(req, req.params.pageKey);
  sendSuccess(res, status);
});

export const adminListPageAccess = asyncHandler(async (_req, res) => {
  const { rows } = await query(
    `SELECT page_key AS key, label, path_pattern AS "pathPattern", restricted,
            updated_at AS "updatedAt"
       FROM site_page_access
      ORDER BY lower(label), page_key`,
  );
  sendSuccess(res, rows);
});

export const adminUpdatePageAccess = asyncHandler(async (req, res) => {
  const { rows } = await query(
    `UPDATE site_page_access
        SET restricted = $1, updated_by = $2, updated_at = now()
      WHERE page_key = $3
      RETURNING page_key AS key, label, path_pattern AS "pathPattern", restricted,
                updated_at AS "updatedAt"`,
    [req.body.restricted, req.auth.userId, req.params.pageKey],
  );
  if (!rows[0]) throw new AppError(404, "NOT_FOUND");
  sendSuccess(res, rows[0]);
});
