import assert from 'node:assert/strict';
import {Game} from '../sim.js';
import {fresh,home,visitors,opponent} from '../league.js';
import {register} from '../table.js';
import {Highlights,signal} from '../telecast.js';
import {ReplayTape,Playhead} from '../replay.js';
import {Broadcast} from '../camera.js';
import {PerspectiveCamera,Vector3} from '../three.module.js';
let seed=7651;
Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const club=fresh(),away=visitors(club),tape=new ReplayTape(),auto=new Highlights();
const g=new Game(home.slice(0,5),away,(type,text)=>{
 const meta=signal(g,type,text,tape.recent);
 tape.mark(type,text,g,meta)
});
register(g,club,away,opponent(club),false);
let seen=0,manual=0,views=0,checks=0,maxXY=0,afterRebound=0;
const baskets=new Set(),camera=new PerspectiveCamera(32,1,.1,135),v=new Vector3();
function fits(x,y,z,limit,description){
 v.set(x,y,z).project(camera);
 maxXY=Math.max(maxXY,Math.abs(v.x),Math.abs(v.y));
 assert(Math.abs(v.z)<1&&Math.abs(v.x)<limit&&Math.abs(v.y)<limit,
  description+' '+v.toArray().join(','))
}
function framing(c){
 const d=c.meta.team?-1:1;
 baskets.add(d);
 const head=new Playhead([c]);
 for(const mode of [3,5,6,7,0,2])for(const ar of [.46,.82,1.87,2.8]){
   const lens=new Broadcast();
   for(const offset of [-.26,-.12,0,.22,.48]){
     if(c.at+offset>c.frames.at(-1).time||c.at+offset<head.start)continue;
     head.seek(c.at-head.start+offset);
     const f=head.read(0);f.angleClip=c;
     lens.frame(camera,f,mode,ar,0,1,true);
     const label=c.title+' mode '+mode+' ar '+ar+' offset '+offset;
     for(const z of [-.947,.947])for(const y of [2.86,4.005])
       fits(12.82*d,y,z,.89,label);
     if(camera.position.x*d<12.72){
       const tile=new Vector3(12.92*d,4.36,0);
       const depth=-tile.clone().applyMatrix4(camera.matrixWorldInverse).z;
       const scale=camera.projectionMatrix.elements[5]/depth;
       let top=tile.project(camera).y+.284*scale;
       for(const z of [-.93,.93])
         top=Math.max(top,v.set(12.82*d,3.965,z).project(camera).y+.624*scale);
       assert(top<(ar<1?.81:.91),label+' timer '+top)
     }
     fits(12.425*d,3.05,0,.93,label);
     fits(f.ball.x,f.ball.y,f.ball.z,.93,label);
     views++
   }
 }
}
function ticket(c){
 const team=c.meta.team,trip=c.trip;
 const now={active:true,quarter:c.quarter,trip,clock:30,time:c.at,score:c.score,
   cheer:{start:c.at},possession:team,phase:'drop',flight:{id:c.meta.id}};
 const inbound={...now,phase:'inbound',time:c.at+.61,trip:trip+1,possession:1-team,flight:{fromGoal:true}};
 const next=()=>{const q=new Highlights();assert.equal(q.consider(now,c,true),undefined);assert.equal(q.waiting,c);return q};
 const clean=next();
 assert.equal(clean.consider(inbound,null,true),c);
 assert.equal(clean.consider(inbound,null,true),undefined);
 const foul={...now,time:c.at+.36,phase:'dead',whistle:{stage:'dead',total:1,shooterId:c.meta.id}};
 assert.equal(next().consider(foul,null,true),c);
 for(const change of [{time:c.at+12.2},{trip:trip+3},{quarter:c.quarter+1},{score:[...c.score].map(x=>x+3)},
   {possession:team},{cheer:{start:c.at+.2}},{phase:'live'},{flight:{fromGoal:false}},
   {sheet:{timeout:true}},{phase:'free'},{...foul,whistle:{...foul.whistle,total:2}}]){
   const q=next();
   assert.equal(q.consider({...inbound,...change},null,true),undefined);
   assert.equal(q.consider(inbound,null,true),undefined);
   checks++
 }
 for(const newer of [{type:'miss',meta:{rank:5}},{type:'score',meta:{rank:0}},{type:'steal'}]){
   const q=next();
   assert.equal(q.consider(inbound,{...c,...newer,at:c.at+.15},true),undefined);
   assert.equal(q.consider(inbound,null,true),undefined);
   checks++
 }
}
let pending;
for(let i=0;i<43000&&!g.finished;i++){
 const old=g.phase;
 const added=tape.advance(g,1/60);
 const newest=tape.clips[0];
 const clip=auto.consider(g,added?newest:null,true);
 if(clip){
   assert.equal(clip,newest);
   assert.equal(clip.type,'score');
   assert.equal(clip.at,g.cheer.start);
   assert.deepEqual(clip.score,g.score);
   assert.equal(clip.quarter,g.quarter);
   assert(g.time-clip.at<=.86);
   assert(g.phase==='inbound'&&g.flight.fromGoal&&g.trip===clip.trip+1||
     g.whistle?.stage==='dead'&&g.whistle.total===1&&g.trip===clip.trip);
   seen++
 }
 if(added&&newest.type==='score'){
   if(newest.meta.rank&&newest.frames.some(f=>f.phase==='shot'&&f.flight?.id===newest.meta.id))ticket(newest);
   pending=newest
 }
 if(pending&&(g.time>=pending.at+.6||g.breakTime||g.finished)){
   framing(pending);pending=null
 }
 const rebound=old==='rebound'&&g.phase==='live';
 if((i%155===0||rebound)&&tape.recent.length>1){
   const list=tape.list(g);
   if(list.length){
     const h=new Playhead(list);
     assert.equal(h.item,list[0]);assert.equal(h.item.quarter,g.quarter);
     if(h.item.type==='live'){
       assert.equal(h.frames.at(-1).time,g.time);
       assert(!h.frames.some(f=>f.phase==='drop'&&f.trip!==g.trip));
       if(rebound){assert(h.frames.some(f=>f.phase==='rebound'));afterRebound++}
       manual++
     }
     if(list.length>1){h.jump(1);assert.equal(h.item,list[1])}
   }
 }
 if(g.sheet.timeout)g.sheet.timeout=false;
 if(g.breakTime)g.nextQuarter()
}
assert(g.finished&&seen>1&&manual>50&&afterRebound>0&&baskets.size===2&&views>300&&checks>0);
console.log({seen,manual,afterRebound,views,checks,maxXY})
