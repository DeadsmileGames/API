import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

test("existing database migrates without changing historical checksums or losing games and saves", async () => {
  const db = await PGlite.create({ extensions: { pg_trgm } });
  const schema = await readFile(
    new URL("../src/database/schema.sql", import.meta.url),
    "utf8",
  );
  await db.exec(schema.split("ALTER TABLE games ADD COLUMN access_type text;")[0]);
  await db.exec("DROP TABLE IF EXISTS user_legal_acceptances;");
  await db.exec(
    "ALTER TABLE content_events DROP CONSTRAINT content_events_event_type_check; ALTER TABLE content_events ADD CONSTRAINT content_events_event_type_check CHECK (event_type IN ('news.published','game.published','video.published','wishlist.updated'));",
  );
  const files = (await readdir(new URL("../src/database/migrations/", import.meta.url)))
    .filter((name) => name.endsWith(".sql") && name < "008_")
    .sort();
  for (const name of files) {
    const sql = await readFile(
      new URL(`../src/database/migrations/${name}`, import.meta.url),
      "utf8",
    );
    await db.query("INSERT INTO schema_migrations (name, checksum) VALUES ($1, $2)", [
      name,
      crypto.createHash("sha256").update(sql).digest("hex"),
    ]);
  }
  await db.exec(`INSERT INTO users (id,email,username,password_hash) VALUES ('00000000-0000-4000-8000-000000000001','test@example.test','tester','hash');
    INSERT INTO games (id,title,slug,short_description,status,purchase_url) VALUES
    ('00000000-0000-4000-8000-000000000002','Free','free','free','released',null),
    ('00000000-0000-4000-8000-000000000003','Paid','paid','paid','released','https://studio.itch.io/paid/purchase'),
    ('00000000-0000-4000-8000-000000000004','Abby''s Restless Heart','abbys-restless-heart','Legacy game','released',null);
    INSERT INTO achievements (game_id,key,title,description,points,hidden) VALUES
    ('00000000-0000-4000-8000-000000000004','finish_story','Restless no more','Reach the end of Abby''s journey.',100,false);
    INSERT INTO cloud_saves (user_id,game_id,slot,payload,sha256) VALUES ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002','default','original-save','${"0".repeat(64)}');`);
  const socket = new PGLiteSocketServer({ db, port: 0, host: "127.0.0.1" });
  await socket.start();
  process.env.DATABASE_URL = `postgres://postgres:postgres@${socket.getServerConn()}/postgres`;
  process.env.SESSION_SECRET = "isolated-migration-session-secret".repeat(2);
  process.env.DATA_ENCRYPTION_KEY = "isolated-migration-data-secret".repeat(2);
  try {
    await import("../scripts/migrate.js");
    const games = await db.query("SELECT slug,access_type FROM games ORDER BY slug");
    assert.deepEqual(games.rows, [
      { slug: "abbys-restless-heart", access_type: "free" },
      { slug: "free", access_type: "free" },
      { slug: "paid", access_type: "paid" },
    ]);
    const saved = (await db.query("SELECT payload,revision FROM cloud_saves")).rows[0];
    assert.match(saved.payload, /^enc\.v2\./);
    const { decryptSecret } = await import("../src/utils/secretCipher.js");
    assert.equal(
      decryptSecret(
        saved.payload,
        "save:00000000-0000-4000-8000-000000000001:00000000-0000-4000-8000-000000000002:default",
      ),
      "original-save",
    );
    assert.equal(
      (await db.query("SELECT count(*) AS count FROM schema_migrations")).rows[0].count,
      33,
    );
    assert.equal(
      (await db.query("SELECT count(*)::int AS count FROM site_page_access")).rows[0].count,
      21,
    );
    assert.equal(
      (await db.query("SELECT data_type FROM information_schema.columns WHERE table_name='site_updates' AND column_name='images'")).rows[0].data_type,
      "jsonb",
    );
    assert.equal(
      (
        await db.query(
          "SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'push_subscriptions' AND column_name = 'locale') AS present",
        )
      ).rows[0].present,
      true,
    );
    assert.equal(
      (await db.query("SELECT to_regclass('public.user_legal_acceptances') AS name")).rows[0].name,
      "user_legal_acceptances",
    );
    assert.equal(
      (await db.query(
        "SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'date_of_birth') AS present",
      )).rows[0].present,
      true,
    );
    assert.deepEqual(
      (await db.query(
        "SELECT column_name FROM information_schema.columns WHERE table_name = 'user_legal_acceptances' ORDER BY column_name",
      )).rows.map((row) => row.column_name),
      ["accepted_at", "id", "locale", "privacy_version", "terms_version", "user_id"],
    );
    assert.equal(
      (await db.query("SELECT to_regclass('public.special_thanks') AS name")).rows[0].name,
      "special_thanks",
    );
    assert.equal(
      (await db.query("SELECT title FROM games WHERE id='00000000-0000-4000-8000-000000000004'")).rows[0].title,
      "Averna",
    );
    assert.equal(
      (await db.query("SELECT description FROM achievements WHERE game_id='00000000-0000-4000-8000-000000000004' AND key='finish_story'")).rows[0].description,
      "Reach the end of Averna's journey.",
    );
    assert.deepEqual(
      (await db.query(
        "SELECT column_name FROM information_schema.columns WHERE table_name = 'game_preorders' AND column_name = ANY($1::text[]) ORDER BY column_name",
        [["confirmation_expires_at", "confirmation_token_hash", "confirmed_at"]],
      )).rows,
      [
        { column_name: "confirmation_expires_at" },
        { column_name: "confirmation_token_hash" },
        { column_name: "confirmed_at" },
      ],
    );
    assert.deepEqual(
      (await db.query(
        "SELECT column_name FROM information_schema.columns WHERE table_name = 'game_preorders' AND column_name = ANY($1::text[]) ORDER BY column_name",
        [["user_id"]],
      )).rows,
      [{ column_name: "user_id" }],
    );
    assert.deepEqual(
      (await db.query(
        "SELECT column_name FROM information_schema.columns WHERE table_name = 'game_preorders' AND column_name = ANY($1::text[]) ORDER BY column_name",
        [["reward_code"]],
      )).rows,
      [{ column_name: "reward_code" }],
    );
    assert.deepEqual(
      (await db.query(
        "SELECT column_name FROM information_schema.columns WHERE table_name = 'game_preorders' AND column_name = ANY($1::text[]) ORDER BY column_name",
        [["code_sent_at", "email_status"]],
      )).rows,
      [],
    );
    assert.equal(
      (await db.query("SELECT to_regclass('public.preorder_email_batches') AS name")).rows[0].name,
      null,
    );
    assert.equal(
      (await db.query("SELECT to_regclass('public.game_preorder_daily_limits') AS name")).rows[0].name,
      "game_preorder_daily_limits",
    );
    assert.equal(
      (await db.query("SELECT to_regclass('public.game_preorders_confirmation_token_uidx') AS name")).rows[0].name,
      "game_preorders_confirmation_token_uidx",
    );
    assert.equal(
      (await db.query(
        "SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_game_entitlements' AND column_name = 'hidden_from_library_at') AS present",
      )).rows[0].present,
      true,
    );
    await db.query(
      "UPDATE games SET download_url='https://downloads.example.test/' || repeat('x', 300) || '.zip' WHERE slug='free'",
    );
    assert(
      (await db.query("SELECT length(download_url) AS size FROM games WHERE slug='free'"))
        .rows[0].size > 255,
    );
    await db.query(
      "INSERT INTO content_events(event_type,entity_id) VALUES('game.updated','test'),('news.deleted','test'),('video.updated','test')",
    );
    await assert.rejects(
      db.query(
        "INSERT INTO content_events(event_type,entity_id) VALUES('unrecognized.event','test')",
      ),
    );
    assert.equal(
      (await db.query("SELECT to_regclass('public.news_translations') AS name")).rows[0]
        .name,
      null,
    );
    assert.deepEqual(
      (await db.query(
        "SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_name = ANY($1::text[]) ORDER BY table_name",
        [["career_applications", "careers", "site_updates"]],
      )).rows,
      [
        { table_name: "career_applications" },
        { table_name: "careers" },
        { table_name: "site_updates" },
      ],
    );
    assert.deepEqual(
      (await db.query(
        "SELECT column_name FROM information_schema.columns WHERE table_name='users' AND column_name = ANY($1::text[]) ORDER BY column_name",
        [["career_verified_at", "full_name"]],
      )).rows,
      [{ column_name: "career_verified_at" }, { column_name: "full_name" }],
    );
    assert.deepEqual(
      (await db.query(
        "SELECT column_name FROM information_schema.columns WHERE table_name='career_applications' AND column_name = ANY($1::text[]) ORDER BY column_name",
        [["decision_email_sent_at", "anonymized_at", "privacy_notice_version"]],
      )).rows,
      [
        { column_name: "anonymized_at" },
        { column_name: "decision_email_sent_at" },
        { column_name: "privacy_notice_version" },
      ],
    );
  } finally {
    await socket.stop();
    await db.close();
  }
});

test("removing the translation cache preserves original newswire posts", async () => {
  const db = await PGlite.create({ extensions: { pg_trgm } });
  try {
    await db.exec(
      await readFile(new URL("../src/database/schema.sql", import.meta.url), "utf8"),
    );
    await db.exec(
      await readFile(
        new URL("../src/database/migrations/011_news_translations.sql", import.meta.url),
        "utf8",
      ),
    );
    const post = (
      await db.query(
        "INSERT INTO news(title,slug,category,body) VALUES('Original','original-news','Devlog','<p>Original body</p>') RETURNING id",
      )
    ).rows[0];
    await db.query(
      "INSERT INTO news_translations(news_id,locale,scope,source_hash,payload,expires_at) VALUES($1,'pt-BR','detail',$2,'{}',now())",
      [post.id, "a".repeat(64)],
    );
    await db.exec(
      await readFile(
        new URL(
          "../src/database/migrations/012_remove_news_translations.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    assert.deepEqual(
      (await db.query("SELECT title,body FROM news WHERE id=$1", [post.id])).rows,
      [{ title: "Original", body: "<p>Original body</p>" }],
    );
    assert.equal(
      (await db.query("SELECT to_regclass('public.news_translations') AS name")).rows[0]
        .name,
      null,
    );
  } finally {
    await db.close();
  }
});
