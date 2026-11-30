import {
  escHtml,
  getEventBookingState,
  resolveEventHref,
  resolvePublicEventHrefEn,
} from "./render.js";

export async function renderHomePrimaryCta(db, upcoming, lang = "vi") {
  const isEn = lang === "en";
  const schedule = isEn ? "/en/schedule/" : "/lich-hoat-dong/";
  const event = upcoming.length === 1 ? upcoming[0] : null;
  let eventHref = "";

  if (event && !event.rsvpClosed) {
    const candidate = isEn ? resolvePublicEventHrefEn(event) : resolveEventHref(event);
    if (candidate) {
      let booked = 0;
      if (event.seatCapacity > 0) {
        const count = await db.prepare(
          "SELECT COUNT(*) AS cnt FROM registrations WHERE event_id = ? AND status != 'cancelled'"
        ).bind(event.id).first().catch(() => null);
        booked = count?.cnt;
      }
      if (booked != null && getEventBookingState(event, booked).canBook) {
        eventHref = candidate;
      }
    }
  }

  const label = eventHref
    ? (isEn ? "View the invitation" : "Xem thư mời")
    : (isEn ? "View the schedule" : "Xem lịch hoạt động");
  return `<a class="btn btn--light" href="${escHtml(eventHref || schedule)}" data-magnetic>
    <span>${label}</span><span class="arrow-swap" aria-hidden="true"><span>→</span><span>→</span></span>
  </a>`;
}
