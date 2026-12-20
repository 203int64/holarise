import test from "node:test";
import assert from "node:assert/strict";
import {authorized,checks,report,repo} from "../workers/hola-health/contract.mjs";
import {onRequestPost as health} from "../functions/api/chat/health.js";
import {onRequestPost as chat} from "../functions/api/chat/assistant.js";
import {runGeminiAssistant} from "../functions/_lib/assistant.js";

test("Only the designated main workflow can request verification",()=>{
  const c={repository_id:"1466361281",repository:repo,ref:"refs/heads/main",runner_environment:"github-hosted",
    workflow_ref:repo+"/.github/workflows/hola-health.yml@refs/heads/main",event_name:"schedule",run_id:"42"};
  assert.ok(authorized(c));
  for(const k of Object.keys(c)) assert.equal(authorized({...c,[k]:"untrusted"}),false);
  assert.equal(authorized({...c,event_name:"pull_request_target"}),false);
});

test("The report keeps eight slots, counts only real replies and never echoes submitted text",()=>{
  assert.equal(checks.length,8);
  const {text,subject}=report([{result:"gemini",status:200},{result:"gemini",status:429},
    {result:"private",status:400},{result:"daily",status:429}], "123");
  assert.match(subject,/1\/8/);
  assert.doesNotMatch(text,/private/);
  assert.match(text,/HTTP 429 · hết lượt/);
  assert.match(text,/HTTP 400/);
  assert.equal(text.match(/gemini-/g).length,8);
});

function context(headers={}) {
  return {env:{},request:new Request("https://holarise.org/api/chat/assistant",{
    method:"POST",headers:{Origin:"https://holarise.org",...headers},body:JSON.stringify({message:"Chào Hola"})})};
}
test("No public model override or report trigger, including missing service",async()=>{
  assert.equal((await health(context())).status,403);
  assert.equal((await chat(context({"X-Hola-Model":checks[0].model}))).status,403);
  assert.equal((await health(context({Origin:"https://example.org",Authorization:"Bearer example"}))).status,403);
  const c=context({Authorization:"Bearer invalid","X-Hola-Model":checks[0].model});
  c.env.HOLA_HEALTH={fetch:async()=>new Response(null,{status:403})};
  assert.equal((await chat(c)).status,403);
});
test("Each authenticated probe calls only one selected model, even on 400 and 429", async()=>{
  for(const {model} of checks) for(const status of [200,400,429]){
    const probe={model};
    const calls=[];
    const result=await runGeminiAssistant({probe,env:{GEMINI_API_KEY:"test-only"},db:null,
      message:"Ở HolaHeart chỉ ngồi nghe được không?",fetchImpl:async (_,init)=>{
        calls.push(JSON.parse(init.body).model);
        return Response.json(status===200?{output_text:"Được bạn nhé."}:{error:{message:"invalid request"}},{status});
      }});
    assert.deepEqual(calls,[model]);
    assert.equal(probe.status,status);
    assert.equal(result.mode==="gemini",status===200);
  }
});
