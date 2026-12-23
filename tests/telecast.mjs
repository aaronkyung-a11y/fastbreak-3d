import assert from 'node:assert/strict';
import {Game} from '../sim.js';
import {register} from '../table.js';
import {fresh,home,visitors,opponent} from '../league.js';
import {Highlights,signal,reelPlan,reelSpeed,teamTalk,talkFrame,nextAngle} from '../telecast.js';
import {ReplayTape,Playhead} from '../replay.js';
import {Broadcast} from '../camera.js';
import {Vector3,PerspectiveCamera} from '../three.module.js';
let seed=7651;
Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const club=fresh(),away=visitors(club),tape=new ReplayTape(),auto=new Highlights();
const g=new Game(home.slice(0,5),away,(type,text)=>{
  const meta=signal(g,type,text,tape.recent);
  tape.mark(type,text,g,meta)
});
register(g,club,away,opponent(club),false);
const lens=new Broadcast(),camera=new PerspectiveCamera(32,1,.1,135),point=new Vector3();
let seen=0,frames=0,reactions={},reels={},worst=0;
function testClip(c){
 const before=JSON.stringify(g),plan=reelPlan(c);
 assert(plan.start<plan.stop);
 assert(['inbound','dead'].includes(g.phase));
 reels[c.meta.kind]=(reels[c.meta.kind]||0)+1;
 let head=new Playhead([c]);
 head.seek(plan.start-head.start);
 do{
   head.rate=reelSpeed(head.start+head.elapsed,plan);
   const f=head.read(1/45);
   f.angleClip=c;
   for(const mode of [5,6,7])for(const aspect of [.49,1.87]){
     lens.frame(camera,f,mode,aspect,.016,1,false);
     const b=f.ball;
     point.set(b.x,b.y,b.z).project(camera);
     worst=Math.max(worst,Math.abs(point.x),Math.abs(point.y));
     assert(Math.abs(point.x)<.98&&Math.abs(point.y)<.98&&Math.abs(point.z)<1);
     frames++;
   }
 }while(head.running&&head.start+head.elapsed<plan.stop);
 assert.equal(JSON.stringify(g),before);
 seen++
}
for(let i=0;i<43000&&!g.finished;i++){
  const added=tape.advance(g,1/60);
  if(added)for(const p of g.players)if(p.reaction?.at>=g.time)
     reactions[p.reaction.kind]=(reactions[p.reaction.kind]||0)+1;
  const clip=auto.consider(g,added?tape.clips[0]:null,true);
  if(clip)testClip(clip);
  if(g.sheet.timeout){
    assert.equal(g.sheet.timeoutTeam,1);
    assert.equal(teamTalk(g).huddle.team,1);
    g.sheet.timeout=false
  }
  if(g.breakTime)g.nextQuarter()
}
assert(g.finished&&seen>=3);
assert.equal(auto.consider(g,tape.clips[0],false),undefined);
const before=JSON.stringify(g),talk=teamTalk(g);
for(let i=0;i<210;i++)talkFrame(talk,1/60);
for(const p of talk.players){
 assert(Math.hypot(p.x-(p.team?6.25:-6.25),p.z+8.76)<1.8);
 assert.equal(Math.hypot(p.vx,p.vz),0)
}
assert.equal(JSON.stringify(g),before);
let idx=3,modes=new Set();
for(let i=0;i<6;i++){modes.add(idx);idx=nextAngle(idx)}
assert(idx===3&&modes.size===6);
console.log({seen,reels,frames,worst,reactions});
// A block cannot take over the screen during its loose-ball sequence.
const scheduler=new Highlights();
const situation=new Game(home.slice(0,5),away);
const defender=situation.players[5];
situation.stats[defender.data.id].blk++;
const meta=signal(situation,'miss',defender.data.name+' 블록슛',[]);
assert.equal(meta.id,defender.data.id);
assert.equal(meta.blocks,1);
const blocked={meta,quarter:1,at:0,frames:Array(6).fill({})};
situation.phase='rebound';
situation.time=.59;
assert(!scheduler.consider(situation,blocked,true));
situation.time=1.4;situation.phase='live';
assert(!scheduler.consider(situation,null,true));
situation.phase='inbound';
// A later throw-in is a different play. The block is manual only.
assert.equal(scheduler.consider(situation,null,true),undefined);
assert(!scheduler.consider(situation,null,true));
// Free throws count toward a player's scoring run but not shooting FG%.
const a=situation.players[0],id=a.data.id;
situation.flight={id,points:2,style:'dunk'};
situation.score=[2,0];
signal(situation,'score','');
situation.score=[3,0];situation.flight={id,points:1};
signal(situation,'free','');
assert.equal(situation.momentum.personal,3);
situation.possession=1;situation.score=[3,2];
situation.flight={id:defender.data.id,points:2,style:'jumper'};
signal(situation,'score','');
assert.equal(situation.momentum.personal,2);
