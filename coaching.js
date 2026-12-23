// A possession owns five matchup slots, not references to transient player
// objects. These decisions survive a save, and never run in a drill or replay.
import {tactics,teams} from './league.js';
const rim=12.425;
const dir=p=>p.team?-1:1;
const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const range=p=>Math.hypot(rim-dir(p)*p.x,p.z);
const deep=p=>range(p)>=6.75||Math.abs(p.z)>=6.6;
const cap=(v,a,b)=>Math.max(a,Math.min(b,v));
export const names={
  roll:'롤맨 연결',pullup:'스크린 뒤 점퍼',turn:'스크린 돌파',kick:'더블팀 탈출',
  screen:'오프볼 스크린',backdoor:'백도어 컷',switch:'스위치 수비',post:'높이 공략',
  isolate:'스피드 공략',hold:'시간 소진',last:'마지막 공격',chase:'3점 우선',takeFoul:'파울 작전'
};
export function recordRead(g,key,reason,team=g.possession){
  if(g.training||g.replay)return;
  const s=g.scheme;
  const stamp=team+'-'+key;
  // A switch may be visible across many simulation frames. Count it once.
  if(!s||s.logged[stamp])return;
  s.logged[stamp]=true;
  const stats=g.readStats??=[{},{}];
  stats[team][key]=(stats[team][key]||0)+1;
  g.read={key,label:names[key],reason,team,at:g.time,quarter:g.quarter,trip:g.trip};
}

function board(g){
  // Midgame saves from earlier versions have no scoring history. Start
  // tracking from the current score instead of treating it as a scoring run.
  const b=g.opposition??={period:g.quarter,score:g.trip>1||g.quarter>1?g.score.slice():[0,0],
    base:null,run:0,lastRequest:-90,lastChange:-8};
  if(b.period!==g.quarter){
    b.period=g.quarter;b.run=0;b.score=g.score.slice();b.base=null;
    g.awayRequest=false;
  }
  const [us,them]=g.score;
  if(them>b.score[1])b.run=0;
  if(us>b.score[0])b.run+=us-b.score[0];
  b.scored=us>b.score[0];
  if(b.scored||them>b.score[1])b.score=g.score.slice();
  return b
}
// Called from the scorer's table after a goal is official. A request does
// not stop the clock. The table decides eligibility and remaining quota.
export function assessAway(g){
  if(g.training||g.replay||!g.sheet||!g.active||g.clock<=0)return;
  const b=board(g);
  if(g.awayRequest||g.sheet.timeout||g.time-b.lastRequest<19)return;
  const behind=g.score[0]-g.score[1];
  const clutch=g.quarter>=4&&g.clock<16&&behind>=1&&behind<=5&&g.clock>.65;
  const run=b.run>=6&&behind>=-2&&g.clock>3;
  if(run||clutch&&(b.scored||g.possession===1)){
    b.lastRequest=g.time;
    g.awayRequest=true;
    g.awayReason=clutch?behind+'점 차, 마지막 공격 준비':teams[0].short+' '+b.run+'점 연속 득점 차단';
    b.reset=true;b.run=0;
  }
}
function counters(g){
  let three=0,lost=0;
  for(const id in g.stats){
    const st=g.stats[id];
    if(id[0]==='r')lost+=st.to||0;
    else three+=st.threeMade||0
  }
  return {trip:g.trip,points:g.score[0],three,lost,away:g.score[1]}
}
function adjustAway(g){
  if(g.training||!g.sheet)return;
  assessAway(g);
  const b=board(g),now=counters(g);
  const old=b.base??=now;
  const behind=g.score[0]-g.score[1],clutch=g.quarter>=4&&g.clock<20;
  const length=now.trip-old.trip;
  if(!b.reset&&!clutch&&length<5)return;
  if(!clutch&&g.trip-b.lastChange<4)return;
  const lead=behind>0,need=clutch&&behind>=3;
  let play=g.awayPlay,def=g.awayDefense;
  const reasons=[];
  const offense=(next,why)=>{if(next!==play){play=next;reasons.push(why)}};
  const defense=(next,why)=>{if(next!==def){def=next;reasons.push(why)}};
  if(need)offense('space','3점 기회 확보');
  else if(now.lost-old.lost>=2||g.defense==='press'&&lead)offense('motion','압박을 컷인으로 공략');
  else if(g.defense==='zone')offense('space','지역방어 바깥 공략');
  else if((length>=5&&now.away-old.away<3)||b.reset){
    const big=g.players[9],short=g.players[4].data.height;
    const path=big.data.height>=short+4&&big.energy>30?'post':'pick';
    offense(play===path?'motion':path,'정체된 공격 전환')
  }
  if(clutch&&lead)defense('press','남은 시간 압박');
  else if(now.three-old.three>=2)defense('man','외곽 슈터 밀착');
  else if(now.points-old.points>=5||b.reset)defense(g.offense==='space'?'man':'zone','골밑 실점 억제');
  else if(behind>=7&&def!=='press')defense('press','점수 차 추격');
  else if(def==='press'&&g.players[5].energy<48)defense('man','앞선 체력 안배');
  if(reasons.length){
    g.awayPlay=play;g.awayDefense=def;b.lastChange=g.trip;
    g.coachChange={play,defense:def,label:tactics.offense[play][0]+' · '+tactics.defense[def][0],
      reason:reasons.join(' / '),at:g.time,quarter:g.quarter}
  }
  if(length>=5||b.reset)b.base=now;
  b.reset=false
}
export function beginTrip(g){
  if(g.training)return;
  adjustAway(g);
  resetCoverage(g,{})
}
export function resetCoverage(g,logged=g.scheme?.logged||{}){
  g.scheme={trip:g.trip,play:g.play,cover:g.coverage,logged,marks:[0,1,2,3,4],chase:-1}
}
const pace=g=>g.half*(g.pace>0?1.19:g.pace<0?.78:1);
function closest(g,p){return g.players[g._nearest(p)]}
function deny(p,q){
  return (p.x-q.x)*dir(p)>.02||Math.abs(q.z)>Math.abs(p.z)+.16;
}
function setWeakSide(g,s,lead){
  if(!lead||g.drive||g.half<.34||g.half>1.75||s.cut||g.push||g.secondChance||g.coverage==='zone')return;
  if(g.play==='pick'||g.play==='post'&&g.coverage!=='press')return;
  const base=g.possession*5;
  let best=-100,wing=-1;
  for(const slot of [1,2]){
    const a=g.players[base+slot],b=g.players[5-base+slot];
    if(a===lead||Math.abs(a.z)<2.2)continue;
    const over=deny(a,b);
    if(g.play!=='motion'&&!over)continue;
    const score=(over?2:0)+Math.abs(a.z)*.16-gap(a,b)*.26+(g.cutter===slot?.36:0);
    if(score>best){best=score;wing=slot}
  }
  if(wing<0)return;
  const a=g.players[base+wing],side=a.z>0?1:-1;
  const over=deny(a,g.players[5-base+wing]);
  let big=3;
  const target={x:8.67*dir(a),z:3.65*side};
  if(gap(g.players[base+4],target)<gap(g.players[base+3],target))big=4;
  if(lead.slot===big)big=7-big;
  const blind=g.play!=='motion'||over&&g.coverage==='press';
  s.cut={wing,side,big:blind?-1:big,start:g.half,release:g.half+(blind?.06:1.36),x:8.67,z:3.65*side}
}
function exchange(g,s,handler,screener,isPick){
  const off=5*g.possession,def=5-off;
  const set=g.players[off+screener],using=g.players[off+handler];
  const trail=g.players[def+handler],help=g.players[def+screener];
  if(s.switched||g.coverage==='zone'||set.action!=='screen'||gap(using,set)>2.75||gap(trail,set)>1.45)return;
  if(!isPick)recordRead(g,'screen',set.data.name+' 스크린으로 '+using.data.name+'의 길을 엽니다.');
  if(g.coverage==='press'||gap(help,using)>3.32||gap(trail,set)>1.16)return;
  // Only exchange after the cutter has engaged the screen. A slow centre
  // drops rather than chasing the guard on an uncontested perimeter.
  const corner=gap(trail,using)+.57>gap(help,using);
  const versatile=help.data.speed>=70||g.shotClock<7;
  const need=trail.screen>0||gap(trail,set)<.99;
  if(!corner&&!(versatile&&need))return;
  s.marks[handler]=screener;s.marks[screener]=handler;s.switched=true;
  trail.screen=0;
  recordRead(g,'switch','수비 전환, '+help.data.name+' 대 '+using.data.name,1-g.possession)
}
function chaseFoul(g,s,lead){
  if(!lead||g.quarter<4||g.clock<.62||g.clock>17||g.handoff||g.windup||g.phase!=='live')return -1;
  const team=1-g.possession,plan=team?'auto':g.endPlan||'auto';
  const deficit=g.score[lead.team]-g.score[team];
  if(plan==='stay'||deficit<=0||deficit>7||g.time<(g.foulWait||0))return -1;
  if(plan!=='foul'&&(g.clock>Math.min(deficit<3?8.8:12.5,g.shotClock+.5)||deficit>5&&g.clock<3))return -1;
  if(s.chase>=0&&!(g.manual&&s.chase===g.selected)&&g.players[s.chase].team===team&&gap(g.players[s.chase],lead)<2)return s.chase;
  let best=Infinity,k=-1;
  for(let i=team*5;i<team*5+5;i++){
    if(g.manual&&i===g.selected)continue;
    const a=g.players[i];
    if(a.jump>.1||a.mark>.08)continue;
    const val=gap(a,lead)+(g.stats[a.data.id].pf>=4?.96:0);
    if(val<best){best=val;k=i}
  }
  return k
}
// Compute assignments once per tick, before either five starts moving.
// The chase must be in place before a dribble is actually within reach.
export function scout(g){
  if(g.training)return;
  if(!g.scheme||g.scheme.trip!==g.trip)beginTrip(g);
  const s=g.scheme;
  if(s.cover!==g.coverage||s.play!==g.play){
    s.marks=[0,1,2,3,4];s.switched=false;s.cut=null;
    s.play=g.play;s.cover=g.coverage;s.pickDone=false
  }
  const lead=g.players[g.ball.owner];
  s.chase=chaseFoul(g,s,lead);
  if(g.half<0||g.handoff||g.phase!=='live'||g.windup||!lead)return;
  const t=pace(g);
  if(g.play==='pick'&&t>.98&&t<2.48&&lead.slot===0)exchange(g,s,0,4,true);
  setWeakSide(g,s,lead);
  const cut=s.cut;
  if(cut&&cut.big>=0&&g.half<=cut.release+.08)exchange(g,s,cut.wing,cut.big,false)
}
export function coverSlot(g,i){return !g.training&&g.coverage!=='zone'?g.scheme?.marks?.[i]??i:i}
export function chaseTarget(g,p,a){
  if(!a||g.training||g.scheme?.chase!==p.team*5+p.slot)return;
  // Show the ball-side hand, close on the hip and play the dribble.
  const d=dir(a);
  return [a.x*d+.25+.16*a.vx*d,a.z+cap((g.ball.z-a.z)*.76,-.39,.39)+.16*a.vz]
}
export function screenSpot(g,p){
  const cut=g.scheme?.cut;
  return !!cut&&cut.big===p.slot&&g.half<cut.release&&g.half>=cut.start&&!g.drive&&!g.training
}
export function weakRoute(g,p,has){
  const cut=g.scheme?.cut,t=g.half;
  if(g.training||has||!cut||t<cut.start||g.drive||g.push||t>cut.release+1.95)return;
  if(p.slot===cut.big){
    if(t<cut.release)return [cut.x,cut.z];
    return [8.5,5.94*cut.side];
  }
  if(p.slot!==cut.wing)return;
  if(t<cut.release-.55)return [7.32,5.38*cut.side];
  if(t<cut.release-.14)return [7.98,4.35*cut.side];
  return [11.65,cut.side*1.18]
}

// Penalize a passing angle with a defender in the path. Use the same
// court coordinates for either direction of play and account for drift.
export function passingLane(g,p,q){
  const dx=q.x-p.x,dz=q.z-p.z,len=dx*dx+dz*dz;
  let room=2.4;
  for(let k=(1-p.team)*5;k<(2-p.team)*5;k++){
    const a=g.players[k],t=((a.x-p.x)*dx+(a.z-p.z)*dz)/(len+.01);
    if(t<.11||t>.95)continue;
    const eta=Math.min(.28,.09+t*Math.sqrt(len)/16);
    room=Math.min(room,Math.hypot(a.x+a.vx*eta-p.x-dx*t,a.z+a.vz*eta-p.z-dz*t))
  }
  return room
}
function feed(g,p,q,key,why,style='auto'){
  if(!q||q===p||g.crossed&&q.x*dir(p)<.5||Math.min(g.shotClock,g.clock)<.93+gap(p,q)/15)return false;
  if(!g._passTo(q.team*5+q.slot,false,style))return false;
  g.drive=0;g.push=false;
  recordRead(g,key,why);
  return true
}
function drive(g,p,key,why){
  g.drive=g.held+cap((range(p)-1.5)/4.13,.74,1.72);
  recordRead(g,key,why);
  return true
}
function crowded(g,p){
  let n=0;
  for(let j=5*(1-p.team);j<5*(2-p.team);j++){
    const b=g.players[j];
    if(gap(p,b)<1.56)n++;
  }
  return n>=2
}
function kick(g,p){
  if(g.passes>=4||!crowded(g,p))return false;
  let best=.8,to;
  for(let i=p.team*5;i<p.team*5+5;i++){
    const q=g.players[i],r=range(q);
    if(q===p||!deep(q)||r>8.45||q.data.three<66||q.action==='screen')continue;
    const space=gap(q,closest(g,q)),lane=passingLane(g,p,q);
    if(space<1.67||lane<.31)continue;
    const value=space*.86+q.data.three*.054+lane*.34-gap(p,q)*.09;
    if(value>best){to=q;best=value}
  }
  return !!to&&feed(g,p,to,'kick',to.data.name+'에게 오픈 3점 기회가 납니다.','overhead')
}

export function lateRead(g,p){
  if(g.quarter<4||g.training)return false;
  const time=g.clock,margin=g.score[p.team]-g.score[1-p.team],s=g.scheme;
  s.wait=false;
  if(margin>0&&time<g.shotClock-.1){
    s.wait=true;
    recordRead(g,'hold','공격 시간보다 경기 시간이 짧습니다.');
    if(g.half>=0&&g.held>.44&&!p.move&&!s.outlet&&time>3&&crowded(g,p)){
      const q=g.players[g._bestTarget(p)];
      if(q&&gap(q,closest(g,q))>1.66&&passingLane(g,p,q)>1){
        s.outlet=feed(g,p,q,'hold','압박을 풀고 시간을 씁니다.')
      }
    }
    return true
  }
  if(time>11.5||g.shotClock<time-.1)return false;
  if(margin===0||margin>=-2&&time<=7.2){
    recordRead(g,'last','상대 공격 시간을 줄이는 마지막 한 포제션입니다.');
    if(g.half>=0&&time>(margin===0?3.12:2.57)&&range(p)>2.35){
      s.wait=true;
      if(g.held>.46&&!p.move)kick(g,p);
      return true
    }
    if(g.half>=0&&time<=1.04&&g.held>.105&&!p.move)return g._shoot(null,range(p)<3.45?'layup':'jumper')
  }
  if(margin<=-3){
    recordRead(g,'chase','외곽에 슈터를 배치합니다.');
    if(deep(p)&&range(p)<8.47&&g.held>.235&&!p.move){
      if(time<2.42||gap(p,closest(g,p))>1.34||p.data.three>=81)return g._shoot(null,'jumper')
    }
    if(!p.move&&g.held>.27&&g.passes<3&&time>1.25){
      let option,best=-Infinity;
      for(let i=p.team*5;i<p.team*5+5;i++){
        const q=g.players[i];
        if(q===p||!deep(q)||range(q)>8.4)continue;
        const val=q.data.three+4*gap(q,closest(g,q))-gap(p,q)+passingLane(g,p,q)*2;
        if(val>best){best=val;option=q}
      }
      if(option&&feed(g,p,option,'chase','외곽 슈터를 찾아냅니다.'))return true
    }
    if(g.half>=0&&time<5&&time>1.65&&!p.move&&g.held<1.5)return true;
  }
  return false
}
export function clockRoute(g,p,has){
  if(g.training||g.quarter<4||g.half<0)return;
  const margin=g.score[g.possession]-g.score[1-g.possession];
  if(margin<=-3&&g.clock<11.5){
    if(has){
      const a=cap(Math.atan2(p.z,rim-dir(p)*p.x),-1.26,1.26);
      return [rim-7.08*Math.cos(a),7.08*Math.sin(a)]
    }
    const s=g.side;
    if(p.data.three>69)return [[4.98,-s*1.32],[7.63,-s*5.55],[7.63,5.55*s],[11.1,6.73*s],[11.1,-6.73*s]][p.slot]
  }
  if(has&&g.scheme?.wait&&!(g.manual&&g.selected===p.slot+5*p.team)){
    const a=Math.sin(g.time*1.41+p.slot),side=p.z>0?1:-1;
    return [4.37+.96*a,3.48*side+.84*Math.cos(g.time*1.23)]
  }
}

// Select a specific answer only when the defence concedes it. If no
// advantage emerges, keep running the team's original offence.
export function readCourt(g,p,b){
  if(g.training||g.half<0||g.held<.22||g.shotClock<1.28||g.clock<1.26||g.passes>=4||p.move)return false;
  const s=g.scheme,d=dir(p),r=range(p),dist=gap(p,b),team=p.team*5;
  const clock=g.quarter>=4&&g.clock<11.5&&g.score[p.team]+3<=g.score[1-p.team];
  if(clock)return false;
  if(r>1.93&&kick(g,p))return true;
  if(g.push||g.drive)return false;
  const c=s.cut;
  if(c&&g.half>c.release-.08&&g.half<c.release+1.81){
    const q=g.players[team+c.wing],guard=closest(g,q);
    const behind=(q.x-guard.x)*d;
    if(q!==p&&q.vx*d>1.35&&range(q)<4.77&&(behind>-.36||gap(q,guard)>1.52)&&passingLane(g,p,q)>.46){
      if(feed(g,p,q,'backdoor',q.data.name+'의 골밑 컷을 잡아냈습니다.',gap(p,q)<7.4?'bounce':'overhead'))return true
    }
    if(q===p&&r<4.76)return drive(g,p,'backdoor','컷인 후 림까지 파고듭니다.')
  }
  const t=pace(g);
  if(g.play==='pick'&&p.slot===0&&!g.passes&&t>=1.88&&t<3.66&&!s.pickDone){
    const big=g.players[team+4],mark=closest(g,big);
    const advantage=big.data.height-mark.data.height,clear=gap(big,mark),depth=(big.x-p.x)*d;
    // A big dropping below the arc leaves a pocket to pull up into.
    if(t<2.86&&dist>1.69&&r<7.95&&p.data.three>=71&&
       (b.x-p.x)*d>1.24&&g._shoot(null,'pullup')){
      recordRead(g,'pullup','수비가 물러난 틈에 바로 올라갑니다.');return true
    }
    if(depth>1.44&&range(big)<4.35&&(clear>1.35||advantage>=8)&&passingLane(g,p,big)>.33){
      const aerial=clear>1.55&&range(big)<3.73&&p.data.pass>77&&g._lobTarget(p,team+4)>=0;
      if(feed(g,p,big,'roll',big.data.name+'의 롤인에 맞춰 연결합니다.',aerial?'alley':'bounce'))return true
    }
    if(t<2.9)return true;
    if((b.x-p.x)*d<.32||Math.abs(b.z-p.z)>1.34||s.switched&&p.data.speed>b.data.speed+9){
      s.pickDone=true;return drive(g,p,'turn','수비가 스크린을 돌아오기 전에 파고듭니다.')
    }
    if(t<3.25)return true;
    s.pickDone=true
  }
  // A switched guard has trouble containing a frontcourt player on the
  // low block. A fast guard can also beat a slower big off the bounce.
  if(g.half>1.04||g.passes){
    if(r<4.18&&p.data.height-b.data.height>=9&&p.data.inside>74&&dist<1.8){
      if(g._shoot(null,'post')){
        recordRead(g,'post',p.data.name+'의 신장 우위를 살립니다.');return true
      }
    }
    if(r>4.32&&r<7.93&&p.data.speed-b.data.speed>=12&&dist<1.66&&p.slot<3&&g.half>1.5){
      if(!s.logged[p.team+'-isolate']&&p.data.speed>85&&g.movesInTrip===0&&g.shotClock>3&&g.clock>3)g._handle('spin');
      return drive(g,p,'isolate','느린 수비를 상대로 일대일 돌파를 시도합니다.')
    }
    if(g.passes<2&&r>4.3){
      for(let k=team+3;k<team+5;k++){
        const q=g.players[k],mark=closest(g,q);
        if(q===p||q.data.height-mark.data.height<10||q.data.inside<76||range(q)>3.59||passingLane(g,p,q)<.48)continue;
        if(feed(g,p,q,'post',q.data.name+'에게 골밑 미스매치가 났습니다.','bounce'))return true
      }
    }
  }
  return false
}
