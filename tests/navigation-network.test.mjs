import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

test('first event navigation tolerates a slow network and still handles offline', async () => {
  const origin='https://holarise.org';
  const handlers={};
  const cache=new Map([['/offline/',new Response('offline')]]);
  const timers=new Map();
  let network;
  const store={
    match:async key=>cache.get(key),
    put:async (key,response)=>cache.set(key,response)
  };
  vm.runInNewContext(readFileSync(new URL('../dist/sw.js',import.meta.url),'utf8'),{
    self:{location:new URL(origin),addEventListener:(name,fn)=>handlers[name]=fn},
    URL,Request,Response,fetch:()=>network,
    caches:{...store,open:async()=>store},
    setTimeout:(fn,ms)=>{timers.set(fn,ms);return fn},
    clearTimeout:id=>timers.delete(id)
  });
  async function navigate(path,mode){
    let resolve;
    network=new Promise(r=>{resolve=r});
    let pending;
    handlers.fetch({request:{url:origin+path,method:'GET',mode:'navigate'},
      respondWith:p=>pending=p,waitUntil:()=>{}});
    await new Promise(r=>setImmediate(r));
    for(const [fn,ms] of timers)if(ms<=5000){timers.delete(fn);fn()}
    if(mode==='online') resolve(Object.defineProperty(new Response('event'),'type',{value:'basic'}));
    else for(const fn of timers.keys()){timers.delete(fn);fn()}
    return (await pending).text();
  }
  assert.equal(await navigate('/su-kien/sample/','online'),'event');
  assert.equal(await navigate('/su-kien/sample/','offline'),'event');
  assert.equal(await navigate('/en/events/other/','offline'),'offline');
});
