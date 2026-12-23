import assert from 'node:assert/strict';
const dist='../';
const [T,{makeArena},{gameBoard},{makeAthletes},{db}]=await Promise.all(['three.module','arena','house','players','league'].map(name=>import(dist+name+'.js')));
// Keep a record of scoreboard text without a browser or a canvas dependency.
globalThis.document={createElement(){
 const canvas={text:[]};
 const ctx=new Proxy({canvas,fillText(t){canvas.text.push(t)},measureText(){return {width:200}},createRadialGradient(){return ctx},createLinearGradient(){return ctx}}, {get: (t,k)=>t[k]??(()=>{})});
 canvas.getContext=()=>ctx;return canvas
}};
const scene=new T.Scene(),arena=makeArena(scene,{naturalWidth:3200});
const crowd=scene.getObjectByName('Courtside supporters'), board=scene.getObjectByName('Centre scoreboard');
const ads=scene.children.find(o=>o.material?.userData?.cycle).material;
// Test an actual scoring flight, then seek within the same and next second.
const game={score:[75,83],clock:57.32,quarter:4,players:[null,null,null,null,null,{data:{id:'r20'}}],phase:'drop',flight:{x0:12.43,time:.34}};
const before=ads.map;
arena.update(9.7,11,null,false,false,game);
assert.equal(crowd.material.uniforms.gameTime.value,9.7);
assert(crowd.material.uniforms.beat.value.x>.8);
assert.notEqual(ads.map,before);
const map=board.material.map;
assert.deepEqual(map.image.text.slice(-6),['SEOUL','75','INCHEON','83','Q4','0:58']);
const firstVersion=map.version;
arena.update(9.92,10,null,false,false,game);
assert.equal(firstVersion,map.version);
game.clock=55.95;
arena.update(10.4,10,null,false,false,game);
assert.equal(firstVersion+1,map.version);
console.log('Arena scores/crowd/LED ok',crowd.geometry.index.count/3,'triangles');
const view=makeAthletes(scene),ball={x:.3,y:1,z:3,owner:-1,bounces:0};
// The first two chains keep thigh and wrist positions in the same local frame.
for(const data of Object.values(db)){
 const p={data,x:0,z:0,vx:0,vz:0,fx:0,fz:1,action:'dead',duration:0,anim:0,slot:data.pos,energy:30,team:0,jump:0};
 view.resetPose();
 let c=0;
 function run(n){for(let j=0;j<n;j++)view.update([p],ball,1/60,c++/60,false,{})}
 run(120);
 scene.updateMatrixWorld(true);
 const mesh=scene.getObjectByName(data.name),b=mesh.skeleton.bones;
 for(const i of [2,8])assert(b[i].position.distanceTo(b[i+5].position)<.184);
 const cloth=b[24].scale.z,roll=b[0].rotation.z;
 p.action='run';p.vz=4;
 run(70);assert.notEqual(b[24].scale.z,cloth);
 p.impact=1;p.pushX=1;p.contact=1;run(8);
 assert(Math.abs(b[0].rotation.z-roll)>.19);
 scene.updateMatrixWorld(true);
 for(const bone of b)assert(bone.matrixWorld.elements.every(Number.isFinite));
}
console.log('Stoppage, contact, folds ok',Object.keys(db).length);
