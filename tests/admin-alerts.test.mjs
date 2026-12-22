import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { execFileSync } from "node:child_process";
import { queueAdminAlert, runAdminAlerts } from "../functions/_lib/admin-alerts.js";
import { onRequestPost } from "../functions/api/ops/admin-alerts.js";
import worker from "../workers/admin-alerts/index.mjs";

const schema = execFileSync("python3", ["-c", `
from scripts.fresh_d1 import initialize
import sqlite3
db = sqlite3.connect(":memory:")
initialize(db)
for (sql,) in db.execute("SELECT sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' ORDER BY rowid"):
    print(sql + ";")
`], {cwd: new URL("../", import.meta.url), encoding: "utf8"});
const minute = 60000;
const time = clock => Date.parse("2026-12-22T" + clock + ":00+07:00");

function setup(t) {
  const db = new DatabaseSync(":memory:");
  db.exec(schema);
  t.after(() => db.close());
  const DB = {
    batch(queries) { return Promise.all(queries.map(q => q.all())); },
    prepare(sql) {
      const query = db.prepare(sql);
      let args = [];
      return {
        bind(...values) { args = values; return this; },
        async first() { return query.get(...args); },
        async all() { return { results: query.all(...args) }; },
        async run() { return { meta: query.run(...args) }; },
      };
    },
  };
  const env = { DB, ADMIN_ALERTS_TOKEN: "a".repeat(64), RESEND_API_KEY: "mock", EMAIL_PROVIDER: "cloudflare" };
  const calls = [];
  const fail = [];
  const stamp = { now: time("08:00") };
  t.mock.method(Date, "now", () => stamp.now);
  t.mock.method(globalThis, "fetch", async (url, init) => {
    if (url === "https://holarise.org/api/ops/admin-alerts") {
      assert.equal(init.redirect, "manual");
      assert.equal(init.method, "POST");
      return onRequestPost({ request: new Request(url, init), env });
    }
    if (url === "https://api.resend.com/emails/mock-1") {
      assert.equal(init.redirect, "manual");
      return Response.json({ last_event: "delivered", to: "private" });
    }
    calls.push({ url, key: init.headers["Idempotency-Key"], ...JSON.parse(init.body) });
    if (fail.shift()) return Response.json({message:"private provider error"}, {status:429});
    return Response.json({id: "mock-" + calls.length});
  });
  const post = (kind, id, event = id) => queueAdminAlert({env}, kind, id, event);
  const tick = clock => runAdminAlerts(env, time(clock));
  const contact = (id, clock = "05:00") => db.prepare(`INSERT INTO community_requests
    (id,kind,subject,contact,content,created_at) VALUES (?,'contact','private title','private@example.org','private message',?)`)
    .run(id, new Date(time(clock)).toISOString());
  db.exec("INSERT INTO settings VALUES ('notify_email', 'ops@example.org', 'now')");
  return {db, env, post, tick, contact, calls, fail, stamp};
}

test("the cron worker has no HTTP entry point and no dependency on a browser or active session", async t => {
  const {env, calls, contact} = setup(t);
  assert.equal(worker.fetch, undefined);
  contact("one", "05:59");
  await worker.scheduled({}, { ADMIN_ALERTS_TOKEN: env.ADMIN_ALERTS_TOKEN });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://api.resend.com/emails");
  assert.deepEqual(calls[0].to, ["ops@example.org"]);
  assert.match(calls[0].text, /view=staffmail/);
  assert.doesNotMatch(JSON.stringify(calls), /private/);
});

test("08:00 in Vietnam, no catch-up spam, no duplicate ticks, no mail after resolution", async t => {
  const {db, calls, tick, contact, env} = setup(t);
  contact("a", "05:00");
  contact("b", "07:40");
  contact("c", "07:59");
  await tick("07:55");
  assert.equal(calls.length, 0);
  await Promise.all([tick("08:00"), tick("08:00"), tick("08:00")]);
  assert.equal(calls.length, 1);
  assert.match(calls[0].text, /Ban điều phối \(2\)/);
  await tick("08:05");
  await tick("16:00");
  assert.equal(calls.length, 1);
  db.exec("UPDATE community_requests SET resolved_at='done' WHERE id='b'");
  const day = 86400000;
  await runAdminAlerts(env, time("08:00") + day);
  assert.equal(calls.length, 2);
  assert.match(calls[1].text, /Ban điều phối \(2\)/);
  assert.notEqual(calls[0].key, calls[1].key);
  db.exec("UPDATE community_requests SET resolved_at='done'");
  await runAdminAlerts(env, time("08:00") + 2 * day);
  assert.equal(calls.length, 2);
});

test("a provider failure retries with the same provider key, no retries once handled or past 23 hours", async t => {
  const {db, env, calls, fail, contact, post, tick} = setup(t);
  t.mock.method(Date, "now", () => time("10:00"));
  contact("x"); contact("y"); contact("z");
  fail.push(true, true, true);
  await post("contact","x");
  await post("contact","y");
  await post("contact","z");
  assert.equal(calls.length, 3);
  db.exec("UPDATE community_requests SET resolved_at='done' WHERE id='y'");
  db.exec("UPDATE admin_alerts SET created_ms=created_ms-86400000 WHERE item_id='z'");
  await tick("10:04");
  assert.equal(calls.length, 3);
  await Promise.all([tick("10:05"), tick("10:05")]);
  await tick("10:10");
  assert.equal(calls.length, 4);
  assert.match(calls[0].key, /^holarise-admin\/[a-f0-9]{64}$/);
  assert.deepEqual(calls[0], calls[3]);
  assert.deepEqual(db.prepare("SELECT state FROM admin_alerts ORDER BY item_id").all().map(r => r.state), ["sent","closed","failed"]);
  assert.doesNotMatch(JSON.stringify(db.prepare("SELECT * FROM admin_alerts").all()), /private|@example|mock-key/);
});

test("one instant alert per distinct record, flood overflow bundled with resolved items removed", async t => {
  const {db, calls, env, post, contact, tick} = setup(t);
  t.mock.method(Date, "now", () => time("10:00"));
  for (let i=0; i<10; i++) contact(String(i));
  await Promise.all(Array.from({length:10}, (_,i) => post("contact", String(i))));
  await post("contact", "0");
  assert.equal(calls.length, 5);
  db.exec("UPDATE community_requests SET resolved_at='done' WHERE id='9'");
  await tick("10:09");
  assert.equal(calls.length, 5);
  await Promise.all([tick("10:10"), tick("10:10")]);
  assert.equal(calls.length, 6);
  assert.equal(db.prepare("SELECT state FROM admin_alerts WHERE item_id='9'").get().state, "closed");
  assert.match(calls[5].text, /Ban điều phối \(4\)/);
  assert.equal(new Set(calls.map(c => c.key)).size, 6);
});

test("read but unanswered chat remains actionable, internal notes don't count, a staff reply closes the reminder", async t => {
  const {db, calls, env, tick, post, stamp} = setup(t);
  stamp.now = time("07:00");
  db.exec(`INSERT INTO chat_threads (id,last_message_at,created_at,updated_at)
    VALUES ('chat','2026-12-21','2026-12-21','2026-12-21'), ('empty','2026-12-21','2026-12-21','2026-12-21');
    INSERT INTO chat_messages(id,thread_id,created_at,sender_type,is_internal,body)
    VALUES ('m','chat','2026-12-21','member',0,'private'), ('n','chat','2026-12-22','admin',1,'private')`);
  await Promise.all([post("chat","chat","m"),post("chat","chat","m2")]);
  stamp.now += 14 * minute;
  await post("chat","chat","m3");
  assert.equal(calls.length, 1);
  assert.match(calls[0].text, /tab=inbox/);
  assert.ok(db.prepare("SELECT last_notified_admin_at FROM chat_threads WHERE id='chat'").get().last_notified_admin_at);
  await tick("08:00");
  assert.equal(calls.length, 2);
  assert.match(calls[1].text, /chờ trả lời \(1\)/);
  assert.doesNotMatch(JSON.stringify(calls), /private/);
  db.exec("UPDATE chat_threads SET status='waiting_member' WHERE id='chat'");
  await runAdminAlerts(env, time("08:00") + 86400000);
  assert.equal(calls.length, 2);
});

test("the digest counts only actionable applications, RSVPs, proposals, feedback and moderation", async t => {
  const {db, calls, env, tick, post, stamp} = setup(t);
  stamp.now = time("07:00");
  db.exec(`INSERT INTO members(id,name,email,member_code,password_hash,password_salt,created_at,updated_at)
    VALUES ('m','private','private@example.org','X','','','','');
    INSERT INTO community_applications(id,member_id,interest,reason,created_at) VALUES ('a','m','private','private','2026-12-21');
    INSERT INTO activity_reflections(id,activity_slug,member_id,content,created_at,updated_at) VALUES ('r','ref','m','private','2026-12-21','');
    INSERT INTO ops_tasks(id,title,created_at,updated_at,due_at,status)
      VALUES ('t','private','','','2026-12-20','todo'), ('v','private','','','','review'), ('d','private','','','2026-12-20','done');
    INSERT INTO event_feedbacks(id,content,status,created_at,updated_at) VALUES ('f','private','read','2026-12-21','');
    INSERT INTO media_albums(id,title,slug,created_at,updated_at) VALUES ('album','private','album','2026-12-21','');
    INSERT INTO media_photos(id,album_id,url,media_key,approval_status,created_at,updated_at)
      VALUES ('p','album','/a','a','pending','2026-12-21',''),('q','album','/b','b','pending','2026-12-21','');
    INSERT INTO posts(id,slug,title,category,date,date_display,image,image_alt,excerpt,status,created_at,updated_at)
      VALUES ('w','write','private','test','2026-12-21','','','','','pending_review','2026-12-21','2026-12-21');
    INSERT INTO events(id,date,date_display,title,created_at,updated_at,status)
      VALUES ('old','2026-12-01','','old','','','published'), ('future','2027-01-01','','next','','','published');
    INSERT INTO registrations(id,source,event_id,full_name,phone,role,status,created_at,updated_at) VALUES
      ('old','event_modal','old','private','private','','new','2026-12-21',''),
      ('next','event_modal','future','private','private','','new','2026-12-21',''),
      ('void','event_modal','future','private','private','','cancelled','2026-12-21',''),
      ('partner','join_page','','private','private','Đối tác','new','2026-12-21','');`);
  await post("photo", "album", "p");
  await post("photo", "album", "q");
  assert.equal(calls.length, 1);
  assert.match(calls[0].text, /video chờ duyệt \(2\)/);
  await tick("08:00");
  assert.equal(calls.length, 2);
  const body = calls[1].text;
  for (const link of ["tab=feedbacks","tab=posts","tab=reflections","view=members","tab=proposals","eventId=future","/media/"]) assert.ok(body.includes(link), link);
  assert.doesNotMatch(body, /private|eventId=old/);
  assert.match(body, /Công việc quá hạn hoặc chờ duyệt \(2\)/);
  assert.match(body, /01\/01\/2027 \(1\)/);
  db.exec(`UPDATE community_applications SET status='accepted'; UPDATE media_photos SET approval_status='approved';
    UPDATE registrations SET status='contacted' WHERE id IN ('next','partner'); UPDATE activity_reflections SET status='rejected';
    UPDATE ops_tasks SET status='done'; UPDATE posts SET status='published'; UPDATE event_feedbacks SET status='resolved';`);
  await runAdminAlerts(env, time("08:00") + 86400000);
  assert.equal(calls.length, 2);
});

test("a delayed alert due at 08:00 is not duplicated in the morning digest", async t => {
  const {calls, contact, fail, post, tick, stamp} = setup(t);
  stamp.now = time("07:40");
  contact("retry", "07:40");
  fail.push(true, true);
  await post("contact", "retry");
  await tick("07:45");
  await tick("08:00");
  await tick("08:05");
  assert.equal(calls.length, 3);
  assert.equal(new Set(calls.map(m => m.key)).size, 1);
});

test("a failed digest rechecks actual work on retry and never sends an empty summary", async t => {
  const {db, calls, contact, fail, tick} = setup(t);
  contact("request");
  fail.push(true);
  await tick("08:00");
  db.exec("UPDATE community_requests SET resolved_at='done'");
  await tick("08:05");
  await tick("08:10");
  assert.equal(calls.length, 1);
  assert.equal(db.prepare("SELECT state FROM admin_alerts WHERE kind='reminder'").get().state, "closed");
});

test("scheduler rejects invalid credentials, preview hosts and unrecognized actions", async t => {
  const {env, calls} = setup(t);
  const attempt = (token, host="holarise.org", action="test") => onRequestPost({ env,
    request: new Request("https://" + host + "/api/ops/admin-alerts?action=" + action,
      { method: "POST", headers: { Authorization: "Bearer " + token } }) });
  for (const token of ["", "x", "b".repeat(64)]) assert.equal((await attempt(token)).status, 403);
  assert.equal((await attempt(env.ADMIN_ALERTS_TOKEN, "abc.pages.dev")).status, 403);
  assert.equal((await attempt(env.ADMIN_ALERTS_TOKEN, "holarise.org", "send")).status, 400);
  await assert.rejects(worker.scheduled({}, {ADMIN_ALERTS_TOKEN:"b".repeat(64)}), /403/);
  delete env.ADMIN_ALERTS_TOKEN;
  assert.equal((await attempt("a".repeat(64))).status, 403);
  assert.equal(calls.length, 0);
});

test("a test email uses the fixed inbox, reveals only counts and leaves reminder slot available", async t => {
  const {env, calls, contact, tick} = setup(t);
  const act = action => onRequestPost({ env, request: new Request(
    "https://holarise.org/api/ops/admin-alerts?action=" + action + "&to=other@example.org",
    {method:"POST", headers:{Authorization:"Bearer " + env.ADMIN_ALERTS_TOKEN}}) });
  contact("a");
  assert.equal((await act("status")).status, 404);
  for (let i=0; i<2; i++) assert.deepEqual(await (await act("test")).json(), {id:"mock-1"});
  assert.deepEqual(await (await act("status")).json(), {id:"mock-1",event:"delivered"});
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].to, ["ops@example.org"]);
  assert.match(calls[0].subject, /Thư thử/);
  assert.match(calls[0].html, /view=staffmail/);
  assert.doesNotMatch(JSON.stringify(calls), /private/);
  await tick("08:00");
  assert.equal(calls.length, 2);
});
