/**
 * Authentic Documentary AI Photo Retouch helper using Gemini Interactions REST API.
 * Strictly enforces HolaRise AGENTS.md Tầng 1 & Tầng 3:
 *   - Post-processes REAL event photographs only (light, dynamic range, film color grading).
 *   - NEVER invents, adds, removes, or distorts people, faces, expressions, or real locations.
 */

export const DEFAULT_GEMINI_IMAGE_MODEL = "gemini-nano-banana-2.1";
export const SECONDARY_FALLBACK_IMAGE_MODEL = "gemini-3.1-flash-image"; // Deprecated upstream; kept exported for compatibility
export const BUILTIN_FALLBACK_IMAGE_MODEL = "gemini-3.1-flash-lite-image";
export const CLASSIC_FALLBACK_IMAGE_MODEL = "gemini-2.5-flash-image";
export const LEGACY_FALLBACK_IMAGE_MODEL = "gemini-2.0-flash-exp-image-generation";
export const GEMINI_INTERACTIONS_URL = "https://generativelanguage.googleapis.com/v1beta/interactions";
export const GEMINI_MODELS_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models";
export const GEMINI_FILES_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";
export const GEMINI_API_REVISION = "2026-05-20";
const STREAM_PEEK_LIMIT_BYTES = 32 * 1024; // 32 KB ceiling to detect small URI JSON vs large inline base64 JSON
const ERROR_SNIPPET_LIMIT_BYTES = 512;
export const AI_CONFIG_SETTING_KEY = "ai_image_config";
export const DEFAULT_BRAND_SLOGAN = "Together We Rise, Together We Serve.";

export const ALLOWED_IMAGE_SIZES = ["1K", "2K", "4K"];
export const DEFAULT_IMAGE_SIZE = "2K";
export const ALLOWED_ASPECT_RATIOS = ["auto", "16:9", "4:5", "3:2", "1:1", "9:16"];

export function normalizeImageSize(raw) {
  const val = String(raw || "").trim().toUpperCase();
  return ALLOWED_IMAGE_SIZES.includes(val) ? val : DEFAULT_IMAGE_SIZE;
}

export function normalizeAspectRatio(raw) {
  const val = String(raw || "").trim().toLowerCase();
  if (!val || val === "auto") return "auto";
  return ALLOWED_ASPECT_RATIOS.includes(val) ? val : "auto";
}

/**
 * Collects all configured Gemini API keys from env without ever exposing raw secrets to the client.
 * Supports:
 *   - GEMINI_API_KEYS="key1,key2,key3" (comma or newline separated)
 *   - GEMINI_API_KEY, GEMINI_API_KEY_2 .. GEMINI_API_KEY_5
 */
export function resolveGeminiKeyPool(env) {
  const rawEntries = [];
  const primary = String(env?.GEMINI_API_KEY || "").trim();
  if (primary) rawEntries.push({ key: primary, source: "GEMINI_API_KEY" });

  for (let i = 2; i <= 5; i += 1) {
    const k = String(env?.[`GEMINI_API_KEY_${i}`] || "").trim();
    if (k) rawEntries.push({ key: k, source: `GEMINI_API_KEY_${i}` });
  }

  const multi = String(env?.GEMINI_API_KEYS || "").trim();
  if (multi) {
    for (const part of multi.split(/[\r\n,;]+/)) {
      const k = part.trim();
      if (k) rawEntries.push({ key: k, source: "GEMINI_API_KEYS" });
    }
  }

  const seen = new Set();
  const pool = [];
  for (const entry of rawEntries) {
    if (seen.has(entry.key)) continue;
    seen.add(entry.key);
    const idx = pool.length + 1;
    const tail = entry.key.length >= 4 ? entry.key.slice(-4) : "****";
    pool.push({
      id: `key-${idx}`,
      label: `Gemini #${idx} (…${tail})`,
      source: entry.source,
      key: entry.key,
    });
  }
  return pool;
}

export function getPublicKeySlots(pool) {
  return (pool || []).map(({ id, label, source, masked, removable, addedAt }) => ({
    id,
    label,
    source,
    masked: masked || "",
    removable: Boolean(removable),
    addedAt: addedAt || "",
  }));
}

export async function loadAdminAiConfig(db) {
  const empty = {
    keys: [],
    model: "",
    fallbackModel: "",
    defaultImageSize: "",
    defaultAspectRatio: "auto",
    defaultSlogan: DEFAULT_BRAND_SLOGAN,
  };
  if (!db) return empty;
  try {
    const row = await db
      .prepare("SELECT value FROM settings WHERE key = ?")
      .bind(AI_CONFIG_SETTING_KEY)
      .first();
    if (!row?.value) return empty;
    const parsed = JSON.parse(row.value);
    if (!parsed || typeof parsed !== "object") return empty;
    const keys = Array.isArray(parsed.keys)
      ? parsed.keys
          .filter((k) => k && typeof k.key === "string" && k.key.trim().length >= 8)
          .map((k) => ({
            id: String(k.id || `adm-${crypto.randomUUID().slice(0, 8)}`),
            label: String(k.label || "").trim().slice(0, 60),
            key: String(k.key).trim(),
            addedAt: String(k.addedAt || ""),
          }))
      : [];
    return {
      keys,
      model: String(parsed.model || "").trim().slice(0, 80),
      fallbackModel: String(parsed.fallbackModel || "").trim().slice(0, 80),
      defaultImageSize: parsed.defaultImageSize ? normalizeImageSize(parsed.defaultImageSize) : "",
      defaultAspectRatio: normalizeAspectRatio(parsed.defaultAspectRatio),
      defaultSlogan:
        typeof parsed.defaultSlogan === "string" ? parsed.defaultSlogan.trim().slice(0, 100) : DEFAULT_BRAND_SLOGAN,
    };
  } catch {
    return empty;
  }
}

export async function saveAdminAiConfig(db, config) {
  const now = new Date().toISOString();
  const payload = JSON.stringify({
    keys: Array.isArray(config?.keys) ? config.keys : [],
    model: String(config?.model || "").trim().slice(0, 80),
    fallbackModel: String(config?.fallbackModel || "").trim().slice(0, 80),
    defaultImageSize: config?.defaultImageSize ? normalizeImageSize(config.defaultImageSize) : "",
    defaultAspectRatio: normalizeAspectRatio(config?.defaultAspectRatio),
    defaultSlogan:
      typeof config?.defaultSlogan === "string" ? config.defaultSlogan.trim().slice(0, 100) : DEFAULT_BRAND_SLOGAN,
  });
  await db
    .prepare(
      `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
    )
    .bind(AI_CONFIG_SETTING_KEY, payload, now)
    .run();
}

export async function resolveFullAiRuntime(env, db) {
  const adminCfg = await loadAdminAiConfig(db);
  const envPool = resolveGeminiKeyPool(env);
  const seen = new Set();
  const keyPool = [];

  for (const item of adminCfg.keys) {
    if (seen.has(item.key)) continue;
    seen.add(item.key);
    const idx = keyPool.length + 1;
    const tail = item.key.length >= 4 ? item.key.slice(-4) : "****";
    const head = item.key.length >= 8 ? item.key.slice(0, 4) : "";
    const masked = head ? `${head}…${tail}` : `…${tail}`;
    keyPool.push({
      id: item.id,
      label: item.label ? `${item.label} (…${tail})` : `Admin Key #${idx} (…${tail})`,
      source: "admin",
      masked,
      removable: true,
      addedAt: item.addedAt || "",
      key: item.key,
    });
  }

  for (const item of envPool) {
    if (seen.has(item.key)) continue;
    seen.add(item.key);
    const tail = item.key.length >= 4 ? item.key.slice(-4) : "****";
    const head = item.key.length >= 8 ? item.key.slice(0, 4) : "";
    keyPool.push({
      ...item,
      masked: head ? `${head}…${tail}` : `…${tail}`,
      removable: false,
      addedAt: "",
    });
  }

  const model = adminCfg.model || String(env?.GEMINI_IMAGE_MODEL || DEFAULT_GEMINI_IMAGE_MODEL).trim();
  const fallbackModel = adminCfg.fallbackModel || String(env?.GEMINI_IMAGE_FALLBACK_MODEL || "").trim();
  const defaultImageSize = normalizeImageSize(adminCfg.defaultImageSize || env?.GEMINI_IMAGE_SIZE);
  const defaultAspectRatio = normalizeAspectRatio(adminCfg.defaultAspectRatio);
  const defaultSlogan = adminCfg.defaultSlogan;

  return {
    keyPool,
    slots: getPublicKeySlots(keyPool),
    model,
    fallbackModel,
    defaultImageSize,
    defaultAspectRatio,
    defaultSlogan,
  };
}

function isRetryableGeminiError(status, errMsg = "") {
  if (status === 429 || status === 403 || status === 408 || status >= 500) return true;
  if (/timeout|aborted|network|fetch failed|quota|rate/i.test(String(errMsg || ""))) return true;
  return false;
}

const STRICT_AUTHENTICITY_PREFIX =
  "STRICT DOCUMENTARY AUTHENTICITY RULES (NON-NEGOTIABLE): " +
  "Keep 100% of the exact same real people, faces, expressions, postures, clothing, furniture, architecture, trees, and objects. " +
  "Do NOT add, remove, replace, or invent any person, object, or text. " +
  "Zero plastic skin, zero AI sheen, zero fantasy glow. Perform ONLY authentic photographic color grading and light recovery: ";

export const AI_RETOUCH_PRESETS = [
  {
    id: "warm_film",
    label: "Phim ấm Hòa Lạc",
    subtitle: "Kodak Portra 400 · Ánh gỗ ấm, cứu vùng cháy sáng, hạt phim nhẹ",
    prompt:
      STRICT_AUTHENTICITY_PREFIX +
      "Apply a warm 35mm Kodak Portra 400 documentary film grade: recover blown outdoor highlights, warm up wooden/ambient indoor lighting softly, soften harsh floor glare, preserve natural Vietnamese skin tones, and add subtle organic 35mm film grain.",
  },
  {
    id: "natural_clean",
    label: "Sáng trong tự nhiên",
    subtitle: "Leica Natural · Cân bằng trắng chuẩn, khử nhiễu, màu trung thực",
    prompt:
      STRICT_AUTHENTICITY_PREFIX +
      "Apply a clean Leica full-frame editorial documentary grade: neutralize unnatural color casts, lift flat shadows gently, recover blown highlights, reduce smartphone noise and harsh glare, and keep colors crisp, bright, and true-to-life.",
  },
  {
    id: "cinematic_deep",
    label: "Điện ảnh trầm sâu",
    subtitle: "Fujifilm Classic Chrome · Tương phản sâu, tông xanh rừng & hổ phách",
    prompt:
      STRICT_AUTHENTICITY_PREFIX +
      "Apply a Fujifilm Classic Chrome editorial documentary grade: understated earthy greens and warm amber tones, richer natural shadow depth, gentle cinematic contrast, balanced highlights, and subtle authentic film texture.",
  },
];

export function bytesToBase64(bytes) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < arr.length; i += chunk) {
    bin += String.fromCharCode(...arr.subarray(i, i + chunk));
  }
  return btoa(bin);
}

export function base64ToBytes(cleanB64) {
  if (typeof Uint8Array.fromBase64 === "function") {
    return Uint8Array.fromBase64(cleanB64);
  }
  const bin = atob(cleanB64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

/**
 * O(1) data-URL inspector for AI retouch generation: avoids decoding the entire
 * multi-hundred-KB image into a Uint8Array just to verify size & magic bytes.
 */
export function inspectDataUrlFast(dataUrl) {
  if (typeof dataUrl !== "string") return null;
  const commaIdx = dataUrl.indexOf(",");
  if (commaIdx < 16 || commaIdx > 48) return null;
  const prefix = dataUrl.slice(0, commaIdx).toLowerCase();
  const mimeMatch = prefix.match(/^data:(image\/(?:jpeg|png|webp));base64$/);
  if (!mimeMatch) return null;
  const rawB64 = dataUrl.slice(commaIdx + 1);
  const cleanB64 = /\s/.test(rawB64) ? rawB64.replace(/\s+/g, "") : rawB64;
  if (!cleanB64 || cleanB64.length % 4 === 1) return null;
  const pad = cleanB64.endsWith("==") ? 2 : cleanB64.endsWith("=") ? 1 : 0;
  const byteLength = Math.floor((cleanB64.length * 3) / 4) - pad;
  if (byteLength <= 0) return null;
  try {
    const headSlice = cleanB64.slice(0, Math.min(cleanB64.length, 32));
    const headLen = headSlice.length - (headSlice.length % 4);
    if (headLen < 4) return null;
    const headerBytes = base64ToBytes(headSlice.slice(0, headLen));
    return { mime: mimeMatch[1], base64: cleanB64, byteLength, headerBytes };
  } catch {
    return null;
  }
}

export function decodeDataUrl(dataUrl) {
  if (typeof dataUrl !== "string") return null;
  const commaIdx = dataUrl.indexOf(",");
  if (commaIdx < 16 || commaIdx > 48) return null;
  const prefix = dataUrl.slice(0, commaIdx).toLowerCase();
  const mimeMatch = prefix.match(/^data:(image\/(?:jpeg|png|webp));base64$/);
  if (!mimeMatch) return null;
  const rawB64 = dataUrl.slice(commaIdx + 1);
  const cleanB64 = /\s/.test(rawB64) ? rawB64.replace(/\s+/g, "") : rawB64;
  if (!cleanB64) return null;
  try {
    const bytes = base64ToBytes(cleanB64);
    return { mime: mimeMatch[1], bytes, base64: cleanB64 };
  } catch {
    return null;
  }
}

export function extractImageFromInteractionResponse(payload) {
  if (!payload || typeof payload !== "object") return null;

  // Shape 1: convenience `output_image`
  if (payload.output_image && typeof payload.output_image.data === "string" && payload.output_image.data) {
    return {
      data: payload.output_image.data,
      mimeType: payload.output_image.mime_type || payload.output_image.mimeType || "image/jpeg",
    };
  }

  // Shape 2: `outputs` array directly on interaction
  const pools = [];
  if (Array.isArray(payload.outputs)) pools.push(...payload.outputs);

  // Shape 3: `steps[].outputs[]` or `steps[].content[]` (canonical Interactions REST schema)
  if (Array.isArray(payload.steps)) {
    for (const step of payload.steps) {
      if (Array.isArray(step?.outputs)) pools.push(...step.outputs);
      if (Array.isArray(step?.content)) pools.push(...step.content);
    }
  }

  for (const item of pools) {
    if (!item || typeof item !== "object") continue;
    if (item.type === "image" && typeof item.data === "string" && item.data) {
      return {
        data: item.data,
        mimeType: item.mime_type || item.mimeType || "image/jpeg",
      };
    }
  }

  // Shape 4: fallback for classic generateContent candidates structure if a proxy returns it
  const parts = payload?.candidates?.[0]?.content?.parts;
  if (Array.isArray(parts)) {
    for (const part of parts) {
      const inline = part?.inlineData || part?.inline_data;
      if (inline?.data) {
        return {
          data: inline.data,
          mimeType: inline.mimeType || inline.mime_type || "image/jpeg",
        };
      }
    }
  }

  return null;
}

export function normalizeGeminiFileDownloadUrl(rawUri) {
  const s = String(rawUri || "").trim();
  if (!s) return "";
  if (/^files\/[A-Za-z0-9._-]+$/.test(s)) {
    return `${GEMINI_FILES_BASE_URL}/${s}:download?alt=media`;
  }
  try {
    const u = new URL(s);
    if (u.protocol !== "https:" || u.hostname !== "generativelanguage.googleapis.com") {
      return "";
    }
    if (/^\/v1beta\/files\/[A-Za-z0-9._-]+$/.test(u.pathname) && !u.pathname.endsWith(":download")) {
      u.pathname = `${u.pathname}:download`;
      if (!u.searchParams.has("alt")) u.searchParams.set("alt", "media");
    }
    return u.toString();
  } catch {
    return "";
  }
}

export function extractImageUriFromInteractionResponse(payload) {
  if (!payload || typeof payload !== "object") return null;

  if (payload.output_image && typeof payload.output_image.uri === "string" && payload.output_image.uri) {
    const url = normalizeGeminiFileDownloadUrl(payload.output_image.uri);
    if (url) {
      return {
        uri: url,
        mimeType: payload.output_image.mime_type || payload.output_image.mimeType || "image/jpeg",
      };
    }
  }

  const pools = [];
  if (Array.isArray(payload.outputs)) pools.push(...payload.outputs);
  if (Array.isArray(payload.steps)) {
    for (const step of payload.steps) {
      if (Array.isArray(step?.outputs)) pools.push(...step.outputs);
      if (Array.isArray(step?.content)) pools.push(...step.content);
    }
  }

  for (const item of pools) {
    if (!item || typeof item !== "object") continue;
    if (item.type === "image" && typeof item.uri === "string" && item.uri) {
      const url = normalizeGeminiFileDownloadUrl(item.uri);
      if (url) {
        return {
          uri: url,
          mimeType: item.mime_type || item.mimeType || "image/jpeg",
        };
      }
    }
  }

  return null;
}

async function readErrorSnippet(res, maxBytes = ERROR_SNIPPET_LIMIT_BYTES) {
  if (!res?.body || typeof res.body.getReader !== "function") {
    const text = await res?.text?.().catch(() => "") || "";
    return text.replace(/\s+/g, " ").trim().slice(0, 140);
  }
  const reader = res.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (total < maxBytes) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value && value.byteLength > 0) {
        const take = Math.min(value.byteLength, maxBytes - total);
        chunks.push(take === value.byteLength ? value : value.subarray(0, take));
        total += take;
      }
    }
  } catch {
    // ignore stream read error on error body
  } finally {
    await reader.cancel().catch(() => {});
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }
  return new TextDecoder().decode(merged).replace(/\s+/g, " ").trim().slice(0, 140);
}

/**
 * Peeks up to `maxPeekBytes` of a Response stream:
 * - If the entire response fits within `maxPeekBytes` (e.g. ~1 KB URI JSON), returns `{ small: true, text }`.
 * - If it exceeds `maxPeekBytes` (e.g. multi-MB inline base64 JSON), stops buffering immediately and
 *   returns a zero-copy `ReadableStream` that replays the peeked prefix and pipes the rest straight through.
 */
async function peekSmallOrPassthrough(res, maxPeekBytes = STREAM_PEEK_LIMIT_BYTES) {
  if (!res?.body || typeof res.body.getReader !== "function") {
    const text = await res.text();
    return { small: true, text };
  }
  const reader = res.body.getReader();
  const prefix = [];
  let total = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) {
      const merged = new Uint8Array(total);
      let offset = 0;
      for (const c of prefix) {
        merged.set(c, offset);
        offset += c.byteLength;
      }
      return { small: true, text: new TextDecoder().decode(merged) };
    }
    if (value && value.byteLength > 0) {
      prefix.push(value);
      total += value.byteLength;
      if (total > maxPeekBytes) {
        let idx = 0;
        const stream = new ReadableStream({
          async pull(controller) {
            if (idx < prefix.length) {
              controller.enqueue(prefix[idx]);
              prefix[idx] = null;
              idx += 1;
              return;
            }
            const next = await reader.read();
            if (next.done) {
              controller.close();
              return;
            }
            if (next.value && next.value.byteLength > 0) {
              controller.enqueue(next.value);
            }
          },
          cancel(reason) {
            return reader.cancel(reason).catch(() => {});
          },
        });
        return { small: false, stream };
      }
    }
  }
}

function orderKeyPool(keyPool, startIndex = 0, preferredSlotId = "") {
  if (preferredSlotId && preferredSlotId !== "auto") {
    const pref = keyPool.find((k) => k.id === preferredSlotId);
    if (pref) {
      return [pref, ...keyPool.filter((k) => k.id !== preferredSlotId)];
    }
  }
  const offset = ((startIndex % keyPool.length) + keyPool.length) % keyPool.length;
  return [...keyPool.slice(offset), ...keyPool.slice(0, offset)];
}

function buildInteractionsModelAttempts(model, fallbackModel, requestedSize) {
  const modelIds = new Set([
    model,
    String(fallbackModel || "").trim(),
    BUILTIN_FALLBACK_IMAGE_MODEL,
  ]);
  modelIds.delete("");
  const modelAttempts = [...modelIds].map((modelId) => ({
    model: modelId,
    imageSize: modelId === BUILTIN_FALLBACK_IMAGE_MODEL ? "1K" : requestedSize,
  }));
  return [
    ...modelAttempts.filter((attempt) => attempt.imageSize === requestedSize),
    ...modelAttempts.filter((attempt) => attempt.imageSize !== requestedSize),
  ];
}

export async function runGeminiImageEdit({
  apiKey,
  model = DEFAULT_GEMINI_IMAGE_MODEL,
  imageBase64,
  mimeType = "image/jpeg",
  prompt,
  imageSize = DEFAULT_IMAGE_SIZE,
  aspectRatio = "auto",
  fetchImpl = fetch,
}) {
  const normSize = normalizeImageSize(imageSize);
  const normRatio = normalizeAspectRatio(aspectRatio);
  const responseFormat = {
    type: "image",
    image_size: normSize,
  };
  if (normRatio !== "auto") {
    responseFormat.aspect_ratio = normRatio;
  }

  const callGemini = (format) => {
    const reqBody = {
      model,
      store: false,
      input: [
        { type: "text", text: prompt },
        {
          type: "image",
          mime_type: mimeType,
          data: imageBase64,
        },
      ],
      response_format: format,
    };
    const timeoutMs = normSize === "4K" ? 45000 : 22000;
    const signal =
      typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
        ? AbortSignal.timeout(timeoutMs)
        : undefined;
    return fetchImpl(GEMINI_INTERACTIONS_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
        "Api-Revision": GEMINI_API_REVISION,
      },
      ...(signal ? { signal } : {}),
      body: JSON.stringify(reqBody),
    });
  };

  let res = await callGemini({ ...responseFormat, mime_type: "image/jpeg" });
  if (!res.ok && res.status === 400) {
    const detail = await readErrorSnippet(res);
    if (/mime_type/i.test(detail)) {
      res = await callGemini(responseFormat);
    } else {
      const err = new Error(detail ? `Gemini HTTP 400: ${detail}` : "Gemini HTTP 400");
      err.httpStatus = 400;
      throw err;
    }
  }

  if (!res.ok) {
    const detail = await readErrorSnippet(res);
    const err = new Error(detail ? `Gemini HTTP ${res.status}: ${detail}` : `Gemini HTTP ${res.status}`);
    err.httpStatus = res.status;
    throw err;
  }

  const json = await res.json();
  const img = extractImageFromInteractionResponse(json);
  if (!img || !img.data) {
    throw new Error("Gemini không trả về dữ liệu ảnh hợp lệ.");
  }
  return img;
}

/**
 * Zero-copy streaming variant of `runGeminiImageEdit`:
 * 1) Requests `delivery: "uri"` so Gemini returns a ~1 KB JSON pointing to a Google-hosted file,
 *    then pipes the downloaded binary ReadableStream straight to the browser (~0 MB Worker heap).
 * 2) If Gemini rejects `delivery` or ignores it and returns a large inline base64 JSON (>32 KB),
 *    pipes `res.body` straight through (`mode: "raw-json"`) without ever calling `res.json()` or decoding base64.
 */
export async function runGeminiImageEditStream({
  apiKey,
  model = DEFAULT_GEMINI_IMAGE_MODEL,
  imageBase64,
  mimeType = "image/jpeg",
  prompt,
  imageSize = DEFAULT_IMAGE_SIZE,
  aspectRatio = "auto",
  fetchImpl = fetch,
}) {
  const normSize = normalizeImageSize(imageSize);
  const normRatio = normalizeAspectRatio(aspectRatio);
  const baseFormat = {
    type: "image",
    image_size: normSize,
  };
  if (normRatio !== "auto") {
    baseFormat.aspect_ratio = normRatio;
  }

  const callGemini = (format) => {
    const reqBody = {
      model,
      store: false,
      input: [
        { type: "text", text: prompt },
        {
          type: "image",
          mime_type: mimeType,
          data: imageBase64,
        },
      ],
      response_format: format,
    };
    const timeoutMs = normSize === "4K" ? 45000 : 22000;
    const signal =
      typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
        ? AbortSignal.timeout(timeoutMs)
        : undefined;
    return fetchImpl(GEMINI_INTERACTIONS_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
        "Api-Revision": GEMINI_API_REVISION,
      },
      ...(signal ? { signal } : {}),
      body: JSON.stringify(reqBody),
    });
  };

  let requestedUriDelivery = true;
  let res = await callGemini({ ...baseFormat, mime_type: "image/jpeg", delivery: "uri" });
  if (!res.ok && res.status === 400) {
    const detail = await readErrorSnippet(res);
    const badDelivery = /delivery/i.test(detail);
    const badMime = /mime_type/i.test(detail);
    if (badDelivery || badMime) {
      requestedUriDelivery = !badDelivery;
      const retryFormat = { ...baseFormat };
      if (!badMime) retryFormat.mime_type = "image/jpeg";
      if (!badDelivery) retryFormat.delivery = "uri";
      res = await callGemini(retryFormat);
    } else {
      const err = new Error(detail ? `Gemini HTTP 400: ${detail}` : "Gemini HTTP 400");
      err.httpStatus = 400;
      throw err;
    }
  }

  if (!res.ok) {
    const detail = await readErrorSnippet(res);
    const err = new Error(detail ? `Gemini HTTP ${res.status}: ${detail}` : `Gemini HTTP ${res.status}`);
    err.httpStatus = res.status;
    throw err;
  }

  if (!requestedUriDelivery) {
    return {
      mode: "raw-json",
      body: res.body,
      contentType: "application/json; charset=utf-8",
    };
  }

  const peek = await peekSmallOrPassthrough(res, STREAM_PEEK_LIMIT_BYTES);
  if (!peek.small) {
    return {
      mode: "raw-json",
      body: peek.stream,
      contentType: "application/json; charset=utf-8",
    };
  }

  let parsed = null;
  try {
    parsed = JSON.parse(peek.text);
  } catch {
    throw new Error("Gemini trả về phản hồi không hợp lệ.");
  }

  const uriInfo = extractImageUriFromInteractionResponse(parsed);
  if (uriInfo?.uri) {
    const dlSignal =
      typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
        ? AbortSignal.timeout(25000)
        : undefined;
    const fileRes = await fetchImpl(uriInfo.uri, {
      method: "GET",
      headers: { "x-goog-api-key": apiKey },
      ...(dlSignal ? { signal: dlSignal } : {}),
    });
    if (!fileRes.ok) {
      const dlDetail = await readErrorSnippet(fileRes);
      const err = new Error(
        dlDetail ? `Gemini file HTTP ${fileRes.status}: ${dlDetail}` : `Gemini file HTTP ${fileRes.status}`
      );
      err.httpStatus = fileRes.status;
      throw err;
    }
    const rawCt = String(fileRes.headers.get("Content-Type") || "").split(";")[0].trim().toLowerCase();
    const contentType = rawCt.startsWith("image/") ? rawCt : uriInfo.mimeType || "image/jpeg";
    return {
      mode: "binary",
      body: fileRes.body,
      contentType,
    };
  }

  const inline = extractImageFromInteractionResponse(parsed);
  if (inline?.data) {
    return {
      mode: "raw-json",
      body: new TextEncoder().encode(peek.text),
      contentType: "application/json; charset=utf-8",
    };
  }

  throw new Error("Gemini không trả về dữ liệu ảnh hợp lệ.");
}

/**
 * Fallback adapter for standard Gemini generateContent REST endpoint
 * (used automatically if Interactions API is unavailable or rejected on a key/project).
 */
export async function runGeminiGenerateContentImageEdit({
  apiKey,
  model = CLASSIC_FALLBACK_IMAGE_MODEL,
  imageBase64,
  mimeType = "image/jpeg",
  prompt,
  aspectRatio = "auto",
  fetchImpl = fetch,
}) {
  const normRatio = normalizeAspectRatio(aspectRatio);
  const fullPrompt =
    normRatio !== "auto" ? `${prompt} Output aspect ratio: ${normRatio}.` : prompt;
  const reqBody = {
    contents: [
      {
        parts: [
          { text: fullPrompt },
          { inlineData: { mimeType, data: imageBase64 } },
        ],
      },
    ],
    generationConfig: {
      responseModalities: ["TEXT", "IMAGE"],
    },
  };
  const signal =
    typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
      ? AbortSignal.timeout(22000)
      : undefined;
  const url = `${GEMINI_MODELS_BASE_URL}/${encodeURIComponent(model)}:generateContent`;
  const res = await fetchImpl(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey,
    },
    ...(signal ? { signal } : {}),
    body: JSON.stringify(reqBody),
  });
  if (!res.ok) {
    const detail = await readErrorSnippet(res);
    const err = new Error(detail ? `Gemini generateContent HTTP ${res.status}: ${detail}` : `Gemini generateContent HTTP ${res.status}`);
    err.httpStatus = res.status;
    throw err;
  }
  const json = await res.json();
  const img = extractImageFromInteractionResponse(json);
  if (!img || !img.data) {
    throw new Error("Gemini generateContent không trả về dữ liệu ảnh hợp lệ.");
  }
  return img;
}

export async function runGeminiGenerateContentImageEditStream({
  apiKey,
  model = CLASSIC_FALLBACK_IMAGE_MODEL,
  imageBase64,
  mimeType = "image/jpeg",
  prompt,
  aspectRatio = "auto",
  fetchImpl = fetch,
}) {
  const normRatio = normalizeAspectRatio(aspectRatio);
  const fullPrompt =
    normRatio !== "auto" ? `${prompt} Output aspect ratio: ${normRatio}.` : prompt;
  const reqBody = {
    contents: [
      {
        parts: [
          { text: fullPrompt },
          { inlineData: { mimeType, data: imageBase64 } },
        ],
      },
    ],
    generationConfig: {
      responseModalities: ["TEXT", "IMAGE"],
    },
  };
  const signal =
    typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
      ? AbortSignal.timeout(22000)
      : undefined;
  const url = `${GEMINI_MODELS_BASE_URL}/${encodeURIComponent(model)}:generateContent`;
  const res = await fetchImpl(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey,
    },
    ...(signal ? { signal } : {}),
    body: JSON.stringify(reqBody),
  });
  if (!res.ok) {
    const detail = await readErrorSnippet(res);
    const err = new Error(detail ? `Gemini generateContent HTTP ${res.status}: ${detail}` : `Gemini generateContent HTTP ${res.status}`);
    err.httpStatus = res.status;
    throw err;
  }
  return {
    mode: "raw-json",
    body: res.body,
    contentType: "application/json; charset=utf-8",
  };
}

/**
 * Zero-copy streaming version of `runGeminiImageEditWithFallback`.
 * Never buffers multi-MB base64 payloads inside Cloudflare Worker memory.
 */
export async function streamGeminiImageEditWithFallback({
  keyPool = [],
  startIndex = 0,
  preferredSlotId = "",
  model = DEFAULT_GEMINI_IMAGE_MODEL,
  fallbackModel = "",
  imageBase64,
  mimeType = "image/jpeg",
  prompt,
  imageSize = DEFAULT_IMAGE_SIZE,
  aspectRatio = "auto",
  fetchImpl = fetch,
}) {
  if (!Array.isArray(keyPool) || keyPool.length === 0) {
    throw new Error("Chưa cấu hình GEMINI_API_KEY.");
  }

  const ordered = orderKeyPool(keyPool, startIndex, preferredSlotId);
  const requestedSize = normalizeImageSize(imageSize);
  const orderedModels = buildInteractionsModelAttempts(model, fallbackModel, requestedSize);

  const deadline = Date.now() + (requestedSize === "4K" ? 55000 : 38000);
  const attemptErrors = [];
  for (const attempt of orderedModels) {
    if (Date.now() >= deadline) break;
    for (const slot of ordered) {
      if (Date.now() >= deadline) break;
      try {
        const out = await runGeminiImageEditStream({
          apiKey: slot.key,
          model: attempt.model,
          imageBase64,
          mimeType,
          prompt,
          imageSize: attempt.imageSize,
          aspectRatio,
          fetchImpl,
        });
        return {
          ...out,
          imageSize: attempt.imageSize,
          usedSlotId: slot.id,
          usedSlotLabel: slot.label,
          usedModel: attempt.model,
        };
      } catch (err) {
        const status = Number(err?.httpStatus || 0);
        const msg = err?.message || "failed";
        attemptErrors.push(`${slot.id}/${attempt.model}: ${msg}`);
        if (status === 404 || status === 400) break;
        if (!isRetryableGeminiError(status, msg) && ordered.length === 1 && orderedModels.length === 1) {
          throw err;
        }
      }
    }
  }

  const classicModels = [...new Set([CLASSIC_FALLBACK_IMAGE_MODEL].filter(Boolean))];
  for (const classicModel of classicModels) {
    if (Date.now() >= deadline) break;
    for (const slot of ordered) {
      if (Date.now() >= deadline) break;
      try {
        const out = await runGeminiGenerateContentImageEditStream({
          apiKey: slot.key,
          model: classicModel,
          imageBase64,
          mimeType,
          prompt,
          aspectRatio,
          fetchImpl,
        });
        return {
          ...out,
          imageSize: "1K",
          usedSlotId: slot.id,
          usedSlotLabel: slot.label,
          usedModel: classicModel,
        };
      } catch (err) {
        const status = Number(err?.httpStatus || 0);
        const msg = err?.message || "failed";
        attemptErrors.push(`${slot.id}/${classicModel}(gc): ${msg}`);
        if (status === 404 || status === 400) break;
      }
    }
  }

  throw new Error(attemptErrors[attemptErrors.length - 1] || "Tất cả API key Gemini đều gặp lỗi.");
}

/**
 * Runs a single Gemini image edit with automatic key rotation & fallback across the pool.
 */
export async function runGeminiImageEditWithFallback({
  keyPool = [],
  startIndex = 0,
  preferredSlotId = "",
  model = DEFAULT_GEMINI_IMAGE_MODEL,
  fallbackModel = "",
  imageBase64,
  mimeType = "image/jpeg",
  prompt,
  imageSize = DEFAULT_IMAGE_SIZE,
  aspectRatio = "auto",
  fetchImpl = fetch,
}) {
  if (!Array.isArray(keyPool) || keyPool.length === 0) {
    throw new Error("Chưa cấu hình GEMINI_API_KEY.");
  }

  const ordered = orderKeyPool(keyPool, startIndex, preferredSlotId);
  const requestedSize = normalizeImageSize(imageSize);
  const orderedModels = buildInteractionsModelAttempts(model, fallbackModel, requestedSize);

  const deadline = Date.now() + (requestedSize === "4K" ? 55000 : 38000);
  const attemptErrors = [];
  for (const attempt of orderedModels) {
    if (Date.now() >= deadline) break;
    for (const slot of ordered) {
      if (Date.now() >= deadline) break;
      try {
        const img = await runGeminiImageEdit({
          apiKey: slot.key,
          model: attempt.model,
          imageBase64,
          mimeType,
          prompt,
          imageSize: attempt.imageSize,
          aspectRatio,
          fetchImpl,
        });
        return {
          ...img,
          imageSize: attempt.imageSize,
          usedSlotId: slot.id,
          usedSlotLabel: slot.label,
          usedModel: attempt.model,
        };
      } catch (err) {
        const status = Number(err?.httpStatus || 0);
        const msg = err?.message || "failed";
        attemptErrors.push(`${slot.id}/${attempt.model}: ${msg}`);
        if (status === 404 || status === 400) {
          // Model/format unavailable on this endpoint -> skip remaining keys and try next model
          break;
        }
        if (!isRetryableGeminiError(status, msg) && ordered.length === 1 && orderedModels.length === 1) {
          throw err;
        }
      }
    }
  }

  // Secondary protocol fallback: standard generateContent endpoint with responseModalities: ["TEXT", "IMAGE"]
  const classicModels = [...new Set([CLASSIC_FALLBACK_IMAGE_MODEL].filter(Boolean))];
  for (const classicModel of classicModels) {
    if (Date.now() >= deadline) break;
    for (const slot of ordered) {
      if (Date.now() >= deadline) break;
      try {
        const img = await runGeminiGenerateContentImageEdit({
          apiKey: slot.key,
          model: classicModel,
          imageBase64,
          mimeType,
          prompt,
          aspectRatio,
          fetchImpl,
        });
        return {
          ...img,
          imageSize: "1K",
          usedSlotId: slot.id,
          usedSlotLabel: slot.label,
          usedModel: classicModel,
        };
      } catch (err) {
        const status = Number(err?.httpStatus || 0);
        const msg = err?.message || "failed";
        attemptErrors.push(`${slot.id}/${classicModel}(gc): ${msg}`);
        if (status === 404 || status === 400) break;
      }
    }
  }

  throw new Error(attemptErrors[attemptErrors.length - 1] || "Tất cả API key Gemini đều gặp lỗi.");
}

export async function generateThreeRetouchVariants({
  apiKey = "",
  keyPool = null,
  preferredSlotId = "auto",
  model = DEFAULT_GEMINI_IMAGE_MODEL,
  fallbackModel = "",
  imageBase64,
  mimeType = "image/jpeg",
  imageSize = DEFAULT_IMAGE_SIZE,
  aspectRatio = "auto",
  presetId = "",
  fetchImpl = fetch,
}) {
  const pool =
    Array.isArray(keyPool) && keyPool.length > 0
      ? keyPool
      : apiKey
        ? [{ id: "key-1", label: "Gemini #1", source: "GEMINI_API_KEY", key: apiKey }]
        : [];
  const normSize = normalizeImageSize(imageSize);
  const normRatio = normalizeAspectRatio(aspectRatio);
  const requestedId = String(presetId || "").trim();
  let targetPresets = AI_RETOUCH_PRESETS;
  if (requestedId) {
    const matched = AI_RETOUCH_PRESETS.filter((p) => p.id === requestedId);
    if (matched.length > 0) targetPresets = matched;
  } else if (normSize === "4K") {
    // 4K outputs are large (3-8 MB each); cap to 1 preset when unspecified to prevent Worker OOM/timeout
    targetPresets = [AI_RETOUCH_PRESETS[0]];
  }

  const settled = await Promise.allSettled(
    targetPresets.map(async (preset) => {
      const out = await runGeminiImageEditWithFallback({
        keyPool: pool,
        startIndex: AI_RETOUCH_PRESETS.indexOf(preset),
        preferredSlotId,
        model,
        fallbackModel,
        imageBase64,
        mimeType,
        prompt: preset.prompt,
        imageSize: normSize,
        aspectRatio: normRatio,
        fetchImpl,
      });
      return {
        id: preset.id,
        label: preset.label,
        subtitle: preset.subtitle,
        imageSize: out.imageSize,
        aspectRatio: normRatio,
        usedSlotId: out.usedSlotId,
        usedSlotLabel: out.usedSlotLabel,
        usedModel: out.usedModel,
        mimeType: out.mimeType,
        dataUrl: `data:${out.mimeType};base64,${out.data}`,
      };
    })
  );

  const variants = [];
  const errors = [];
  for (let i = 0; i < settled.length; i += 1) {
    const r = settled[i];
    if (r.status === "fulfilled") {
      variants.push(r.value);
    } else {
      errors.push(`${targetPresets[i].id}: ${r.reason?.message || "failed"}`);
    }
  }
  return { variants, errors, imageSize: normSize, aspectRatio: normRatio };
}
