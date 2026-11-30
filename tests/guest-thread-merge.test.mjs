import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

import { GUEST_CHAT_COOKIE_NAME, mergeGuestThreadsToMember } from "../functions/_lib/chat.js";
import { sha256Hex } from "../functions/_lib/security.js";

const ROOT = path.resolve(new URL("..", import.meta.url).pathname);

function createMockD1() {
  const db = new DatabaseSync(":memory:");
  for (const file of [
    "migrations/0001_init.sql",
    "migrations/0006_member_auth_and_reflections.sql",
    "migrations/0025_companion_chat_and_capabilities.sql",
  ]) {
    db.exec(fs.readFileSync(path.join(ROOT, file), "utf8"));
  }
  class Stmt {
    constructor(sql, params = []) {
      this.sql = sql;
      this.params = params;
    }
    bind(...params) {
      return new Stmt(this.sql, params);
    }
    async first() {
      return db.prepare(this.sql).get(...this.params) ?? null;
    }
    async all() {
      return { results: db.prepare(this.sql).all(...this.params) };
    }
    async run() {
      const r = db.prepare(this.sql).run(...this.params);
      return { success: true, meta: { changes: Number(r.changes || 0) } };
    }
  }
  return {
    rawDb: db,
    prepare: (sql) => new Stmt(sql),
    async batch(stmts) {
      const out = [];
      for (const s of stmts) out.push(await s.run());
      return out;
    },
  };
}

function requestWithCookie(cookie = "") {
  const headers = new Headers();
  if (cookie) headers.set("Cookie", cookie);
  return new Request("https://holarise.org/api/chat/threads", { headers });
}

test("Guest threads merge into a member only when this browser owns the guest token", async () => {
  const DB = createMockD1();
  const now = new Date().toISOString();
  const ownToken = "a".repeat(48);
  const otherToken = "b".repeat(48);
  const insert = `INSERT INTO chat_threads
    (id, kind, guest_contact_norm, guest_token_hash, last_message_at, created_at, updated_at)
    VALUES (?, 'event_support', ?, ?, ?, ?, ?)`;
  await DB.prepare(insert).bind("t-own", "guest@example.com", await sha256Hex(ownToken), now, now, now).run();
  await DB.prepare(insert).bind("t-other", "guest@example.com", await sha256Hex(otherToken), now, now, now).run();

  const member = { id: "m-1", email: "guest@example.com", phone_norm: "" };

  assert.equal(await mergeGuestThreadsToMember(DB, member, requestWithCookie()), 0);

  const merged = await mergeGuestThreadsToMember(
    DB,
    member,
    requestWithCookie(`${GUEST_CHAT_COOKIE_NAME}=${ownToken}`)
  );
  assert.equal(merged, 1);

  const rows = DB.rawDb.prepare("SELECT id, member_id FROM chat_threads ORDER BY id").all();
  assert.deepEqual(
    rows.map((r) => [r.id, r.member_id]),
    [
      ["t-other", ""],
      ["t-own", "m-1"],
    ]
  );
});
