import {db, scouts, positions, attributes} from './league.js';
import {recruitPrice,levels} from './office.js';
import {icon} from './marks.js';

const fullPositions=['포인트 가드','슈팅 가드','스몰 포워드','파워 포워드','센터'];
const delta=d=>'<span class="recDelta '+(d>0?'recGain':d<0?'recLoss':'')+'">'+(d>0?'+':'')+d+'</span>';

// Use the starter covering this position, even when the user has played
// that starter outside their natural position.
export function recruitment({club,game,started,ids,filter=-1,prospect,portrait,price,ratings,action,showSignature}){
  if((started||game?.sheet?.locked)&&!game?.finished){
    return '<section class="recLocked">'+icon('scout',38)+'<h2>경기 중에는 영입할 수 없습니다</h2>'+
      '<p>경기 시작 시 등록한 '+game.sheet.home.length+'명만 출전할 수 있습니다.<br>스카우트는 이번 경기가 끝나면 다시 열립니다.</p>'+
      action('court','','경기 복귀','clubGo')+'</section>'
  }
  const cost=d=>recruitPrice(club,d);
  const pos=positions[filter]===undefined?-1:Number(filter);
  const market=scouts.filter(p=>!club.roster.includes(p.id));
  const choices=market.filter(p=>pos===-1||p.pos===pos);
  const picked=choices.find(p=>p.id===prospect)||choices[0];
  const affordable=choices.filter(p=>cost(p)<=club.cash).length;
  const select=(act,id,content,cls,active)=>action(act,id,content,cls+(active?' recSelected':''))
    .replace('<button ','<button aria-pressed="'+active+'" ');
  const filters=['전체',...positions].map((label,i)=>select('filter',i-1,label,'recTab',pos===i-1)).join('');
  const heading='<div class="recHeading"><h3>영입 후보 <em>'+choices.length+'</em></h3>'+
    '<span>영입 가능 <b>'+affordable+'명</b></span></div>'+
    '<div class="recFilters" role="group" aria-label="포지션 필터">'+filters+'</div>';
  if(!picked){
    const others=market.length>0;
    return '<div class="recPage">'+heading+'<div class="recEmpty">'+icon('check',32)+
      '<h3>'+(others?fullPositions[pos]+' 후보를 모두 영입했습니다':'모든 후보를 영입했습니다')+'</h3>'+
      (others?action('filter',-1,'전체 후보 보기','recReset'):'<p>선발 구성에서 영입한 선수를 선발로 등록할 수 있습니다.</p>')+'</div></div>';
  }
  const rows=choices.map(player=>{
    const available=cost(player)<=club.cash;
    const name='<span class="recName"><b>'+player.name+'</b><small>'+positions[player.pos]+' · '+player.tag+'</small></span>';
    const quote='<span class="recQuote">'+price(cost(player))+(available?'':'<small>예산 부족</small>')+'</span>';
    return select('prospect',player.id,portrait(player)+name+'<strong>'+player.ovr+'</strong>'+quote,'recRow',player===picked);
  }).join('');
  const list='<section class="recPool">'+heading+
    '<div class="recColumns"><span>선수</span><span>OVR</span><span>영입 비용</span></div>'+
    '<div class="recList" role="group" aria-label="영입 후보 명단">'+rows+'</div></section>';
  const base=db[ids?.[picked.pos]??club.roster[picked.pos]];
  const diff=club.cash-cost(picked);
  const profile='<div class="recHero">'+portrait(picked)+
    '<div class="recBio"><span>'+positions[picked.pos]+' &nbsp; #'+picked.no+' &nbsp; '+picked.height+' cm</span>'+
    '<h2>'+picked.name+'</h2><p>'+picked.tag+'</p></div>'+
    '<div class="recScore">OVR<strong>'+picked.ovr+'</strong></div></div>';
  const comparison=base?
    '<div class="recVersus"><div>'+portrait(base)+'<span><small>현재 선발 '+positions[picked.pos]+'</small><b>'+base.name+'</b></span></div>'+
      '<div class="recOverall"><span>OVR</span><b>'+base.ovr+'</b>'+delta(picked.ovr-base.ovr)+'</div></div>'+
    '<div class="recCompare"><div class="recStats recLegend"><span>능력치</span><span></span><span>선발</span><span>후보</span><span>차이</span></div>'+
      Object.entries(attributes).map(([key,label])=>{
        const a=base[key],b=picked[key];
        return '<div class="recStats"><span>'+label+'</span><span class="recGauge" aria-hidden="true">'+
          '<i style="width:'+b+'%"></i><i style="width:'+a+'%"></i></span>'+
          '<b>'+a+'</b><strong>'+b+'</strong>'+delta(b-a)+'</div>';
      }).join('')+'</div>':ratings(picked);
  const deal='<div class="recDeal"><div class="recBill"><span>영입 비용 '+price(cost(picked))+'</span>'+
     '<span>'+(diff>=0?'남는 예산':'부족한 예산')+price(Math.abs(diff))+'</span></div>'+
     action('sign',picked.id,diff<0?'예산 부족':picked.name+' 영입하기','recSign',diff<0)+
     '<small>'+(levels(club).scout?'스카우트 할인 적용 · ':'')+(game?.finished?'다음 경기':'이번 경기')+' 출전 명단에 등록됩니다.</small></div>';
  return '<div class="recPage"><div class="recGrid">'+list+
    '<section class="recDetail" aria-label="영입 선수 분석">'+profile+showSignature(picked)+comparison+deal+'</section></div></div>';
}
