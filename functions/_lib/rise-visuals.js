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

export function projectPhotos(rewriter, photos, english) {
  // Subviews are mounted from the localized JSON after the initial document.
  const data = JSON.stringify(photos).replace(/</g, "\\u003c");
  const hero = photos.hero?.url || photos["asset-music"]?.url;
  return rewriter.on("head", {element(el) {
    el.append('<script type="application/json" id="rise-visuals">' + data + '</script>', {html:true});
  }}).on('link[rel="preload"][as="image"]', {element(el) {
    if (hero && el.getAttribute("href") === "/assets/rise/img/music.webp") el.setAttribute("href", hero);
  }}).on("main img[data-rise-photo]", {element(el) {
    const asset = /^\/assets\/rise\/img\/(\w+)\.webp$/.exec(el.getAttribute("src"));
    if (!asset) return;
    const local = photos[el.getAttribute("data-rise-photo")];
    const shared = photos["asset-" + asset[1]];
    const url = local?.url || shared?.url;
    if (!url) return;
    el.setAttribute("data-original-photo", asset[1]);
    el.setAttribute("src", url);
    el.removeAttribute("srcset");
    const field = english ? "altEn" : "alt";
    const alt = local?.[field] || (!local?.url && shared?.[field]) || "";
    el.setAttribute("alt", alt.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;"));
  }});
}
