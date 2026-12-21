// One requestAnimationFrame owner. Cap at 30 Hz on lite devices and 60 Hz on high-refresh displays.
// Use elapsed time for poses. A suspended page never accumulates missed frames.
function ticker(draw, fps = 60){
 let id=0,previous=0,next=0;
 const step=1000/fps;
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
