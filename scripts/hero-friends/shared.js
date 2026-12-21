// The drawing surface is in title coordinates. All stories use the same two actors.
const stories=[
 [10.6,cleanup],
 [10.2,study],
 [11.2,umbrella],
 [9.8,football],
 [10.4,gust],
 [17.2,classic],
 [10.8,lights]
];
function actor(i,keys,t,hops=[],rush=0){
 const [x,y]=point(keys,t),v=(point(keys,t+.025)[0]-point(keys,t-.025)[0])/.05;
 const p=pose(i,x,y);

 p.run=!!(rush&&t<rush);p.gait=sat(Math.abs(v)/51);
 p.phase=(x-keys[0][1])/(p.s*(p.run?72:60))*TAU;
 p.bob=-p.gait*(p.run?4:2.4)*sin(p.phase)**2+.62*sin(3.5*t+i);
 p.lean=(p.run?.225:(i?.072:.038))*p.gait;
 p.nod=(p.run?-.09:.03)*p.gait;p.joy=p.run?.8:.24;
 p.blink=pulse((t+i*.5)%2.7,1.72,1.87);
 for(const [a,b,h,l] of hops){
  nextStep(p,t,a,b,h,l);
  p.duck+=5*pulse(t,a-.14,a+.04)+7*pulse(t,b-.05,b+.23)
 }
 return p
}
function stage(m,s,t,finish,cx=1009,cy=315){
 const z=t-finish+14.96;
 if(z>=14.96){
  m.d=-1;s.d=1;ending(m,z,cx,cy);ending(s,z,cx,cy)
 }
 for(const p of [m,s]){
  if(p.shadow>.02){group(p.x,p.y);ctx.globalAlpha=.31*p.shadow;dot(0,1,11,1.6,out);end()}
 }
 person(m,t);person(s,t);
 if(z>=14.96){
  group(cx-1009,cy-315);
  jointHeart(z);chatter(954,239,z,16.08);chatter(1063,231,z,16.23,-1);end()
 }
}
function react(p,k,angle=-.15){p.worry=k;p.nod+=angle*k;p.lean-=.17*k}
function shade(k,run){if(k<=0)return;ctx.save();ctx.globalAlpha*=k;run();ctx.restore()}
function star(x,y,r,color=cream,a=0){
 group(x,y,a,r,r);path('M0 -1Q.12 -.1 .78 0Q.1 .1 0 1Q-.1 .1 -.78 0Q-.1 -.1 0 -1',color);end()
}
function surprised(p,t,start,side=1){
 const q=u(t,start,start+.47);
 shade(sin(q*Math.PI),()=>{
  group(p.x+side*17,p.y-77,0,side,1);
  for(let k=0;k<3;k++){group(0,0,k*.56-.46);line([[3+q*3,-4],[7+q*9,-13]],k===1?gold:cream,2.55);end()}end()
 })
}
function fly(pt,t){return point(pt,t)}
function waveLeaf(x,y,r,theta,col){
 group(x,y,theta,r,r);path('M-1 0Q-.4 -1 1 -.1Q.6 1 -1 0',col,ink,.085);path('M-.9 0L.54 -.07',null,'#336448',.09);end()
}
function wind(t,k,center){
 shade(k,()=>{
  for(let i=0;i<13;i++){
   const n=(i*.377+t*.72)%1, x=center+296-585*n,y=165+i*9+17*sin(i+t*4);
   waveLeaf(x,y,4+i%4,t*6+i,[mint,gold,'#c4e68c'][i%3])
  }
  for(let i=0;i<6;i++){
   let x=center+293-610*((.167*i+t*1.2)%1),y=176+20*i+17*sin(t*2+i);
   path('M'+x+' '+y+'q-27 -5 -56 3',null,'#e0ffef95',1.25)
  }
 })
}
function cameraFor(n,t){
 const key=[
 [[0,851,242],[1.9,952,252],[3,997,255],[4.6,1009,255],[6.3,1016,254],[8.5,1009,250]],
 [[0,416,119],[1.4,521,114],[2.28,578,123],[4.51,578,115],[6.3,578,110],[8.2,569,120]],
 [[0,301,125],[1.64,355,123],[3.8,456,124],[5.35,534,114],[6.6,646,144],[8.4,719,211],[9.2,738,233]],
 [[0,307,133],[1.3,370,127],[3.4,477,123],[6.2,526,123],[7.9,569,136]],
 [[0,707,233],[2.45,861,240],[4.07,889,249],[6.13,900,235],[8.3,1009,254]],
 null,
 [[0,728,230],[1.84,833,233],[4,875,241],[6.35,953,228],[8.32,1009,232]]
 ][n];
 return key?point(key,t):frameAt(t)
}
function classic(t){journey(t)}
