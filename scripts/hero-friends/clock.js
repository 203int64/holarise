// One requestAnimationFrame owner. Skip extra refreshes on 90/120/144 Hz displays.
// Use elapsed time for poses. A suspended page never accumulates missed frames.
function ticker(draw){
 let id=0,previous=0,next=0;
 const step=1000/60;
 function frame(now){
  id=requestAnimationFrame(frame);
  // Allow for rounded frame timestamps. A sub-millisecond guard skips frames at 60 Hz.
  if(now<next-2.1)return;
  const dt=previous?Math.min(80,now-previous):0;
  previous=now;
  next=next&&now-next<step?next+step:now+step;
  draw(dt*.001)
 }
 return on=>{
  if(on&&!id){previous=next=0;id=requestAnimationFrame(frame)}
  if(!on&&id){cancelAnimationFrame(id);id=0}
 }
}
