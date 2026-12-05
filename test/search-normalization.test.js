import assert from "node:assert/strict";
import test from "node:test";
import { normalizeSearchQuery } from "../src/utils/searchNormalization.js";

test("equates English ordinal dates with Brazilian Portuguese dates", () => {
  const english = normalizeSearchQuery("October 16th", "en");
  const portuguese = normalizeSearchQuery("16 de outubro", "pt-BR");

  assert.deepEqual(portuguese, english);
  assert.deepEqual(english, {
    normalizedQuery: "october 16",
    terms: ["october", "16"],
  });
});

test("normalizes Spanish and French month names", () => {
  assert.deepEqual(
    normalizeSearchQuery("16 de octubre", "es"),
    normalizeSearchQuery("October 16th", "en"),
  );
  assert.deepEqual(
    normalizeSearchQuery("16 octobre", "fr"),
    normalizeSearchQuery("October 16th", "en"),
  );
});

test("normalizes English ordinal suffixes for numeric dates", () => {
  assert.deepEqual(
    normalizeSearchQuery("October 2nd", "en"),
    normalizeSearchQuery("2 de outubro", "pt-BR"),
  );
});

test("preserves ordinary non-date search terms", () => {
  assert.deepEqual(normalizeSearchQuery("game trailer", "en"), {
    normalizedQuery: "game trailer",
    terms: ["game", "trailer"],
  });
});


test("understands Portuguese natural-language game searches", () => {
  assert.deepEqual(normalizeSearchQuery("quero jogos grátis para PC com terror em breve", "pt-BR"), {
    normalizedQuery: "games free windows horror announced",
    terms: ["games", "free", "windows", "horror", "announced"],
  });
});

test("understands Spanish natural-language game searches", () => {
  assert.deepEqual(normalizeSearchQuery("busco juegos gratis para PC en desarrollo", "es"), {
    normalizedQuery: "games free windows in_development",
    terms: ["games", "free", "windows", "in_development"],
  });
});

test("normalizes English intent phrases and removes conversational filler", () => {
  assert.deepEqual(normalizeSearchQuery("show me upcoming horror games for Windows", "en"), {
    normalizedQuery: "announced horror games windows",
    terms: ["announced", "horror", "games", "windows"],
  });
});

test("maps free and paid access, release state, genres and platform aliases", () => {
  assert.deepEqual(normalizeSearchQuery("jogos pagos de corrida para computador", "pt-BR").terms, [
    "games", "paid", "racing", "windows",
  ]);
  assert.deepEqual(normalizeSearchQuery("data de lançamento do jogo", "pt-BR").terms, [
    "released", "game",
  ]);
});

test("returns no terms for a query containing only conversational filler", () => {
  assert.deepEqual(normalizeSearchQuery("quero por favor me mostrar", "pt-BR"), {
    normalizedQuery: "",
    terms: [],
  });
});
