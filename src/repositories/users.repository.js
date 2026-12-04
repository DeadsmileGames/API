import { CURRENT_PRIVACY_VERSION, CURRENT_TERMS_VERSION, SUPPORTED_LEGAL_LOCALES } from "../constants/legal.js";
import { pool, query } from "../config/database.js";
import { AppError } from "../utils/AppError.js";

const USER_FIELDS = `
  id, email, username, role,
  full_name, avatar_url, bio, website_url, location, profile_banner_url,
  created_at, updated_at, last_login_at,
  email_verified_at,
  career_verified_at,
  share_game_activity,
  share_playtime,
  share_achievements
`;

export async function findUserByEmail(email) {
  const { rows } = await query(
    `SELECT ${USER_FIELDS}, password_hash FROM users WHERE email = $1`,
    [email],
  );
  return rows[0] || null;
}

export async function findUserByUsername(username) {
  const { rows } = await query("SELECT id FROM users WHERE LOWER(username) = LOWER($1)", [
    username,
  ]);
  return rows[0] || null;
}

export async function findUserById(id) {
  const { rows } = await query(`SELECT ${USER_FIELDS} FROM users WHERE id = $1`, [id]);
  return rows[0] || null;
}

export async function createUser({ username, email, passwordHash, dateOfBirth, legalAcceptance }) {
  const legalAcceptanceRequired = process.env.REQUIRE_LEGAL_ACCEPTANCE !== "false";
  if (
    (legalAcceptanceRequired && !legalAcceptance) ||
    (legalAcceptance &&
      (
        legalAcceptance.termsVersion !== CURRENT_TERMS_VERSION ||
        legalAcceptance.privacyVersion !== CURRENT_PRIVACY_VERSION ||
        !SUPPORTED_LEGAL_LOCALES.includes(legalAcceptance.locale)
      ))
  ) {
    throw new AppError(400, "VALIDATION_ERROR");
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query(
      `INSERT INTO users (username, email, password_hash, role, date_of_birth)
       VALUES ($1, $2, $3, 'user', $4)
       RETURNING id, email, username, role, created_at, updated_at, last_login_at`,
      [username.toLowerCase(), email, passwordHash, dateOfBirth],
    );
    if (legalAcceptance) {
      await client.query(
        `INSERT INTO user_legal_acceptances (user_id, terms_version, privacy_version, locale)
         VALUES ($1, $2, $3, $4)`,
        [rows[0].id, legalAcceptance.termsVersion, legalAcceptance.privacyVersion, legalAcceptance.locale],
      );
    }
    await client.query("COMMIT");
    return rows[0];
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export async function updateLastLogin(userId) {
  await query("UPDATE users SET last_login_at = now() WHERE id = $1", [userId]);
}

export async function upsertAdminUser({ username, email, passwordHash }) {
  const { rows } = await query(
    `INSERT INTO users (username, email, password_hash, role, email_verified_at)
     VALUES ($1, $2, $3, 'admin', now())
     ON CONFLICT (email) DO UPDATE
       SET password_hash = EXCLUDED.password_hash,
           role          = 'admin',
           email_verified_at = COALESCE(users.email_verified_at, now())
     RETURNING id, email, username, role`,
    [username.toLowerCase(), email, passwordHash],
  );
  return rows[0];
}

export async function getLatestLegalAcceptance(userId) {
  const { rows } = await query(
    `SELECT terms_version, privacy_version, locale, accepted_at
     FROM user_legal_acceptances
     WHERE user_id = $1
     ORDER BY accepted_at DESC, id DESC
     LIMIT 1`,
    [userId],
  );
  return rows[0] || null;
}

export function isCurrentLegalAcceptance(acceptance) {
  return Boolean(
    acceptance &&
    acceptance.terms_version === CURRENT_TERMS_VERSION &&
    acceptance.privacy_version === CURRENT_PRIVACY_VERSION
  );
}

export async function recordLegalAcceptance(userId, { termsVersion, privacyVersion, locale }) {
  if (
    termsVersion !== CURRENT_TERMS_VERSION ||
    privacyVersion !== CURRENT_PRIVACY_VERSION ||
    !SUPPORTED_LEGAL_LOCALES.includes(locale)
  ) {
    throw new AppError(400, "VALIDATION_ERROR");
  }

  const { rows } = await query(
    `INSERT INTO user_legal_acceptances (user_id, terms_version, privacy_version, locale)
     VALUES ($1, $2, $3, $4)
     RETURNING terms_version, privacy_version, locale, accepted_at`,
    [userId, termsVersion, privacyVersion, locale],
  );
  return rows[0];
}
