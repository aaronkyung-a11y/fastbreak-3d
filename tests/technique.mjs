// Measure the actual 3D skeleton, without WebGL or a browser.
import assert from 'node:assert/strict';
import {Scene,Vector3} from '../three.module.js';
import {makeAthletes} from '../players.js';
import {Game} from '../sim.js';
import {fresh,home,scouts,visitors} from '../league.js';
import {makeRep} from '../skills.js';
import {Playhead,ReplayTape} from '../replay.js';
import {technique} from '../shooting.js';
import {support} from '../motion.js';

const dt=1/60;
let seed=7133;
Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const scene=new Scene(),avatars=makeAthletes(scene),point=new Vector3();
const summary={live:0,replay:0,maxGap:0,releases:0};
const pads=[[0,0,.04],[-.078,.013,.014],[-.126,.016,.012],[-.171,.021,.009]];
function measure(g,step){
  avatars.update(g.players,g.ball,step,g.time,false,g);
  const release=g.ball.owner<0&&['shot','pass'].includes(g.phase)&&g.flight.time<1e-6&&['shoot','pass'].includes(g.players[g.flight.from].action);
  const block=g.phase==='rebound'&&g.flight.tip&&g.flight.time<1e-6;
  const p=g.players[block?g.flight.tip.index:release?g.flight.from:g.ball.owner];
  if(!p)return;
  if(!release&&p.action==='dribble'&&g.ball.y<1.07*p.data.height/195)return;
  if(!release&&!block&&!['pass','shoot','catch','dribble'].includes(p.action))return;
  if(release)summary.releases++;
  const mesh=scene.getObjectByName(p.data.name);
  mesh.updateMatrixWorld(true);
  let gap=Infinity;
  // Sample the two hand chains from the wrist to distal finger pads.
  for(const joint of [7,13])for(const [y,z,r] of pads){
    point.set(0,y,z).applyMatrix4(mesh.skeleton.bones[joint].matrixWorld);
    gap=Math.min(gap,point.distanceTo(g.ball)-r-.125);
  }
  assert(Math.abs(gap)<.042,[p.data.name,p.action,g.time,gap].join(' '));
  summary[g.replay?'replay':'live']++;
  summary.maxGap=Math.max(summary.maxGap,gap)
}

for(const skill of ['cross','between','behind','chest','bounce','overhead','jumper','pullup','stepback','fade',
  'floater','layup','reverse','double','dunk','twohand','alley','driveContact','boardBattle']){
  const g=makeRep(fresh(),skill), tape=new ReplayTape();
  avatars.resetPose();
  for(let i=0;i<g.repLength/dt;i++){
    if(i)g.playRep(dt);
    tape.record(g,!i);
    measure(g,dt);
  }
  const replay=new Playhead([{frames:tape.recent}]);
  avatars.resetPose();
  while(replay.running)measure(replay.read(dt),dt*replay.rate);
}
assert(summary.live>400&&summary.replay>800&&summary.releases>=30);

// Player identity must survive a lineup change and JSON restoration.
for(const data of [...home,...scouts]){
  assert.deepEqual(technique(data),technique(JSON.parse(JSON.stringify(data))));
}
assert(technique(home[0]).rate>technique(home[4]).rate);
assert(technique(home[1]).delay<technique(home[3]).delay);
const delays=new Set();
for(const data of home.slice(0,5)){
  const g=makeRep(fresh(),'jumper',data);
  for(let i=0;i<90&&!g.windup;i++)g.playRep(dt);
  assert(g.windup);
  assert.equal(g.windup.delay,g.hero.releasePlan);
  delays.add(Math.round(g.hero.releasePlan*1000));
}
assert(delays.size>=4);

// A player reads the collision first, then absorbs it after contact.
const g=makeRep(fresh(),'driveContact'),a=g.hero,b=g.mate;
Object.assign(a,{x:0,z:0,vx:4,vz:0,fx:1,fz:0});
Object.assign(b,{x:.94,z:0,vx:0,vz:0,fx:-1,fz:0});
assert(support(b)>support({...b,jump:.4}));
g._contacts(dt,0);
assert(b.contact>0&&b.impact===0);
assert.deepEqual([b.x,b.z,b.vx,b.vz],[.94,0,0,0]);
b.x=.69;
g._contacts(dt,0);
assert(a.impact>0&&b.impact>0&&b.vx>0&&a.vx<4);
assert(b.x-.69<-a.x&&b.x-a.x>=.59);
// Force a clean contest on both shoulders and inspect the first frame
// of the rebound. There must be a hand at the deflection, also in replay.
Math.random=()=>0;
for(const angle of [-.66,.66]){
  const g=new Game(home.slice(0,5),visitors(fresh())),tape=new ReplayTape();
  const a=g.players[0],b=g.players[5];
  for(const p of g.players)p.practiceHidden=p!==a&&p!==b;
  g.manual=true;g._guard=p=>[p.x,p.z];
  Object.assign(a,{x:6.7,z:0,fx:1,fz:0,beat:0});
  Object.assign(b,{x:a.x+Math.cos(angle),z:Math.sin(angle),fx:-Math.cos(angle),fz:-Math.sin(angle)});
  g._carry();assert(g.shoot(.86,'jumper'));
  avatars.resetPose();
  for(let i=0;i<50&&g.phase!=='rebound';i++){
    g.step(dt);
    if(g.flight)g.flight.foul=null;
    tape.record(g);measure(g,dt);
  }
  assert.equal(g.flight.tip.id,b.data.id);
  assert.equal(g.stats[b.data.id].blk,1);
  assert.equal(g.phase,'rebound');
  const reel=new Playhead([{frames:tape.recent}]);
  avatars.resetPose();
  while(reel.running)measure(reel.read(dt),dt*reel.rate);
}
console.log('OK: individual mechanics, load transfer, live and half-speed hand contact',summary);
