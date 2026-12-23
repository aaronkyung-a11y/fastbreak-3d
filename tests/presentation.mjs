import assert from 'node:assert/strict';
import {PerspectiveCamera,Vector3} from '../three.module.js';
import {Game} from '../sim.js';
import {fresh,home,visitors} from '../league.js';
import {makeRep} from '../skills.js';
import {Broadcast} from '../camera.js';
import {walkOn,advanceWalk} from '../opening.js';
import {rimStrike,reboundPath} from '../rim.js';
import {broadcastLine} from '../commentary.js';
import {register,openWindow} from '../table.js';
const club=fresh(),opponent=visitors(club);
const game=new Game(home.slice(0,5),opponent);
register(game,club,opponent,1,true);
const before=JSON.stringify(game),scene=walkOn(game),cam=new PerspectiveCamera(35,1,.1,150);
const broadcast=new Broadcast(),pt=new Vector3();
for(let i=1;i<=279;i++){
 advanceWalk(scene,1/60);
 for(const aspect of [.46,1.83,2.27]){
  broadcast.frame(cam,scene,3,aspect,1/60,1,false);
  const p=scene.players[0];
  pt.set(p.x,p.data.height*.01-.16,p.z).project(cam);
  assert(Math.abs(pt.x)<.85&&Math.abs(pt.y)<.94)
 }
}
assert.equal(before,JSON.stringify(game));
for(const k of ['dunk','twohand','alley']){
 const g=makeRep(fresh(),k),p=g.hero;
 let count=0,landed=0,last=0;
 for(let i=1;i<=g.repLength*60;i++){
  g.playRep(1/60);
  if(p.hang){
    assert(p.jump>=0&&p.jump<=p.hang.height+.0001);
    assert(Math.abs(p.jump-last)<.085);count++
  }
  if(count&&!p.jump&&!landed)landed=i;
  last=p.jump
 }
 assert(count>=24&&landed>0,k);
 assert.equal(landed,({dunk:84,twohand:90,alley:129})[k]);
}
for(const d of [-1,1])for(let j=0;j<720;j++){
 const b={x:d*(j%12-.08),z:4*Math.sin(j*.144)},r=rimStrike(b,d,j*Math.PI/360,j%2);
 assert(Math.abs(Math.hypot(Math.hypot(r.x-d*12.425,r.z)-.226,r.y-3.05)-.133)<1e-6);
 const f={...r,iron:r,y0:2.84,x0:b.x,z0:b.z,duration:1.12,lift:1.51,points:j%2?3:2};
 const carom=reboundPath(f,r,d,Math.sin(j));
 assert(carom.duration>0&&carom.duration<1.2&&Math.abs(carom.x)<14&&Math.abs(carom.z)<7.5)
}
game.sheet.timeoutTeam=1;game.awayReason='서울 6점 연속 득점 차단';
const line=broadcastLine(game,'timeout','',{away:'부산'});
assert(line.call.startsWith('부산')&&line.analysis.includes('연속'));
game.read={key:'kick'};assert(broadcastLine(game,'read').analysis.includes('반대쪽'));
for(const q of [1,2,3,4,5,6]){
 game.quarter=q;game.clock=13;game.possession=0;game.phase='drop';game.flight={};
 let n=0;
 for(let i=0;i<5;i++){
   game.awayRequest=true;
   openWindow(game,'goal');
   if(game.sheet.timeout){n++;assert(game.flight.stopped);game.sheet.timeout=false}
 }
 assert.equal(n,[0,2,0,3,0,1,1][q]);
}
console.log('OK: pregame, three landings, 1440 rim paths, timeout calls and quotas');
