// A shared two-link rig, measured in title artwork coordinates. Contacts are world points.

const TAU=Math.PI*2, {sin,cos,atan2,hypot,sqrt}=Math;
const sat=t=>Math.max(0,Math.min(1,t)), mix=(a,b,t)=>a+(b-a)*t, smooth=t=>t*t*(3-2*t);
function u(t,a,b){return sat((t-a)/(b-a))}
function ease(t,a,b){return smooth(u(t,a,b))}
function bump(t,a,b){let q=u(t,a,b);return 4*q*(1-q)}
function pulse(t,a,b){return sin(Math.PI*u(t,a,b))**2}
function blend(a,b,k){return [mix(a[0],b[0],k),mix(a[1],b[1],k)]}
const ink='#102e2d',cream='#fffbdf',tangerine='#ff834b',mint='#91e7bc',gold='#ffcf55';
function group(x,y,r=0,sx=1,sy=1){ctx.save();ctx.translate(x,y);ctx.rotate(r);ctx.scale(sx,sy)}
function end(){ctx.restore()}
// Cache only a bounded number of paths. Animated coordinates never grow the cache.
const outlines=new Map();
function path(d,fill,stroke,w=1.7){
 let obj=outlines.get(d);
 if(!obj){obj=new Path2D(d);if(outlines.size<128)outlines.set(d,obj)}
 if(fill){ctx.fillStyle=fill;ctx.fill(obj)}if(stroke){ctx.lineWidth=w;ctx.strokeStyle=stroke;ctx.stroke(obj)}}
function dot(x,y,rx,ry,fill,edge,w=1.5){ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,TAU);if(fill){ctx.fillStyle=fill;ctx.fill()}if(edge){ctx.lineWidth=w;ctx.strokeStyle=edge;ctx.stroke()}}
function line(points,c,w){ctx.beginPath();ctx.moveTo(...points[0]);for(let i=1;i<points.length;i++)ctx.lineTo(points[i][0],points[i][1]);ctx.strokeStyle=c;ctx.lineWidth=w;ctx.stroke()}
function joint(a,b,len,side){
 const dx=b[0]-a[0],dy=b[1]-a[1],d=Math.max(.01,hypot(dx,dy)),h=sqrt(Math.max(0,len*len-d*d*.25));
 return [(a[0]+b[0])/2+side*dy*h/d,(a[1]+b[1])/2-side*dx*h/d]
}
function pose(i,x,y,d=1){
 return {i,x,y,d,s:i?.83:.88,phase:0,gait:0,lean:0,duck:0,tuck:0,seat:0,flop:0,bob:0,turn:0,joy:.25,grin:0,nod:0,reach:[],feet:[],shadow:1,blink:0,air:0,swing:0}
}
function target(p,j,pt,k=1){p.reach[j]={pt,k}}
function drawShoe(pos,angle,near,p){
 group(...pos,angle);
 if(!p.i){
  path('M-5 -8L3 -8Q4 -4 12 -4Q15 -3 14 0L-6 0Z','#382d2a','#f8e6b9',1.15);
  path('M-5 -1H13M2 -6L8 -4',null,'#ae7954',1.25);end();return
 }
 path('M-5 -8 Q-2 -10 3 -8 L6 -5 Q13 -5 13 -1 Q13 1 10 1 L-5 1 Q-7 0 -5 -8Z',near?cream:'#e2dfc5',ink,1.7);
 path('M-5 -2L12 -2',null,ink,1.1);path('M-4 -7L-1 -7L-2 -3L-5 -3Z',p.i?tangerine:'#15957c');
 path('M3 -7L1 -5M6 -5L4 -4',null,ink,1.05);end();
}
function leg(p,j,local){
 let side=j?1:-1, hip=[side*4,-1], phase=(p.phase/TAU+j*.5)%1;
 if(phase<0)phase+=1;
 const step=p.run?18:15, swing=phase>.5?(phase-.5)*2:0;
 const dx=phase<=.5?step*(1-4*phase):step*(2*smooth(swing)-1);
 let foot=[mix(side*7,dx,p.gait),39-p.bob-p.duck-p.gait*(9+8*(p.run||0))*sin(Math.PI*swing)];
 foot=blend(foot,[j?12:-16,j?28:21],p.tuck);
 foot=blend(foot,[side*6+6+sin(p.swing+j*2.1)*4,29+sin(p.swing+.4+j*2.1)*4],p.seat);
 foot=blend(foot,[j?36:29,j?6:5],p.flop);
 if(p.feet[j])foot=blend(foot,local(p.feet[j].pt),p.feet[j].k);
 const ankle=[foot[0],foot[1]-6];
 let knee=joint(hip,ankle,17.3,1);
 knee=blend(knee,[side*7+10,6],p.seat);
 knee=blend(knee,[j?21:13,j?-5:-17],p.flop);
 const color=!p.i?(j?"#23445b":"#1e3443"):p.i?(j?'#236e78':'#124555'):(j?'#365983':'#243a54');
 if(!p.i){line([hip,knee,ankle],'#b8d6c7',12.9)}
 line([hip,knee,ankle],ink,12);line([hip,knee,ankle],color,8.7);
 if(p.i)line([blend(knee,ankle,.8),ankle],cream,7);
 if(p.i)line([blend(knee,ankle,.69),blend(knee,ankle,.75)],j?'#71b0ad':'#4a8188',9.3);
 drawShoe(foot,p.tuck*(j?-.18:.7)+p.seat*.27+p.gait*sin(swing*Math.PI)*.34-p.flop*.9,j,p)
}
function person(p,t){
 const {x,y,d,s}=p;
 const hipY=y+(-39+p.duck+p.bob+36*p.seat+32*p.flop)*s;
 const local=([xx,yy])=>[(xx-x)/(d*s),(yy-hipY)/s];
 group(x,hipY,0,d*s,s);
 const tilt=p.lean-.18*p.seat-1.31*p.flop;
 const rot=(x,y)=>[x*cos(tilt)-y*sin(tilt),x*sin(tilt)+y*cos(tilt)];
 const at=rot(1,-45);
 if(!p.heart)arm(p,0,rot(6,-22),local);
 leg(p,0,local);leg(p,1,local);
 group(0,0,tilt);torso(p);end();
 if(!p.heart)arm(p,1,rot(-6,-22),local);
 else {arm(p,0,rot(6,-22),local);arm(p,1,rot(-6,-22),local)}
 group(...at,tilt*.64+p.nod+.027*p.gait*sin(p.phase*2),1-2*p.turn,1);
 head(p,t);end();end()
}
function glints(x,y,t,start,color=gold,scale=1){
 let q=u(t,start,start+.53);
 if(q===0||q===1)return;
 group(x,y,-.16,scale,scale);ctx.globalAlpha=1-q**2;
 for(let i=0;i<7;i++){
  let a=i*TAU/7,b=6+19*q,r=b+sin(q*Math.PI)*(i%2?7:12);
  line([[b*cos(a),b*sin(a)],[r*cos(a),r*sin(a)]],i%2?cream:color,3.25-1.6*q)
 }end()
}
function chatter(x,y,t,start,d=1){
 const q=u(t,start,start+.72);
 if(q<=0||q>=1)return;
 group(x,y,0,d,1);ctx.globalAlpha=sin(Math.PI*q);
 const a=q*5;for(let i=0;i<3;i++){
  group(0,0,i*.67-.7);line([[0,-a-3],[1,-a-11-i]],cream,2.8);end()
 }end()
}
// Two distinct silhouettes. Scale and costume are constant throughout the story.
const suit='#26485b',jacket='#ff8445',out='#112d34',rim='#f5e6c5';
function torso(p){
 if(!p.i){
  path('M-14 4L-11 -25Q-9 -30 -3 -30L7 -29Q13 -28 13 -17L15 4L8 4L5 0L3 5Z',suit,rim,1.55);
  path('M-6 -28L8 -29L6 -10Z','#fff9e7',ink,1.1);
  path('M-4 -35L6 -35L6 -29L2 -26L-4 -29Z','#e59965',out,1.45);
  path('M0 -26L3 -28L6 -25L4 -23L7 -14L5 -9L2 -14L2 -23Z',tangerine,out,.86);
  path('M-5 -30L5 -10L-6 -19L-4 -21L-10 -23ZM8 -30L12 -23L9 -22L10 -19L6 -11Z','#4c7881','#0a2534',1.1);
  path('M6 -9L6 1M-9 0L-2 0',null,out,1.1);
  path('M9 -16L11 -18L13 -16Z',cream);
  dot(4,-6,1.15,1.15,gold);dot(4,-1,1.15,1.15,gold);return;
 }
 path('M-9 -27Q-16 -30 -20 -22L-22 -6Q-21 1 -10 0Z','#389e8b',out,2);
 path('M-21 -13L-17 -12L-17 -4L-21 -5M-17 -23L-14 -21',null,cream,1.5);
 path('M-12 -22Q-9 -31 3 -30Q12 -29 13 -16L15 1Q1 5 -13 1Z',jacket,ink,1.7);
 path('M-4 -34L5 -34L6 -28L9 -16L-4 -25Z','#f7b67e',out,1.1);
 path('M-8 -27Q1 -23 7 -28L10 0L1 0Z',cream,ink,1.1);
 path('M-9 -29Q-16 -32 -17 -26Q-12 -19 -4 -19L1 -13L-2 -24Z','#ffa75d',out,1.4);
 path('M-10 -23Q-3 -19 -6 -6',null,ink,4.3);
 path('M-10 -23Q-3 -19 -6 -6',null,mint,1.65);
 path('M-10 -1L-1 -1M11 -2L14 -2',null,'#a5492a',1.7);
}
function head(p,t){
 const young=p.i===1;
 const sk=young?'#ffcc94':'#f2b077',hair=young?'#442e28':'#132935';
 if(!young){
  path('M-13 6L-15 -3L-15 -11L9 -13Q14 -12 14 -4L15 0L17 3L14 4Q12 13 7 14L2 14Q-5 14 -10 7Q-16 8 -15 2Z',sk,out,1.8);
  path('M-10 1Q-12 -2 -15 0L-18 -8L-21 -13L-15 -13Q-19 -18 -18 -21Q-12 -17 -7 -19C4 -23 19 -21 16 -12C15 -8 11 -7 8 -8Q6 -13 0 -10L-8 -6Z',hair,rim,1.5);
  path('M-15 -14C-7 -12 4 -22 12 -15M-15 -10Q-10 -9 -1 -13M-12 -3L-15 -7',null,'#547580',1.75);
  path('M-14 -17Q-8 -15 -4 -18',null,'#a8c7bf',1);
  path('M-9 6Q-5 12 4 13L10 11',null,'#bd7153',1.12)
 }else{
  path('M-12 -1Q-11 -14 3 -13Q15 -12 14 0L16 3L14 4C13 16 -6 18 -10 7Q-16 8 -15 1Z',sk,out,1.8);
  path('M-12 1Q-18 -2 -16 -8L-20 -12L-14 -12Q-17 -17 -14 -19L-9 -16Q-7 -22 -3 -21L-2 -17Q6 -24 9 -19L8 -16Q17 -17 16 -10Q20 -4 12 -4L8 -8L8 -4Q0 -5 -2 -10L-7 -5L-9 1Z',hair,'#ffc47e',1.46);
  path('M-13 -10L-10 -9M-9 -14L-5 -11M0 -14Q3 -10 6 -10',null,'#ad6d47',1.55);
  dot(-3,4,3.3,1.9,'#ff956f');dot(12,4,1.9,1.6,'#ff956f')
 }
 dot(-11,3,3,3.8,sk);path('M-12 2Q-10 1 -10 5',null,'#c17750',1.2);
 const worried=p.worry||0;
 group(0,0);
 const e=(p.eye||0);
 if(p.grin>.55||p.blink>.57)path('M-4 1Q-1 -3 2 0M7 0Q9 -3 11 0',null,out,1.7);
 else{dot(0+e,.4+worried,1.36,2.06,out);dot(9.6+e,.4+worried,1.22,1.95,out)}
 path('M-4 -4Q-1 -5 2 '+(-4-worried*2)+'M7 '+(-4-worried*2)+'L11 -4',null,ink,young?1.6:2.05);
 if(worried>.45)path('M1 8Q4 5 7 8',null,'#80352a',1.9);
 else if(p.joy>.56){
  path('M0 5Q4 6 10 4Q9 11 5 11Q1 10 0 5Z','#6f302b',out,1.1);
  path('M1 6L8 5.5L7 7L2 7.5Z',cream);path('M2 9Q4 8 8 9Q5 11 2 9','#ff8770')
 }else path('M1 6Q5 10 10 5',null,'#682b24',1.65);
 end()
}
function arm(p,j,shoulder,local){
 const amp=cos(p.phase)*(j?-1:1)*p.gait;
 let hand=[shoulder[0]+(j?-3:6)+amp*(p.run?19:12),shoulder[1]+28-Math.abs(amp)*(p.run?15:6)];
 hand=blend(hand,[j?-29:27,j?-31:-39],p.tuck);
 const goal=p.reach[j];if(goal)hand=blend(hand,local(goal.pt),goal.k);
 // Roll the leading shoulder toward the contact before extending the forearm.
 const span=hypot(shoulder[0]-hand[0],shoulder[1]-hand[1]);
 if(span>35)shoulder=blend(shoulder,hand,Math.min(11,span-35)/span);
 let elbow=joint(shoulder,hand,16.2,hand[0]<shoulder[0]-8&&hand[1]<shoulder[1]?1:-1);
 if(p.heart)elbow=blend(elbow,local([p.x+15*p.d,p.y-(j?41:62)]),p.heart);
 const skin=p.i?'#ffc590':'#efaa75',color=p.i?(j?jacket:'#c65825'):(j?suit:'#163244');
 const wrist=blend(elbow,hand,.82);
 const bones=[shoulder,elbow,wrist];
 line(bones,p.i?ink:rim,11.1);line(bones,ink,9.35);line(bones,color,7.1);
 line([blend(elbow,hand,.7),wrist],p.i?'#ffb271':cream,7.6);
 line([wrist,hand],ink,6.3);line([wrist,hand],skin,4.3);
 dot(...hand,3.9,4.05,skin,ink,1.42);
 group(...hand,atan2(hand[1]-elbow[1],hand[0]-elbow[0]));
 path('M-2 -3 Q0 -6 2 -4 L3 -3',skin,ink,1);end();
}
