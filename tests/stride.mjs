// Run with node tests/stride.mjs. Sample the rendered skeleton in court
// coordinates, independently of the animation controller's stance flags.
import assert from 'node:assert/strict';
import {Scene,Vector3} from '../three.module.js';
import {makeAthletes} from '../players.js';
import {fresh} from '../league.js';
import {Playhead,ReplayTape} from '../replay.js';
import {makeRep} from '../skills.js';

let seed;
Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const scene=new Scene(),view=makeAthletes(scene);
const drills=['stride','closeout','cutCatch','driveContact','boardBattle',
  'cross','between','behind','dunk','stepback','pullup','double'];
for(const hz of [60,120]){
  seed=7267;
  const dt=1/hz,slips=[];
  let feet=0,peak=0;
  for(const id of drills){
    const g=makeRep(fresh(),id),prev=[];
    // Compare live 60 Hz against the same movement reconstructed
    // from replay samples and shown at half speed.
    let film=null;
    if(hz===120){
      const tape=new ReplayTape();
      tape.record(g,true);
      for(let n=0;n<Math.floor(g.repLength*60);n++){
        g.playRep(1/60);tape.record(g)
      }
      tape.record(g,true);
      film=new Playhead([{type:'live',frames:tape.recent}]);
      film.rate=.5;
    }
    view.resetPose();
    for(let n=0;n<Math.floor(g.repLength*60)*(film?2:1);n++){
      if(!film)g.playRep(dt);
      const pose=film?film.read(1/60):g;
      view.update(pose.players,pose.ball,dt,pose.time,false,pose);
      const mesh=scene.getObjectByName(g.hero.data.name);
      mesh.updateMatrixWorld(true);
      for(const index of [4,10]){
        const bone=mesh.skeleton.bones[index];
        const sole=[new Vector3(0,-.099,-.085),new Vector3(0,-.100,.057),new Vector3(0,-.099,.208)];
        for(const point of sole)point.applyMatrix4(bone.matrixWorld);
        const y=Math.min(...sole.map(point=>point.y));
        assert(y>=-.001&&y<3,id+' shoe outside court height');
        const landed=y<.012,old=prev[index];
        if(old?.landed&&landed){
          // During toe-off only the front of the shoe remains planted.
          const distance=Math.min(...sole.map((point,i)=>old.sole[i].distanceTo(point)));
          slips.push(distance/dt)
        }
        const ankle=new Vector3().setFromMatrixPosition(bone.matrixWorld);
        if(old)peak=Math.max(peak,ankle.distanceTo(old.ankle)/dt);
        prev[index]={landed,sole,ankle};feet++
      }
    }
  }
  slips.sort((a,b)=>a-b);
  const mean=slips.reduce((sum,v)=>sum+v,0)/slips.length,p95=slips[Math.floor(.95*slips.length)];
  console.log(hz===60?'Live':'Half-speed replay',feet+' feet, '+slips.length+' grounded pairs, mean/p95 speed in m/s',
    mean.toFixed(3),p95.toFixed(3),'peak ankle speed',peak.toFixed(2));
  assert(slips.length>feet*.23);
  assert(mean<.1&&p95<.32);
  assert(peak<23)
}
