import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { renderHeroUpcomingBar, syncInvitationRsvpAttributes } from "../functions/_lib/render.js";

test("quick reservations and live invitations share the event's group and local calendar time", () => {
  const event = {
    id: "walk-fixture",
    title: "Morning walk",
    date: "2027-01-02",
    time: "06:15–08:15",
    zaloGroupUrl: "https://zalo.me/g/example",
  };
  const template = '<button data-register-event="Walk" data-zalo-group="old" data-ics-start="old" data-ics-end="old">RSVP</button>';
  for (const html of [renderHeroUpcomingBar([event]), syncInvitationRsvpAttributes(template, event)]) {
    assert.match(html, /data-zalo-group="https:\/\/zalo\.me\/g\/example"/);
    assert.match(html, /data-ics-start="20270101T231500Z"/);
    assert.match(html, /data-ics-end="20270102T011500Z"/);
    assert.doesNotMatch(html, /="old"/);
  }
  const unconfirmed = syncInvitationRsvpAttributes(template, { ...event, time: "", zaloGroupUrl: "" });
  assert.match(unconfirmed, /data-zalo-group="" data-ics-start="" data-ics-end=""/);
  const calendarTemplate = '<time data-event-time-label datetime="old">Old date</time><a data-rsvp-calendar-link href="old">Calendar</a>';
  const updated = syncInvitationRsvpAttributes(calendarTemplate, event, "en");
  assert.match(updated, /datetime="2027-01-02T06:15:00\+07:00"/);
  assert.match(updated, /06:15–08:15, 2 Jan 2027/);
  assert.match(updated, /dates=20270101T231500Z%2F20270102T011500Z/);
  assert.doesNotMatch(updated, /old|Old date/);
  const hinted = '<span data-rsvp-group-note hidden>Group</span><span data-rsvp-calendar-note hidden>Calendar</span>';
  assert.doesNotMatch(syncInvitationRsvpAttributes(hinted, event), / hidden/);
  assert.equal(syncInvitationRsvpAttributes(hinted, { ...event, date: "2027-99-99", zaloGroupUrl: "" }), hinted);
});

for (const filename of ["base.html", "base_en.html"]) {
  test(`${filename} guest RSVP asks for two fields and confirmation offers group and calendar`, () => {
    const html = readFileSync(new URL(`../templates/${filename}`, import.meta.url), "utf8");
    const dialog = html.match(/<dialog[^>]+id="event-register-modal"[\s\S]*?<\/dialog>/)[0];
    const form = dialog.match(/<form\b[\s\S]*?<\/form>/)[0];
    const required = [...form.matchAll(/<input\b[^>]*\brequired\b[^>]*>/g)]
      .map(([input]) => input.match(/name="([^"]+)"/)[1]);
    assert.deepEqual(required, ["fullName", "phone"]);
    assert.doesNotMatch(form, /data-open-member-auth|type="password"|name="anonShare"|data-draft-key/);
    const success = dialog.slice(dialog.indexOf('id="modal-pass-success"'));
    const actions = [...success.matchAll(/<(?:button|a)\b[^>]*id="([^"]+)"[^>]*>/g)].map(match => match[1]);
    assert.deepEqual(actions, ["modal-zalo-group-btn", "modal-ics-btn"]);
    assert.equal([...success.matchAll(/<(?:button|a)\b/g)].length, 2);
  });
}
