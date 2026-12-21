import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const read = name => readFileSync(new URL('../'+name,import.meta.url),'utf8');
const clock = read('scripts/hero-friends/clock.js');

test('homepage scenes are a small optional module outside the offline precache',()=>{
 const asset = read('dist/assets/js/hero-friends.js');
 assert.equal(asset,read('assets/js/hero-friends.js'));
 assert.ok(gzipSync(asset).length < 16 * 1024);
 assert.doesNotMatch(asset,/\.mp4|data:image|\bfetch\(/);
 assert.doesNotMatch(read('dist/sw.js'),/hero-friends/);
 assert.doesNotMatch(read('dist/gioi-thieu/index.html'),/class="hero-controls"/);
 for(const [locale,pause,next] of [['','Tạm dừng hoạt cảnh','Hoạt cảnh tiếp theo'],['en/','Pause animation','Next animation']]){
  const html = read('dist/'+locale+'index.html');
  const controls = html.match(/<div class="hero-controls"[^>]*hidden>[\s\S]*?<\/div>/)?.[0];
  assert.ok(controls);
  assert.ok(controls.includes('aria-label="'+pause+'"'));
  assert.ok(controls.includes('aria-label="'+next+'"'));
  assert.equal(controls.match(/<button type="button"/g).length,2);
  assert.doesNotMatch(html,/<script[^>]*hero-friends/);
 }
});

for(const hz of [60,90,120,144]){
 test('60 fps at '+hz+' Hz with rounded timestamps',()=>{
  let next=null,frames=0,elapsed=0;
  const ticker=new Function('requestAnimationFrame','cancelAnimationFrame',clock+';return ticker')(
   cb=>{assert.equal(next,null);next=cb;return 1},()=>{next=null}
  );
  const run=ticker(dt=>{frames++;elapsed+=dt});
  run(true);run(true);
  for(let i=0;i<hz*6;i++){
   const callback=next;next=null;
   callback(Math.round(16+i*1000/hz+.4*Math.sin(i*12.345)))
  }
  assert.equal(frames,360);
  assert.ok(Math.abs(elapsed-6)<.03);
  run(false);assert.equal(next,null);
  const before=elapsed;
  run(true);const resume=next;next=null;resume(12000);
  assert.equal(elapsed,before);
  run(false)
 })
}
