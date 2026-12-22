// Read-only projection of the same published calendar used by the edge renderer.
import {
  publicCalendarSql, splitEventsByDate, getEventBookingState, buildEventIsoTimes,
  resolveEventHref, resolvePublicEventHrefEn, formatEventFeeEn, formatEventFeeVi,
} from "../_lib/render.js";
import { isSafeMediaUrl } from "../_lib/validation.js";

const pillars = { holaconnect: "HolaConnect", holaheart: "HolaHeart", holagreen: "HolaGreen" };

// The event editor stores the welcome host and spoken language as two public highlights.
// Older articles have free-form highlights and use Vietnamese by default.
function welcome(event, en) {
  const [person, spoken] = Array.isArray(event.highlights) ? event.highlights : [];
  const language = String(spoken || "").trim().toLowerCase();
  const vi = /^(tiếng việt|vietnamese|vi)$/.test(language);
  const english = /^(tiếng anh|english|en)$/.test(language);
  const bilingual = /^(song ngữ|bilingual|việt\s*[-–/]\s*anh)$/.test(language);
  return {
    name: (vi || english || bilingual) && typeof person === "string" && !/[@\d]/.test(person) ? person.trim() : "",
    language: bilingual ? (en ? "Vietnamese and English" : "Tiếng Việt và tiếng Anh")
      : english ? (en ? "English" : "Tiếng Anh") : (en ? "Vietnamese" : "Tiếng Việt"),
  };
}

async function publicHosts(db) {
  // Only the first consenting, active companion's display name is needed for each event.
  const hosts = new Map();
  try {
    const { results } = await db.prepare(
      `SELECT c.scope_id, m.name FROM member_capabilities c
       JOIN members m ON m.id = c.member_id AND m.is_active = 1
       JOIN events e ON e.id = c.scope_id AND e.status = 'published'
       WHERE c.capability = 'event.companion' AND c.scope_type = 'event'
       AND c.status = 'active' AND c.consent_accepted_at <> ''
       AND (c.expires_at IS NULL OR c.expires_at = '' OR c.expires_at > ?)
       ORDER BY c.consent_accepted_at, c.created_at`
    ).bind(new Date().toISOString()).all();
    for (const row of results) {
      if (!hosts.has(row.scope_id) && row.name) hosts.set(row.scope_id, row.name);
    }
  } catch {
    // Older local databases may not have companion assignments yet.
  }
  return hosts;
}

function publicEvent(event, past, en, hosts) {
  const booking = getEventBookingState(event, event.webBooked ?? null);
  const state = past ? "after"
    : ["postponed", "cancelled"].includes(booking.reason) ? booking.reason
    : booking.canBook ? "open" : "sold";
  const label = {
    after: en ? "Past event" : "Đã diễn ra",
    postponed: en ? "Postponed" : "Tạm hoãn",
    cancelled: en ? "Cancelled" : "Đã hủy",
    sold: booking.isClosed ? (en ? "Registration closed" : "Đã đóng giữ chỗ")
      : (en ? "Fully booked" : "Đã đủ chỗ"),
    open: en ? "Upcoming" : "Sắp tới",
  }[state];
  const { icsStart, icsEnd } = buildEventIsoTimes(event.date, event.time);
  const day = new Date(event.date + "T00:00:00+07:00");
  const date = Number.isFinite(day.getTime()) ? day.toLocaleDateString(en ? "en-GB" : "vi-VN", {
    weekday: "long", day: "2-digit", month: en ? "short" : "2-digit", year: "numeric", timeZone: "Asia/Ho_Chi_Minh",
  }) : "";
  const group = event.zaloGroupUrl.trim();
  const { name, language } = welcome(event, en);
  return {
    id: event.id, slug: event.slug,
    href: (en && resolvePublicEventHrefEn(event)) || resolveEventHref(event),
    title: en ? event.titleEn || "Gathering in Vietnamese" : event.title,
    summary: en ? event.summaryEn : event.summary,
    pillar: pillars[event.pillar] || "HolaRise",
    date, time: event.time, location: event.location,
    host: hosts.get(event.id) || name || (en ? "HolaRise team" : "Ban điều phối HolaRise"),
    language,
    fee: en ? (/^0\s*đồng$/i.test(event.fee) ? "0 VND" : formatEventFeeEn(event)) : formatEventFeeVi(event),
    image: isSafeMediaUrl(event.image) ? event.image : "",
    zaloGroupUrl: /^https:\/\/zalo\.me\/g\/[a-z0-9_-]+\/?$/i.test(group) ? group : "",
    icsStart, icsEnd: /[–—-]\s*\d{1,2}[:h]\d{2}/.test(event.time) && icsEnd > icsStart ? icsEnd : "",
    label, state, remaining: event.showSeatBar ? booking.remaining : null,
  };
}

// Only project public metadata. Photo access remains enforced by the gallery endpoint.
async function memoryIndex(db) {
  const query = async (sql) => {
    try { return (await db.prepare(sql).all()).results; }
    catch { return []; } // Calendar stays usable on older installations.
  };
  const [albums, member, community] = await Promise.all([
    query(`SELECT event_id, id FROM media_albums
           WHERE status='published' AND visibility='public' AND event_id<>''
           ORDER BY sort_order DESC, id DESC`),
    query(`SELECT DISTINCT r.activity_slug FROM activity_reflections r
           JOIN members m ON m.id=r.member_id WHERE r.status='approved' AND m.is_active=1`),
    query("SELECT DISTINCT activity_slug FROM community_testimonials WHERE status='approved' AND is_featured_home=1"),
  ]);
  const byEvent = new Map(albums.map(row => [row.event_id, row.id]));
  const slugs = new Set([...member, ...community].map(row => row.activity_slug));
  return ev => ({ dateIso: ev.date, albumId: byEvent.get(ev.id) || "", hasReflections: slugs.has(ev.slug) });
}

export async function onRequestGet({ request, env }) {
  const headers = { "Cache-Control": "no-store" };
  const en = new URL(request.url).searchParams.get("lang") === "en";
  try {
    const [rows, hosts, memories] = await Promise.all([
      env.DB.prepare(publicCalendarSql).all(), publicHosts(env.DB),
      new URL(request.url).searchParams.has("memories") ? memoryIndex(env.DB) : null,
    ]);
    const { upcoming, past } = splitEventsByDate(rows.results.filter(row => row.status === "published"));
    return Response.json({
      upcoming: upcoming.map(ev => publicEvent(ev, false, en, hosts)),
      past: past.map(ev => ({ ...publicEvent(ev, true, en, hosts), ...memories?.(ev) })),
    }, { headers });
  } catch {
    return Response.json({ error: "CALENDAR_UNAVAILABLE" }, { status: 503, headers });
  }
}
