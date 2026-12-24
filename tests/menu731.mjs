import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const base=new URL('../',import.meta.url);
const read=file=>readFileSync(new URL(file,base),'utf8');
const build=read('sw.js'),screen=read('index.html');
const entry=read('menu.html');
const version=build.match(/const version='([^']+)'/)[1];
assert(screen.includes('V'+version+'<'));
assert(screen.includes('메뉴로 돌아가기'));
assert(screen.includes('새 게임')&&screen.includes('저장 데이터 관리')&&screen.includes('환경설정'));
assert(!entry.includes('localStorage'));
const assets=JSON.parse(build.match(/const files=(\[.*\]);/)[1]);

async function upgrade(scope,oldVer,stale){
 const prefix='fastbreak:'+scope+':',foreign='fastbreak:https://example.com/other/:1.2';
 const names=new Map([[foreign,new Map()]]),events={};
 const caches={
   keys:async()=>[...names.keys()],delete:async key=>names.delete(key),
   async open(key){
     if(!names.has(key))names.set(key,new Map());
     const db=names.get(key);
     return {
       match:async url=>db.get(url)?.clone(),
       put:async(url,res)=>db.set(url,res),
       addAll:async list=>{for(const req of list)db.set(req.url,await fetchResource(req.url))}
     }
   }
 };
 const before=await caches.open(prefix+oldVer);
 await before.put(scope+'index.html',new Response('OLD MATCH'));
 await before.put(scope+'stands.png',new Response('SAME ART'));
 const fetchResource=async url=>{
   const filename=url.slice(scope.length).split('?')[0];
   if(stale&&filename==='index.html')return new Response('OLD MATCH');
   assert(assets.includes(filename),filename);
   return new Response(filename==='index.html'?screen:filename)
 };
 let skipped=false,claimed=false;
 const self={
   registration:{scope},location:new URL(scope),
   addEventListener:(k,fn)=>events[k]=fn,
   skipWaiting:async()=>{skipped=true},
   clients:{claim:async()=>{claimed=true}}
 };
 vm.runInNewContext(build,{self,caches,URL,Request,fetch:fetchResource});
 function life(name){let task;events[name]({waitUntil:p=>task=p});return task}
 if(stale){
   await assert.rejects(life('install'),/Outdated/);
   assert(!skipped&&!claimed&&names.has(prefix+oldVer));return
 }
 await life('install');assert(skipped);
 await life('activate');assert(claimed&&names.has(foreign)&&!names.has(prefix+oldVer));
 function visit(url){
   let task;events.fetch({request:new Request(url),respondWith:p=>task=p});return task
 }
 for(const relative of ['','index.html?menu=731','menu.html','?v=old']){
   const r=await visit(scope+relative);assert.equal(await r.text(),screen)
 }
 assert.equal(await (await visit(scope+'stands.png')).text(),'SAME ART');
 assert.equal(visit('https://example.com/other/index.html'),undefined);
 let msg;events.message({data:{type:'FASTBREAK_MENU_CHECK'},source:{postMessage:m=>msg=m}});
 assert.equal(msg.type,'FASTBREAK_MENU_READY');assert.equal(msg.version,version)
}
await upgrade('https://example.com/fastbreak-3d/','7.2.0',false);
await upgrade('https://example.com/','7.3.0',false);
await upgrade('https://example.com/fastbreak-3d/','7.2.0',true);
await upgrade('https://example.com/fastbreak-3d/','7.3.1',false);
await upgrade('https://example.com/fastbreak-3d/','8.0',false);
const boot=entry.match(/<script>([\s\S]+?)<\/script>/)[1];
for(const old of [false,true]){
 let next=null,extra=false;
 const listeners={};
 const current={postMessage:m=>{assert.equal(m.type,'FASTBREAK_MENU_CHECK');listeners.message({source:current,data:{type:'FASTBREAK_MENU_READY'}})}};
 const sw={
   controller:old?{postMessage(){}}:null,
   addEventListener:(k,fn)=>listeners[k]=fn,
   register:async()=>({update:async()=>{extra=true}})
 };
 vm.runInNewContext(boot,{navigator:{serviceWorker:sw},location:{protocol:'https:',replace:u=>next=u},setTimeout:()=>1,clearTimeout:()=>{}});
 if(old){
   assert.equal(next,null);
   await new Promise(resolve=>setImmediate(resolve));assert(extra);
   sw.controller=current;listeners.controllerchange()
 }
 assert(next.startsWith('./index.html?menu='))
}
console.log('PASS: V7.2 and V7.3 menu upgrade, stale deploy guard, offline launch, preserved other caches, client handoff');

// On a previously installed V8.0 app the new player link must not open a
// stale three-person roster. Only redirect once the new worker controls it.
const playerBoot=read('players.html').match(/<script>([\s\S]+?)<\/script>/)[1];
for(const old of [false,true]){
 let visits=0;
 const listeners={};
 function controller(version){
   return {postMessage(){listeners.message({source:this,data:{type:'FASTBREAK_MENU_READY',version}})}}
 }
 const sw={controller:old?controller('8.0'):null,addEventListener:(k,f)=>listeners[k]=f,register:async()=>({update:async()=>{}})};
 vm.runInNewContext(playerBoot,{navigator:{serviceWorker:sw},location:{replace:u=>{visits++;assert.equal(u,'./#players')}},setTimeout:()=>1,clearTimeout:()=>{}});
 if(old){
   await new Promise(resolve=>setImmediate(resolve));
   assert.equal(visits,0);
   sw.controller=controller('8.1');listeners.controllerchange();
   listeners.controllerchange();
 }
 assert.equal(visits,1);
}
console.log('PASS: direct player link waits for the five-player version');
