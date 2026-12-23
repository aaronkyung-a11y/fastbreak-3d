// Run with node tests/broadcast.mjs. No audio device is required.
import assert from 'node:assert/strict';
import {Game} from '../sim.js';
import {fresh,home,visitors} from '../league.js';
import {createOutro,stepOutro} from '../outro.js';
import {Booth} from '../booth.js';

let seed=61431;
Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const makeGame=onEvent=>new Game(home.slice(0,5),visitors(fresh()),onEvent);
for(const made of [true,false]){
  const events=[],g=makeGame(type=>events.push(type));
  g.manual=true;g.clock=.5;g.score=[11,13];
  let clip;
  g.onInterval=t=>{
    clip={...t,players:t.players.map(p=>({...p})),ball:{...t.ball},score:t.score.slice(),
      phase:'end',flight:null,windup:null,whistle:null,outro:createOutro(t),manual:false,active:false};
  };
  assert(g.shoot(.95,'jumper'));
  for(let n=0;n<180&&g.active;n++){
    g.step(1/60);
    if(g.phase==='shot'){g.flight.made=made;g.flight.foul=null}
  }
  assert.deepEqual(events.filter(e=>e!=='last'),['shoot','horn',made?'score':'miss','quarter']);
  assert(g.breakTime);
  assert.deepEqual(g.score,[made?14:11,13]);
  assert.deepEqual(g.periods[0],g.score);
  const frozen=JSON.stringify(g);
  for(let n=0;n<340;n++){
    stepOutro(clip,1/60);
    assert(clip.ball.y>=.12);
    assert(clip.players.every(p=>Number.isFinite(p.x+p.z+p.jump+p.fx+p.fz)));
  }
  assert.equal(JSON.stringify(g),frozen);
  assert(g.nextQuarter());assert(!g.periodHorn);
}
{
  const g=makeGame();
  g.clock=.01;g.quarter=4;g.score=[31,31];g.step(1/60);
  assert(g.breakTime&&g.nextQuarter());assert.equal(g.quarter,5);
  g.clock=.01;g.score[0]+=2;g.step(1/60);
  assert(g.finished&&!g.nextQuarter());
}
let t=0;
Object.defineProperty(globalThis,'performance',{value:{now:()=>t},configurable:true});
globalThis.SpeechSynthesisUtterance=class{constructor(text){this.text=text}};
const ctx={home:'서울',away:'부산'};
for(const count of [2,1,0]){
  const audio=[],captions=[],voices=[{name:'A',lang:'ko-KR',localService:true},{name:'B',lang:'ko-KR',localService:true}].slice(0,count);
  globalThis.speechSynthesis=count?{getVoices:()=>voices,speak(u){audio.push(u);u.onstart()},cancel(){}}:undefined;
  const b=new Booth({enable(){},duck(){}},x=>captions.push(x));
  const g=makeGame();
  if(!count)b.set('captions',false); // restore text automatically without a voice engine
  b.start(g,ctx,1);
  assert.equal(captions.at(-1).role,'call');
  t+=1700;audio[0]?.onend();t+=1500;b.tick();t+=200;b.tick();
  assert.equal(captions.at(-1).role,'analysis');
  if(count){
    assert.equal(audio.length,2);assert.notEqual(audio[0].rate,audio[1].rate);
    assert.notEqual(audio[0].pitch,audio[1].pitch);
    assert.equal(audio[0].voice===audio[1].voice,count===1);
  }else assert.equal(audio.length,0);
  b.event(g,'quarter','');t+=420;b.tick();
  assert.equal(captions.at(-1).role,'call');
  assert.match(captions.at(-1).text,/쿼터/);
  b.stop();assert.equal(captions.at(-1),null);
  t+=2000;b.tick();assert.equal(b.current,null);
}
console.log('Buzzer, final shot, cutaway isolation, overtime, narration and captions passed.');
