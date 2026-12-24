import assert from 'node:assert/strict';
import {Scene} from '../three.module.js';
import {makeAthletes} from '../players.js';
import {teamFive,selectClub,visitors,fresh} from '../league.js';

// Inspect the shared, bind-space mesh to exercise CPU and WebGL anatomy.
const scene=new Scene(),actors=makeAthletes(scene);
const ball={x:.3,y:1,z:3,owner:-1,bounces:0};
const measurements=[],headBones=new Set([1,14,15,21,22,23]);
selectClub(0);
const lineup=teamFive(0);
selectClub(1);
const away=visitors(fresh());
for(const [index,data] of lineup.entries()){
  const p={team:0,data,slot:index,showcase:true,x:0,z:0,fx:0,fz:1,vx:0,vz:0,
    action:'idle',energy:100,duration:0,anim:0,jump:0};
  function tick(time){actors.update([p],ball,1/60,time,false,{})}
  function head(mesh){
    const {position:pos,skinIndex:joint,color}=mesh.geometry.attributes;
    const result=[];
    for(let j=0;j<joint.count;j++){
      if(!headBones.has(joint.getX(j)))continue;
      result.push(joint.getX(j),pos.getX(j),pos.getY(j),pos.getZ(j),color.getX(j),color.getY(j),color.getZ(j));
    }
    return result;
  }
  tick(0);
  const mesh=scene.getObjectByName(data.name),bones=mesh.skeleton.bones;
  const {position:pos,skinIndex:joint,skinWeight:weight}=mesh.geometry.attributes;
  const width=(bone,from,to)=>{
    let left=Infinity,right=-Infinity;
    for(let i=0;i<joint.count;i++){
      if(joint.getX(i)!==bone||pos.getY(i)<from||pos.getY(i)>to)continue;
      left=Math.min(left,pos.getX(i));right=Math.max(right,pos.getX(i));
    }
    assert(Number.isFinite(right-left));
    return right-left;
  };
  assert.equal(bones.length,26);
  assert(mesh.geometry.index.count/3<12000);
  assert(pos.array.every(Number.isFinite));
  for(let i=0;i<joint.count;i++)assert(Math.abs(weight.getX(i)+weight.getY(i)-1)<1e-6);
  const chest=width(0,.4,.6);
  assert(chest<.46);
  assert(width(5,.28,.45)>1.42*width(5,-.05,.065),'deltoid tapers to the elbow');
  assert(width(6,.16,.29)>1.32*width(6,-.04,.045),'forearm tapers to the wrist');
  assert(width(3,.21,.385)>1.38*width(3,.03,.085),'calf tapers to the ankle');
  measurements.push(chest);
  const mouth=bones[15].scale.y,rest=bones[24].scale.z;
  p.scorerReaction=1;tick(.01);
  assert(bones[15].scale.y>mouth+.35);
  p.action='run';p.vz=3.8;p.scorerReaction=0;
  for(let j=1;j<=24;j++)tick(j/60);
  assert(Math.abs(bones[24].scale.z-rest)>.001);
  assert.equal(bones[24].position.y,bones[25].position.y);
  const face=head(mesh);
  p.team=1;p.showcase=false;p.data=away[index];tick(.5);
  assert.deepEqual(head(scene.getObjectByName(data.name)),face,'same face in road colours');
}
assert(measurements.every((value,i)=>!i||value>measurements[i-1]));
actors.dispose();
selectClub(0);
console.log('PASS: five builds, muscle profiles, jersey motion, scorer reactions and away identities');
