import { env } from "../config/env.js";
import { randomUUID } from "node:crypto";

function detectPlatform(userAgent) {
  if (/android/i.test(userAgent) || /^DeadsmileGamesCompanion\//i.test(userAgent)) return "Android";
  if (/iphone|ipad|ipod/i.test(userAgent)) return "iOS";
  if (/windows/i.test(userAgent) || /^Deadsmile-Games-Launcher\//i.test(userAgent)) return "Windows";
  if (/macintosh|mac os/i.test(userAgent)) return "macOS";
  if (/linux/i.test(userAgent)) return "Linux";

  return "Outro dispositivo";
}

export function attachDeviceSession(req) {
  const userAgent = String(req.get("user-agent") || "").slice(0, 256);
  const origin = req.get("origin");
  let refererOrigin = null;
  try {
    refererOrigin = req.get("referer") ? new URL(req.get("referer")).origin : null;
  } catch {
    refererOrigin = null;
  }

  const isLauncher = origin === "deadsmile-app://launcher" || /^Deadsmile-Games-Launcher\//i.test(userAgent);
  const isCompanion = /^DeadsmileGamesCompanion\//i.test(userAgent);
  const isWebsite = env.frontendOrigins.includes(origin) || env.frontendOrigins.includes(refererOrigin);

  req.session.device = {
    id: randomUUID(),
    client: isCompanion ? "companion" : isLauncher ? "launcher" : isWebsite ? "browser" : "other",
    isWebsite,
    platform: detectPlatform(userAgent),
    createdAt: new Date().toISOString(),
  };
}
