import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";

import {
  createSession,
  ensureEventFeedbackSchema,
  SESSION_COOKIE_NAME,
} from "../functions/_lib/security.js";
import { onRequestGet as getScreenshot } from "../functions/api/admin/bug-screenshot/[id].js";
import { onRequestGet as listFeedback } from "../functions/api/admin/event-feedback/index.js";
import { onRequestPatch as updateFeedback } from "../functions/api/admin/event-feedback/[id].js";
import { onRequestGet as getMessages } from "../functions/api/chat/messages.js";
import { onRequestGet as listThreads } from "../functions/api/chat/threads.js";

const origin = "https://holarise.org";
const startedAt = "2026-11-30T09:00:00.000Z";

async function createFixture(t) {
  const sqlite = new DatabaseSync(":memory:");
  t.after(() => sqlite.close());
  for (const file of [
    "0001_init.sql",
    "0006_member_auth_and_reflections.sql",
    "0025_companion_chat_and_capabilities.sql",
  ]) {
    sqlite.exec(readFileSync(new URL(`../migrations/${file}`, import.meta.url), "utf8"));
  }

  const DB = {
    prepare(sql) {
      function statement(args) {
        return {
          bind: (...values) => statement(values),
          async first() {
            return sqlite.prepare(sql).get(...args) ?? null;
          },
          async all() {
            return { results: sqlite.prepare(sql).all(...args) };
          },
          async run() {
            const { changes } = sqlite.prepare(sql).run(...args);
            return { success: true, meta: { changes: Number(changes) } };
          },
        };
      }
      return statement([]);
    },
  };

  const insertAdmin = sqlite.prepare(
    "INSERT INTO admin_users (id, email, name, role, password_hash, password_salt, created_at) VALUES (?, ?, ?, ?, '', '', ?)"
  );
  insertAdmin.run("owner", "owner@example.test", "Owner", "super_admin", startedAt);
  insertAdmin.run("editor", "editor@example.test", "Editor", "editor", startedAt);
  insertAdmin.run("other", "other@example.test", "Other", "super_admin", startedAt);
  const cookies = Object.fromEntries(await Promise.all(
    ["owner", "editor", "other"].map(async (id) => [
      id,
      `${SESSION_COOKIE_NAME}=${(await createSession(DB, id)).rawToken}`,
    ])
  ));

  const env = {
    DB,
    SOLE_ADMIN_PREFIX: "owner",
    MEDIA_KV: {
      async getWithMetadata() {
        return { value: Uint8Array.of(1, 2, 3), metadata: { contentType: "image/png" } };
      },
    },
  };
  await ensureEventFeedbackSchema(DB);

  function query(handler, path, role, { method = "GET", body, params } = {}) {
    const headers = new Headers({ Origin: origin });
    if (role) headers.set("Cookie", cookies[role]);
    if (body) headers.set("Content-Type", "application/json");
    return handler({
      env,
      params,
      request: new Request(origin + path, { headers, method, body: body && JSON.stringify(body) }),
    });
  }

  function addThread(id, status = "open") {
    sqlite.prepare(
      "INSERT INTO chat_threads (id, status, last_message_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?)"
    ).run(id, status, startedAt, startedAt, startedAt);
  }

  function addMessage(id, thread, sender, writtenAt = startedAt, { kind = "text", internal = 0 } = {}) {
    sqlite.prepare(
      "INSERT INTO chat_messages (id, thread_id, sender_type, msg_kind, body, is_internal, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
    ).run(id, thread, sender, kind, `Private message ${id}`, internal, writtenAt);
  }

  return { sqlite, query, addThread, addMessage };
}

test("Intake content and feedback attachment require the configured Super Admin", async (t) => {
  const { sqlite, query, addThread, addMessage } = await createFixture(t);
  addThread("member-conversation");
  addMessage("original", "member-conversation", "member");
  sqlite.prepare("INSERT INTO event_feedbacks (id, content, created_at, updated_at) VALUES (?, ?, ?, ?)")
    .run("feedback-1", "Private feedback", startedAt, startedAt);

  const endpoints = [
    [listThreads, "/api/chat/threads?scope=admin"],
    [getMessages, "/api/chat/messages?threadId=member-conversation&perspective=admin&peek=1"],
    [getMessages, "/api/chat/messages?threadId=member-conversation&peek=1"],
    [listFeedback, "/api/admin/event-feedback"],
    [getScreenshot, "/api/admin/bug-screenshot/screenshot-1", { params: { id: "screenshot-1" } }],
    [updateFeedback, "/api/admin/event-feedback/feedback-1", {
      method: "PATCH", body: { status: "read" }, params: { id: "feedback-1" },
    }],
  ];

  for (const [handler, path, options] of endpoints) {
    for (const role of ["editor", "other"]) {
      const response = await query(handler, path, role, options);
      assert.equal(response.status, 403, `${role} should be denied on ${path}`);
      assert.doesNotMatch(await response.text(), /Private (feedback|message)/);
    }
    const ownerResponse = await query(handler, path, "owner", options);
    assert.equal(ownerResponse.status, 200, `owner should be allowed on ${path}`);
  }
});

test("Intake needs-reply queue counts customer messages with no later reply", async (t) => {
  const { query, addThread, addMessage } = await createFixture(t);
  const later = "2026-11-30T09:01:00.000Z";
  addThread("empty");
  addThread("role-only");
  addMessage("grant", "role-only", "admin", startedAt, { kind: "capability_card" });
  addThread("waiting");
  addMessage("guest-question", "waiting", "guest");
  addMessage("internal-note", "waiting", "admin", later, { internal: 1 });
  addThread("answered");
  addMessage("member-question", "answered", "member");
  addMessage("public-answer", "answered", "admin", later);
  addThread("resolved", "resolved");
  addMessage("resolved-question", "resolved", "member");

  const response = await query(listThreads, "/api/chat/threads?scope=admin&needsReply=1", "owner");
  assert.equal(response.status, 200);
  const { threads } = await response.json();
  assert.deepEqual(threads.map(({ id }) => id), ["waiting"]);
});
