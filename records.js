import {teams,table,opponent,seasonOver,tactics,db} from './league.js';
import {badge,currency,icon} from './marks.js';

const team=(id,size=32)=>'<span class="recapTeam">'+badge(id,size)+'<strong>'+teams[id].name+'</strong></span>';
const signed=n=>n>0?'+'+n:''+n;
const credits=n=>'<span class="recapCredits">'+currency+n.toLocaleString('ko-KR')+'</span>';
const phase=(q=1)=>q>4?'연장 '+(q-4):q+'Q';
const stat=(label,value)=>'<div><span>'+label+'</span><b>'+value+'</b></div>';
const seasonMark=n=>'SEASON '+String(n).padStart(2,'0');
const groupTitle=(title,tail)=>'<div class="recapTitle"><h3>'+title+'</h3>'+tail+'</div>';

function standings(club,rows){
  const complete=club.round>=6;
  const heading=groupTitle('정규 시즌 순위','<span class="recapCount">'+Math.min(6,club.round)+' / 6 경기</span>');
  return '<section class="recapBox recapRank">'+heading+
    '<table aria-label="정규 시즌 구단 순위"><thead><tr><th>순위</th><th>구단</th><th>승</th><th>패</th><th>승률</th><th>득실차</th></tr></thead><tbody>'+
    rows.map(({id,w,l,diff},rank)=>{
      const n=w+l;
      return '<tr class="'+(id===0?'recapUs ':'')+(complete&&rank<2?'recapQualified':'')+'">'+
        '<td>'+(n?rank+1:'–')+'</td><th scope="row">'+team(id,35)+'</th><td>'+w+'</td><td>'+l+'</td>'+
        '<td>'+(n?Math.round(w/n*100)+'%':'–')+'</td><td class="'+(diff>0?'recapPositive':diff<0?'recapNegative':'')+'">'+(n?signed(diff):'–')+'</td></tr>';
    }).join('')+'</tbody></table><p class="recapRule">'+
    (complete?'결승 진출 &nbsp; <strong>'+teams[rows[0].id].name+' · '+teams[rows[1].id].name+'</strong>':
      '상위 2팀이 결승에 진출합니다. 승수가 같으면 득실차로 순위를 정합니다.')+'</p></section>';
}
function score(pair) {
  return '<span class="recapScore"><b>'+pair[0]+'</b><i>–</i><b>'+pair[1]+'</b></span>';
}
function fixtures(club,game,started,rows){
  const matches=Array.from({length:6},(_,round)=>opponent({...club,round}));
  const out=club.round===6&&seasonOver(club);
  if(club.round>=6&&!out) matches.push(opponent(club));
  const final=club.history[6];
  const next=matches[club.round];
  const result=final?(final.win?teams[0].name+' 우승':teams[final.opp].name+' 우승'):
    out?teams[0].name+' 정규 시즌 '+(rows.findIndex(r=>!r.id)+1)+'위':
    club.round===6?'챔피언 결정전 진출':'챔피언 결정전';
  return '<section class="recapBox recapFixtures">'+groupTitle(teams[0].name+' 일정',
    '<span class="recapSeason">'+seasonMark(club.season)+'</span>')+
    '<ol>'+matches.map((id,i)=>{
      const match=club.history[i], upcoming=i===club.round&&!match;
      const active=upcoming&&started&&game&&!game.finished&&!game.training;
      const who=match?.opp??id;
      const scorer=match?.best;
      const detail=match?(scorer?.pts>0?scorer.name+' '+scorer.pts+'득점':'경기 종료'):
        active?(game.breakTime?phase(game.quarter)+' 종료':phase(game.quarter)+' 진행 중'):
        upcoming?'다음 상대':'';
      const body=match?score(match.score)+'<div class="recapOutcome"><b class="'+(match.win?'recapWin':'recapLoss')+'">'+(match.win?'승':'패')+'</b>'+credits(match.reward)+'</div>':
        active?score(game.score)+'<span class="recapActive">진행 중</span>':
        '<span class="recapStatus">'+(upcoming?'다음 경기':'예정')+'</span>';
      return '<li class="'+(upcoming?'recapNext':'')+'"><span class="recapRound">'+(i===6?'결승':'R'+(i+1))+'</span>'+
        '<div class="recapRival">'+badge(who,36)+'<div><strong>'+teams[who].name+'</strong>'+
        (detail?'<small>'+detail+'</small>':'')+'</div></div>'+body+'</li>';
    }).join('')+'</ol><div class="recapFinal">'+icon('season',23)+'<strong>'+result+'</strong><span>'+
      (final?'시즌 종료':out?'결승 진출 실패':next&&club.round===6?teams[next].name+'전':'정규 시즌 상위 2팀')+'</span></div></section>';
}
function highlight(club) {
  const games=club.history;
  if(!games.length){
    const id=opponent(club), t=teams[id];
    return '<section class="recapFeature" style="--recapAccent:'+t.color+'">'+
      '<div class="recapOpponent">'+badge(id,78)+'</div><div><span class="recapKicker">첫 상대</span>'+
      '<h3>'+t.name+'</h3><div class="recapStyles"><span>공격 <b>'+tactics.offense[t.style][0]+'</b></span>'+
      '<span>수비 <b>'+tactics.defense[t.def][0]+'</b></span></div></div></section>';
  }
  const leader=games.reduce((top,m)=>!top||(m.best?.pts||0)>(top.best?.pts||0)?m:top,null);
  const star=leader?.best, player=Object.values(db).find(d=>d.name===star?.name);
  const total=idx=>games.reduce((n,m)=>n+m.score[idx],0);
  const avg=idx=>(total(idx)/games.length).toFixed(1);
  const earned=games.reduce((n,m)=>n+m.reward,0);
  let banner='';
  if(player&&star.pts>0) {
    const cell=Number(player.id.slice(1))+(player.id[0]==='s'?9:0);
    const round=games.indexOf(leader);
    banner='<div class="recapLeader"><span aria-hidden="true" class="recapFace" style="background-position:'+((cell%4)*100/3)+'% '+(Math.floor(cell/4)*25)+'%"></span>'+
      '<div><span class="recapKicker">시즌 한 경기 최다 득점</span><h3>'+player.name+'</h3><small>'+
      (round===6?'결승':'정규 시즌 '+(round+1)+'경기')+' · '+teams[leader.opp].short+'전</small></div>'+
      '<b class="recapPoints">'+star.pts+'<small>점</small></b></div>';
  }
  return '<section class="recapBox recapFeature recapStats">'+banner+
    '<div class="recapNumbers">'+stat('평균 득점',avg(0))+stat('평균 실점',avg(1))+stat('시즌 보상',credits(earned))+'</div></section>';
}
function archive(club){
  const past=club.career||[];
  if(!past.length)return '';
  return '<section class="recapBox recapArchive">'+groupTitle('지난 시즌','<span class="recapChamp">'+icon('season',18)+' 통산 우승 '+(club.honors||0)+'회</span>')+
    '<div class="recapPast">'+past.map(s=>'<div><b>'+seasonMark(s.season)+'</b><span>정규 시즌 '+s.rank+'위</span>'+
    (s.champ?'<strong>'+icon('season',18)+'우승</strong>':s.rank<=2?'<span>준우승</span>':'')+'</div>').join('')+'</div></section>';
}
export function records({club,game,started}){
  const rows=table(club);
  return '<div class="recap"><div class="recapColumns"><div class="recapLeft">'+standings(club,rows)+highlight(club)+'</div>'+
    fixtures(club,game,started,rows)+'</div>'+archive(club)+'</div>';
}
