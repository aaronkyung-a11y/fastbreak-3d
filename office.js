import {icon} from './marks.js';
import {scouts,teams} from './league.js';

const tiers={
 coach:{title:'코칭 스태프',stat:'훈련당 성장치',unit:1,fee:[1200,2200,3500],symbol:'coach'},
 facility:{title:'회복 시설',stat:'휴식·경기 후 체력 회복',unit:5,fee:[950,1700,3000],symbol:'pulse'},
 scout:{title:'스카우트망',stat:'선수 영입비 할인',unit:4,fee:[500,850,1150],symbol:'scout'}
};
const contracts={
 fixed:{title:'고정형',pay:240,rule:'승패와 관계없이 매 경기 지급'},
 win:{title:'승리 수당형',pay:520,rule:'승리하면 지급 · 패배 시 0'}
};
const fmt=n=>n.toLocaleString('ko-KR');
const readLevel=n=>Number.isInteger(n)?Math.max(0,Math.min(3,n)):0;
const current=club=>club.office?.contract==='win'?'win':'fixed';
const locked=game=>!game?.finished&&!!(game?.sheet?.locked||game?.time>0||game?.breakTime);
const inactive='경기 종료 후 구단 운영을 변경할 수 있습니다';
const money=n=>Math.max(0,Math.round(Number(n)||0));
const remaining=club=>scouts.filter(d=>!club.roster.includes(d.id));
const clean=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const effect=(id,level)=>id==='scout'?(level*tiers.scout.unit)+'%':'+'+(level*tiers[id].unit);

export function levels(club){
 const o=club.office||{};
 return {coach:readLevel(o.coach),facility:readLevel(o.facility),scout:readLevel(o.scout)}
}
export function recruitPrice(club,d){
 const discount=readLevel(club.office?.scout)*tiers.scout.unit;
 return Math.round(money(d?.cost)*(100-discount)/100)
}

// Only serializable data lives on the club. Reading the office never
// mutates an older save. The season's totals survive a trimmed ledger.
function journal(club,kind,label,amount,bonus=0){
 const o=club.office??={};
 if(o.tally?.season!==club.season)o.tally={season:club.season,signing:0,upgrade:0};
 if(kind==='signing'||kind==='upgrade')o.tally[kind]-=amount;
 const log=o.log??=[];
 log.unshift({season:club.season,round:club.round,kind,label,amount,bonus,balance:club.cash});
 if(log.length>30)log.length=30
}
export function recordRecruit(club,d,cost=recruitPrice(club,d)){
 journal(club,'signing',d.name+' 영입',-money(cost))
}
export function settleOffice(club,win){
 const match=club.history?.at(-1);
 if(!match||match.sponsor!=null)return 0;
 const type=current(club);
 const pay=type==='win'&&!win?0:contracts[type].pay;
 match.sponsorType=type;
 match.sponsor=pay;
 match.reward+=pay;club.cash+=pay;
 const team=teams[match.opp]?.short||'상대';
 journal(club,'result',team+'전 '+(win?'승리':'패배'),match.reward,pay);
 return pay
}

export function officeAction(club,game,a,id){
 if(a!=='officeSponsor'&&a!=='officeUpgrade')return '';
 if(locked(game))return inactive;
 if(a==='officeSponsor'){
   if(!Object.hasOwn(contracts,id))return '계약 조건을 다시 선택하세요';
   if(id===current(club))return '이미 적용 중인 계약입니다';
   (club.office??={}).contract=id;
   return contracts[id].title+' 계약을 다음 경기부터 적용합니다'
 }
 if(!Object.hasOwn(tiers,id))return '투자 항목을 다시 선택하세요';
 const item=tiers[id],lv=levels(club)[id],cost=item.fee[lv];
 if(lv>=3)return '이미 최고 단계입니다';
 if(id==='scout'&&!remaining(club).length)return '영입할 선수가 없습니다';
 if(club.cash<cost)return '예산이 '+fmt(cost-club.cash)+' 부족합니다';
 (club.office??={})[id]=lv+1;
 club.cash-=cost;
 journal(club,'upgrade',item.title+' '+(lv+1)+'단계',-cost);
 return item.title+' '+(lv+1)+'단계 · '+item.stat+' '+effect(id,lv+1)
}

const pulse='<svg aria-hidden="true" width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M5.8 14.8 12 21l6.2-6.2M3 11a5.3 5.3 0 0 1 9-5.55A5.3 5.3 0 0 1 21 11"/><path d="M2 12h6l2-4 3 8 2-4h7"/></svg>';
const symbol=id=>id==='pulse'?pulse:icon(id,25);
const chevron='<svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m5.5 3 5 5-5 5"/></svg>';

function trend(log,cash){
 const rows=log.slice(0,8).reverse(),data=rows.length?[rows[0].balance-rows[0].amount,...rows.map(r=>r.balance)]:[cash,cash];
 const lo=Math.min(...data),hi=Math.max(...data);
 const points=data.map((n,i)=>[3+194*i/(data.length-1),hi===lo?26:45-38*(n-lo)/(hi-lo)]);
 const path='M'+points.map(pt=>pt.join(' ')).join(' L');
 const label=rows.length?'거래 전 '+fmt(data[0])+'에서 현재 '+fmt(cash):'거래 전 예산 '+fmt(cash);
 return '<svg class="ofTrend" viewBox="0 0 200 52" role="img" aria-label="'+label+'"><defs><linearGradient id="ofFill" x2="0" y2="1"><stop stop-color="#ffcb68" stop-opacity=".3"/><stop offset="1" stop-color="#ffcb68" stop-opacity="0"/></linearGradient></defs>'+
   '<path d="M0 7h200M0 26h200M0 45h200" stroke="#ffffff1c" stroke-dasharray="3 3"/>'+
   '<path fill="url(#ofFill)" d="'+path+' V52 H3 Z"/><path stroke="#ffcb65" stroke-linejoin="round" stroke-width="2.5" fill="none" d="'+path+'"/>'+
   '<circle cx="197" cy="'+points.at(-1)[1]+'" r="3" fill="#ffe9aa"/></svg>'
}
function balance(club,price){
 const o=club.office||{},s=o.tally?.season===club.season?o.tally:null;
 const income=club.history.reduce((v,m)=>v+m.reward,0);
 const funded=club.history.reduce((v,m)=>v+(m.sponsor||0),0);
 const out=s?s.signing+s.upgrade:0;
 const cell=(name,val,cls)=>'<div><small>'+name+'</small><b class="'+cls+'">'+(val?cls==='ofCost'?'−':'+':'')+fmt(val)+'</b></div>';
 return '<div class="ofBalance"><div class="ofPurse"><div><small>현재 예산</small>'+price(club.cash)+'</div>'+trend(o.log||[],club.cash)+'</div>'+
   '<div class="ofNumbers">'+cell('경기 보상',income-funded,'ofIncome')+cell('스폰서 수입',funded,'ofIncome')+cell('영입·투자 지출',out,'ofCost')+'</div></div>'
}
function upgrades(ctx,blocked){
 const {club,action,price}=ctx,lv=levels(club),pool=remaining(club);
 return Object.entries(tiers).map(([id,t])=>{
  const n=lv[id],full=n===3,cost=t.fee[n],empty=id==='scout'&&!pool.length;
  const poor=!full&&cost>club.cash;
  const state=full?'최고 단계':empty?'영입 완료':blocked?'경기 진행 중':poor?'예산 부족':'투자하기';
  const pips=[1,2,3].map(i=>'<i class="'+(i<=n?'ofBuilt':i===n+1?'ofSoon':'')+'"></i>').join('');
  const markup='<span class="ofLevel">LV. '+n+'</span><span class="ofScale" aria-hidden="true">'+pips+'</span>';
  const fee=!full&&!empty?price(cost):icon('check',19);
  const impact='<strong>'+effect(id,n)+'</strong>'+(!full&&!empty?chevron+'<b>'+effect(id,n+1)+'</b>':'');
  return '<section class="ofItem of-'+id+'"><div class="ofTitle"><span class="ofIcon">'+symbol(t.symbol)+'</span><h3>'+t.title+'</h3>'+markup+'</div>'+
   '<div class="ofBoost"><span>'+t.stat+'</span>'+impact+'</div>'+
   action('officeUpgrade',id,'<span>'+state+'</span>'+fee,'ofBuy',full||empty||poor||blocked)
     .replace('<button ','<button aria-label="'+t.title+' '+state+(full||empty?'':' '+fmt(cost))+'" ')+'</section>'
 }).join('')
}
function sponsors(ctx,blocked){
 const {club,price,action}=ctx,chosen=current(club);
 const options=Object.entries(contracts).map(([id,c])=>{
   const selected=id===chosen;
   const tag='<span class="ofRadio">'+(selected?icon('check',16):'')+'</span>';
   const body=tag+'<span><b>'+c.title+'</b><small>'+c.rule+'</small></span>'+price(c.pay);
   return action('officeSponsor',id,body,'ofDeal'+(selected?' ofChosen':''),blocked)
     .replace('<button ','<button aria-pressed="'+selected+'" ')
 }).join('');
 return '<section class="ofSponsor"><h3>스폰서 계약</h3><div class="ofDeals" role="group" aria-label="스폰서 계약 선택">'+options+
   '</div><p>경기 시작 전에 계약을 바꿀 수 있습니다. 후원금은 경기 종료 후 예산에 더해집니다.</p></section>'
}
function ledger(ctx){
 const log=ctx.club.office?.log||[];
 const content=log.length?log.map(r=>{
   const round=r.round===7?'결승':r.round?'R'+r.round:'개막 전';
   const name=(r.kind==='result'?'경기':'거래')+' 후 예산 '+fmt(r.balance);
   const detail=r.kind==='result'?'후원금 '+fmt(r.bonus)+' 포함':'';
   return '<li><small>S'+r.season+' · '+round+'</small><span>'+clean(r.label)+(detail?'<small>'+detail+'</small>':'')+'</span>'+
     '<b class="'+(r.amount<0?'ofCost':'ofIncome')+'">'+(r.amount<0?'−':'+')+fmt(Math.abs(r.amount))+'</b>'+
     '<b class="ofEnd" aria-label="'+name+'">'+fmt(r.balance)+'</b></li>'
  }).join(''):'<li class="ofEmpty">'+icon('stats',29)+'경기 보상과 선수 영입, 구단 투자 내역이 여기에 기록됩니다.</li>';
 return '<section class="ofBook"><div><h3>최근 거래</h3><span>금액</span><span>잔액</span></div><ol tabindex="0" aria-label="최근 거래 내역">'+content+'</ol></section>'
}

export function office(ctx){
 const {club,game,started}=ctx;
 const blocked=locked(game)||(started&&!game.finished);
 return '<div class="ofPage">'+
  '<div class="ofHead"><h2>구단 재정</h2><span>시즌 '+club.season+'</span></div>'+balance(club,ctx.price)+
  (blocked?'<p class="ofPaused">'+icon('pause',16)+inactive+'</p>':'')+
  '<div class="ofHead"><h3>구단 투자</h3><small>투자 효과는 다음 시즌에도 유지됩니다.</small></div>'+
  '<div class="ofUpgrades">'+upgrades(ctx,blocked)+'</div>'+
  '<div class="ofLower">'+sponsors(ctx,blocked)+ledger(ctx)+'</div></div>'
}
