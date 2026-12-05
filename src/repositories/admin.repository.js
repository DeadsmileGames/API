import { pool } from "../config/database.js";
import { parseStoreBadge } from "../utils/storeBadge.js";
import { sanitizeContent } from "../utils/contentHtml.js";

export async function createNewsletter({ title, excerpt, body, image, gameId }) {
  const slugBase =
    title
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 140) || "newsletter";

  const slug = `${slugBase}-${Date.now().toString(36)}`;
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    const { rows } = await client.query(
      `INSERT INTO news (slug, category, title, excerpt, body, image, game_id)
       VALUES ($1, 'Newsletter', $2, $3, $4, $5, $6)
       RETURNING id, slug, category, title, excerpt, body, image, game_id, published_at`,
      [
        slug,
        title,
        excerpt || null,
        sanitizeContent(body),
        image || null,
        gameId || null,
      ],
    );
    await client.query("COMMIT");
    return rows[0];
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function createVideo({
  title,
  category,
  thumbnail,
  thumbnailEn,
  thumbnailPtBr,
  thumbnailEs,
  videoUrl,
  durationSeconds,
}) {
  const { rows } = await pool.query(
    `INSERT INTO videos
       (title, category, thumbnail, thumbnail_en, thumbnail_pt_br, thumbnail_es, video_url, duration_seconds)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING *`,
    [
      title,
      category,
      thumbnail || null,
      thumbnailEn || null,
      thumbnailPtBr || null,
      thumbnailEs || null,
      videoUrl || null,
      durationSeconds ?? null,
    ],
  );
  return rows[0];
}

export async function createGame({
  title,
  slug,
  shortDescription,
  description,
  status,
  releaseDate,
  heroImage,
  coverImage,
  logoImage,
  purchaseUrl,
  downloadUrl,
  itchGameId,
  trailerUrl,
  featured,
  accessType,
  itchUrl,
  microsoftStoreBadge,
  genres = [],
  platforms = [],
  preorderEnabled = false,
  preorderStartsAt,
  preorderEndsAt,
  preorderAgeRatings = { en: 13, "pt-BR": 13, es: 13 },
  preorderRewardType,
  preorderRewardDescription = "",
  preorderRewardZipBase64,
  preorderRewardWallpapers = [],
}) {
  const badge = parseStoreBadge(microsoftStoreBadge);
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const gameResult = await client.query(
      `INSERT INTO games
        (title, slug, short_description, description, status,
          release_date, hero_image, cover_image, logo_image, trailer_url, featured,
          purchase_url, download_url, itch_game_id, access_type, itch_url, microsoft_product_id, microsoft_badge_image,
          preorder_enabled, preorder_starts_at, preorder_ends_at, preorder_age_ratings, preorder_reward_type,
          preorder_reward_description, preorder_reward_zip, preorder_reward_wallpapers)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22::jsonb, $23, $24, $25, $26::jsonb)
      RETURNING *`,
      [
        title,
        slug,
        shortDescription,
        description || null,
        status || "announced",
        releaseDate || null,
        heroImage || null,
        coverImage || null,
        logoImage || null,
        trailerUrl || null,
        !!featured,
        purchaseUrl || null,
        downloadUrl || null,
        itchGameId || null,
        accessType,
        itchUrl || null,
        badge?.productId || null,
        badge?.imageUrl || null,
        Boolean(preorderEnabled),
        preorderStartsAt || null,
        preorderEndsAt || null,
        JSON.stringify(preorderAgeRatings || { en: 13, "pt-BR": 13, es: 13 }),
        preorderRewardType || null,
        preorderRewardDescription || null,
        preorderRewardZipBase64 ? Buffer.from(preorderRewardZipBase64, "base64") : null,
        JSON.stringify(preorderRewardWallpapers || []),
      ],
    );

    const game = gameResult.rows[0];
    await client.query(
      "INSERT INTO release_channels (game_id, name, label, public) VALUES ($1, 'stable', 'Stable', true) ON CONFLICT (game_id, name) DO NOTHING",
      [game.id],
    );

    for (const name of genres) {
      const g = await client.query(
        `INSERT INTO genres (name) VALUES ($1)
         ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name
         RETURNING id`,
        [name],
      );
      await client.query(
        `INSERT INTO game_genres (game_id, genre_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [game.id, g.rows[0].id],
      );
    }

    for (const name of platforms) {
      const p = await client.query(
        `INSERT INTO platforms (name) VALUES ($1)
         ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name
         RETURNING id`,
        [name],
      );
      await client.query(
        `INSERT INTO game_platforms (game_id, platform_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [game.id, p.rows[0].id],
      );
    }

    await client.query("COMMIT");
    return game;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function updateNews(id, { title, excerpt, body, image, gameId }) {
  const { rows } = await pool.query(
    `UPDATE news
         SET title = $2,
             excerpt = $3,
             body = $4,
             image = $5, game_id = $6, updated_at = now()
         WHERE id = $1
         RETURNING id, slug, category, title, excerpt,
                   body, image, game_id, published_at`,
    [id, title, excerpt || null, sanitizeContent(body), image || null, gameId || null],
  );

  return rows[0] || null;
}

export async function updateVideo(
  id,
  { title, category, thumbnail, thumbnailEn, thumbnailPtBr, thumbnailEs, videoUrl, durationSeconds },
) {
  const { rows } = await pool.query(
    `UPDATE videos
         SET title = $2,
             category = $3,
             thumbnail = $4,
             thumbnail_en = $5,
             thumbnail_pt_br = $6,
             thumbnail_es = $7,
             video_url = $8,
             duration_seconds = $9
         WHERE id = $1
         RETURNING *`,
    [
      id,
      title,
      category,
      thumbnail || null,
      thumbnailEn || null,
      thumbnailPtBr || null,
      thumbnailEs || null,
      videoUrl || null,
      durationSeconds ?? null,
    ],
  );

  return rows[0] || null;
}

export async function updateGame(
  id,
  {
    title,
    slug,
    shortDescription,
    description,
    status,
    releaseDate,
    heroImage,
    coverImage,
    logoImage,
    purchaseUrl,
    downloadUrl,
    itchGameId,
    accessType,
    itchUrl,
    microsoftStoreBadge,
    trailerUrl,
    featured,
    genres = [],
    platforms = [],
    preorderEnabled = false,
    preorderStartsAt,
    preorderEndsAt,
    preorderAgeRatings = { en: 13, "pt-BR": 13, es: 13 },
    preorderRewardType,
    preorderRewardDescription = "",
    preorderRewardZipBase64,
    preorderRewardWallpapers = [],
  },
) {
  const badge = parseStoreBadge(microsoftStoreBadge);
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const { rows } = await client.query(
      `UPDATE games
             SET title = $2,
                 slug = $3,
                 short_description = $4,
                 description = $5,
                 status = $6,
                 release_date = $7,
                 hero_image = $8,
                 cover_image = $9,
                 logo_image = CASE WHEN $10 THEN $11 ELSE logo_image END,
                 trailer_url = $12,
                 featured = $13,
                 purchase_url = $14,
                 download_url = $15,
                 itch_game_id = $16, access_type = $17, itch_url = $18,
                 microsoft_product_id = $19, microsoft_badge_image = $20,
                 preorder_enabled = $21, preorder_starts_at = $22, preorder_ends_at = $23,
                 preorder_age_ratings = $24::jsonb, preorder_reward_type = $25,
                 preorder_reward_description = $26,
                 preorder_reward_zip = COALESCE($27, preorder_reward_zip),
                 preorder_reward_wallpapers = $28::jsonb, updated_at = now()
             WHERE id = $1
             RETURNING *`,
      [
        id,
        title,
        slug,
        shortDescription,
        description || null,
        status,
        releaseDate || null,
        heroImage || null,
        coverImage || null,
        logoImage !== undefined,
        logoImage || null,
        trailerUrl || null,
        Boolean(featured),
        purchaseUrl || null,
        downloadUrl || null,
        itchGameId || null,
        accessType,
        itchUrl || null,
        badge?.productId || null,
        badge?.imageUrl || null,
        Boolean(preorderEnabled),
        preorderStartsAt || null,
        preorderEndsAt || null,
        JSON.stringify(preorderAgeRatings || { en: 13, "pt-BR": 13, es: 13 }),
        preorderRewardType || null,
        preorderRewardDescription || null,
        preorderRewardZipBase64 ? Buffer.from(preorderRewardZipBase64, "base64") : null,
        JSON.stringify(preorderRewardWallpapers || []),
      ],
    );

    if (!rows[0]) {
      await client.query("ROLLBACK");
      return null;
    }

    await client.query("DELETE FROM game_genres WHERE game_id = $1", [id]);

    await client.query("DELETE FROM game_platforms WHERE game_id = $1", [id]);

    for (const name of genres) {
      const result = await client.query(
        `INSERT INTO genres (name)
                 VALUES ($1)
                 ON CONFLICT (name)
                 DO UPDATE SET name = EXCLUDED.name
                 RETURNING id`,
        [name],
      );

      await client.query(
        `INSERT INTO game_genres (game_id, genre_id)
                 VALUES ($1, $2)
                 ON CONFLICT DO NOTHING`,
        [id, result.rows[0].id],
      );
    }

    for (const name of platforms) {
      const result = await client.query(
        `INSERT INTO platforms (name)
                 VALUES ($1)
                 ON CONFLICT (name)
                 DO UPDATE SET name = EXCLUDED.name
                 RETURNING id`,
        [name],
      );

      await client.query(
        `INSERT INTO game_platforms (game_id, platform_id)
                 VALUES ($1, $2)
                 ON CONFLICT DO NOTHING`,
        [id, result.rows[0].id],
      );
    }

    await client.query("COMMIT");

    return rows[0];
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function deleteNews(id) {
  const { rowCount } = await pool.query("DELETE FROM news WHERE id = $1", [id]);
  return rowCount > 0;
}

export async function deleteVideo(id) {
  const { rowCount } = await pool.query("DELETE FROM videos WHERE id = $1", [id]);
  return rowCount > 0;
}

export async function deleteGame(id) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rowCount } = await client.query("DELETE FROM games WHERE id = $1", [id]);
    await client.query("COMMIT");
    return rowCount > 0;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
