import {franchises,slotKey} from './league.js';

// Slot one keeps the original key, including Seoul careers made before V7.2.
// Each record stands on its own. A missing index or interrupted launch cannot orphan it.
export const lastClub='fastbreak.lastClub',lastRecord='fastbreak.lastRecord';
export function recordKey(team,number){
 if(!Number.isInteger(team)||!franchises[team]||!Number.isSafeInteger(number)||number<1)
   throw new RangeError('Invalid career');
 return slotKey(team)+(number===1?'':'.save.'+number)
}
function unpack(raw,team){
 try{
   const {club,started,game,savedAt}=JSON.parse(raw);
   if(!Array.isArray(club.roster)||club.roster.length<5||(club.team??0)!==team)return null;
   return {season:club.season,round:club.round,cash:club.cash,players:club.roster.length,
     quarter:started&&!game?.finished?game?.quarter:0,savedAt:Number(savedAt)||0}
 }catch{return null}
}
export function records(store){
 const keys=new Set();
 for(let i=0;i<store.length;i++){
   const key=store.key(i);
   if(key?.startsWith('fastbreak.kr.1'))keys.add(key)
 }
 const result=[];
 for(const {key:team} of franchises){
   const first=slotKey(team),prefix=first+'.save.';
   for(const key of keys){
     const number=key===first?1:key.startsWith(prefix)?Number(key.slice(prefix.length)):0;
     if(!Number.isSafeInteger(number)||number<1||recordKey(team,number)!==key)continue;
     const raw=store.getItem(key);
     if(raw!==null)result.push({key,team,number,raw,info:unpack(raw,team)})
   }
 }
 const last=store.getItem(lastRecord)||slotKey(Number(store.getItem(lastClub)));
 return result.sort((a,b)=>Number(b.key===last)-Number(a.key===last)||
   (b.info?.savedAt||0)-(a.info?.savedAt||0)||a.team-b.team||a.number-b.number)
}
export function emptySlot(list,team){
 const taken=new Set(list.filter(s=>s.team===team).map(s=>s.number));
 let number=1;while(taken.has(number))number++;
 return {team,number,key:recordKey(team,number),raw:null}
}
export class ChangedRecord extends Error{}
function check(store,slot){
 if(recordKey(slot.team,slot.number)!==slot.key||store.getItem(slot.key)!==slot.raw)throw new ChangedRecord()
}
export function erase(store,slot){
 check(store,slot);
 store.removeItem(slot.key);
 try{if(store.getItem(lastRecord)===slot.key)store.removeItem(lastRecord)}catch{}
}
export let career;
export function openCareer(store,slot,restart=false){
 check(store,slot);
 const old=restart||slot.raw===null?null:JSON.parse(slot.raw);
 if(old&&!unpack(slot.raw,slot.team))throw new ChangedRecord();
 let previous=slot.raw,body=null,first=true;
 career={
   old,number:slot.number,
   stale(){return store.getItem(slot.key)!==previous},
   save(state){
     if(this.stale())throw new ChangedRecord();
     if(state.club.team!==slot.team)throw new Error('Wrong team');
     const next=JSON.stringify(state);
     if(next===body)return;
     // Exactly one setItem replaces the selected save after a successful boot.
     // A failed write (e.g. quota) leaves the previous season fully intact.
     const saved=next.slice(0,-1)+',"savedAt":'+Date.now()+'}';
     store.setItem(slot.key,saved);
     previous=saved;body=next;
     if(first){
       first=false;
       try{store.setItem(lastRecord,slot.key);store.setItem(lastClub,String(slot.team))}catch{}
     }
   }
 };
 return career
}
