import assert from "node:assert/strict";
import test from "node:test";
import { expandSearchQueries } from "../src/services/searchTranslation.service.js";

test("Portuguese and Spanish phrases map to stable English search intents offline", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error("Search query must never be sent to a translation provider.");
  };
  try {
    const cases = [
      ["jogos", "pt-BR", "games"],
      ["videogames", "en", "games"],
      ["assista aos vídeos", "pt-BR", "watch"],
      ["mira los vídeos", "es", "watch"],
      ["notícias", "pt-BR", "news"],
      ["bandas sonoras", "es", "soundtrack"],
      ["trilhas sonoras", "pt-BR", "soundtrack"],
      ["vagas de emprego", "pt-BR", "careers"],
      ["ofertas de empleo", "es", "careers"],
      ["notas de versão", "pt-BR", "whatsnew"],
    ];
    for (const [query, language, expected] of cases) {
      assert.deepEqual(await expandSearchQueries(query, language), [
        { query: expected, language: "en" },
      ]);
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("ordinary terms keep a canonical and original-language variant", async () => {
  assert.deepEqual(await expandSearchQueries("tiro", "pt-BR"), [
    { query: "shot", language: "en" },
    { query: "tiro", language: "pt-BR" },
  ]);
  assert.deepEqual(await expandSearchQueries("cachorro", "pt-BR"), [
    { query: "cachorro", language: "en" },
    { query: "cachorro", language: "pt-BR" },
  ]);
});

test("animal and genre synonyms expand into canonical search terms while retaining the original", async () => {
  assert.deepEqual(await expandSearchQueries("cachorro", "pt-BR"), [
    { query: "dog", language: "en" },
    { query: "cachorro", language: "pt-BR" },
  ]);
  assert.deepEqual(await expandSearchQueries("perro", "es"), [
    { query: "dog", language: "en" },
    { query: "perro", language: "es" },
  ]);
  assert.deepEqual(await expandSearchQueries("ação aventura", "pt-BR"), [
    { query: "action adventure", language: "en" },
    { query: "ação aventura", language: "pt-BR" },
  ]);
});

test("search intent is accent-insensitive and has no external translation cache", async () => {
  assert.deepEqual(await expandSearchQueries("NOTÍCIAS", "pt-BR"), [
    { query: "news", language: "en" },
  ]);
  assert.equal(await expandSearchQueries("", "es").then((value) => value.length), 0);
});
