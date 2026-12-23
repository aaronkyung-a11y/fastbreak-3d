// Regression tests use the deformed model's joints, including its world
// transform, rather than reading the animation controller's pose flags.
import assert from 'node:assert/strict';
import {Color,Scene,Vector3} from '../three.module.js';
import {makeAthletes} from '../players.js';
import {fresh,home,selectClub,teams,visitors} from '../league.js';
import {Game} from '../sim.js';
import {makeRep} from '../skills.js';
import {tapTime} from '../tip.js';
let seed=7267;
Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const scene=new Scene(),view=makeAthletes(scene), dt=1/60;
function draw(g,p){
 view.update(g.players,g.ball,dt,g.time,false,g);
 const mesh=scene.getObjectByName(p.data.name);
 mesh.updateMatrixWorld(true);
 return mesh.skeleton.bones
}
let min=Infinity,max=0,worstTurn=0;
for(const speed of [-3.7,-2,2,3.7]){
 const g=makeRep(fresh(),'stride'),p=g.hero;
 view.resetPose();
 Object.assign(p,{action:'defend',fx:0,fz:1,vx:speed,vz:0});
 let left=0,right=0;
 for(let n=0;n<146;n++){
   g.time+=dt;p.x+=dt*speed;
   const b=draw(g,p);
   if(n<19)continue;
   const gap=b[10].position.x-b[4].position.x;
   assert(gap>.235&&gap<1.005,'defensive slide width '+gap);
   assert(b[8].position.x-b[2].position.x>.26,'knees crossing');
   min=Math.min(min,gap);max=Math.max(max,gap);
   if(b[4].position.y<.112&&b[10].position.y>.145)left++;
   if(b[10].position.y<.112&&b[4].position.y>.145)right++
 }
 assert(left>9&&right>9,'support alternates during the slide')
}
for(const id of ['spin','between','cross','closeout','cutCatch']){
 const g=makeRep(fresh(),id);view.resetPose();
 for(let i=0;i<g.repLength*60;i++){
   g.playRep(dt);
   const b=draw(g,g.hero);
   for(const j of [4,10]){
     const f=b[j];
     const direction=new Vector3(0,0,1).applyQuaternion(f.quaternion);
     const yaw=Math.abs(Math.atan2(direction.x,direction.z));
     assert(yaw<.82,'shoe reversed '+id+' '+yaw);
     worstTurn=Math.max(worstTurn,yaw);
     const shin=b[j-1];
     const marker=new Vector3(0,0,1).applyQuaternion(shin.quaternion);
     assert(marker.z>0,'shin twisted away from knee')
   }
 }
}
for(const id of ['layup','dunk','jumper','twohand']){
 const g=makeRep(fresh(),id),p=g.hero;view.resetPose();
 let height=0,hit=null,lowest=2,maxDrive=0,prior=null,launch=false;
 for(let i=0;i<g.repLength*60;i++){
   g.playRep(dt);
   const b=draw(g,p);
   if(!height&&p.jump>.001&&prior&&['layup','dunk'].includes(id)){
     const drive=prior[0].y>prior[1].y?0:1;
     assert(prior[1-drive].y<.14,'push off from the floor '+id);
     launch=true
   }
   prior=[b[4].position.clone(),b[10].position.clone()];
   if(p.jump>.2)maxDrive=Math.max(maxDrive,Math.abs(b[2].position.y-b[8].position.y));
   if(height>.2&&p.jump===0&&!hit)hit={hip:b[0].position.y,t:g.time};
   if(hit&&g.time-hit.t<.185)lowest=Math.min(lowest,b[0].position.y);
   height=Math.max(height,p.jump)
 }
 assert(hit&&lowest<hit.hip-.036,id+' absorb the landing');
 if(['layup','dunk'].includes(id))assert(launch&&maxDrive>.32,id+' drive one knee');
 if(id==='jumper')assert(maxDrive<.12,'balanced vertical jump')
}
let contact=0;
for(const key of [0,1,2,3]){
 selectClub(key);
 const g=new Game(home.slice(0,5),visitors(fresh()),()=>{});
 g.prepareTip();g.tip.draw=key%2;view.resetPose();
 for(let n=1;n<=Math.round(tapTime/dt);n++){
   g.step(dt);
   const p=g.players[g.periodTeam*5+4], b=draw(g,p);
   if(n===1){
     const m=scene.getObjectByName(g.players[4].data.name);
     const jersey=new Color(teams[0].kit),colors=m.geometry.getAttribute('color');
     let matching=0;
     for(let i=0;i<colors.count;i++)
       if(Math.abs(colors.getX(i)-jersey.r)+Math.abs(colors.getY(i)-jersey.g)+Math.abs(colors.getZ(i)-jersey.b)<.001)matching++;
     assert(matching>100,'wrong home strip '+key)
   }
   if(!g.tip.tapped)continue;
   const ball=new Vector3(g.ball.x,g.ball.y,g.ball.z);
   const finger=new Vector3(0,-.157,.017).applyMatrix4(b[7].matrixWorld);
   const gap=Math.abs(finger.distanceTo(ball)-.138);
   assert(gap<.025,'jump ball fingertip '+gap);contact++;
   const opponent=g.players[(1-g.periodTeam)*5+4],mesh=scene.getObjectByName(opponent.data.name);
   mesh.updateMatrixWorld(true);
   const other=new Vector3(0,-.157,.017).applyMatrix4(mesh.skeleton.bones[7].matrixWorld);
   assert(other.distanceTo(ball)>.157&&other.distanceTo(finger)>.11,'jumpers must not intersect')
 }
}
assert.equal(contact,4);
console.log('Defensive slide width',min.toFixed(3),max.toFixed(3),
 'peak local foot yaw',Math.round(worstTurn*180/Math.PI),'degrees;',contact,'club kits and taps');
