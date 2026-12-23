// Only observe adjudicated events. Presentation never rerolls a play.
const clamp=x=>Math.max(0,Math.min(1,x));
const ease=x=>(x=clamp(x),x*x*(3-2*x));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const gesture=(p,kind,at,life,extra)=>{if(p)p.reaction={kind,at,life,...extra}};
const slam=style=>['dunk','twohand','alley'].includes(style);
export function signal(g,type,text,history=[]){
 if(g.training||g.replay)return;
 const actors=g.players,now=g.time,who=id=>actors.find(p=>p.data.id===id);
 if(type==='foul'){
   gesture(who(g.whistle?.offenderId),'appeal',now+.06,1.62);
   return
 }
 const miss=type==='miss',basket=type==='score',block=miss&&text.includes('블록');
 if(!miss&&!basket&&type!=='free')return;
 // On a miss the engine has already replaced the shot by the rebound.
 const shot=miss?history.findLast(s=>s.phase==='shot'&&s.quarter===g.quarter&&now-s.time<.15)?.flight:g.flight;
 if(miss&&!block){
   if(!g.whistle&&shot)gesture(who(shot.id),'miss',now+.095,.88);
   return
 }
 const athlete=block?actors.find(p=>p.data.name===shot?.blocker)||actors.find(p=>text.startsWith(p.data.name+' ')):
    who(shot?.id);
 const team=athlete?.team??(block?1-g.possession:g.possession);
 const id=athlete?.data.id||shot?.id;
 const points=block?0:shot?.points||1;
 const margin=g.score[team]-g.score[1-team];
 const lead=margin>0&&margin<points,close=g.quarter>=4&&g.clock<=16&&Math.abs(margin)<=3;
 if(!block){
   const old=g.momentum;
   g.momentum={team,id,points:points+(old?.team===team?old.points:0),personal:points+(old?.id===id?old.personal:0)};
 }
 if(!basket&&!block)return;
 const dunk=slam(shot?.style)||shot?.finish==='dunk',three=points===3;
 const swing=lead||margin===0;
 const rank=block?5:shot?.style==='alley'||close||lead&&three?6:dunk?5:swing&&three||shot?.style==='double'||shot?.style==='reverse'?4:
   three||swing||g.score[0]+g.score[1]===points?3:0;
 const kind=block?'block':dunk?'dunk':three?'three':'score';
 g.cheer={start:now,kind,team,rank};
 if(block)gesture(athlete,'pump',now+.24,.83);
 else{
   gesture(athlete,dunk||lead&&!three?'chest':'pump',now+(dunk?.39:.1),dunk?1.36:1.16);
   if(shot?.assist)gesture(who(shot.assist),'point',now+.17,.95);
   // Teammates meet only when their projected hands are within a real
   // arm span. Don't alter player positions or steers to create the pose.
   if(athlete&&!dunk&&g.phase==='drop'&&!g.whistle&&g.clock>1.4){
     const near=actors.find(p=>{
       if(p.team!==team||p===athlete||p.jump>.01)return false;
       const dist=distance(athlete,p);
       return dist>.73&&dist<1.35&&Math.hypot(p.vx-athlete.vx,p.vz-athlete.vz)<1.6
     });
     if(near){
       gesture(athlete,'five',now+.065,.83,{mate:near.data.id});
       gesture(near,'five',now+.065,.83,{mate:id})
     }
   }
 }
 const st=g.stats[id];
 return {rank,kind,team,id,dunk,lead,style:shot?.style,three,points,
   name:athlete?.data.name||shot?.name,pts:st?.pts,fgm:st?.fgm,fga:st?.fga,blocks:st?.blk,run:block?0:g.momentum?.personal}
}

// A cutaway has exactly one chance: the dead ball caused by that play.
// The film room keeps older clips independently of this short-lived ticket.
export class Highlights{
 constructor(){this.clear()}
 clear(){this.q=0;this.count=0;this.last=-100;this.cancel()}
 cancel(){this.waiting=null}
 consider(g,clip,enabled){
   if(g.quarter!==this.q){this.clear();this.q=g.quarter}
   if(!enabled||!g.active||g.sheet?.timeout||g.clock<1.1)return this.cancel();
   if(clip){
     this.cancel();
     const rank=clip.meta?.rank;
     if(!rank||clip.quarter!==g.quarter||clip.at<=this.last||
       rank<4&&this.count||this.count>=2&&rank<6||
       clip.at-this.last<(rank>=5?12:23))return;
     // A blocked ball is live. Save it for manual review. Do not borrow
     // an unrelated whistle or another team's inbound to replay it.
     if(clip.type!=='score')return;
     this.waiting=clip
   }
   const c=this.waiting;
   if(!c)return;
   const age=g.time-c.at,team=c.meta.team;
   if(age<0||age>.86||g.quarter!==c.quarter||
      c.score.some((n,i)=>n!==g.score[i])||g.cheer?.start!==c.at)return this.cancel();
   const same=g.trip===c.trip&&g.possession===team;
   if(same&&g.phase==='drop'&&g.flight?.id===c.meta.id)return;
   const inbound=g.trip===c.trip+1&&g.possession===1-team&&
     g.phase==='inbound'&&g.flight?.fromGoal;
   const andOne=same&&g.whistle?.stage==='dead'&&g.whistle.total===1&&
     g.whistle.shooterId===c.meta.id;
   if(!inbound&&!andOne)return this.cancel();
   if(age<(andOne?.32:.53))return;
   this.cancel();
   if(c.frames.length<5||!c.frames.some(f=>f.phase==='shot'&&f.trip===c.trip&&f.flight?.id===c.meta.id))return;
   this.last=g.time;this.count++;
   return c
 }
}
export const angles={3:'시네마',5:'골대 뒤',6:'코트 바닥',7:'선수 추적',0:'중계',2:'코트'};
export function nextAngle(mode){return ({3:5,5:6,6:7,7:0,0:2,2:3})[mode]}
export function reelPlan(c){
 const shot=c.frames.findLast(s=>s.time<=c.at&&s.phase==='shot'&&s.trip===c.trip);
 const release=shot?shot.time-shot.flight.time:c.at-.39;
 const impact=c.at;
 const gather=c.frames.find(s=>s.windup?.kind==='shot'&&s.windup.id===shot?.flight.id);
 const approach=c.meta?.style==='alley'?1.36:c.meta?.dunk?1.1:.78;
 const start=Math.max(c.frames[0].time,Math.min(release-approach,(gather?.time??release)-.31));
 const stop=Math.min(c.frames.at(-1).time,c.at+.52);
 const camera=c.meta?.dunk?6:c.meta?.kind==='block'?7:5;
 return {start,stop,release,impact,camera}
}
export function reelSpeed(t,plan){
 const {impact,release}=plan;
 // Stretch the reach and the finish, keep the long flight moving.
 return .76-.37*Math.max(1-ease((Math.abs(t-impact)-.085)/.245),1-ease((Math.abs(t-release)-.048)/.25))
}

// A cut to the baseline, with the clock stopped. The actual substitution
// window stays owned by the scorer's table. The five walk into assigned
// lanes from outside the shot and turn toward the whiteboard.
export function teamTalk(g,settled=false){
 const scene={...g,huddle:{team:g.sheet?.timeoutTeam||0,elapsed:settled?2.85:0},replay:true,manual:false,
   phase:'dead',whistle:null,flight:null,windup:null,cheer:null,
   ball:{...g.ball,owner:-1,practiceHidden:true,x:g.sheet?.timeoutTeam?6.25:-6.25,y:1.3,z:-8.76},
   players:g.players.map(p=>({...p,action:'run',anim:0,move:'',style:'',finish:'',freeThrow:false,
     jump:0,contact:0,impact:0,reach:0,cut:0,boxout:0,brake:0,mark:0,rebound:0,releaseAge:0,practiceHidden:false,
     reaction:{kind:'listen',at:g.time+(settled?-.5:1.47)+p.slot*.11,life:7200}}))};
 for(let team=0;team<2;team++){
   const five=scene.players.filter(p=>p.team===team).sort((a,b)=>a.x-b.x);
   for(let i=0;i<five.length;i++)five[i].seat=i
 }
 talkFrame(scene,0);
 return scene
}
export function talkFrame(s,dt){
 s.huddle.elapsed+=dt;s.time+=dt;
 for(const p of s.players){
   const i=p.seat,side=(i-2)/2,centre=p.team?6.25:-6.25;
   const length=1.75+(p.slot*3%5)*.18;
   const t=clamp(s.huddle.elapsed/length),walk=(1-t)**2;
   const v=2*(1-t)/length,spread=.79*side,run=2.49+.28*Math.cos(p.data.no);
   p.x=centre+[-1.53,-.9,.115,.91,1.63][i]+spread*walk;
   p.z=[-8.02,-7.37,-7.12,-7.37,-8.02][i]+run*walk;
   p.vx=-v*spread;p.vz=-v*run;
   p.action=t>.93?'dead':'run';
   const angle=Math.atan2(centre-p.x,p.z+8.76);
   p.fx=Math.sin(angle);p.fz=-Math.cos(angle);
 }
}
