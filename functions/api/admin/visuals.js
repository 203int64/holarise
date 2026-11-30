import { checkMediaAssetAccess } from "../../_lib/media-access.js";
import { safeJsonParse } from "../../_lib/render.js";
import { errorResponse, jsonResponse, readJsonBody, requireAdmin } from "../../_lib/security.js";
import { validateSiteVisualsInput } from "../../_lib/validation.js";

export const DEFAULT_SITE_VISUALS = {
  heroImage: "/assets/images/hero-holarise-binh-minh.webp",
  heroImageAlt: "Những người trẻ HolaRise cùng ngồi bên nhau đón bình minh trên đồi nhìn xuống mặt hồ Hòa Lạc.",
  heroImageAltEn: "A group watches the sunrise from a hillside above the lake in Hoa Lac.",
  heroIsIllustration: true,
  aboutImage: "/assets/images/hero-holarise-binh-minh.webp",
  aboutImageAlt: "Bình minh trên đồi và mặt hồ Hòa Lạc — nơi khởi nguồn hành trình của cộng đồng người trẻ HolaRise.",
  aboutImageAltEn: "Sunrise over a hillside and lake in Hoa Lac, where HolaRise began.",
  aboutIsIllustration: true,
  pillars: {
    holaheart: {
      image: "/assets/images/events/holaheart-2026-11-15/07-speaker-sharing.jpg",
      imageAlt: "Không gian đối thoại và lắng nghe tại sự kiện HolaHeart ở Hòa Lạc.",
      imageAltEn: "The venue of a HolaHeart listening circle in Hoa Lac.",
      isIllustration: false,
    },
    holagreen: {
      image: "/assets/images/illustrations/holagreen/G03.jpg",
      imageAlt: "Nhóm tình nguyện viên HolaGreen gìn giữ cảnh quan ven hồ Hòa Lạc.",
      imageAltEn: "An illustration of HolaGreen volunteers caring for the lakeside in Hoa Lac.",
      isIllustration: true,
    },
    holaconnect: {
      image: "/assets/images/illustrations/holaconnect/C04.jpg",
      imageAlt: "Thành viên HolaConnect trao tặng tủ sách thiếu nhi cho các em nhỏ.",
      imageAltEn: "An illustration of HolaConnect volunteers sharing books with children.",
      isIllustration: true,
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
  };

  for (const key of ["holaheart", "holagreen", "holaconnect"]) {
    const defP = DEFAULT_SITE_VISUALS.pillars[key];
    const p = srcPillars[key] && typeof srcPillars[key] === "object" ? srcPillars[key] : {};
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

  return jsonResponse({
    ok: true,
    visuals: mergeSiteVisuals(row?.value || "{}"),
  });
}

export async function onRequestPut(context) {
  const auth = await requireAdmin(context);
  if (!auth.ok) return auth.response;

  const parsed = await readJsonBody(context.request, 32 * 1024);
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
  const replacements = [
    ["heroImage", current.heroImage, next.heroImage],
    ["aboutImage", current.aboutImage, next.aboutImage],
    ...Object.entries(next.pillars).map(([key, pillar]) => [`pillars.${key}.image`, current.pillars[key].image, pillar.image]),
  ];
  for (const [field, previous, url] of replacements) {
    if (url === previous || !url.startsWith("/api/media/")) continue;
    const path = url.split(/[?#]/, 1)[0];
    const id = path.split("/").at(-1);
    const media = path.startsWith("/api/media/drive/") ? { driveFileId: id } : { kvMediaKey: id };
    const access = await checkMediaAssetAccess(context.env, new Request(context.request.url), media);
    if (access.restricted) {
      return errorResponse(400, "VALIDATION_ERROR", "Chọn ảnh đã được duyệt công khai.", {
        [field]: "Ảnh này đang giới hạn quyền xem.",
      });
    }
  }

  const now = new Date().toISOString();
  await context.env.DB.prepare("INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?, ?, ?)")
    .bind("site_visuals_json", JSON.stringify(validated.value), now)
    .run();

  return jsonResponse({
    ok: true,
    visuals: mergeSiteVisuals(JSON.stringify(validated.value)),
    message: "Đã cập nhật hình ảnh giao diện thành công!",
  });
}
