import assert from 'node:assert/strict';
import {Scene} from '../three.module.js';
import {makeAthletes} from '../players.js';
import {teamFive,selectClub,visitors,fresh} from '../league.js';

// Exercise the built-in heads with no downloads, including when Seoul
// is the visiting team or the exhibition is opened from another save.
const scene=new Scene(),view=makeAthletes(scene);
const ball={x:.3,y:1,z:3,owner:-1,bounces:0};
function rig(data,team=0,showcase=false){
  const p={data,team,showcase,slot:data.pos,x:0,z:0,fx:0,fz:1,vx:0,vz:0,jump:0,
    action:'idle',anim:0,duration:0,energy:100};
  function tick(time){view.update([p],ball,1/60,time,false,{})}
  tick(0);
  const mesh=scene.getObjectByName(data.name);
  const {position,skinIndex,color,paint}=mesh.geometry.attributes;
  assert(mesh.geometry.index.count/3<12000,'mobile triangle budget');
  const head=[],bones=mesh.skeleton.bones;
  assert.equal(bones[21].parent,bones[14]);
  for(const k of [14,15,22,23])assert.equal(bones[k].parent,bones[1]);
  let top=-Infinity,base=Infinity;
  for(let i=0;i<position.count;i++){
    const joint=skinIndex.getX(i);
    if(![1,14,15,21,22,23].includes(joint))continue;
    const y=position.getY(i);
    top=Math.max(top,y);
    base=Math.min(base,y);
    head.push(joint,position.getX(i),y,position.getZ(i),color.getX(i),color.getY(i),color.getZ(i),paint.getX(i),paint.getY(i));
  }
  assert(head.every(Number.isFinite));
  assert(Math.abs((top-base)-.2455)<.001);
  assert.equal(mesh.getObjectByName('Ink').skeleton,mesh.skeleton);
  return {head,p,tick,bones,position:position.array,color:color.array};
}

for(const i of [0,1,4]){
  selectClub(0);
  const data=teamFive(0)[i],home=rig(data);
  const {p,bones,tick}=home;
  let high=0,low=1;
  for(let j=1;j<=320;j++){
    tick(j/60);
    high=Math.max(high,bones[14].scale.y);
    low=Math.min(low,bones[14].scale.y);
  }
  assert(high>.8&&low<.25,'eyelids must blink');
  const resting=bones[15].scale.y;
  p.action='shoot';p.jump=.21;
  tick(6);
  assert(bones[15].scale.y>resting&&bones[14].scale.y>.7);
  selectClub(1);
  assert.deepEqual(rig(visitors(fresh())[i],1).head,home.head,'same athlete away');
  const exhibition=rig(data,0,true);
  assert.deepEqual(exhibition.position,home.position,'home jersey lettering');
  assert.deepEqual(exhibition.color,home.color,'Seoul kit in exhibition');
  assert.notDeepEqual(rig({...data,origin:1},0,true).head,home.head,'same number at another club');
}
view.dispose();
assert.equal(scene.children.length,0);
selectClub(0);
console.log('Seoul portraits, expressions, visitor identities and exhibition kits OK');
