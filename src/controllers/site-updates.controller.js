import { query } from "../config/database.js";
import { AppError } from "../utils/AppError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess } from "../utils/apiResponse.js";

function makeSlug(value) {
  return String(value || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 160);
}

export const listPublic = asyncHandler(async (_req, res) => {
  const { rows } = await query(
    `SELECT id, slug, version, title, category, summary, body, images, published_at
       FROM site_updates WHERE status='published'
      ORDER BY published_at DESC, created_at DESC LIMIT 200`,
  );
  sendSuccess(res, rows);
});

export const showPublic = asyncHandler(async (req, res) => {
  const { rows } = await query(
    `SELECT id, slug, version, title, category, summary, body, images, published_at
       FROM site_updates WHERE status='published' AND slug=$1 LIMIT 1`,
    [req.params.slug],
  );
  if (!rows[0]) throw new AppError(404, "NOT_FOUND");
  sendSuccess(res, rows[0]);
});

export const showRelease = asyncHandler(async (req, res) => {
  const { rows } = await query(
    `SELECT id, slug, version, title, category, summary, body, images, published_at
       FROM site_updates
      WHERE status='published' AND lower(version)=lower($1)
      ORDER BY published_at DESC, created_at DESC, id`,
    [req.params.version],
  );
  if (!rows.length) throw new AppError(404, "NOT_FOUND");
  sendSuccess(res, rows);
});

export const adminList = asyncHandler(async (_req, res) => {
  const { rows } = await query("SELECT * FROM site_updates ORDER BY updated_at DESC");
  sendSuccess(res, rows);
});

export const adminCreate = asyncHandler(async (req, res) => {
  const d = req.body;
  const slug = makeSlug(d.slug || d.title);
  let rows;
  try {
    ({ rows } = await query(
    `INSERT INTO site_updates (slug,version,title,category,summary,body,images,status,created_by,published_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,CASE WHEN $8::varchar='published' THEN now() END)
     RETURNING *`,
    [slug,d.version,d.title,d.category,d.summary,d.body,JSON.stringify(d.images || []),d.status,req.auth.userId],
    ));
  } catch (error) {
    if (error?.code === "23505") throw new AppError(409, "CONFLICT");
    throw error;
  }
  sendSuccess(res, rows[0], 201);
});

export const adminUpdate = asyncHandler(async (req, res) => {
  const d = req.body;
  const slug = makeSlug(d.slug || d.title);
  let rows;
  try {
    ({ rows } = await query(
    `UPDATE site_updates SET slug=$1,version=$2,title=$3,category=$4,summary=$5,body=$6,images=$7::jsonb,status=$8,
      published_at=CASE WHEN $8::varchar='published' THEN COALESCE(published_at,now()) ELSE published_at END,
      updated_at=now() WHERE id=$9 RETURNING *`,
    [slug,d.version,d.title,d.category,d.summary,d.body,JSON.stringify(d.images || []),d.status,req.params.id],
    ));
  } catch (error) {
    if (error?.code === "23505") throw new AppError(409, "CONFLICT");
    throw error;
  }
  if (!rows[0]) throw new AppError(404, "NOT_FOUND");
  sendSuccess(res, rows[0]);
});

export const adminDelete = asyncHandler(async (req, res) => {
  const { rows } = await query("DELETE FROM site_updates WHERE id=$1 RETURNING id", [req.params.id]);
  if (!rows[0]) throw new AppError(404, "NOT_FOUND");
  sendSuccess(res, { deleted: true, id: rows[0].id });
});
