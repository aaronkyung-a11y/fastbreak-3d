// Scope every cache to this game. Keep the new menu and all modules in one build.
const version='8.1',prefix='fastbreak:'+self.registration.scope+':',cacheName=prefix+version+'-5001';
const files=["players.html","faces/seoul.webp","portraits.js","menu.html","careers.js","preferences.js","preferences.css","squad-1.webp","squad-2.webp","squad-3.webp","app-192.png","app-512.png","touch-180.png","angles.js","app.js","arena.js","ball.js","booth.js","brand.svg","brand.woff2","broadcast.css","camera.js","cinema.css","club.css","club.js","coaching.js","commentary.js","director.js","fallback.js","game.css","house.js","index.html","insignia.js","kr.woff2","launch.css","launch.js","launch.webp","league.js","manifest.webmanifest","marks.js","motion.js","office.css","office.js","opening.js","outro.js","players.js","portraits.png","practice.css","practice.js","prime.css","rally.mp3","records.css","records.js","recruit.css","recruit.js","replay.css","replay.js","rim.js","rules.css","shooting.js","sideline.js","sim.js","skills.js","software.js","sound.js","sport.woff2","squad.js","stands.png","study.css","table.js","telecast.css","telecast.js","three.core.js","three.module.js","tip.js","view.js","whistle.js","detail.js","showcase.js","showcase.css","faces/carter.glb","faces/carter.webp","faces/han.glb","faces/han.webp","faces/kang.glb","faces/kang.webp","faces/yoon.glb","faces/yoon.webp","faces/kim.glb","faces/kim.webp"];
const urlFor=path=>new URL(path,self.registration.scope).href;
const home=urlFor('index.html'),menu=urlFor('menu.html'),urls=new Set(files.map(urlFor));
const changed=new Set(['players.html','records.js','portraits.js','camera.js','director.js','software.js','fallback.js','players.js','view.js','detail.js','showcase.js','showcase.css','index.html','menu.html','launch.js','launch.css','app.js','booth.js','club.js','preferences.js','preferences.css','careers.js']);
async function install(){
 const cache=await caches.open(cacheName);
 // Only reuse byte-identical static art, fonts and the 3D engine from known builds.
 const prior=(await caches.keys()).filter(k=>k===prefix+'8.1'||k===prefix+'8.0'||k===prefix+'7.3.1'||k===prefix+'7.3.0'||k===prefix+'7.2.0').sort().pop();
 const old=prior?await caches.open(prior):null;
 const missing=[];
 await Promise.all(files.map(async name=>{
   const url=urlFor(name);
   const existing=old&&(/\.(?:webp|png|woff2|mp3|svg)$/.test(name)||name.startsWith('three.'))&&await old.match(url);
   if(existing){await cache.put(url,existing);return}
   if(!changed.has(name)){missing.push(new Request(url,{cache:'reload'}));return}
   const response=await fetch(url+'?fb='+version+'-5001',{cache:'reload'});
   if(!response.ok)throw Error('Missing game asset: '+name);
   if(name==='index.html'&&!(await response.clone().text()).includes('V'+version+'<'))throw Error('Outdated game menu');
   await cache.put(url,response)
 }));
 await cache.addAll(missing);
 await self.skipWaiting()
}
self.addEventListener('install',e=>e.waitUntil(install()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 await self.clients.claim();
 for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==cacheName)await caches.delete(key)
})()));
self.addEventListener('message',e=>{
 if(e.data?.type==='FASTBREAK_MENU_CHECK')e.source?.postMessage({type:'FASTBREAK_MENU_READY',version})
});
self.addEventListener('fetch',e=>{
 const req=e.request;
 if(req.method!=='GET'||req.headers.has('range'))return;
 const address=new URL(req.url);
 if(address.origin!==self.location.origin)return;
 address.search='';address.hash='';
 const file=address.href===self.registration.scope||address.href===menu?home:address.href;
 if(!urls.has(file))return;
 e.respondWith(caches.open(cacheName).then(async cache=>(await cache.match(file))||fetch(file)))
});
