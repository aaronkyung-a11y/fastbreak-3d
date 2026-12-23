import assert from 'node:assert/strict';
import {PerspectiveCamera,Vector3} from '../three.module.js';
import {Game} from '../sim.js';
import {fresh,home,visitors} from '../league.js';
import {walkOn,advanceWalk} from '../opening.js';
import {Broadcast} from '../camera.js';

let seed=7216;
Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const aspects=[.46,.69,1.17,1.83,2.89];
const v=new Vector3();
let frames=0,worstTurn=0,worstBall=0;
function makeRig(ar,mode){
 const lens=new Broadcast(),camera=new PerspectiveCamera(35,ar,.1,128);
 const before=camera.quaternion.clone();
 let last,previous;
 return g=>{
   lens.frame(camera,g,mode,ar,1/60,1,false);
   const elapsed=g.time-g.periodStart;
   const label=[g.quarter,g.phase,elapsed.toFixed(3),mode,ar].join(' / ');
   const project=(x,y,z)=>{
     v.set(x,y,z).project(camera);
     assert(Math.abs(v.z)<1,label+' clipped by near or far plane');
     return Math.max(Math.abs(v.x),Math.abs(v.y))
   };
   if(last===g.quarter){
     const turn=before.angleTo(camera.quaternion);
     worstTurn=Math.max(worstTurn,turn);
     assert(turn<.09,label+' sudden rotation '+turn);
     assert(Math.abs(camera.fov-previous)<2.4,label+' lens jump')
   }
   last=g.quarter;before.copy(camera.quaternion);previous=camera.fov;
   if(g.opening){
     const hero=g.players[0];
     assert(project(hero.x,hero.data.height*.01-.16,hero.z)<.92,label+' starter offscreen');
     return
   }
   const {ball:b,players}=g;
   const pos=project(b.x,b.y,b.z);
   assert(pos<.94,label+' lost ball '+pos);
   worstBall=Math.max(worstBall,pos);
   if(elapsed<.15){
     const d=g.quarter===1||!g.periodTeam?1:-1;
     assert(camera.position.x*d<-14.5,label+' not behind baseline');
     for(const x of [-14,14])for(const z of [-7.5,7.5])
       assert(project(x,0,z)<.9,label+' endline clipped');
     for(const side of [-1,1])for(const z of [-.95,.95])
       assert(project(12.82*side,4.02,z)<.86,label+' backboard clipped');
     for(const p of players){
       assert(project(p.x,0,p.z)<.9,label+' feet clipped');
       assert(project(p.x,p.data.height*.01,p.z)<.9,label+' head clipped')
     }
   }
   if(g.phase==='tip'&&elapsed>1.22&&elapsed<1.96){
     for(const p of [players[4],players[9]]){
       const head=project(p.x,p.jump+p.data.height*.01,p.z);
       const top=v.y;
       assert(project(p.x,p.jump,p.z)<.9&&head<.85,label+' jumper outside frame');
       if(elapsed>1.52)assert(top-v.y>.42,label+' jumpers too small')
     }
   }
   frames++
 }
}
for(const winner of [0,1]){
 const g=new Game(home.slice(0,5),visitors(fresh()));
 g.prepareTip();g.tip.draw=winner?.999:.001;
 const cameras=[0,1,2,3].flatMap(mode=>aspects.map(ar=>makeRig(ar,mode)));
 const before=JSON.stringify(g),stage=walkOn(g);
 assert(!stage.ball.practiceHidden);
 for(let i=0;i<279;i++){
   advanceWalk(stage,1/60);
   for(const player of stage.players){
     assert(Math.hypot(player.x,player.z+.71)>.6,'walked through official')
   }
   for(const frame of cameras)frame(stage);
 }
 assert.equal(JSON.stringify(g),before);
 for(let i=0;i<10;i++){
   const p=stage.players[i],q=g.players[i];
   assert(Math.hypot(p.x-q.x,p.z-q.z)<1e-5);
   assert(Math.hypot(p.fx-q.fx,p.fz-q.fz)<1e-5);
   assert.equal(p.tip,null)
 }
 for(let i=0;i<=240;i++){
   for(const frame of cameras)frame(g);
   g.step(1/60)
 }
 assert.equal(g.openingTeam,winner);
 g._periodEnd();g.nextQuarter();
 assert.equal(g.periodTeam,1-winner);
 for(let i=0;i<=155;i++){
   for(const frame of cameras)frame(g);
   g.step(1/60)
 }
}
console.log('Full-court entry, tip, both outlets and both baseline starts',
  {frames,worstTurn,worstBall});
