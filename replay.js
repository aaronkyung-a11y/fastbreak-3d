// Match-only recording. Immutable pose samples include the actual players,
// ball and flight from the play, never a second run of the simulation.
const before=4.9,after=.86,limit=6;
const poseChannels=['x','z','vx','vz','fx','fz','jump','contact','impact','boxout',
 'rebound','brake','cut','pushX','pushZ','arm','reach','energy','turnRate'];
const tau=2*Math.PI;
const phaseStep=(a,b)=>b-a+(b<a-Math.PI?tau:b>a+Math.PI?-tau:0);
const lerp=(a,b,t)=>a+(b-a)*t;

// Record the exact simulation tick when a throw leaves the hand, a
// receiver takes control, or the ball strikes the floor. A 30 Hz sample
// alone can miss that tick entirely, especially on a slow-motion replay.
function contactEdge(a,b){
 if(a.phase!==b.phase||a.ball.owner!==b.ball.owner||a.ball.bounces!==b.ball.bounces||
    a.windup?.kind!==b.windup?.kind||a.flight?.ready!==b.flight?.ready||
    a.flight?.winner!==b.flight?.winner||a.whistle?.stage!==b.whistle?.stage)return true;
 const i=b.ball.owner,p=a.players[i],q=b.players[i];
 return !!q&&(p?.action!==q.action||p.move!==q.move||p.hand!==q.hand)
}
function nearGrip(g){
 const p=g.players[g.ball.owner],f=g.flight;
 return !!(g.windup||p&&(p.move||p.action==='catch'||g.ball.y>.83)||
    f&&(f.time<.105||f.duration-f.time<.22)||
    g.whistle?.stage==='release')
}
// Join the two halves of a floor bounce at its actual contact time,
// instead of drawing a chord above the floor. A caught ball can have a
// dribble timer too, so only use that phase while a bounce is in progress.
function bounceTime(a,b){
 const from=a.ball,to=b.ball;
 if(Math.max(from.y,to.y)>.55)return -1;
 if(a.phase==='pass'&&b.phase==='pass'&&a.flight?.style==='bounce'&&!a.flight.intercepted){
   const first=a.flight,last=b.flight;
   if(last.time>first.time)return (.525*first.duration-first.time)/(last.time-first.time)
 }
 const p=a.players[from.owner],q=b.players[to.owner];
 if(p&&q&&from.owner===to.owner&&!a.windup&&!b.windup){
   if(p.move&&p.move===q.move&&q.moveT>p.moveT)return (.5-p.moveT)/(q.moveT-p.moveT);
   if(!p.move&&!q.move&&p.action==='dribble'&&q.action==='dribble'){
     const step=phaseStep(p.beat,q.beat);
     if(step>0)return ((1.5*Math.PI-p.beat%Math.PI)%Math.PI)/step
   }
 }
 if(to.bounces>from.bounces){
   const up=Math.max(0,to.y-.125),down=Math.max(0,from.y-.125);
   return down/(up+down||1)
 }
 return -1
}
function ballPose(a,b,u,f){
 const p=a.ball,q=b.ball,ball={...f.ball};
 if(u===0||u===1)return ball;
 ball.x=lerp(p.x,q.x,u);ball.z=lerp(p.z,q.z,u);ball.y=lerp(p.y,q.y,u);
 const hit=bounceTime(a,b);
 if(hit>0&&hit<1){
   const floor=.125;
   ball.y=u<hit?lerp(p.y,floor,u/hit):lerp(floor,q.y,(u-hit)/(1-hit));
   if(u>=hit&&q.bounces>p.bounces)ball.bounces=q.bounces
 }
 // Spin represents an orientation, not four independent distances.
 // Align opposite quaternion signs before normalizing the short arc.
 if(Number.isFinite(p.spinW)&&Number.isFinite(q.spinW)){
   const dot=p.spinX*q.spinX+p.spinY*q.spinY+p.spinZ*q.spinZ+p.spinW*q.spinW;
   const v=dot<0?-u:u,w=1-u;
   const x=p.spinX*w+q.spinX*v,y=p.spinY*w+q.spinY*v,z=p.spinZ*w+q.spinZ*v,t=p.spinW*w+q.spinW*v;
   const scale=1/(Math.hypot(x,y,z,t)||1);
   ball.spinX=x*scale;ball.spinY=y*scale;ball.spinZ=z*scale;ball.spinW=t*scale
 }
 return ball
}
function whistleFrame(w){
 if(!w)return null;
 // Copy only the fields needed to direct a replay. The officiating engine
 // keeps mutable targets and assignments that belong to the live match.
 const {kind,stage,t,elapsed,from,team,passer,receiver,shooter,shooterId,attempt,total,violation}=w;
 return {kind,stage,t,elapsed,from,team,passer,receiver,shooter,shooterId,attempt,total,violation}
}
// Store only pose and camera channels at the higher contact sampling
// rate. AI paths, turn plans and move origins never enter the replay.
function actorFrame(p){
 return {
   data:p.data,team:p.team,slot:p.slot,practiceHidden:p.practiceHidden,
   x:p.x,z:p.z,vx:p.vx,vz:p.vz,fx:p.fx,fz:p.fz,turnRate:p.turnRate,tip:p.tip&&{...p.tip},
   action:p.action,anim:p.anim,duration:p.duration,jump:p.jump,energy:p.energy,
   beat:p.beat,hand:p.hand,move:p.move,moveT:p.moveT,moveFrom:p.moveFrom,
   style:p.style,finish:p.finish,shotForm:p.shotForm,hang:p.hang,releaseAge:p.releaseAge,releasePlan:p.releasePlan,reaction:p.reaction,
   freeThrow:p.freeThrow,reach:p.reach,mark:p.mark,arm:p.arm,catchBlend:p.catchBlend,
   contact:p.contact,impact:p.impact,boxout:p.boxout,rebound:p.rebound,
   brake:p.brake,cut:p.cut,pushX:p.pushX,pushZ:p.pushZ,secureUntil:p.secureUntil
 }
}
function snapshot(g){
 return {
   time:g.time,periodStart:g.periodStart,periodTeam:g.periodTeam,tip:g.tip&&{...g.tip},phase:g.phase,quarter:g.quarter,clock:g.clock,shotClock:g.shotClock,
   trip:g.trip,possession:g.possession,score:g.score.slice(),half:g.half,selected:g.selected,
   whistle:whistleFrame(g.whistle),cheer:g.cheer,
   ball:{...g.ball},flight:g.flight&&{...g.flight},windup:g.windup&&{...g.windup},
   players:g.players.map(actorFrame),manual:false,replay:true
 }
}
function trim(frames,now){
 while(frames.length>1&&now-frames[1].time>before)frames.shift()
}
// A result clip belongs to one possession. In particular, a putback
// must not begin with the basket/blocked attempt that preceded the rebound.
function playWindow(frames,trip){
 const first=frames.findIndex(f=>f.trip===trip&&f.phase!=='inbound');
 return frames.slice(first<0?Math.max(0,frames.length-2):Math.min(first,Math.max(0,frames.length-2)))
}
// Manual review needs the action that led to a fresh rebound or steal,
// even if the user hit Replay on the very first frame of possession.
// An inbound after a make is a hard cut: never open on the old basket.
function recentWindow(frames,trip){
 const start=frames.findIndex(s=>s.trip===trip);
 if(start<=0)return frames.slice();
 const prior=frames[start-1];
 if(frames[start].phase==='inbound'||prior.phase==='drop'||prior.whistle)
   return frames.slice(start);
 const lead=frames.findIndex(s=>s.trip===prior.trip&&s.phase!=='inbound');
 return frames.slice(lead<0?start:lead)
}
function finishesClip(c,g){
 if(g.quarter!==c.quarter||g.time>c.at+after)return false;
 if(g.score[0]!==c.score[0]||g.score[1]!==c.score[1])return false;
 if(c.type==='score')return g.trip===c.trip&&
   (g.phase==='drop'||g.whistle?.stage==='dead')||
   g.trip===c.trip+1&&g.phase==='inbound'&&g.flight?.fromGoal;
 if(c.type==='miss')return g.trip===c.trip&&g.phase==='rebound';
 return g.trip===c.trip&&g.phase!=='shot'
}
export class ReplayTape{
 constructor(){this.reset()}
 reset(){this.recent=[];this.clips=[];this.pending=null;this.quarter=0}
 mark(type,text,g,meta){
   if(type!=='score'&&type!=='steal'&&!(type==='miss'&&text.includes('블록')))return;
   const trip=g.trip;
   this.pending={type,meta,title:text,quarter:g.quarter,trip,at:g.time,clock:g.clock,score:g.score.slice()}
 }
 record(g,force=false){
   if(this.quarter!==g.quarter){
     this.quarter=g.quarter;this.recent.length=0;
     if(this.pending?.quarter!==g.quarter)this.pending=null
   }
   const prev=this.recent.at(-1);
   if(prev&&prev.time===g.time&&!this.pending)return;
   if(!force&&!this.pending&&prev&&!contactEdge(prev,g)){
     // Preserve finger contact and hand changes at up to 60 Hz. Keep the
     // usual lower rate for open flight and dead-ball positioning.
     if(g.time-prev.time<(nearGrip(g)?1/60:1/30)-.0001)return
   }
   const frame=snapshot(g);
   this.recent.push(frame);trim(this.recent,g.time);
   const latest=this.clips[0];
   if(!this.pending){
     if(latest&&finishesClip(latest,g))latest.frames.push(frame);
     return
   }
   // A steal is signalled immediately after control changes. Its windup
   // belongs to the dispossessed team, unlike the frame of the steal itself.
   const trip=this.pending.type==='steal'?prev?.trip:g.trip;
   const clip={...this.pending,frames:playWindow(this.recent,trip)};
   this.pending=null;
   this.clips.unshift(clip);
   if(this.clips.length>limit)this.clips.pop();
   return clip
 }
 // Keep the step length chosen by the physics engine even at 4x speed.
 advance(g,dt,input,pose=null){
   const n=dt>.017?Math.ceil(dt*60):1;
   let added=false;
   if(!this.recent.length||this.quarter!==g.quarter)this.record(g,true);
   // In fast-forward, solve the intervening arm and foot plants even
   // when the screen refreshes less often than the simulation.
   let posed=g.time;
   for(let i=0;i<n&&g.active;i++){
     const last=this.recent.at(-1);
     g.step(dt/n,input);
     if(this.record(g,!g.active))added=true;
     if(pose&&i<n-1&&g.active&&g.time>posed&&
       (g.time-posed>=.022||last&&contactEdge(last,g))){
       pose(g,g.time-posed);posed=g.time
     }
   }
   this.poseTime=posed;
   return added
 }
 list(g){
   this.record(g,true);
   const items=this.clips.filter(c=>c.frames.length>1);
   const last=items[0];
   // Prefer the actual play up to the instant Replay was pressed. When
   // still preparing the throw-in for this basket, use its complete clip.
   const present=last&&last.quarter===g.quarter&&(
     last.frames.at(-1).time===g.time||last.type==='score'&&last.trip+1===g.trip&&
     g.phase==='inbound'&&g.flight?.fromGoal&&last.score.every((v,i)=>v===g.score[i]));
   if(!present){
     const frames=recentWindow(this.recent,g.trip);
     if(frames.length<2)return [];
     items.unshift({frames,title:'직전 플레이',type:'live',quarter:g.quarter,trip:g.trip,
       at:g.time,clock:g.clock,score:g.score.slice()})
   }
   return items
 }
}

export class Playhead{
 constructor(clips){
   this.clips=clips;
   this.mode=3;this.rate=.5;
   this.jump(0)
 }
 jump(index){
   this.index=(index+this.clips.length)%this.clips.length;
   this.item=this.clips[this.index];
   this.frames=this.item.frames;
   this.start=this.frames[0].time;
   this.duration=this.frames.at(-1).time-this.start;
   this.seek(0);this.running=true
 }
 seek(seconds){
   this.elapsed=Math.min(this.duration,Math.max(0,seconds));
   this.refresh=true;this.state=null;
 }
 toggle(){
   if(this.elapsed>=this.duration)this.seek(0);
   this.running=!this.running
 }
 // Interpolate between samples on the rendering clock. Do not interpolate
 // identities, statistics, possession, or the switch to a new animation.
 read(dt=0,pose=null){
   const previous=this.start+this.elapsed;
   this.poseTime=previous;
   if(this.running)this.elapsed=Math.min(this.duration,this.elapsed+Math.max(0,dt)*this.rate);
   if(this.elapsed>=this.duration)this.running=false;
   const t=this.start+this.elapsed,src=this.frames;
   let lo=0,hi=src.length-1;
   while(hi-lo>1){
     const m=(lo+hi)>>1;
     if(src[m].time<=t)lo=m;else hi=m
   }
   // Rehearse skipped contact poses in order before drawing the final
   // frame. Seeking already primes the rig from its recorded history.
   if(pose&&this.state&&t>previous){
     let first=lo;
     while(first>0&&src[first-1].time>previous+1e-7)first--;
     for(let j=first;j<=lo;j++){
       const sample=src[j],step=sample.time-this.poseTime;
       if(step>1e-7&&sample.time<t-1e-7&&(step>=.022||t-this.poseTime>.034||j>0&&contactEdge(src[j-1],sample))){
         pose(sample,step);this.poseTime=sample.time
       }
     }
   }
   const a=src[lo],b=src[hi],u=Math.min(1,Math.max(0,(t-a.time)/(b.time-a.time||1)));
   const f=u>=.99999?b:a;
   const out=this.state??={};
   const actors=out.players||[];
   Object.assign(out,f);
   out.players=actors;out.time=t;
   const blend=(p,q,key)=>lerp(p[key],q[key],u);
   out.clock=blend(a,b,'clock');
   if(b.shotClock<=a.shotClock&&b.shotClock>=a.shotClock-(b.time-a.time)-1e-6)
     out.shotClock=blend(a,b,'shotClock');
   out.ball=ballPose(a,b,u,f);
   for(let i=0;i<f.players.length;i++){
     const p=a.players[i],q=b.players[i],r=actors[i]={...f.players[i]};
     if(p.data.id!==q.data.id)continue;
     if(f===a&&p.tip&&q.tip)r.tip={...p.tip,t:lerp(p.tip.t,q.tip.t,u)};
     for(const k of poseChannels){
       if(Number.isFinite(p[k])&&Number.isFinite(q[k]))r[k]=blend(p,q,k)
     }
     if(f===a){
       const same=p.action===q.action&&p.move===q.move&&p.style===q.style;
       // A player's incoming catch and secured catch can share a name
       // while the timer restarts. Never run the previous pose backwards.
       if(same&&p.duration===q.duration&&q.anim<=p.anim)r.anim=blend(p,q,'anim');
       else if(p.anim>0)r.anim=Math.max(0,p.anim-(t-a.time));
       if(same&&p.move&&q.moveT>=p.moveT){
         r.moveT=blend(p,q,'moveT');
         if(p.moveT<.5&&r.moveT>=.5)r.hand=q.hand
       }
       if(same&&p.action==='catch'&&q.catchBlend>=p.catchBlend&&a.ball.owner===b.ball.owner)
         r.catchBlend=blend(p,q,'catchBlend');
       if(same&&a.ball.owner===i&&b.ball.owner===i&&Number.isFinite(p.beat)&&Number.isFinite(q.beat))
         r.beat=(p.beat+phaseStep(p.beat,q.beat)*u+tau)%tau;
       if(q.mark<=p.mark)r.mark=blend(p,q,'mark')
     }
     // Blend the heading along its short arc. Keep the turn speed
     // continuous even when an athlete changes his facing across ±π.
     const turn=Math.atan2(p.fx*q.fz-p.fz*q.fx,p.fx*q.fx+p.fz*q.fz)*u;
     const cs=Math.cos(turn),sn=Math.sin(turn),norm=Math.hypot(p.fx,p.fz);
     if(norm>.01){r.fx=(p.fx*cs-p.fz*sn)/norm;r.fz=(p.fz*cs+p.fx*sn)/norm}
   }
   if(f.whistle){
     const p=a.whistle,q=b.whistle;
     out.whistle={...f.whistle};
     if(p&&q&&p.stage===q.stage&&p.attempt===q.attempt&&p.from===q.from&&q.t>=p.t)
       out.whistle.t=blend(p,q,'t')
   }
   for(const k of ['windup','flight']){
     if(!f[k])continue;
     out[k]={...f[k]};
     if(a.phase===b.phase&&a[k]&&b[k]&&b[k].time>=a[k].time)
       out[k].time=blend(a[k],b[k],'time');
     else if(f===a&&a[k]){
       const end=k==='windup'?a[k].delay:a[k].duration;
       if(end>a[k].time)out[k].time=Math.min(end,a[k].time+t-a.time)
     }
   }
   this.refresh=false;
   return out
 }
}
