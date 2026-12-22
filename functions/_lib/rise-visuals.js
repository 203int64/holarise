import { effectivePhoto, photoKeys } from "./photo-keys.js";

// The same allowlist applies at write time and before anything is sent to a public page.
const imagePath = /^\/(?:api\/media\/(?:drive\/)?[a-z0-9_-][a-z0-9._-]*|assets\/(?:rise\/img|images)\/(?:[a-z0-9_-]+\/)*[a-z0-9_.-]+\.(?:webp|png|jpe?g|avif))$/i;

export function normalizePhotos(raw = {}) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw) || Object.keys(raw).length > 600) return null;
  const photos = {};
  for (const [key, value] of Object.entries(raw)) {
    if (!/^[a-z][a-z0-9-]{0,78}$/.test(key) || key in Object.prototype ||
        !value || typeof value !== "object" || Array.isArray(value)) return null;
    const {url = "", alt = "", altEn = ""} = value;
    if ([url, alt, altEn].some(s => typeof s !== "string") ||
        url.length > 500 || (url && !imagePath.test(url)) || alt.length > 240 || altEn.length > 240) return null;
    const photo = {url, alt: alt.trim(), altEn: altEn.trim()};
    for (const axis of ["x", "y", "mx", "my"]) {
      if (!(axis in value)) continue;
      if (!Number.isInteger(value[axis]) || value[axis] < 0 || value[axis] > 100) return null;
      photo[axis] = value[axis];
    }
    if (("x" in photo) !== ("y" in photo) || ("mx" in photo) !== ("my" in photo)) return null;
    if (url || photo.alt || photo.altEn || "x" in photo || "mx" in photo) photos[key] = photo;
  }
  return photos;
}

export async function readPhotos(db) {
  try {
    const row = await db.prepare("SELECT value FROM settings WHERE key = 'site_visuals_json'").first();
    return normalizePhotos(JSON.parse(row?.value || "{}").rise) || {};
  } catch {
    return {};
  }
}

export function projectPhotos(rewriter, photos, english, path = "/") {
  // Subviews are mounted from the localized JSON after the initial document.
  const data = JSON.stringify(photos).replace(/</g, "\\u003c");
  const hero = photos.hero?.url || photos["asset-music"]?.url;
  const positions = new Map();
  let caption;
  const image = {element(el) {
    caption = undefined;
    const source = el.getAttribute("src") || "";
    if (source.startsWith("/api/community?")) return; // public gallery visibility is known only after hydration
    const slot = el.getAttribute("data-rise-photo");
    const pathOnly = source.split(/[?#]/)[0];
    const index = positions.get(pathOnly) || 0;
    positions.set(pathOnly, index + 1);
    const change = effectivePhoto(photos, photoKeys(source, slot, path, index), english);
    if (!change) return;
    caption = change.alt;
    if (change.url) {
      const asset = /^\/assets\/rise\/img\/(\w+)\.webp$/.exec(pathOnly);
      if (asset) el.setAttribute("data-original-photo", asset[1]);
      el.setAttribute("data-photo-original", pathOnly);
      el.setAttribute("src", change.url);
      el.removeAttribute("srcset");
    }
    el.setAttribute("alt", change.alt.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;"));
    if (change.alt) el.removeAttribute("aria-hidden");
  }};
  return rewriter.on("head", {element(el) {
    el.append('<script type="application/json" id="rise-visuals">' + data + '</script>', {html:true});
  }}).on('link[rel="preload"][as="image"]', {element(el) {
    if (hero && el.getAttribute("href") === "/assets/rise/img/music.webp") el.setAttribute("href", hero);
  }}).on("main img[data-rise-photo]", image)
    .on("main img:not([data-rise-photo])", image)
    .on("main .story-photo figcaption", {element(el) {
      if (caption !== undefined) el.setInnerContent(caption);
      caption = undefined;
    }});
}
