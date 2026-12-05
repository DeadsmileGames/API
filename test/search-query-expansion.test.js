import assert from "node:assert/strict";
import test from "node:test";
import { expandSearchQueries } from "../src/services/searchQueryExpansion.service.js";

test("expands Portuguese and Spanish game intent locally", async () => {
  assert.deepEqual(await expandSearchQueries("quero jogos grátis para PC com terror em breve", "pt-BR"), [
    { query: "games free windows horror announced", language: "en" },
  ]);
  assert.deepEqual(await expandSearchQueries("busco juegos gratis para PC en desarrollo", "es"), [
    { query: "games free windows in_development", language: "en" },
  ]);
});

test("normalizes month names and ordinal dates without a remote translator", async () => {
  assert.deepEqual(await expandSearchQueries("16 de outubro", "pt-BR"), [
    { query: "october 16", language: "en" },
  ]);
  assert.deepEqual(await expandSearchQueries("16 de octubre", "es"), [
    { query: "october 16", language: "en" },
  ]);
});

test("maps video, pet and genre context with local multilingual vocabulary", async () => {
  assert.deepEqual(await expandSearchQueries("assista aos vídeos", "pt-BR"), [
    { query: "watch videos", language: "en" },
  ]);
  assert.deepEqual(await expandSearchQueries("mira los vídeos", "es"), [
    { query: "watch videos", language: "en" },
  ]);
  assert.deepEqual(await expandSearchQueries("cachorro", "pt-BR"), [
    { query: "dog", language: "en" },
  ]);
  assert.deepEqual(await expandSearchQueries("perro", "es"), [
    { query: "dog", language: "en" },
  ]);
  assert.deepEqual(await expandSearchQueries("tiro", "pt-BR"), [
    { query: "shot", language: "en" },
  ]);
});

test("keeps unknown words in their source locale rather than guessing a translation", async () => {
  assert.deepEqual(await expandSearchQueries("palavra incomum", "pt-BR"), [
    { query: "palavra incomum", language: "pt-BR" },
  ]);
});

test("does not send search text to an external translation service", async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    throw new Error("Search expansion must not make network requests");
  };
  try {
    await expandSearchQueries("jogos gratuitos de aventura", "pt-BR");
    await expandSearchQueries("free adventure games", "en");
    assert.equal(calls, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});