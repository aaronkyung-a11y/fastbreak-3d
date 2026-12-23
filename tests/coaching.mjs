import assert from 'node:assert/strict';
import {Game} from '../sim.js';
import {fresh,home,visitors,opponent} from '../league.js';
import {register} from '../table.js';
import {scout,readCourt,coverSlot,weakRoute,lateRead,assessAway,beginTrip} from '../coaching.js';
import {checkReach} from '../whistle.js';

let state=278;
Math.random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
const spot=(p,x,z)=>Object.assign(p,{x,z,vx:0,vz:0,action:'idle'});
function game(){
  const c=fresh(),v=visitors(c),g=new Game(home.slice(0,5),v);
  register(g,c,v,opponent(c),true);
  Object.assign(g,{offense:'pick',awayDefense:'man',held:.52,time:2,half:2.1,movesInTrip:2});
  g.ball.y=1.34;
  for(const p of g.players.slice(5))spot(p,12,5.9);
  spot(g.players[0],5.2,0);
  spot(g.players[4],6,.75);
  scout(g);
  return g
}
function read(g,key){
  const p=g.players[g.ball.owner],b=g.players[g._nearest(p)];
  assert.ok(readCourt(g,p,b),key);
  assert.equal(g.read.key,key)
}
// The same ball-screen play must produce a different answer against
// drop coverage, an open roll and a trailing defender.
{
  const g=game();
  spot(g.players[5],7.7,0);
  read(g,'pullup');
  assert.equal(g.windup.style,'pullup')
}
{
  const g=game();
  g.half=2.82;
  spot(g.players[5],5.7,-1.3);
  spot(g.players[4],9.28,1);
  read(g,'roll');
  assert.equal(g.windup.to,4)
}
{
  const g=game();
  g.half=2.96;
  spot(g.players[5],5,.93);
  read(g,'turn');
  assert.ok(g.drive>g.held)
}
{
  const g=game();
  spot(g.players[0],8,0);
  spot(g.players[1],7,5.7);
  spot(g.players[2],10,2.6);
  spot(g.players[5],8.7,-.74);
  spot(g.players[9],8.7,.74);
  read(g,'kick');
  assert.equal(g.windup.to,1)
}
{
  const g=game();
  spot(g.players[0],5.5,-.6);
  spot(g.players[4],5.7,.4).action='screen';
  spot(g.players[5],5.87,1.28);
  spot(g.players[9],6.4,-1);
  scout(g);scout(g);
  assert.equal(coverSlot(g,0),4);
  assert.equal(coverSlot(g,4),0);
  assert.equal(g.readStats[1].switch,1);
  g._possession(1);
  assert.equal(coverSlot(g,0),0)
}
{
  const g=game();
  g.offense='motion';g.half=.6;scout(g);
  const c=g.scheme.cut,q=g.players[c.wing],pin=g.players[c.big];
  assert.deepEqual(weakRoute(g,pin,false),[c.x,c.z]);
  spot(pin,c.x,c.z).action='screen';
  spot(q,c.x-.5,c.z+.85);
  spot(g.players[5+c.wing],c.x+.5,c.z+.75);
  scout(g);
  assert.equal(g.readStats[0].screen,1);
  g.half=c.release+.2;
  spot(g.players[5+c.wing],5.2,-3.1);
  spot(q,10,2).vx=2.2;
  read(g,'backdoor');
  assert.equal(g.windup.to,c.wing)
}
{
  const g=game();
  g.ball.owner=4;g.passes=1;
  spot(g.players[4],11,1.8);
  spot(g.players[5],11.6,1.9);
  read(g,'post');
  assert.equal(g.windup.style,'post')
}
{
  const g=game(),p=g.players[0];
  Object.assign(g,{quarter:4,score:[21,21],clock:7,shotClock:17});
  assert.ok(lateRead(g,p));
  assert.equal(g.read.key,'last');
  g.clock=.92;
  assert.ok(lateRead(g,p));
  assert.equal(g.windup.kind,'shot')
}
{
  const g=game();
  Object.assign(g,{quarter:4,score:[18,21],clock:6,shotClock:17});
  assert.ok(lateRead(g,g.players[0]));
  assert.equal(g.read.key,'chase');
  assert.equal(g.windup.points,3)
}
// Intentional contact requires the live ball and a defender close enough
// to reach it. Only the fifth and subsequent team fouls award free throws.
for(const fouls of [2,4]){
  const g=game();
  Object.assign(g,{quarter:4,score:[20,19],clock:7,shotClock:17,teamFouls:[0,fouls],foulPeriod:4});
  assert.ok(lateRead(g,g.players[0]));
  assert.equal(g.read.key,'hold');
  Object.assign(g.ball,{x:5.36,z:0,y:1.1});
  scout(g);
  assert.equal(checkReach(g,1/60),false);
  spot(g.players[5],5.85,.1);
  scout(g);
  assert.ok(checkReach(g,1/60));
  assert.equal(g.whistle.label,'파울 작전');
  assert.equal(g.teamFouls[1],fouls+1);
  assert.equal(g.whistle.total,fouls===4?2:0);
  g.step(1/60);assert.equal(g.clock,7)
}
{
  const g=game();
  g._start(1);
  Object.assign(g,{quarter:4,score:[20,21],clock:7,shotClock:17,endPlan:'stay'});
  scout(g);assert.equal(g.scheme.chase,-1);
  g.endPlan='foul';scout(g);
  assert.ok(g.scheme.chase>=0&&g.scheme.chase<5);
  g.score=[21,21];scout(g);assert.equal(g.scheme.chase,-1)
}
{
  const g=game();
  g.score=[6,0];assessAway(g);
  assert.equal(g.awayRequest,true);assert.ok(g.awayReason.includes('6'));
  assert.equal(g.sheet.timeout,false);
  g.awayRequest=false;beginTrip(g);
  assert.equal(g.awayDefense,'zone');
  assert.ok(g.coachChange.reason);
  assessAway(g);assert.equal(g.awayRequest,false)
}
console.log('Coaching decisions, switches, late clock, penalty and counter-adjustments passed.');

// Match the application's new Game + Object.assign restore path, including a
// mid-possession save from before the coaching and opponent-timeout fields.
function restored(g,legacy=false){
  const plain=JSON.parse(JSON.stringify(g)),c=fresh(),v=visitors(c);
  if(legacy){
    for(const key of ['scheme','read','readStats','opposition','awayReason','awayRequest','coachChange','endPlan'])delete plain[key];
    for(const key of ['awayHalf','awayTaken','timeoutTeam'])delete plain.sheet[key];
  }
  const h=Object.assign(new Game(home.slice(0,5),v),plain);
  register(h,c,v,opponent(c),true);
  return h
}
{
  let g=game();
  Object.assign(g,{quarter:3,score:[24,19],trip:29,clock:38,half:1.22});
  g=restored(g,true);
  g.step(1/60);
  assert.equal(g.scheme.trip,29);
  assert.equal(g.opposition.run,0);
  assert.ok(!g.awayRequest&&!g.sheet.timeout);
  for(let i=0;i<1200&&g.trip===29;i++)g.step(1/60);
  assert.ok(g.trip>29,'resumed from an old live possession')
}
{
  let g=game();
  g.score=[6,0];
  g.openWindow('goal');
  assert.equal(g.sheet.timeoutTeam,1);
  assert.equal(g.sheet.timeout,true);
  assert.equal(g.sheet.awayTaken,1);
  g=restored(g);
  const {clock,shotClock,time}=g;
  g.step(.5);
  assert.deepEqual([g.clock,g.shotClock,g.time],[clock,shotClock,time]);
  g.sheet.timeout=false;
  g.step(.1);
  assert.ok(g.clock<clock);
  assert.equal(g.sheet.awayTaken,1)
}
console.log('Live legacy save, opponent timeout and resume passed.');
