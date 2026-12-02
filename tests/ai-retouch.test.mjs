import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";

import {
  AI_RETOUCH_PRESETS,
  BUILTIN_FALLBACK_IMAGE_MODEL,
  bytesToBase64,
  CLASSIC_FALLBACK_IMAGE_MODEL,
  DEFAULT_GEMINI_IMAGE_MODEL,
  inspectDataUrlFast,
  normalizeGeminiFileDownloadUrl,
} from "../functions/_lib/ai-retouch.js";
import { createSession } from "../functions/_lib/security.js";
import { onRequestPost as authBootstrap } from "../functions/api/auth/bootstrap.js";
import {
  onRequestGet as aiConfigGet,
  onRequestPost as aiConfigPost,
} from "../functions/api/admin/ai-config.js";
import {
  onRequestGet as aiRetouchGet,
  onRequestPost as aiRetouchPost,
} from "../functions/api/admin/photos/[id]/ai-retouch.js";

const ROOT = path.resolve(new URL("..", import.meta.url).pathname);

function createMockD1() {
  const db = new DatabaseSync(":memory:");
  for (const file of [
    "migrations/0001_init.sql",
    "migrations/0002_seed.sql",
    "migrations/0003_media_portal.sql",
    "migrations/0006_member_auth_and_reflections.sql",
    "migrations/0016_media_approval_workflow.sql",
    "migrations/0020_deep_member_media_event_control.sql",
    "migrations/0021_video_media_support.sql",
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
      const results = [];
      db.exec("BEGIN");
      try {
        for (const stmt of stmts) results.push(await stmt.run());
        db.exec("COMMIT");
        return results;
      } catch (err) {
        db.exec("ROLLBACK");
        throw err;
      }
    },
  };
}

function createMockKV() {
  const store = new Map();
  return {
    store,
    async put(key, value, opts = {}) {
      store.set(key, { value, metadata: opts.metadata || {} });
    },
    async getWithMetadata(key) {
      const hit = store.get(key);
      return hit ? { value: hit.value, metadata: hit.metadata } : { value: null, metadata: null };
    },
    async delete(key) {
      store.delete(key);
    },
  };
}

function makeReq(urlPath, { body = null, cookie = "" } = {}) {
  const headers = new Headers({
    Origin: "https://holarise.org",
    "CF-Connecting-IP": "198.51.100.22",
  });
  if (cookie) headers.set("Cookie", cookie);
  const init = { method: "POST", headers };
  if (body !== null) {
    headers.set("Content-Type", "application/json");
    init.body = JSON.stringify(body);
  }
  return new Request(`https://holarise.org${urlPath}`, init);
}

function extractCookie(res, name) {
  const raw = res.headers.get("Set-Cookie") || "";
  const m = raw.match(new RegExp(`${name}=([^;]+)`));
  return m ? `${name}=${m[1]}` : "";
}

const VALID_JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 1, 1, 0, 72]);
const VALID_JPEG_DATA_URL = `data:image/jpeg;base64,${bytesToBase64(VALID_JPEG_BYTES)}`;

test("AI Photo Retouch Studio: 1-click generates 3 authentic variants & applies chosen variant while preserving Drive original", async () => {
  const DB = createMockD1();
  const MEDIA_KV = createMockKV();
  const env = { DB, MEDIA_KV, GEMINI_API_KEY: "test-gemini-key" };
  const now = new Date().toISOString();

  const boot = await authBootstrap({
    request: makeReq("/api/auth/bootstrap", {
      body: { name: "Sole Admin", email: "203int64@holarise.org", password: "AdminPassword123!" },
    }),
    env,
  });
  const adminCookie = extractCookie(boot, "holarise_session");

  DB.rawDb
    .prepare(
      `INSERT INTO media_albums (id, slug, title, event_date, date_display, location, status, visibility, cover_url, sort_order, created_by, created_at, updated_at)
       VALUES ('alb-ai', 'holaheart-1', 'HolaHeart', '2026-11-15', '15/11/2026', 'Hòa Lạc', 'published', 'public', '/api/media/old-web.jpg', 1, 'admin', ?, ?)`
    )
    .run(now, now);

  DB.rawDb
    .prepare(
      `INSERT INTO media_photos (id, album_id, media_key, url, web_media_key, web_url, caption, alt, approval_status, media_type, created_at, updated_at)
       VALUES ('pho-1', 'alb-ai', 'drive:1AbCdEfGhIjKlMnOpQrSt', '/api/media/drive/1AbCdEfGhIjKlMnOpQrSt', 'old-web.jpg', '/api/media/old-web.jpg', 'Chia sẻ', 'Chia sẻ', 'approved', 'image', ?, ?)`
    )
    .run(now, now);

  await MEDIA_KV.put("media:old-web.jpg", VALID_JPEG_BYTES.buffer, {
    metadata: { contentType: "image/jpeg" },
  });

  // 1. Guest blocked with 401
  const guestRes = await aiRetouchPost({
    request: makeReq("/api/admin/photos/pho-1/ai-retouch", { body: { action: "generate" } }),
    params: { id: "pho-1" },
    env,
  });
  assert.equal(guestRes.status, 401);

  // 2. Missing GEMINI_API_KEY returns clean 503
  const noKeyRes = await aiRetouchPost({
    request: makeReq("/api/admin/photos/pho-1/ai-retouch", {
      cookie: adminCookie,
      body: { action: "generate", imageDataUrl: VALID_JPEG_DATA_URL },
    }),
    params: { id: "pho-1" },
    env: { DB, MEDIA_KV },
  });
  assert.equal(noKeyRes.status, 503);

  // 3. Generate 3 variants via mocked Gemini Interactions REST API
  const seenCalls = [];
  const mockGeminiFetch = async (url, init) => {
    seenCalls.push({ url, headers: init.headers, body: JSON.parse(init.body) });
    return new Response(
      JSON.stringify({
        id: "int_123",
        status: "completed",
        steps: [
          {
            outputs: [
              {
                type: "image",
                mime_type: "image/jpeg",
                data: bytesToBase64(VALID_JPEG_BYTES),
              },
            ],
          },
        ],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  };

  const genRes = await aiRetouchPost({
    request: makeReq("/api/admin/photos/pho-1/ai-retouch", {
      cookie: adminCookie,
      body: { action: "generate", imageDataUrl: VALID_JPEG_DATA_URL },
    }),
    params: { id: "pho-1" },
    env,
    fetchImpl: mockGeminiFetch,
  });
  assert.equal(genRes.status, 200);
  const genData = await genRes.json();
  assert.equal(genData.variants.length, AI_RETOUCH_PRESETS.length);
  assert.equal(seenCalls.length, 3);
  assert.equal(seenCalls[0].headers["x-goog-api-key"], "test-gemini-key");
  assert.equal(seenCalls[0].headers["Api-Revision"], "2026-05-20");
  assert.equal(seenCalls[0].body.model, "gemini-nano-banana-2.1");
  assert.deepEqual(seenCalls[0].body.response_format, {
    type: "image",
    mime_type: "image/jpeg",
    image_size: "2K",
  });

  // 3b. Generate 4K single-preset with explicit aspect_ratio (16:9)
  seenCalls.length = 0;
  const gen4kRes = await aiRetouchPost({
    request: makeReq("/api/admin/photos/pho-1/ai-retouch", {
      cookie: adminCookie,
      body: {
        action: "generate",
        imageDataUrl: VALID_JPEG_DATA_URL,
        imageSize: "4K",
        aspectRatio: "16:9",
        presetId: "cinematic_deep",
      },
    }),
    params: { id: "pho-1" },
    env,
    fetchImpl: mockGeminiFetch,
  });
  assert.equal(gen4kRes.status, 200);
  const gen4kData = await gen4kRes.json();
  assert.equal(gen4kData.imageSize, "4K");
  assert.equal(gen4kData.aspectRatio, "16:9");
  assert.equal(gen4kData.variants.length, 1);
  assert.equal(gen4kData.variants[0].id, "cinematic_deep");
  assert.equal(seenCalls.length, 1);
  assert.deepEqual(seenCalls[0].body.response_format, {
    type: "image",
    mime_type: "image/jpeg",
    image_size: "4K",
    aspect_ratio: "16:9",
  });

  // 4. Apply rejects spoofed non-image bytes (magic bytes guard)
  const badApply = await aiRetouchPost({
    request: makeReq("/api/admin/photos/pho-1/ai-retouch", {
      cookie: adminCookie,
      body: {
        action: "apply",
        presetId: "warm_film",
        imageDataUrl: `data:image/jpeg;base64,${btoa("<svg onload=alert(1)>")}`,
      },
    }),
    params: { id: "pho-1" },
    env,
  });
  assert.equal(badApply.status, 415);

  DB.rawDb
    .prepare(
      `INSERT INTO admin_users (id, email, name, role, password_hash, password_salt, created_at)
       VALUES ('media-ctv', 'media-ctv@example.org', 'CTV Hình ảnh', 'media', 'mock', 'mock', ?)`
    )
    .run(now);
  const contributor = await createSession(DB, "media-ctv");
  const rejectedApply = await aiRetouchPost({
    request: makeReq("/api/admin/photos/pho-1/ai-retouch", {
      cookie: `holarise_session=${contributor.rawToken}`,
      body: { action: "apply", imageDataUrl: VALID_JPEG_DATA_URL },
    }),
    params: { id: "pho-1" },
    env,
  });
  assert.equal(rejectedApply.status, 403);

  // 5. Apply valid retouched variant -> writes to MEDIA_KV, deletes old-web.jpg, preserves Drive original, updates album cover
  const applyRes = await aiRetouchPost({
    request: makeReq("/api/admin/photos/pho-1/ai-retouch", {
      cookie: adminCookie,
      body: {
        action: "apply",
        presetId: "warm_film",
        imageDataUrl: genData.variants[0].dataUrl,
      },
    }),
    params: { id: "pho-1" },
    env,
  });
  assert.equal(applyRes.status, 200);
  const applyData = await applyRes.json();
  assert.equal(applyData.preservedDriveOriginal, true);
  assert.equal(applyData.item.url, "/api/media/drive/1AbCdEfGhIjKlMnOpQrSt");
  assert.match(applyData.item.webUrl, /^\/api\/media\/ai-/);
  assert.equal(MEDIA_KV.store.has("media:old-web.jpg"), false);
  assert.equal(MEDIA_KV.store.has(`media:${applyData.item.webMediaKey}`), true);

  const albAfter = DB.rawDb.prepare("SELECT cover_url FROM media_albums WHERE id = 'alb-ai'").get();
  assert.equal(albAfter.cover_url, applyData.item.webUrl);

  DB.rawDb
    .prepare(
      `INSERT INTO media_photos (id, album_id, media_key, url, web_media_key, web_url, approval_status, created_at, updated_at)
       VALUES ('pho-kv', 'alb-ai', 'source.jpg', '/api/media/source.jpg', 'source.jpg', '/api/media/source.jpg', 'pending', ?, ?)`
    )
    .run(now, now);
  await MEDIA_KV.put("media:source.jpg", VALID_JPEG_BYTES.buffer, { metadata: { contentType: "image/jpeg" } });
  const editedBytes = new Uint8Array([...VALID_JPEG_BYTES, 0xff]);
  const editedDataUrl = `data:image/jpeg;base64,${bytesToBase64(editedBytes)}`;
  const kvApplyRes = await aiRetouchPost({
    request: makeReq("/api/admin/photos/pho-kv/ai-retouch", {
      cookie: adminCookie,
      body: { action: "apply", imageDataUrl: editedDataUrl },
    }),
    params: { id: "pho-kv" },
    env,
  });
  assert.equal(kvApplyRes.status, 200);
  const kvApplyData = await kvApplyRes.json();
  assert.equal(kvApplyData.item.mediaKey, "source.jpg");
  assert.equal(kvApplyData.item.url, "/api/media/source.jpg");
  assert.equal(kvApplyData.item.approvalStatus, "pending");
  assert.equal(MEDIA_KV.store.has("media:source.jpg"), true);

  const fromStorageRes = await aiRetouchPost({
    request: makeReq("/api/admin/photos/pho-kv/ai-retouch", {
      cookie: adminCookie,
      body: { action: "generate", presetId: "warm_film" },
    }),
    params: { id: "pho-kv" },
    env,
    fetchImpl: mockGeminiFetch,
  });
  assert.equal(fromStorageRes.status, 200);
  assert.equal(seenCalls.at(-1).body.input[1].data, bytesToBase64(VALID_JPEG_BYTES));

  // 6. Multi-key rotation + automatic 429 fallback + safe GET slots (never exposes raw keys)
  const multiEnv = {
    DB,
    MEDIA_KV,
    GEMINI_API_KEY: "key-alpha-1111",
    GEMINI_API_KEY_2: "key-beta-2222",
    GEMINI_API_KEYS: "key-gamma-3333, key-alpha-1111",
  };
  const statusRes = await aiRetouchGet({
    request: new Request("https://holarise.org/api/admin/photos/pho-1/ai-retouch", {
      headers: { Cookie: adminCookie },
    }),
    params: { id: "pho-1" },
    env: multiEnv,
  });
  assert.equal(statusRes.status, 200);
  const statusData = await statusRes.json();
  assert.equal(statusData.keyCount, 3);
  assert.equal(statusData.slots.length, 3);
  assert.equal(statusData.canApply, true);
  assert.equal(JSON.stringify(statusData).includes("key-alpha-1111"), false);

  const rotatedSlots = await Promise.all(AI_RETOUCH_PRESETS.map(async (preset) => {
    const res = await aiRetouchPost({
      request: makeReq("/api/admin/photos/pho-1/ai-retouch", {
        cookie: adminCookie,
        body: { action: "generate", imageDataUrl: VALID_JPEG_DATA_URL, presetId: preset.id },
      }),
      params: { id: "pho-1" },
      env: multiEnv,
      fetchImpl: mockGeminiFetch,
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    return body.variants[0].usedSlotId;
  }));
  assert.deepEqual(rotatedSlots, ["key-1", "key-2", "key-3"]);

  const triedKeys = [];
  const fallbackFetch = async (_url, init) => {
    const k = init.headers["x-goog-api-key"];
    triedKeys.push(k);
    if (k === "key-alpha-1111") {
      return new Response("RESOURCE_EXHAUSTED", { status: 429 });
    }
    return new Response(
      JSON.stringify({
        steps: [{ outputs: [{ type: "image", mime_type: "image/jpeg", data: bytesToBase64(VALID_JPEG_BYTES) }] }],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  };

  const fbRes = await aiRetouchPost({
    request: makeReq("/api/admin/photos/pho-1/ai-retouch", {
      cookie: adminCookie,
      body: {
        action: "generate",
        imageDataUrl: VALID_JPEG_DATA_URL,
        imageSize: "4K",
        presetId: "warm_film",
        providerSlot: "key-1",
      },
    }),
    params: { id: "pho-1" },
    env: multiEnv,
    fetchImpl: fallbackFetch,
  });
  assert.equal(fbRes.status, 200);
  const fbData = await fbRes.json();
  assert.deepEqual(triedKeys, ["key-alpha-1111", "key-beta-2222"]);
  assert.equal(fbData.variants[0].usedSlotId, "key-2");

  const formatAttempts = [];
  const liteRes = await aiRetouchPost({
    request: makeReq("/api/admin/photos/pho-1/ai-retouch", {
      cookie: adminCookie,
      body: {
        action: "generate",
        imageDataUrl: VALID_JPEG_DATA_URL,
        imageSize: "4K",
        aspectRatio: "4:5",
        presetId: "warm_film",
      },
    }),
    params: { id: "pho-1" },
    env,
    fetchImpl: async (url, init) => {
      const { model, response_format: format } = JSON.parse(init.body);
      formatAttempts.push([model, format]);
      if (model === DEFAULT_GEMINI_IMAGE_MODEL) {
        return new Response("unavailable", { status: 503 });
      }
      if (format.mime_type) return new Response("invalid response_format.mime_type", { status: 400 });
      return mockGeminiFetch(url, init);
    },
  });
  assert.equal(liteRes.status, 200);
  const liteData = await liteRes.json();
  assert.deepEqual(formatAttempts, [
    [DEFAULT_GEMINI_IMAGE_MODEL, { type: "image", image_size: "4K", aspect_ratio: "4:5", mime_type: "image/jpeg" }],
    [BUILTIN_FALLBACK_IMAGE_MODEL, { type: "image", image_size: "1K", aspect_ratio: "4:5", mime_type: "image/jpeg" }],
    [BUILTIN_FALLBACK_IMAGE_MODEL, { type: "image", image_size: "1K", aspect_ratio: "4:5" }],
  ]);
  assert.equal(liteData.requestedImageSize, "4K");
  assert.equal(liteData.imageSize, "1K");
  assert.equal(liteData.variants[0].imageSize, "1K");
  assert.equal(liteData.variants[0].usedModel, BUILTIN_FALLBACK_IMAGE_MODEL);

  // 7. Admin D1 AI Config: add keys, never leak raw key, save defaults, retouch uses D1 key without env secret, remove key
  const noEnv = { DB, MEDIA_KV };
  const addKeyRes = await aiConfigPost({
    request: makeReq("/api/admin/ai-config", {
      cookie: adminCookie,
      body: {
        action: "add_key",
        label: "Gemini Chính",
        apiKeys: "AIzaAdminSecretKey_9999\nAIzaAdminBackupKey_8888",
      },
    }),
    env: noEnv,
  });
  assert.equal(addKeyRes.status, 200);
  const addKeyData = await addKeyRes.json();
  assert.equal(addKeyData.added, 2);
  assert.equal(addKeyData.keyCount, 2);

  const cfgGetRes = await aiConfigGet({
    request: new Request("https://holarise.org/api/admin/ai-config", { headers: { Cookie: adminCookie } }),
    env: noEnv,
  });
  assert.equal(cfgGetRes.status, 200);
  const cfgData = await cfgGetRes.json();
  assert.equal(cfgData.keyCount, 2);
  assert.equal(JSON.stringify(cfgData).includes("AIzaAdminSecretKey_9999"), false);

  const defSaveRes = await aiConfigPost({
    request: makeReq("/api/admin/ai-config", {
      cookie: adminCookie,
      body: {
        action: "save_defaults",
        model: "gemini-nano-banana-2.1",
        defaultImageSize: "4K",
        defaultAspectRatio: "4:5",
        defaultSlogan: "HolaRise · Hòa Lạc",
      },
    }),
    env: noEnv,
  });
  assert.equal(defSaveRes.status, 200);

  let usedAdminKey = "";
  const adminKeyFetch = async (_url, init) => {
    usedAdminKey = init.headers["x-goog-api-key"];
    return new Response(
      JSON.stringify({
        steps: [{ outputs: [{ type: "image", mime_type: "image/jpeg", data: bytesToBase64(VALID_JPEG_BYTES) }] }],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  };
  const d1RetouchRes = await aiRetouchPost({
    request: makeReq("/api/admin/photos/pho-1/ai-retouch", {
      cookie: adminCookie,
      body: { action: "generate", imageDataUrl: VALID_JPEG_DATA_URL, presetId: "warm_film" },
    }),
    params: { id: "pho-1" },
    env: noEnv,
    fetchImpl: adminKeyFetch,
  });
  assert.equal(d1RetouchRes.status, 200);
  assert.equal(usedAdminKey, "AIzaAdminSecretKey_9999");

  const rmRes = await aiConfigPost({
    request: makeReq("/api/admin/ai-config", {
      cookie: adminCookie,
      body: { action: "remove_key", keyId: cfgData.slots[0].id },
    }),
    env: noEnv,
  });
  assert.equal(rmRes.status, 200);
  const rmData = await rmRes.json();
  assert.equal(rmData.keyCount, 1);

  // Verify O(1) header-only data-URL inspector & secondary fallback model + binary mode
  const fastInfo = inspectDataUrlFast(VALID_JPEG_DATA_URL);
  assert.equal(fastInfo?.mime, "image/jpeg");
  assert.equal(fastInfo?.byteLength, VALID_JPEG_BYTES.byteLength);
  assert.equal(fastInfo?.headerBytes[0], 0xff);
  assert.equal(fastInfo?.headerBytes[1], 0xd8);

  // 8. Verify SSRF-safe URI normalizer & hybrid delivery:"uri" binary streaming
  assert.equal(
    normalizeGeminiFileDownloadUrl("files/abc-123"),
    "https://generativelanguage.googleapis.com/v1beta/files/abc-123:download?alt=media"
  );
  assert.equal(normalizeGeminiFileDownloadUrl("https://evil.example/steal"), "");
  assert.equal(normalizeGeminiFileDownloadUrl("http://generativelanguage.googleapis.com/v1beta/files/x"), "");

  const uriStreamCalls = [];
  const uriDeliveryFetch = async (url, init) => {
    uriStreamCalls.push({ url: String(url), method: init?.method || "GET", body: init?.body ? JSON.parse(init.body) : null });
    if (String(url).includes("/interactions")) {
      const body = JSON.parse(init.body);
      if (body.model === DEFAULT_GEMINI_IMAGE_MODEL) {
        return new Response("not found", { status: 404 });
      }
      return new Response(
        JSON.stringify({
          output_image: {
            type: "image",
            mime_type: "image/jpeg",
            uri: "files/retouch-4k-99",
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    assert.equal(String(url), "https://generativelanguage.googleapis.com/v1beta/files/retouch-4k-99:download?alt=media");
    assert.equal(init.headers["x-goog-api-key"], "AIzaAdminBackupKey_8888");
    return new Response(VALID_JPEG_BYTES, {
      status: 200,
      headers: { "Content-Type": "image/jpeg" },
    });
  };
  const binRes = await aiRetouchPost({
    request: makeReq("/api/admin/photos/pho-1/ai-retouch", {
      cookie: adminCookie,
      body: {
        action: "generate",
        imageDataUrl: VALID_JPEG_DATA_URL,
        presetId: "warm_film",
        imageSize: "4K",
        responseMode: "binary",
      },
    }),
    params: { id: "pho-1" },
    env: noEnv,
    fetchImpl: uriDeliveryFetch,
  });
  assert.equal(binRes.status, 200);
  assert.equal(binRes.headers.get("X-AI-Mode"), "binary");
  assert.equal(binRes.headers.get("Content-Type"), "image/jpeg");
  assert.equal(binRes.headers.get("X-AI-Model"), BUILTIN_FALLBACK_IMAGE_MODEL);
  assert.equal(binRes.headers.get("X-AI-Image-Size"), "1K");
  assert.equal(binRes.headers.get("X-AI-Preset-Id"), "warm_film");
  const outBytes = new Uint8Array(await binRes.arrayBuffer());
  assert.deepEqual(outBytes, VALID_JPEG_BYTES);
  assert.equal(uriStreamCalls[0].body.response_format.delivery, "uri");

  // 9. Verify zero-copy raw-json passthrough when Gemini returns large (>32 KB) inline base64 JSON
  const largePayloadB64 = "A".repeat(48 * 1024);
  const largeInlineFetch = async () =>
    new Response(
      JSON.stringify({
        steps: [{ outputs: [{ type: "image", mime_type: "image/jpeg", data: largePayloadB64 }] }],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  const largeRes = await aiRetouchPost({
    request: makeReq("/api/admin/photos/pho-1/ai-retouch", {
      cookie: adminCookie,
      body: {
        action: "generate",
        imageDataUrl: VALID_JPEG_DATA_URL,
        presetId: "warm_film",
        imageSize: "4K",
        responseMode: "binary",
      },
    }),
    params: { id: "pho-1" },
    env: noEnv,
    fetchImpl: largeInlineFetch,
  });
  assert.equal(largeRes.status, 200);
  assert.equal(largeRes.headers.get("X-AI-Mode"), "raw-json");
  assert.equal(largeRes.headers.get("X-AI-Model"), DEFAULT_GEMINI_IMAGE_MODEL);
  const largeParsed = await largeRes.json();
  assert.equal(largeParsed.steps[0].outputs[0].data.length, largePayloadB64.length);

  // 10. Verify delivery param 400 retry -> zero-copy raw-json passthrough
  const deliveryRetryFormats = [];
  const delivery400Fetch = async (_url, init) => {
    const body = JSON.parse(init.body);
    deliveryRetryFormats.push(body.response_format);
    if (body.response_format?.delivery) {
      return new Response("Unknown field response_format.delivery", { status: 400 });
    }
    return new Response(
      JSON.stringify({
        output_image: { type: "image", mime_type: "image/jpeg", data: bytesToBase64(VALID_JPEG_BYTES) },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  };
  const deliveryRetryRes = await aiRetouchPost({
    request: makeReq("/api/admin/photos/pho-1/ai-retouch", {
      cookie: adminCookie,
      body: {
        action: "generate",
        imageDataUrl: VALID_JPEG_DATA_URL,
        presetId: "warm_film",
        imageSize: "2K",
        responseMode: "binary",
      },
    }),
    params: { id: "pho-1" },
    env: noEnv,
    fetchImpl: delivery400Fetch,
  });
  assert.equal(deliveryRetryRes.status, 200);
  assert.equal(deliveryRetryRes.headers.get("X-AI-Mode"), "raw-json");
  assert.equal(deliveryRetryFormats.length, 2);
  assert.equal(deliveryRetryFormats[0].delivery, "uri");
  assert.equal(deliveryRetryFormats[1].delivery, undefined);

  // 11. Verify automatic fallback to classic generateContent in both JSON and zero-copy stream modes
  const gcUrls = [];
  const interactionsFailGcPass = async (url) => {
    gcUrls.push(String(url));
    if (String(url).includes("/interactions")) {
      return new Response("interactions disabled", { status: 403 });
    }
    return new Response(
      JSON.stringify({
        candidates: [
          {
            content: {
              parts: [{ inlineData: { mimeType: "image/jpeg", data: bytesToBase64(VALID_JPEG_BYTES) } }],
            },
          },
        ],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  };
  const gcRes = await aiRetouchPost({
    request: makeReq("/api/admin/photos/pho-1/ai-retouch", {
      cookie: adminCookie,
      body: { action: "generate", imageDataUrl: VALID_JPEG_DATA_URL, presetId: "warm_film", imageSize: "1K" },
    }),
    params: { id: "pho-1" },
    env: noEnv,
    fetchImpl: interactionsFailGcPass,
  });
  assert.equal(gcRes.status, 200);
  assert.ok(gcUrls.some((u) => u.includes(`${CLASSIC_FALLBACK_IMAGE_MODEL}:generateContent`)));

  const gcStreamRes = await aiRetouchPost({
    request: makeReq("/api/admin/photos/pho-1/ai-retouch", {
      cookie: adminCookie,
      body: {
        action: "generate",
        imageDataUrl: VALID_JPEG_DATA_URL,
        presetId: "warm_film",
        imageSize: "1K",
        responseMode: "binary",
      },
    }),
    params: { id: "pho-1" },
    env: noEnv,
    fetchImpl: interactionsFailGcPass,
  });
  assert.equal(gcStreamRes.status, 200);
  assert.equal(gcStreamRes.headers.get("X-AI-Mode"), "raw-json");
  assert.equal(gcStreamRes.headers.get("X-AI-Model"), CLASSIC_FALLBACK_IMAGE_MODEL);
  const gcStreamJson = await gcStreamRes.json();
  assert.equal(
    gcStreamJson.candidates[0].content.parts[0].inlineData.data,
    bytesToBase64(VALID_JPEG_BYTES)
  );
});
