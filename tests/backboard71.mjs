import assert from 'node:assert/strict';
import {Scene,DoubleSide,PerspectiveCamera,Raycaster,Vector3} from '../three.module.js';
import {makeArena} from '../arena.js';
import {makeFallback} from '../fallback.js';
import {fresh,home,visitors} from '../league.js';
import {Game} from '../sim.js';

// Record actual software paint order and opacity, including the independent
// ball tile, without depending on a GPU or a native Canvas implementation.
function surface(){
 const canvas={strokes:[],timers:[]},saved=[];
 const ctx=new Proxy({
   canvas,globalAlpha:1,
   save(){saved.push(this.globalAlpha)},restore(){this.globalAlpha=saved.pop()},
   createImageData(w,h){return {data:new Uint8ClampedArray(w*h*4)}},
   measureText(){return {width:140}},createLinearGradient(){return this},createRadialGradient(){return this},
   fillRect(x,y,w,h){if(this.fillStyle==='#070b11')canvas.timers.push({x:x+w*.5,bottom:y+h})},
   stroke(){canvas.strokes.push([this.strokeStyle,this.globalAlpha])},
   drawImage(el){if(el.width===320&&el.height===320)canvas.strokes.push(['ball',1])}
 },{get:(t,k)=>t[k]??(()=>{})});
 canvas.getContext=()=>ctx;
 return canvas
}
globalThis.document={createElement:surface};
const scene=new Scene(),arena=makeArena(scene,{}),canvas=surface(),cpu=makeFallback(canvas,{});
const camera=new PerspectiveCamera(34,1.4,.1,130),ray=new Raycaster();
const game=new Game(home.slice(0,5),visitors(fresh()));
game.replay=true;
for(const p of game.players)p.practiceHidden=true;
for(const side of [1,-1])for(const reverse of [false,true,false]){
 const pane=scene.getObjectByName('Backboard '+side),mount=scene.getObjectByName('Stanchion '+side);
 const [glass,lines]=pane.children;
 const target=new Vector3(12.82*side,3.425,0);
 camera.position.set(side*(reverse?17.2:7.8),4.4,3.45);
 camera.lookAt(target);camera.updateMatrixWorld();
 const left=camera.position.x< -12.82,right=camera.position.x>12.82;
 camera.userData.ghost=left;camera.userData.behindGlass=right;
 Object.assign(game.ball,{x:12.425*side,z:0,y:3.05,owner:-1});
 arena.update(game.time,game.shotClock,game.ball,left,right,game);
 scene.updateMatrixWorld(true);
 assert.equal(mount.visible,!reverse);assert(pane.visible&&glass.visible&&lines.visible);
 assert.equal(glass.material.side,DoubleSide);
 assert(glass.material.opacity>.3&&glass.material.opacity<=1);
 assert(lines.material.opacity>.75&&lines.count===10);
 ray.set(camera.position,target.clone().sub(camera.position).normalize());
 assert(ray.intersectObject(glass).length);
 for(const [height,z] of [[3.965,0],[3.43,.905],[3.263,.289],[3.263,-.289],[3.49,0],[2.916,0]]){
   const aim=new Vector3(side*(Math.abs(z)===.289||height===3.49?12.805:12.82),height,z);
   ray.set(camera.position,aim.sub(camera.position).normalize());
   assert(ray.intersectObject(lines).length);
 }
 canvas.strokes.length=0;
 cpu.draw(game,camera,448,320,1,-1,1/60);
 const commands=canvas.strokes;
 const ball=commands.findIndex(([kind])=>kind==='ball');
 assert(ball>=0);
 for(const color of ['#e8f1fa','#fffaf0']){
   const index=commands.findLastIndex(([kind,alpha])=>kind===color&&alpha>.75);
   assert(index>=0&&reverse===(index>ball),side+' '+reverse+' '+color);
 }
 assert(commands.slice(ball+1).some(([kind])=>kind==='#ff5921'))
}
console.log('PASS: both baskets, reverse glass, frame, square, near rim and restoration');
// In the low replay view the 2D shot clock must clear even the uphill
// corner of a projected (sloping) backboard.
for(const side of [-1,1])for(const z of [-6.25,6.25]){
 camera.position.set(10.14*side,.76,z);
 camera.lookAt(12.405*side,2.57,0);camera.updateMatrixWorld();
 camera.userData.ghost=camera.userData.behindGlass=false;
 Object.assign(game.ball,{x:12.425*side,z:0,y:3.05});
 canvas.timers.length=0;
 cpu.draw(game,camera,448,320,1,-1,1/60);
 const pos=new Vector3(12.92*side,4.36,0).project(camera);
 const tile=canvas.timers.find(t=>Math.abs(t.x-(pos.x+1)*224)<1);
 assert(tile);
 for(const edge of [-.93,.93]){
   const upper=new Vector3(12.82*side,3.965,edge).project(camera);
   assert(tile.bottom<(1-upper.y)*160)
 }
}
console.log('PASS: low camera shot clock above both ends of upper rail');
