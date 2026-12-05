import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess } from "../utils/apiResponse.js";
import {
  registerUser,
  authenticateUser,
  completeTwoFactorLogin,
} from "../services/auth.service.js";
import {
  confirmAccountEmail,
  resendRegistrationEmail,
} from "../services/account-email.service.js";

import {
  requestPasswordReset,
  resetPassword,
} from "../services/password-reset.service.js";
import { attachDeviceSession } from "../utils/device-session.js";
import { verifyRecaptcha } from "../services/recaptcha.service.js";

import { getAccount } from "../services/account.service.js";

import { env } from "../config/env.js";

import { verifyTotpLogin } from "../services/totp.service.js";

import { AppError } from "../utils/AppError.js";
import { recordLegalAcceptance } from "../repositories/users.repository.js";
import { issueLauncherAuthCode, consumeLauncherAuthCode, completeLauncherAuth, getLauncherAuthStatus } from "../repositories/launcher-auth.repository.js";

const TWO_FACTOR_CHALLENGE_TTL_MS = 5 * 60 * 1000;
const TWO_FACTOR_MAX_ATTEMPTS = 5;

function regenerateSession(req) {
  const csrfToken = req.session?.csrfToken;
  return new Promise((resolve, reject) => {
    req.session.regenerate((err) => {
      if (err) {
        reject(err);
        return;
      }
      if (csrfToken) req.session.csrfToken = csrfToken;
      resolve();
    });
  });
}

function destroySession(req) {
  return new Promise((resolve, reject) => {
    req.session.destroy((err) => {
      if (err) {
        reject(err);
        return;
      }

      resolve();
    });
  });
}

export const verifyTwoFactor = asyncHandler(async (req, res) => {
  const { token } = req.body;

  const pendingUserId = req.session?.pendingTwoFactorUserId;
  const expiresAt = req.session?.pendingTwoFactorExpiresAt;

  if (!pendingUserId || !expiresAt || Date.now() >= expiresAt) {
    throw new AppError(401, "TWO_FACTOR_CHALLENGE_EXPIRED");
  }

  const valid = await verifyTotpLogin(pendingUserId, token);

  if (!valid) {
    req.session.pendingTwoFactorAttempts =
      Number(req.session.pendingTwoFactorAttempts || 0) + 1;
    if (req.session.pendingTwoFactorAttempts >= TWO_FACTOR_MAX_ATTEMPTS) {
      delete req.session.pendingTwoFactorUserId;
      delete req.session.pendingTwoFactorExpiresAt;
      delete req.session.pendingTwoFactorAttempts;
      throw new AppError(401, "TWO_FACTOR_CHALLENGE_EXPIRED");
    }
    throw new AppError(400, "INVALID_TOTP");
  }
  const account = await completeTwoFactorLogin(pendingUserId);
  await regenerateSession(req);

  req.session.userId = account.id;
  req.session.role = account.role;
  attachDeviceSession(req);

  return sendSuccess(res, account);
});

export const register = asyncHandler(async (req, res) => {
  const { recaptchaToken, ...account } = req.body;

  await verifyRecaptcha(recaptchaToken, req.ip);

  const result = await registerUser({ ...account, locale: res.locals.locale });

  return sendSuccess(res, result, 201);
});

async function performLogin(req, res, { requireRecaptcha }) {
  const { email, password, recaptchaToken } = req.body;
  if (requireRecaptcha) await verifyRecaptcha(recaptchaToken, req.ip);

  const result = await authenticateUser({ email, password });
  if (result.requiresTwoFactor) {
    await regenerateSession(req);
    req.session.pendingTwoFactorUserId = result.userId;
    req.session.pendingTwoFactorExpiresAt = Date.now() + TWO_FACTOR_CHALLENGE_TTL_MS;
    req.session.pendingTwoFactorAttempts = 0;
    return sendSuccess(res, { requiresTwoFactor: true });
  }

  await regenerateSession(req);
  req.session.userId = result.id;
  req.session.role = result.role;
  attachDeviceSession(req);
  return sendSuccess(res, result);
}

export const login = asyncHandler(async (req, res) =>
  performLogin(req, res, { requireRecaptcha: true }),
);

export const launcherLogin = asyncHandler(async (req, res) =>
  performLogin(req, res, { requireRecaptcha: false }),
);

export const authorizeLauncher = asyncHandler(async (req, res) => {
  if (req.session?.device?.isWebsite !== true) {
    throw new AppError(403, "FORBIDDEN");
  }
  const code = await issueLauncherAuthCode({
    userId: req.auth.userId,
    state: req.body.state,
    codeChallenge: req.body.codeChallenge,
  });
  const callbackUrl = "deadsmile://auth/callback?code=" +
    encodeURIComponent(code) + "&state=" + encodeURIComponent(req.body.state);
  return sendSuccess(res, { callbackUrl });
});

export const exchangeLauncher = asyncHandler(async (req, res) => {
  const authorization = await consumeLauncherAuthCode({
    code: req.body.code,
    state: req.body.state,
    codeVerifier: req.body.codeVerifier,
  });
  if (!authorization) throw new AppError(401, "UNAUTHENTICATED");

  const account = await getAccount(authorization.user_id);
  if (!account) throw new AppError(401, "UNAUTHENTICATED");

  await regenerateSession(req);
  req.session.userId = account.id;
  req.session.role = account.role;
  attachDeviceSession(req);
  return sendSuccess(res, account);
});

export const completeLauncher = asyncHandler(async (req, res) => {
  if (req.session?.device?.client !== "launcher") {
    throw new AppError(403, "FORBIDDEN");
  }

  const completed = await completeLauncherAuth({
    state: req.body.state,
    userId: req.auth.userId,
  });
  if (!completed) throw new AppError(409, "INVALID_REQUEST");

  return sendSuccess(res, { completed: true });
});

export const launcherAuthStatus = asyncHandler(async (req, res) => {
  const status = await getLauncherAuthStatus({
    state: req.body.state,
    codeChallenge: req.body.codeChallenge,
  });
  return sendSuccess(res, { status });
});

export const logout = asyncHandler(async (req, res) => {
  await destroySession(req);

  res.clearCookie("deadsmile.sid", {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: env.cookieSameSite,
    path: "/",
    partitioned: env.isProduction && env.cookieSameSite === "none",
  });

  return sendSuccess(res, {
    loggedOut: true,
  });
});

export const me = asyncHandler(async (req, res) => {
  const user = await getAccount(req.auth.userId);

  return sendSuccess(res, user);
});

export const acceptLegalDocuments = asyncHandler(async (req, res) => {
  const accepted = await recordLegalAcceptance(req.auth.userId, {
    termsVersion: req.body.termsVersion,
    privacyVersion: req.body.privacyVersion,
    locale: res.locals.locale,
  });
  const account = await getAccount(req.auth.userId);
  return sendSuccess(res, {
    ...account,
    legalAcceptanceRecordedAt: accepted.accepted_at,
  });
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const { email, recaptchaToken } = req.body;
  await verifyRecaptcha(recaptchaToken, req.ip);
  await requestPasswordReset(email, res.locals.locale);
  return sendSuccess(res, { sent: true });
});

export const resetPasswordHandler = asyncHandler(async (req, res) => {
  const { token, password } = req.body;
  const result = await resetPassword({ token, password });
  return sendSuccess(res, result);
});

export const confirmEmail = asyncHandler(async (req, res) => {
  const result = await confirmAccountEmail(req.body.token, res.locals.locale);

  return sendSuccess(res, result);
});

export const resendEmail = asyncHandler(async (req, res) => {
  const result = await resendRegistrationEmail(req.body, res.locals.locale);

  return sendSuccess(res, result);
});
