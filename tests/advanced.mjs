// Validate transitions on the same live simulation, skeletal IK and pose
// interpolation used in a match. This test does not require a WebGL context.
import assert from 'node:assert/strict';
import {Scene,Vector3} from '../three.module.js';
import {makeAthletes} from '../players.js';
import {Game} from '../sim.js';
import {fresh,home,visitors} from '../league.js';
import {makeRep,advancedGroup,shortcuts} from '../skills.js';
import {Playhead,ReplayTape} from '../replay.js';
import {shootingHand} from '../shooting.js';

let seed=314159;
Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const dt=1/60,scene=new Scene(),avatars=makeAthletes(scene),point=new Vector3();
const summary={live:0,replay:0,releases:0,maxGap:0};
function checkContact(g,step,hero){
  avatars.update(g.players,g.ball,step,g.time,false,g);
  const p=g.players[hero],ball=g.ball;
  const release=(g.phase==='shot'||g.phase==='free')&&g.flight?.time<1e-6&&g.flight.from===hero;
  if(!release&&ball.owner!==hero)return;
  if(!release&&p.action==='dribble'&&ball.y<1.07*p.data.height/195)return;
  const mesh=scene.getObjectByName(p.data.name);
  mesh.updateMatrixWorld(true);
  const hand=shootingHand(p.data)*(p.style==='reverse'?-1:1);
  let gap=Infinity;
  for(const joint of release?[hand===1?7:13]:[7,13]){
    for(const [y,z,r] of [[0,0,.04],[-.078,.013,.014],[-.126,.016,.012],[-.171,.021,.009]]){
      point.set(0,y,z).applyMatrix4(mesh.skeleton.bones[joint].matrixWorld);
      gap=Math.min(gap,point.distanceTo(ball)-r-.125);
    }
  }
  if(release)summary.releases++;
  summary[g.replay?'replay':'live']++;
  summary.maxGap=Math.max(summary.maxGap,gap);
  assert(Math.abs(gap)<.042,[p.data.name,p.style,p.action,g.time,gap].join(' '));
}
assert.equal(shootingHand(home[1]),-1);
assert.equal(shootingHand(home[2]),1);
for(const [n,id] of advancedGroup[1].entries())assert.equal(shortcuts[n+6],id);
for(const id of [...advancedGroup[1],'jumper','layup','reverse','double','stepback']){
  for(const data of [home[1],home[2]]){
    const g=makeRep(fresh(),id,data),hero=g.hero,slot=g.players.indexOf(hero),tape=new ReplayTape();
    let bounces,back=1,entered=false,released=false,fake=0,dip=3,opponent=0,left=0,right=0;
    const firstHand=hero.hand;
    avatars.resetPose();
    for(let n=0;n<g.repLength/dt;n++){
      if(n)g.playRep(dt);
      tape.record(g,!n);
      checkContact(g,dt,slot);
      if(g.windup||hero.move){
        entered=true;
        bounces??=g.ball.bounces;
        back=Math.min(hero.fx,back);
        if(id!=='spin'){
          assert.equal(hero.style,id);
          assert.equal(g.ball.bounces,bounces);
          if(id==='pump'&&hero.jump===0){
            fake=Math.max(fake,g.ball.y);
            if(fake>1.84)dip=Math.min(dip,g.ball.y);
            opponent=Math.max(opponent,g.mate.jump);
          }
          if(id==='euro'){
            const {aimX,aimZ,takeoff}=g.windup;
            const lateral=(aimX*hero.vz-aimZ*hero.vx)/takeoff;
            left=Math.min(lateral,left);right=Math.max(lateral,right)
          }
        }else assert.equal(hero.move,id)
      }
      if(id==='spin'&&entered&&!hero.move){
        assert.equal(hero.hand,-firstHand);
        assert.equal(g.ball.bounces,bounces+1);
        assert(back<-.94&&hero.fx>.94);
        break
      }
      if(g.phase==='shot'){released=true;break}
    }
    assert(entered);
    assert.equal(released,id!=='spin');
    if(id==='post')assert(back<-.44,back);
    if(id==='pump')assert(fake>1.84&&dip<1.38&&opponent>.37,[fake,dip,opponent].join(' '));
    if(id==='euro')assert(left<-.8&&right>.8,[left,right].join(' '));
    avatars.resetPose();
    const reel=new Playhead([{frames:tape.recent}]);
    while(reel.running)checkContact(reel.read(dt),dt*reel.rate,slot);
  }
}
// The same shooting shoulder must also release the ball at the foul line.
for(const slot of [1,2]){
  const g=new Game(home.slice(0,5),visitors(fresh())),p=g.players[slot],tape=new ReplayTape();
  g.phase='free';g.manual=true;g.selected=slot;
  Object.assign(p,{x:8.09,z:0,vx:0,vz:0,fx:1,fz:0,action:'freeReady',freeThrow:true});
  Object.assign(g.ball,{owner:slot,x:p.x+.34,y:1.15,z:0});
  g.whistle={stage:'ready',kind:'shooting',total:2,attempt:1,from:slot,team:0,t:0,
    shooter:p.data.name,shooterId:p.data.id};
  avatars.resetPose();
  for(let i=0;i<60;i++){
    g.step(dt);tape.record(g,!i);
    checkContact(g,dt,slot);
    if(g.whistle.stage==='flight')break
  }
  assert.equal(g.whistle.stage,'flight');
  assert.equal(Math.sign(g.ball.z),shootingHand(p.data));
  avatars.resetPose();
  const reel=new Playhead([{frames:tape.recent}]);
  while(reel.running)checkContact(reel.read(dt),dt*reel.rate,slot)
}
assert(summary.live>220&&summary.replay>400&&summary.releases>=16);

// A live manual spin may be chained to an automatic shot. The pickup
// cannot interrupt the transfer and the shot must use the receiving hand.
for(const id of ['euro','post','pump']){
  const g=new Game(home.slice(0,5),visitors(fresh())),a=g.players[0];
  g.manual=true;
  Object.assign(a,{x:9.04,z:.22,vx:0,vz:0,fx:1,fz:0,beat:0});
  g._carry();
  assert(g.dribble('spin'));
  assert(g.shoot(.97,id));
  let gathered=false;
  for(let n=0;n<145&&g.phase==='live';n++){
    g.step(dt);
    if(g.windup){
      assert.equal(a.hand,-1);
      assert.equal(g.windup.style,id);
      assert.equal(a.move,'');
      gathered=true
    }
  }
  assert(gathered);
  assert.equal(g.phase,'shot');
  assert(['layup','jumper'].includes(g._shotStyle(a,2.8,.79,2,id)));
  if(id!=='pump')assert.equal(g._shotStyle(a,5,10,2,id),'jumper')
}
console.log('OK: spins, Eurosteps, pump fakes, hook shots, left/right releases',summary);
