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
    `DELETE FROM launcher_auth_codes
     WHERE code_hash = $1
       AND state_hash = $2
       AND code_challenge = $3
       AND expires_at > now()
     RETURNING user_id`,
    [sha256Hex(code), sha256Hex(state), challenge],
  );
  return rows[0] || null;
}
