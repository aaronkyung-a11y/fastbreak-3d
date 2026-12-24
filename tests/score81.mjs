import assert from 'node:assert/strict';
import {Game} from '../sim.js';
import {fresh,home,visitors,opponent} from '../league.js';
import {register} from '../table.js';
import {Highlights,signal} from '../telecast.js';
import {ReplayTape} from '../replay.js';
import {Broadcast} from '../camera.js';
import {makeAthletes} from '../players.js';
import {advancePortrait,scorerPortrait} from '../director.js';
import {PerspectiveCamera,Vector3,Scene} from '../three.module.js';

let seed=7651;
Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const club=fresh(),away=visitors(club),tape=new ReplayTape(),auto=new Highlights();
const game=new Game(home.slice(0,5),away,(type,text)=>{
 tape.mark(type,text,game,signal(game,type,text,tape.recent));
});
register(game,club,away,opponent(club),false);
const camera=new PerspectiveCamera(32,1,.1,120);
const scene=new Scene(),rig=makeAthletes(scene),lens=new Broadcast();
const head=new Vector3(),screen=new Vector3();
const teams=new Set(),kinds=new Set();
let shots=0,views=0;
function check(g,clip){
 const before=JSON.stringify(g),shot=scorerPortrait(g,clip);
 assert(shot);
 assert(shot.scorerShot.duration>=1.1&&shot.scorerShot.duration<=1.4);
 const hero=shot.players[shot.scorerShot.index];
 assert.equal(hero.data.id,clip.meta.id);
 assert.equal(hero.team,clip.meta.team);
 assert(!hero.practiceHidden);
 teams.add(hero.team);kinds.add(clip.meta.kind);
 // Reject a late ticket, substitution, a new possession, a trip to the
 // line and a player-controlled match even with the same score and time.
 const bad=[
   {manual:true},{replay:true},{training:true},{active:false},{clock:.1},
   {quarter:g.quarter+1},{sheet:{timeout:true}},{whistle:{stage:'dead'}},
   {time:clip.at+.93},{cheer:{start:clip.at-.1}},{score:[0,0]},
   {trip:g.trip+1},{possession:clip.meta.team},{phase:'pass'},
   {flight:{fromGoal:false}},{players:g.players.filter(p=>p.data.id!==hero.data.id)}
 ];
 for(const change of bad)assert.equal(scorerPortrait({...g,...change},clip),null);
 assert.equal(scorerPortrait(g,{...clip,frames:[]}),null);
 assert.equal(scorerPortrait(g,{...clip,type:'steal'}),null);
 const target=new Vector3();
 let peak=0;
 rig.resetPose();
 for(let i=0;i<=36;i++){
   const t=shot.time;
   const u=advancePortrait(shot,i===0?0:shot.scorerShot.duration/36);
   const dt=shot.time-t;
   peak=Math.max(peak,hero.scorerReaction);
   assert(Math.abs(u-i/36)<1e-6);
   rig.update(shot.players,shot.ball,dt,shot.time,false,shot);
   rig.headAt(shot.scorerShot.index,head);
   for(const aspect of [.43,.67,1.35,1.95,2.61]){
     lens.frame(camera,shot,3,aspect,dt,1,false,head);
     assert.equal(lens.kind,8);
     screen.copy(head).project(camera);
     assert(Math.abs(screen.x)<.22&&screen.y>.23&&screen.y<.35&&screen.z<1);
     // Include the crown and full jaw on narrow phones and wide monitors.
     for(const dy of [.15,-.14]){
       target.copy(head);target.y+=dy;target.project(camera);
       assert(target.y<.83&&target.y>-.34);
     }
     views++
   }
   // Simulate a skip at any moment, with the lens returning directly
   // to the active inbound rather than following a previous scorer.
   if(i%9===0){
     lens.frame(camera,g,3,1.8,0,1,true);
     screen.set(g.ball.x,g.ball.y,g.ball.z).project(camera);
     assert(Math.abs(screen.x)<.9&&Math.abs(screen.y)<.89&&screen.z<1);
   }
 }
 assert(peak>.95&&hero.scorerReaction===0);
 assert.equal(JSON.stringify(g),before);
 shots++
}
for(let i=0;i<22000&&!game.finished;i++){
 const added=tape.advance(game,1/60);
 const clip=auto.consider(game,added?tape.clips[0]:null,true);
 if(clip&&game.phase==='inbound')check(game,clip);
 if(game.sheet.timeout)game.sheet.timeout=false;
 if(game.breakTime)game.nextQuarter();
 if(teams.size===2&&kinds.has('dunk')&&kinds.has('three')&&shots>=4)break
}
rig.dispose();
assert(teams.size===2&&shots>=4&&kinds.has('dunk')&&kinds.has('three'));
console.log('PASS: isolated scorer close-ups and inbound cuts', {shots,views});
