// A rolling bottle is stopped by the boy's shoe, picked up, then passed into the open sack.
function bottle(x,y,rot){
 group(x,y,rot);
 path('M-4 -12L4 -12 4 -8Q8 -6 7 -1L6 3 7 10Q7 14 3 13L0 12Q-6 15 -7 11L-6 2 -7 -3Q-7 -6 -4 -8Z','#bcebee',out,1.55);
 path('M-4 -10L-4 -15H4V-10Z','#438aca',ink,1.35);
 path('M-6 -3L7 -3 6 4 -6 4Z','#3f9dd4',ink,1.1);
 path('M-4 7L4 7M-4 10L1 10M-4 -5L-2 -7',null,cream,1.9);
 path('M0 -2Q6 3 0 3Q-4 2 0 -2Z',cream);
 end()
}
function sack(x,y,k,full,front){
 group(x,y,0,k,k);
 if(!front){
  path('M-17 0Q-16 -18 -4 -3M5 -2Q13 -17 17 1',null,mint,2.7);
  dot(0,0,19,6,'#0b413c',rim,1.4)
 }else{
  group(0,0,0,1+.06*full,1+.08*full);
  path('M-19 0Q-3 6 19 0L17 6Q26 28 13 32Q1 36 -13 32Q-25 29 -17 6Z','#269c73',ink,1.65);
  path('M-18 1Q0 5 18 1M-13 8L-15 15',null,mint,2.6);
  for(let i=0;i<3;i++){
   group(0,19,i*TAU/3);path('M-7 -3L-2 -11Q0 -13 2 -10L5 -5L8 -7L6 0L-1 -2L2 -4L0 -8L-4 -1Z',cream);end()
  }end()
 }end()
}
function cleanup(t){
 const m=actor(0,[[0,844,315],[.67,895,294],[1.43,971,315],[2.29,1044,315],[6.9,1044,315],[7.91,1038,315]],t,[[.02,.67,14],[.71,1.43,21],[1.5,2.28,6]]);
 const s=actor(1,[[0,773,315],[.88,842,315],[1.62,895,294],[1.83,895,294],[2.57,965,315],[3.35,970,315],[4.61,970,315],[5.25,978,315],[7.1,978,315],[7.88,980,315]],t,[[0,.86,20],[.91,1.62,15],[1.85,2.57,18]],1.55);
 m.d=t>2.24?-1:1;
 const look=windowed(t,1.47,2.17,3.81,4.46),stop=windowed(t,2.3,2.63,2.92,3.24);
 s.lean-=.32*stop;s.nod+=.39*look;s.worry=windowed(t,1.76,2.4,2.82,3.48);
 s.feet[1]={pt:[975,313],k:stop};s.duck+=8*stop;
 m.nod+=.34*look;m.worry=pulse(t,2.14,2.96);
 target(m,1,[1016,266],pulse(t,2.19,3.39));
 const stoop=windowed(t,3,3.63,3.93,4.74),lift=ease(t,3.85,4.78);
 s.duck+=22*stoop;s.lean+=.61*stoop+.3*windowed(t,5.1,5.76,6.29,6.92);
 s.nod+=.1*stoop-.23*pulse(t,4.84,5.98);
 const reach=windowed(t,3.15,3.63,5.71,6.44);
 const [x,y]=point([[0,1102,243],[1.54,1093,271],[2.13,1044,305],[2.59,996,307],[2.72,989,307],[2.96,995,307],[3.83,995,307],[4.83,991,259],[5.12,994,257],[5.76,1009,245],[6.03,1020,254],[6.51,1020,293]],t);
 const roll=-1.55-6*ease(t,1.55,2.72)+1.27*lift;
 const by=y-9*bump(t,2.13,2.54)-3*bump(t,2.72,2.98)-5*bump(t,5.71,6.08);
 target(s,1,[Math.min(1006,x-5),Math.min(306,by+4)],reach);
 target(s,0,[s.x-20,s.y-32],stoop);
 const ready=windowed(t,3.19,4.1,6.96,7.8),pull=ease(t,6.64,7.91),full=ease(t,6.07,6.36);
 const bx=mix(1020,1058,pull),bagY=mix(270+3*sin(3.5*t)+4*pulse(t,6.1,6.52),279,pull);
 m.lean+=.1*ready;m.duck+=4*pulse(t,6.08,6.61);m.nod+=.23*pulse(t,5.84,6.78);
 target(m,1,[bx+14,bagY-3],ready*(1-pull));
 target(m,0,[bx-10,bagY-3],ready);
 m.grin=pulse(t,6.67,7.62);s.grin=pulse(t,6.51,7.67);
 stage(m,s,t,8.23);
 const size=ease(t,3.2,3.97);
 if(size)sack(bx,bagY,size,full,false);
 shade(windowed(t,.75,1.53,6.18,6.38),()=>bottle(x,by,roll+.12*sin(t*5)*lift));
 if(size)sack(bx,bagY,size,full,true);
 surprised(s,t,1.83,-1);glints(983,304,t,2.65,gold,.54);glints(1020,264,t,6.15,mint,.89);
}
// The teacher opens the book. They follow the same page, then the student writes the solution.
function book(x,y,k,turn,inked){
 group(x,y,0,k,k);
 path('M-26 -9L0 -4 26 -9 25 12 0 17 -25 12Z','#268777',out,1.9);
 path('M-23 -13Q-10 -15 0 -7Q11 -15 23 -13L22 8Q10 7 0 13Q-9 7 -22 8Z',cream,ink,1.35);
 path('M0 -7V13M-19 -8L-6 -5M-19 -4L-10 -2M4 -5L17 -8M4 -2L12 -4M4 2L17 -1',null,'#43857b',1.5);
 path('M14 8L15 17L18 15L20 17L19 7',tangerine,out,.9);
 if(turn>0&&turn<1){
  group(0,0,0,cos(Math.PI*turn),1);
  path('M0 -7Q12 -18 23 -13L22 7Q12 5 0 13Z','#fffff4','#508878',1);end()
 }
 if(inked>0){line([[-18,0],[-18+12*inked,2*inked]],ink,1.6)}
 end()
}
function study(t){
 const m=actor(0,[[0,447,178],[.73,506,153],[1.5,568,193],[2.12,607,193],[6.76,607,193],[7.72,598,193]],t,[[.08,.73,11],[.78,1.49,15]]);
 const s=actor(1,[[0,358,193],[.79,444,178],[1.51,511,153],[2.19,548,193],[2.97,550,193],[6.74,550,193],[7.79,540,193]],t,[[0,.78,21],[.81,1.52,16],[1.56,2.19,11]],1.52);
 m.d=t>2.09?-1:1;
 const k=windowed(t,2.17,2.81,6.87,7.55),tilt=windowed(t,2.56,3,6.41,7.2);
 const writing=windowed(t,5.06,5.36,6.29,6.64),q=ease(t,5.33,6.29);
 const x=578,y=157-6*k+1.1*sin(4*t);
 for(const p of [m,s]){
  p.nod+=.27*tilt;p.lean+=.11*k;p.duck+=4*tilt;
  target(p,0,[x+(p.i?-19:19),y+8],k)
 }
 const think=windowed(t,3.03,3.54,4.25,4.99);
 s.worry=think;s.nod-=.49*think;s.lean-=.13*think;
 const hint=windowed(t,3.37,4.02,4.79,5.37);
 m.nod+=.12*hint;m.lean+=.15*hint;
 target(m,1,[x+7-6*hint,y-10],hint);
 const px=mix(562,560+12*q,writing)+4*think,py=y+1-7*think+2*q+writing*1.2*sin(32*t);
 target(s,1,[px+2-4*writing,py-5],k);
 m.grin=pulse(t,6.26,7.11);s.grin=pulse(t,6.04,7.22);
 s.nod+=.23*writing-.19*pulse(t,6.28,7.01);m.nod+=.27*pulse(t,6.25,6.83);
 stage(m,s,t,7.89,569,193);
 if(k){
  book(x,y,k,u(t,2.65,3.16),q);
  if(hint){
   group(599,151,-.24,hint,hint);
   path('M4 0Q0 4 -5 2L-13 2Q-16 1 -13 -1L-6 -2Q-3 -7 2 -4Z','#efaa75',ink,1.4);end()
  }
  group(px,py,.37+.37*think-.52*writing,.86*k,.86*k);
  path('M-2 -21H2V-3L0 2L-2 -3Z',gold,ink,1.24);
  path('M-2 -17H2V-21H-2Z','#ff8151',out,.97);
  path('M-2 -3H2L0 1Z',out);dot(0,-6,3.3,3.1,'#ffc590',ink,1.35);end()
 }
 shade(think,()=>{group(535,87+sin(5*t),-.24);path('M-7 -5C-7 -16 13 -13 6 -3Q0 1 0 4',null,cream,4.2);dot(0,11,2.6,2.6,cream);end()});
 const aha=windowed(t,4.64,4.94,6.33,6.69);
 if(aha){
  group(549,81-4*pulse(t,4.84,5.13),0,aha,aha);
  for(let i=0;i<7;i++){group(0,0,i*.74-2.22);line([[0,-14],[0,-19]],gold,2.3);end()}
  path('M-5 9C-5 4 -11 2 -10 -5C-9 -17 9 -17 10 -5C11 2 5 4 5 9Z',gold,cream,1.8);
  path('M-5 11H5M-3 14H3M0 8V1L-3 -3M0 1L3 -3',null,cream,2.1);end()
 }
 glints(548,83,t,4.81,gold,.8);glints(567,151,t,6.28,mint,.62)
}
function guitar(p,t,k){
 if(k<=0)return;
 group(p.x-1,p.y-39,-.46+.05*sin(t*8),k,k);
 path('M0 -11C-23 -24 -28 18 -6 14C0 13 1 9 8 11C23 13 22 -12 9 -10Q4 -8 0 -11Z','#e8a657',out,2);
 path('M9 -3L35 -3L38 -5H45L46 4H36L35 2H9Z','#84422b',cream,1.1);
 dot(4,0,5,5,out,cream,1.2);
 path('M-9 -5V5M-9 0H42',null,cream,1.35);
 dot(4+2*sin(t*10),6*sin(t*19),3.8,3.6,'#ffc590',ink);
 dot(23,-1,3.5,4,'#ffc590',ink);
 end();
 for(let i=0;i<4;i++){
  const phase=(t*1.22+i*.25)%1;
  shade(k*sin(Math.PI*phase),()=>{
   group(p.x+23+28*phase+6*sin(phase*9),p.y-64-71*phase,.17*sin(phase*8));
   const color=i%2?cream:gold;
   dot(-3,0,4.2,3.1,color);path('M0 0V-14Q3 -10 6 -10',null,color,2.2);end()
  })
 }
}
