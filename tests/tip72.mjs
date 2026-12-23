// Simulate both legal taps, a save on either side of contact, quarter
// throw-ins, and the same official skeleton used by the two render paths.
import assert from 'node:assert/strict';
import {Game} from '../sim.js';
import {home,fresh,visitors,opponent} from '../league.js';
import {register,requestSub,benchList} from '../table.js';
import {makeSidelines} from '../sideline.js';
import {Scene,Vector3} from '../three.module.js';
import {ReplayTape} from '../replay.js';
import {tossRelease,tapTime} from '../tip.js';

let seed=7186;
Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const newGame=events=>{
 const club=fresh(),away=visitors(club),g=new Game(home.slice(0,5),away,(type,text)=>events.push({type,text}));
 register(g,club,away,opponent(club),false);
 return g
};
const restore=(g,events)=>Object.assign(newGame(events),JSON.parse(JSON.stringify(g)));
const near=(a,b)=>assert(Math.abs(a-b)<.0001,a+' != '+b);
let contact=0,reads=0,steps=0;
for(const side of [0,1]){
 const events=[],tape=new ReplayTape();
 let g=newGame(events);
 assert(g.prepareTip());assert(!g.prepareTip());
 // The starting five may still change after choosing the club.
 if(side===0){
   const reserve=benchList(g).find(a=>a.pos===4)||benchList(g).at(-1);
   assert.equal(requestSub(g,4,reserve.id),'now');
   assert.equal(g.players[4].data.id,reserve.id)
 }
 g.manual=true;
 g.tip.draw=side;
 const scene=new Scene(),sideline=makeSidelines(scene,!side);
 for(const p of g.players){
   const radius=Math.hypot(p.x,p.z);
   if(p.slot!==4)assert(radius>1.8);
   else assert(radius<.55)
 }
 const dt=1/60;
 let peak=0;
 for(let i=1;i<=155;i++){
   if(i===58||i===117)g=restore(g,events);
   assert(!g.pass());assert(!g.shoot());assert(!g.dribble());
   const prev={...g.ball};
   tape.advance(g,dt,{x:1,z:1});
   const b=g.ball;
   assert(Math.hypot(b.x-prev.x,b.y-prev.y,b.z-prev.z)<.15);
   if(i<114){
     assert.equal(g.openingTeam,null);near(g.clock,90);
     peak=Math.max(peak,b.y)
   }else{
     assert.equal(g.openingTeam,side);assert.equal(g.arrow,1-side);
     near(g.clock,90-Math.min(.68,g.time-tapTime))
   }
   near(g.shotClock,24);assert.equal(g.backTime,0);
   if(i===114){
     assert(peak>b.y);
     near(b.x,0);near(b.z,0);
     for(const center of [g.players[4],g.players[9]]){
       assert(center.jump>.3);near(center.tip.t,0);
       assert.equal(center.tip.winner,center.team===side)
     }
   }
   sideline.update(g,g.time);scene.updateMatrixWorld(true);
   const ref=scene.getObjectByName('Center official');
   assert(ref.visible);
   if(g.time<tossRelease){
     for(const {palm} of sideline.banks[2][0].actors[0].limbs){
       const tip=palm.localToWorld(new Vector3(0,-.108,0));
       const error=Math.abs(tip.distanceTo(b)-.125);
       assert(error<.02);contact=Math.max(contact,error);reads++
     }
   }
   if(i<155)assert.equal(b.owner,-1)
 }
 assert.equal(events.filter(e=>e.type==='jump').length,1);
 assert.equal(g.phase,'live');assert.equal(g.trip,1);assert.equal(g.possession,side);
 assert.equal(g.selected,0);assert.equal(g.ball.owner,side*5);
 assert.equal(g.periodTeam,side);assert(!g.handoff);assert.equal(g.half,-1);
 assert(g.ball.x*(side?1:-1)>2.8);
 assert(g.players.every(p=>!p.tip&&p.jump===0));
 const sample=tape.recent.find(f=>f.time>1.75&&f.time<1.82);
 assert(sample&&sample.phase==='tip');
 assert(sample.players[4].tip.t<0&&sample.players[9].tip.t<0);
 g.manual=false;
 g.step(1.82);
 assert(g.crossed&&g.clock<89&&g.shotClock<23);
 for(let q=2;q<=5;q++){
   g._periodEnd();assert(g.nextQuarter());
   const team=q%2?side:1-side,full=q>4?45:90;
   assert.equal(g.phase,'inbound');assert.equal(g.quarter,q);assert.equal(g.periodTeam,team);
   assert.equal(g.periodStart,g.time);assert.equal(g.possession,team);
   assert(g.ball.x*(team?1:-1)>13.8);
   assert(g.players[team*5+4].x*(team?1:-1)>14);
   assert(g.players[team*5].x*(team?1:-1)>10);
   g.manual=true;g.selected=4;
   for(let i=0;i<120&&g.serving;i++){
     if(i===13||i===42)g=restore(g,events);
     g.step(dt,{x:1,z:1});steps++;
     assert.equal(g.clock,full);assert.equal(g.shotClock,24);
     if(g.phase==='pass'&&!g.flight.time)assert(Math.abs(g.players[g.flight.from].x)>14);
   }
   assert(!g.serving&&!g.restartClock&&!g.handoff);
   assert.equal(g.ball.owner,5*team);assert.equal(g.phase,'live');
   assert(g.ball.x*(team?1:-1)>8);
   g.manual=false;
   g.step(.35);
   assert(g.clock<full&&g.shotClock<24);assert(Math.abs(g.players[team*5+4].x)<13.5)
 }
 assert.equal(events.filter(e=>e.type==='jump').length,1)
}
console.log('Opening tap and backcourt throw-ins passed', {steps,reads,maxHandError:contact})
