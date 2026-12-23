// Commentary observes the match, including the score *after* each basket.
// Keep vocabulary rotation and period totals outside the game's save and RNG.
const books=new WeakMap();
const name=s=>String(s||'').trim().replace(/^[A-Z]\.\s*/,'');
const coda=s=>(s.charCodeAt(s.length-1)-0xac00)%28;
const subject=s=>s+(coda(s)?'이':'가');
const via=s=>s+(coda(s)&&coda(s)!==8?'으로':'로');
const period=q=>q<=4?q+'쿼터':q===5?'연장전':(q-4)+'차 연장전';
const finishes={
  euro:['유로스텝','첫발로 수비를 유인하고 반대쪽으로 빠졌어요.'],
  pump:['펌프 페이크에 이은 점퍼','먼저 슛을 보여 주고 한 박자 늦게 던졌죠.'],
  post:['포스트 훅','수비를 등지고 먼 쪽 손으로 마무리했어요.'],
  dunk:['덩크', '한 손으로 림 위에서 끝냈어요.'],
  twohand:['투핸드 덩크', '두 손으로 공을 끝까지 지켜냈죠.'],
  alley:['앨리웁 덩크', '패스 높이와 점프 타이밍이 딱 맞았어요.'],
  stepback:['스텝백', '한 발 물러나서 슛 공간을 만들었죠.'],
  double:['더블 클러치', '공중에서 공을 한 번 내린 게 묘수였어요.'],
  reverse:['리버스 레이업', '림을 방패 삼아 반대쪽에서 올렸죠.'],
  floater:['플로터', '블록이 오기 전에 높이 띄웠어요.'],
  layup:['레이업', '골밑까지 파고든 선택이 좋았어요.'],
  fade:['페이드어웨이', '뒤로 몸을 빼면서도 중심을 잡았어요.'],
  pullup:['풀업 점퍼', '달리다 멈추는 순간에 균형을 잘 잡았죠.'],
  jumper:['점프슛', '슛을 쏠 때 팔이 끝까지 뻗어 나오죠.']
};
function book(g){
  let b=books.get(g);
  if(!b||b.q!==g.quarter){
    const start=g.quarter===1?[0,0]:g.periods?.[g.quarter-2]??(b?.q===g.quarter-1?b.end:null);
    b={q:g.quarter,start,counts:b?.counts||{}};
    books.set(g,b)
  }
  return b
}
const line=(priority,call,analysis='')=>({call,analysis,priority});
function scoreLine(g,team,b,pick,text,free){
  const f=g.flight||{},w=g.whistle||{};
  const i=free?w.team??g.possession:g.possession;
  const pts=free?1:Number(text.match(/\+([23])/u)?.[1])||f.points||2;
  const d=g.score[i]-g.score[1-i], lead=team[i];
  // A made shot may already have moved into the drop phase, with a new
  // player in the shooter's old slot. Use the recorded ID or call.
  const who=name(free?w.shooter:f.name)||name(g.players?.find(p=>p.data.id===f.id)?.data.name)||name(text).split(' ')[0];
  const assist=f.assist==null?'':name(g.players?.find(p=>p.data.id===f.assist)?.data.name);
  const andOne=!free&&text.includes('추가 자유투');
  const style=f.style||f.finish;
  const [action,why]=finishes[style]||[];
  const three=pts===3;
  const move=free?'자유투':three?'3점슛':action||'2점슛';
  const buzzer=!free&&g.clock===0;
  const first=g.score[0]+g.score[1]===pts;
  const flip=d>0&&d<pts;
  const throwNumber=w.total>1?['','첫 번째 ','두 번째 ','세 번째 '][w.attempt]||'':'';
  if(buzzer&&!andOne)b.buzzer=who+'의 '+(flip?'역전 ':d===0?'동점 ':'')+'버저비터! ';
  const pressure=g.quarter>=4&&g.clock<12&&Math.abs(d)<=3;
  let call;
  if(andOne)call=who+', 득점에 추가 자유투까지!';
  else if(buzzer)call=who+', '+(flip?'역전 ':d===0?'동점 ':'')+'버저비터!';
  else if(d===0)call=who+', '+via(move)+' 동점!';
  else if(flip)call=who+', '+via(move)+' 역전!';
  else if(first)call=who+', '+via(move)+' 선취점!';
  else if(free)call=who+', '+throwNumber+'자유투 성공.';
  else if(three)call=pick('three',who+', 3점 터집니다!',who+', 외곽에서 석 점!',who+', 3점슛 꽂힙니다!');
  else if(['alley','dunk','twohand'].includes(style))call=who+', '+move+'!';
  else call=pick('basket',who+', '+move+' 성공!',who+', 두 점 보탭니다!',who+', '+move+' 들어갑니다!',who+', 깔끔한 마무리!');
  const total=g.stats?.[f.id]?.pts;
  let analysis='';
  if(andOne)analysis='접촉이 있어도 슛 동작을 끝까지 가져갔어요.';
  else if(free&&w.attempt<w.total)analysis=w.attempt+1===w.total?'한 번 더 남아 있습니다.':'아직 두 번 더 남아 있습니다.';
  else if(flip||d===pts&&!first)analysis=lead+', '+d+'점 앞서갑니다.';
  else if(d===0)analysis=g.score[0]+' 대 '+g.score[1]+', 다시 균형이 맞춰졌어요.';
  else if(pressure)analysis=Math.abs(d)+'점 차입니다. 다음 수비가 중요해요.';
  else if(total>=10&&Math.floor(total/5)>Math.floor((total-pts)/5))analysis=who+', 벌써 '+total+'점째예요.';
  else if(free)analysis=d<0?Math.abs(d)+'점 차까지 따라붙었어요.':'이제 '+d+'점 차예요.';
  else if(g.secondChance&&style!=='alley')analysis=pick('putback','공격 리바운드가 득점까지 이어졌어요.','한 번 더 잡아낸 게 컸어요.');
  else if(g.play==='motion'&&g.passes>=2&&assist&&style!=='alley')analysis=pick('motion','패스를 두 번 이상 돌려서 기회를 만들었죠.',assist+'의 마지막 패스가 좋았어요.');
  else if(g.coverage==='zone'&&three)analysis=pick('zone','외곽이 터지면 지역 방어가 넓어져야죠.','지역 방어의 바깥쪽을 잘 공략했어요.');
  else if(assist&&style!=='alley')analysis=pick('assist',assist+'의 패스가 득점으로 이어졌죠.',subject(assist)+' 슛 기회를 만들어 줬어요.',why||'마지막 패스가 좋았어요.');
  else if(three&&style==='jumper')analysis=pick('range','외곽이 터지면 수비가 더 나와야 하죠.','이렇게 되면 골밑도 넓게 쓸 수 있어요.');
  else analysis=why||'';
  return line(pressure||buzzer||flip?5:free?3:4,call,analysis)
}
function recap(g,b,team,final){
  const [a,c]=g.score,i=a>=c?0:1,gap=Math.abs(a-c),q=g.quarter;
  const result=a===c?a+' 대 '+c+(b.buzzer?'':', 동점'):team[i]+', '+g.score[i]+' 대 '+g.score[1-i]+' '+(final?'승리':'리드');
  const title=final?'경기 종료':q===2?'전반 종료':period(q)+' 종료';
  const buzzer=b.buzzer||'';
  const call=buzzer+(q>=4&&!final?(buzzer?'':'동점입니다. ')+period(q+1)+'으로 갑니다!':(buzzer?'':title+'! ')+result+'!');
  let analysis='';
  if(b.start){
    const prev=b.start[0]-b.start[1];
    const delta=a-c-prev;
    const edge=team[delta>0?0:1];
    if(gap&&prev*(a-c)<0)analysis=team[i]+', 이번 '+(q>4?'연장':'쿼터')+'에 경기를 뒤집었죠.';
    else if(!gap&&prev)analysis=edge+', '+Math.abs(prev)+'점 차를 따라잡았어요.';
    else if(delta&&q>1&&(!final||edge===team[i]))analysis=edge+', 이번 '+(q>4?'연장':'쿼터')+'에만 '+Math.abs(delta)+'점 더 넣었어요.';
  }
  if(final&&!analysis){
    const leader=g.players?.filter(p=>p.team===i).sort((x,y)=>(g.stats?.[y.data.id]?.pts||0)-(g.stats?.[x.data.id]?.pts||0))[0];
    const pts=leader&&g.stats?.[leader.data.id]?.pts;
    if(pts>=8)analysis=subject(name(leader.data.name))+' '+pts+'점으로 승리를 도왔죠.';
  }
  if(!analysis&&!final&&q>=4)analysis='연장에선 첫 수비부터 집중해야 해요.';
  if(!analysis&&gap>0&&gap<=3)analysis=final?'단 '+gap+'점 차로 끝났네요.':'한 번의 공격으로 따라잡을 수 있는 차이죠.';
  if(!analysis&&gap>=4&&!final)analysis=team[1-i]+(q===1?', 수비부터 풀어갈 필요가 있어요.':q===2?', 후반엔 첫 수비가 중요해요.':', 이제는 득점 속도를 높여야죠.');
  b.end=g.score.slice();
  return line(5,call,analysis)
}

// Priority 1: setup, 2: action, 3: possession, 4: score or stoppage, 5: climax.
export function broadcastLine(g,type,text='',ctx={}){
  if(!g||g.training||g.replay)return null;
  const team=[ctx.home||'서울',ctx.away||'상대 팀'],b=book(g);
  const pick=(key,...items)=>{
    const n=b.counts[key]??0;b.counts[key]=n+1;
    return items[n%items.length]
  };
  const w=g.whistle||{},f=g.flight||{},p=g.players?.[g.ball?.owner];
  const ballTeam=team[g.possession],q=g.quarter;
  switch(type){
    case 'jump':return line(3,team[g.possession]+', 점프볼을 따냅니다!');
    case 'tip': {
      if(g.clock===(q<=4?90:45))b.start=g.score.slice();
      else if(g.clock<(q<=4?88:43))return line(3,period(q)+', 경기 이어갑니다.');
      const intro=q===1?team[0]+' 대 '+team[1]+', 경기 시작합니다!':q===3?'후반전 시작합니다.':period(q)+' 시작합니다.';
      const plan=g.coverage==='press'?'압박 수비를 어떻게 풀어낼지 보세요.':g.coverage==='zone'?'지역 방어 사이로 공을 넣는 게 중요해요.':({pick:'스크린 뒤 골밑으로 빠지는 선수를 보세요.',space:'외곽 슈터들이 얼마나 벌려 서는지 보시죠.',motion:'패스한 선수가 어디로 움직일지 보세요.',post:'골밑에서 자리를 잡는 게 먼저예요.'})[g.play];
      return line(3,intro,plan)
    }
    case 'last': {
      if(g.clock<=0)return null;
      const left=Math.ceil(g.clock);
      const warning=g.shotClock<g.clock-.99&&g.phase==='live'?'공격 시간이 먼저 끝납니다.':'';
      return line(3,period(q)+' 종료까지 '+left+'초!',warning)
    }
    case 'quarter':case 'end':return recap(g,b,team,type==='end');
    case 'score':case 'free':return scoreLine(g,team,b,pick,text,type==='free');
    case 'shoot':{
      const shooter=name(f.name||g.players?.[f.from]?.data.name);
      if(!shooter)return null;
      if(g.clock<=1.2)return line(3,shooter+', 종료 직전에 던집니다!');
      if(f.points===3)return line(2,pick('shot',shooter+', 3점 시도!',shooter+', 외곽에서 던집니다!'));
      return line(2,shooter+', '+(finishes[f.style]?.[0]||'슛')+' 시도!');
    }
    case 'miss':
      if(text.includes('자유투'))return line(3,name(w.shooter||text.split(' 자유투')[0])+', 자유투가 빗나갑니다.');
      if(text.includes('블록슛'))return line(3,name(text.split(' 블록슛')[0])+', 쳐냅니다!','블록 이후에 공부터 잡아야 해요.');
      return line(2,pick('miss','슛이 빗나갑니다.','들어가지 않습니다.','아, 아깝습니다!'));
    case 'pass':{
      const to=name(p?.data.name||text.split(' · ')[1]);
      if(!to)return null;
      const from=name(g.players?.[g.lastPass?.slot]?.data.name);
      if(g.lastPass?.style==='alley')return line(2,'림 위로 띄웁니다!');
      const lane=g.lastPass?.style==='bounce'?'바운드 패스':g.lastPass?.style==='overhead'?'오버헤드 패스':'패스';
      return line(1,pick('pass',to+', 받아냅니다.',from?from+'의 '+lane+', '+to+'에게.':to+'에게 연결합니다.',subject(to)+' 공을 받습니다.'))
    }
    case 'move':
      if(!p)return null;
      return line(1,name(p.data.name)+', '+({spin:'스핀으로 돌아 나옵니다!',cross:'크로스오버!',between:'다리 사이로!',behind:'등 뒤로 돌립니다!'}[p.move]||'드리블!'));
    case 'steal':
      return line(3,name(p?.data.name||text.split(' 스틸')[0])+', 가로챕니다!',pick('steal','수비가 자리 잡기 전에 달려야죠.','여기선 첫 패스가 빨라야 해요.'));
    case 'rebound':{
      const who=name(p?.data.name||text.split(/ (?:공격|수비) 리바운드/)[0]);
      if(text.includes('공격 리바운드'))return line(3,who+', 공격 리바운드!',pick('second','골밑에서 한 번 더 노릴 수 있죠.','다시 바깥으로 빼도 좋습니다.'));
      return line(2,pick('board',who+', 수비 리바운드.',subject(who)+' 잡아냅니다.',ballTeam+', 공을 가져옵니다.'));
    }
    case 'foul': {
      const who=name(w.offender),shooter=name(w.shooter);
      if(!who)return null;
      const pf=g.stats?.[w.offenderId]?.pf;
      const count=w.total===3?'세 개':w.total===2?'두 개':'한 개';
      const call=w.total===1?shooter+', 추가 자유투 한 개입니다!':w.total?who+' 파울! '+shooter+', 자유투 '+count+'.':who+', '+w.label+'입니다.';
      let reason=pf>=5?who+', 다섯 번째 반칙으로 물러납니다.':pf===4?'반칙이 네 개라 수비가 부담스러워졌어요.':'';
      if(!reason&&w.label?.includes('파울 작전'))reason='시계를 멈추고 한 번 더 공격할 시간을 벌었어요.';
      if(!reason)reason=w.kind==='bonus'?'팀 파울로 자유투가 주어지죠.':w.total===3?'3점슛 동작에서 나온 반칙이에요.':w.total===1?'득점까지 인정됐습니다.':!w.total?'사이드라인에서 다시 공격합니다.':'슈팅 동작에서 접촉이 있었어요.';
      return line(4,call,reason)
    }
    case 'violation':return line(4,text.includes('8초')?'8초 안에 하프라인을 넘지 못했습니다.':'24초 공격 시간 초과!',ballTeam+'의 공격으로 바뀝니다.');
    case 'read': {
      const notes={roll:'스크린을 건 선수가 바로 골밑으로 들어갑니다.',switch:'수비가 서로 맡는 선수를 바꿨어요.',kick:'두 명이 공에 몰렸죠. 반대쪽이 비었습니다.',backdoor:'패스 길을 막자 수비 등 뒤를 파고듭니다.',hold:'앞선 팀은 시간을 충분히 쓸 수 있죠.',last:'이번 공격을 마지막으로 가져가려는 계산입니다.',screen:'공 없는 쪽에서 슈터를 빼 주는 움직임, 보이시죠?',post:'골밑에 키 차이가 나는 매치업이 있죠.',isolate:'큰 선수를 밖으로 끌어내고 스피드로 승부합니다.'};
      const tip=notes[g.read?.key];
      return tip?line(1,'',tip):null
    }
    case 'timeout':{
      const who=g.sheet?.timeoutTeam||0;
      const why=who&&g.awayReason?.includes('연속')?team[0]+'의 연속 득점에 흐름을 한 번 끊어 갑니다.':
        g.quarter>=4&&g.clock<17?'이제 한 번의 공격이 중요합니다. 슛을 누구에게 맡길까요?':
        g.coverage==='zone'?'지역 방어의 빈틈을 어떻게 공략할지 지켜보시죠.':'이번 작전타임 이후 첫 공격을 눈여겨보시죠.';
      return line(4,team[who]+', 작전타임을 요청했습니다.',why)
    }
    case 'sub':{
      const [out,arrival]=text.split(' 교체 · ');
      if(!arrival||g.breakTime||!g.sheet?.locked)return null;
      const who=name(arrival.split(' 투입')[0]);
      return line(2,name(out)+' 대신 '+subject(who)+' 들어갑니다.');
    }
    default:return null
  }
}
