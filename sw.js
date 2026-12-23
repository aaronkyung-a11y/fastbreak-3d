// Cache only files that belong to this build, within this site's directory.
// Let running games finish on their current version during an update.
const prefix='fastbreak:'+self.registration.scope+':',cacheName=prefix+'7.3.0';
const files=["careers.js","preferences.js","preferences.css","squad-1.webp","squad-2.webp","squad-3.webp","app-192.png","app-512.png","touch-180.png","angles.js","app.js","arena.js","ball.js","booth.js","brand.svg","brand.woff2","broadcast.css","camera.js","cinema.css","club.css","club.js","coaching.js","commentary.js","director.js","fallback.js","game.css","house.js","index.html","insignia.js","kr.woff2","launch.css","launch.js","launch.webp","league.js","manifest.webmanifest","marks.js","motion.js","office.css","office.js","opening.js","outro.js","players.js","portraits.png","practice.css","practice.js","prime.css","rally.mp3","records.css","records.js","recruit.css","recruit.js","replay.css","replay.js","rim.js","rules.css","shooting.js","sideline.js","sim.js","skills.js","software.js","sound.js","sport.woff2","squad.js","stands.png","study.css","table.js","telecast.css","telecast.js","three.core.js","three.module.js","tip.js","view.js","whistle.js"];
const home=new URL('index.html',self.registration.scope).href;
const urls=new Set(files.map(p=>new URL(p,self.registration.scope).href));
self.addEventListener('install',e=>e.waitUntil(caches.open(cacheName)
 .then(c=>c.addAll(files.map(p=>new Request(new URL(p,self.registration.scope),{cache:'reload'}))))));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==cacheName)await caches.delete(key);
 await self.clients.claim()
})()));
self.addEventListener('fetch',e=>{
 const req=e.request;
 if(req.method!=='GET'||req.headers.has('range'))return;
 const address=new URL(req.url);
 if(address.origin!==self.location.origin)return;
 address.search='';address.hash='';
 const file=address.href===self.registration.scope?home:address.href;
 if(!urls.has(file))return;
 e.respondWith(caches.open(cacheName).then(async cache=>(await cache.match(file))||fetch(req)))
});
