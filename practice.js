import {db,positions,attributes,seasonOver} from './league.js';
import {starters} from './squad.js';
import {levels} from './office.js';
import {icon} from './marks.js';

// Only immutable base ratings and earned deltas are used to reconstruct a
// player. Existing references in the line-up and simulator must stay valid.
const keys=Object.keys(attributes);
const base=Object.fromEntries(Object.values(db).map(d=>[d.id,{...d}]));
const weights=[[2,1,2,3,3,0],[4,2,2,1,2,0],[2,2,2,1,2,1],[1,3,2,1,1,3],[0,4,3,0,1,4]];
const overall=d=>{
  const w=weights[d.pos];
  return Math.round(keys.reduce((n,k,i)=>n+d[k]*w[i],0)/w.reduce((n,v)=>n+v,0))
};
const cap=24,skillCap=12;
const modes={normal:['기본',1,8],hard:['집중',2,18],rest:['회복',0,0]};
const groups={five:'선발',bench:'벤치',all:'전체'};
const locked=g=>!!g?.sheet?.locked&&!g.finished;
const day=c=>seasonOver(c)?(c.season+1)+'-0':c.season+'-'+c.round;
const roster=c=>[...new Set(c.roster)].filter(k=>Object.hasOwn(base,k));
const done=c=>c.practice?.day===day(c)?c.practice.done||{}:{};
const earned=(c,id)=>keys.reduce((n,k)=>n+(c.practice?.growth?.[id]?.[k]||0),0);
const state=c=>c.practice??={growth:{},energy:{},done:{}};
const bound=(n,hi)=>Number.isFinite(n)?Math.max(0,Math.min(hi,Math.round(n))):0;

export function restorePractice(club){
  const growth=club.practice?.growth||{};
  for(const [id,d] of Object.entries(db)){
    let room=cap;
    const clean={};
    for(const key of keys){
      const initial=base[id][key];
      const delta=club.roster.includes(id)?bound(growth[id]?.[key],Math.min(room,skillCap,99-initial)):0;
      d[key]=initial+delta;
      if(delta)clean[key]=delta;
      room-=delta
    }
    d.ovr=overall(d);
    if(growth[id])growth[id]=clean
  }
  if(club.practice){
    club.practice.growth=growth;
    club.practice.energy??={};
    club.practice.done??={}
  }
}

export function readiness(club,id){
  const energy=club.practice?.energy?.[id];
  return Number.isFinite(energy)?bound(energy,100):100
}

// Called immediately after the league records the result. A new season
// restores health; a programme booked before rolling over still counts.
export function settlePractice(club,game){
  const p=state(club),key=club.season+'-'+club.round;
  if(p.settled===key)return;
  p.settled=key;
  const breakTime=seasonOver(club),recover=20+5*levels(club).facility;
  p.energy={};
  for(const id of roster(club)){
    const atEnd=game.energyOf?.(id)??game.players?.find(a=>a.data.id===id)?.energy??game.bench?.[id]??100;
    p.energy[id]=breakTime?100:Math.max(45,bound(atEnd+recover,100))
  }
  p.day=day(club);p.done={};
  choices.delete(club)
}

// Selection is an interface preference. It is never written into the save.
const choices=new WeakMap();
function choice(c){
  const ids=roster(c);
  let pick=choices.get(c);
  if(!pick||!ids.includes(pick.id)){
    const id=ids.find(k=>!done(c)[k])||ids[0];
    pick={id,key:['pass','three','def','inside','reb'][db[id].pos],mode:'normal',group:''};
    choices.set(c,pick)
  }
  return pick
}
function groupIds(c,q){
  if(!q.group)return [q.id];
  const five=starters(c);
  return q.group==='five'?five:roster(c).filter(k=>q.group==='all'||!five.includes(k))
}
function project(club,id,q,lv,applied){
  const player=db[id],current=player[q.key],before=readiness(club,id),rest=q.mode==='rest';
  const [,points,cost]=modes[q.mode];
  const space=Math.min(cap-earned(club,id),skillCap+base[id][q.key]-current,99-current);
  const block=applied[id]?'이번 경기 훈련 완료':rest?(before>=100?'체력 최대':''):
    space<=0?'성장 한도 도달':before-cost<45?'체력 부족':'';
  const gain=rest||block?0:Math.min(space,points+lv.coach);
  const after=block?before:rest?Math.min(100,before+30+5*lv.facility):before-cost;
  const ovr=overall({...player,[q.key]:current+gain});
  return {id,current,before,after,gain,block,ovr}
}
function plans(c,q,lv,applied){
  return groupIds(c,q).map(id=>project(c,id,q,lv,applied))
}

export function practiceAction(club,game,a,id){
  if(!a.startsWith('practice'))return '';
  const q=choice(club);
  if(a==='practicePick'&&roster(club).includes(id)){q.id=id;q.group='';return ''}
  if(a==='practiceGroup'&&Object.hasOwn(groups,id)){q.group=q.group===id?'':id;return ''}
  if(a==='practiceSkill'&&keys.includes(id)){q.key=id;if(q.mode==='rest')q.mode='normal';return ''}
  if(a==='practiceMode'&&Object.hasOwn(modes,id)){q.mode=id;return ''}
  if(a!=='practiceCommit')return '';
  if(locked(game))return '경기가 끝나면 훈련할 수 있습니다';
  const rows=plans(club,q,levels(club),done(club)),eligible=rows.filter(t=>!t.block);
  if(!eligible.length)return rows.length===1?rows[0].block:'선택한 훈련이 가능한 선수가 없습니다';
  const p=state(club),stamp=day(club);
  if(p.day!==stamp){p.day=stamp;p.done={}}
  const recovery=q.mode==='rest';
  for(const row of eligible){
    const {id,gain,after,before}=row;
    if(gain){
      const stats=p.growth[id]??={};
      stats[q.key]=(stats[q.key]||0)+gain;
      db[id][q.key]+=gain;db[id].ovr=row.ovr
    }
    p.energy[id]=after;
    p.done[id]={mode:q.mode,key:q.key,gain,before,after}
  }
  if(eligible.length===1){
    const r=eligible[0];
    return db[r.id].name+' · '+(recovery?'체력 +'+(r.after-r.before)+'%':attributes[q.key]+' +'+r.gain)+' · 체력 '+r.after+'%'
  }
  return eligible.length+'명 '+(recovery?'체력 회복':attributes[q.key]+' 훈련')+' 완료'
}

const mean=xs=>Math.round(xs.reduce((a,b)=>a+b,0)/(xs.length||1));
const note=entry=>entry.mode==='rest'?'회복 +'+bound(entry.after-entry.before,100)+'%':(keys.includes(entry.key)?attributes[entry.key]:'훈련')+' +'+bound(entry.gain,skillCap);
function battery(v){
  const tone=v<60?'#ffa079':v<75?'#ffcf74':'#69dcc6';
  return '<span class="prBattery" style="--charge:'+tone+'"><i><b style="width:'+v+'%"></b></i>'+v+'%</span>'
}

export function practice({club,game,portrait,action}){
  const q=choice(club),ids=roster(club),five=starters(club),lv=levels(club),applied=done(club);
  const live=locked(game),bulk=!!q.group,rest=q.mode==='rest';
  const selected=groupIds(club,q),player=db[q.id],rows=plans(club,q,lv,applied),active=rows.filter(t=>!t.block);
  const count=ids.filter(id=>applied[id]).length,previous=!bulk&&applied[q.id];
  const avg=k=>mean(selected.map(id=>db[id][k]));
  const upcoming=mean(rows.map(t=>t.after)),current=mean(rows.map(t=>t.before));
  const badge=(a,i,t,cls,on)=>action(a,i,t,cls+(on?' prOn':'')).replace('<button ','<button aria-pressed="'+on+'" ');
  const title=bulk?groups[q.group]+' '+selected.length+'명':player.name;
  const list=[...five,...ids.filter(id=>!five.includes(id))].map(id=>{
    const d=db[id],picked=selected.includes(id),entry=applied[id],plan=rows.find(t=>t.id===id);
    const status=entry?note(entry):bulk&&plan&&!live?plan.block||(rest?'회복 +'+(plan.after-plan.before)+'%':attributes[q.key]+' +'+plan.gain):
      (five.includes(id)?'선발':'벤치')+' · '+positions[d.pos];
    return badge('practicePick',id,portrait(d)+'<span><b>'+d.name+'</b><small>'+status+'</small></span>'+
      battery(live&&game.energyOf?Math.round(game.energyOf(id)):readiness(club,id))+(entry?icon('check',16):''),'prAthlete'+(entry?' prDone':''),picked)
  }).join('');
  const pool='<section class="prPool"><div class="prGroups">'+Object.entries(groups).map(([id,name])=>
    badge('practiceGroup',id,name+' 일괄','prGroup',q.group===id)).join('')+'</div>'+
    '<div class="prList" role="group" aria-label="훈련 대상 선수">'+list+'</div></section>';
  const profile='<div class="prHero">'+(bulk?'<div class="prSquad">'+selected.slice(0,3).map(id=>portrait(db[id])).join('')+'</div>':portrait(player))+
    '<div class="prName"><small>'+(bulk?'그룹 평균':positions[player.pos]+'　#'+player.no)+'</small><h3>'+title+'</h3>'+
    '<small>'+(bulk?(live?'경기 진행 중':'훈련 가능 '+active.length+'명'):'누적 성장 +'+earned(club,q.id)+' / '+cap)+'</small></div>'+
    '<div class="prOvr">OVR<b>'+avg('ovr')+'</b></div></div>';
  const attrs='<div class="prSkills" role="group" aria-label="훈련 능력치">'+keys.map(key=>{
    const v=avg(key),on=q.key===key&&!rest;
    const gain=v-mean(selected.map(id=>base[id][key]));
    return badge('practiceSkill',key,'<span>'+attributes[key]+'</span><b>'+v+'</b><i><u style="width:'+v+'%"></u>'+
      (gain?'<em style="left:'+(v-gain)+'%;width:'+gain+'%"></em>':'')+'</i>','prSkill',on)
  }).join('')+'</div>';
  const modesUI='<div class="prModes" role="group" aria-label="훈련 강도">'+Object.entries(modes).map(([k,[label,gain,cost]])=>{
    const sub=k==='rest'?'체력 +'+(30+5*lv.facility)+'%':'+'+(gain+lv.coach)+' · 체력 −'+cost+'%';
    return badge('practiceMode',k,'<b>'+label+'</b><small>'+sub+'</small>','prMode',q.mode===k)
  }).join('')+'</div>';
  const change=(label,a,b,unit='')=>'<div class="prChange"><small>'+label+'</small><div><span>'+a+unit+'</span>'+
    '<svg aria-hidden="true" width="15" height="14" viewBox="0 0 15 14"><path d="M1 7h12m-5-5 5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>'+
    '<b class="'+(b>a?'prUp':b<a?'prDown':'')+'">'+b+unit+'</b></div></div>';
  const rank=avg('ovr'),target=avg(q.key),value=mean(rows.map(t=>t.current+t.gain));
  const disabled=live||!active.length;
  const preview=live?'경기 종료 후 훈련할 수 있습니다.':previous?icon('check',18)+note(previous)+' 완료 · 다음 경기 체력 '+readiness(club,q.id)+'%':
    !active.length?(bulk?'선택한 훈련이 가능한 선수가 없습니다.':rows[0].block):
    (rest?'':change((bulk?'평균 ':'')+attributes[q.key],target,value))+
    (!rest?change('OVR',rank,mean(rows.map(t=>t.ovr))):'')+
    change((bulk?'평균 ':'')+'시작 체력',current,upcoming,'%');
  const label=live?'경기 진행 중':previous?'훈련 완료':!active.length?(rest?'회복 불가':'훈련 불가'):
    (bulk?active.length+'명':title)+' '+(rest?'체력 회복':attributes[q.key]+' 훈련 확정');
  const hint=live?'명단의 체력은 현재 경기 기준입니다.':previous?'다음 경기 후 다시 훈련할 수 있습니다.':bulk&&active.length<rows.length?
    '완료했거나 조건이 맞지 않는 '+(rows.length-active.length)+'명은 제외됩니다.':
    rest?'회복한 체력은 다음 경기 시작 시 적용됩니다.':'능력치는 영구 상승합니다. 훈련 후 체력은 45% 이상이어야 합니다.';
  const detail='<section class="prPlan">'+profile+attrs+modesUI+
    '<div class="prPreview" aria-live="polite">'+preview+'</div>'+
    action('practiceCommit','',label,'clubGo prCommit'+(rest?' prRest':''),disabled)+
    '<p class="prTip">'+hint+'</p></section>';
  return '<div class="practicePage"><div class="prHead"><div><h2>개인 훈련 <span>'+count+' / '+ids.length+'명 완료</span></h2>'+
    '<p>경기마다 선수별 1회 · 능력치별 최대 +12, 상한 99</p></div>'+
    '<div class="prStaff">'+icon('coach',17)+'훈련 효과 +'+lv.coach+'<i></i>경기 후 체력 +'+(20+lv.facility*5)+'%</div></div>'+
    '<div class="prGrid">'+pool+detail+'</div></div>'
}
