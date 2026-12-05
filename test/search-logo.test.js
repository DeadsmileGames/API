import test from "node:test";
import assert from "node:assert/strict";
import { toClientResult } from "../src/utils/clientSearchResult.js";

test("search results expose the registered game logo separately from cover art", () => {
  const item = toClientResult({
    type: "game",
    id: "game-1",
    title: "A Game",
    slug: "a-game",
    image: "https://cdn.example.test/a-game/cover.jpg",
    logo_image: "https://cdn.example.test/a-game/logo.svg",
  });

  assert.equal(item.coverImage, "https://cdn.example.test/a-game/cover.jpg");
  assert.equal(item.logoImage, "https://cdn.example.test/a-game/logo.svg");
});

test("search results expose a null logo when the game has no registered logo", () => {
  const item = toClientResult({
    type: "game",
    id: "game-2",
    title: "Another Game",
    slug: "another-game",
    image: "https://cdn.example.test/another-game/cover.jpg",
    logo_image: null,
  });

  assert.equal(item.logoImage, null);
});

test("news and video search results keep the game logo field out of their shapes", () => {
  const news = toClientResult({ type: "news", id: "news-1", title: "News", logo_image: null });
  const video = toClientResult({ type: "video", id: "video-1", title: "Video", logo_image: null });

  assert.equal(Object.hasOwn(news, "logoImage"), false);
  assert.equal(Object.hasOwn(video, "logoImage"), false);
});
