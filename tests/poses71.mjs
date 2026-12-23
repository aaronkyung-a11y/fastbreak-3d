// Check both hands of the rendered rig at the possession changes, in the
// athlete's local basis so a turn or a fast cut does not inflate the result.
import assert from 'node:assert/strict';
import {makeAthletes} from '../players.js';
import {Scene} from '../three.module.js';
import {Playhead,ReplayTape} from '../replay.js';
import {fresh} from '../league.js';
import {makeRep} from '../skills.js';

let seed;
Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const scene=new Scene(),view=makeAthletes(scene);
const passes=['chest','bounce','overhead','cutCatch'];
for(const rate of [1,.5]){
 seed=7291;
 const dt=rate/60;
 let count=0,maxShift=0,maxAngle=0;
 for(const id of [...passes,'jumper','pullup','fade','pump','dunk','twohand']){
  const g=makeRep(fresh(),id),pass=passes.includes(id);
  const actor=pass&&id!=='cutCatch'?g.mate:g.hero;
  let film=null;
  if(rate<1){
    const tape=new ReplayTape();
    tape.record(g,true);
    for(let n=0;n<Math.floor(60*g.repLength);n++){
      g.playRep(1/60);
      tape.record(g);
    }
    tape.record(g,true);
    film=new Playhead([{type:'live',frames:tape.recent}]);
    film.rate=rate;
  }
  view.resetPose();
  const prev=[];
  let caught=false,owner=null,frames=0,shift=0,angle=0;
  for(let i=0;i<Math.floor(60*g.repLength)/rate;i++){
    if(!film)g.playRep(dt);
    const pose=film?film.read(1/60):g;
    const player=pose.players[actor.slot];
    view.update(pose.players,pose.ball,dt,pose.time,false,pose);
    const mesh=scene.getObjectByName(actor.data.name);
    const catchNow=pose.ball.owner===actor.slot&&owner<0&&player.action==='catch';
    caught||=catchNow;
    const releasing=pose.phase==='shot'&&pose.flight.time>0&&pose.flight.time<.108;
    owner=pose.ball.owner;
    for(const index of [7,13]){
      const b=mesh.skeleton.bones[index];
      if(prev[index]&&(pass?player.action==='catch':releasing)){
        frames++;
        shift=Math.max(shift,b.position.distanceTo(prev[index].p));
        angle=Math.max(angle,b.quaternion.angleTo(prev[index].q));
      }
      prev[index]={p:b.position.clone(),q:b.quaternion.clone()};
    }
  }
  assert(frames>=10&&(!pass||caught),id+' missed the possession change');
  assert(shift<.16*rate,id+' wrist jumped '+shift+' m');
  assert(angle<.62*rate,id+' wrist flipped '+angle+' radians');
  count+=frames;
  maxShift=Math.max(maxShift,shift);
  maxAngle=Math.max(maxAngle,angle);
 }
 console.log(rate===1?'Live':'Half-speed replay',count+' wrist samples, peak movement',
   maxShift.toFixed(3)+' m, '+(maxAngle*180/Math.PI).toFixed(1)+' degrees per frame');
}
