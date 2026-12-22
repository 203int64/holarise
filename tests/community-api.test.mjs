import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { execFileSync } from "node:child_process";
import { onRequest } from "../functions/api/community.js";
import { onRequestPost as reserve } from "../functions/api/reserve.js";
import { createEventRegistrationForMember, onRequestPost as register } from "../functions/api/registrations.js";
import { onRequestPost as openThread } from "../functions/api/chat/threads.js";
import { onRequestPost as sendMessage } from "../functions/api/chat/messages.js";
import { syncRegistrationToGas } from "../functions/_lib/gas.js";
import { createSession, createMemberSession } from "../functions/_lib/security.js";

const schema = execFileSync("python3", ["-c", `
import sqlite3
from scripts.fresh_d1 import initialize
db = sqlite3.connect(':memory:')
initialize(db)
for (sql,) in db.execute("SELECT sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' ORDER BY rowid"):
    print(sql + ';')
`], { cwd: new URL("../", import.meta.url), encoding: "utf8" });
const origin = "https://holarise.org";

async function fixture(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(schema);
  db.exec(`INSERT INTO events(id,date,date_display,title,created_at,updated_at,status)
    VALUES ('one','2099-01-01','01/01','One','now','now','published'),
           ('two','2099-01-02','02/01','Two','now','now','published'),
           ('draft','2099-01-03','03/01','Draft','now','now','draft');
    INSERT INTO members(id,name,email,member_code,password_hash,password_salt,created_at,updated_at)
    VALUES ('m','Minh','m@example.org','M1234','','','now','now'),
           ('n','Nam','n@example.org','N5678','','','now','now');
    INSERT INTO admin_users(id,name,email,role,password_hash,password_salt,created_at)
    VALUES ('owner','Owner','owner@example.org','super_admin','','','now'),
           ('writer','Writer','writer@example.org','content_ctv','','','now');
    INSERT INTO media_albums(id,title,slug,visibility,event_id,status,created_at,updated_at)
    VALUES ('pub','Public','pub','public','one','published','now','now'),
           ('priv','Private','priv','private','one','published','now','now');
    INSERT INTO media_photos(id,album_id,url,media_key,approval_status,created_at,updated_at)
    VALUES ('a','pub','/a','a','pending','now','now'),('b','priv','/b','b','approved','now','now');`);
  const DB = {
    prepare(sql) {
      const stmt = db.prepare(sql);
      let args = [];
      return {
        bind(...params) { args = params; return this; },
        async first() { return stmt.get(...args) ?? null; },
        async all() { return { results: stmt.all(...args) }; },
        async run() { return this.execute(); },
        execute() { return { meta: stmt.run(...args) }; },
      };
    },
    batch(items) {
      db.exec("BEGIN");
      try {
        const results = items.map(item => item.execute());
        db.exec("COMMIT");
        return results;
      } catch (error) { db.exec("ROLLBACK"); throw error; }
    },
  };
  const env = { DB, SOLE_ADMIN_PREFIX: "owner", MEDIA_KV: { getWithMetadata: key => ({ value: key }) } };
  const m = "holarise_member_session=" + (await createMemberSession(DB, "m")).rawToken;
  const n = "holarise_member_session=" + (await createMemberSession(DB, "n")).rawToken;
  const owner = "holarise_session=" + (await createSession(DB, "owner")).rawToken;
  const writer = "holarise_session=" + (await createSession(DB, "writer")).rawToken;
  const ctx = (cookie = "", url = "", body, source = origin) => ({
    env, request: new Request(origin + "/api/community" + url, {
      method: body ? "POST" : "GET",
      headers: { Cookie: cookie, Origin: source, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    }),
  });
  const get = async (cookie, view, status = 200) => {
    const res = await onRequest(ctx(cookie, "?view=" + view));
    assert.equal(res.status, status, view);
    return res.json();
  };
  const post = async (cookie, kind, values, status = 200, eventId = "") => {
    const res = await onRequest(ctx(cookie, "", { kind, values, eventId }));
    assert.equal(res.status, status, kind);
    return res.json();
  };
  return { m, n, owner, writer, db, post, get, ctx };
}

async function alertsFixture(t) {
  const f = await fixture(t);
  f.db.exec("INSERT INTO settings(key,value,updated_at) VALUES ('notify_email','desk@example.org','now')");
  const sent = [];
  f.ctx().env.RESEND_API_KEY = "mock-key";
  t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(url, "https://api.resend.com/emails");
    const mail = JSON.parse(init.body);
    if (mail.to.includes("desk@example.org")) sent.push(mail);
    return Response.json({id: crypto.randomUUID()});
  });
  return { ...f, sent };
}

test("membership, contact, removal and support alert only after a successful submission", async t => {
  const { post, m, sent } = await alertsFixture(t);
  await post(m, "private", ["Personal", "Sensitive private journal"]);
  await post("", "apply", ["Community", "Reason"], 403);
  await post("", "contact", ["Topic", "x", "Message"], 400);
  assert.equal(sent.length, 0);
  await post(m, "apply", ["Community", "Sensitive reason"]);
  await post(m, "apply", ["Community", "Sensitive reason"], 409);
  assert.equal(sent.length, 1);
  await post("", "contact", ["Topic", "guest@example.org", "Sensitive message"]);
  await post("", "remove", ["Photo", "Sensitive removal"]);
  await post("", "reset", ["guest@example.org"]);
  assert.equal(sent.length, 4);
  assert.doesNotMatch(JSON.stringify(sent), /Sensitive|guest@example\.org/);
});

test("registration alerts are independent of Sheets and skip rejected, duplicate or resynced forms", async t => {
  const { ctx, db, sent } = await alertsFixture(t);
  const form = { source:"event_modal", eventId:"one", fullName:"Test Guest", phone:"0000000000" };
  assert.equal((await reserve(ctx("", "", {...form, eventId:"draft"}))).status, 409);
  assert.equal((await register(ctx("", "", {...form, website:"spam"}))).status, 200);
  assert.equal(sent.length, 0);
  const result = await reserve(ctx("", "", form));
  assert.equal(result.status, 201);
  const id = (await result.json()).id;
  assert.equal(sent.length, 1);
  assert.match(sent[0].text, /tab=registrations.*eventId=one/);
  const member = db.prepare("SELECT * FROM members WHERE id='m'").get();
  assert.ok((await createEventRegistrationForMember(ctx(), member, form)).id);
  assert.equal((await createEventRegistrationForMember(ctx(), member, form)).duplicate, true);
  assert.equal(sent.length, 2);
  const proposal = { source:"join_page", role:"Đối tác", fullName:"Test Guest", contact:"0000000000", organization:"Test" };
  assert.equal((await register(ctx("", "", proposal))).status, 201);
  assert.equal(sent.length, 3);
  assert.match(sent.at(-1).text, /tab=proposals/);
  assert.doesNotMatch(JSON.stringify(sent), /Test Guest|0000000000|m@example\.org/);
  db.exec("INSERT INTO settings(key,value,updated_at) VALUES ('gas_webhook_url','https://script.google.com/macros/s/mock/exec','now')");
  const registration = db.prepare("SELECT * FROM registrations WHERE id=?").get(id);
  const synced = await syncRegistrationToGas(ctx().env.DB, registration, async (_url, init) => {
    const payload = JSON.parse(init.body);
    assert.equal(payload.notifyEmail, "");
    assert.equal(payload.registration.id, id);
    return Response.json({ok:true});
  });
  assert.equal(synced.status, "synced");
  assert.equal(sent.length, 3);
});

test("only incoming chat messages alert the desk, without disclosing the transcript", async t => {
  const { ctx, m, n, owner, sent } = await alertsFixture(t);
  const direct = {kind:"member_direct"};
  await openThread(ctx(m, "", direct));
  assert.equal(sent.length, 0);
  const initial = await openThread(ctx(m, "", {...direct, body:"Sensitive request"}));
  const threadId = (await initial.json()).thread.id;
  assert.equal(sent.length, 1);
  assert.ok(sent[0].html.includes("/admin/manage/?tab=inbox#thread=" + threadId));
  assert.equal((await sendMessage(ctx(m, "", {threadId, body:"Sensitive follow-up"}))).status, 201);
  assert.equal((await sendMessage(ctx(owner, "", {threadId, body:"Internal", isInternal:true}))).status, 201);
  assert.equal((await sendMessage(ctx(owner, "", {threadId, body:"Reply"}))).status, 201);
  assert.equal(sent.length, 1);
  // A new inbound turn after an answer must bypass the previous 15-minute limit.
  assert.equal((await sendMessage(ctx(m, "", {threadId, body:"Sensitive new question"}))).status, 201);
  assert.equal(sent.length, 2);
  const event = { eventId:"one", guestName:"Guest", guestContact:"0000000000", body:"Sensitive question" };
  assert.equal((await openThread(ctx("", "", event))).status, 201);
  assert.equal(sent.length, 3);
  const emptyThread = await (await openThread(ctx(n, "", direct))).json();
  assert.equal(sent.length, 3);
  const jobs = [];
  const request = ctx(n, "", {threadId:emptyThread.thread.id, body:"Sensitive inbox message"});
  const response = await sendMessage({...request, waitUntil: job => jobs.push(job)});
  assert.equal(response.status, 201);
  assert.ok(jobs.length > 0);
  await Promise.all(jobs);
  assert.equal(sent.length, 4);
  assert.doesNotMatch(JSON.stringify(sent), /Sensitive|Internal|0000000000/);
});

test("published event selection, real booking and one-use claim", async t => {
  const { m, n, ctx, get, post } = await fixture(t);
  const session = await get("", "session");
  assert.deepEqual(session.events.map(e => e.id), ["one", "two"]);
  assert.equal(session.event.id, "one");
  assert.equal((await get("", "session&eventId=two")).event.id, "two");
  assert.equal((await get("", "session&eventId=draft")).event, null);
  const receipt = await reserve(ctx("", "", { source: "event_modal", eventId: "two", fullName: "Test", phone: "0000000000" }));
  assert.equal(receipt.status, 201);
  const proof = receipt.headers.get("Set-Cookie").split(";")[0];
  assert.match(proof, /^hr_claim=/);
  assert.equal((await post(m, "claim", [])).linked, false);
  assert.equal((await post(m + "; " + proof, "claim", [])).linked, true);
  assert.equal((await post(n + "; " + proof, "claim", [])).linked, false);
  assert.equal((await get(m, "session")).bookings[0].event_id, "two");
  assert.deepEqual((await get(n, "session")).bookings, []);
});

test("personal journal, anonymous submissions and membership decisions stay separate", async t => {
  const { m, n, owner, writer, post, get, ctx } = await fixture(t);
  assert.equal((await onRequest(ctx(m, "", { kind: "apply", values: ["A", "B"] }, "https://other.example"))).status, 403);
  await post(m, "private", ["One", "private"]);
  await post(m, "anonymous", ["One", "anonymous"]);
  assert.equal((await get(m, "session")).notes.length, 1);
  assert.deepEqual((await get(n, "session")).notes, []);
  assert.deepEqual((await get(owner, "posts")).items, [{ value: '["One","anonymous"]' }]);
  await post(m, "apply", ["Community", ""]);
  await post(m, "apply", ["Community", ""], 409);
  await get(writer, "members", 403);
  const { items } = await get(owner, "members");
  await post(owner, "accepted", [items[0].id]);
  await post(owner, "declined", [items[0].id], 409);
  assert.equal((await get(m, "session")).application, "accepted");
  assert.deepEqual((await get(owner, "log")).items.map(r => r.kind), ["accepted"]);
});

test("album visibility, scoped editing, approval and revocation", async t => {
  const { m, n, owner, writer, post, get, ctx } = await fixture(t);
  await get("", "gallery&album=priv", 403);
  await get("", "photo&id=b", 403);
  await get(writer, "gallery&album=pub&queue", 403);
  await post(owner, "permissions", ["m@example.org", "Phụ trách ảnh", "pub"]);
  const [invite] = (await get(m, "session")).invites;
  await post(n, "accept", [invite.id], 403);
  await post(m, "accept", [invite.id]);
  await post(m, "media", ["pub"]);
  await post(m, "media", ["priv"], 403);
  await post(m, "edit", ["a", 110, 90]);
  await post(m, "moderate", ["a", "public"], 403);
  await post(owner, "moderate", ["a", "participants"]);
  await get("", "photo&id=a", 403);
  assert.equal(await (await onRequest(ctx(m, "?view=photo&id=a"))).text(), "media:a");
  assert.deepEqual((await get(m, "gallery&album=pub")).photos, [{ id: "a", approval_status: "participants", public: false, filters: [110, 90] }]);
  assert.equal((await get(owner, "gallery&album=priv")).photos[0].public, false);
  await post(owner, "revoke", [invite.id]);
  await get(m, "photo&id=a", 403);
});

test("bundled images follow album visibility and never duplicate static tiles", async t => {
  const { get, ctx, db } = await fixture(t);
  db.exec(`UPDATE media_photos SET media_key='',url='/assets/images/events/photo.jpg',approval_status='approved'`);
  const photo = await onRequest(ctx("", "?view=photo&id=a"));
  assert.equal(photo.status, 302);
  assert.equal(photo.headers.get("Location"), "/assets/images/events/photo.jpg");
  await get("", "photo&id=b", 403);
  assert.deepEqual((await get("", "gallery&album=pub")).photos, []);
});

test("operations stay event-scoped and staff-only", async t => {
  const { m, owner, writer, get, post, db } = await fixture(t);
  await post(writer, "tasks", ["tasks1", true], 403, "one");
  await post(owner, "tasks", ["tasks1", true], 400);
  await post(owner, "tasks", ["tasks1", true], 200, "one");
  assert.deepEqual((await get(owner, "tasks&eventId=one")).items, [{ value: '["tasks1",true]' }]);
  assert.deepEqual((await get(owner, "tasks&eventId=two")).items, []);
  await post(owner, "resources", ["Host", "Activity", "Books", "Done"], 200, "two");
  assert.equal((await get(owner, "resources&eventId=two")).items.length, 1);
  await post(owner, "permissions", ["m@example.org", "Người đón"], 200, "one");
  const [invite] = (await get(m, "session")).invites;
  await post(m, "accept", [invite.id]);
  assert.equal(db.prepare("SELECT count(*) n FROM member_capabilities WHERE scope_id='one' AND status='active'").get().n, 2);
  await post(owner, "revoke", [invite.id]);
  assert.deepEqual((await get(m, "session")).shifts, []);
  await post("", "contact", ["Hi", "m@example.org", "Help"]);
  await get(m, "staffmail", 403);
  const [item] = (await get(owner, "staffmail")).items;
  await post(owner, "resolved", [item.id, item.kind]);
  assert.deepEqual((await get(owner, "staffmail")).items, []);
  assert.ok((await get(owner, "log")).items.length);
});

test("finished gatherings open only untouched, empty auto albums and never publish pending uploads", async t => {
  const { db, get, m } = await fixture(t);
  for (const type of ["empty","manual","private","edited","pending","cancelled","postponed","later","missing"]) {
    db.prepare("INSERT INTO events(id,title,date,date_display,closure_reason,status,created_at,updated_at) VALUES (?,?,?,'01/04',?,'published','now','now')")
      .run(type,type,type==="later"?"2099-04-01":"2020-04-01",["cancelled","postponed"].includes(type)?type:"");
    if (type === "missing") continue;
    db.prepare("INSERT INTO media_albums(id,title,slug,event_id,visibility,status,created_at,updated_at) VALUES (?,?,?,?,?,'draft','now',?)")
      .run(type==="manual"?type:"alb-auto-"+type,type,type,type,type==="private"?"private":"public",type==="edited"?"edited":"now");
  }
  db.exec("INSERT INTO media_photos(id,album_id,url,approval_status,created_at,updated_at) VALUES ('wait','alb-auto-pending','/x','pending','now','now')");
  for (let i=0; i<2; i++) {
    const {albums}=await get(m,"session&albums=1");
    assert.ok(albums.some(a=>a.id==="alb-auto-empty"));
    assert.equal(albums.filter(a=>a.event_id==="missing").length,1);
    assert.deepEqual(db.prepare("SELECT event_id FROM media_albums WHERE status='draft' ORDER BY event_id").all().map(x=>x.event_id),
      ["cancelled","edited","later","manual","pending","postponed","private"]);
  }
});

import { onRequestPost as recover } from "../functions/api/member/auth/recovery.js";
import { verifyPassword } from "../functions/_lib/security.js";

async function recoveryFixture(t) {
  const {ctx, db} = await fixture(t);
  const sent=[];
  async function send(payload={}, source=origin, configured=true) {
    const req=ctx("", "", {action:"request",email:"m@example.org",...payload},source);
    req.env={...req.env, EMAIL_PROVIDER:"cloudflare", EMAIL_CLOUDFLARE_PAID:"1",
      EMAIL:configured?{async send(message){sent.push(message);return {messageId:"test"}}}:undefined};
    const tasks=[];
    const result=await recover({...req,waitUntil:promise=>tasks.push(promise)});
    await Promise.all(tasks);
    return [result.status, (await result.json()).code];
  }
  function confirm(code, password="Changed-local-2026") {
    return send({action:"confirm",code,password});
  }
  return {db,send,sent,confirm};
}

test("recovery does not disclose accounts; origin, provider and cooldown gates",async t=>{
  const {send,sent}=await recoveryFixture(t);
  assert.equal((await send({},"https://example.org"))[0],403);
  assert.equal((await send({},origin,false))[0],503);
  assert.equal((await send({website:"spam"}))[0],400);
  const result=await send({email:"no-such@example.org"});
  assert.equal(sent.length,0);
  assert.deepEqual(await send({lang:"en"}),result);
  assert.deepEqual(await send(),result);
  assert.equal(sent.length,1);
  assert.match(sent[0].text,/10 minutes/);
});

test("OTP changes the password exactly once, invalidating only this member's sessions",async t=>{
  const {db,send,sent,confirm}=await recoveryFixture(t);
  await send();
  const code=sent[0].text.match(/\d{6}/)[0];
  assert.equal((await confirm(code,"tiny"))[0],400);
  const wrong=code==="000000"?"111111":"000000";
  assert.equal((await confirm(wrong))[0],400);
  assert.equal(db.prepare("SELECT count(*) n FROM member_sessions").get().n,2);
  const results=await Promise.all([confirm(code),confirm(code)]);
  assert.deepEqual(results.map(x=>x[0]).sort(),[200,400]);
  assert.deepEqual(db.prepare("SELECT member_id FROM member_sessions").all().map(x=>x.member_id),["n"]);
  const member=db.prepare("SELECT * FROM members WHERE id='m'").get();
  assert.ok(await verifyPassword("Changed-local-2026", member.password_hash,member.password_salt));
  assert.equal((await confirm(code))[0],400);
});

test("expired, exhausted or invalidated OTP never changes credentials",async t=>{
  const {db,send,sent,confirm}=await recoveryFixture(t);
  for(const mode of ["expired","exhausted","invalidated"]){
    db.exec("DELETE FROM member_recovery");
    await send();
    const code=sent.at(-1).text.match(/\d{6}/)[0];
    if(mode==="expired")db.exec("UPDATE member_recovery SET expires_at=0");
    if(mode==="invalidated")db.exec("UPDATE members SET password_salt='other' WHERE id='m'");
    if(mode==="exhausted")for(let i=0;i<5;i++)await confirm(code==="999999"?"000000":"999999");
    assert.deepEqual(await confirm(code),[400,"INVALID_CODE"]);
  }
  assert.equal(db.prepare("SELECT count(*) n FROM member_sessions").get().n,2);
});

test("verified-only Cloudflare recovery stays on the opted-in Pages preview", async t=>{
  const {ctx,db}=await fixture(t);
  const sent=[];
  const preview="https://review.holarise.pages.dev";
  async function request(host,flag,fail=false) {
    const {env}=ctx();
    const jobs=[];
    const res=await recover({
      env:{...env,EMAIL_PROVIDER:"cloudflare",RECOVERY_VERIFIED_ONLY:flag,
        EMAIL:{async fetch(url,options){
          assert.equal(url,"https://mail.internal/recovery");
          assert.equal(options.method,"POST");
          if(fail) return Response.json({ok:false},{status:502});
          sent.push(JSON.parse(options.body).to);
          return Response.json({ok:true});
        }}},
      request:new Request(host+"/api/member/auth/recovery",{
        method:"POST",headers:{Origin:host,"Content-Type":"application/json"},
        body:JSON.stringify({action:"request",email:"m@example.org"})
      }),waitUntil:job=>jobs.push(job)
    });
    await Promise.all(jobs);
    return res.status;
  }
  assert.equal(await request(origin,"1"),503);
  assert.equal(await request(preview,"0"),503);
  assert.equal(await request(preview,"1",true),202);
  assert.equal(db.prepare("SELECT count(*) AS n FROM member_recovery").get().n,0);
  assert.equal(await request(preview,"1"),202);
  assert.deepEqual(sent,["m@example.org"]);
});
