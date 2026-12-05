import test from "node:test";
import assert from "node:assert/strict";
import { createLauncherSecret, pkceChallenge, sha256Hex } from "../src/utils/launcher-auth.js";

test("launcher handoff secrets are high entropy base64url values", () => {
  const first = createLauncherSecret();
  const second = createLauncherSecret();
  assert.match(first, /^[A-Za-z0-9_-]{43}$/);
  assert.match(second, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(first, second);
});

test("PKCE S256 follows the RFC 7636 verifier example", () => {
  const verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
  assert.equal(pkceChallenge(verifier), "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
});

test("handoff secrets are stored as fixed-length SHA-256 digests", () => {
  const digest = sha256Hex("sample-one-time-code");
  assert.match(digest, /^[a-f0-9]{64}$/);
  assert.equal(digest, sha256Hex("sample-one-time-code"));
});
