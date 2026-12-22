import { normalizePhotos } from "../../_lib/rise-visuals.js";
import { checkMediaAssetAccess } from "../../_lib/media-access.js";
import { safeJsonParse } from "../../_lib/render.js";
import { logAudit } from "../../_lib/rbac.js";
import { canEditSitePhotos, errorResponse, jsonResponse, readJsonBody, requireAdmin, sha256Hex } from "../../_lib/security.js";
import { validateSiteVisualsInput } from "../../_lib/validation.js";

export const DEFAULT_SITE_VISUALS = {
  heroImage: "/assets/images/web/musicspace-archive/15-671661990_1333975782086922_4394124200415584759_n-1600.webp",
  heroImageAlt: "Một nghệ sĩ biểu diễn giữa khán giả trong đêm nhạc mộc của HolaHeart và MusicSpace.",
  heroImageAltEn: "A musician performing among the audience at a HolaHeart and MusicSpace acoustic evening.",
  heroIsIllustration: false,
  aboutImage: "/assets/images/web/events/holaheart-2026-11-15/02-conversation-1440.webp",
  aboutImageAlt: "Các bạn trẻ trò chuyện trong buổi gặp HolaHeart tại Hòa Lạc.",
  aboutImageAltEn: "Young people in conversation at a HolaHeart gathering in Hoa Lac.",
  aboutIsIllustration: false,
  pillars: {
    holaheart: {
      image: "/assets/images/events/holaheart-2026-11-15/07-speaker-sharing.jpg",
      imageAlt: "Không gian đối thoại và lắng nghe tại sự kiện HolaHeart ở Hòa Lạc.",
      imageAltEn: "The venue of a HolaHeart listening circle in Hoa Lac.",
      isIllustration: false,
    },
    holagreen: {
      image: "/assets/images/illustrations/holagreen/G03.jpg",
      imageAlt: "Minh họa cho buổi chăm mảng xanh đang được chuẩn bị.",
      imageAltEn: "Illustration for a planned gathering to care for a shared green space.",
      isIllustration: true,
    },
    holaconnect: {
      image: "/assets/images/events/holaconnect-nui-luot.webp",
      imageAlt: "Nhóm HolaConnect trên đường mòn Núi Luốt ngày 26/11/2026.",
      imageAltEn: "The HolaConnect group on the Nui Luot trail on 26 November 2026.",
      isIllustration: false,
    },
  },
};

export function mergeSiteVisuals(rawValue) {
  const parsed = safeJsonParse(rawValue, {});
  const src = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  const srcPillars = src.pillars && typeof src.pillars === "object" ? src.pillars : {};
  const def = DEFAULT_SITE_VISUALS;
  const heroImage = src.heroImage || def.heroImage;
  const aboutImage = src.aboutImage || def.aboutImage;

  const out = {
    heroImage,
    heroImageAlt: src.heroImageAlt || (heroImage === def.heroImage ? def.heroImageAlt : ""),
    heroImageAltEn: src.heroImageAltEn || (heroImage === def.heroImage ? def.heroImageAltEn : ""),
    heroIsIllustration:
      src.heroIsIllustration !== undefined ? Boolean(src.heroIsIllustration) : DEFAULT_SITE_VISUALS.heroIsIllustration,
    aboutImage,
    aboutImageAlt: src.aboutImageAlt || (aboutImage === def.aboutImage ? def.aboutImageAlt : ""),
    aboutImageAltEn: src.aboutImageAltEn || (aboutImage === def.aboutImage ? def.aboutImageAltEn : ""),
    aboutIsIllustration:
      src.aboutIsIllustration !== undefined
        ? Boolean(src.aboutIsIllustration)
        : DEFAULT_SITE_VISUALS.aboutIsIllustration,
    pillars: {},
    rise: normalizePhotos(src.rise) || {},
  };

  for (const key of ["holaheart", "holagreen", "holaconnect"]) {
    const defP = DEFAULT_SITE_VISUALS.pillars[key];
    const p = srcPillars[key] && typeof srcPillars[key] === "object" ? srcPillars[key] : {};
    if (key === "holaconnect" && p.image === "/assets/images/illustrations/holaconnect/C04.jpg") {
      out.pillars[key] = { ...defP };
      continue;
    }
    const image = p.image || defP.image;
    out.pillars[key] = {
      image,
      imageAlt: p.imageAlt || (image === defP.image ? defP.imageAlt : ""),
      imageAltEn: p.imageAltEn || (image === defP.image ? defP.imageAltEn : ""),
      isIllustration: p.isIllustration !== undefined ? Boolean(p.isIllustration) : defP.isIllustration,
    };
  }
  return out;
}

export async function onRequestGet(context) {
  const auth = await requireAdmin(context);
  if (!auth.ok) return auth.response;

  const row = await context.env.DB.prepare("SELECT value FROM settings WHERE key = 'site_visuals_json'")
    .first()
    .catch(() => null);

  const visuals = mergeSiteVisuals(row?.value || "{}");
  return jsonResponse({
    ok: true,
    visuals,
    revision: await sha256Hex(JSON.stringify(visuals.rise)),
  });
}

export async function onRequestPut(context) {
  const auth = await requireAdmin(context);
  if (!auth.ok) return auth.response;

  const parsed = await readJsonBody(context.request, 512 * 1024);
  if (!parsed.ok) return parsed.response;

  const row = await context.env.DB.prepare("SELECT value FROM settings WHERE key = 'site_visuals_json'")
    .first()
    .catch(() => null);
  const current = mergeSiteVisuals(row?.value || "{}");

  const validated = validateSiteVisualsInput(parsed.data, current);
  if (!validated.ok) {
    return errorResponse(400, "VALIDATION_ERROR", "Thông tin hình ảnh giao diện chưa hợp lệ.", validated.fields);
  }

  const next = validated.value;
  next.rise = normalizePhotos(parsed.data.rise === undefined ? current.rise : parsed.data.rise);
  if (!next.rise) return errorResponse(400, "VALIDATION_ERROR", "Kiểm tra lại đường dẫn ảnh và vị trí căn khung.");
  const replacements = [
    ...Object.entries(next.rise).map(([key, photo]) => ["rise." + key, current.rise[key]?.url, photo.url]),
    ["heroImage", current.heroImage, next.heroImage],
    ["aboutImage", current.aboutImage, next.aboutImage],
    ...Object.entries(next.pillars).map(([key, pillar]) => [`pillars.${key}.image`, current.pillars[key].image, pillar.image]),
  ];
  if (parsed.data.rise !== undefined) {
    if (!canEditSitePhotos(auth.user, context.env)) return denied();
    if (parsed.data.revision !== await sha256Hex(JSON.stringify(current.rise))) return stale();
  }
  const issue = await mediaIssue(context, replacements);
  if (issue) return issue;
  if (!(await storeVisuals(context.env.DB, row, next))) return stale();

  return jsonResponse({
    ok: true,
    visuals: mergeSiteVisuals(JSON.stringify(validated.value)),
    revision: await sha256Hex(JSON.stringify(next.rise)),
    message: "Đã lưu hình ảnh giao diện.",
  });
}

const denied = () => errorResponse(403, "FORBIDDEN", "Chỉ quản trị viên chính được thay ảnh trực tiếp.");
const stale = () => errorResponse(409, "PHOTO_CHANGED", "Ảnh đã thay đổi. Tải lại trang để xem bản mới.");

async function mediaIssue(context, replacements) {
  for (const [field, previous, url] of replacements) {
    if (url === previous || !url.startsWith("/api/media/")) continue;
    const path = url.split(/[?#]/, 1)[0];
    const id = path.split("/").at(-1);
    const media = path.startsWith("/api/media/drive/") ? { driveFileId: id } : { kvMediaKey: id };
    const access = await checkMediaAssetAccess(context.env, new Request(context.request.url), { ...media, strictLookup: true });
    if (access.restricted) {
      return errorResponse(400, "VALIDATION_ERROR", "Chọn ảnh đã được duyệt công khai.", {
        [field]: "Ảnh này đang giới hạn quyền xem.",
      });
    }
  }

  return null;
}

async function storeVisuals(db, row, next) {
  const value = JSON.stringify(next);
  const now = new Date().toISOString();
  const query = row
    ? db.prepare("UPDATE settings SET value = ?, updated_at = ? WHERE key = 'site_visuals_json' AND value = ?")
        .bind(value, now, row.value)
    : db.prepare("INSERT OR IGNORE INTO settings (key, value, updated_at) VALUES ('site_visuals_json', ?, ?)")
        .bind(value, now);
  return (await query.run()).meta.changes === 1;
}

// Compare only the selected location, then commit the entire row atomically.
// Two open tabs can change unrelated photos without a stale form erasing either.
export async function onRequestPatch(context) {
  const auth = await requireAdmin(context, { superAdminOnly: true });
  if (!auth.ok) return auth.response;
  if (!canEditSitePhotos(auth.user, context.env)) return denied();
  const parsed = await readJsonBody(context.request, 8192);
  if (!parsed.ok) return parsed.response;
  const { key, previous, next } = parsed.data || {};
  const invalid = () => errorResponse(400, "INVALID_PHOTO", "Kiểm tra lại ảnh và chú thích.");
  if (typeof key !== "string" || !/^[a-z][a-z0-9-]{0,78}$/.test(key) || key in Object.prototype) return invalid();
  const normalize = value => value === null ? null : normalizePhotos({ [key]: value })?.[key];
  const before = normalize(previous);
  const after = normalize(next);
  if (before === undefined || after === undefined) return invalid();

  const db = context.env.DB;
  const row = await db.prepare("SELECT value FROM settings WHERE key = 'site_visuals_json'").first();
  const settings = row ? safeJsonParse(row.value, null) : {};
  if (!settings || typeof settings !== "object" || Array.isArray(settings)) return stale();
  const photos = normalizePhotos(settings.rise);
  if (!photos || JSON.stringify(photos[key] || null) !== JSON.stringify(before)) return stale();
  if (after) {
    const issue = await mediaIssue(context, [["rise." + key, "", after.url]]);
    if (issue) return issue;
    photos[key] = after;
    if (Object.keys(photos).length > 600) return invalid();
  } else {
    delete photos[key];
  }

  if (!(await storeVisuals(db, row, { ...settings, rise: photos }))) return stale();
  await logAudit(db, auth.user, {
    action: after ? "photo.update" : "photo.restore", targetType: "site_visual", targetId: key,
  });
  return jsonResponse({ ok: true, photo: after });
}
