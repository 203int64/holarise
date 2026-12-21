// Feet, hand contacts and the camera share a timeline. Both scales stay constant.

const leader=[
 [0,176,171],[.28,181,171],[.86,229,166],[1.46,277,193],[2.48,353,193],
 [2.78,371,193],[3.29,429,178],[3.68,434,178],[4.56,431,178],[5.06,430,178],
 [5.83,460,179],[6.2,461,178],[6.96,510,153],[7.52,547,193],[8.47,618,193],
 [8.74,631,193],[9.35,676,294],[10,725,294],[10.54,768,315],[11.3,840,315],
 [11.92,895,293],[12.74,972,315],[13.55,1039,315],[14.18,1038,315],[17.2,1038,315]
];
const student=[
 [0,136,174],[.5,137,174],[1.02,175,171],[1.49,227,166],[1.99,269,193],
 [2.57,299,194],[3.07,341,194],[3.38,361,194],[3.72,377,193],[3.99,382,213],
 [4.29,375,208],[4.86,375,208],[5.05,376,207],[5.78,412,195],[6.18,415,193],
 [6.89,447,178],[7.68,510,153],[8.23,550,193],[9.06,617,193],[9.48,629,193],
 [10.15,677,294],[10.81,725,294],[11.39,770,315],[12.2,841,315],[12.43,849,315],
 [12.93,859,315],[13.17,865,315],[13.78,894,293],[14.02,897,293],[14.69,970,315],[15.03,980,315],[17.2,980,315]
];
// Monotone cubic interpolation keeps an even stride past letter edges, without overshoot at a rest.
function point(keys,t){
 let n=0;while(n<keys.length-2&&keys[n+1][0]<=t)n++;
 const a=keys[n],b=keys[n+1],dt=b[0]-a[0],z=u(t,a[0],b[0]);
 return [1,2].map(axis=>{
  const slope=k=>(keys[k+1][axis]-keys[k][axis])/(keys[k+1][0]-keys[k][0]);
  function tangent(k){
   if(k===0||k===keys.length-1)return 0;
   const l=slope(k-1),r=slope(k);return l*r>0?2*l*r/(l+r):0
  }
  return mix(a[axis],b[axis],smooth(z))+dt*z*(1-z)*((1-z)*tangent(n)-z*tangent(n+1));
 })
}
function frameAt(t){
 const [x1,y1]=point(leader,t),[x2,y2]=point(student,t);
 return [(x1+x2)*.5,(y1+y2)*.5-48-8*pulse(t,8.64,10.16)]
}
function windowed(t,a,b,c,d){return ease(t,a,b)*(1-ease(t,c,d))}
function nextStep(p,t,start,finish,height,lift=.54){
 const q=bump(t,start,finish);
 if(!q)return;
 p.y-=q*height;p.tuck=lift*q;p.shadow*=1-q;p.gait*=1-q;
}
function cast(t,i){
 const keys=i?student:leader,[x,y]=point(keys,t);
 const p=pose(i,x,y);
 // No changes of figure size, clothing or limb length.

 const speed=(point(keys,t+.035)[0]-point(keys,t-.035)[0])/.07;
 const hurry=i&&t<3.88;
 p.gait=sat(Math.abs(speed)/47);p.run=hurry;
 p.phase=(x-(i?136:176))/(p.s*(hurry?72:60))*TAU;
 p.bob=-p.gait*(hurry?4.2:2.25)*sin(p.phase)**2+.65*sin(t*3.75+i);
 p.lean=(hurry?.225:(i?.065:.035))*p.gait;
 p.nod=(hurry?-.12:.03)*p.gait;p.joy=hurry?.8:.24;
 p.blink=Math.max(...[.51,2.36,4.39,6.33,8.61,10.73,12.57,14.69].map(k=>pulse(t,k+.15*i,k+.15*i+.164)));
 if(i){
  for(const [a,b,h] of [[.93,1.49,17],[1.49,2,22],[2.57,3.12,13]])nextStep(p,t,a,b,h,.85);
  const wobble=windowed(t,3.38,3.88,4.28,4.78);
  p.worry=windowed(t,3.52,3.85,5.06,5.44);
  p.lean+=.14*pulse(t,3.36,3.78)-.45*pulse(t,3.73,4.17)+.17*wobble;
  p.nod+=.32*pulse(t,3.31,3.86)-.22*windowed(t,3.88,4.29,4.85,5.4);
  p.duck=8*pulse(t,3.7,4.16)+7*pulse(t,5.62,5.99);
  let slip=windowed(t,3.54,3.94,4.94,5.3);
  p.shadow*=1-slip;p.gait*=1-slip;
  p.feet[0]={pt:[366,194],k:slip};p.feet[1]={pt:[388,213+2*sin(14*t)],k:slip};
  target(p,0,[p.x-22,p.y-53],wobble);
  if(t<4.19)target(p,1,[p.x+18,p.y-60],wobble*(1-ease(t,3.97,4.18)));
  p.tuck+=.58*pulse(t,5.08,5.8);nextStep(p,t,6.18,6.89,8,.4);
  p.grin=pulse(t,5.76,6.43);p.joy=Math.max(p.joy,p.grin);
  p.nod+=.24*pulse(t,5.78,6.39);
  nextStep(p,t,6.91,7.68,11,.54);nextStep(p,t,7.7,8.23,13,.47);
  p.nod+=.32*pulse(t,8.88,9.57);
  p.duck+=8*pulse(t,9.18,9.61)+9*pulse(t,10.08,10.36);
  nextStep(p,t,9.48,10.15,21,.59);nextStep(p,t,10.17,10.81,9,.31);
  nextStep(p,t,10.84,11.4,7,.36);nextStep(p,t,11.42,12.16,19,.49);
  // At the second ledge the student pauses, looks, tests with the front foot and only then transfers weight.
  let check=windowed(t,12.2,12.57,13.1,13.48),plant=windowed(t,12.53,13.05,13.64,13.87);
  p.lean+=.34*check;p.nod+=.24*check;p.eye=-.28*check;
  p.gait*=1-windowed(t,12.22,12.45,13.6,13.88);
  p.duck+=4*check+9*pulse(t,13.04,13.52);
  if(t>12.18){
  p.feet[1]={pt:[891,293-5*pulse(t,12.67,13.09)],k:plant};
  p.feet[0]={pt:[846,315],k:windowed(t,12.24,12.49,13.12,13.56)};
  target(p,1,[p.x-18,p.y-38],check);target(p,0,[p.x+20,p.y-45],check);
  }
  p.lean+=.18*pulse(t,13.2,13.68);
  p.shadow*=1-.7*pulse(t,13.13,13.72);
  nextStep(p,t,14.03,14.69,19,.57);
  p.duck+=5*pulse(t,14.61,14.95);
 }else{
  nextStep(p,t,.33,.86,6,.26);nextStep(p,t,.89,1.49,5,.22);
  nextStep(p,t,2.71,3.29,16,.47);
  p.turn=t>.54&&t<1.14?1:0;
  target(p,0,[p.x+24,p.y-52],pulse(t,1.7,2.51));
  if(t>3.82&&t<6.24||t>=13.82)p.d=-1;
  const bend=windowed(t,3.92,4.53,5.1,5.78);
  p.lean+=.37*bend-.13*pulse(t,5.14,5.84);
  p.nod+=.12*bend+.26*pulse(t,3.55,4.23);
  p.duck+=19*bend;
  target(p,0,[p.x+20,p.y-31],bend);
  p.grin=pulse(t,5.88,6.32);p.joy+=.45*p.grin;
  nextStep(p,t,6.23,6.96,9,.4);nextStep(p,t,6.98,7.51,11,.43);
  p.nod+=.29*pulse(t,8.38,8.88);
  p.duck+=6*pulse(t,8.46,8.84)+8*pulse(t,9.25,9.62);
  nextStep(p,t,8.74,9.35,15,.44);nextStep(p,t,9.36,10,8,.28);
  nextStep(p,t,10,10.54,6,.23);nextStep(p,t,10.54,11.3,18,.37);
  nextStep(p,t,11.34,11.92,11,.39);nextStep(p,t,11.94,12.74,18,.44);
  p.turn=t>12.13&&t<13.82?1:p.turn;
  p.nod+=.2*pulse(t,14.25,14.79);
 }
 // The same world-space point binds the two hands through the lift.
 if(t>=4.16&&t<5.98){
  const lift=ease(t,5.02,5.8),w=windowed(t,i?4.18:4.16,i?4.78:4.58,5.69,5.98);
  const knot=[402+27*lift,158-28*lift-4*pulse(t,5.01,5.61)];
  target(p,1,knot,w);
 }
 return p
}
function ending(p,t,cx=1009,cy=315){
 if(t>=14.96){
  const upper=ease(t,15.13,15.91),lower=ease(t,14.96,15.69);
  p.heart=lower;p.lean+=.035*upper;p.nod+=.12*pulse(t,14.99,15.79);
  target(p,0,[cx,cy-59],upper);target(p,1,[cx,cy-34],lower);
  p.grin=ease(t,15.84,16.14);p.joy+=.63*p.grin;
  p.bob-=p.grin*1.22*cos((t-16)*13);
  p.nod-=p.grin*(.11+.045*cos(t*13))
 }
 return p
}
function jointHeart(t){
 const q=ease(t,15.76,16.12);
 if(q<=0)return;
 group(1009,256,0,.84,.92);
 const left='M0 0 C-9 -11 -22 -4 -17 7 Q-15 13 0 26',right='M0 0 C9 -11 22 -4 17 7 Q15 13 0 26';
 ctx.globalAlpha=q;
 const all=left+' Q15 13 17 7 C22 -4 9 -11 0 0Z';
 ctx.setLineDash([60,60]);ctx.lineDashOffset=60*(1-q);
 path(left,null,'#ffba82',2.6);path(right,null,'#b6f3d6',2.6);ctx.setLineDash([]);
 const beat=(.56+.095*pulse(t,15.92,16.24)+.058*pulse(t,16.27,16.58))*ease(t,15.88,16.14);
 if(beat){group(0,10,0,beat,beat);ctx.translate(0,-10);
 path(all,'#ff7051',cream,1.55);path('M-12 3Q-12 -1 -8 -1',null,cream,2.25);end()}
 end();
 glints(1009,266,t,15.94,gold,.86);
}
function journey(t){
 const m=ending(cast(t,0),t),s=ending(cast(t,1),t);
 for(const p of [m,s]){if(p.shadow>0){group(p.x,p.y);ctx.globalAlpha=.32*p.shadow;dot(0,1,12,1.8,out);end()}}
 // On the single English line each actor lands in turn during the crossing.
 for(const p of [m,s]){
  const climb=english && t<10.15 ? 122*(p.i?ease(t,9.48,10.15):ease(t,8.74,9.35)):0;
  if(climb)group(0,-climb);
  person(p,t);
  if(climb)end()
 }
 if(t>3.65&&t<4.37){group(s.x-16,s.y-65);ctx.globalAlpha=pulse(t,3.65,4.37);path('M-4 0L-11 -4M0 -3L-4 -12',null,cream,2.5);end()}
 glints(402,158,t,4.76,gold,.59);
 glints(891,293,t,13.03,cream,.45);
 jointHeart(t);chatter(954,239,t,16.08);chatter(1063,231,t,16.23,-1);
}
