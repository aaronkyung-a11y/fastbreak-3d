import {assessAway} from './coaching.js';
import {shootingHand} from './shooting.js';
import {db,visitorBench,teams} from './league.js';

// A match owns its own signed score sheet. The first five on the team-building
// page are the plan for the next match, never the substitution source of truth.
export function awayRoster(opp,starters){
 return [...starters,...visitorBench(opp)]
}
const unique=ids=>[...new Set(ids)];
export function entries(club,first=club.roster.slice(0,5)){
 return unique([...first,...(club.priority||[]),...club.roster]).filter(id=>db[id]&&club.roster.includes(id)).slice(0,12)
}
export function register(g,club,away,opp,started){
 const current=g.players.slice(0,5).map(p=>p.data.id);
 if(!g.sheet||(!started&&!g.sheet.locked)){
   g.sheet={home:entries(club,current),away:awayRoster(opp,away),queue:[],hold:[],locked:started,
     timeout:false,requested:false,taken:0};
 }
 const s=g.sheet;
 s.five??=current;
 s.rotation??=club.rotation||'manual';
 if(g.quarter===4&&late(g))s.taken=Math.max(1,s.taken||0);
 s.locked=!!(started||s.locked);
 if(g.finished){s.queue=[];s.requested=false;s.timeout=false}
 return s
}
export const onCourt=g=>g.players.slice(0,5).map(p=>p.data.id);
export function benchList(g,team=0){
 const list=team?g.sheet.away:g.sheet.home.map(id=>db[id]);
 return list.filter(d=>d&&!g.players.some(p=>p.data.id===d.id))
}
export const fouledOut=(g,id)=>(g.stats[id]?.pf||0)>=5;
export const late=g=>g.quarter>=4&&g.clock<=120;
export function windowLabel(g){
 if(g.finished)return '';
 if(!g.sheet?.locked)return '경기 시작 전';
 if(g.breakTime)return '쿼터 휴식';
 if(g.sheet.timeout)return '작전타임';
 if(g.whistle?.stage==='dead')return g.whistle.violation?'바이얼레이션':'파울 선언';
 if(g.phase==='drop'){
   if(g.flight?.freeLast)return '마지막 자유투 성공';
   if(late(g)&&g.possession===1)return '경기 막판 상대 득점'
 }
 return ''
}
const protectedId=g=>g.whistle?.total?g.whistle.shooterId:null;
export function available(g,slot,id){
 const s=g.sheet,p=g.players[slot];
 return !!s&&!g.finished&&Number.isInteger(slot)&&slot>=0&&slot<5&&p&&
  s.home.includes(id)&&!!db[id]&&!fouledOut(g,id)&&!fouledOut(g,p.data.id)&&
  !g.players.some(a=>a.data.id===id)&&!s.queue.some(q=>q.slot!==slot&&q.id===id)
}
export function canEnter(g,slot,id){
 if(!windowLabel(g)||!available(g,slot,id))return false;
 const old=g.players[slot].data.id;
 return old!==protectedId(g)&&!g.sheet.hold.includes(old)&&!g.sheet.hold.includes(id)
}
export function cancelSub(g,slot){
 const s=g.sheet;
 s.queue=s.queue.filter(q=>q.slot!==slot);
}
function swap(g,index,data,why){
 const s=g.sheet,p=g.players[index],old=p.data;
 g.bench[old.id]=p.energy;
 const energy=g.bench[data.id]??100;delete g.bench[data.id];
 const fresh={team:p.team,slot:p.slot,data,x:p.x,z:p.z,fx:p.fx,fz:p.fz,energy,
   hand:shootingHand(data),move:'',moveT:0,moveFrom:shootingHand(data),style:'',finish:'',beat:.27,jump:0,action:'dead',anim:0,
   duration:0,apex:0,mark:0,reach:0,screen:0,vx:0,vz:0,contact:0,impact:0,brake:0,boxout:0,cut:0,rebound:0,pushX:0,pushZ:0};
 if(!s.locked)fresh.action=g.ball.owner===index?'dribble':p.team===g.possession?'idle':'defend';
 // Preserve the player object used by the dead-ball positioning code.
 for(const key of Object.keys(p))delete p[key];
 Object.assign(p,fresh);
 g.stats[data.id]??={pts:0,ast:0,reb:0,stl:0,blk:0,to:0,fgm:0,fga:0,threeMade:0,threeAtt:0,pf:0,ftm:0,fta:0};
 if(s.locked)s.hold.push(data.id,old.id);
 else if(index<5)s.five[index]=data.id;
 if(index<5)cancelSub(g,index);
 if(g.pickup&&(g.pickup.from===index||g.pickup.to===index))g.pickup=null;
 if(g.pendingChain&&(g.pendingChain.from===index||g.pendingChain.to===index))g.pendingChain=null;
 g.onEvent('sub',old.name+' 교체 · '+data.name+' 투입 ('+why+')')
}
export function requestSub(g,slot,id){
 if(!available(g,slot,id))return false;
 cancelSub(g,slot);
 if(canEnter(g,slot,id)){swap(g,slot,db[id],windowLabel(g));return 'now'}
 g.sheet.queue.push({slot,out:g.players[slot].data.id,id});
 return 'queued'
}
export function timeouts(g){
 const max=g.quarter<3?2:g.quarter>4?1:3;
 return Math.max(0,Math.min(g.quarter===4&&late(g)?2:max,max-(g.sheet?.taken||0)))
}
export function canTimeout(g){
 if(!g.sheet?.locked||g.finished||g.breakTime||g.sheet.timeout||timeouts(g)<1)return false;
 return true
}
export function requestTimeout(g){
 const s=g.sheet;
 if(!canTimeout(g))return false;
 s.requested=!s.requested;
 if(s.requested&&(windowLabel(g)||g.phase==='drop'&&g.possession===1))openWindow(g,'timeout');
 return true
}
export const rotationModes={
 manual:['직접 교체','직접 신청한 교체와 5반칙 퇴장만 적용합니다.'],
 energy:['체력 안배','체력 68% 미만이면 체력이 높은 선수를 투입하고, 회복한 주전부터 복귀시킵니다.'],
 protect:['파울 관리','1·2·3쿼터에 각각 2·3·4반칙인 선발을 보호하고 위험이 줄면 복귀시킵니다.']
};
export function rotationBar(mode,action){
 const current=rotationModes[mode]?mode:'manual';
 return '<div class="rotationBar"><div>'+Object.entries(rotationModes).map(([id,[name]])=>
   action('rotation',id,name,id===current?'on':'').replace('<button ','<button aria-pressed="'+(current===id)+'" ')).join('')+
   '</div><small>'+rotationModes[current][1]+'</small></div>'
}
// Auto-rotation is opt-in. One decision per stoppage, after compulsory and
// manually requested changes. Only the score-sheet roster is considered.
function rotate(g,locked,reason){
 const s=g.sheet,mode=s.rotation;
 if(!['protect','energy'].includes(mode)||s.autoAt===g.time)return;
 const nextPeriod=g.quarter+(reason==='interval'?1:0);
 const trouble=id=>nextPeriod<4&&(g.stats[id]?.pf||0)>=nextPeriod+1;
 const free=id=>id!==locked&&!s.hold.includes(id)&&!fouledOut(g,id)&&!s.queue.some(q=>q.id===id||q.out===id);
 const eligible=benchList(g).filter(d=>free(d.id)&&!trouble(d.id));
 let best=null;
 for(const p of g.players.slice(0,5)){
   if(!free(p.data.id)||g.manual&&g.selected===p.slot)continue;
   const starter=s.five[p.slot],home=p.data.id===starter;
   const need=mode==='energy'?p.energy<68:home&&trouble(p.data.id);
   for(const d of eligible){
     const e=g.energyOf(d.id),natural=d.pos===p.slot,prior=d.id===starter;
     if(!natural&&!prior&&Math.abs(d.pos-p.slot)>1)continue;
     const back=!home&&prior&&e>=76&&(mode==='protect'||e>=p.energy+6||e>=91&&d.ovr>p.data.ovr);
     if(!back&&(!need||e<(mode==='energy'?p.energy+12:50)))continue;
     const score=(need?130-p.energy:0)+(natural?22:0)+(prior?25:0)+d.ovr+.34*e;
     if(!best||score>best.score)best={i:p.slot,d,score,back}
   }
 }
 if(best){
   s.autoAt=g.time;swap(g,best.i,best.d,best.back?'선발 복귀':rotationModes[mode][0])
 }
}
export function openWindow(g,reason,protect){
 const s=g.sheet;
 if(!s||g.training||g.finished)return;
 const half=g.quarter<=2?1:g.quarter<=4?2:g.quarter;
 if(s.awayHalf!==half){s.awayHalf=half;s.awayTaken=0}
 if(g.quarter===4&&late(g))s.awayTaken=Math.max(1,s.awayTaken);
 if(reason==='interval'){s.requested=false;s.timeout=false;g.awayRequest=false}
 else if(reason!=='timeout'&&!s.timeout)assessAway(g);
 if(s.requested&&timeouts(g)>0&&g.clock>0&&(reason!=='goal'||g.possession===1)){
   s.requested=false;s.timeoutTeam=0;s.taken++;s.timeout=true;if(g.phase==='drop')g.flight.stopped=true;g.onEvent('timeout',teams[0].short+' 작전타임');
 }
 if(g.awayRequest&&!s.timeout&&g.clock>0&&s.awayTaken<(half===1?2:half===2?3:1)&&
    (reason==='goal'&&g.possession===0||['foul','violation','lastFT'].includes(reason))){
   s.timeoutTeam=1;s.timeout=true;s.awayTaken++;g.awayRequest=false;
   if(g.phase==='drop'&&g.flight)g.flight.stopped=true;
   g.onEvent('timeout','상대 작전타임 · '+g.awayReason)
 }
 if(reason==='goal'&&!s.timeout&&!(late(g)&&g.possession===1))return;
 const locked=g.whistle?.total?protect||protectedId(g):null;
 // Fouled-out players leave at the whistle, before any optional changes.
 for(let i=0;i<10;i++){
   const p=g.players[i];
   if(!fouledOut(g,p.data.id))continue;
   const pending=s.queue.find(q=>q.slot===i);
   const rank=d=>(d.id===pending?.id?200:0)+(d.pos===p.slot?50:0)+d.ovr+g.energyOf(d.id)*.15;
   const sub=benchList(g,p.team).filter(d=>!fouledOut(g,d.id)).sort((a,b)=>rank(b)-rank(a))[0];
   if(!sub)continue;
   s.queue=s.queue.filter(q=>q.id!==sub.id);
   swap(g,i,sub,'5반칙 퇴장')
 }
 for(const q of s.queue.slice()){
   const p=g.players[q.slot];
   if(!p||q.out!==p.data.id||!available(g,q.slot,q.id)){cancelSub(g,q.slot);continue}
   if(q.out===locked||s.hold.includes(q.out)||s.hold.includes(q.id))continue;
   swap(g,q.slot,db[q.id],({interval:'쿼터 휴식',goal:'상대 득점',foul:'파울',lastFT:'마지막 자유투 성공',timeout:'작전타임',violation:'바이얼레이션'})[reason]||'교체')
 }
 if(s.rotation!=='manual'&&['goal','interval','foul','violation','lastFT','timeout'].includes(reason)){
   rotate(g,locked,reason)
 }
 // The computer can rest a tired starter or protect one in foul trouble.
 if(reason==='goal'&&!s.timeout)return;
 if(!['interval','foul','violation','lastFT','timeout'].includes(reason))return;
 const candidates=g.players.slice(5).filter(p=>p.data.id!==locked&&!s.hold.includes(p.data.id));
 const need=p=>Math.max(0,65-p.energy)+(g.stats[p.data.id].pf>=4&&g.quarter<=3?44:0);
 for(const p of candidates.sort((a,b)=>need(b)-need(a))){
   if(!(need(p)>0))break;
   const sub=benchList(g,1).find(d=>d.pos===p.slot&&!fouledOut(g,d.id)&&!s.hold.includes(d.id)&&
       g.energyOf(d.id)>p.energy+4&&(g.stats[d.id]?.pf||0)<4);
   if(sub){swap(g,5+p.slot,sub,'상대 팀');break}
 }
}

