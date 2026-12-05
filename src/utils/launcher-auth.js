import { createHash, randomBytes } from "node:crypto";

export function createLauncherSecret() {
  return randomBytes(32).toString("base64url");
}

export function sha256Hex(value) {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

export function pkceChallenge(codeVerifier) {
  return createHash("sha256").update(codeVerifier, "utf8").digest("base64url");
}
