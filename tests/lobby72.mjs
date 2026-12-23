import assert from 'node:assert/strict';
import fs from 'node:fs';
import {franchises,teams,selectClub,slotKey,fresh,home,db,visitors,opponent,finish,table} from '../league.js';
import {Game} from '../sim.js';
import {register} from '../table.js';
import {clubHeader} from '../club.js';
import {ReplayTape,Playhead} from '../replay.js';
const starts=new Set(),slots=new Set();
for(const t of franchises){
 selectClub(t.key);
 const c=fresh();
 assert.equal(teams[0],t);assert.equal(c.team,t.key);assert.equal(c.offense,t.style);
 assert.equal(c.defense,t.def);assert.equal(c.roster.length,9);assert.equal(new Set(teams).size,4);
 slots.add(slotKey(t.key));starts.add(home[0].name);
 assert(home.every(p=>db[p.id].city===t.city&&p.kit===t.kit));
 for(let i=0;i<6;i++){
   const opp=opponent(c),away=visitors(c);
   assert(away.every(p=>p.city===teams[opp].city&&p.city!==t.city));
   const g=new Game(home.slice(0,5),away);
   register(g,c,away,opp,false);g.prepareTip();
   assert.equal(g.phase,'tip');assert.equal(g.ball.owner,-1);
   assert(!g.sheet.away.some(p=>home.find(h=>h.name===p.name)));
   assert.equal(new Set(g.sheet.away.map(p=>p.name)).size,10);
   const header=clubHeader({club:c,game:g,started:false,action:()=>'',price:x=>x,tab:'roster',opp});
   assert(header.includes(t.name)&&header.includes(teams[opp].name));
   const tape=new ReplayTape();for(let j=0;j<22;j++)tape.advance(g,.1);
   const head=new Playhead(tape.list(g));head.seek(1.89);
   const pose=head.read(0);assert(pose.players[4].tip&&pose.players[4].jump>.12);
   assert.equal(pose.periodStart,0);assert.equal(g.trip,0);
   g.score=[12,8];finish(c,g);
 }
 assert.equal(table(c)[0].id,0);
}
assert.equal(slots.size,4);assert.equal(starts.size,4);assert.equal(slotKey(0),'fastbreak.kr.1');
const dir=new URL('../',import.meta.url);
const mf=JSON.parse(fs.readFileSync(new URL('manifest.webmanifest',dir)));
const sw=fs.readFileSync(new URL('sw.js',dir),'utf8');
const cache=JSON.parse(sw.match(/const files=(\[.*\]);/)[1]);
for(const name of cache)assert(fs.existsSync(new URL(name,dir)),name);
for(const name of fs.readdirSync(dir))if(/\.(?:js|css|woff2|html|webp|png|svg|mp3)$/.test(name)&&name!=='sw.js')assert(cache.includes(name),name);
for(const item of mf.icons){
 const png=fs.readFileSync(new URL(item.src,dir));
 assert.equal(item.sizes,png.readUInt32BE(16)+'x'+png.readUInt32BE(20));
}
console.log('PASS: 4 saves, 24 fixtures, roster identities, tip replays, icons and offline assets',cache.length);
