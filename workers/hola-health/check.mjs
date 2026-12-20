import {readFile,writeFile,appendFile} from "node:fs/promises";
import {setTimeout as wait} from "node:timers/promises";
import {audience,checks} from "./contract.mjs";

const origin = new URL(audience).origin;
const action = process.argv[2];
const path = process.env.RUNNER_TEMP+"/hola-results.json";
const target = Date.parse("2026-12-21T15:02:00+07:00");
const event = process.env.GITHUB_EVENT_NAME;

async function auth() {
  const url=new URL(process.env.ACTIONS_ID_TOKEN_REQUEST_URL);
  url.searchParams.set("audience",audience);
  const res=await fetch(url,{headers:{Authorization:"Bearer "+process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN},redirect:"error"});
  if (!res.ok) throw new Error("GitHub identity unavailable");
  const {value}=await res.json();
  if (!value) throw new Error("Missing workflow identity");
  return "Bearer "+value;
}
async function health(body) {
  const res=await fetch(audience,{method:"POST",redirect:"error",headers:{
    Authorization:await auth(), Origin:origin, "Content-Type":"application/json"
  },body:JSON.stringify(body),signal:AbortSignal.timeout(20000)});
  if(res.status!==204) throw new Error("Health service HTTP "+res.status);
}
async function check(browser,model,device) {
  const mobile=device==="mobile";
  const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1440,height:900},
    hasTouch:mobile,isMobile:mobile,serviceWorkers:"block"});
  page.setDefaultTimeout(28000);
  try {
    await page.goto(origin+"/",{waitUntil:"domcontentloaded"});
    await page.click(".ask-launch");
    const panel=page.locator(".ask-panel");
    const input=panel.locator("textarea:visible");
    const message=mobile?"Ở HolaHeart mình chỉ ngồi nghe được không?":"Mình đến HolaRise một mình thì ai đón?";
    await input.fill(message);
    const authorization=await auth();
    const api=origin+"/api/chat/assistant";
    // The identity stays in the runner. Never grant it to page scripts or follow redirects.
    let used=false;
    await page.route(api,async route=>{
      const request=route.request();
      if(used || request.method()!=="POST" || request.postDataJSON().message!==message) return route.abort();
      used=true;
      try {
        const response=await route.fetch({maxRedirects:0,timeout:24000,headers:{
          ...request.headers(),authorization,"x-hola-model":model
        }});
        await route.fulfill({response});
      } catch {await route.abort().catch(()=>{});}
    });
    const [res]=await Promise.all([page.waitForResponse(api),panel.locator("button.go:visible").click()]);
    if(!res.ok()) return {status:res.status(),result:"website"};
    const data=await res.json();
    const status=data.probe?.status||0;
    if(data.probe?.model!==model || data.model!==model || data.mode!=="gemini" || status!==200 || !data.reply?.trim())
      return {status,result:data.probe?.reason||"fallback"};
    try {
      await panel.locator(".ask-thread").getByText(data.reply.slice(0,28),{exact:false}).first().waitFor({timeout:6000});
      const fits=await panel.evaluate(el=>[el,el.querySelector("form")].every(n=>n.scrollWidth<=n.clientWidth+1));
      return {status,result:fits?"gemini":"ui"};
    } catch {return {status,result:"ui"};}
  } finally {await page.context().close();}
}
async function main() {
  if(action==="plan") {
    const scheduled=event==="schedule";
    const enabled=!scheduled || new Date().toISOString().slice(0,10)==="2026-12-21";
    const send=enabled && (scheduled || (event==="push" && Date.now()>=target));
    await appendFile(process.env.GITHUB_OUTPUT,"enabled="+enabled+"\nsend="+send+"\n");
    return;
  }
  if(action==="report") {
    const rows=JSON.parse(await readFile(path,"utf8").catch(()=>"[]"));
    await health({action:"report",rows});
    console.log("Report accepted by Cloudflare Email.");
    return;
  }
  if(action!=="check") throw new Error("Unknown action");
  if(event==="push") {
    for(let i=0;i<60;i++){
      const url="https://api.github.com/repos/203int64/holarise/commits/"+process.env.GITHUB_SHA+"/check-runs";
      const res=await fetch(url,{headers:{Authorization:"Bearer "+process.env.GH_TOKEN},redirect:"error"});
      if(!res.ok)throw new Error("Release check unavailable");
      const cf=(await res.json()).check_runs.find(c=>c.name==="Cloudflare Pages");
      if(cf?.conclusion==="success")break;
      if(i===59 || cf?.status==="completed")throw new Error("Cloudflare release not confirmed");
      await wait(10000);
    }
  }
  const {chromium,webkit}=await import("playwright");
  await health({action:"verify"});
  if(event==="schedule")await wait(Math.max(0,target-Date.now()));
  const rows=[];
  const browsers={};
  try {
    for(const {model,device} of checks) {
      let row={result:"browser",status:0};
      try {
        browsers[device]??=await (device==="mobile"?webkit:chromium).launch();
        row=await check(browsers[device],model,device);
      } catch {}
      rows.push(row);
      console.log(model,device,row.status,row.result);
      await writeFile(path,JSON.stringify(rows));
    }
  } finally {await Promise.allSettled(Object.values(browsers).map(b=>b.close()));}
  if(rows.some(r=>r.result!=="gemini"))process.exitCode=1;
}
main().catch(e=>{console.error(/^(Health service HTTP \d+|Cloudflare release not confirmed|Release check unavailable)$/.test(e.message)?e.message:"Health check incomplete");process.exitCode=1;});
