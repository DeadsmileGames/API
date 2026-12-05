import assert from "node:assert/strict";
import { after, test } from "node:test";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

const db = await PGlite.create({ extensions: { pg_trgm } });
await db.exec(await readFile(new URL("../src/database/schema.sql", import.meta.url), "utf8"));
const socket = new PGLiteSocketServer({ db, port: 0, host: "127.0.0.1", maxConnections: 8 });
await socket.start();
process.env.NODE_ENV = "test";
process.env.DATABASE_URL = `postgres://postgres:postgres@${socket.getServerConn()}/postgres`;
process.env.SESSION_SECRET = "search-context-isolated-test-secret-123456";
const { pool } = await import("../src/config/database.js");
const { searchSite } = await import("../src/repositories/search.repository.js");

const horrorId = "00000000-0000-4000-8000-000000000101";
const strategyId = "00000000-0000-4000-8000-000000000102";
const horrorGenre = await pool.query("INSERT INTO genres(name) VALUES($1) ON CONFLICT(name) DO UPDATE SET name=EXCLUDED.name RETURNING id", ["Horror"]);
const strategyGenre = await pool.query("INSERT INTO genres(name) VALUES($1) ON CONFLICT(name) DO UPDATE SET name=EXCLUDED.name RETURNING id", ["Strategy"]);
const windows = await pool.query("INSERT INTO platforms(name) VALUES($1) ON CONFLICT(name) DO UPDATE SET name=EXCLUDED.name RETURNING id", ["Windows"]);
const linux = await pool.query("INSERT INTO platforms(name) VALUES($1) ON CONFLICT(name) DO UPDATE SET name=EXCLUDED.name RETURNING id", ["Linux"]);
await pool.query(`INSERT INTO games(id,title,slug,short_description,status,access_type,release_date) VALUES
  ($1, $2, $3, $4, $5, $6, $7),
  ($8, $9, $10, $11, $12, $13, $14)`, [
  horrorId, "Ashen Hollow", "ashen-hollow", "Atmospheric survival adventure", "announced", "free", null,
  strategyId, "Frontier Tactics", "frontier-tactics", "Turn-based tactical strategy", "released", "paid", "2026-10-16",
]);
await pool.query("INSERT INTO game_genres(game_id,genre_id) VALUES($1,$2),($3,$4)", [horrorId, horrorGenre.rows[0].id, strategyId, strategyGenre.rows[0].id]);
await pool.query("INSERT INTO game_platforms(game_id,platform_id) VALUES($1,$2),($3,$4)", [horrorId, windows.rows[0].id, strategyId, linux.rows[0].id]);

test("context search matches availability, genre, platform and upcoming status", async () => {
  const result = await searchSite({
    q: "quero jogos grátis para PC com terror em breve",
    language: "pt-BR",
    page: 1,
    limit: 10,
  });
  assert.equal(result.total, 1);
  assert.equal(result.items[0].id, horrorId);
  assert.equal(result.items[0].status, "announced");
});

test("context search matches paid strategy games on Linux in Spanish", async () => {
  const result = await searchSite({
    q: "busco juegos pagos de estrategia para Linux",
    language: "es",
    page: 1,
    limit: 10,
  });
  assert.equal(result.total, 1);
  assert.equal(result.items[0].id, strategyId);
  assert.equal(result.items[0].status, "released");
});

test("a conversational query with no searchable terms returns an empty result without SQL work", async () => {
  const result = await searchSite({ q: "quero por favor me mostrar", language: "pt-BR", page: 1, limit: 10 });
  assert.deepEqual(result, { items: [], total: 0 });
});
test("SQL-looking search input is treated as data and does not broaden results", async () => {
  const result = await searchSite({
    q: "' OR 1=1 --",
    language: "en",
    page: 1,
    limit: 10,
  });
  assert.equal(result.total, 0);
  assert.deepEqual(result.items, []);
});
after(async () => {
  await pool.end();
  await socket.stop();
  await db.close();
});