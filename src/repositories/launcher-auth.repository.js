import { query } from "../config/database.js";
import { createLauncherSecret, pkceChallenge, sha256Hex } from "../utils/launcher-auth.js";

export async function issueLauncherAuthCode({ userId, state, codeChallenge }) {
  const code = createLauncherSecret();
  await query("DELETE FROM launcher_auth_codes WHERE expires_at <= now()");
  await query(
    `INSERT INTO launcher_auth_codes
       (code_hash, state_hash, code_challenge, user_id, expires_at)
     VALUES ($1, $2, $3, $4, now() + interval '90 seconds')`,
    [sha256Hex(code), sha256Hex(state), codeChallenge, userId],
  );
  return code;
}

export async function consumeLauncherAuthCode({ code, state, codeVerifier }) {
  const challenge = pkceChallenge(codeVerifier);
  const { rows } = await query(
    `UPDATE launcher_auth_codes
     SET consumed_at = now()
     WHERE code_hash = $1
       AND state_hash = $2
       AND code_challenge = $3
       AND consumed_at IS NULL
       AND expires_at > now()
     RETURNING user_id`,
    [sha256Hex(code), sha256Hex(state), challenge],
  );
  return rows[0] || null;
}

export async function completeLauncherAuth({ state, userId }) {
  const { rows } = await query(
    `UPDATE launcher_auth_codes
     SET completed_at = COALESCE(completed_at, now())
     WHERE state_hash = $1
       AND user_id = $2
       AND consumed_at IS NOT NULL
       AND expires_at > now()
     RETURNING completed_at`,
    [sha256Hex(state), userId],
  );
  return rows[0] || null;
}

export async function getLauncherAuthStatus({ state, codeChallenge }) {
  const { rows } = await query(
    `SELECT CASE
       WHEN expires_at <= now() THEN 'expired'
       WHEN completed_at IS NOT NULL THEN 'completed'
       ELSE 'pending'
     END AS status
     FROM launcher_auth_codes
     WHERE state_hash = $1 AND code_challenge = $2
     LIMIT 1`,
    [sha256Hex(state), codeChallenge],
  );
  return rows[0]?.status || "expired";
}
