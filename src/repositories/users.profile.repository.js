import { query } from "../config/database.js";

export async function findPublicProfile(username) {
  const { rows } = await query(
    `SELECT
       id,
       username,
       avatar_url,
       bio,
       website_url,
       location,
       profile_banner_url,
       career_verified_at,
       created_at,
       share_playtime
     FROM users
     WHERE LOWER(username) = LOWER($1)
     LIMIT 1`,
    [username],
  );

  return rows[0] || null;
}

export async function updateProfile(
  userId,
  { fullName, username, email, bio, websiteUrl, location, avatarUrl, profileBannerUrl },
) {
  const { rows } = await query(
    `UPDATE users
     SET full_name = $1,
         username = $2,
         email = $3,
         bio = $4,
         website_url = $5,
         location = $6,
         avatar_url = $7,
         profile_banner_url = $8,
         updated_at = now()
     WHERE id = $9
     RETURNING id, email, username, role, full_name, avatar_url, bio, website_url, location,
               profile_banner_url, created_at, updated_at, last_login_at`,
    [
      fullName || "",
      username,
      email,
      bio || "",
      websiteUrl || null,
      location || null,
      avatarUrl || null,
      profileBannerUrl || null,
      userId,
    ],
  );
  return rows[0] || null;
}
