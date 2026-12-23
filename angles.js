// Broadcast cameras on the recorded court. Freeze the chosen sideline
// for the entire shot, even when the ball crosses the centre of the key.
import {Vector3,MathUtils} from './three.module.js';
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const ease=x=>(x=clamp(x),x*x*(3-2*x));
const blend=(a,b,u)=>a+(b-a)*u;
const up=new Vector3(0,1,0),dir=new Vector3(),right=new Vector3(),vertical=new Vector3(),point=new Vector3();
function chooseSide(c,hero,d,mode){
 let side=1,lowest=1e6;
 for(const sign of [1,-1]){
   let cost=0;
   for(let i=c.frames.length-1;i>=0;i-=6){
     const f=c.frames[i];
     if(f.time<c.at-2.45)break;
     const p=f.players.find(v=>v.data.id===hero);
     if(!p)continue;
     const dx=mode===5?d*16.8-p.x:mode===6?-d*2.73:-d*4.41;
     const dz=mode===5?sign*3.9-p.z:sign*5.9;
     const r=Math.max(.01,Math.hypot(dx,dz));
     for(const a of f.players){
       const x=a.x-p.x,z=a.z-p.z,depth=(dx*x+dz*z)/r;
       if(depth<.12||depth>r-1.78)continue;
       cost+=Math.max(0,.63-Math.abs(dz*x-dx*z)/r)*(1.2-depth*.064)
     }
   }
   if(cost<lowest){lowest=cost;side=sign}
 }
 return side
}
// A clip remembers which end was attacked, even after control changes
// on the throw-in. The optical path depends on clip time, not render FPS.
const cues=new WeakMap();
function attempt(c){
 let q=cues.get(c);
 if(!q){
   const shot=c.frames.findLast(s=>s.time<=c.at&&(s.trip===c.trip||c.type==='live'&&c.at-s.time<1.35)&&s.flight&&
     (s.phase==='shot'||s.phase==='free'&&s.flight.style==='free'));
   const hit=c.type==='score'||c.type==='miss';
   const d=(shot?.possession??c.meta?.team??c.frames.at(-1).possession)?-1:1;
   const release=shot?shot.time-shot.flight.time:c.at-.25;
   const impact=hit?c.at:release+(shot?.flight.duration||0);
   const nearHoop=shot&&Math.hypot(shot.ball.x-d*12.425,shot.ball.z)<3.15;
   q={shot,d,impact,release,board:!!shot&&(!shot.flight.blocked||nearHoop)&&c.type!=='steal',
     hero:c.meta?.id||shot?.flight.id};
   cues.set(c,q)
 }
 return q
}
function glassMix(q,t){
 if(!q.board)return 0;
 // Reveal the hoop early on drives and shortly before arrival on long
 // shots. Hold through the rebound or the ball passing through the net.
 const left=q.impact-t;
 return ease((.84-left)/.53)*ease((left+1.35)/.49)
}
const corner=new Vector3();
function includePoint(eye,x,y,z,r,ar,top=.77,bottom=.82){
 corner.set(x,y,z).sub(eye);
 const depth=Math.max(.18,corner.dot(dir)-r),v=corner.dot(vertical);
 return Math.max((Math.abs(corner.dot(right))+r)/(ar*.864),
   (v+r)/top,(r-v)/bottom)/depth
}
// Solve against the four corners of the actual board and the ball, not
// just the centre of the rim. Use the same bounds in all six replay views.
export function replayFraming(lens,g,mode,ar,tangent){
 const c=g.angleClip;
 if(!c)return tangent;
 const q=attempt(c),mix=glassMix(q,g.time);
 const {eye,look}=lens,d=q.d,b=g.ball;
 if(!mix)return tangent;
 if(mode===3){
   // The regular camera normally follows the next ball owner. Ease the
   // replay toward the hoop instead until the net has finished reacting.
   const bias=.58*mix;
   eye.x=blend(eye.x,Math.min(eye.x*d,10.12)*d,mix);
   look.x=blend(look.x,d*12.36,bias);
   look.y=blend(look.y,2.57,bias);
   look.z=blend(look.z,0,bias)
 }
 dir.subVectors(look,eye).normalize();
 right.crossVectors(dir,up).normalize();vertical.crossVectors(right,dir);
 let target=tangent;
 const top=ar>1.55?.68:.76;
 for(const y of [2.86,4.005])for(const z of [-.947,.947])
   target=Math.max(target,includePoint(eye,d*12.82,y,z,.04,ar,top));
 // Keep the timer below the replay badge on tall screens. The fallback
 // renderer raises the timer above the *higher* corner on a tilted rail.
 if(d*eye.x<12.72){
   corner.set(d*12.92,4.36,0).sub(eye);
   const depth=Math.max(.25,corner.dot(dir));
   const limit=ar<1?.81:ar<1.55?.836:.91;
   let upper=(corner.dot(vertical)+.304)/depth;
   for(const z of [-.93,.93]){
     corner.set(d*12.82,3.965,z).sub(eye);
     upper=Math.max(upper,corner.dot(vertical)/Math.max(.25,corner.dot(dir))+.646/depth)
   }
   target=Math.max(target,upper/limit)
 }
 const rim=includePoint(eye,d*12.425,2.851,0,.358,ar);
 return Math.max(blend(tangent,Math.max(target,rim),mix),
    includePoint(eye,b.x,b.y,b.z,.175,ar,.76,.82))
}
// Sample both sides of the current pose so the lens does not bob on
// every dribble or kick backwards at the exact moment the ball hits iron.
function steadyTarget(c,now,b){
 let x=0,y=0,z=0,n=0;
 const src=c.frames;
 let lo=0,hi=src.length;
 while(lo<hi){
   const i=(lo+hi)>>1;
   if(src[i].time<now-.135)lo=i+1;else hi=i
 }
 for(let i=lo;i<src.length;i++){
   const f=src[i],t=f.time-now;
   if(t>.168)break;
   const w=(1-((t-.016)/.152)**2)**2*(src[i+1]?.time-f.time||1/60);
   const a=f.ball;
   x+=a.x*w;y+=Math.max(1.17,a.y)*w;z+=a.z*w;n+=w
 }
 return n?{x:x/n,y:y/n,z:z/n}:b
}
// Both the last frame of player introductions and the first live frame
// come from this crane. Fit the two endlines, all four corners and the
// far clock independently so rotating a phone never loses half the court.
const crane=new Vector3(),centre=new Vector3(),liveEye=new Vector3(),liveLook=new Vector3();
function align(eye,look){
 dir.subVectors(look,eye).normalize();
 right.crossVectors(dir,up).normalize();
 vertical.crossVectors(right,dir)
}
function fullFloor(ar,d){
 const high=ease((1.86-ar)/1.27);
 const depth=22.8+1.9*high,h=10.8+13.6*high;
 const near=Math.atan2(h,depth-14.55),far=Math.atan2(h-4.74,depth+12.82);
 const pitch=blend(far,near,.41);
 crane.set(-d*depth,h,0);
 centre.set((h/Math.tan(pitch)-depth)*d,0,0);
 align(crane,centre);
 let tangent=includePoint(crane,d*12.82,4.73,0,.12,ar,.58);
 for(const x of [-14.6,14.6])for(const z of [-7.71,7.71])
   tangent=Math.max(tangent,includePoint(crane,x,0,z,.12,ar,.61,.83));
 return tangent
}
// Ease out of the introductions while preserving the actual final
// formation. No change of game clock or player positions at the cut.
function revealFloor(lens,g,ar,tangent){
 const u=ease((g.time-1.22)/3.31);
 if(!u)return tangent;
 const target=fullFloor(ar,1);
 lens.eye.lerp(crane,u);lens.look.lerp(centre,u);
 align(lens.eye,lens.look);
 const p=g.players[0];
 return Math.max(blend(tangent,target,u),
    includePoint(lens.eye,p.x,p.data.height*.01-.16,p.z,.13,ar,.76,.81))
}
// Continue the live camera's springs behind the opening shot. Hand the
// play back to that moving camera, not to a static pose sampled at the tap.
export function launchFraming(lens,g,ar,tangent){
 const t=g.time-g.periodStart,tip=g.quarter===1;
 if(!Number.isFinite(t)||t<0||t>=(tip?3.86:2.46))return tangent;
 const {eye,look}=lens,b=g.ball;
 liveEye.copy(eye);liveLook.copy(look);
 const team=g.periodTeam??g.possession;
 let start=fullFloor(ar,tip||!team?1:-1);
 const release=tip?ease((t-2.07)/1.79):ease((t-.34)/2.12);
 if(tip){
   const move=ease((t-.16)/1.24);
   const follow=ease((t-1.84)/.56);
   const receiver=g.players[b.owner];
   const grip=receiver?ease((t-2.58)/.17):0;
   const x=follow*.9*blend(b.x,receiver?.x??b.x,grip);
   const z=follow*.85*blend(b.z,receiver?.z??b.z,grip);
   const y=1.86-.53*ease((t-2.11)/.51);
   // A slightly off-centre sideline angle keeps both upstretched hands
   // distinct against the ball and the official behind the two jumpers.
   crane.lerp(point.set(x-.96+follow*.51,3.49-.35*follow,z+7.43),move);
   centre.lerp(point.set(x,y,z),move);
   start=blend(start,Math.max(.322,.177/ar),move)
 }
 eye.lerpVectors(crane,liveEye,release);look.lerpVectors(centre,liveLook,release);
 if(!tip){
   // Some user-selected cameras face the opposite end. A straight line
   // between those eyes passes directly overhead, flipping the floor by
   // half a turn in one frame. Orbit the ball along the near sideline.
   const dx=liveEye.x-liveLook.x,dz=liveEye.z-liveLook.z;
   const yaw=blend(team?Math.PI/2:-Math.PI/2,Math.atan2(dx,dz),release);
   const range=blend(Math.abs(crane.x-centre.x),Math.hypot(dx,dz),release);
   eye.x=look.x+Math.sin(yaw)*range;
   eye.z=look.z+Math.cos(yaw)*range
 }
 align(eye,look);
 const body=tip&&t<=2.02;
 let fit=includePoint(eye,b.x,b.y,b.z,.16,ar,.598,.82);
 if(body){
   for(const p of [g.players[4],g.players[9]]){
     fit=Math.max(fit,includePoint(eye,p.x,p.jump,p.z,.15,ar,.68,.87),
       includePoint(eye,p.x,p.jump+p.data.height*.01,p.z,.16,ar,.64,.87))
   }
 }
 if(!tip&&t<1.35){
   // Allow for a passer standing just outside the baseline, including
   // the feet. Release that constraint once the pass is safely away.
   const passer=g.players[g.flight?.passer];
   if(passer){
     const foot=includePoint(eye,passer.x,0,passer.z,.14,ar,.65,.87);
     fit=Math.max(fit,foot*(1-ease((t-.58)/.65)))
   }
 }
 const span=blend(start,tangent,release);
 return blend(Math.max(span,fit),span,ease((release-.81)/.19))
}
export function frameInsert(lens,camera,g,mode,ar,c){
 const {eye,look}=lens;
 let tangent;
 if(g.opening){
   const p=g.players[0],t=g.time,s=ease((t-.67)/3.51),w=Math.min(1,ar/1.35);
   const yaw=(-.47+.68*ease(t/4.64)),dist=3.55+s*(2.2+1.41*w);
   const height=p.data.height*.01;
   look.set(p.x+.14*(1-s),height-.582-s*.688,p.z-.42*s);
   eye.set(look.x+dist*Math.sin(yaw),1.11+.56*s,look.z+dist*Math.cos(yaw));
   const open=Math.min(5.52,Math.max(2.33,3.42/ar));
   tangent=(.857+(open-.857)*s)/eye.distanceTo(look);
   if(g.entry)tangent=revealFloor(lens,g,ar,tangent)
 }else if(g.huddle){
   const time=g.huddle.elapsed,push=ease(time/3.4),yaw=-.47+.153*push+.022*Math.sin(time*.61);
   look.set(g.huddle.team?6.25:-6.25,1.13+.18*push,-7.32-.55*push);
   const dist=7.86-.52*push;
   eye.set(look.x+Math.sin(yaw)*dist,4.68+push*.71,look.z+Math.cos(yaw)*dist);
   tangent=Math.max(1.97-.58*push,(2.84-.68*push)/ar)/eye.distanceTo(look)
 }else{
   let plan=lens.insert;
   if(!plan||plan.c!==c||plan.mode!==mode){
     const q=attempt(c);
     plan=lens.insert={c,mode,...q,side:chooseSide(c,q.hero,q.d,mode)}
   }
   const {hero,d,side,release}=plan,b=g.ball;
   const p=g.players.find(a=>a.data.id===hero)||g.players[b.owner]||g.players[g.selected];
   const focus=!!hero&&c.type!=='steal';
   const lead=focus?ease((g.time-release+1.52)/.79):0;
   const fly=c.meta?.kind==='block'?0:ease((g.time-release+.02)/Math.max(.43,.78*(plan.impact-release)));
   const follow=lead*(1-fly);
   const shoulder=1.18*p.data.height/195+p.jump;
   const track=steadyTarget(c,g.time,b);
   const gap=Math.hypot(p.x-track.x,p.z-track.z);
   const weight=focus?follow*blend(.19,.64,ease((3-gap)/1.9)):0;
   const mix=glassMix(plan,g.time);
   const x=blend(blend(track.x,p.x,weight),d*12.405,.54*mix);
   const z=blend(track.z,p.z,weight)*(1-.57*mix);
   const fall=ease((g.time-plan.impact+.13)/.62);
   const lift=blend(blend(clamp(track.y,1.19,4.28),shoulder,weight),2.67-.53*fall,.72*mix);
   const t=ease((g.time-release+1.1)/2.35);
   const offset=mode===5?.5:mode===6?.57:.46;
   look.set(x,lift-.05,z);
   if(mode===5){
     eye.set(d*16.8,4.03+.65*t,side*(4.53-.54*t));
   }else if(mode===6){
     // A low, front three-quarter angle keeps the plane from collapsing
     // to a thin edge when a dunk carries the shooter under the basket.
     eye.set(d*Math.min(10.14,x*d-1.96-.71*t),.61+.23*t,z+side*6.25)
   }else{
     eye.set(d*Math.min(9.04,x*d-4.08-.42*t),1.59+1.23*t,z+side*(4.55+.69*t))
   }
   const range=eye.distanceTo(look);
   dir.subVectors(look,eye).normalize();
   right.crossVectors(dir,up).normalize();vertical.crossVectors(right,dir);
   // Fit the ball in both dimensions of portrait screens; policy changes
   // with the shot so the rack camera can follow a deep three to the rim.
   tangent=Math.max(offset*2.15+follow*.28+.21*(1-lead),.91/ar)/range;
   function fit(x,y,z,size,w=1){
     point.set(x,y,z).sub(look);
     const reach=Math.max(.1,range+point.dot(dir)-size);
     const extent=Math.max((Math.abs(point.dot(vertical))+size)/.78,(Math.abs(point.dot(right))+size)/(ar*.86));
     tangent=Math.max(tangent,extent*w/reach)
   }
   fit(b.x,b.y,b.z,.22);
   const body=follow*(.72+.28*ease((3.2-gap)/1.6));
   if(body>.01){
     fit(p.x,p.jump+.25,p.z,.3,body);
     fit(p.x,p.jump+1.91*p.data.height/195,p.z,.24,body)
   }
   tangent=replayFraming(lens,g,mode,ar,tangent);
 }
 camera.position.copy(eye);camera.lookAt(look);
 camera.aspect=ar;camera.fov=MathUtils.radToDeg(2*Math.atan(tangent));
 camera.updateProjectionMatrix();camera.updateMatrixWorld();
 camera.userData.ghost=eye.x< -12.72&&!g.entry;camera.userData.behindGlass=eye.x>12.72;
 lens.kind=4;lens.game=g;lens.t=g.time;lens.q=g.quarter;lens.closing=null
}
