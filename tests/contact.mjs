// Run with node tests/contact.mjs. No external packages or browser required.
import assert from 'node:assert/strict';
import {Game} from '../sim.js';
import {fresh,home,visitors} from '../league.js';
import {makeRep} from '../skills.js';
import {CrowdAudio} from '../sound.js';
import {ReplayTape,Playhead} from '../replay.js';

const dt=1/60;
let seed=51423;
Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
function unitBall(b){
  assert(Math.abs(Math.hypot(b.spinX,b.spinY,b.spinZ,b.spinW)-1)<1e-6);
  assert(Number.isFinite(b.x+b.y+b.z)&&b.y>=.124)
}
for(const id of ['cross','between','behind','chest','bounce','overhead']){
  const g=makeRep(fresh(),id),tape=new ReplayTape(),sound=new CrowdAudio();
  let hits=0,caught=0;
  Object.assign(sound,{ctx:{currentTime:0},enabled:true,playing:true,
    nextShoe:Infinity,nextCut:Infinity,nextBump:Infinity,nextBed:Infinity,bounce:()=>hits++});
  const edges=[];
  for(let i=0;i<g.repLength*60-1;i++){
    const prev=g.ball.owner,bounces=g.ball.bounces;
    if(i)g.playRep(dt);
    tape.record(g,i===0);
    unitBall(g.ball);
    sound.ctx.currentTime=g.time;
    sound.update(g);
    if(bounces!==g.ball.bounces||prev!==g.ball.owner)edges.push(g.time);
    if(g.ball.owner===1&&g.skillGroup===1&&g.mate.action==='catch'){
      assert(g.ball.y>1);
      assert.equal(g.mate.beat,0);
      caught++
    }
  }
  assert.equal(hits,g.ball.bounces,id);
  if(g.skillGroup===1)assert(caught>=9);
  else assert.equal(g.hero.hand,-1);
  const frames=tape.recent;
  for(const t of edges)assert(frames.some(f=>f.time===t));
  const film=new Playhead([{frames}]);
  for(const t of [.357,.915,.22,1.03]){
    film.seek(t);
    const b=film.read(0).ball;
    unitBall(b);
    film.seek(0);film.read(0);film.seek(t);
    assert.deepEqual(film.read(0).ball,b)
  }
}
for(const skill of ['cross','between','behind'])for(const end of ['chest','jumper']){
  const g=new Game(home.slice(0,5),visitors(fresh())),p=g.players[0];
  g.manual=true;
  // Simulate a completed first hand change and a descending second bounce.
  p.moveT=1;p.beat=1.38;g._carry();
  assert(g.ball.y<.4);
  assert(g.dribble(skill));
  assert.equal(g.pickup?.preferred,skill);
  assert(end==='chest'?g.pass(1,end):g.shoot(.82,end));
  assert.equal(g.pendingChain?.preferred,end);
  let moved=false;
  for(let i=0;i<100&&g.phase==='live';i++){
    g.step(dt);unitBall(g.ball);
    if(p.move===skill)moved=true;
    if(g.windup)assert(moved)
  }
  assert(moved);
  assert.equal(g.flight?.style,end);
  assert.equal(g.pickup,null);
  assert.equal(g.pendingChain,null)
}
console.log('OK: bounce sounds, catches, spin, replay seeks and low dribble chains');
