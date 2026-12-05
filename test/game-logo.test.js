import test from "node:test";
import assert from "node:assert/strict";
import { gamePostSchema } from "../src/validators/admin.validators.js";

const game = {
  title: "Logo Game",
  slug: "logo-game",
  shortDescription: "A game with a separate registered logo.",
  accessType: "free",
};

test("admin game input accepts an optional HTTPS logo image URL", () => {
  const result = gamePostSchema.parse({
    ...game,
    logoImage: "https://cdn.example.test/games/logo-game/logo.svg",
  });

  assert.equal(result.logoImage, "https://cdn.example.test/games/logo-game/logo.svg");
});

test("admin game input allows a game without a registered logo", () => {
  const result = gamePostSchema.parse(game);
  assert.equal(result.logoImage, undefined);
});

test("admin game input rejects non-HTTPS external logo URLs", () => {
  const result = gamePostSchema.safeParse({
    ...game,
    logoImage: "http://cdn.example.test/games/logo-game/logo.svg",
  });

  assert.equal(result.success, false);
});
