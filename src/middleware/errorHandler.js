import { env } from "../config/env.js";
import { AppError } from "../utils/AppError.js";
import { sendError } from "../utils/apiResponse.js";

export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  if (err instanceof AppError) {
    return sendError(res, err.status, err.code);
  }

  if (err?.type === "entity.too.large") {
    return sendError(res, 413, "PAYLOAD_TOO_LARGE");
  }

  if (
    err?.type === "entity.parse.failed" ||
    (err instanceof SyntaxError && err?.status === 400)
  ) {
    return sendError(res, 400, "INVALID_JSON");
  }

  if (err?.code === "23505") {
    const constraint = String(err.constraint || "");
    if (constraint.includes("username")) {
      return sendError(res, 409, "USERNAME_TAKEN");
    }
    if (constraint.includes("email")) {
      return sendError(res, 409, "EMAIL_TAKEN");
    }
    return sendError(res, 409, "CONFLICT");
  }

  if (err?.code === "23503" || err?.code === "23514" || err?.code === "22P02") {
    return sendError(res, 400, "INVALID_REQUEST");
  }

  if (
    ["57014", "57P01", "57P02", "57P03", "08000", "08003", "08006", "08001"].includes(
      err?.code,
    )
  ) {
    return sendError(res, 503, "SERVICE_UNAVAILABLE");
  }

  if (!env.isProduction) {
    console.error(err);
  } else {
    const message = String(err?.message || "Unexpected error")
      .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[redacted-email]")
      .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\b/gi, "[redacted-id]")
      .replace(/\b(?:Bearer|Basic)\s+\S+/gi, "[redacted-token]")
      .slice(0, 240);
    const stack = String(err?.stack || "").split("\n").slice(1, 5);
    console.error("Unhandled API error", {
      code: err?.code || null,
      name: err?.name || null,
      message,
      operation: err?.operationContext || null,
      stage: err?.operationStage || null,
      stack,
      path: req.path,
      method: req.method,
    });
  }
  return sendError(res, 500, "INTERNAL_ERROR");
}

export function notFoundHandler(_req, res) {
  return sendError(res, 404, "NOT_FOUND");
}
