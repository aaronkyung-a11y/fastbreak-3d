// All distances are court metres and all times are simulation seconds.
// A fresh match starts at the circle. The released ball and the jumpers
// share a clock, so changing render speed cannot move a tap across the apex.
import {pivotBody} from './motion.js';
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v)),smooth=t=>(t=clamp(t,0,1),t*t*(3-2*t));
const direction=team=>team?-1:1;
const circle=[[-3.81,1.19],[-1.41,-2.98],[-1.37,2.32],[-2.44,-.92],[-.38,-.12]];
export const tossRelease=1.28,tapTime=1.9;
const outlet=.68,releaseY=1.67;
function setSpot(p,x,z,dx,dz){
 const len=Math.hypot(dx,dz)||1;
 Object.assign(p,{x,z,vx:0,vz:0,fx:dx/len,fz:dz/len,turnRate:0,
   routeTime:-1,turnTime:-1,strideTime:-1,screen:0,mark:0,reach:0,
   reaction:null,inboundReturn:false,tip:null,apex:0,jump:0})
}
function contest(g){
 const a=g.players[4],b=g.players[9],t=g.tip;
 // Store the random draw, not just a predicted winner. The manager may
 // replace the starting center before locking the lineup at the table.
 const grade=p=>p.data.height+p.data.reb*.42+p.data.speed*.09+p.energy*.07;
 const chance=clamp(.5+(grade(a)-grade(b))*.022,.12,.88);
 t.winner=t.draw<chance?0:1;
 t.receiver=t.winner*5;
 const p=g.players[t.receiver+4];
 t.power=clamp(.567+.0029*(p.data.reb-77)+.0017*(p.data.speed-75),.48,.65);
 t.height=2.25*p.data.height/195+t.power;
 g.periodTeam=t.winner;
 for(const q of [a,b]){
   const winner=q.team===t.winner;
   const power=winner?t.power:clamp(t.height-2.25*q.data.height/195-.095,.325,t.power-.048);
   q.action='jumpball';q.style='tip';q.duration=q.anim=1.20;
   q.tip={t:-tapTime,winner,power,side:1}
 }
}
export function centerJump(g){
 g.cheer=null;g.periodStart=g.time;g.openingTeam=g.arrow=null;
 g.trip=0;g.crossed=false;g.half=-1;g.phase='tip';g.handoff=true;
 g.restartClock=true;g.serving=false;g.flight=g.windup=null;
 g.tip={t:0,tap:tapTime,release:tossRelease,draw:Math.random()};
 for(const p of g.players){
   const d=direction(p.team),[a,b]=circle[p.slot],x=d*a,z=p.slot===4?d*b:b;
   setSpot(p,x,z,-x,p.slot===4?0:-z)
 }
 contest(g);
 Object.assign(g.ball,{owner:-1,x:0,y:1.34,z:-.18})
}
function toss(b,t,top){
 const u=t-tossRelease;
 if(u<0){
   const load=smooth((t-.66)/.39),push=clamp((t-1.05)/.23,0,1);
   b.y=1.34-.294*load+.624*push*push;
   b.z=-.18+.18*smooth((t-.88)/.4);
   return
 }
 // The ball must already be descending when a player touches it.
 const duration=tapTime-tossRelease;
 b.z=0;
 b.y=releaseY+(top-releaseY)*u/duration+4.905*u*(duration-u)
}
function breakAway(g,p,elapsed,dt){
 const d=direction(g.tip.winner),offense=p.team===g.tip.winner;
 const receiver=p.slot===0&&offense;
 // A staggered push-off keeps the receiving lane open. The other guard
 // drops back, and the wide runners get outside their marks.
 const load=smooth((elapsed-.034-.023*p.slot)/.33);
 const v=receiver?.88:p.slot===0?1.43:p.slot===3?2.96:offense?4.13:3.54;
 const lane=[-.29,-2.52,2.35,-1.31][p.slot];
 p.vx=d*v*load;p.vz=lane*load;
 p.x+=p.vx*dt;p.z+=p.vz*dt;
 const chase=smooth((elapsed-.135)/.34);
 const dx=receiver?-p.x:d*(offense?1:2*chase-1),dz=receiver?-p.z:lane*.32;
 pivotBody(g,p,dx,dz,dt,6.44,11);
 if(receiver&&elapsed>outlet-.17){
   p.action='catch';p.duration=.17;p.anim=Math.max(0,outlet-elapsed)
 }else if(load>.12)p.action=offense?'run':'defend'
}
export function advanceTip(g,dt){
 const t=g.tip,b=g.ball;
 if(!t.t)contest(g);
 const before=t.t;
 t.t=Math.min(tapTime+outlet,t.t+dt);
 const elapsed=t.t-tapTime;
 for(const p of g.players){
   if(p.slot!==4){
     if(elapsed>0)breakAway(g,p,elapsed,Math.min(dt,elapsed));
     continue
   }
   const jump=p.tip;
   p.tip={...jump,t:elapsed};
   p.anim=clamp(.62-elapsed,0,1.20);
   const span=Math.sqrt(jump.power/4.905);
   p.jump=Math.max(0,jump.power-4.905*elapsed*elapsed);
   if(elapsed>span+.055){
     const d=direction(t.winner),run=smooth((elapsed-span-.055)/.36);
     p.vx=run*d*2.76;p.vz=run*(jump.winner?2.89:-2.62);
     p.x+=p.vx*dt;p.z+=p.vz*dt;
     pivotBody(g,p,p.vx,p.vz,dt,6.2)
   }
 }
 if(elapsed< -1e-8){toss(b,t.t,t.height);return}
 const guard=g.players[t.receiver];
 if(!t.tapped){
   t.tapped=true;
   g.openingTeam=t.winner;g.arrow=1-t.winner;g.possession=t.winner;
   g.flight={jumpBall:true,time:0,duration:outlet,from:t.receiver+4,to:t.receiver,
     x0:0,y0:t.height,z0:0,x:guard.x,y:1.55*guard.data.height/195,z:guard.z};
   g.onEvent('jump',g.players[t.receiver+4].data.name+' 점프볼 · '+guard.data.name+'에게 연결')
 }
 // The game clock starts on the legal tap. The shot clock and eight
 // seconds start when the teammate actually gets control of the ball.
 g.clock-=Math.max(0,t.t-Math.max(before,tapTime));
 const f=g.flight,u=clamp(elapsed/outlet,0,1);
 f.time=Math.max(0,elapsed);
 f.x=guard.x+.39*guard.fx;f.z=guard.z+.39*guard.fz;
 b.x=f.x*u;b.z=f.z*u;
 b.y=t.height+(f.y-t.height)*u+4.905*elapsed*(outlet-elapsed);
 if(elapsed<outlet-1e-8)return;
 for(const p of [g.players[4],g.players[9]]){
   p.action='run';p.anim=p.duration=p.apex=p.jump=0;p.style='';p.tip=null
 }
 g.tip=null;
 g._possession(t.winner);
 g.side=1;
 g._receive(t.receiver);
 if(g.manual&&!t.winner)g.selected=t.receiver
}

// Period restarts use the regular inbound, windup and receiving code. Keep
// the thrower outside the end line and the receiver inside the backcourt.
export function baselineStart(g,team){
 g.cheer=null;g.periodStart=g.time;g.periodTeam=team;
 g._possession(team);
 g.restartClock=true;g.serving=true;
 const d=direction(team),s=g.side;
 const offense=[[-10.6,2.22],[-5.73,-4.84],[-3.86,5.32],[-1.75,-2.59],[-14.28,.43]];
 const defense=[[1.85,1.81],[2.67,-4.13],[3.59,4.38],[5.33,-1.94],[7.31,.82]];
 for(const p of g.players){
   const attack=p.team===team,[x,z]=(attack?offense:defense)[p.slot];
   const serve=attack&&p.slot===4,guard=attack&&p.slot===0;
   setSpot(p,d*x,s*z,serve?3.68*d:guard?-3.68*d:attack?d:-d,serve?1.79*s:guard?-1.79*s:-.21*z*s);
   p.inboundReturn=serve;
   p.action=serve?'catch':attack?'idle':'defend'
 }
 const passer=team*5+4,p=g.players[passer];
 const x=p.x+p.fx*.36,y=1.5*p.data.height/195,z=p.z+p.fz*.36;
 Object.assign(g.ball,{x,y,z,owner:-1});
 g._fly('inbound',x,y,z,.55,0,{passer,periodStart:true,fromGoal:false,side:s})
}
