// Shared by Pages and the browser. No query parameters, member data or file
// paths are stored in settings keys. These identifiers never grant access.
function keyFor(value) {
  let a = 2166136261, b = 5381;
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    a = Math.imul(a ^ code, 16777619);
    b = Math.imul(b, 33) ^ code;
  }
  return (a >>> 0).toString(36) + "-" + (b >>> 0).toString(36);
}

export function photoSource(src) {
  // Public community gallery records have a stable id but no file path.
  const record = /^\/api\/community\?view=photo&id=([\w.-]{1,150})$/.exec(src);
  return record ? "gallery/" + record[1] : String(src || "").split(/[?#]/)[0];
}

export function photoKeys(src, slot, path, position = 0) {
  const source = photoSource(src);
  const gallery = String(src).startsWith("/api/community?") && source.startsWith("gallery/");
  const file = /^\/(?:assets\/(?:rise\/img|images)\/[\w/.-]+\.(?:jpe?g|png|avif|webp)|api\/media\/(?:drive\/)?[\w.-]+)$/i.test(source);
  if ((!gallery && !file) || /\/(?:logo[-.]|pwa\/|favicon|apple-touch-icon|vid-|aud-)|\.\.|\.(?:mp4|mp3|webm|svg)$/i.test(source)) return null;
  const asset = /^\/assets\/rise\/img\/(\w+)\.webp$/.exec(source)?.[1];
  const scope = path.replace(/^\/en(\/|$)/, "/")
    .replace(/^\/(journey|about|events|schedule|privacy|join)\//, (_, page) => "/" +
      ({ journey:"hanh-trinh", about:"gioi-thieu", events:"su-kien", schedule:"lich-hoat-dong", privacy:"chinh-sach", join:"tham-gia" })[page] + "/");
  const id = keyFor(source);
  return {
    local: asset && slot ? slot : "spot-" + keyFor(scope) + "-" + id + "-" + position,
    shared: asset ? "asset-" + asset : "image-" + id,
  };
}

export function effectivePhoto(photos, keys, en) {
  if (!keys) return null;
  const local = photos[keys.local];
  const shared = photos[keys.shared];
  const url = local?.url || shared?.url;
  const field = en ? "altEn" : "alt";
  const alt = local?.[field] || (!local?.url && shared?.[field]) || "";
  return url || alt ? {url, alt} : null;
}
