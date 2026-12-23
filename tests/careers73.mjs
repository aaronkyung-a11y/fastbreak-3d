import assert from 'node:assert/strict';
import {franchises,slotKey,selectClub,fresh} from '../league.js';
import {records,recordKey,emptySlot,openCareer,erase,ChangedRecord,lastClub,lastRecord} from '../careers.js';
class Storage {
 data=new Map();
 get length(){return this.data.size}
 key(i){return [...this.data.keys()][i]??null}
 getItem(k){return this.data.get(k)??null}
 setItem(k,v){
   if(this.full)throw new DOMException('full','QuotaExceededError');
   this.data.set(k,String(v))
 }
 removeItem(k){this.data.delete(k)}
}
const storage=new Storage();
const fixed=[['fastbreak.booth.1','{"volume":0.4}'],['fastbreak.kr.10','other game'],['fastbreak.kr.1.save.02','unrelated'],['fastbreak.kr.1.club.2.save.0','x']];
for(const [k,v] of fixed)storage.setItem(k,v);
assert.deepEqual(records(storage),[]);
const make=(team,season=1)=>{
 selectClub(team);const club=fresh();club.season=season;
 return {club,started:season>1,game:season>1?{quarter:3,score:[23,35],finished:false}:null}
};
const legacy=make(0,3);delete legacy.club.team;legacy.club.cash=8090;legacy.club.roster.push('s2');
storage.setItem(slotKey(0),JSON.stringify(legacy));
storage.setItem(lastClub,'0');
let slot=records(storage)[0];
assert.equal(slot.info.season,3);assert.equal(slot.info.quarter,3);
assert.equal(slot.number,1);assert.equal(slot.team,0);
assert.deepEqual(openCareer(storage,slot).old,legacy);
for(const {key} of franchises){
 if(key!==0)openCareer(storage,emptySlot(records(storage),key)).save(make(key,2));
 const original=storage.getItem(slotKey(key));
 const nextSlot=emptySlot(records(storage),key);
 assert.equal(nextSlot.number,2);
 const a=openCareer(storage,nextSlot);
 assert.equal(a.old,null);
 const initial=make(key);a.save(initial);
 assert.equal(storage.getItem(slotKey(key)),original);
 assert.equal(records(storage)[0].key,nextSlot.key);
 assert.equal(records(storage)[0].info.cash,6500);
 const snapshot=storage.getItem(nextSlot.key);
 a.save(initial);assert.equal(storage.getItem(nextSlot.key),snapshot);
 assert.equal(records(storage)[0].info.players,9);
 const loaded=openCareer(storage,records(storage)[0]);
 assert.deepEqual(loaded.old.club,initial.club);
 initial.club.cash=4100;
 loaded.save(initial);
 assert.equal(a.stale(),true);
 assert.throws(()=>a.save(make(key)),ChangedRecord);
 const current=records(storage)[0];
 const restart=openCareer(storage,current,true);
 assert.equal(restart.old,null);
 // Cancel, load error and quota failure all leave the old season unchanged.
 assert.equal(storage.getItem(current.key),current.raw);
 storage.full=true;
 assert.throws(()=>restart.save(make(key)),{name:'QuotaExceededError'});
 assert.equal(storage.getItem(current.key),current.raw);
 storage.full=false;
 restart.save(make(key));
 assert.equal(records(storage)[0].info.cash,6500);
 assert.equal(storage.getItem(slotKey(key)),original);
 assert.throws(()=>erase(storage,current),ChangedRecord);
 assert.throws(()=>openCareer(storage,current,true),ChangedRecord);
 erase(storage,records(storage)[0]);
 assert.equal(storage.getItem(current.key),null);
 assert.throws(()=>restart.save(make(key)),ChangedRecord);
 assert.equal(storage.getItem(slotKey(key)),original);
 assert.equal(emptySlot(records(storage),key).number,2)
}
assert.equal(records(storage).length,4);
assert.equal(storage.getItem(lastRecord),null);
assert.equal(storage.getItem(slotKey(0)),JSON.stringify(legacy));
storage.setItem(recordKey(2,2),'{');
let bad=records(storage).find(s=>s.team===2&&s.number===2);
assert.equal(bad.info,null);
assert.equal(emptySlot(records(storage),2).number,3);
assert.throws(()=>openCareer(storage,bad));
const stale=openCareer(storage,bad,true);
storage.setItem(bad.key,'changed in another tab');
assert.throws(()=>stale.save(make(2)),ChangedRecord);
assert.equal(storage.getItem(bad.key),'changed in another tab');
assert.throws(()=>erase(storage,{...bad,key:'fastbreak.booth.1'}),ChangedRecord);
for(const [k,v] of fixed)assert.equal(storage.getItem(k),v);
console.log('PASS: 4 independent clubs, legacy data, keep, reset, delete, quota failure, abandoned launch, stale tabs and unrelated keys');
