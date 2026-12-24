import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Scene,PerspectiveCamera,Vector3} from '../three.module.js';
import {makeAthletes} from '../players.js';
import {teamFive} from '../league.js';
import {portraitStyle} from '../portraits.js';
import {readHead} from '../detail.js';
import {softwareSkin} from '../software.js';

const base=new URL('../',import.meta.url);
const names=['kang','han','yoon','kim','carter'];
const cache=JSON.parse(readFileSync(new URL('sw.js',base),'utf8').match(/const files=(\[.*\]);/)[1]);
assert(cache.includes('faces/seoul.webp'));
assert.equal(new Set(teamFive(0).map(portraitStyle)).size,5);
for(const d of teamFive(0))assert(portraitStyle(d).includes('faces/seoul.webp'));
for(const d of teamFive(1))assert(!portraitStyle(d).includes('seoul.webp'));
const requests=[];
globalThis.fetch=async url=>{
 requests.push(url);
 return new Response(readFileSync(url));
};
globalThis.Image=class{
 set src(url){this.width=this.height=32;queueMicrotask(()=>this.onload())}
};
const mock={
 drawImage(){},putImageData(data){this.surface=data},
 getImageData(x,y,w,h){return {data:new Uint8ClampedArray(4*w*h).fill(197)}},
 createImageData(w,h){return {width:w,height:h,data:new Uint8ClampedArray(4*w*h)}}
};
globalThis.document={createElement:()=>({getContext:()=>mock})};
const scene=new Scene(),camera=new PerspectiveCamera(27,1,.04,90);
const athletes=makeAthletes(scene),ball={x:-.6,y:1.4,z:3,owner:-1,practiceHidden:true};
const center=new Vector3(),frame=softwareSkin(mock);
for(const [i,slot] of [0,1,2,3,4].entries()){
 const name=names[i],path='faces/'+name;
 for(const ext of ['.glb','.webp'])assert(cache.includes(path+ext));
 const file=readFileSync(new URL(path+'.glb',base));
 const {geometry,blob,landmarks}=readHead(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength));
 assert.equal(geometry.index.count,31500);
 assert(Math.max(...geometry.index.array)<geometry.attributes.position.count);
 assert.equal(blob.type,'image/webp');
 assert.equal(new TextDecoder().decode(await blob.slice(8,12).arrayBuffer()),'WEBP');
 assert(landmarks.eyes[1]>landmarks.mouth[0]);
 geometry.computeBoundingBox();
 const {min,max}=geometry.boundingBox;
 assert(max.y>.125&&max.y<.142&&min.y<-.105&&min.y>-.123);
 assert(geometry.attributes.normal.array.every(Number.isFinite));
 const data=teamFive(0)[slot],p={data,slot,team:0,showcase:true,x:0,z:0,fx:0,fz:1,vx:0,vz:0,jump:0,anim:0,duration:0,action:'idle',energy:100};
 athletes.update([p],ball,1/60,1);
 const rig=scene.getObjectByName(data.name);
 athletes.headAt(0,center);center.y-=.1;
 function aim(range,yaw=0){
   camera.position.set(range*Math.sin(yaw),0,range*Math.cos(yaw)).add(center);
   camera.lookAt(center);camera.updateMatrixWorld();
   return athletes.detail(camera);
 }
 assert.equal(aim(35),0);
 assert.equal(requests.length,i);
 assert.equal(aim(1.35),0);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(aim(1.35),1);
 const mesh=rig.getObjectByName('Portrait · '+name);
 assert(mesh.visible&&mesh.parent===rig.skeleton.bones[1]);
 const body=rig.geometry.drawRange.count;
 assert(body<rig.geometry.index.count);
 const {skinIndex}=rig.geometry.attributes;
 const hidden=new Set([1,14,15,21,22,23]);
 assert(rig.geometry.index.array.subarray(0,body).every(j=>!hidden.has(skinIndex.getX(j))));
 for(const yaw of [-.47,0,1.42,Math.PI]){
   assert.equal(aim(1.35,yaw),1);
   scene.updateMatrixWorld(true);
   frame.begin(camera,null,420,420,1);
   const draw=frame(rig,camera,420,420,1,420);
   frame.flush();assert.equal(typeof draw,'function');draw();
   assert(mock.surface.data.some(x=>x));
 }
 const u=mesh.material.uniforms;
 const baseWet=u.drive.value.y,baseOpen=u.pose.value.y;
 p.scorerReaction=1;p.energy=42;
 athletes.update([p],ball,1/60,1.17);
 assert.equal(aim(1.35),1);
 assert(u.drive.value.y>baseWet&&u.drive.value.z===1&&u.pose.value.y>baseOpen);
 const frozen=u.drops.value.toArray();
 athletes.detail(camera,true);
 assert.deepEqual(u.drops.value.toArray(),frozen);
 assert.equal(athletes.detail(camera,true,false,true),0);
 assert(!mesh.visible);
 assert.equal(aim(35),0);assert(!mesh.visible);
 assert.equal(rig.geometry.drawRange.count,Infinity);
 assert.equal(aim(3),1);assert.equal(requests.length,i+1);
}
athletes.update([],ball);
athletes.dispose();
assert.equal(scene.children.length,0);
console.log('PASS: 5 textured GLBs, court and close-up transitions, four software viewpoints per player, cleanup.');
