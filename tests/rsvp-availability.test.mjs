import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { createEventRegistrationForMember, onRequestPost } from "../functions/api/registrations.js";
import { applyInvitationActions, getEventBookingState, serializeEventRow, buildEventsJsonLd } from "../functions/_lib/render.js";

function fixture(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  for (const name of ["0001_init", "0006_member_auth_and_reflections", "0011_event_seats_and_slugs",
    "0020_deep_member_media_event_control", "0033_event_closure_reason"]) {
    db.exec(readFileSync(new URL("../migrations/" + name + ".sql", import.meta.url), "utf8"));
  }
  db.exec(`INSERT INTO events (id,date,date_display,time,title,seat_capacity,external_booked,created_at,updated_at)
    VALUES ('demo', '2099-01-01', '01/01', '17:00–18:00', 'Demo', 3, 2, 'now', 'now')`);
  const env = { DB: { prepare(sql) {
    let args = [];
    return {
      bind(...values) { args = values; return this; },
      async first() { return db.prepare(sql).get(...args); },
      async all() { return { results: db.prepare(sql).all(...args) }; },
      async run() {
        if (sql.startsWith("INSERT INTO registrations")) env.beforeInsert?.();
        return { meta: db.prepare(sql).run(...args) };
      },
    };
  } } };
  const member = { id: "test", name: "Demo", phone_display: "0000000000", member_code: "TEST" };
  const auto = () => createEventRegistrationForMember({ env }, member, { eventId: "demo" });
  const guest = (eventId = "demo", lang = "vi") => onRequestPost({ env, request: new Request("https://holarise.org/api/registrations", {
    method: "POST", headers: { Origin: "https://holarise.org", "Content-Type": "application/json" },
    body: JSON.stringify({ source: "event_modal", eventId, fullName: "Demo", phone: "0000000000", lang }),
  }) });
  const count = () => db.prepare("SELECT COUNT(*) AS n FROM registrations WHERE status != 'cancelled'").get().n;
  return { db, env, count, guest, auto };
}

test("last seat is checked at write time, including external bookings and released seats", async t => {
  const { db, env, guest, auto, count } = fixture(t);
  env.beforeInsert = () => db.exec("UPDATE events SET external_booked = 3");
  const response = await guest();
  assert.equal(response.status, 409);
  assert.equal((await response.json()).error.code, "EVENT_FULL");
  assert.equal(count(), 0);
  delete env.beforeInsert;
  db.exec("UPDATE events SET external_booked = 2");
  const [a, b] = await Promise.all([auto(), auto()]);
  assert.ok(a.id);
  assert.equal(a.id, b.id);
  assert.equal([a, b].filter(x => x.duplicate).length, 1);
  assert.equal(count(), 1);
  assert.equal((await guest()).status, 409);
  db.exec("UPDATE registrations SET status = 'cancelled'");
  assert.equal((await guest()).status, 201);
  assert.equal((await auto()).code, "EVENT_FULL");
  assert.equal(count(), 1);
});

test("cancel during submit, then reopen, postpone or hide without a false receipt", async t => {
  const { db, env, guest, auto, count } = fixture(t);
  env.beforeInsert = () => db.exec("UPDATE events SET rsvp_closed = 1, closure_reason = 'cancelled'");
  const cancelled = await guest("demo", "en");
  assert.equal(cancelled.status, 409);
  assert.match((await cancelled.json()).error.message, /cancelled/);
  delete env.beforeInsert;
  assert.equal((await auto()).code, "EVENT_CANCELLED");
  db.exec("UPDATE events SET closure_reason = 'postponed'");
  assert.equal((await (await guest()).json()).error.code, "EVENT_POSTPONED");
  assert.equal((await auto()).code, "EVENT_POSTPONED");
  db.exec("UPDATE events SET closure_reason = '', rsvp_closed = 0, status = 'draft'");
  assert.equal((await guest()).status, 409);
  assert.equal((await guest("unknown")).status, 409);
  assert.equal((await guest("")).status, 409);
  db.exec("UPDATE events SET status = 'published', date = '2000-01-01'");
  assert.equal((await auto()).code, "EVENT_ENDED");
  assert.equal(count(), 0);
  db.exec("UPDATE events SET date = '2099-01-02'");
  assert.equal((await guest()).status, 201);
});

test("old invitations and metadata reflect cancellation or postponement in both languages", t => {
  const { db } = fixture(t);
  for (const reason of ["cancelled", "postponed"]) {
    db.prepare("UPDATE events SET closure_reason = ?, rsvp_closed = 1").run(reason);
    const event = serializeEventRow(db.prepare("SELECT * FROM events").get());
    assert.match(buildEventsJsonLd([event]), reason === "cancelled" ? /EventCancelled/ : /EventPostponed/);
    for (const lang of ["vi", "en"]) {
      const html = readFileSync(new URL("../templates/" + (lang === "en" ? "en_" : "") + "event_invitation.html", import.meta.url), "utf8");
      const result = applyInvitationActions(html, event, getEventBookingState(event), lang);
      assert.doesNotMatch(result, /data-register-event|data-rsvp-calendar-link|data-open-invite-share|hl-env-stage|invite-letter-section|invite-meta-facts/);
      assert.match(result, lang === "en" ? /View the schedule/ : /Xem lịch hoạt động/);
    }
  }
});
