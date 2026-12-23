import assert from 'node:assert/strict';
import {Booth,boothDefaults,readBoothSettings,writeBoothSettings} from '../booth.js';

const key='fastbreak.booth.1';
const career='fastbreak.kr.1',saved='untouched';
const store=new Map([[career,saved]]);
const sound={enable(){},duck(){}};
const mixer=()=>new Booth(sound,()=>{});
const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
try{
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
  getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)
 }});
 const prefs=readBoothSettings();
 assert.deepEqual(prefs,boothDefaults);
 prefs.voice=false;
 assert.equal(mixer().cfg.voice,true); // discarded edits never reach a game
 store.set(key,'{"captions":false,"fx":false,"volume":0}');
 assert.deepEqual(readBoothSettings(),{...boothDefaults,captions:false,fx:false,volume:0});
 const settings={autoReplay:false,voice:false,captions:true,analysis:false,fx:false,volume:.32};
 assert.ok(writeBoothSettings(settings));
 const game=mixer();
 assert.deepEqual(game.cfg,settings);
 game.set('voice',true);
 assert.deepEqual(readBoothSettings(),{...settings,voice:true});
 assert.equal(store.get(career),saved);
 assert.equal(store.size,2);
 store.set(key,'{');
 assert.deepEqual(readBoothSettings(),boothDefaults);
 store.set(key,'{"captions":"false","volume":5,"unknown":3}');
 assert.deepEqual(readBoothSettings(),{...boothDefaults,volume:1});
 localStorage.setItem=()=>{throw Error('quota')};
 assert.equal(writeBoothSettings(settings),false);
 assert.deepEqual(mixer().cfg,settings);
 localStorage.setItem=(k,v)=>store.set(k,v);
 assert.ok(writeBoothSettings(boothDefaults));
 assert.deepEqual(mixer().cfg,boothDefaults);
 assert.equal(store.get(career),saved)
}finally{
 if(original)Object.defineProperty(globalThis,'localStorage',original);
 else delete globalThis.localStorage
}
console.log('PASS: shared broadcast settings, interrupted writes, defaults and career isolation');
