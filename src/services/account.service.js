import { AppError } from "../utils/AppError.js";
import { findUserById, findUserByUsername, getLatestLegalAcceptance, isCurrentLegalAcceptance } from "../repositories/users.repository.js";
import {
  updateProfile,
  findPublicProfile,
} from "../repositories/users.profile.repository.js";
import { pool, query } from "../config/database.js";
import { verifyPassword } from "../utils/password.js";
import { sanitizeUser } from "./auth.service.js";
import {
  publicAchievements,
  publicActivity,
} from "../repositories/platform.repository.js";

const PERSONALIZED_PROFILE_HANDLES = new Set(["deadsmilegames", "luxjson"]);

export async function getAccount(userId) {
  const user = await findUserById(userId);
  if (!user) throw new AppError(404, "USER_NOT_FOUND");
  const acceptance = await getLatestLegalAcceptance(userId);
  return sanitizeUser({
    ...user,
    legal_acceptance_required: !isCurrentLegalAcceptance(acceptance),
  });
}

export async function updateAccount(userId, payload) {
  const current = await findUserById(userId);
  if (!current) throw new AppError(404, "USER_NOT_FOUND");

  const currentUsername = String(current.username || "").toLowerCase();
  const requestedUsername = String(payload.username || current.username || "").toLowerCase();
  const currentHasReservedProfile = PERSONALIZED_PROFILE_HANDLES.has(currentUsername);
  const requestedHasReservedProfile = PERSONALIZED_PROFILE_HANDLES.has(requestedUsername);
  if (
    (currentHasReservedProfile && requestedUsername !== currentUsername) ||
    (!currentHasReservedProfile && requestedHasReservedProfile)
  ) {
    throw new AppError(409, "USERNAME_TAKEN");
  }

  if (payload.username && payload.username !== current.username) {
    const existing = await findUserByUsername(payload.username);
    if (existing && existing.id !== userId) {
      throw new AppError(409, "USERNAME_TAKEN");
    }
  }

  if (payload.email && payload.email !== current.email) {
    throw new AppError(400, "EMAIL_CHANGE_REQUIRES_VERIFICATION");
  }

  const nextUsername = payload.username?.toLowerCase() || current.username;
  const isPersonalizedAccount =
    PERSONALIZED_PROFILE_HANDLES.has(currentUsername) &&
    PERSONALIZED_PROFILE_HANDLES.has(nextUsername) &&
    nextUsername === currentUsername;

  await updateProfile(userId, {
    fullName: payload.fullName ?? current.full_name ?? "",
    username: nextUsername,
    email: current.email,
    bio: payload.bio ?? current.bio,
    websiteUrl: payload.websiteUrl ?? current.website_url,
    location: payload.location ?? current.location,
    avatarUrl: payload.avatarUrl !== undefined ? payload.avatarUrl : current.avatar_url,
    profileBannerUrl: isPersonalizedAccount
      ? (payload.profileBannerUrl !== undefined ? payload.profileBannerUrl : current.profile_banner_url)
      : null,
  });

  return getAccount(userId);
}

export async function getPublicProfile(username) {
  const user = await findPublicProfile(username);
  if (!user) throw new AppError(404, "PROFILE_NOT_FOUND");

  const [recentGames, achievements] = await Promise.all([
    publicActivity(user.id),
    publicAchievements(user.id),
  ]);

  return {
    id: user.id,
    username: user.username.toLowerCase(),
    avatarUrl: user.avatar_url || null,
    bio: user.bio || "",
    websiteUrl: user.website_url || null,
    location: user.location || null,
    bannerUrl: PERSONALIZED_PROFILE_HANDLES.has(String(user.username || "").toLowerCase())
      ? user.profile_banner_url || null
      : null,
    isVerified: PERSONALIZED_PROFILE_HANDLES.has(String(user.username || "").toLowerCase()) || Boolean(user.career_verified_at),
    createdAt: user.created_at,
    recentGames: recentGames.map((item) => ({
      id: item.id,
      title: item.title,
      slug: item.slug,
      coverImage: item.cover_image,
      heroImage: item.hero_image,
      purchaseUrl: item.purchase_url,
      totalMs: user.share_playtime ? Number(item.total_ms) : null,

      sessions: user.share_playtime ? item.sessions : null,
      lastPlayedAt: user.share_playtime ? item.last_played_at : null,
      screenshots: item.screenshots.map((shot) => shot.url),
    })),
    achievements: achievements.map((item) => ({
      key: item.key,
      title: item.title,
      description: item.description,
      iconUrl: item.icon_url,
      points: item.points,
      unlockedAt: item.unlocked_at,
      gameTitle: item.game_title,
      gameSlug: item.game_slug,
    })),
  };
}

export async function deleteAccount(userId, password) {
  const { rows } = await query("SELECT id, password_hash FROM users WHERE id = $1", [
    userId,
  ]);
  const user = rows[0];
  if (!user) throw new AppError(404, "USER_NOT_FOUND");

  const valid = await verifyPassword(user.password_hash, password);
  if (!valid) throw new AppError(401, "INVALID_PASSWORD");

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      `DELETE FROM user_sessions
       WHERE sess->>'userId' = $1
          OR sess->>'pendingTwoFactorUserId' = $1`,
      [String(userId)],
    );
    // Remove preorder data tied to this account, including legacy rows that were not
    // linked by user_id. Do not touch rows linked to another account.
    await client.query(
      `DELETE FROM game_preorders
       WHERE user_id = $1
          OR (
            user_id IS NULL
            AND lower(email) = (SELECT lower(email) FROM users WHERE id = $1)
          )`,
      [userId],
    );
    // Retain only the address and unsubscribe timestamp needed for mail suppression.
    // Consent evidence, confirmation metadata and tokens are cleared with the account.
    await client.query(
      `UPDATE newsletter_subscribers
       SET unsubscribed_at = COALESCE(unsubscribed_at, now()),
           confirmed_at = NULL,
           confirmation_sent_at = NULL,
           confirmation_token_hash = NULL,
           unsubscribe_token_hash = NULL,
           consent_given_at = NULL,
           consent_text_version = NULL,
           consent_locale = NULL,
           consent_source = NULL
       WHERE lower(email) = (SELECT lower(email) FROM users WHERE id = $1)`,
      [userId],
    );
    await client.query(
      `UPDATE career_applications
       SET user_id = NULL, full_name = NULL, email = NULL, phone = NULL, location = NULL,
           linkedin_url = NULL, portfolio_url = NULL, github_url = NULL, resume_url = NULL,
           cover_letter = NULL, experience = NULL, anonymized_at = COALESCE(anonymized_at, now())
       WHERE user_id = $1`,
      [userId],
    );
    await client.query("DELETE FROM telemetry_events WHERE user_id = $1", [userId]);
    await client.query("DELETE FROM users WHERE id = $1", [userId]);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
export async function getPrivacy(userId) {
  const user = await findUserById(userId);

  if (!user) {
    throw new AppError(404, "USER_NOT_FOUND");
  }

  return {
    shareGameActivity: Boolean(user.share_game_activity),

    sharePlaytime: Boolean(user.share_playtime),

    shareAchievements: Boolean(user.share_achievements),
  };
}

export async function setPrivacy(userId, privacy) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const updated = await client.query(
      `UPDATE users
       SET share_game_activity = $2,
           share_playtime = $3,
           share_achievements = $4,
           updated_at = now()
       WHERE id = $1
       RETURNING id`,
      [
        userId,
        privacy.shareGameActivity,
        privacy.sharePlaytime,
        privacy.shareAchievements,
      ],
    );

    if (!updated.rows.length) {
      throw new AppError(404, "USER_NOT_FOUND");
    }

    await client.query(
      `UPDATE game_activity
       SET public = $2
       WHERE user_id = $1`,
      [userId, privacy.shareGameActivity],
    );

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }

  return getPrivacy(userId);
}
