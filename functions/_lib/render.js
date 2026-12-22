/**
 * Server-side HTML & JSON-LD rendering helpers for Cloudflare Pages Functions SSR.
 * Mirrors build.py markup pixel-for-pixel while preventing XSS via strict escaping.
 */

import driveWebAssets from "../../data/drive-web.js";
import imageWidths from "../../data/image-widths.js";
import { DRIVE_WEB_VARIANT_VERSION } from "./drive.js";
import { COMMUNITY_STORY, isSafeExternalHttpsUrl, isSafeMediaUrl, parsePostPhoto } from "./validation.js";
import { EVENT_PUBLIC_SLUGS } from "./event-route-config.js";

export const SITE_URL = "https://holarise.org";
export const BRAND_SHORT_NAME = "Cộng đồng HolaRise";
export const BRAND_FULL_NAME = "HolaRise – Cộng đồng Thanh niên Hoà Lạc";
export const LOGO_MARK_URL = `${SITE_URL}/assets/images/pwa/icon-512.png?v=79a4756fc8`;

const ICON_CALENDAR =
  '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>';
const ICON_PIN =
  '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export function resolveEventSlug(ws) {
  if (!ws) return "";
  const rawHref = String(ws.href || "").trim();
  if (rawHref.startsWith("/su-kien/")) {
    return rawHref.slice("/su-kien/".length).replace(/^\/+|\/+$/g, "");
  }
  const explicitSlug = String(ws.slug || "").trim().replace(/^\/+|\/+$/g, "");
  if (explicitSlug) return explicitSlug;
  const id = String(ws.id || "").trim().toLowerCase();
  if (Object.hasOwn(EVENT_PUBLIC_SLUGS, id)) return EVENT_PUBLIC_SLUGS[id];
  return id.replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "");
}

export function resolveEventHref(ws) {
  if (!ws) return "";
  const raw = String(ws.href || "").trim();
  if (raw.startsWith("/") && !raw.startsWith("//")) return raw;
  const slug = resolveEventSlug(ws);
  return slug ? `/su-kien/${slug}/` : "";
}

export function buildEventIsoTimes(dateStr, timeStr) {
  const date = ISO_DATE_RE.test(String(dateStr || "").trim()) ? String(dateStr).trim() : "";
  if (!date) return { startIso: "", endIso: "", icsStart: "", icsEnd: "" };
  const m = String(timeStr || "").match(/(\d{1,2})[:h](\d{2})/);
  if (!m) return { startIso: date, endIso: "", icsStart: "", icsEnd: "" };
  const hh = Math.min(23, Math.max(0, Number(m[1])));
  const mm = Math.min(59, Math.max(0, Number(m[2])));
  const endMatch = String(timeStr || "").match(/[–—-]\s*(\d{1,2})[:h](\d{2})/);
  const endHh = endMatch ? Math.min(23, Math.max(hh, Number(endMatch[1]))) : Math.min(23, hh + 2);
  const endMm = endMatch ? Math.min(59, Math.max(0, Number(endMatch[2]))) : mm;
  const pad = (n) => String(n).padStart(2, "0");
  const startIso = `${date}T${pad(hh)}:${pad(mm)}:00+07:00`;
  const endIso = `${date}T${pad(endHh)}:${pad(endMm)}:00+07:00`;
  const toIcs = iso => {
    const value = new Date(iso);
    return Number.isFinite(value.getTime()) ? value.toISOString().replace(/[-:]/g, "").replace(".000Z", "Z") : "";
  };
  return {
    startIso,
    endIso,
    icsStart: toIcs(startIso),
    icsEnd: toIcs(endIso),
  };
}

export function escHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;");
}

function imageVariant(src, width) {
  const stem = src.slice("/assets/images/".length, src.lastIndexOf("."));
  return `/assets/images/web/${stem}-${width}.webp`;
}

function isDriveImageUrl(src) {
  const s = String(src || "").trim();
  return s.startsWith("/api/media/drive/") && !/[?&](?:kind=(?:video|audio)|download=1|raw=1)\b/i.test(s);
}

function driveSizedUrl(src, width) {
  const base = String(src || "").split("?")[0];
  return `${base}?w=${width}&v=${DRIVE_WEB_VARIANT_VERSION}`;
}

function driveWebAsset(src) {
  const id = isDriveImageUrl(src) ? String(src).split("?")[0].split("/").at(-1) : "";
  return Object.hasOwn(driveWebAssets, id) ? driveWebAssets[id] : null;
}

export function fullImageUrl(src) {
  const widths = Object.hasOwn(imageWidths, src) && imageWidths[src];
  return widths ? imageVariant(src, widths.at(-1)) : src;
}

export function imageAttrs(src, sizes) {
  const widths = Object.hasOwn(imageWidths, src) && imageWidths[src];
  if (widths) {
    const attrs = `src="${escHtml(src)}"`;
    const srcset = widths.map((width) => `${imageVariant(src, width)} ${width}w`).join(", ");
    return `${attrs} srcset="${escHtml(srcset)}" sizes="${escHtml(sizes)}"`;
  }
  if (isDriveImageUrl(src)) {
    const fallbackSrc = driveSizedUrl(src, 960);
    const candidates = driveWebAsset(src)?.widths || [480, 960, 1280];
    const srcset = candidates.map((w) => `${driveSizedUrl(src, w)} ${w}w`).join(", ");
    return `src="${escHtml(fallbackSrc)}" srcset="${escHtml(srcset)}" sizes="${escHtml(sizes)}"`;
  }
  return `src="${escHtml(src)}"`;
}

export function absUrl(path) {
  const s = String(path || "").trim();
  if (!s) return `${SITE_URL}/`;
  if (s.startsWith("https://") || s.startsWith("http://")) return s;
  return SITE_URL + (s.startsWith("/") ? s : "/" + s);
}

export function safeJsonParse(raw, fallback) {
  if (Array.isArray(raw) || (raw && typeof raw === "object")) return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function getTodayVnIso(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const map = {};
  for (const p of parts) map[p.type] = p.value;
  return `${map.year}-${map.month}-${map.day}`;
}

export function derivePillarFilter(label = "", filters = [], categorySlug = "") {
  if (categorySlug === COMMUNITY_STORY) return "";
  const tokens = Array.isArray(filters) ? filters.map((x) => String(x || "").toLowerCase()) : [];
  for (const t of tokens) {
    if (t === "holaheart" || t === "holagreen" || t === "holaconnect") {
      return t;
    }
  }
  const lower = `${String(label || "").toLowerCase()} ${String(categorySlug || "").toLowerCase()}`;
  if (lower.includes("holagreen") || lower.includes("moi-truong") || tokens.includes("sach")) {
    return "holagreen";
  }
  if (lower.includes("holaconnect") || lower.includes("cong-dong") || tokens.includes("se-chia")) {
    return "holaconnect";
  }
  if (lower.includes("holaheart") || lower.includes("workshop") || tokens.includes("biet-on")) {
    return "holaheart";
  }
  return "holaheart";
}

export function serializePostRow(row) {
  if (!row) return null;
  const filters = safeJsonParse(row.filters_json, []);
  const pillar = derivePillarFilter(row.category, filters, row.category_slug);
  const blocks = safeJsonParse(row.content_json, []);
  const metadata = blocks?.[0]?.type === "story-meta" ? blocks[0] : null;
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    category: row.category,
    categorySlug: row.category_slug,
    filters,
    pillar,
    date: row.date,
    dateDisplay: row.date_display,
    readTime: row.read_time,
    author: row.author,
    image: row.image,
    imageAlt: row.image_alt,
    excerpt: row.excerpt,
    location: typeof metadata?.location === "string" ? metadata.location : "",
    content: Array.isArray(blocks) ? blocks.filter((block) => typeof block === "string") : [],
    youtubeUrl: row.youtube_url || "",
    status: row.status,
    submittedBy: row.submitted_by || "",
    submittedById: row.submitted_by_id || "",
    reviewedBy: row.reviewed_by || "",
    reviewedAt: row.reviewed_at || "",
    reviewNote: row.review_note || "",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function serializeEventRow(row) {
  if (!row) return null;
  const filters = safeJsonParse(row.filters_json, []);
  const titlePillar = String(row.title || "").match(/^(holaheart|holagreen|holaconnect)\s+[·–—-]/i)?.[1];
  const typePillar = String(row.type || "").match(/^(holaheart|holagreen|holaconnect)\b/i)?.[1];
  const pillar = (titlePillar || typePillar)?.toLowerCase() || derivePillarFilter(row.type, filters);
  const slug = resolveEventSlug({ id: row.id, slug: row.slug, href: row.href });
  return {
    id: row.id,
    slug,
    kind: row.kind,
    type: row.type,
    filters,
    pillar,
    date: row.date,
    dateDisplay: row.date_display,
    time: row.time,
    location: row.location,
    fee: row.fee,
    seats: row.seats,
    seatCapacity: Number(row.seat_capacity || 0),
    externalBooked: Number(row.external_booked || 0),
    showSeatBar: Boolean(row.show_seat_bar),
    title: row.title,
    titleEn: row.title_en || "",
    summary: row.summary,
    summaryEn: row.summary_en || "",
    highlights: safeJsonParse(row.highlights_json, []),
    participants: row.participants,
    image: row.image,
    imageAlt: row.image_alt,
    zaloGroupUrl: row.zalo_group_url || "",
    rsvpClosed: Boolean(row.closure_reason) || Number(row.rsvp_closed || 0) === 1,
    closureReason: row.closure_reason || "",
    webBooked: row.web_booked,
    stageOverride: row.stage_override || "auto",
    reelAudioUrl: row.reel_audio_url || "",
    reelAudioTitle: row.reel_audio_title || "",
    youtubeUrl: row.youtube_url || "",
    status: row.status,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function isEventFinished(ev, now = new Date()) {
  if (!ev) return false;
  const override = String(ev.stageOverride || ev.stage_override || "auto").toLowerCase();
  if (override === "memory") return true;
  if (override === "invite") return false;
  if (ev.kind === "past") return true;
  const dateStr = String(ev.date || "").trim();
  if (!ISO_DATE_RE.test(dateStr)) return false;
  const todayVn = getTodayVnIso(now);
  if (dateStr < todayVn) return true;
  if (dateStr > todayVn) return false;
  const times = buildEventIsoTimes(dateStr, ev.time);
  if (times.endIso) {
    const endMs = Date.parse(times.endIso);
    if (Number.isFinite(endMs)) {
      return now.getTime() >= endMs;
    }
  }
  return false;
}

// Count published seats in the same query as the calendar, including external reservations at render time.
export const publicCalendarSql = `SELECT e.*,
  CASE WHEN e.seat_capacity > 0 THEN
    (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id AND r.status != 'cancelled')
    ELSE 0 END AS web_booked
  FROM events e WHERE e.status = 'published'
  ORDER BY e.sort_order ASC, e.date ASC, e.created_at DESC`;

export function splitEventsByDate(rows, now = new Date()) {
  const upcoming = [];
  const past = [];

  for (const row of rows || []) {
    const ev = row && row.pillar ? row : serializeEventRow(row);
    if (!ev) continue;
    if (isEventFinished(ev, now)) {
      if (!ev.closureReason) past.push(ev);
    } else {
      upcoming.push(ev);
    }
  }

  upcoming.sort(
    (a, b) =>
      (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0) ||
      String(a.date || "").localeCompare(String(b.date || "")) ||
      String(b.createdAt || "").localeCompare(String(a.createdAt || ""))
  );
  past.sort(
    (a, b) =>
      (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0) ||
      String(b.date || "").localeCompare(String(a.date || "")) ||
      String(b.createdAt || "").localeCompare(String(a.createdAt || ""))
  );

  return { upcoming, past };
}

export function renderNextGathering(rows, current, lang = "vi", now = new Date()) {
  const isEn = lang === "en";
  const today = getTodayVnIso(now);
  const currentStart = current && buildEventIsoTimes(current.date, current.time).startIso;
  const cutoff = Math.max(now.getTime(), Date.parse(currentStart) || 0);
  let next = null;
  let earliest = "";
  for (const row of rows) {
    const event = serializeEventRow(row);
    if (event.id === current?.id || event.status !== "published" || isEventFinished(event, now)) continue;
    if (!getEventBookingState(event, row.web_booked).canBook) continue;
    const { startIso } = buildEventIsoTimes(event.date, event.time);
    const startMs = Date.parse(startIso);
    if (!Number.isFinite(startMs) || !resolveEventSlug(event)) continue;
    // A date-only invitation has no confirmed hour, so compare by local day.
    const afterCutoff = startIso.length === 10
      ? event.date >= today && event.date >= (current?.date || "")
      : startMs > cutoff;
    if (!afterCutoff) continue;
    if (!next || startIso < earliest) {
      next = event;
      earliest = startIso;
    }
  }
  const heading = isEn ? "Next gathering" : "Buổi gặp tiếp theo";
  let href = isEn ? "/en/schedule/" : "/lich-hoat-dong/";
  let label = isEn ? "See the gathering schedule" : "Xem lịch hoạt động";
  if (next) {
    const enHref = resolvePublicEventHrefEn(next);
    href = (isEn && enHref) || resolveEventHref(next);
    const title = isEn ? (enHref ? next.titleEn : "Gathering in Vietnamese") : next.title;
    const date = isEn
      ? new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(next.date))
      : next.date.split("-").reverse().join("/");
    label = `${title} · ${date}`;
  }
  return `<section class="next-gathering"><h2>${heading}</h2><a href="${escHtml(href)}">${escHtml(label)}</a></section>`;
}

export async function applyNextGathering(html, db, current = null, lang = "vi") {
  if (!db || !html.includes("<!-- CMS:NEXT_GATHERING:START -->")) return html;
  const now = new Date();
  let rows = [];
  try {
    const result = await db.prepare(
      `SELECT e.*, CASE WHEN e.seat_capacity > 0 THEN
         (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id AND r.status != 'cancelled')
         ELSE 0 END AS web_booked
       FROM events e WHERE e.status = 'published' AND e.date >= ?
         AND COALESCE(e.rsvp_closed, 0) = 0 ORDER BY e.date, e.id`
    ).bind(getTodayVnIso(now)).all();
    rows = result.results || [];
  } catch {
    // Keep a route to the schedule if availability cannot be verified.
  }
  return replaceMarker(html, "NEXT_GATHERING", renderNextGathering(rows, current, lang, now));
}

function rsvpFollowupAttributes(event) {
  const { icsStart, icsEnd } = buildEventIsoTimes(event.date, event.time);
  return `data-zalo-group="${escHtml(event.zaloGroupUrl)}" data-ics-start="${icsStart}" data-ics-end="${icsEnd}"`;
}

export function syncInvitationRsvpAttributes(html, event, lang = "vi") {
  const followup = rsvpFollowupAttributes(event);
  const { startIso, icsStart, icsEnd } = buildEventIsoTimes(event.date, event.time);
  const isEn = lang === "en";
  const date = new Date(event.date + "T00:00:00Z");
  const dateLabel = Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat(isEn ? "en-GB" : "vi-VN", { day: "numeric", month: isEn ? "short" : "numeric", year: "numeric", timeZone: "UTC" }).format(date)
    : "";
  const timeLabel = [event.time, dateLabel].filter(Boolean).join(", ");
  const calendar = new URL("https://calendar.google.com/calendar/render");
  calendar.search = new URLSearchParams({ action: "TEMPLATE", text: isEn ? event.titleEn || event.title : event.title, dates: icsStart && icsEnd ? icsStart + "/" + icsEnd : "", location: event.location || "" }).toString();
  html = html.replace(/<a data-rsvp-calendar-link href="[^"]*"/g, () => '<a data-rsvp-calendar-link href="' + escHtml(calendar.href) + '"');
  html = html.replace(/<(time|div|p)\b([^>]*data-event-time-label[^>]*)>[\s\S]*?<\/\1>/g, (_, tag, attrs) => {
    const liveAttrs = attrs.replace(/datetime="[^"]*"/g, () => 'datetime="' + escHtml(startIso) + '"');
    return "<" + tag + liveAttrs + ">" + escHtml(timeLabel) + "</" + tag + ">";
  });
  html = html.replace(/data-rsvp-group-note(?: hidden)?/g, event.zaloGroupUrl ? "data-rsvp-group-note" : "data-rsvp-group-note hidden");
  html = html.replace(/data-rsvp-calendar-note(?: hidden)?/g, icsStart && icsEnd ? "data-rsvp-calendar-note" : "data-rsvp-calendar-note hidden");
  return html.replace(/<button\b[^>]*\bdata-register-event="[^"]*"[^>]*>/g, button =>
    button.replace(/ data-(?:zalo-group|ics-start|ics-end)="[^"]*"/g, "")
      .replace(/data-event-time="[^"]*"/g, () => 'data-event-time="' + escHtml(timeLabel) + '"')
      .replace(/data-event-date="[^"]*"/g, () => 'data-event-date="' + escHtml(dateLabel) + '"')
      .replace(/>$/, () => ` ${followup}>`)
  );
}

export function renderHeroUpcomingBar(upcoming) {
  if (!upcoming || upcoming.length === 0) return "";
  const ws = upcoming[0];
  const eventHref = resolveEventHref(ws);
  const titleHtml = eventHref
    ? `<a class="upcoming-title upcoming-title--link" href="${escHtml(eventHref)}">${escHtml(ws.title)}</a>`
    : `<span class="upcoming-title">${escHtml(ws.title)}</span>`;
  const actionsHtml = eventHref
    ? `<div class="upcoming-bar-actions">
      <a class="btn btn--primary btn--sm" href="${escHtml(eventHref)}">Xem thư mời &amp; Giữ chỗ →</a>
      <button class="btn btn--outline btn--sm" type="button" ${rsvpFollowupAttributes(ws)} data-register-event="${escHtml(ws.title)}" data-event-id="${escHtml(ws.id)}" data-event-date="${escHtml(ws.dateDisplay)}" data-event-time="${escHtml(ws.time)}" data-event-location="${escHtml(ws.location)}" data-event-fee="${escHtml(ws.fee)}" data-event-type="${escHtml(ws.type)}" data-event-href="${escHtml(eventHref)}">Giữ chỗ nhanh</button>
    </div>`
    : `<button class="btn btn--outline btn--sm" type="button" ${rsvpFollowupAttributes(ws)} data-register-event="${escHtml(ws.title)}" data-event-id="${escHtml(ws.id)}" data-event-date="${escHtml(ws.dateDisplay)}" data-event-time="${escHtml(ws.time)}" data-event-location="${escHtml(ws.location)}" data-event-fee="${escHtml(ws.fee)}" data-event-type="${escHtml(ws.type)}">Giữ chỗ tham gia</button>`;

  return `<div class="upcoming-bar" aria-label="Sự kiện sắp diễn ra">
  <div class="container upcoming-bar-inner">
    <div class="upcoming-bar-info">
      <span class="upcoming-bar-badge"><span class="upcoming-dot" aria-hidden="true"></span><span class="upcoming-label">Sắp diễn ra</span></span>
      ${titleHtml}
      <span class="upcoming-sep" aria-hidden="true">·</span>
      <span class="upcoming-date">${escHtml(ws.dateDisplay)} (${escHtml(ws.time)})</span>
      <span class="upcoming-sep" aria-hidden="true">·</span>
      <span class="upcoming-fee">${escHtml(ws.fee)}</span>
    </div>
    ${actionsHtml}
  </div>
</div>`;
}

export function resolveEventHrefEn(ev) {
  const slug = resolveEventSlug(ev);
  return slug ? `/en/events/${slug}/` : "";
}

export function resolvePublicEventHrefEn(ev) {
  return String(ev?.titleEn || "").trim() && String(ev?.summaryEn || "").trim()
    ? resolveEventHrefEn(ev)
    : "";
}

export async function findPublishedEvent(db, slug) {
  const legacyId = Object.keys(EVENT_PUBLIC_SLUGS).find((id) => EVENT_PUBLIC_SLUGS[id] === slug) || slug;
  const row = await db.prepare("SELECT * FROM events WHERE id = ? AND status = 'published'").bind(legacyId).first();
  return serializeEventRow(row);
}

export function renderEventLocaleLinks(html, event, lang = "vi") {
  if (lang === "en" || resolvePublicEventHrefEn(event)) return html;
  return html
    .replace(/\s*<link\b[^>]*\bhreflang="(?:vi|en|x-default)"[^>]*>/gi, "")
    .replace(/(<a class="lang-switch" href=")[^"]*(" aria-label=")[^"]*"/g,
      '$1/en/schedule/$2Xem lịch hoạt động bằng tiếng Anh"');
}

export function eventArchiveSummary(event, lang = "vi") {
  const isEn = lang === "en";
  const date = String(event?.date || "").trim();
  const dateValue = new Date(`${date}T00:00:00Z`);
  const dateLabel = ISO_DATE_RE.test(date) && Number.isFinite(dateValue.getTime())
    ? (isEn ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(dateValue) : date.split("-").reverse().join("/"))
    : "";
  const location = String(event?.location || "").trim();
  const title = String((isEn ? event?.titleEn : event?.title) || "").trim();
  const facts = [title, dateLabel, location].filter(Boolean).join(" · ");
  return isEn ? `Gathering archive. ${facts}` : `Tư liệu buổi gặp. ${facts}`;
}

const FREE_ADMISSION = /^(?:miễn phí(?: tham dự)?|free(?: admission)?)(?=$|\s*[·(])/i;

export function formatEventFeeVi(event) {
  return String(event?.fee || "Chi phí đang được xác nhận").trim().replace(FREE_ADMISSION, "0 đồng");
}

export function getEventAdmissionPrice(fee) {
  const value = String(fee || "").trim();
  if (FREE_ADMISSION.test(value)) return 0;
  const amount = value.match(/^(?:phí tham dự\s*:?\s*)?(\d+(?:[., ]\d{3})*)\s*(?:vnd|vnđ|đ|₫)$/i)?.[1];
  if (!amount) return null;
  const price = Number(amount.replace(/[., ]/g, ""));
  return Number.isSafeInteger(price) ? price : null;
}

export function formatEventFeeEn(event) {
  const price = getEventAdmissionPrice(event?.fee);
  if (price === 0) return "0 VND";
  if (price !== null) return `${new Intl.NumberFormat("en").format(price)} VND`;
  return "See admission details in the Vietnamese invitation";
}

export function getEventSeoImage(image) {
  const url = String(image || "").trim();
  const local = url.startsWith(`${SITE_URL}/`) ? url.slice(SITE_URL.length) : url;
  return /^\/assets\/images\/(?:[a-z0-9_-]+\/)*[a-z0-9_.-]+\.(?:jpe?g|png|webp|avif)$/i.test(local)
    ? absUrl(local)
    : "";
}

function compactDatePill(dateDisplay, lang = "vi") {
  const raw = String(dateDisplay || "").trim();
  if (!raw) return "";
  const lower = raw.toLowerCase();
  if (lang === "en") {
    const dayMapEn = [
      ["sunday", "Sun"], ["monday", "Mon"], ["tuesday", "Tue"],
      ["wednesday", "Wed"], ["thursday", "Thu"], ["friday", "Fri"], ["saturday", "Sat"],
      ["chủ nhật", "Sun"], ["thứ hai", "Mon"], ["thứ ba", "Tue"],
      ["thứ tư", "Wed"], ["thứ năm", "Thu"], ["thứ sáu", "Fri"], ["thứ bảy", "Sat"],
    ];
    const matchEn = raw.match(/(\d{1,2}\s+[A-Za-z]{3})/);
    const matchNum = raw.match(/(\d{1,2}\/\d{1,2})(?:\/\d{2,4})?/);
    const shortDate = matchEn ? matchEn[1] : matchNum ? matchNum[1] : raw;
    for (const [fullDay, shortDay] of dayMapEn) {
      if (lower.includes(fullDay)) return `${shortDay} · ${shortDate}`;
    }
    return shortDate;
  }
  const dayMap = [
    ["chủ nhật", "CN"],
    ["thứ hai", "T2"],
    ["thứ ba", "T3"],
    ["thứ tư", "T4"],
    ["thứ năm", "T5"],
    ["thứ sáu", "T6"],
    ["thứ bảy", "T7"],
  ];
  const match = raw.match(/(\d{1,2}\/\d{1,2})(?:\/\d{2,4})?/);
  const shortDate = match ? match[1] : raw;
  for (const [fullDay, shortDay] of dayMap) {
    if (lower.includes(fullDay)) {
      return `${shortDay} · ${shortDate}`;
    }
  }
  return shortDate;
}

function compactPillarLabel(typeStr) {
  const raw = String(typeStr || "").trim();
  if (!raw) return "HolaRise";
  return raw.split("·")[0].trim() || raw;
}

function compactFeeLabel(feeStr, lang = "vi") {
  const raw = String(feeStr || "").trim();
  if (!raw) return lang === "en" ? "Free" : "Miễn phí";
  const head = raw.split("·")[0].trim();
  const lower = head.toLowerCase();
  if (lower.includes("miễn phí") || lower.includes("0đ") || lower.includes("free")) {
    return lang === "en" ? "Free" : "Miễn phí";
  }
  return head.slice(0, 20);
}

function compactSeatsLabel(seatsStr, lang = "vi") {
  const raw = String(seatsStr || "").trim();
  const m = raw.match(/(\d+)/);
  if (m) return lang === "en" ? `${m[1]} seats` : `${m[1]} chỗ`;
  return raw.slice(0, 16);
}

export function getEventBookingState(ev, webBookedCount = 0) {
  const cap = Math.max(0, Number(ev?.seatCapacity || 0));
  const ext = Math.max(0, Number(ev?.externalBooked || 0));
  const web = Math.max(0, Number(webBookedCount || 0));
  const totalBooked = web + ext;
  const remaining = cap > 0 ? Math.max(0, cap - totalBooked) : null;
  const reason = ev?.closureReason || "";
  const isClosed = Boolean(ev?.rsvpClosed || reason || (cap > 0 && webBookedCount == null));
  const isFull = cap > 0 && remaining === 0;
  return {
    cap,
    ext,
    web,
    totalBooked,
    remaining,
    isClosed,
    reason,
    isFull,
    canBook: !isClosed && !isFull,
  };
}

function bookingLabel(booking, lang) {
  const en = lang === "en";
  if (booking.reason === "cancelled") return en ? "Cancelled" : "Đã hủy";
  if (booking.reason === "postponed") return en ? "Postponed" : "Tạm hoãn";
  if (booking.isClosed) return en ? "RSVP closed" : "Đã đóng giữ chỗ";
  return en ? "All seats filled" : "Đã đủ chỗ tham dự";
}

export function applyInvitationActions(html, event, booking, lang, group, companions = []) {
  if (booking.canBook) {
    const en = lang === "en";
    const names = companions.map(c => c.name).filter(Boolean).join(", ");
    const action = names
      ? (en ? "Ask your host" : "Hỏi người đón")
      : (en ? "Ask the coordinator" : "Hỏi người điều phối");
    const trigger = `<button class="invite-text-btn" type="button" data-open-event-chat
      data-event-id="${escHtml(event.id)}" data-event-title="${escHtml(en ? event.titleEn : event.title)}"
      data-zalo-group="${escHtml(event.zaloGroupUrl || "")}"
      data-companion-names="${escHtml(names || (en ? "HolaRise Coordinator" : "Ban Điều phối HolaRise"))}">${action}</button>`;
    // Keep the second share action lower on the invitation.
    return html.replace(/<button[^>]* data-open-invite-share[^>]*>[\s\S]*?<\/button>/, () => trigger);
  }
  const label = bookingLabel(booking, lang);
  const schedule = lang === "en" ? "/en/schedule/" : "/lich-hoat-dong/";
  const link = lang === "en" ? "View the schedule" : "Xem lịch hoạt động";
  if (booking.reason) {
    // An old invitation can include travel plans and personal notes for an obsolete date.
    html = replaceMarker(html, "EVENT_SEAT_BAR", "")
      .replace(/<section class="section invite-letter-section"[^>]*>[\s\S]*?<\/section>/g, "")
      .replace(/<div class="invite-meta-bar invite-meta-bar--luma">\s*<dl class="invite-meta-facts">[\s\S]*?<\/dl>/,
        '<div class="invite-meta-bar invite-meta-bar--luma">')
      .replace(/<div class="invite-rsvp-facts">[\s\S]*?<\/div>/g, "");
  }
  html = replaceMarker(html, "EVENT_HERO_RSVP_BTN", renderClosedHeroRsvpBtnHtml(booking, lang));
  html = replaceMarker(html, "EVENT_RSVP_BLOCK", renderClosedRsvpBlockHtml(event, booking, lang, group));
  return html
    .replace(/<section class="hl-env-stage"[^>]*>[\s\S]*?<\/section>/g, "")
    .replace(/<p class="invite-closing">[\s\S]*?<\/p>/g, "")
    .replace(/<div class="invite-rsvp-card-top">[\s\S]*?<\/div>/g, "")
    .replace(/<p class="invite-arrival-note">[\s\S]*?<\/p>/g, "")
    .replace(/<button[^>]* data-open-invite-share[^>]*>[\s\S]*?<\/button>/g,
      '<a class="invite-text-btn" href="' + schedule + '">' + link + '</a>')
    .replace(/<p class="invite-rsvp-footnote">[\s\S]*?<\/p>/g, "")
    .replace(/(<h2 id="ws-rsvp-heading"[^>]*>)[\s\S]*?<\/h2>/, "$1" + label + "</h2>");
}

export function renderClosedHeroRsvpBtnHtml(booking, lang = "vi") {
  const label = bookingLabel(booking, lang);
  return `<span class="btn btn--disabled btn--sm" aria-disabled="true">${escHtml(label)}</span>`;
}

export function renderClosedRsvpBlockHtml(ev, booking, lang = "vi", defaultZalo = "https://zalo.me/g/7fock88aizzrdkmr9ggf") {
  const isEn = lang === "en";
  const zaloUrl = escHtml(ev?.zaloGroupUrl || defaultZalo);
  const scheduleHref = isEn ? "/en/schedule/" : "/lich-hoat-dong/";
  if (booking?.reason) {
    return `<a class="btn btn--primary" href="${scheduleHref}">${isEn ? "View the schedule" : "Xem lịch hoạt động"}</a>`;
  }
  if (booking?.isClosed) {
    const lead = isEn
      ? "Seat reservation for this gathering is currently closed. Please follow our schedule for upcoming HolaRise sessions."
      : "Ban Điều Phối đã tạm đóng nhận giữ chỗ cho buổi gặp này. Mời bạn theo dõi lịch hoạt động tiếp theo của HolaRise.";
    const primaryLabel = isEn ? "View upcoming schedule" : "Xem lịch hoạt động tiếp theo";
    const secondaryLabel = isEn ? "Join Zalo Community ↗" : "Vào Nhóm Zalo cộng đồng ↗";
    return `<p class="invite-rsvp-lead invite-rsvp-lead--closed">${escHtml(lead)}</p>
      <div class="invite-rsvp-actions">
        <a class="btn btn--primary" href="${scheduleHref}">${escHtml(primaryLabel)}</a>
        <a class="btn btn--outline" href="${zaloUrl}" target="_blank" rel="noopener noreferrer">${escHtml(secondaryLabel)}</a>
      </div>`;
  }
  const capText = booking?.cap ? `${booking.cap}` : "";
  const lead = isEn
    ? capText
      ? `This gathering has reached its ${capText}-seat capacity. Join our Zalo community for early notice on the next session or last-minute openings.`
      : "All seats for this gathering are filled. Join our Zalo community for early notice on the next session."
    : capText
      ? `Buổi gặp đã nhận đủ ${capText} chỗ ngồi. Mời bạn vào Nhóm Zalo cộng đồng để nhận tin sớm buổi tiếp theo hoặc khi có chỗ trống phát sinh.`
      : "Buổi gặp đã nhận đủ chỗ tham dự. Mời bạn vào Nhóm Zalo cộng đồng để nhận tin sớm cho buổi tiếp theo.";
  const primaryLabel = isEn ? "Join Zalo for next session ↗" : "Vào Nhóm Zalo đón buổi sau ↗";
  const secondaryLabel = isEn ? "View upcoming schedule" : "Xem lịch hoạt động khác";
  return `<p class="invite-rsvp-lead invite-rsvp-lead--closed">${escHtml(lead)}</p>
      <div class="invite-rsvp-actions">
        <a class="btn btn--primary" href="${zaloUrl}" target="_blank" rel="noopener noreferrer">${escHtml(primaryLabel)}</a>
        <a class="btn btn--outline" href="${scheduleHref}">${escHtml(secondaryLabel)}</a>
      </div>`;
}

export function renderSeatBarHtml(ev, webBookedCount = 0, lang = "vi") {
  if (!ev || !ev.showSeatBar) return "";
  const isEn = lang === "en";
  const cap = Math.max(0, Number(ev.seatCapacity || 0));
  if (cap <= 0) return "";
  const ext = Math.max(0, Number(ev.externalBooked || 0));
  const web = Math.max(0, Number(webBookedCount || 0));
  const booked = Math.min(cap, web + ext);
  const remaining = Math.max(0, cap - booked);
  const pct = Math.min(100, Math.round((booked / cap) * 100));
  const statusText = isEn
    ? remaining === 0
      ? "All seats filled"
      : `${remaining} / ${cap} seats left`
    : remaining === 0
      ? "Đã đủ chỗ tham dự"
      : `Còn ${remaining} / ${cap} chỗ`;
  const pctText = isEn ? `${pct}% reserved` : `${pct}% đã giữ chỗ`;
  const urgentClass = remaining <= Math.max(3, Math.round(cap * 0.15)) ? " is-urgent" : "";
  return `<div class="invite-seat-meter${urgentClass}" aria-label="${escHtml(statusText)}">
        <div class="invite-seat-meter-row">
          <span class="invite-seat-meter-label">${escHtml(statusText)}</span>
          <span class="invite-seat-meter-pct">${pctText}</span>
        </div>
        <div class="invite-seat-meter-track" role="progressbar" aria-valuenow="${booked}" aria-valuemin="0" aria-valuemax="${cap}">
          <span class="invite-seat-meter-fill" style="width: ${pct}%;"></span>
        </div>
      </div>`;
}

function initialsFromName(name) {
  const parts = String(name || "HR").trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0] || ""}${parts[parts.length - 1][0] || ""}`.toUpperCase();
  }
  return String(name || "HR").slice(0, 2).toUpperCase();
}

export function renderEventCompanionsHtml(ev, companions = [], lang = "vi") {
  if (!ev || !ev.id) return "";
  const isEn = lang === "en";
  const safeEventId = escHtml(ev.id);
  const safeTitle = escHtml(isEn ? ev.titleEn || ev.title || "HolaRise Gathering" : ev.title || "Buổi gặp HolaRise");
  const safeZalo = escHtml(ev.zaloGroupUrl || "");
  const list = Array.isArray(companions) ? companions.filter(Boolean) : [];

  if (list.length === 0) {
    const kicker = isEn ? "First time coming alone?" : "Cần hỏi trước buổi gặp?";
    const note = isEn
      ? "Ask our event coordinator about directions, timing, or coming solo — no account needed."
      : "Cần hỏi đường đi, giờ đón hoặc đi một mình lần đầu — nhắn thẳng cho người điều phối buổi này, không cần tạo tài khoản.";
    const btnText = isEn ? "Message coordinator" : "Nhắn nhanh người điều phối";
    return `<div class="invite-companion-box invite-companion-box--fallback" data-event-companions-box>
        <div class="invite-companion-head">
          <span class="invite-companion-kicker">${kicker}</span>
        </div>
        <p class="invite-companion-note">${note}</p>
        <div class="invite-companion-actions">
          <button class="btn btn--outline btn--sm" type="button" data-open-event-chat data-event-id="${safeEventId}" data-event-title="${safeTitle}" data-zalo-group="${safeZalo}" data-companion-names="${isEn ? "HolaRise Coordinator" : "Ban Điều phối HolaRise"}">${btnText}</button>
        </div>
      </div>`;
  }

  const kicker = isEn
    ? list.length > 1
      ? "Welcoming hosts for this gathering"
      : "Your welcoming host for this gathering"
    : list.length > 1
      ? "Người đón bạn buổi này"
      : "Người đón bạn buổi này";

  const cards = list
    .map((c) => {
      const safeName = escHtml(c.name || (isEn ? "HolaRise Host" : "Người đồng hành"));
      const safeRole = escHtml(c.roleTitle || (isEn ? "Event Companion" : "Người đồng hành"));
      const safeGreeting = escHtml(
        c.greeting ||
          (isEn
            ? "Coming solo? Message me ahead of time and I will greet you at the entrance."
            : "Đi một mình cứ nhắn cho mình trước buổi gặp để mình ra đón bạn nhé.")
      );
      const avatarHtml = c.avatarUrl
        ? `<img class="invite-companion-avatar" src="${escHtml(c.avatarUrl)}" alt="${safeName}" width="44" height="44" loading="lazy" decoding="async">`
        : `<span class="invite-companion-initials" aria-hidden="true">${escHtml(initialsFromName(c.name))}</span>`;
      return `<div class="invite-companion-item">
          ${avatarHtml}
          <div class="invite-companion-meta">
            <div class="invite-companion-name-row">
              <strong>${safeName}</strong>
              <span class="invite-companion-role">${safeRole}</span>
            </div>
            <p class="invite-companion-greeting">${safeGreeting}</p>
          </div>
        </div>`;
    })
    .join("\n        ");

  const primaryName = list[0]?.name || (isEn ? "your host" : "người đón bạn");
  const firstName = primaryName.trim().split(/\s+/).slice(-1)[0] || primaryName;
  const btnText = isEn
    ? `Message ${escHtml(firstName)}`
    : `Nhắn nhanh cho ${escHtml(firstName)}`;
  const allNames = escHtml(list.map((c) => c.name).filter(Boolean).join(", "));

  return `<div class="invite-companion-box" data-event-companions-box>
        <div class="invite-companion-head">
          <span class="invite-companion-kicker">${kicker}</span>
        </div>
        <div class="invite-companion-list">
        ${cards}
        </div>
        <div class="invite-companion-actions">
          <button class="btn btn--outline btn--sm" type="button" data-open-event-chat data-event-id="${safeEventId}" data-event-title="${safeTitle}" data-zalo-group="${safeZalo}" data-companion-names="${allNames}">${btnText}</button>
        </div>
      </div>`;
}

export function renderWorkshopsHtml(upcoming) {
  if (!upcoming || upcoming.length === 0) {
    return "";
  }
  return upcoming
    .map((ws) => {
      const pillar = ws.pillar || derivePillarFilter(ws.type, ws.filters);
      const tokenSet = new Set([pillar, ...(ws.filters || [])]);
      const eventHref = resolveEventHref(ws);
      const eventIdAttr = ws.id ? ` data-event-id="${escHtml(ws.id)}"` : "";
      const eventHrefAttr = eventHref ? ` data-event-href="${escHtml(eventHref)}"` : "";
      const catAttr = ` data-workshop-card data-pillar="${escHtml(pillar)}" data-category="${escHtml(Array.from(tokenSet).join(" "))}"${eventIdAttr}${eventHrefAttr}`;
      const titleEnAttr = ws.titleEn ? ` data-title-en="${escHtml(ws.titleEn)}"` : "";
      const summaryEnAttr = ws.summaryEn ? ` data-summary-en="${escHtml(ws.summaryEn)}"` : "";
      const datePill = compactDatePill(ws.dateDisplay);
      const pillarLabel = compactPillarLabel(ws.type);
      const feeLabel = compactFeeLabel(ws.fee);
      const seatsLabel = compactSeatsLabel(ws.seats);
      const metaRight = [feeLabel, seatsLabel].filter(Boolean).join(" · ");

      const mediaInner = `<img ${imageAttrs(ws.image, "(max-width: 820px) calc(100vw - 40px), 420px")} alt="${escHtml(ws.imageAlt || ws.title)}" width="640" height="420" loading="lazy" decoding="async">
          <div class="event-card-badges">
            <span class="glass-badge">${escHtml(datePill)}</span>
          </div>`;
      const mediaHtml = eventHref
        ? `<a class="event-card-media event-card-media--link" data-curtain href="${escHtml(eventHref)}" aria-label="${escHtml(ws.title)}">
          ${mediaInner}
        </a>`
        : `<div class="event-card-media" data-curtain>
          ${mediaInner}
        </div>`;
      const titleHtml = eventHref
        ? `<h3 class="card-title"><a href="${escHtml(eventHref)}"${titleEnAttr}>${escHtml(ws.title)}</a></h3>`
        : `<h3 class="card-title"${titleEnAttr}>${escHtml(ws.title)}</h3>`;
      const footerHtml = eventHref
        ? `<div class="card-footer">
            <a class="btn btn--primary btn--sm event-card-cta" href="${escHtml(eventHref)}">
              <span data-i18n="cta.viewInvite">Xem thư mời &amp; Giữ chỗ</span>
              <span aria-hidden="true">→</span>
            </a>
          </div>`
        : `<div class="card-footer">
            <button class="btn btn--primary btn--sm event-card-cta" type="button" ${rsvpFollowupAttributes(ws)} data-register-event="${escHtml(ws.title)}" data-event-id="${escHtml(ws.id)}" data-event-date="${escHtml(ws.dateDisplay)}" data-event-time="${escHtml(ws.time)}" data-event-location="${escHtml(ws.location)}" data-event-fee="${escHtml(ws.fee)}" data-event-type="${escHtml(ws.type)}">
              <span data-i18n="cta.reserveSeat">Giữ chỗ tham dự</span>
              <span aria-hidden="true">→</span>
            </button>
          </div>`;

      return `<article class="event-card" data-stagger-item${catAttr}>
        ${mediaHtml}
        <div class="event-card-body">
          <div class="event-card-eyebrow">
            <span class="cat">${escHtml(pillarLabel)}</span>
            <span class="event-card-meta-pill">${escHtml(metaRight)}</span>
          </div>
          ${titleHtml}
          <p class="card-text"${summaryEnAttr}>${escHtml(ws.summary)}</p>
          <div class="event-info-inline">
            <span class="event-info-row">${ICON_CALENDAR} <span>${escHtml(ws.time)}</span></span>
            <span class="event-info-row">${ICON_PIN} <span>${escHtml(ws.location)}</span></span>
          </div>
          ${footerHtml}
        </div>
      </article>`;
    })
    .join("\n      ");
}

function compactLocation(raw) {
  const loc = String(raw || "").trim();
  if (!loc) return "";
  return loc.replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s{2,}/g, " ").trim();
}

export function renderHomeUpcomingCardsHtml(upcoming, keepFullLocation = false, lang = "vi") {
  if (!upcoming || upcoming.length === 0) return "";
  const isEn = lang === "en";
  return upcoming
    .map((ws) => {
      const pillar = ws.pillar || derivePillarFilter(ws.type, ws.filters);
      const tokenSet = new Set([pillar, ...(ws.filters || [])]);
      const enHref = isEn ? resolvePublicEventHrefEn(ws) : "";
      const eventHref = enHref || resolveEventHref(ws);
      const eventIdAttr = ws.id ? ` data-event-id="${escHtml(ws.id)}"` : "";
      const eventHrefAttr = eventHref ? ` data-event-href="${escHtml(eventHref)}"` : "";
      const catAttr = ` data-workshop-card data-pillar="${escHtml(pillar)}" data-category="${escHtml(Array.from(tokenSet).join(" "))}"${eventIdAttr}${eventHrefAttr}`;
      const displayTitle = isEn ? ws.titleEn || "Gathering in Vietnamese" : ws.title;
      const datePill = compactDatePill(ws.dateDisplay, lang);
      const pillarLabel = compactPillarLabel(ws.type);
      const feeLabel = compactFeeLabel(ws.fee, lang);
      const booking = getEventBookingState(ws, ws.webBooked);
      const seatsLabel = booking.canBook ? compactSeatsLabel(ws.seats, lang) : bookingLabel(booking, lang);
      const langTag = isEn && !enHref ? "Vietnamese event page" : "";
      const metaRight = [feeLabel, seatsLabel, langTag].filter(Boolean).join(" · ");
      const locText = keepFullLocation ? String(ws.location || "").trim() : compactLocation(ws.location);
      const infoLine = [ws.time || "", locText].filter(Boolean).join(" · ");

      const titleHtml = !eventHref && !booking.canBook
        ? `<h3 class="card-title">${escHtml(displayTitle)}</h3>`
        : eventHref
        ? `<h3 class="card-title"><a class="card-link" href="${escHtml(eventHref)}">${escHtml(displayTitle)}</a></h3>`
        : `<h3 class="card-title"><button class="card-link card-link--btn" type="button" ${rsvpFollowupAttributes(ws)} data-register-event="${escHtml(displayTitle)}" data-event-id="${escHtml(ws.id)}" data-event-date="${escHtml(ws.dateDisplay)}" data-event-time="${escHtml(ws.time)}" data-event-location="${escHtml(ws.location)}" data-event-fee="${escHtml(ws.fee)}" data-event-type="${escHtml(ws.type)}">${escHtml(displayTitle)}</button></h3>`;

      return `<article class="event-card event-card--editorial" data-stagger-item${catAttr}>
        <div class="event-card-media" data-curtain>
          <img ${imageAttrs(ws.image, "(max-width: 820px) calc(100vw - 40px), 560px")} alt="${escHtml(ws.imageAlt || displayTitle)}" width="640" height="420" loading="lazy" decoding="async">
          <div class="event-card-badges">
            <span class="glass-badge">${escHtml(datePill)}</span>
          </div>
        </div>
        <div class="event-card-body">
          <div class="event-card-eyebrow">
            <span class="cat">${escHtml(pillarLabel)}</span>
            <span class="event-card-meta-pill">${escHtml(metaRight)}</span>
          </div>
          ${titleHtml}
          <div class="event-card-foot">
            <span class="event-card-loc">${escHtml(infoLine)}</span>
            <span class="circle-go" aria-hidden="true">→</span>
          </div>
        </div>
      </article>`;
    })
    .join("\n      ");
}

function getNameInitials(name) {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "HR";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ""}${parts[parts.length - 1][0] || ""}`.toUpperCase();
}

function truncateQuote(raw, maxLen = 112) {
  const clean = String(raw || "").replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  const cut = clean.slice(0, maxLen).replace(/\s+\S*$/, "").trim();
  return `${cut || clean.slice(0, maxLen).trim()}…`;
}

function resolveVoiceHref(slug, past = [], lang = "vi") {
  const cleanSlug = String(slug || "").trim().replace(/^\/+|\/+$/g, "");
  const isEn = lang === "en";
  if (!cleanSlug) return isEn ? "/en/journey/" : "/hanh-trinh/";
  if (cleanSlug === "tinh-yeu-thuong-cua-me" || cleanSlug === "holaheart-musicspace") {
    return isEn ? `/en/journey/${cleanSlug}/#reflections` : `/hanh-trinh/${cleanSlug}/#huong-khi`;
  }
  const matched = (past || []).find((ev) => resolveEventSlug(ev) === cleanSlug);
  if (matched) {
    const enHref = isEn ? resolvePublicEventHrefEn(matched) : "";
    const base = enHref || resolveEventHref(matched);
    return `${base}#${enHref ? "reflections" : "huong-khi"}`;
  }
  return isEn ? "/en/journey/" : "/hanh-trinh/";
}

export function renderHeroLivePillHtml(upcoming = [], past = [], lang = "vi") {
  const isEn = lang === "en";
  const nextOpen = upcoming?.find(ws => getEventBookingState(ws, ws.webBooked).canBook);
  if (nextOpen) {
    const ws = nextOpen;
    const href = isEn
      ? resolvePublicEventHrefEn(ws) || "/en/schedule/"
      : resolveEventHref(ws) || "/lich-hoat-dong/";
    const dateRaw = (isEn ? ws.dateDisplayEn : "") || ws.dateDisplay || ws.date || "";
    const datePill = compactDatePill(dateRaw, lang) || dateRaw;
    const title = isEn ? ws.shortTitleEn || ws.titleEn || "Gathering in Vietnamese" : ws.shortTitle || ws.title || "";
    return `<a class="hero-live-pill" href="${escHtml(href)}"><span class="hero-live-dot" aria-hidden="true"></span><span class="hero-live-pill-text"><strong class="hero-live-pill-time">${escHtml(datePill)}</strong><span class="hero-live-pill-sep" aria-hidden="true">·</span><span class="hero-live-pill-title">${escHtml(title)}</span></span><span class="hero-live-pill-arrow" aria-hidden="true">→</span></a>`;
  }
  if (past && past.length > 0) {
    const ev = past[0];
    const href = isEn
      ? resolvePublicEventHrefEn(ev) || "/en/schedule/"
      : resolveEventHref(ev) || "/hanh-trinh/";
    const title = isEn ? ev.titleEn || "Gathering in Vietnamese" : ev.title || "";
    const label = isEn ? "Just held" : "Vừa khép lại";
    return `<a class="hero-live-pill hero-live-pill--past" href="${escHtml(href)}"><span class="hero-live-pill-text"><strong class="hero-live-pill-time">${escHtml(label)}</strong><span class="hero-live-pill-sep" aria-hidden="true">·</span><span class="hero-live-pill-title">${escHtml(title)}</span></span><span class="hero-live-pill-arrow" aria-hidden="true">→</span></a>`;
  }
  return "";
}

export function renderHeroVoiceCardHtml({ voices = [], past = [], lang = "vi" } = {}) {
  const isEn = lang === "en";
  const normalizedVoices = [];
  const seenKeys = new Set();

  for (const row of voices || []) {
    if (!row) continue;
    const quoteRaw = String(row.pull_quote || row.pullQuote || row.content || "").trim();
    const authorName = String(row.author_name || row.authorName || "").trim();
    if (!quoteRaw || !authorName) continue;
    const id = String(row.id || "").trim();
    const dedupKey = id || `${authorName.toLowerCase()}::${quoteRaw.slice(0, 40).toLowerCase()}`;
    if (seenKeys.has(dedupKey)) continue;
    seenKeys.add(dedupKey);

    const authorOrg = String(row.author_org || row.authorOrg || row.author_role || row.authorRole || "").trim();
    const rawAvatar = String(row.author_avatar_url || row.avatarUrl || "").trim();
    const avatarUrl = rawAvatar && isSafeMediaUrl(rawAvatar) ? rawAvatar : "";
    const slug = String(row.activity_slug || row.activitySlug || "").trim();
    const matchedEv = (past || []).find((ev) => resolveEventSlug(ev) === slug);
    const sourceLabel = matchedEv
      ? compactDatePill((isEn ? matchedEv.dateDisplayEn : "") || matchedEv.dateDisplay || matchedEv.date || "", lang) ||
        (isEn ? "Session recap" : "Cảm nhận buổi gặp")
      : isEn
        ? "Community voice"
        : "Cảm nhận buổi gặp";

    normalizedVoices.push({
      id,
      authorName,
      authorOrg: authorOrg || (isEn ? "HolaRise participant" : "Thành viên tham dự"),
      avatarUrl,
      initials: getNameInitials(authorName),
      quote: truncateQuote(quoteRaw, 112),
      heartCount: Math.max(0, Number(row.heart_count ?? row.heartCount ?? 0)),
      href: resolveVoiceHref(slug, past, lang),
      sourceLabel,
    });
    if (normalizedVoices.length >= 5) break;
  }

  if (normalizedVoices.length > 0 && !isEn) {
    const first = normalizedVoices[0];
    const mainAvatarInner = first.avatarUrl
      ? `<img src="${escHtml(first.avatarUrl)}" alt="" width="36" height="36" loading="lazy" decoding="async">`
      : escHtml(first.initials);
    const tabsHtml = normalizedVoices
      .map((v, idx) => {
        const active = idx === 0;
        const inner = v.avatarUrl
          ? `<img src="${escHtml(v.avatarUrl)}" alt="" width="26" height="26" loading="lazy" decoding="async">`
          : `<span>${escHtml(v.initials)}</span>`;
        return `<button type="button" class="hero-voice-tab${active ? " is-active" : ""}" role="tab" aria-selected="${active ? "true" : "false"}" aria-label="${escHtml(v.authorName)}" data-hv-tab="${idx}" data-voice-id="${escHtml(v.id)}" data-voice-name="${escHtml(v.authorName)}" data-voice-org="${escHtml(v.authorOrg)}" data-voice-quote="${escHtml(v.quote)}" data-voice-avatar="${escHtml(v.avatarUrl)}" data-voice-initials="${escHtml(v.initials)}" data-voice-hearts="${v.heartCount}" data-voice-href="${escHtml(v.href)}" data-voice-source="${escHtml(v.sourceLabel)}">${inner}</button>`;
      })
      .join("");

    const heartBtnHtml = first.id
      ? `<button class="hero-voice-heart" type="button" data-hv-heart data-voice-id="${escHtml(first.id)}" aria-pressed="false" aria-label="Thả tim cảm nhận này"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg><span data-hv-heart-count>${first.heartCount}</span></button>`
      : "";

    return `<aside class="hero-voice-card" data-hero-voice-card aria-label="Tiếng nói từ buổi gặp"><div class="hero-voice-head"><div class="hero-voice-person"><span class="hero-voice-avatar${first.avatarUrl ? " hero-voice-avatar--photo" : ""}" data-hv-avatar aria-hidden="true">${mainAvatarInner}</span><div class="hero-voice-who"><strong class="hero-voice-name" data-hv-name>${escHtml(first.authorName)}</strong><span class="hero-voice-org" data-hv-org>${escHtml(first.authorOrg)}</span></div></div>${heartBtnHtml}</div><p class="hero-voice-quote" data-hv-quote>“${escHtml(first.quote)}”</p><div class="hero-voice-foot"><div class="hero-voice-avatars" role="tablist" aria-label="Chọn cảm nhận thành viên" data-hv-tabs>${tabsHtml}</div><a class="hero-voice-link" data-hv-link href="${escHtml(first.href)}"><span data-hv-source>${escHtml(first.sourceLabel)}</span><span aria-hidden="true">→</span></a></div></aside>`;
  }

  if (past && past.length > 0) {
    const ev = past[0];
    const enHref = isEn ? resolvePublicEventHrefEn(ev) : "";
    const href = isEn
      ? enHref || "/en/schedule/"
      : resolveEventHref(ev) || "/hanh-trinh/";
    const dateLabel = (isEn ? ev.dateDisplayEn : "") || ev.dateDisplay || ev.date || "";
    const title = isEn ? ev.titleEn || "Gathering in Vietnamese" : ev.title || "";
    const loc = compactLocation((isEn ? ev.locationEn : "") || ev.location || "");
    const rawImg = String(ev.image || "").trim();
    const img = rawImg && isSafeMediaUrl(rawImg) ? rawImg : "";
    const imgAlt = (isEn ? ev.imageAltEn : "") || ev.imageAlt || title;
    const eyebrow = isEn ? `Gathering · ${dateLabel}` : `Hành trình · ${dateLabel}`;
    const cta = isEn ? (enHref ? "View the gathering" : "View the schedule") : "Xem lại buổi gặp";
    const aria = isEn ? "Recent gathering" : "Buổi gặp vừa khép lại";
    const avatarHtml = img
      ? `<span class="hero-voice-avatar hero-voice-avatar--photo"><img src="${escHtml(img)}" alt="${escHtml(imgAlt)}" width="36" height="36" loading="lazy" decoding="async"></span>`
      : `<span class="hero-voice-avatar" aria-hidden="true">HR</span>`;
    return `<aside class="hero-voice-card hero-voice-card--recap" aria-label="${escHtml(aria)}"><a class="hero-voice-recap-link" href="${escHtml(href)}"><div class="hero-voice-head"><div class="hero-voice-person">${avatarHtml}<div class="hero-voice-who"><strong class="hero-voice-name">${escHtml(eyebrow)}</strong><span class="hero-voice-org">${escHtml(loc)}</span></div></div><span class="hero-voice-recap-arrow" aria-hidden="true">→</span></div><p class="hero-voice-quote">${escHtml(title)}</p><div class="hero-voice-foot hero-voice-foot--recap"><span class="hero-voice-recap-cta">${escHtml(cta)}</span></div></a></aside>`;
  }

  return "";
}

export function renderHomeUpcomingSectionHtml(upcoming, lang = "vi") {
  if (!upcoming || upcoming.length === 0) return "";
  const isEn = lang === "en";
  const railMod = upcoming.length === 2 ? " events-rail--duo" : upcoming.length === 1 ? " events-rail--solo" : "";
  return `<section class="section section--editorial-upcoming" id="${isEn ? "upcoming" : "lich-hen"}">
  <div class="container">
    <div class="section-header--split section-header--editorial" data-reveal>
      <div>
        <div class="kicker">${isEn ? "Upcoming gatherings" : "Lịch sắp tới"}</div>
        <h2 class="section-title">${isEn ? "Upcoming in Hoa Lac" : "Sắp diễn ra tại Hòa Lạc"}</h2>
      </div>
      <a class="arrow-link" href="${isEn ? "/en/schedule/" : "/lich-hoat-dong/"}">
        <span>${isEn ? "Full schedule" : "Tất cả lịch"}</span>
        <span class="arrow-swap" aria-hidden="true"><span>→</span><span>→</span></span>
      </a>
    </div>

    <div class="events-rail${railMod}" data-stagger-group>
      ${renderHomeUpcomingCardsHtml(upcoming, false, lang)}
    </div>
  </div>
</section>`;
}

export function renderScheduleUpcomingContentHtml(upcoming, lang = "vi") {
  const isEn = lang === "en";
  if (!upcoming || upcoming.length === 0) {
    if (isEn) {
      return `<div class="schedule-empty-flagship" role="status">
      <div class="schedule-empty-copy">
        <h3>No upcoming dates yet</h3>
        <p>Confirmed dates will be posted here.</p>
      </div>
      <div class="schedule-empty-actions">
        <a class="btn btn--primary" href="/en/journey/">Explore past gatherings →</a>
        <a class="btn btn--outline" href="/en/about/#pillars">Explore our programs</a>
      </div>
    </div>`;
    }
    return `<div class="schedule-empty-flagship" role="status">
      <div class="schedule-empty-copy">
        <h3>Chưa có lịch mới</h3>
        <p>Chúng mình sẽ đăng thời gian và địa điểm ngay khi có lịch.</p>
      </div>
      <div class="schedule-empty-actions">
        <a class="btn btn--primary" href="/hanh-trinh/">Xem các buổi đã qua →</a>
        <a class="btn btn--outline" href="/gioi-thieu/#chuong-trinh">Khám phá chương trình</a>
      </div>
    </div>`;
  }

  const railMod = upcoming.length === 2 ? " events-rail--duo" : upcoming.length === 1 ? " events-rail--solo" : "";
  return `<div class="events-rail${railMod}" data-stagger-group>
      ${renderHomeUpcomingCardsHtml(upcoming, true, lang)}
    </div>
    <div class="filter-empty" data-filter-empty="[data-workshop-card]" hidden>
      <p>${isEn ? "No upcoming gathering in this pillar." : "Hiện chưa có buổi sắp tới thuộc trụ cột này."}</p>
      <button class="btn btn--outline btn--sm" type="button" data-filter-reset="[data-workshop-card]">${isEn ? "View all gatherings" : "Xem tất cả lịch hoạt động"}</button>
    </div>`;
}

export function renderJoinEventOptionsHtml(upcoming, lang = "vi") {
  const isEn = lang === "en";
  const cards = [];
  for (const ws of upcoming || []) {
    if (!getEventBookingState(ws, ws.webBooked).canBook) continue;
    const safeId = escHtml(ws.id);
    const title = isEn ? ws.titleEn || "Gathering in Vietnamese" : ws.title;
    cards.push(`<div class="join-event-option">
        <input class="visually-hidden" type="radio" name="eventChoice" id="join-ev-${safeId}" value="${safeId}" data-event-title="${escHtml(title)}" data-event-date="${escHtml(ws.dateDisplay)}" data-event-time="${escHtml(ws.time)}" data-event-location="${escHtml(ws.location)}" data-event-type="${escHtml(ws.type)}" data-event-seats="${escHtml(ws.seats)}">
        <label class="join-event-card" for="join-ev-${safeId}">
          <span class="join-event-top">
            <span class="join-event-date">${escHtml(ws.dateDisplay)}</span>
            <span class="join-event-seats">${escHtml(ws.seats)}</span>
          </span>
          <span class="join-event-title">${escHtml(title)}</span>
          <span class="join-event-meta">${escHtml(ws.time)} · ${escHtml(ws.location)}</span>
        </label>
      </div>`);
  }
  if (cards.length === 0) return "";
  return `<div class="join-event-grid">\n      ${cards.join("\n      ")}\n    </div>`;
}

export function renderJoinEventsSectionHtml(upcoming, lang = "vi") {
  const inner = renderJoinEventOptionsHtml(upcoming, lang);
  if (!inner) return "";
  return `<fieldset class="join-fieldset" data-join-events-step>
          <legend class="join-legend">${lang === "en" ? "Select a gathering to attend" : "02 · Chọn hoạt động bạn muốn tham gia"}</legend>
          ${inner}
        </fieldset>`;
}

const PAST_FALLBACK_IMAGES = [
  "/assets/images/editorial-holagreen.jpg",
  "/assets/images/events/holaheart-2026-11-15/07-speaker-sharing.jpg",
  "/assets/images/editorial-holaconnect.jpg",
];

export function renderPastWorkshopsHtml(pastList, lang = "vi", { useFallback = true } = {}) {
  if (!pastList || pastList.length === 0) return "";
  const isEn = lang === "en";
  return pastList
    .map((item, idx) => {
      const photo = isSafeMediaUrl(item.image) ? item.image
        : useFallback ? PAST_FALLBACK_IMAGES[idx % PAST_FALLBACK_IMAGES.length] : "";
      const title = isEn ? item.titleEn || "Gathering in Vietnamese" : item.title;
      const alt = item.imageAlt || title;
      const href = (isEn ? resolvePublicEventHrefEn(item) : "") || resolveEventHref(item);
      const dateText = isEn
        ? compactDatePill(item.dateDisplay || item.date, "en")
        : item.dateDisplay || item.date;
      const ctaLabel = isEn
        ? href && href.startsWith("/en/")
          ? "View memories"
          : "View recap (VN)"
        : "Xem ký ức";
      const meta = [item.time, item.location]
        .filter(Boolean)
        .map(escHtml)
        .join(" · ");
      const tagOpen = href
        ? `<a class="past-journey-card" href="${escHtml(href)}" data-stagger-item>`
        : `<article class="past-journey-card past-journey-card--static" data-stagger-item>`;
      const tagClose = href ? "</a>" : "</article>";
      const ctaHtml = href
        ? `<span class="past-journey-cta" aria-hidden="true">${escHtml(ctaLabel)} →</span>`
        : "";
      return `${tagOpen}
        <span class="past-journey-node" aria-hidden="true"></span>
        ${photo ? `<div class="past-journey-media">
          <img ${imageAttrs(photo, useFallback ? "(max-width: 640px) 84px, 168px" : "(max-width: 760px) 88vw, 48vw")} alt="${escHtml(alt)}" width="240" height="160" loading="lazy" decoding="async">
        </div>` : ""}
        <div class="past-journey-body">
          <div class="past-journey-top">
            <span class="past-journey-date">${escHtml(dateText)}</span>
            ${ctaHtml}
          </div>
          <h3 class="past-journey-title">${escHtml(title)}</h3>
          <p class="past-journey-meta">${meta}</p>
        </div>
      ${tagClose}`;
    })
    .join("\n      ");
}

export function renderNewsCardsHtml(articles, filterable = false, lang = "vi") {
  const isEn = lang === "en";
  if (!articles || articles.length === 0) {
    return `<div style="grid-column: 1 / -1; padding: 36px 24px; border: 1px solid var(--line); border-radius: var(--radius-lg); background: var(--surface); text-align: center;">
      <p style="margin: 0; color: var(--ink-secondary);">${isEn ? "Upcoming community stories are being prepared." : "Các câu chuyện tiếp theo đang được Ban Điều Phối hoàn thiện."}</p>
    </div>`;
  }
  return articles
    .map((a, index) => {
      const href = isEn ? `/en/journey/${escHtml(a.slug)}/` : `/hanh-trinh/${escHtml(a.slug)}/`;
      if (filterable && a.eventDiary) {
        return `<a hidden data-diary-link href="${href}">${escHtml(a.title)}</a>`;
      }
      const pillar = a.pillar || derivePillarFilter(a.category, a.filters, a.categorySlug);
      const community = a.categorySlug === COMMUNITY_STORY;
      const tokenSet = new Set([pillar, ...(a.filters || []), a.categorySlug].filter(Boolean));
      const attr = filterable ? ` data-news-card data-category="${escHtml(Array.from(tokenSet).join(" "))}" data-story-kind="${community ? "community" : "legacy"}" data-story-author="${escHtml(a.author)}" data-story-location="${escHtml(a.location)}"` : "";
      const byline = community ? `<div class="jr-byline"><strong>${escHtml(a.author)}</strong>${a.location ? `<span>${escHtml(a.location)}</span>` : ""}</div>` : "";
      const action = isEn ? "Read story" : community ? "Đọc câu chuyện" : "Đọc tường thuật";
      const loading = filterable && index === 0 ? 'fetchpriority="high"' : 'loading="lazy"';
      return `<article class="editorial-card editorial-card--clean" data-stagger-item${attr}>
        <div class="plate-media" data-curtain>
          <img ${imageAttrs(a.image, "(max-width: 640px) calc(100vw - 40px), 560px")} alt="${escHtml(a.imageAlt || a.title)}" width="640" height="420" ${loading} decoding="async">
        </div>
        <div class="editorial-card-body">
          <div class="card-meta">
            <span class="cat">${escHtml(a.category)}</span>
            <span aria-hidden="true">·</span>
            <time datetime="${escHtml(a.date)}">${escHtml(a.dateDisplay)}</time>
          </div>
          <h3 class="card-title"><a class="card-link" href="${href}">${escHtml(a.title)}</a></h3>
          <p class="card-text">${escHtml(a.excerpt)}</p>
          ${byline}
          <div class="event-card-foot">
            <span class="pillar-editorial-more">${action}</span>
            <span class="circle-go" aria-hidden="true">→</span>
          </div>
        </div>
      </article>`;
    })
    .join("\n      ");
}

function formatInlineSafe(escapedLine) {
  const normalizedGallery = escapedLine.replace(
    /\/hoat-dong\/#thu-vien-anh/g,
    "/hanh-trinh/#thu-vien-anh"
  );
  const withMusicSpaceLinks = normalizedGallery.replace(
    /\[([^\[\]]+)\]\((https:\/\/musicspace\.edu\.vn(?:\/[^\s)]*)?)\)/gi,
    '<a href="$2" rel="noopener noreferrer">$1</a>'
  );
  return withMusicSpaceLinks
    .replace(
      /\[([^\[\]]+)\]\((\/(?:[a-z0-9_-][a-z0-9/_-]*)?(?:#[a-z0-9_-]+)?)\)/g,
      '<a href="$2">$1</a>'
    )
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
}

/**
 * XSS-safe renderer for CMS article paragraphs (supports ## heading, ### subheading, > quote, - list, **bold**).
 */
export function renderSafeArticleBody(paragraphs) {
  const items = Array.isArray(paragraphs) ? paragraphs : [];
  const out = [];
  let inList = false;

  const closeList = () => {
    if (inList) {
      out.push("</ul>");
      inList = false;
    }
  };

  for (const raw of items) {
    const line = String(raw || "").trim();
    if (!line) continue;

    if (line.startsWith("- ")) {
      if (!inList) {
        out.push('<ul class="clean-list">');
        inList = true;
      }
      out.push(`<li>${formatInlineSafe(escHtml(line.slice(2).trim()))}</li>`);
      continue;
    }

    closeList();

    const photo = parsePostPhoto(line);
    if (photo) {
      const caption = escHtml(photo.caption);
      out.push(`<figure class="story-photo"><img ${imageAttrs(photo.url, "(min-width: 1080px) 1080px, 100vw")} alt="${caption}" loading="lazy" decoding="async"><figcaption>${caption}</figcaption></figure>`);
    } else if (line.startsWith("### ")) {
      out.push(`<h3>${formatInlineSafe(escHtml(line.slice(4).trim()))}</h3>`);
    } else if (line.startsWith("## ")) {
      out.push(`<h2>${formatInlineSafe(escHtml(line.slice(3).trim()))}</h2>`);
    } else if (line.startsWith("> ")) {
      out.push(`<blockquote>${formatInlineSafe(escHtml(line.slice(2).trim()))}</blockquote>`);
    } else {
      out.push(`<p>${formatInlineSafe(escHtml(line))}</p>`);
    }
  }
  closeList();
  return out.join("\n      ");
}

export function safeJsonLdScript(obj) {
  const payload = JSON.stringify(obj, null, 2).replace(/<\//g, "<\\/");
  return `<script type="application/ld+json">\n${payload}\n</script>`;
}

export function buildArticleSchemas(article, lang = "vi") {
  const isEn = lang === "en";
  const slugPath = isEn ? `/en/journey/${article.slug}/` : `/hanh-trinh/${article.slug}/`;
  const orgId = `${SITE_URL}/#organization`;
  const articleSchema = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: article.title,
    description: article.excerpt,
    image: [absUrl(article.image)],
    datePublished: article.date,
    ...(article.updatedAt ? { dateModified: String(article.updatedAt).slice(0, 10) } : {}),
    inLanguage: isEn ? "en" : "vi-VN",
    author: { "@type": article.categorySlug === COMMUNITY_STORY && !/HolaRise/i.test(article.author) ? "Person" : "Organization", name: article.author },
    publisher: {
      "@type": "Organization",
      "@id": orgId,
      name: isEn ? "HolaRise – Youth Community & Social Impact Initiative" : BRAND_FULL_NAME,
      logo: { "@type": "ImageObject", url: LOGO_MARK_URL, width: 512, height: 512 },
    },
    mainEntityOfPage: absUrl(slugPath),
  };
  const breadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: isEn
      ? [
          { "@type": "ListItem", position: 1, name: "Home", item: absUrl("/en/") },
          { "@type": "ListItem", position: 2, name: "Journey", item: absUrl("/en/journey/") },
          { "@type": "ListItem", position: 3, name: article.title, item: absUrl(slugPath) },
        ]
      : [
          { "@type": "ListItem", position: 1, name: "Trang chủ", item: absUrl("/") },
          { "@type": "ListItem", position: 2, name: "Hành trình", item: absUrl("/hanh-trinh/") },
          { "@type": "ListItem", position: 3, name: article.title, item: absUrl(slugPath) },
        ],
  };
  return `${safeJsonLdScript(articleSchema)}\n  ${safeJsonLdScript(breadcrumb)}`;
}

export function buildEventsJsonLd(events, lang = "vi", { booking = null, archive = false, image = "" } = {}) {
  const isEn = lang === "en";
  const orgId = `${SITE_URL}/#organization`;
  return (events || [])
    .map((ws) => {
      const eventHref = isEn ? resolvePublicEventHrefEn(ws) : resolveEventHref(ws);
      const times = buildEventIsoTimes(ws.date, ws.time);
      const title = String((isEn ? ws.titleEn : ws.title) || "").trim();
      const venue = String((isEn && ws.locationEn) || ws.location || "").trim();
      if (!eventHref || !title || !times.startIso || !venue) return "";
      const eventUrl = absUrl(eventHref);
      const price = getEventAdmissionPrice(ws.fee);
      const eventImage = getEventSeoImage(image) || getEventSeoImage(ws.image);
      const finished = archive || isEventFinished(ws);
      const schemaObj = {
        "@context": "https://schema.org",
        "@type": "Event",
        "@id": `${eventUrl}#event`,
        url: eventUrl,
        name: title,
        startDate: times.startIso,
        eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
        description: finished ? eventArchiveSummary(ws, lang) : (isEn ? ws.summaryEn : ws.summary),
        location: {
          "@type": "Place",
          name: venue,
          address: venue,
        },
        organizer: {
          "@type": "NGO",
          "@id": orgId,
          name: isEn ? "HolaRise – Youth Community & Social Impact Initiative" : BRAND_FULL_NAME,
          url: SITE_URL,
        },
      };
      if (ws.closureReason === "cancelled") {
        schemaObj.eventStatus = "https://schema.org/EventCancelled";
      } else if (ws.closureReason === "postponed") {
        schemaObj.eventStatus = "https://schema.org/EventPostponed";
      } else if (!finished) {
        schemaObj.eventStatus = "https://schema.org/EventScheduled";
      }
      if (eventImage) schemaObj.image = [eventImage];
      if (times.endIso) schemaObj.endDate = times.endIso;
      if (price !== null) schemaObj.isAccessibleForFree = price === 0;
      if (!finished && price !== null && booking && !booking.isClosed && (booking.canBook || booking.isFull)) {
        schemaObj.offers = {
          "@type": "Offer",
          price,
          priceCurrency: "VND",
          availability: `https://schema.org/${booking.canBook ? "InStock" : "SoldOut"}`,
          url: eventUrl,
        };
      }
      return safeJsonLdScript(schemaObj);
    })
    .filter(Boolean)
    .join("\n  ");
}

export function replaceMarker(html, name, content) {
  const start = `<!-- CMS:${name}:START -->`;
  const end = `<!-- CMS:${name}:END -->`;
  const sIdx = html.indexOf(start);
  const eIdx = html.indexOf(end);
  if (sIdx === -1 || eIdx === -1 || eIdx < sIdx) return html;
  return html.slice(0, sIdx + start.length) + "\n" + content + "\n" + html.slice(eIdx);
}

const FILTER_LABELS_VI = {
  holaheart: "HolaHeart",
  holagreen: "HolaGreen",
  holaconnect: "HolaConnect",
  sach: "Sạch",
  "biet-on": "Biết ơn",
  "tu-te": "Tử tế",
  "se-chia": "Sẻ chia",
};

function isSafeHttpsLink(url) {
  const s = String(url || "").trim();
  if (!s) return false;
  try {
    const parsed = new URL(s);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function renderHorizontalGalleryHtml(photos, lang = "vi") {
  if (!photos || photos.length === 0) return "";
  const isEn = lang === "en";
  const total = photos.length;
  const pad2 = (n) => (n < 10 ? `0${n}` : String(n));
  return photos
    .map((p, idx) => {
      const caption = isEn
        ? (p.captionEn || "Photograph from the HolaRise archive")
        : (p.caption || p.albumTitle || "Khoảnh khắc Hola tại Hòa Lạc");
      const alt = (isEn ? p.altEn : p.alt) || caption;
      const photographer = p.photographer ? (isEn ? ` · Photo: ${p.photographer}` : ` · Ảnh: ${p.photographer}`) : "";
      return `<button class="horizontal-card" type="button" data-lightbox-src="${escHtml(fullImageUrl(p.fullUrl || p.full_url || p.url))}" data-lightbox-alt="${escHtml(alt)}" data-lightbox-caption="${escHtml(caption + photographer)}">
        <div class="horizontal-frame">
          <img ${imageAttrs(p.url, "(max-width: 640px) 82vw, 620px")} alt="${escHtml(alt)}" width="960" height="600" loading="lazy" decoding="async">
          <div class="horizontal-caption">
            <span>${escHtml(caption)}</span>
            <span class="horizontal-index">${pad2(idx + 1)} / ${pad2(total)}</span>
          </div>
        </div>
      </button>`;
    })
    .join("\n      ");
}

export function renderPublicAlbumsHtml(albumsWithPhotos, lang = "vi") {
  if (!albumsWithPhotos || albumsWithPhotos.length === 0) return "";
  const isEn = lang === "en";

  const pad2 = (n) => (n < 10 ? `0${n}` : String(n));
  const stackClasses = ["is-front", "is-mid", "is-back"];

  return albumsWithPhotos
    .map((album) => {
      const photos = Array.isArray(album.photos) ? album.photos : [];
      if (photos.length === 0) return "";
      const filters = Array.isArray(album.filters) ? album.filters : [];
      const pillar = derivePillarFilter(album.title, filters);
      const title = isEn
        ? (album.titleEn || `${FILTER_LABELS_VI[pillar] || "HolaRise"} photo album`)
        : album.title;
      const tokenSet = new Set([pillar, ...filters]);
      const filtersAttr = Array.from(tokenSet).join(" ");

      const previewList = [];
      if (album.coverUrl) {
        previewList.push({ url: album.coverUrl, alt: title || (isEn ? "HolaRise album cover" : "Ảnh bìa bộ ảnh HolaRise") });
      }
      for (const p of photos) {
        if (previewList.length >= 3) break;
        if (p.url && !previewList.some((item) => item.url === p.url)) {
          const text = isEn ? (p.altEn || p.captionEn) : (p.alt || p.caption);
          previewList.push({ url: p.url, alt: text || title || (isEn ? "HolaRise photo" : "Ảnh HolaRise") });
        }
      }
      const stackHtml = previewList
        .slice(0, 3)
        .map(
          (item, idx) =>
            `<img class="archive-stack-img ${stackClasses[idx]}" ${imageAttrs(item.url, "120px")} alt="${escHtml(item.alt)}" width="160" height="120" loading="lazy" decoding="async">`
        )
        .reverse()
        .join("\n          ");

      const date = isEn ? (album.dateDisplayEn || album.eventDate) : (album.dateDisplay || album.eventDate);
      const metaParts = [date, album.location || ""].filter(Boolean);
      const metaText = metaParts.join(" · ");

      const thumbsHtml = photos
        .map((p, idx) => {
          const caption = (isEn ? p.captionEn : p.caption) || title || (isEn ? "HolaRise photo" : "Ảnh HolaRise");
          const alt = (isEn ? p.altEn : p.alt) || caption;
          const photographer = p.photographer ? (isEn ? ` · Photo: ${p.photographer}` : ` · Ảnh: ${p.photographer}`) : "";
          const fullCaption = `${caption}${photographer}`;
          return `<button class="archive-thumb" type="button" aria-label="${isEn ? "View photo" : "Xem ảnh"} ${pad2(idx + 1)}: ${escHtml(alt)}" data-lightbox-src="${escHtml(fullImageUrl(p.fullUrl || p.full_url || p.url))}" data-lightbox-alt="${escHtml(alt)}" data-lightbox-caption="${escHtml(fullCaption)}">
            <img ${imageAttrs(p.url, "(max-width: 640px) 46vw, (max-width: 1024px) 30vw, 280px")} alt="${escHtml(alt)}" width="480" height="360" loading="lazy" decoding="async">
            <span class="archive-thumb-idx" aria-hidden="true">${pad2(idx + 1)}</span>
            <span class="archive-thumb-cap" aria-hidden="true">${escHtml(caption)}</span>
          </button>`;
        })
        .join("\n          ");

      const description = isEn ? album.descriptionEn : album.description;
      const descHtml = description ? `\n          <p class="archive-drawer-desc">${escHtml(description)}</p>` : "";

      return `<details class="archive-drawer" name="journey-gallery" data-album-card data-album-id="${escHtml(album.id)}" data-pillar="${escHtml(pillar)}" data-category="${escHtml(filtersAttr)}" data-lightbox-group>
      <summary class="archive-drawer-head">
        <div class="archive-drawer-stack" aria-hidden="true">
          ${stackHtml}
        </div>
        <div class="archive-drawer-info">
          <div class="archive-drawer-meta">
            ${metaText ? `<span class="archive-drawer-date">${escHtml(metaText)}</span>` : ""}
            <span class="archive-drawer-count">${photos.length} ${isEn ? "photos" : "ảnh"}</span>
          </div>
          <h3 class="archive-drawer-title">${escHtml(title)}</h3>${descHtml}
        </div>
        <span class="archive-drawer-toggle" aria-hidden="true">
          <span class="archive-toggle-closed">${isEn ? "Open album" : "Mở bộ ảnh"}</span>
          <span class="archive-toggle-open">${isEn ? "Collapse" : "Thu gọn"}</span>
          <svg class="archive-toggle-chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
        </span>
      </summary>
      <div class="archive-drawer-body">
        <div class="archive-contact-sheet">
          ${thumbsHtml}
        </div>
        <div class="archive-drawer-foot">
          <button class="btn btn--primary btn--sm" type="button" data-open-album-contribute="${escHtml(album.id)}" data-album-title="${escHtml(title)}">${isEn ? "Contribute photos" : "Góp ảnh vào bộ ảnh này"}</button>
          <button class="btn btn--outline btn--sm" type="button" data-drawer-close>${isEn ? "Collapse album ↑" : "Thu gọn bộ ảnh ↑"}</button>
        </div>
      </div>
    </details>`;
    })
    .filter(Boolean)
    .join("\n      ");
}

export function parsePartnersJson(raw) {
  const list = safeJsonParse(raw, []);
  if (!Array.isArray(list)) return [];
  return list
    .filter((item) => item && typeof item === "object" && String(item.name || "").trim())
    .map((item, idx) => ({
      id: String(item.id || `partner-${idx + 1}`).trim(),
      name: String(item.name || "").trim().slice(0, 120),
      role: String(item.role || "Đồng hành không gian").trim().slice(0, 80),
      logoUrl: isSafeMediaUrl(item.logoUrl) ? String(item.logoUrl).trim() : "",
      websiteUrl: isSafeExternalHttpsUrl(item.websiteUrl) ? String(item.websiteUrl).trim() : "",
      isActive: item.isActive !== false && item.isActive !== 0,
      sortOrder: Number.isFinite(Number(item.sortOrder)) ? Math.trunc(Number(item.sortOrder)) : idx,
    }))
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

export function renderPartnersStripHtml(partners, lang = "vi") {
  const isEn = lang === "en";
  const active = (Array.isArray(partners) ? partners : []).filter((p) => p && p.isActive !== false && p.name);
  if (active.length === 0) return "";

  const partnerSuffix = isEn ? "Community Partner" : "Đơn vị đồng hành";
  const items = active
    .map((p) => {
      const logo = p.logoUrl
        ? `<img class="partner-colophon-logo" src="${escHtml(p.logoUrl)}" alt="${escHtml(p.name)} logo" width="20" height="20" loading="lazy" decoding="async">`
        : "";
      const label = `<span class="partner-colophon-name">${escHtml(p.name)}</span>`;
      if (p.websiteUrl && isSafeExternalHttpsUrl(p.websiteUrl)) {
        return `<a class="partner-colophon-link" href="${escHtml(p.websiteUrl)}" target="_blank" rel="noopener noreferrer" aria-label="${escHtml(p.name)} — ${partnerSuffix}">${logo}${label}<span class="partner-colophon-arrow" aria-hidden="true">↗</span></a>`;
      }
      return `<span class="partner-colophon-link">${logo}${label}</span>`;
    })
    .join('<span class="partner-colophon-dot" aria-hidden="true">·</span>');

  return `<div class="partner-colophon" id="${isEn ? "partners" : "doi-tac"}" aria-label="${isEn ? "Community partners" : "Đơn vị đồng hành"}">
  <div class="container partner-colophon-inner">
    <span class="partner-colophon-label">${isEn ? "Space & Venue Partner" : "Đồng hành không gian"}</span>
    <span class="partner-colophon-dot" aria-hidden="true">·</span>
    <div class="partner-colophon-list">${items}</div>
  </div>
</div>`;
}

export function applySiteVisualsSsr(html, rawVisualsJson, lang = "vi") {
  if (!rawVisualsJson) return html;
  const parsed = safeJsonParse(rawVisualsJson, null);
  if (!parsed || typeof parsed !== "object") return html;
  const isEn = lang === "en";
  const orientLabel = isEn ? "Concept Visual" : "Ảnh định hướng";

  let out = html;
  if (parsed.heroImage && isSafeMediaUrl(parsed.heroImage)) {
    const inheritedAlt = !parsed.heroIsIllustration && parsed.heroImageAlt === "Những người trẻ HolaRise cùng ngồi bên nhau đón bình minh trên đồi nhìn xuống mặt hồ Hòa Lạc.";
    const authoredAlt = isEn ? parsed.heroImageAltEn : inheritedAlt ? "" : parsed.heroImageAlt;
    const heroAlt = escHtml(authoredAlt || driveWebAsset(parsed.heroImage)?.alt[lang] || (isEn ? "HolaRise in Hoa Lac" : "HolaRise tại Hòa Lạc"));
    const badgeHtml = parsed.heroIsIllustration
      ? `<span class="visual-orientation-chip">${orientLabel}</span>`
      : "";
    out = replaceMarker(
      out,
      "HERO_MEDIA",
      `<img class="hero-card-img" ${imageAttrs(parsed.heroImage, "(max-aspect-ratio: 3/2) 150vh, 100vw")} alt="${heroAlt}" width="1376" height="768" fetchpriority="high" decoding="async" data-cinema-img>${badgeHtml}`
    );
  }

  if (parsed.aboutImage && isSafeMediaUrl(parsed.aboutImage)) {
    const authoredAlt = isEn ? parsed.aboutImageAltEn : parsed.aboutImageAlt;
    const aboutAlt = escHtml(authoredAlt || driveWebAsset(parsed.aboutImage)?.alt[lang] || (isEn ? "HolaRise in Hoa Lac" : "HolaRise tại Hòa Lạc"));
    const badgeHtml = parsed.aboutIsIllustration
      ? `<span class="visual-orientation-chip">${orientLabel}</span>`
      : "";
    out = replaceMarker(
      out,
      "ABOUT_MEDIA",
      `<img ${imageAttrs(parsed.aboutImage, "(max-width: 820px) 94vw, 960px")} alt="${aboutAlt}" width="1280" height="714" fetchpriority="high" decoding="async">${badgeHtml}`
    );
  }

  const pillars = parsed.pillars && typeof parsed.pillars === "object" ? parsed.pillars : {};
  const pillarIndices = { holaconnect: 0, holaheart: 1, holagreen: 2 };
  for (const [key, idx] of Object.entries(pillarIndices)) {
    const p = pillars[key];
    if (!p || !p.image || !isSafeMediaUrl(p.image)) continue;
    if (key === "holagreen" && !p.isIllustration) continue;
    if (key === "holaconnect" && p.image === "/assets/images/illustrations/holaconnect/C04.jpg") continue;
    const authoredAlt = isEn ? p.imageAltEn : p.imageAlt;
    const alt = escHtml(authoredAlt || driveWebAsset(p.image)?.alt[lang] || key);
    const orientChip = p.isIllustration
      ? `<span class="visual-orientation-chip">${orientLabel}</span>`
      : "";
    out = replaceMarker(
      out,
      `PILLAR_SLIDE_${idx}`,
      `<img ${imageAttrs(p.image, "(max-width: 820px) 92vw, 640px")} alt="${alt}" width="960" height="720" loading="lazy" decoding="async">${orientChip}`
    );
    out = replaceMarker(
      out,
      `PILLAR_MAIN_${key.toUpperCase()}`,
      `<img ${imageAttrs(p.image, "(max-width: 820px) 92vw, 640px")} alt="${alt}" width="960" height="600" loading="lazy" decoding="async">${orientChip}`
    );
  }
  return out;
}

export function renderPublicTestimonialsHtml(rows, lang = "vi") {
  const list = (rows || []).filter((r) => r && r.content);
  if (list.length === 0) return "";
  const isEn = lang === "en";
  const cards = list
    .map((r) => {
      const quote = r.pull_quote || r.content;
      const role = isEn && r.author_role === "Thành viên tham dự" ? "Participant" : r.author_role;
      const meta = [role, r.author_org].filter(Boolean).join(" · ");
      const photoHtml =
        r.photo_url && isSafeMediaUrl(r.photo_url)
          ? `<figure style="margin:0 0 14px;border-radius:10px;overflow:hidden;"><img src="${escHtml(r.photo_url)}" alt="${isEn ? "Memory from" : "Kỷ niệm từ"} ${escHtml(r.author_name)}" loading="lazy" style="width:100%;height:180px;object-fit:cover;display:block;"></figure>`
          : "";
      return `<article class="testimonial-card" data-testimonial-id="${escHtml(r.id || "")}">
        ${photoHtml}
        <p class="testimonial-quote" translate="no" dir="auto">“${escHtml(quote)}”</p>
        <div class="testimonial-author">
          <strong>${escHtml(r.author_name)}</strong>
          ${meta ? `<span>${escHtml(meta)}</span>` : ""}
        </div>
      </article>`;
    })
    .join("\n      ");

  return `<section class="section section--mist" aria-label="${isEn ? "Participant voices" : "Cảm nhận người tham dự"}">
  <div class="container">
    <div class="section-header" style="margin-bottom: 28px;">
      <div class="kicker">${isEn ? "Voices from Gatherings" : "Tiếng nói từ các buổi gặp"}</div>
      <h2 class="section-title">${isEn ? "Reflections from Participants" : "Cảm nhận của người đồng hành"}</h2>
    </div>
    <div class="grid-3">
      ${cards}
    </div>
  </div>
</section>`;
}

export function renderPublicTeamHtml(rows, lang = "vi") {
  const list = (rows || []).filter((m) => m && m.name);
  if (list.length === 0) return "";
  const isEn = lang === "en";
  const cards = list
    .map((m) => {
      const avatarHtml =
        m.avatar_url && isSafeMediaUrl(m.avatar_url)
          ? `<img src="${escHtml(m.avatar_url)}" alt="${isEn ? "Portrait of" : "Chân dung"} ${escHtml(m.name)}" width="72" height="72" loading="lazy" style="width:68px;height:68px;border-radius:50%;object-fit:cover;">`
          : `<span style="width:68px;height:68px;border-radius:50%;background:var(--accent-soft, #eef2ef);color:var(--ink);display:grid;place-items:center;font-weight:600;font-size:1.1rem;">${escHtml(String(m.name).trim().slice(0, 2).toUpperCase())}</span>`;
      const meta = [m.role_title, m.organization].filter(Boolean).join(" · ");
      return `<article class="value-col" style="display:flex;flex-direction:column;gap:12px;">
        <div style="display:flex;align-items:center;gap:14px;">
          ${avatarHtml}
          <div>
            <h3 style="margin:0 0 2px;font-size:1.02rem;">${escHtml(m.name)}</h3>
            ${meta ? `<div style="font-size:0.84rem;color:var(--accent);font-weight:500;">${escHtml(meta)}</div>` : ""}
          </div>
        </div>
        ${m.bio ? `<p style="margin:0;color:var(--ink-secondary);font-size:0.9rem;line-height:1.6;">${escHtml(m.bio)}</p>` : ""}
      </article>`;
    })
    .join("\n      ");

  return `<section class="section" id="${isEn ? "team" : "doi-ngu"}" aria-label="${isEn ? "HolaRise Coordinating Team" : "Đội ngũ điều phối HolaRise"}">
  <div class="container">
    <div class="section-header" style="margin-bottom: 28px;">
      <div class="kicker">${isEn ? "People Behind HolaRise" : "Con người đứng sau"}</div>
      <h2 class="section-title">${isEn ? "Coordinators &amp; Hosts" : "Đội ngũ Điều phối &amp; Người dẫn dắt"}</h2>
    </div>
    <div class="grid-3">
      ${cards}
    </div>
  </div>
</section>`;
}
