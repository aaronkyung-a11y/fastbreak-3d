import {Game} from './sim.js';
import {db,visitors,signature} from './league.js';

// One set of names and gestures for match controls and the demonstration court.
export const skillGroups=[
 ['드리블',['cross','between','behind']],
 ['패스',['chest','bounce','overhead']],
 ['점프슛',['jumper','pullup','fade','floater']],
 ['골밑',['layup','reverse','double','dunk']]
];
export const specialGroup=['스페셜',['alley','twohand','stepback']];
export const advancedGroup=['응용',['euro','spin','pump','post']];
export const skillInfo={
 euro:['유로스텝','응용 ↑','6','림까지 4.6m 이내에서 두 걸음의 방향을 바꾸고 도움 수비를 피해 레이업합니다.'],
 spin:['스핀 무브','응용 탭','7','몸을 한 바퀴 돌려 등으로 공을 보호하고 반대 손으로 드리블을 이어 갑니다.'],
 pump:['펌프 페이크','응용 ↓','8','슛 동작으로 블록을 유도한 뒤 공을 내렸다가 다시 점프해 쏩니다.'],
 post:['포스트 훅','응용 ← / →','9','림까지 4.3m 이내에서 수비를 등지고 버틴 뒤 몸을 틀어 한 손으로 훅슛을 쏩니다.'],
 cross:['크로스오버','드리블 탭','U','낮게 튀기며 반대 손으로 바꿔 수비의 중심을 흔듭니다.'],
 between:['비트윈 더 레그','드리블 ↑','I','앞발을 내민 채 다리 사이로 공을 보내 반대편으로 나갑니다.'],
 behind:['비하인드 백','드리블 ←','O','몸으로 수비를 막고 등 뒤로 공을 돌려 방향을 바꿉니다.'],
 chest:['체스트 패스','패스 ←','N','양손으로 가슴에서 곧게 밀어 빠르게 연결합니다.'],
 bounce:['바운드 패스','패스 ↓','B','수비의 팔 아래로 한 번 튀겨 전달합니다.'],
 overhead:['오버헤드 패스','패스 ↑','V','머리 위에서 공을 뿌려 밀집한 수비를 넘깁니다.'],
 jumper:['점프슛','슛 →','M','두 발로 균형을 잡고 점프해 손목을 꺾어 마무리합니다.'],
 pullup:['풀업 점퍼','슛 ↘','Y','전진하다 급정지해 수비가 따라붙기 전에 쏩니다.'],
 fade:['페이드어웨이','슛 ↙','T','뒤로 몸을 띄워 블록을 피해 릴리스합니다.'],
 floater:['플로터','슛 ↗','R','페인트존에서 한 손으로 부드럽게 띄웁니다.'],
 layup:['레이업','슛 ←','F','골밑으로 파고들면서 한 손으로 올려놓습니다.'],
 reverse:['리버스 레이업','슛 ↖','E','림을 지나 반대쪽에서 수비를 피해 올립니다.'],
 double:['더블 클러치','슛 ↓','G','공중에서 공을 몸 쪽으로 당겼다가 다시 뻗어 마무리합니다.'],
 dunk:['덩크','슛 ↑','H','신장 194cm 이상인 선수가 골밑에서 림까지 뛰어오릅니다.'],
 alley:['앨리웁','패스 ↗ / ↖','Q','림으로 달려드는 동료에게 공을 높이 띄웁니다. 동료가 공중에서 받아 곧장 덩크로 연결합니다.'],
 twohand:['투핸드 덩크','드리블 ↗ / ↖','P','키가 194cm 이상인 선수가 골밑에서 두 손으로 공을 잡고 힘껏 내리꽂습니다.'],
 stepback:['스텝백 점퍼','드리블 ↙ / ↘','X','앞발로 바닥을 밀어 수비와 거리를 벌린 뒤 두 발로 균형을 잡고 점프슛을 쏩니다.']
};
// Contact drills use the live contact resolver and have no gesture bindings.
export const demoGroups=[...skillGroups,['경합',['driveContact','boardBattle']],specialGroup,
 ['기본',['stride','closeout','cutCatch']],advancedGroup];
export const demoInfo={...skillInfo,
 stride:['걷기와 질주','오프 볼','','걷다가 속도를 올리면 앞발과 반대쪽 팔이 앞으로 나옵니다. 멈출 때는 무릎부터 굽힙니다.'],
 closeout:['수비 전환','클로즈아웃','','공을 가진 상대에게 달려가 보폭을 줄이고 한 손을 들어 견제합니다.'],
 cutCatch:['컷과 캐치','패스 받기','','발을 딛고 빈 공간으로 빠져나온 뒤 패스가 올 때 손을 열어 받습니다.'],
 driveContact:['돌파와 몸싸움','1대1 돌파','','수비가 길을 막으면 어깨로 공을 지키고, 반대 발로 바닥을 밀며 방향을 바꿉니다.'],
 boardBattle:['박스아웃과 리바운드','골밑 경합','','골대와 상대 사이에서 먼저 자리를 잡고, 튀어나온 공을 두 손으로 잡아 가슴 쪽으로 당깁니다.']
};
export const shortcuts=Object.fromEntries(Object.entries(skillInfo).map(([k,v])=>[v[2].toLowerCase(),k]));
export const swipes={
 advanced:{tap:'spin',up:'euro',down:'pump',left:'post',right:'post'},
 dribble:{tap:'cross',up:'between',down:'behind',left:'behind',right:'cross',upright:'twohand',upleft:'twohand',downleft:'stepback',downright:'stepback'},
 pass:{tap:'auto',up:'overhead',down:'bounce',left:'chest',right:'chest',upright:'alley',upleft:'alley'},
 shoot:{tap:'auto',up:'dunk',down:'double',left:'layup',right:'jumper',upleft:'reverse',upright:'floater',downleft:'fade',downright:'pullup'}
};
// Each rep has its own clock, possessions and statistics. No changes to the league.
export function makeRep(club,id,featured=null){
 const group=demoGroups.findIndex(([,list])=>list.includes(id));
 const lineup=club.roster.slice(0,5).map(k=>db[k]);
 const power=id==='dunk'||id==='twohand',alley=id==='alley';
 const slot=id==='post'?3:id==='pump'?1:id==='euro'?2:(id==='boardBattle'||power)?4:(id==='stepback'||group===2)?1:group===3?2:0;
 // A scout can demonstrate a move before signing. Work on this rep's five
 // only and move an existing starter instead of fielding them twice.
 function place(player,index){
   const old=lineup.findIndex(p=>p.id===player.id);
   if(old>=0)lineup[old]=lineup[index];
   lineup[index]=player;
 }
 const star=featured||(group===5&&lineup.find(p=>signature(p)===id));
 // In the off-ball and receiving drills the hero is the second player.
 if(star)place(star,group===6&&id!=='closeout'?1:slot);
 if(alley||(power&&!star)){
   const eligible=alley?lineup.slice(1):lineup;
   // A small lineup can borrow a finisher from its bench for the drill.
   const tallest=(a,b)=>a.height>=b.height?a:b;
   let finisher=eligible.reduce(tallest);
   if(finisher.height<194)finisher=club.roster.map(k=>db[k])
     .filter(p=>!alley||p.id!==lineup[0].id).reduce(tallest,finisher);
   place(finisher,4);
 }
 const g=new Game(lineup,visitors(club),()=>{});
 if(group===6)return footwork(g,id,group);
 if(group===4||alley){
   if(alley)g.startAlleyRep(0,4);
   else if(id==='boardBattle')g.startReboundRep();
   else g.startDriveRep();
   g.skill=id;g.skillGroup=group;
   return g;
 }
 const holder=g.players[slot],mate=g.players[1];
 g.training=true;g.manual=true;g.selected=slot;g.ball.owner=slot;
 g.skill=id;g.skillGroup=group;g.hero=holder;g.mate=mate;
 for(const p of g.players)p.practiceHidden=p!==holder&&(group!==1||p!==mate);
 g._decide=()=>{};
 g._attack=(p,has)=>p===mate&&group===1?[10.28,-.72]:[p.x,p.z];
 g._guard=p=>[p.x,p.z];
 const park=(p,x,z,fx=1,fz=0,vx=0)=>{
  Object.assign(p,{x,z,vx,vz:0,fx,fz,anim:0,jump:0,action:p===holder?'dribble':'idle'});
 };
 g.players.forEach((p,i)=>park(p,-12.6+(i%2)*1.7,-6+(i>>1)*2.6));
 const setups={spin:[5.18,.18],euro:[8.14,.98],pump:[7.44,.48],post:[9.71,.81],jumper:[4.9,1.1],pullup:[5.12,.65],fade:[8.15,.54],floater:[7.53,.44],layup:[9.1,.76],double:[9.6,.79],dunk:[9.93,.35],reverse:[10.93,1.6],twohand:[9.93,.35],stepback:[6.25,.55]};
 let [x,z]=setups[id]||[4.72,group===1?1.36:0];
 const handle=group===0||id==='spin';
 const running=handle||id==='euro'||group===3||id==='twohand'||id==='pullup'||id==='floater';
 const dx=12.425-x,dz=-z,r=Math.hypot(dx,dz);
 park(holder,x,z,dx/r,dz/r,running?2.7:0);
 if(group===1)park(mate,10.28,-.72,-.94,.342);
 if(id==='pump'||id==='post'){
   const defender=g.players[5+slot];
   g.mate=defender;defender.practiceHidden=false;
   park(defender,x+(id==='pump'?1.29:.91),z-.45,-.94,.342)
 }
 // Time the last bounce so each cue meets the returning hand.
 holder.beat=handle?.69:group===1?.64:running?.87:id==='stepback'?1.08:.54;
 g.held=1.2;g._carry();
 const cue=handle?.33:group===1?.38:(running||id==='stepback')?.3:.42;
 const length=group===7?({spin:1.96,euro:2.13,pump:2.83,post:2.65})[id]:group===0?1.55:group===1?1.45:group===2?2.38:id==='stepback'?2.65:1.7;
 g.repLength=length;
 let fired=false;
 function tick(dt){
   if(!fired && g.time>=cue){
     fired=true;
     g.triggered=handle?g.dribble(id):group===1?g.pass(1,id):g.shoot(.97,id);
   }
   const sprint=handle?g.time<(id==='spin'?1.6:1.29):!fired&&running;
   g.step(dt,{x:sprint?(handle?.35:.53):0,z:0});
 }
 g.playRep=dt=>{
  const steps=Math.max(1,Math.ceil(dt*60));
  for(let i=0;i<steps;i++)tick(dt/steps)
 };
 return g;
}

// Off-ball demonstrations drive the match controller. No precomputed
// joint poses or separate animation clips are needed for the drill.
function footwork(g,id,group){
 const run=id==='stride',defense=id==='closeout';
 const owner=defense?5:0,slot=defense?0:1;
 if(defense)g._possession(1);
 const a=g.players[slot],b=g.players[owner];
 Object.assign(g,{training:true,manual:true,hero:a,mate:b,selected:slot,skill:id,
   skillGroup:group,repLength:run?3.5:defense?2.95:2.55,half:0,held:1});
 for(let i=0;i<10;i++){
   const p=g.players[i];
   Object.assign(p,{practiceHidden:i!==slot&&(i!==owner||run),x:-12.6+i%2*1.7,z:-6+(i>>1)*2.6,
     vx:0,vz:0,fx:1,fz:0,anim:0,jump:0,action:'idle'})
 }
 Object.assign(a,{x:run?-4.7:defense?-7.64:6.6,z:run?0:defense?-.93:-2.16,action:defense?'defend':'idle'});
 Object.assign(b,{x:run?12.9:defense?-3.12:4.35,z:run?0:defense?-.93:2.44,action:'dribble',fx:defense?-1:1});
 if(!run&&!defense){
   b.beat=2.35;
   const d=Math.hypot(b.x-a.x,b.z-a.z);
   a.fx=(b.x-a.x)/d;a.fz=(b.z-a.z)/d
 }
 g.ball.owner=owner;g.ball.practiceHidden=run;g._carry();
 g._decide=()=>{};
 const ease=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
 const sweep=()=>-.93+2.47*ease((g.time-.86)/.99)-1.82*ease((g.time-1.97)/.78);
 g._attack=()=>defense?[3.12,sweep()]:[4.35,2.44];
 const pace=3.81+.039*a.data.speed;
 function tick(dt){
   const t=g.time;
   let vx=0,vz=0;
   if(run){
     vx=1.49*ease((t-.47)/.29)+(pace-1.5)*ease((t-1.4)/.47);
     vx*=1-ease((t-2.48)/.31)
   }else if(defense){
     vx=Math.max(0,Math.min(6.1,(-4.47-a.x)*4.65));
     vz=Math.max(-2.87,Math.min(2.87,(b.z-a.z)*6.6))
   }else{
     if(!g.triggered&&t>=1.16)g.triggered=g.pass(slot,'chest');
     const push=ease((t-.24)/.18),plant=ease((t-.73)/.25);
     const cut=ease((t-.89)/.27)*(1-ease((t-1.35)/.3));
     vx=3.29*push*(1-plant)-3.42*cut;
     vz=1.62*push*(1-plant)-3.01*cut
   }
   g.step(dt,{x:vx/pace,z:vz/pace})
 }
 g.playRep=dt=>{
   const n=Math.max(1,Math.ceil(dt*60));
   for(let i=0;i<n;i++)tick(dt/n)
 };
 return g
}
