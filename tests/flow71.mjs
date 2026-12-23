import assert from 'node:assert/strict';
import {Game} from '../sim.js';
import {fresh,home,visitors} from '../league.js';
import {routeVelocity,pivotBody} from '../motion.js';

const dt=1/60;
const make=()=>new Game(home.slice(0,5),visitors(fresh()));
// Tiny changes of a tactical waypoint must leave a planted player still.
// This deadband is on routes, not analog-stick input.
assert.deepEqual(routeVelocity(.025,.025,6),[0,0]);
assert(routeVelocity(.34,0,6)[0]>.8);
{
 const g=make();
 g.manual=true;
 const p=g.players[0];
 g.step(dt,{x:1,z:0});
 assert(p.vx>.24&&p.x>3.08);
}
for(const hz of [30,60,120]){
 // A marker crosses the exact reverse bearing. Anticipate a single turn,
 // even when the target fluctuates on alternate sides of centre.
 const g={time:0},p={fx:1,fz:0};
 let reversals=0,last=0;
 for(let j=0;j<hz;j++){
  g.time+=1/hz;
  pivotBody(g,p,-1,j<hz*.25?.02*(j%2?1:-1):0,1/hz,7,14);
  assert(Math.abs(Math.hypot(p.fx,p.fz)-1)<1e-6);
  if(last*p.turnRate< -4)reversals++;
  last=p.turnRate
 }
 assert(p.fx<-.99);assert.equal(reversals,0);
}
// Track angular velocity changes and abrupt accelerations per player-frame
// across six match sequences. Free throws and whistle resets have their
// own positioning rules. Exclude those from the live-motion measurements.
let seed=87,frames=0,turns=0,reversals=0,jerks=0;
Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
for(let run=0;run<6;run++){
 const g=make(),last=g.players.map(()=>({}));
 g.offense=['pick','space','post','motion'][run%4];
 g.awayPlay=['motion','space','post'][run%3];
 g.awayDefense=['man','press','zone'][run%3];
 let reset=6;
 for(let n=1;n<=3400;n++){
   g.step(dt);
   if(g.whistle)reset=n+6;
   for(let i=0;i<10;i++){
     const p=g.players[i],q=last[i];
     const rate=Math.atan2(q.fx*p.fz-q.fz*p.fx,q.fx*p.fx+q.fz*p.fz)/dt;
     const ax=(p.vx-q.vx)/dt,az=(p.vz-q.vz)/dt;
     if(n>reset){
       assert(Number.isFinite(rate+ax+az+p.x+p.z));
       frames++;
       if(Math.abs(rate-q.rate)>3)turns++;
       if(rate*q.rate< -4)reversals++;
       if(p.contact<.08&&Math.abs(p.x)<13.27&&Math.abs(p.z)<6.7&&Math.hypot(ax-q.ax,az-q.az)>6)jerks++;
     }
     Object.assign(q,{fx:p.fx,fz:p.fz,vx:p.vx,vz:p.vz,rate,ax,az})
   }
 }
}
assert(frames>130000);
assert(turns/frames<.0025);
assert(reversals/frames<.00015);
assert(jerks/frames<.009);
console.log('Live turns, cuts and catches', {frames,turns,reversals,jerks});
