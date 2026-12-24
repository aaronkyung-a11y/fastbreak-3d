import {teams,db,positions,attributes,table,seasonOver,teamFive} from './league.js';
import {badge,icon} from './marks.js';
import {starters,teamRatings,incoming} from './squad.js';
import {recruitment} from './recruit.js';
import {practice,readiness} from './practice.js';
import {office} from './office.js';
import {entries,rotationBar} from './table.js';
import {records} from './records.js';

const arrow='<svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M3 12h17m-7-7 7 7-7 7"/></svg>';
const boost='<svg viewBox="0 0 24 24" width="17" height="17" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="m2 18 7-7 4 4 9-10M14 5h8v8"/></svg>';
const metric=(label,val)=>'<span class="clubMetric"><small>'+label+'</small><strong>'+val+'</strong></span>';
const seoulNumbers=teamFive(0).map(player=>player.no);
const badgeSmall=(n)=>n==null?'':badge(n,39);
const diff=(n)=>n?'<em class="'+(n>0?'pos':'neg')+'">'+(n>0?'+':'')+n+'</em>':'';

export function clubHeader({club,game,started,action,price,tab,opp,quarter,time,recordNumber}){
 const rows=table(club),rank=rows.findIndex(t=>!t.id),us=rows[rank];
 const live=started&&!game.finished,up=incoming(club,game,started);
 const vs=live?opp:up.opp;
 const note=live?(game.breakTime?'쿼터 종료':quarter(game.quarter)+' '+time(game.clock)+' · 일시정지'):'시즌 '+up.season+' · '+up.label;
 const label=live?'경기 복귀':game.finished?seasonOver(club)?'다음 시즌 준비':'다음 경기 준비':'경기장 입장';
 const stats=(recordNumber?'<span class="recordTag">기록 '+recordNumber+'</span>':'')+'시즌 '+club.season+'<i></i>'+(us.w+us.l? (rank+1)+'위<i></i>':'')+us.w+'승 '+us.l+'패';
 const menu=[['roster','team','선발 구성'],['practice','speed','훈련'],['scout','scout','스카우트'],['office','coach','구단 운영'],['season','season','시즌 기록']];
 return '<div class="clubHero"><div class="clubInner">'+
  '<div class="clubId">'+badge(0,91)+'<div><strong>'+teams[0].name+'</strong><div class="clubSub">'+stats+'</div></div></div>'+
  '<div class="clubNumbers">'+metric('보유 선수',club.roster.length+'<small>명</small>')+
  action('office','',metric('구단 예산',price(club.cash)),'clubMoney')+'</div>'+
  '<div class="clubMatch">'+badgeSmall(vs)+'<div><small>'+note+'</small><b>'+(live?teams[0].short+' '+game.score.join(' – ')+' '+teams[opp].short:'vs '+teams[vs].name)+'</b></div>'+
  action(game.finished?'advance':'court','',label+arrow,'clubGo')+'</div></div></div>'+
  '<div class="clubMenu"><div class="clubInner">'+menu.map(([a,k,name])=>action(a,'',icon(k,19)+name,a===tab?'on':'')).join('')+'</div></div>';
}
function rotation(ctx){
 const {club,game,started,slot,chosen,ids,action,portrait,undo,whole}=ctx;
 const registered=entries(club,ids),live=started&&!game.finished;
 const five=teamRatings(ids),base=db[ids[slot]],player=db[chosen];
 const bench=club.roster.filter(k=>!ids.includes(k)).map(id=>db[id]);
 const up=incoming(club,game,started);
 const match='시즌 '+up.season+' · '+up.label+(up.opp!=null?' · '+teams[up.opp].name:'');
 const startersHTML=ids.map((id,i)=>{
   const d=db[id];
   return action('pickStarter',i,portrait(d)+'<span class="fiveGrade"><em>'+positions[i]+'</em><b>'+d.ovr+'</b></span>'+
    '<span class="fiveInfo"><b>'+d.name+'</b><small>#'+d.no+'<i></i>'+d.height+' cm</small></span>'+(i===slot&&!whole?'<span class="selectedFive">'+icon('check',16)+'</span>':''),'fiveCard'+(i===slot&&!whole?' on':''));
 }).join('');
 const board=bench.map(d=>action('pickReserve',d.id,portrait(d)+'<span><b>'+d.name+'</b><small>'+positions[d.pos]+'<i></i>'+
   (registered.includes(d.id)?club.roster.length>12?'등록':d.height+' cm':'명단 외')+'</small></span><strong>'+d.ovr+'</strong>',
   'reserveCard'+(d===player?' on':'')+(registered.includes(d.id)?'':' outside'))).join('');
 const selected=whole?five:player||base;
 const comparing=!!player&&!whole;
 const values=Object.keys(attributes).map(key=>{
   const old=base[key],value=selected[key];
   return '<div class="clubStat"><span>'+attributes[key]+'</span><strong>'+value+'</strong>'+(comparing?diff(value-old):'')+'<div><i style="width:'+value+'%"></i>'+(comparing?'<s style="left:'+old+'%"></s>':'')+'</div></div>';
 }).join('');
 const face=!whole&&selected.origin===0?seoulNumbers.indexOf(selected.no):-1;
 const view=face<0?'':'<button type="button" data-showcase="'+face+'" aria-haspopup="dialog" class="clubFace" aria-label="'+selected.name+' 3D 선수 보기">3D 보기</button>';
 const who=whole?'선발 평균':comparing?base.name+' '+arrow+' '+player.name:base.name;
 const tip=whole?'선발 5인의 평균 능력치':comparing?positions[slot]+' 선발 교체'+(player.pos!==slot?' · 주 포지션 '+positions[player.pos]:''):'벤치 선수를 선택하면 능력치를 비교합니다.';
 return '<div class="clubLineHead"><div><h2>'+(started&&!game.finished?'다음 경기 선발':'선발 라인업')+'<span>OVR <b>'+five.ovr+'</b></span></h2><small>'+match+'</small></div>'+
 '<div class="fiveActions">'+(undo?action('revertFive','','실행 취소','undoFive'):'')+action('autoFive','',boost+'추천 선발','recommend')+'</div></div>'+
 '<div class="rosterFive">'+startersHTML+'</div>'+
 '<div class="clubLower"><section class="clubReserve"><div class="clubSectionTitle"><h3>벤치 <small>'+bench.length+'명</small></h3>'+(live?'<small>다음 경기 준비</small>':action('scout','',icon('scout',15)+'선수 영입','hireNow'))+'</div><div class="reserveBoard">'+board+'</div><h3 class="rotHead">'+(live?'다음 경기 교체 방식':'교체 방식')+'</h3>'+rotationBar(club.rotation,action)+'</section>'+
 '<section class="clubCompare"><div class="clubSectionTitle"><h3>'+who+view+'</h3>'+action('avgFive','',icon(whole?'human':'stats',17)+(whole?'개인 능력':'선발 평균'),'averageBtn')+'</div>'+
 '<div class="clubTip">'+tip+'</div>'+(!whole?ctx.showSignature(selected):'')+
 (!whole&&!live?'<div class="formHint">경기 시작 체력 '+Math.round(readiness(club,selected.id))+'%</div>':'')+
 (comparing&&!registered.includes(player.id)?action('priority',player.id,'벤치 등록 · '+db[registered.at(-1)].name+' 제외','soft reserveAdd'):'')+'<div class="clubValues">'+values+'</div>'+
 (comparing?action('confirmFive','',icon('sub',17)+player.name+' '+positions[slot]+' 선발 등록','clubGo confirmFive'):'')+'</section></div>';
}
export function clubContent(ctx){
 const args={...ctx,ids:starters(ctx.club)};
 return ctx.tab==='practice'?practice(args):ctx.tab==='office'?office(args):ctx.tab==='scout'?recruitment(args):ctx.tab==='season'?records(args):rotation(args);
}
