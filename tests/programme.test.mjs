import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { onRequestGet } from "../functions/api/programme.js";

const row = {
  id: "meet", title: "Gặp gỡ", summary: "Cùng đi bộ", type: "HolaConnect",
  title_en: "Meeting", summary_en: "Walk together", time: "17:15 – 18:00",
  date: "2098-04-02", location: "Hòa Lạc", fee: "0 đồng", status: "published",
  seat_capacity: 5, external_booked: 1, web_booked: 2, show_seat_bar: 1,
  zalo_group_url: "https://zalo.me/g/hola", admin_note: "private",
};
function request(rows, lang = "vi") {
  const DB = { prepare(sql) {
    if (sql.includes("member_capabilities")) {
      return { bind: () => ({ all: () => ({ results: [{ scope_id: "meet", name: "An" }] }) }) };
    }
    assert.match(sql, /status = 'published'/);
    assert.match(sql, /status != 'cancelled'/);
    return { all: () => ({ results: rows }) };
  }};
  return onRequestGet({ request: new Request("https://holarise.org/api/programme?lang=" + lang), env: { DB } });
}

test("calendar selects published events with localized labels, UTC times and public data only", async () => {
  const response = await request([row, { ...row, status: "draft" }, { ...row, id: "past", date: "2000-01-01" }], "en");
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  const { upcoming, past } = await response.json();
  assert.equal(upcoming.length, 1);
  const event = upcoming[0];
  assert.equal(event.title, "Meeting");
  assert.equal(event.summary, "Walk together");
  assert.equal(event.host, "An");
  assert.equal(event.fee, "0 VND");
  assert.equal(event.icsStart, "20980402T101500Z");
  assert.equal(event.icsEnd, "20980402T110000Z");
  assert.equal(event.zaloGroupUrl, row.zalo_group_url);
  assert.equal(event.href, "/en/events/meet/");
  assert.equal(event.remaining, 2);
  assert.equal(event.state, "open");
  assert.equal(event.pillar, "HolaConnect");
  assert.equal(past[0].state, "after");
  assert.equal(JSON.stringify(event).includes("private"), false);
  assert.equal("external_booked" in event, false);
});

test("closure and full seats override invitation, missing time and invalid group link stay absent", async () => {
  const { upcoming } = await (await request([
    { ...row, web_booked: 4, zalo_group_url: "https://zalo.me.example/g/other", time: "Tối" },
    { ...row, closure_reason: "cancelled" }, { ...row, closure_reason: "postponed" },
    { ...row, rsvp_closed: 1 }, { ...row, web_booked: undefined, show_seat_bar: 0 },
  ])).json();
  assert.deepEqual(upcoming.map(e => e.state), ["sold", "cancelled", "postponed", "sold", "sold"]);
  assert.equal(upcoming[0].remaining, 0);
  assert.equal(upcoming[0].icsStart, "");
  assert.equal(upcoming[0].zaloGroupUrl, "");
  assert.equal(upcoming[4].remaining, null);
  assert.notEqual(upcoming[0].label, upcoming[3].label);
});

test("missing database does not report a successful empty calendar", async () => {
  const response = await onRequestGet({ request: new Request("https://holarise.org/api/programme"), env: {} });
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: "CALENDAR_UNAVAILABLE" });
});

test("event editor metadata supplies the spoken language and a public host, without reusing unrelated highlights", async () => {
  const { upcoming } = await (await request([
    { ...row, id: "new", highlights_json: '["Minh", "Tiếng Anh"]' },
    { ...row, id: "legacy", highlights_json: '["Note", "Other"]' },
  ])).json();
  assert.equal(upcoming[0].host, "Minh");
  assert.equal(upcoming[0].language, "Tiếng Anh");
  assert.equal(upcoming[1].host, "Ban điều phối HolaRise");
  assert.equal(upcoming[1].language, "Tiếng Việt");
});

test("client selects exact event, handles closure transitions and suppresses unbooked confirmation", async () => {
  let data = [row, { ...row, id: "other", closure_reason: "postponed" }];
  const window = { session9: {}, addEventListener() {} };
  vm.runInNewContext(readFileSync(new URL("../assets/rise/programme.js", import.meta.url), "utf8"), {
    window, document: { documentElement: { lang: "vi" } }, URLSearchParams, AbortController, setTimeout, clearTimeout,
    location: { search: "?eventId=other" }, fetch: () => request(data),
  });
  const { load, select, resolve } = window.programme;
  await load();
  assert.equal(window.demo, "many");
  assert.equal(window.eventId, "other");
  assert.equal(resolve("reserve"), "postponed");
  assert.equal(resolve("en-schedule"), "en-upcoming");
  select("missing");
  assert.equal(resolve("invite"), "upcoming");
  assert.equal(window.eventId, "");
  select("meet");
  assert.equal(resolve("reserve"), "reserve");
  assert.equal(resolve("confirmed"), "invite");
  window.session9.booked = true;
  assert.equal(resolve("confirmed"), "confirmed");
  select("other");
  select("meet");
  assert.equal(resolve("confirmed"), "invite");
  window.session9.booked = true;
  data = [{ ...row, web_booked: 4 }];
  await load();
  assert.equal(window.demo, "full");
  assert.equal(resolve("reserve"), "sold");
  assert.equal(resolve("ticket"), "ticket");
  data = [];
  await load();
  assert.equal(window.demo, "empty");
  assert.equal(resolve("reserve"), "schedule");
});

test("a stalled calendar is cancelled and a later load can recover", async () => {
  const window = { session9: {}, addEventListener() {} };
  let expire, cleared = 0, signal;
  const context = {
    window, document: { documentElement: { lang: "vi" } }, URLSearchParams, AbortController,
    location: { search: "" },
    setTimeout(fn, ms) { assert.equal(ms, 8000); expire = fn; return 1; },
    clearTimeout() { cleared++; },
    fetch(url, options) {
      signal = options.signal;
      return new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason)));
    }
  };
  vm.runInNewContext(readFileSync(new URL("../assets/rise/programme.js", import.meta.url), "utf8"), context);
  const pending = window.programme.load();
  expire();
  await pending;
  assert.equal(signal.aborted, true);
  assert.equal(window.programme.resolve("schedule"), "schedule");
  context.fetch = () => request([row]);
  await window.programme.load();
  assert.equal(window.programme.resolve("schedule"), "upcoming");
  assert.equal(cleared, 2);
});
