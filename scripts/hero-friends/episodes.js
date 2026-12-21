function gust(t){
 let m=actor(0,[[0,725,294],[.66,773,315],[1.42,841,315],[2.11,895,293],[2.77,899,294],[3.56,926,323],[4.19,916,325],[4.8,911,319],[5.59,894,293],[6.1,896,293],[6.92,974,315],[7.91,1038,315]],t,[[0,.66,10],[.7,1.42,21],[1.48,2.11,12],[6.15,6.93,18]]);
 let s=actor(1,[[0,677,294],[.66,725,294],[1.45,765,315],[2.23,844,315],[3.28,848,315],[3.85,863,315],[4.38,858,315],[5.29,844,315],[6.34,845,315],[7.07,894,293],[7.94,979,315],[8.17,980,315]],t,[[0,.66,9],[.66,1.45,15],[1.46,2.23,19],[6.43,7.07,14],[7.16,7.93,17]],1.37);
 const gale=windowed(t,1.35,2.19,4.45,6.1),fall=windowed(t,2.69,3.46,4.72,5.59);
 wind(t,gale,882);
 m.lean+=.43*gale+.31*fall;m.nod-=.27*gale;m.worry=fall;
 m.turn=t>3.2&&t<5.99?1:0;
 m.feet[0]={pt:[895,294],k:fall};m.feet[1]={pt:[937,321+3*sin(12*t)],k:fall};
 m.shadow*=1-fall;
 const grab=windowed(t,3.12,3.84,5.22,5.79);
 let lift=ease(t,4.57,5.56),knot=[887-18*lift,277-26*lift];
 s.lean+=.27*gale+.38*pulse(t,3,4.1)-.41*pulse(t,4.25,5.66);
 s.duck=9*gale+4*grab;s.worry=.85*fall;
 target(s,1,knot,grab);target(m,1,knot,grab);
 target(m,0,[m.x+23,m.y-64],fall);target(s,0,[s.x-18,s.y-39],grab);
 if(t>5.77&&t<6.14||t>7.65)m.d=-1;
 m.grin=pulse(t,5.52,6.16);s.grin=pulse(t,5.68,6.4);
 s.nod=.31*pulse(t,6.01,6.59);m.duck+=7*pulse(t,5.43,5.78);
 stage(m,s,t,8.16);surprised(s,t,2.74,-1);glints(889,277,t,3.79,gold,.65)
}
function parasol(x,y,r,k){
 group(x,y,r,k,k);
 path('M0 -33V14Q0 25 -7 20Q-10 18 -9 15',null,ink,4);
 path('M0 -33V14Q0 25 -7 20Q-10 18 -9 15',null,'#fff4c8',2.15);
 path('M-56 -30Q-46 -66 0 -66Q46 -66 56 -30Q46 -38 32 -30Q15 -39 0 -30Q-15 -39 -32 -30Q-44 -38 -56 -30Z',mint,ink,2);
 path('M-32 -30Q-28 -57 0 -66Q28 -57 32 -30Q15 -39 0 -30Q-15 -39 -32 -30','#2b937e',ink,1.4);
 path('M-11 -34L0 -65L11 -34Q5 -32 0 -30Q-6 -34 -11 -34',cream);
 dot(0,-66,3,3,gold,ink);path('M-41 -45Q-34 -55 -23 -56',null,cream,3);end()
}
function umbrella(t){
 let m=actor(0,[[0,296,194],[.93,362,194],[1.7,430,178],[2.2,448,178],[3.18,450,178],[4.18,452,178],[5.4,532,144],[6.66,662,193],[7.95,726,294],[8.95,735,294]],t,[[.96,1.7,17]]);
 let s=actor(1,[[0,228,166],[.96,308,194],[1.73,361,194],[2.55,413,194],[3.51,416,194],[4.18,416,194],[5.4,493,156],[6.66,620,202],[7.95,676,294],[8.95,677,294]],t,[[0,.78,15],[1.86,2.54,16]],1.81);
 const rain=windowed(t,.36,1.22,6.52,8.1),float=windowed(t,3.55,4.35,7.32,8),open=windowed(t,2.13,2.57,8.01,8.6);
 const [cx,cy]=cameraFor(2,t);
 const x=(m.x+s.x)/2,y=(m.y+s.y)/2-57+float*4;
 shade(rain,()=>{
  for(let i=0;i<97;i++){
    let dx=cx-345+(i*113.72%669),dy=cy-162+((i*131.92+381*t)%319);
    if(open&&Math.abs(dx-x)<49&&dy>y-50)continue;
    line([[dx,dy],[dx-4,dy+11]],i%4?'#bce5ed88':'#fffdf7b0',1.15)
  }
 });
 m.d=t>1.98?-1:1;
 for(const p of [m,s]){
  p.shadow*=1-float;p.tuck=float*(.58+.16*sin(t*6+p.i));p.gait*=1-float;
  p.nod-=.25*pulse(t,.56,1.97);p.worry=windowed(t,.86,1.3,2.34,2.7)+pulse(t,3.4,4.92);
  p.lean+=float*(p.i?.14:-.14)*cos(t*4);p.duck=8*pulse(t,3.71,4.24)+10*pulse(t,7.89,8.29);
  target(p,1,[x,y+6*p.i],open);target(p,0,[p.x-19*p.d,p.y-37+5*cos(t*5)],float);
  p.joy+=.6*windowed(t,4.91,5.66,7.45,7.92)
 }
 if(open>0)parasol(x,y,open*(.12*sin(5*t)+.14*float),open);
 stage(m,s,t,8.93,706,294);
 surprised(s,t,3.56,-1);glints(x,y-60,t,2.43,mint,.77);glints(706,195,t,8.45,gold,.59)
}
function sportBall(x,y,phi,size){
 group(x,y,phi,size,size);dot(0,0,11.3,11.3,cream,out,1.7);
 for(let i=0;i<5;i++){
  group(0,0,i*TAU/5);
  path('M0 -4L0 -8M-4 -10L0 -7L4 -10L0 -11Z',out,out,1);end()
 }
 path('M0 -4L4 -1L2 3L-2 3L-4 -1Z',out);end()
}
function football(t){
 let m=actor(0,[[0,355,193],[1.08,442,178],[2.21,447,178],[2.94,507,153],[3.77,564,193],[4.42,615,193],[5.59,617,193],[6.3,595,193],[7.1,598,193]],t,[[.15,1.08,16],[2.21,2.94,14],[3,3.78,10]]);
 let s=actor(1,[[0,272,194],[.85,331,194],[1.4,359,194],[2.02,360,194],[2.86,434,178],[3.64,450,178],[4.26,508,153],[5.05,547,193],[5.7,544,193],[6.46,541,193],[7.56,540,193]],t,[[1.99,2.85,23],[3.73,4.26,14],[4.3,5.02,12]],1.33);
 const events=[[0,115,66,0],[.64,263,179,0],[1.06,318,119,0],[1.7,380,180,0],[2.17,439,81,0],[3.14,480,167,0],[3.54,523,53,0],[4.18,684,78,0],[4.91,615,83,0],[5.3,570,181,0],[5.9,525,108,0],[6.56,494,203,0],[6.9,501,224,0]];
 const [x,y]=point(events,t);
 s.duck+=9*pulse(t,.82,1.36)+9*pulse(t,5.12,5.53);
 m.duck=17*pulse(t,1.69,2.53)+8*pulse(t,4.44,4.8);
 nextStep(m,t,4.68,5.13,9,.5);
 m.turn=t>1.07&&t<1.88?1:0;
 m.d=t>4.64?-1:1;s.d=t>5.06&&t<7.2?-1:1;
 s.worry=pulse(t,.59,1.4);m.worry=pulse(t,1.75,2.59);
 m.nod=-.28*pulse(t,1.3,2.54)-.16*pulse(t,4.25,4.83)+.43*pulse(t,4.81,5.14);
 s.nod=-.29*pulse(t,2.01,3.48)+.27*pulse(t,6.09,7.39);
 const kick=pulse(t,1.38,2.02),volley=pulse(t,5.08,5.55);
 s.feet[1]={pt:[373,182],k:kick};s.lean-=kick*.31;
 s.feet[0]={pt:[562,184],k:volley};
 target(s,1,[s.x-20,s.y-41],kick);target(m,1,[m.x+24,m.y-46],pulse(t,4.51,5.23));
 for(const p of [m,s]){p.grin=pulse(t,6.39,7.53);p.joy+=p.grin*.7;target(p,0,[p.x+18*p.d,p.y-73],p.grin)}
 stage(m,s,t,7.55,569,193);
 const scale=1-ease(t,6.5,6.94);
 if(scale>.001)sportBall(x,y,t*9,scale);
 for(const [x,y,start] of [[380,179,1.68],[480,167,3.1],[616,84,4.87],[568,181,5.29],[501,224,6.79]])glints(x,y,t,start,start>6?mint:gold,start>6?1.27:.59);
 surprised(m,t,1.55,1)
}
// Reuse the same radial falloff across all sparks.
let glowSprite;
function glow(x,y,r,a=1){
 if(a<.01)return;
 if(!glowSprite){
  const el=glowSprite=document.createElement('canvas');el.width=el.height=80;
  const c=el.getContext('2d'),g=c.createRadialGradient(40,40,0,40,40,40);
  g.addColorStop(0,'#fffad9');g.addColorStop(.14,'#ffed82aa');g.addColorStop(1,'#ffc33900');
  c.fillStyle=g;c.fillRect(0,0,80,80);c.fillStyle='#ffffcc';c.beginPath();c.arc(40,40,4,0,TAU);c.fill();
 }
 const pre=ctx.globalAlpha;ctx.globalAlpha=pre*a;
 ctx.drawImage(glowSprite,x-r,y-r,r*2,r*2);ctx.globalAlpha=pre;
}
function lights(t){
 let m=actor(0,[[0,770,315],[.83,843,315],[1.46,895,293],[2,899,293],[4.41,897,293],[5.36,975,315],[6.23,1039,315],[8.2,1038,315]],t,[[0,.83,22],[.88,1.46,14],[4.49,5.36,16]]);
 let s=actor(1,[[0,677,294],[.82,724,294],[1.51,769,315],[2.19,839,315],[4.86,847,315],[5.45,895,293],[6.5,975,315],[7.61,980,315]],t,[[0,.82,9],[.88,1.51,10],[1.53,2.16,19],[4.87,5.46,11],[5.54,6.5,17]],1.55);

 const take=windowed(t,2.68,3.59,6.47,7.18);
 m.d=(t>=2.27&&t<4.44||t>6.12)?-1:1;

 for(const p of [m,s]){
  p.worry=windowed(t,1.47,1.76,2.82,3.63);p.nod-=.29*pulse(t,1.71,3.15)+.3*pulse(t,6.45,8.5);
  p.duck=9*pulse(t,1.42,2.32);p.grin=pulse(t,3.5,4.6);
  target(p,1,[p.x+20*p.d,p.y-52-11*pulse(t,6.26,7.03)],take);
 }
 const play=windowed(t,2.45,2.98,7.23,7.79);
 s.nod+=play*.13*sin(10*t);s.joy+=play*.65;m.joy+=play*.66;
 target(s,0,[s.x+20,s.y-48],play);target(s,1,[s.x+2,s.y-39+6*sin(t*19)],play);
 stage(m,s,t,8.56);guitar(s,t,play);surprised(s,t,1.63,-1);
 const grow=ease(t,3.5,6.91);
 if(t>1.85)for(const p of [m]){
  const k=ease(t,2.29,3.62),up=ease(t,6.68,7.44);
  let x=mix(890+(p.i?-1:1)*87*(1-k),p.x+20*p.d,k);
  let y=mix(154+25*sin(5*t+p.i),p.y-52-11*pulse(t,6.26,7.03),k);
  glow(mix(x,1010+(p.i?-20:20),up),mix(y,183,up),18+5*cos(7*t),windowed(t,1.88,2.43,7.2,7.58))
 }
 if(!grow||t>=10.8)return;
 const [cx,cy]=cameraFor(6,t);
 const heart=ease(t,6.53,7.91),drift=ease(t,8.74,10.8);
 for(let i=0;i<44;i++){
  let a=TAU*i/44,r=2.45+.09*sin(4*t);
  const hx=1009+r*16*sin(a)**3;
  const hy=178-r*(13*cos(a)-5*cos(2*a)-2*cos(3*a)-cos(4*a));
  let x=mix(cx+158*sin(13*i+.78*t),hx,heart)+drift*90*cos(i);
  let y=mix(cy+95*cos(i*5+t),hy,heart)-drift*(40+i%7*13);
  glow(x,y,9+4*cos(i*13+t*5),grow*(.73+.27*sin(6*t+i))*(1-drift))
 }
}
