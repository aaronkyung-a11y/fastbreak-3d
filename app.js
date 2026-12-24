import {career,ChangedRecord} from './careers.js';
import {walkOn,advanceWalk} from './opening.js';
import {practiceAction,restorePractice,settlePractice,readiness} from './practice.js';
import {officeAction,recruitPrice,recordRecruit,settleOffice} from './office.js';
import {initWhistle} from './whistle.js';
import {register,rotationBar,rotationModes,benchList,available,canEnter,windowLabel,requestSub,cancelSub,fouledOut,requestTimeout,canTimeout,timeouts} from './table.js';
import {goalGraphic,scorerPortrait,advancePortrait} from './director.js';
import {signal,Highlights,angles,nextAngle,reelPlan,reelSpeed,teamTalk,talkFrame} from './telecast.js';
import {ReplayTape,Playhead} from './replay.js';
import {starters,prepareStarters,bestFive} from './squad.js';
import {clubHeader,clubContent} from './club.js';
import {names as readLabels} from './coaching.js';
import {shootingHand} from './shooting.js';
import {makeRep,advancedGroup,skillInfo,skillGroups,demoInfo,demoGroups,specialGroup,shortcuts,swipes} from './skills.js';
import {Game} from './sim.js';
import {makeView} from './view.js';
import {focusAthlete} from './camera.js';
import {drawCrest} from './arena.js';
import {CrowdAudio} from './sound.js';
import {Booth} from './booth.js?fb=8.1';
import {createOutro,stepOutro} from './outro.js';
import {signature,teams,db,positions,attributes,tactics,fresh,opponent,visitors,finish,seasonOver,nextSeason,fixture,table} from './league.js';
import {badge,icon,currency,diagram} from './marks.js';
const $=id=>document.getElementById(id), money=n=>n.toLocaleString('ko-KR');
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
const sound=new CrowdAudio();
document.querySelectorAll('[data-i]').forEach(el=>{el.outerHTML=icon(el.dataset.i)});
import {portraitStyle} from './portraits.js';
const portrait=p=>'<span class="portrait" style="'+portraitStyle(p)+'"></span>';
const crests=()=>document.querySelectorAll('canvas.crest').forEach(el=>{if(!el.dataset.done){drawCrest(el.getContext('2d'),84,84,164,0);el.dataset.done=1}});
// A V7.2 lobby may still be open during activation. It has not selected a save.
if(!career){
 location.replace('./menu.html');
 throw new Error('Opening the updated menu')
}
const old=career.old;
let readyToSave=false;
// Original saves always recorded the broadcast camera, even before a user chose a view.
const cameras={coach:old?.cameras?.coach??3,player:old?.cameras?.player??(old?.game?.manual?old.cam??0:0)};
let club=old?.club||fresh(),opp,game,view,playing=false,started=!!old?.started,cam=old?.game?.manual?cameras.player:cameras.coach,speed=old?.speed||1,events=old?.events||[];
let onceWarned=false;
const speeds=['normal','fast','slow'],paceNames={normal:'균형',fast:'속공',slow:'지공'};
let zoom=old?.zoom??1,assist=old?.assist??true;
let quarterTimer=0,watching=false,watchTimer=0,graphicTimer=0,priorManual=false;
club.team=teams[0].key;club.tempo=club.tempo||'normal';
restorePractice(club);
// The active rotation lives in roster[0..4]. A permanent five survives subs.
club.lineup=starters(club);
let inClub=false,clubTab=old?.clubTab||'roster',starterSlot=0,reserveId='',slotPinned=false,undoFive=null,whole=false;

// A page being backgrounded or closed must not roll back another tab's signing.
function stale(){
 try{
   return career.stale()
 }catch{return false}
}
function refreshClub(){
 if(document.hidden||!stale())return false;
 window.location.reload();return true
}
window.addEventListener('pageshow',refreshClub);
window.addEventListener('focus',refreshClub);
function save(initial=false){
 if(!game||(!readyToSave&&!initial))return;
 try{
   const snapshot=watching&&priorManual?{...game,manual:true}:game;
   career.save({club,clubTab,game:snapshot,opp,cam,cameras,speed,started,events,zoom,assist})
 }catch(err){
   if(initial)throw err;
   if(err instanceof ChangedRecord){refreshClub();return}
   if(!onceWarned){toast('자동 저장에 실패했습니다. 브라우저 저장 공간을 확인하세요.');onceWarned=true}
 }
}
function applyPreparation(){
 if(started||game.finished||game.sheet.locked)return;
 for(const id of club.roster){
   const p=game.players.slice(0,5).find(a=>a.data.id===id);
   if(p){p.data=db[id];p.energy=readiness(club,id);delete game.bench[id]}
   else game.bench[id]=readiness(club,id)
 }
}
// The booth owns its own clocks and voice preferences, never team data.
let curtain=null,visual=null,restPose=null,booth,setupResume=false;
let insert=null,talk=null,autoResume=0;
const highlights=new Highlights();
const soundMenu=$('soundMenu');
function caption(line){
 const box=$('boothLine');
 box.hidden=!line;
 if($('huddleCall'))setText('huddleCall',line?(line.role==='analysis'?'해설 · ':'캐스터 · ')+line.text:'');
 if(!line)return;
 box.classList.toggle('colorCall',line.role==='analysis');
 setText('speaker',line.role==='analysis'?'해설':'캐스터');
 setText('words',line.text);
}
function soundStatus(){
 if(!booth)return;
 const c=booth.cfg,silent=booth.silent;
 for(const opt of ['voice','analysis','fx','captions','autoReplay'])$('cfg_'+opt).checked=!!c[opt];
 $('cfg_volume').value=Math.round(c.volume*100);
 setText('voiceLevel',Math.round(c.volume*100)+'%');
 const audible=c.fx||c.voice&&c.volume>0;
 for(const btn of [$('audio'),$('watchSound')]){
   const k=audible?'sound':'mute';
   if(btn.dataset.state!==k){btn.dataset.state=k;btn.innerHTML=icon(k)+(btn.id==='audio'?'<span>중계</span>':'')}
 }
 setText('muteBooth',audible?'모든 소리 끄기':'중계와 효과음 켜기');
 setText('voiceStatus',silent?'이 브라우저에서 한국어 음성을 재생할 수 없어 자막으로 중계합니다.':
   booth.voices.length>1?'기기의 한국어 음성 두 개로 캐스터와 해설을 구분합니다.':
   booth.voices.length===1?'한국어 음성 하나를 사용해 두 역할의 높낮이와 속도를 구분합니다.':
   '기기의 한국어 음성을 사용합니다. 음성이 지원되지 않으면 자막으로 중계합니다.');
 for(const id of ['testCall','testColor'])$(id).disabled=!!(booth.noKorean||booth.unavailable||!c.volume);
}
booth=new Booth(sound,caption,soundStatus);
soundStatus();
function configureSound(){
 if(soundMenu.open)return;
 setupResume=playing;
 if(playing)run(false);
 booth.probe();soundStatus();soundMenu.showModal()
}
for(const opt of ['voice','analysis','fx','captions','autoReplay']){
 $('cfg_'+opt).onchange=e=>booth.set(opt,e.target.checked);
}
$('cfg_volume').oninput=e=>booth.set('volume',Number(e.target.value)/100);
$('testCall').onclick=()=>booth.sample('call');
$('testColor').onclick=()=>booth.sample('analysis');
$('muteBooth').onclick=()=>{
 const c=booth.cfg,on=!(c.fx||c.voice&&c.volume>0);
 if(on&&!c.volume)booth.set('volume',.87);
 booth.set('voice',on);booth.set('fx',on)
};
$('soundDone').onclick=()=>soundMenu.close();
soundMenu.addEventListener('click',e=>{
 if(e.target===soundMenu&&(e.offsetX<0||e.offsetY<0||e.offsetX>soundMenu.clientWidth||e.offsetY>soundMenu.clientHeight))soundMenu.close()
});
soundMenu.addEventListener('close',()=>{
 booth.clear();
 if(setupResume&&!document.hidden&&game.active&&!inClub&&!panel&&!film&&!training)run(true);
 setupResume=false
});
function startBooth(){
 sound.running(true);
 booth.start(game,{home:teams[0].short,away:teams[opp].short},watching||game.manual?1:speed)
}
// Work on a separate pose snapshot taken before the scorer's table swaps
// the lineup. No real possession, stamina cost or reward runs during the cut.
function finalFrame(g){
 const clone={...g,players:g.players.map(p=>({...p})),ball:{...g.ball},score:g.score.slice(),
   phase:'end',flight:null,windup:null,whistle:null,outro:createOutro(g),
   manual:false,active:false,shotClock:0};
 return clone
}
function beginOutro(){
 const shot=curtain||finalFrame(game);
 curtain=null;
 visual=shot;
 if(game.finished){
   finish(club,game);
   settleOffice(club,club.history.at(-1).win);
   settlePractice(club,game)
 }
 playing=false;cancelInput();clearTimeout(watchTimer);clearTimeout(msgTimer);clearTimeout(graphicTimer);
 $('broadcast').hidden=true;$('comment').className='';
 $('app').classList.add('inBreak');$('app').classList.remove('hornFlash');
 $('wrap').hidden=false;
 const q=game.quarter,[a,b]=game.score,prev=q===1?[0,0]:game.periods?.[q-2];
 const title=game.finished?'경기 종료':q>=4?(q===4?'4쿼터 종료':(q-4)+'차 연장 종료'):q===2?'하프타임':q+'쿼터 종료';
 const note=game.finished?teams[a>b?0:opp].short+' 승리 · '+Math.abs(a-b)+'점 차':
   q>=4?(q===4?'연장전 진입':(q-3)+'차 연장전 진입'):
   prev?q+'Q 득점　'+(a-prev[0])+' – '+(b-prev[1]):a===b?'동점':teams[a>b?0:opp].short+' '+Math.abs(a-b)+'점 리드';
 setText('wrapTitle',title);setText('wrapNote',note);
 setText('wrapA',a);setText('wrapB',b);
 $('wrapHome').innerHTML=badge(0,48)+'<b>'+teams[0].short+'</b>';
 $('wrapAway').innerHTML=badge(opp,48)+'<b>'+teams[opp].short+'</b>';
 $('wrap').style.setProperty('--rival',teams[opp].color);
 $('wrap').style.setProperty('--played','0');
 $('wrap').classList.remove('in');
 crests();buttonText();updateScore();
 for(const el of document.querySelectorAll('#app>header,#app>footer'))el.inert=true;
 $('skipWrap').focus({preventScroll:true});
 // Save the finalized score even if the page closes before the cut ends.
 save();
}
function leaveOutro(auto=true){
 if(!visual)return;
 restPose=visual;visual=null;
 for(const el of document.querySelectorAll('#app>header,#app>footer'))el.inert=false;
 $('wrap').hidden=true;
 $('app').classList.remove('inBreak','hornFlash');
 if(game.finished&&watching)watch(false);
 sound.running(false);booth.stop();
 buttons();open('results');
 if(auto&&game.breakTime&&!game.manual)continuePeriod()
}
function intervalFrame(raw){
 const g=visual,o=g.outro;
 // Let a final spoken thought land without cutting off the last word.
 // Continue the walkthrough while a slower device finishes its utterance.
 if(o.elapsed>5.25&&booth.voiced&&booth.current?.closing&&booth.utterance&&o.elapsed<8.5)
   o.duration=Math.min(8.5,Math.max(o.duration,o.elapsed+.38));
 const elapsed=Math.min(Math.max(raw,0),.16,o.duration-o.elapsed);
 const count=Math.max(1,Math.ceil(elapsed*60));
 let since=0;
 for(let n=0;n<count;n++){
   stepOutro(g,elapsed/count);
   since+=elapsed/count;
   if(n<count-1&&since>=.033){stepPose(g,since);since=0}
 }
 if(o.elapsed>=.82)$('wrap').classList.add('in');
 $('wrap').style.setProperty('--played',String(Math.min(1,o.elapsed/5.6)));
 sound.update(g);booth.tick();
 view.draw(g,3,elapsed,1,true,since);
 if(o.elapsed>=o.duration-.0001)leaveOutro()
}

function setup(saved){
 restPose=null;
 highlights.clear();talk=null;insert=null;
 tape.reset();$('filmOpen').classList.toggle('ready',false);
 opp=saved?.opp||opponent(club);
 const t=teams[opp];
 game=new Game(club.roster.slice(0,5).map(id=>db[id]),visitors(club),onEvent);
 Object.assign(game,{tempo:club.tempo,offense:club.offense,defense:club.defense,awayPlay:t.style,awayDefense:t.def},saved?.game||{});
 game.onInterval=g=>{curtain=finalFrame(g)};
 initWhistle(game);
 register(game,club,visitors({...club,round:opp-1}),opp,started);
 applyPreparation();
 if(!started&&!game.finished&&!game.sheet.locked&&game.time===0&&game.quarter===1)game.prepareTip();
 else if(started&&game.phase!=='tip'&&game.openingTeam==null){
   // Saved matches from before jump balls started with our possession.
   game.openingTeam=0;game.arrow=game.quarter%2
 }
 $('homeName').textContent=teams[0].name;
 $('homeBadge').innerHTML=badge(0,48);$('awayBadge').innerHTML=badge(opp,48);
 $('awayName').textContent=t.name;
 $('broadcast').hidden=true;$('watchOpen').hidden=!game.active;$('scoreboard').style.setProperty('--away',t.color);
 crests();buttons();updateScore();view?.resize();
}
let noteTimer,msgTimer;
function toast(text){clearTimeout(noteTimer);$('notice').textContent=text;$('notice').className='visible';noteTimer=setTimeout(()=>$('notice').className='',2200)}
function announce(text,goal=false){
 clearTimeout(msgTimer);$('comment').className='visible'+(goal?' goal':'');$('comment').textContent=text;msgTimer=setTimeout(()=>$('comment').className='',goal?1750:1300)
}
function onEvent(type,text){
 const meta=signal(game,type,text,tape.recent);
 tape.mark(type,text,game,meta);
 sound.event(type,text);
 if(type==='score'&&game.possession===0&&game.cheer?.rank>=4)sound.rally(true);
 if(type==='horn'){
   $('app').classList.add('hornFlash');
   return
 }
 booth.event(game,type,text);
 if(type==='last'||type==='quarter'||type==='end')return;
 if(type==='foul'||type==='violation'){cancelInput();$('broadcast').hidden=true}
 if(type==='sub'){
   if(!game.players.slice(0,5).some(p=>p.data.id===lastId)){
     lastId=game.players[game.selected].data.id;scoreUntil=0
   }
   toast(text)
 }
 if(game.whistle?.total&&(type==='free'||type==='miss'))game.whistle.result=type==='free'?'성공 +1':'실패';
 if(type==='free'&&text.includes('성공')){const team=game.possession?awayTeam:homeTeam;team.classList.add('lift');setTimeout(()=>team.classList.remove('lift'),510)}
 if(type==='jump')announce(text);
 if(type==='move'){if(speed===1||game.manual)announce(text);return}
 if(type==='pass'&&text&&/(바운드|오버헤드|체스트)/.test(text)&&!game.handoff&&(speed===1||game.manual))announce(text);
 if(type!=='pass'){
   events.unshift([quarter(game.quarter),time(game.clock),text]);events.length=Math.min(40,events.length);
   if(type!=='shoot'||speed===1||game.manual)announce(text,type==='score');
 }
 if(type==='score'){
   if(!game.manual&&(watching||cam===3)){
     const el=$('broadcast');
     clearTimeout(graphicTimer);
     el.innerHTML=goalGraphic(game,opp,text);el.hidden=false;crests();
     graphicTimer=setTimeout(()=>el.hidden=true,!watching&&speed>1?1300:2400)
   }
   const team=game.possession===0?homeTeam:awayTeam;
   team.classList.toggle('lift',true);
   setTimeout(()=>team.classList.toggle('lift',false),510);
   if(!game.possession){lastId=game.flight.id;scoreUntil=performance.now()+1550;lastPoints=game.flight.points}
 }
}
const time=n=>[Math.floor(Math.ceil(n)/60),Math.ceil(n)%60].map(a=>String(a).padStart(2,'0')).join(':');
const quarter=q=>q<=4?q+'Q':'OT'+(q-4);
function buttonText(){
 const name=game.finished?'경기 결과':game.breakTime?'쿼터 종료':playing?'일시정지':started?'경기 재개':'경기 시작';
 $('start').innerHTML=icon(playing?'pause':'play',24)+name;
 $('start').classList.toggle('running',playing);
 $('watchOpen').hidden=!game.active;
 if(watching){
   $('watchPlay').innerHTML=icon(playing?'pause':'play',21);
   $('watchPlay').setAttribute('aria-label',playing?'관전 일시정지':'관전 재개');
   watchKeys(true)
 }
}
function buttons(){
 $('tempoText').textContent=paceNames[game.tempo];
 $('tempo').dataset.pace=game.tempo;
 $('assist').textContent='이동 보조 '+(assist?'켬':'끔');
 $('assist').classList.toggle('enabled',assist);
 $('zoom').classList.toggle('zoomed',zoom===2);$('zoom').disabled=cam===1;
 $('app').classList.toggle('manual',game.manual);$('app').classList.toggle('cinema',cam===3);$('app').classList.toggle('tactical',cam===1);
 $('coach').classList.toggle('on',!game.manual);$('player').classList.toggle('on',game.manual);
 $('speed').disabled=game.manual;$('rate').textContent=(game.manual?1:speed)+'×';

 $('cameraName').textContent=['중계','전술','코트','시네마'][cam];
 $('attackText').textContent=tactics.offense[game.offense][0];$('attackD').innerHTML=diagram(game.offense);
 $('defendText').textContent=tactics.defense[game.defense][0];$('defendD').innerHTML=diagram(game.defense);
 buttonText();view?.resize()
}
let lastId='p0',scoreUntil=0,lastPoints=0,cardKey='';
const star=document.createElement('div');star.id='star';document.querySelector('main').append(star);
function setText(id,str){const t=$(id);if(t.textContent!==String(str))t.textContent=str}
const homeTeam=document.querySelector('.team.us'),awayTeam=document.querySelector('.team.them');
function officiating(){
 const w=game.whistle,q=game.sheet.queue;
 const bench=q.length?'교체 대기 '+q.length:game.sheet.requested?'작전 대기':'선수 교체';
 setText('benchText',bench);$('benchKey').classList.toggle('reserved',!!q.length||game.sheet.requested);
 $('app').classList.toggle('atLine',!!w);
 $('call').hidden=!w;
 for(let team=0;team<2;team++){
   const el=$(team?'foulAway':'foulHome'),n=game.teamFouls[team];
   if(el.dataset.fouls!==String(n)){
     el.dataset.fouls=n;el.classList.toggle('penalty',n>=4);
     el.innerHTML=[0,1,2,3].map(k=>'<i'+(k<n?' class="lit"':'')+'></i>').join('');
     el.title=(team?teams[opp]:teams[0]).short+' 팀 파울 '+n+'개';
     el.setAttribute('aria-label',el.title)
   }
 }
 if(!w)return;
 const foul=w.violation?'바이얼레이션':w.kind==='bonus'?'팀 파울':w.label;
 const ft=w.total>0&&w.stage!=='dead'&&w.stage!=='setup';
 const team=1-w.team?teams[opp]:teams[0],count=game.teamFouls[1-w.team],pf=game.stats[w.offenderId]?.pf||0;
 setText('callLabel',ft?'자유투 '+w.attempt+' / '+w.total:foul);
 setText('callName',ft?w.shooter+(w.stage==='flight'?' · 슛':w.stage==='reset'?' · '+(w.result||'다음 시도'):''):w.violation?w.label:w.offender+' · '+pf+'반칙'+(pf===5?' 퇴장':''));
 setText('callDetail',w.violation?(w.team?teams[opp]:teams[0]).short+' 공격 · 사이드라인 스로인':
   ft?foul+' · '+team.short+' 팀 파울 '+count+'개':
   (w.total?w.shooter+' 자유투 '+w.total+'개':'사이드라인 스로인')+' · '+team.short+' 팀 파울 '+count+'개')
}
let lastRead;
function describePlay(){
 const b=game.coachChange,r=game.read,box=$('readout');
 const fresh=(e,t)=>e&&e.quarter===game.quarter&&game.time-e.at<t;
 const live=playing&&game.phase!=='tip'&&!game.whistle&&game.active&&game.phase!=='drop'&&!game.sheet.timeout;
 if(live&&r&&r!==lastRead){
   lastRead=r;
   if(fresh(r,1.5))booth.event(game,'read','')
 }
 const change=fresh(b,3.7),e=change?b:fresh(r,2.55)?r:null;
 box.hidden=!live||!e||game.manual||watching;
 if(box.hidden)return;
 setText('readTitle',(change?teams[opp].short+' 작전 변경':(e.team?teams[opp]:teams[0]).short)+'  ·  '+e.label);
 setText('readReason',e.reason)
}
function updateScore(){
 describePlay();
 officiating();
 $('shot').classList.toggle('urgent',!game.whistle?.total&&game.shotClock<=5);
 const waiting=game.phase==='tip'&&game.openingTeam==null;
 homeTeam.classList.toggle('live',!waiting&&!game.possession);awayTeam.classList.toggle('live',!waiting&&!!game.possession);
 setText('qtr',quarter(game.quarter));setText('timer',time(game.clock));setText('shot',game.whistle?.total?'–':Math.ceil(game.shotClock));
 setText('hs',game.score[0]);setText('as',game.score[1]);
 const main=game.players[game.selected],d=main.data;
 if(game.manual){
   const move=signature(d);
   $('sigPlay').hidden=game.possession!==0||game.selected!==game.ball.owner;
   setText('sigName',skillInfo[move][0]);
   $('advanced').hidden=$('sigPlay').hidden;
   $('dribble').hidden=!!game.possession;
   $('dribble').classList.toggle('waiting',game.ball.owner!==game.selected);
   setText('pass',game.possession?'스틸':game.selected===game.ball.owner?'패스':'공 요청');
   setText('shoot',game.possession?'블록':game.selected===game.ball.owner?'슛':'볼 전환');
   const k=d.id+'-'+main.slot+'-'+Math.round(main.energy)+'-'+game.stats[d.id]?.pts;
   if($('who').dataset.id!==k){$('who').dataset.id=k;$('who').innerHTML=portrait(d)+'<div><strong>'+positions[game.selected]+' &nbsp;'+d.name+'</strong><span>체력 '+Math.round(main.energy)+'% · '+(game.stats[d.id]?.pts||0)+'득점</span></div>'}
 }
 const highlight=performance.now()<scoreUntil;
 if(!highlight&&game.ball.owner>=0&&game.ball.owner<5)lastId=game.players[game.ball.owner].data.id;
 const a=db[lastId]||db[club.roster[0]],st=game.stats[a.id]||{},energy=Math.round(game.energyOf(a.id)),key=[a.id,st.pts,st.ast,st.reb,energy,highlight].join('-');
 if(cardKey!==key){
   cardKey=key;
   star.className=highlight?'scored':'';
   star.innerHTML=portrait(a)+'<div class="startext"><div><em>'+positions[a.pos]+'</em><b>'+a.name+'</b><small>#'+a.no+'</small></div><div class="miniStats">'+(st.pts||0)+' 득점 <span>·</span> '+(st.ast||0)+' 도움 <span>·</span> '+(st.reb||0)+' 리바운드</div><div class="stamina"><i style="width:'+energy+'%"></i></div></div>'+(highlight?'<strong>+'+lastPoints+'</strong>':'');
 }
}
let timeScale=1,lastFrame=0,lastSave=0,previousStep=0,held=new Set(),joyX=0,joyY=0,joyId=null,pressTime=null,shotSlot=-1;
function cancelInput(){
 clearFlick();held.clear();joyX=joyY=0;joyId=null;$('knob').style.transform='';pressTime=null;$('meter').style.display='';
}
let intro=null;
function startIntro(){
 intro=walkOn(game);
 cancelInput();view.resetPose();
 $('app').classList.add('opening');$('intro').hidden=false;
 $('five').innerHTML='<h2><i>STARTING FIVE</i>'+teams[0].name+'</h2><section>'+game.players.slice(0,5).map(({data},i)=>
  '<div><b>'+data.no+'</b><em>'+positions[i]+'</em><strong>'+data.name+'</strong></div>').join('')+'</section>';
 if(booth.cfg.fx)sound.enable(true);
 sound.running(true);sound.rally();view.resize()
}
function leaveIntro(resume=true){
 if(!intro)return;
 if(intro.time<4.3)sound.stopRally();
 intro=null;$('intro').hidden=true;$('app').classList.remove('opening');
 view.resetPose();view.resize();lastFrame=0;
 if(resume&&playing){startBooth();if(watching)watchKeys(true)}
}
function run(v){
 if(!v)highlights.cancel();
 if(v&&!game.active){open('results');return}
 if(v&&game.sheet.timeout){open('timeout');return}
 if(v&&!game.sheet.locked){game.sheet.five=game.players.slice(0,5).map(p=>p.data.id);game.sheet.locked=true}
 const launch=v&&!started&&game.time===0&&game.quarter===1&&(watching||game.manual||speed===1)&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches;
 if(!v&&intro)leaveIntro(false);
 playing=v;started=started||v;
 previousStep=0;lastFrame=0;buttonText();
 if(launch)startIntro();else if(v)startBooth();
 else{sound.running(false);booth.stop();cancelInput();save()}
}
// Dampen isolated long frames without letting the match skip an entire drive.
function tickStep(sec){
 const limit=previousStep>0?Math.min(.115,Math.max(.05,previousStep*2.15)):.033;
 const frame=Math.min(sec,limit);
 previousStep=previousStep?previousStep*.72+frame*.28:frame;
 return frame;
}
let pendingSave=false;
function autosave(){
 if(pendingSave)return;
 pendingSave=true;
 const update=()=>{pendingSave=false;if(playing)save()};
 if(window.requestIdleCallback)window.requestIdleCallback(update,{timeout:750});else setTimeout(update,0)
}
// The demo can be rewound independently of the saved match. Frame numbers
// are defined at 60 Hz, so seeking has the same precision at all playback rates.
const keyFrames={euro:49,spin:43,pump:40,post:83,stride:20,closeout:72,cutCatch:102,cross:34,between:37,behind:38,chest:35,bounce:49,overhead:36,
  jumper:43,pullup:35,fade:45,floater:36,layup:37,reverse:41,double:35,dunk:35,driveContact:25,boardBattle:90,alley:81,twohand:35,stepback:53};
// Frame, label and camera yaw. Releases are the first 60 Hz frame of free flight.
const milestones={
 euro:[[19,'볼 잡기',.3],[35,'첫발',.52],[49,'반대쪽 도약',.89],[66,'릴리스',1.43],[91,'림 도달',2.6]],
 spin:[[21,'첫 드리블',.91],[43,'등 돌리기',-.8],[67,'빠져나오기',1.53]],
 pump:[[27,'볼 잡기',.58],[40,'페이크',.72],[55,'무릎 굽힘',.07],[63,'도약',-.17],[77,'릴리스',1.52]],
 post:[[27,'볼 잡기',.31],[50,'등지기',-1.22],[68,'회전 도약',.67],[83,'릴리스',.35]],
 stride:[[20,'기본 자세',1.23],[60,'걷기',.41],[123,'질주',.12],[163,'급정지',.59]],
 closeout:[[19,'접근',.66],[47,'감속',.62],[72,'견제',.5],[105,'옆걸음',.33]],
 cutCatch:[[34,'진입',.79],[52,'발 디딤',.42],[90,'손 열기',-1.18],[102,'캐치',-.22]],
 cross:[[22,'준비',.88],[27,'밀어내기',1.33],[34,'바닥 접촉',1.24],[46,'왼손 받기',2.32]],
 between:[[22,'준비',.82],[27,'다리 열기',1.22],[37,'바닥 접촉',1.12],[51,'왼손 받기',2.58]],
 behind:[[22,'준비',.55],[28,'등 뒤로',-.52],[38,'바닥 접촉',-1.23],[54,'왼손 받기',-2.32]],
 chest:[[29,'가슴 앞으로',1.03],[35,'릴리스',.62],[56,'캐치',-.85],[64,'공 내리기',-1.89]],
 bounce:[[30,'패스 준비',1.02],[35,'릴리스',.7],[49,'바닥 접촉',.22],[63,'캐치',-.89]],
 overhead:[[31,'머리 위로',1.02],[36,'릴리스',.48],[60,'캐치',-.85],[68,'공 내리기',-1.89]],
 jumper:[[29,'무릎 굽힘',.45],[36,'공 올리기',-.12],[43,'릴리스',-.14],[52,'팔로스루',1.62]],
 pullup:[[20,'급정지',.13],[27,'도약',.43],[35,'릴리스',-.19],[45,'팔로스루',1.47]],
 fade:[[29,'발 디딤',.52],[38,'뒤로 도약',.16],[45,'릴리스',2.35],[70,'착지',.25]],
 floater:[[21,'발 디딤',.41],[30,'무릎 들기',.17],[36,'릴리스',.9],[44,'손끝',.87]],
 layup:[[21,'디딤발',.21],[29,'무릎 들기',.58],[37,'릴리스',2.69],[64,'착지',-.21]],
 reverse:[[22,'도약',2.87],[32,'몸 돌리기',2.93],[41,'릴리스',2.62],[67,'착지',-2.83]],
 double:[[26,'첫 슛 동작',.53],[35,'공 당기기',1.03],[49,'릴리스',2.54],[73,'착지',-.15]],
 dunk:[[22,'도약',.11],[35,'공 들기',.88],[41,'덩크',2.6],[54,'림 잡기',.78],[84,'착지',-.54]],
 alley:[[32,'로브 패스',.6],[81,'공중 캐치',2.86],[89,'덩크',.52],[104,'림 잡기',.89],[129,'착지',-.42]],
 twohand:[[22,'도약',.49],[35,'공 올리기',1.02],[43,'덩크',2.33],[58,'림 잡기',.73],[90,'착지',-.71]],
 stepback:[[29,'스텝백',.48],[37,'발 디딤',.15],[53,'릴리스',.21],[62,'팔로스루',1.69]],
 driveContact:[[25,'몸싸움',.69],[42,'크로스오버',.29],[76,'레이업',-.32]],
 boardBattle:[[24,'박스아웃',.84],[90,'공중 캐치',1.25],[111,'착지',1.16]]
};
// The film room can compare two finishes from the same frame. Preferences
// stay local to the viewer and never affect the user's saved roster or match.
const shootingForms={
 jumper:[['원 모션','무릎을 펴면서 공을 한 번에 올려 손목을 꺾습니다.'],
         ['하이 릴리스','이마 위로 공을 올리고 높은 타점에서 팔을 폅니다.']],
 fade:[['양발','두 발로 바닥을 밀고 상체를 뒤로 기울입니다.'],
       ['원 레그','한쪽 무릎을 높이 들어 뒤로 기운 몸의 균형을 잡습니다.']],
 layup:[['핑거 롤','손바닥을 위로 열고 손끝으로 공을 굴려 올립니다.'],
        ['하이 글라스','블록을 피해 공을 높이 들어 백보드를 노립니다.']],
 dunk:[['원핸드','한 손으로 공을 높이 뻗어 림 위에서 내리꽂습니다.'],
       ['토마호크','공을 어깨 뒤로 당겼다가 큰 원을 그리며 내리꽂습니다.']],
 twohand:[['파워','두 손으로 힘껏 내리꽂고 무릎을 굽혀 충격을 흡수합니다.'],
          ['백 스크래처','팔꿈치를 접어 공을 머리 뒤로 넘겼다가 두 팔을 폅니다.']]
};
const formChoices={jumper:0,fade:1,layup:0,dunk:1,twohand:1};
function newRep(){
 const g=makeRep(club,repId,selectedStar());
 if(shootingForms[repId])g.formChoice=formChoices[repId];
 return g
}
function studyLine(){
 const frame=seekTo??Math.round(training.time*60);
 const forms=shootingForms[repId],info=demoInfo[repId],steps=milestones[repId];
 const form=$('formSwitch'),cue=$('command'),line=$('studyLine');
 line.classList.toggle('hasForms',!!forms);
 line.classList.toggle('hasSteps',!!(orbit&&steps));
 form.hidden=!forms;
 if(line.dataset.skill!==repId){
   line.dataset.skill=repId;
   form.innerHTML=forms?forms.map(([name],k)=>action('studyForm',k,name)).join(''):'';
   $('phasePins').innerHTML=(steps||[]).map(([tick])=>'<i style="left:'+tick*100/(training.repLength*60)+'%"></i>').join('')
 }
 if(forms)for(const b of form.children)b.setAttribute('aria-pressed',String(+b.dataset.id===formChoices[repId]));
 cue.classList.toggle('keySteps',!!(orbit&&steps));
 $('frameRead').hidden=!orbit||!steps;
 if(orbit&&steps){
   if(cue.dataset.skill!==repId){
     cue.dataset.skill=repId;
     cue.innerHTML='<div role="group" aria-label="주요 동작">'+steps.map(([tick,label])=>action('moment',tick,label)).join('')+'</div><span>화면을 드래그해 시점을 바꾸세요.</span>'
   }
   for(const b of cue.firstElementChild.children){
     const current=+b.dataset.id===frame;
     b.classList.toggle('current',current);
     b.setAttribute('aria-pressed',String(current))
   }
   setText('frameRead',frame+' / '+Math.ceil(training.repLength*60))
 }else{
   delete cue.dataset.skill;
   const tip=orbit?'화면을 드래그해 시점을 바꾸고 아래 막대로 동작을 되짚어 보세요.':forms?.[formChoices[repId]][1]??info[3];
   cue.innerHTML='<div class="gesture"><b>'+info[1]+'</b>'+(info[2]?'<kbd>'+info[2]+'</kbd>':'')+'</div><span>'+tip+'</span>'
 }
}
let orbit=null,orbitDrag=null,seekTo=null;
function poseCamera(next){
 orbit=next;
 if(training)training.orbit=orbit;
 $('app').classList.toggle('inspectPose',!!orbit);
 $('poseKey').hidden=!!orbit;
 $('orbitTools').hidden=!orbit;
 if(!orbit)orbitDrag=null;
 $('closeShot').hidden=!orbit;
 $('closeShot').setAttribute('aria-pressed',String(!!orbit?.close));
 setText('closeShot',orbit?.close?'전신 보기':'클로즈업');
 if(training){
   studyLine();
   view.resize()
 }
}
function newOrbit(){
 const yaw=milestones[repId]?.find(([tick])=>tick===keyFrames[repId])?.[2]??(repId==='behind'?-1.22:repId==='reverse'?2.75:repId==='dunk'?-.27:training.skillGroup===0?.77:.47);
 return {yaw,pitch:.11}
}
function seekPose(frame,focus=false){
 if(!training)return;
 repControl(false);
 seekTo=clamp(Math.round(frame),0,Math.ceil(training.repLength*60));
 if(focus)poseCamera(newOrbit());
 else if(orbit&&milestones[repId])poseCamera(orbit);
 view.resize();
}
function rebuildPose(){
 const target=Math.min(seekTo/60,training.repLength);
 seekTo=null;
 const g=training=newRep();
 view.resetPose();
 g.orbit=orbit;
 // Rebuild the limb springs as well as the ball flight when seeking.
 // Only the final pose is rasterized.
 const step=dt=>view.rehearse?.(g.players,g.ball,dt,g.time,false,g);
 step(0);
 for(let tick=1;g.time<target-1e-7&&tick<=Math.ceil(g.repLength*60);tick++){
   const dt=Math.min(1/60,target-g.time);
   g.playRep(dt);step(dt)
 }
}
let sourceTab='',featured=null,footworkId='';
const isFootwork=()=>demoGroups[6][1].includes(repId);
function selectedStar(){
 if(isFootwork())return club.roster.includes(footworkId)?db[footworkId]:null;
 return featured&&signature(featured)===repId?featured:null
}
$('demoRoster').addEventListener('change',e=>{
 if(!training||!isFootwork()||!club.roster.includes(e.target.value))return;
 footworkId=e.target.value;
 // Only replace the rehearsal lineup. Preserve playback state, frame
 // and the manually rotated camera when switching players.
 seekTo=seekTo??Math.round(training.time*60);
 rebuildPose();paintChoices();view.resize()
});
let training=null,repSpeed=.5,repPlaying=true,repReturn=false,repId='stride';
function resetRep(){
 training=newRep();
 seekTo=null;poseCamera(null);
 $('scrub').max=Math.ceil(training.repLength*60);
 lastFrame=0;previousStep=0;view.resize();
 $('repBar').style.transform='scaleX(0)';
}
function paintChoices(){
 const index=training.skillGroup,skills=demoGroups[index][1];
 $('skillGroup').innerHTML=[demoGroups[6],demoGroups[7],...demoGroups.slice(0,6)].map(([label,list])=>{
   const selected=list.includes(repId);
   return action('rep',selected?repId:list[0],label,selected?'chosen':'')
 }).join('');
 $('skillChoices').innerHTML=skills.map((id,i)=>action('rep',id,'<em>0'+(i+1)+'</em>'+demoInfo[id][0],id===repId?'chosen':'')).join('');
 const data=repId==='alley'?training.mate.data:training.hero.data,info=demoInfo[repId];
 const basic=isFootwork();
 $('demoAthlete').hidden=!basic;
 $('studyLine').classList.toggle('hasAthlete',basic);
 if(basic){
   const picker=$('demoRoster');
   footworkId=data.id;
   const key=club.roster.join(',');
   if(picker.dataset.lineup!==key){
     picker.dataset.lineup=key;
     picker.replaceChildren(...club.roster.map(id=>{
       const player=db[id];
       return new Option(positions[player.pos]+'   '+player.name+'   ·   '+player.height+' cm',id)
     }))
   }
   picker.value=data.id
 }
 const actor=repId==='alley'?data.name+' → '+training.hero.data.name:positions[data.pos]+' &nbsp; '+data.name+' &nbsp; #'+data.no;
 $('labTitle').innerHTML='<div>'+portrait(data)+'<div><small>'+actor+(shootingHand(data)<0?'　왼손':'')+'</small><strong>'+info[0]+'</strong></div></div>';

}
function repControl(play){
 if(play&&orbit)poseCamera(null);
 repPlaying=play;
 $('labPlay').innerHTML=icon(play?'pause':'play',18);$('labPlay').setAttribute('aria-label',play?'시연 일시정지':'시연 재생');
 $('clockRate').textContent=repSpeed+'×';
}
function linkedDrill(){
 const hash=window.location?.hash||'';
 if(!hash.startsWith('#drill/'))return '';
 const id=hash.slice(7);
 return Object.hasOwn(demoInfo,id)?id:''
}
function enterLab(fromHistory=false){
 if(!view||training||panel||inClub)return;
 if(!fromHistory&&window.history){
   try{window.history.pushState({fastbreakDrill:true},'','#drill/'+repId)}catch{}
 }
 setText('labReturn',sourceTab?'팀 빌딩 복귀':'경기 복귀');
 repReturn=playing;if(playing)run(false);else cancelInput();
 $('app').classList.toggle('training',true);
 $('notice').className='';$('comment').className='';
 resetRep();paintChoices();repControl(true)
}
function leaveLab(fromHistory=false){
 if(!training)return;
 if(!fromHistory&&linkedDrill()){
   try{
     if(window.history.state?.fastbreakDrill)window.history.back();
     else window.history.replaceState(null,'',window.location.pathname+window.location.search)
   }catch{}
 }
 warmPose(tape.recent,game);
 training=null;seekTo=null;poseCamera(null);lastFrame=0;previousStep=0;
 $('app').classList.toggle('training',false);
 view.resize();buttons();updateScore();
 if(sourceTab){
   sourceTab='';featured=null;repReturn=false;destination(true);return
 }
 if(repReturn&&!document.hidden)run(true);
 else if(!game.active&&!fromHistory)open('results');
 repReturn=false
}
function labAction(a,id){
 if(a==='return')leaveLab();
 if(a==='rep'&&demoInfo[id]){
   repId=id;resetRep();paintChoices();repControl(true);
   if(linkedDrill()&&linkedDrill()!==repId){
     try{window.history.replaceState(window.history.state,'','#drill/'+repId)}catch{}
   }
 }
 if(a==='studyForm'&&shootingForms[repId]?.[+id]){
   if(formChoices[repId]===+id)return;
   formChoices[repId]=+id;
   if(repPlaying)resetRep();
   else {
     // Preserve frame and camera, including a hand-adjusted close-up.
     seekPose(seekTo??Math.round(training.time*60));
     if(!orbit)studyLine()
   }
   return
 }
 if(a==='moment'&&orbit){
   const point=milestones[repId]?.find(([frame])=>frame===Number(id));
   if(point){seekPose(point[0]);poseCamera({yaw:point[2],pitch:.11})}
 }
 if(a==='closeShot'&&orbit){
   const close=!orbit.close;
   if(close){
     const lead=focusAthlete(training);
     orbit.wide={yaw:orbit.yaw,pitch:orbit.pitch};
     orbit.yaw=Math.atan2(lead.fx,lead.fz)-(repId==='jumper'||repId==='pullup'?.13:.44);orbit.pitch=.065
   }else if(orbit.wide)Object.assign(orbit,orbit.wide);
   orbit.close=close;poseCamera(orbit)
 }
 if(a==='labPose'){
   if(orbit)poseCamera(null);
   else if(repPlaying)seekPose(keyFrames[repId],true);
   else poseCamera(newOrbit());
 }
 if(orbit&&(a==='turnLeft'||a==='turnRight')){
   orbit.yaw+=(a==='turnLeft'?-1:1)*Math.PI/6;view.resize()
 }
 if(a==='labAgain'){resetRep();repControl(true)}
 if(a==='labPlay'){repControl(!repPlaying)}
 if(a==='labRate'){repSpeed=repSpeed===.5?1:repSpeed===1?.25:.5;repControl(repPlaying)}
}
function repFrame(raw){
 if(document.hidden||!repPlaying&&!view.needsRender&&seekTo===null)return;
 if(seekTo!==null)rebuildPose();
 if(training.time>=training.repLength&&repPlaying)resetRep();
 const dt=repPlaying?Math.min(tickStep(raw)*repSpeed,training.repLength-training.time):0;
 let poseDt=dt;
 if(dt>0){
   view.observe?.(raw*1000);
   // Preserve intermediate hand and release poses when the display skips
   // a frame. Slow playback can still sample fractions of a 60 Hz tick.
   while(poseDt>1/60+1e-7){
     training.playRep(1/60);
     stepPose(training,1/60);
     poseDt-=1/60
   }
   training.playRep(Math.min(poseDt,1/60))
 }
 view.draw(training,4,dt,1,false,poseDt);
 const frame=Math.round(training.time*60);
 if(+$('scrub').value!==frame)$('scrub').value=frame;
 $('repBar').style.transform='scaleX('+Math.min(1,training.time/training.repLength)+')';
}
function guide(){
 return '<div class="techSheet"><p>공을 잡으면 금색 버튼이나 Shift로 시그니처 기술을 시도할 수 있습니다. 응용 버튼은 탭하면 스핀, 위로 밀면 유로스텝, 아래로 밀면 펌프 페이크, 좌우로 밀면 포스트 훅입니다. 아래 버튼을 원하는 방향으로 밀고 놓으세요. 슛은 게이지의 초록색 중앙에 맞추면 성공률이 높아집니다.</p>'+
   [...skillGroups,specialGroup,advancedGroup].map(([label,ids])=>'<section><h3>'+label+'</h3>'+ids.map(id=>{
    const [name,touch,key]=skillInfo[id];return '<div><strong>'+name+'</strong><b>'+touch+'</b><kbd>'+key+'</kbd></div>';
   }).join('')+'</section>').join('')+
   '<p>패스나 슛을 그대로 탭하면 상황에 맞춰 동작을 선택합니다. 림에서 멀거나 덩크 조건이 맞지 않으면 가능한 슛으로 전환합니다.</p></div>'
}

// Returning from the film room restores the exact menu or match we left.
const tape=new ReplayTape();
let film=null,filmResume=false,filmMenu=false;
function playFilm(fromHistory=false){
 if(!view||training||inClub||film)return;
 const clips=tape.list(game);
 if(!clips.length){toast('경기를 시작하면 직전 플레이와 주요 장면을 다시 볼 수 있습니다');return}
 filmResume=playing;filmMenu=!!panel;
 if(playing)run(false);else cancelInput();
 cancelPeriod();
 if(filmMenu)$('shade').hidden=true;
 $('comment').className='';$('notice').className='';
 film=new Playhead(clips);
 $('app').classList.toggle('reviewing',true);
 if(!fromHistory&&window.history)try{window.history.pushState({fastbreakFilm:true},'','#replay')}catch{}
 previousStep=lastFrame=0;
 clipInfo()
}
function clipInfo(){
 const f=film,c=f.item;
 const stats=c.meta?.points?'　·　'+c.meta.pts+'득점　야투 '+c.meta.fgm+'/'+c.meta.fga:c.meta?.kind==='block'?'　·　'+c.meta.blocks+'블록':'';
 setText('filmStamp',quarter(c.quarter)+'　'+time(c.clock)+'　 '+teams[0].short+' '+c.score.join(' – ')+' '+teams[opp].short+stats);
 setText('filmTitle',c.title);
 setText('filmCounter',(f.index+1)+' / '+f.clips.length);
 $('filmStrip').innerHTML=f.clips.map((clip,i)=>action('filmSelect',i,
   '<small>'+quarter(clip.quarter)+'　'+time(clip.clock)+'</small>'+clip.title,i===f.index?'active':'')).join('');
 $('filmStrip').querySelector('.active')?.scrollIntoView({block:'nearest',inline:'nearest'});
 const mark=c.type==='live'?-20:100*(c.at-f.start)/Math.max(.01,f.duration);
 $('filmSeek').parentElement.style.setProperty('--mark',mark+'%');
 $('filmSeek').parentElement.querySelector('i').hidden=c.type==='live';
 filmButtons();view.resize()
}
function filmButtons(){
 $('filmPoint').hidden=film.item.type==='live';
 setText('filmSpeed',film.rate+'×');
 setText('filmCam',angles[film.mode]);
 $('filmPlay').innerHTML=icon(film.running?'pause':'play',18);
 $('filmPlay').setAttribute('aria-label',film.running?'리플레이 일시정지':'리플레이 재생')
}
function endFilm(back=false){
 if(!film)return;
 warmPose(tape.recent,game);
 film=null;lastFrame=previousStep=0;
 $('app').classList.toggle('reviewing',false);
 if(!back&&window.history?.state?.fastbreakFilm)window.history.back();
 if(filmMenu)$('shade').hidden=false;
 if(filmResume&&game.active&&!document.hidden)run(true);
 buttons();updateScore();view.resize()
}
function filmAction(a,id){
 if(a==='filmBack'){endFilm();return}
 if(a==='filmPrev'||a==='filmNext'||a==='filmSelect'){
   film.jump(a==='filmSelect'?+id:film.index+(a==='filmPrev'?-1:1));clipInfo();return
 }
 if(a==='filmPoint'){
   const moment=film.item.at-film.start;
   const shot=film.item.type==='steal'?null:film.frames.findLast(f=>f.phase==='shot'&&f.trip===film.item.trip&&f.time<=film.item.at);
   const f=shot?.flight;
   // Freeze on the player's release. A dunk peaks just before the ball
   // leaves the hands, while a blocked shot needs the moment of contact.
   const release=f?shot.time-f.time-film.start:moment;
   const key=!f?moment-.06:f.blocked?release+f.duration-.018:f.finish==='dunk'?release-.1:release+.035;
   slideFilm(Math.min(moment,key));return
 }
 if(a==='filmPlay')film.toggle();
 if(a==='filmSpeed')film.rate=film.rate===.5?1:film.rate===1?.25:.5;
 if(a==='filmAgain'){film.seek(0);film.running=true}
 if(a==='filmCamera'){film.mode=nextAngle(film.mode);film.refresh=true;view.resize()}
 filmButtons()
}
function slideFilm(seconds){
 if(!film)return;
 film.running=false;film.seek(seconds);filmButtons()
}
$('filmSeek').oninput=e=>{if(film)slideFilm(+e.target.value*film.duration/1000)};
// After a seek, prime the spring-based arms and foot plants from the
// preceding samples. A forward skip must not carry over the previous pose.
function warmPose(frames,now){
 view.resetPose();
 let last=null;
 for(const f of frames){
   if(f.time<now.time-.3||f.time>=now.time-.00001||f.quarter!==now.quarter)continue;
   view.rehearse(f.players,f.ball,last===null?0:f.time-last,f.time,false,f);
   last=f.time
 }
 view.rehearse(now.players,now.ball,last===null?0:now.time-last,now.time,false,now)
}
function filmFrame(raw){
 if(document.hidden||(!film.running&&!film.refresh&&!view.needsRender))return;
 const start=film.elapsed,wasPlaying=film.running,seek=!film.state;
 const state=film.read(tickStep(raw),seek?null:stepPose);
 state.angleClip=film.item;
 if(seek)warmPose(film.frames,state);
 view.draw(state,film.mode,seek?0:film.elapsed-start,1,false,seek?0:state.time-film.poseTime);
 if(film.running!==wasPlaying)filmButtons();
 const ratio=film.elapsed/Math.max(.001,film.duration);
 $('filmSeek').value=String(Math.round(ratio*1000));
 $('filmSeek').style.setProperty('--pct',(ratio*100)+'%');
 setText('filmElapsed',film.elapsed.toFixed(1)+' / '+film.duration.toFixed(1)+'s')
}
function filmResultButton(){
 return tape.clips.length||tape.recent.length>2?action('replay','',icon('play',15)+'하이라이트 다시 보기','filmResults'):''
}


// A separate playhead is essential: the live game, scorer and shot clock
// do not advance while the camera cuts away. Rehearse again on return.
function startInsert(clip){
 const plan=reelPlan(clip);
 if(plan.stop-plan.start<.45)return false;
 const play=new Playhead([clip]),m=clip.meta;
 play.seek(plan.start-play.start);
 const portrait=(watching||cam===3)&&!matchMedia('(prefers-reduced-motion: reduce)').matches?
   scorerPortrait(game,clip):null;
 const lead=portrait?portrait.scorerShot.duration:0;
 insert={play,plan,mode:plan.camera,portrait,weight:lead/(lead+(plan.stop-plan.start)/.62)};
 if(portrait)view.resetPose();
 $('broadcast').hidden=true;$('comment').className='';
 clearTimeout(graphicTimer);clearTimeout(watchTimer);
 $('app').classList.add('cutaway');
 $('insert').hidden=false;
 const side=m.team?opp:0;
 $('insert').style.setProperty('--club',teams[side].color);
 $('reelMark').innerHTML=badge(side,39);
 crests();
 setText('reelStamp',quarter(clip.quarter)+'  '+time(clip.clock)+'   ·   '+teams[side].short);
 setText('reelTitle',clip.title.replace(/ 성공.*$/,'')+(m.lead?'  ·  역전':''));
 const stat=m.kind==='block'?m.blocks+'블록':
   m.pts+'득점  ·  야투 '+Math.round(100*m.fgm/Math.max(m.fga,1))+'%'+(m.run>=4?'  ·  연속 '+m.run+'점':'');
 setText('reelStats',stat);
 const label=$('insert').querySelector('.reelId b');
 label.textContent=portrait?'FOCUS':'REPLAY';
 setText('insertAngle',portrait?'리플레이':angles[plan.camera]);
 $('insertCamera').setAttribute('aria-label',portrait?'득점 장면 바로 보기':'하이라이트 카메라 전환');
 if(portrait)setText('reelSpeed','+'+m.points+' PTS');
 for(const el of document.querySelectorAll('#app>header,#app>footer'))el.inert=true;
 $('skipInsert').focus({preventScroll:true});
 return true
}
function leaveInsert(){
 if(!insert)return;
 insert=null;
 $('insert').hidden=true;$('app').classList.remove('cutaway');
 for(const el of document.querySelectorAll('#app>header,#app>footer'))el.inert=false;
 warmPose(tape.recent,game);
 lastFrame=previousStep=0;timeScale=1;
 view.resize();view.draw(game,watching?3:cam,0,watching?1:zoom,watching,0);
 updateScore();
 if(watching)watchKeys(true)
}
function finishPortrait(){
 insert.portrait=null;
 $('insert').querySelector('.reelId b').textContent='REPLAY';
 $('insertCamera').setAttribute('aria-label','하이라이트 카메라 전환');
 setText('insertAngle',angles[insert.mode]);
 view.resize()
}
function insertFrame(raw){
 const {play,plan,mode,portrait,weight}=insert;
 if(portrait){
   const from=portrait.time;
   const progress=advancePortrait(portrait,Math.min(.112,raw));
   if(progress<1){
     $('insert').style.setProperty('--played',progress*weight);
     view.draw(portrait,3,portrait.time-from,1,true);
     booth.tick();
     return
   }
   finishPortrait()
 }
 const t=play.start+play.elapsed;
 play.rate=reelSpeed(t,plan);
 const seek=!play.state;
 const step=seek?0:Math.min(raw,.112,(plan.stop-t)/play.rate);
 const state=play.read(step,seek?null:stepPose);
 state.angleClip=play.item;
 if(seek)warmPose(play.frames,state);
 const pct=clamp((state.time-plan.start)/(plan.stop-plan.start),0,1);
 $('insert').style.setProperty('--played',weight+(1-weight)*pct);
 setText('reelSpeed',play.rate.toFixed(2)+'×');
 view.draw(state,mode,state.time-t,1,true,seek?0:state.time-play.poseTime);
 booth.tick();
 if(!play.running||pct>=.9999)leaveInsert()
}
function insertAction(a){
 if(a==='skipInsert')leaveInsert();
 else if(a==='insertCamera'){
   if(insert.portrait){finishPortrait();return}
   insert.mode=({5:6,6:7,7:5})[insert.mode];
   setText('insertAngle',angles[insert.mode]);view.resize()
 }
}
function setTalk(open){
 $('app').classList.toggle('talking',open);
 if(open){
   if(!talk)autoResume=game.sheet.timeoutTeam===1?6:0;
   talk=teamTalk(game,!!talk);
   talk.lastDraw=0;view.resetPose();
 }else{
   if(talk?.onAir){booth.stop();sound.running(false)}
   if(!game.sheet.timeout){talk=null;view.resetPose()}
 }
 view.resize();lastFrame=0
}
function showTalk(raw){
 if(document.hidden)return;
 if(talk.onAir)booth.tick();
 if(autoResume){
   autoResume=Math.max(0,autoResume-raw);
   if(!autoResume){close();return}
   if($('opponentClock'))setText('opponentClock',' · '+Math.ceil(autoResume)+'초 후 재개')
 }
 talk.lastDraw+=raw;
 if(talk.lastDraw<1/30&&!view.needsRender)return;
 const dt=Math.min(.1,talk.lastDraw);talk.lastDraw=0;
 talkFrame(talk,dt);view.draw(talk,3,dt,1,true,dt)
}

function stepPose(g,dt){view.rehearse(g.players,g.ball,dt,g.time,false,g)}
function frame(now){
 if(inClub){lastFrame=0;requestAnimationFrame(frame);return}
 const raw=lastFrame?Math.max(0,(now-lastFrame)/1000):1/60;
 lastFrame=now;
 if(intro){
   const dt=Math.min(.14,raw);
   advanceWalk(intro,dt);view.draw(intro,3,dt,1,true,dt);
   if(intro.time>=4.64)leaveIntro();
   requestAnimationFrame(frame);return
 }
 if(insert){insertFrame(raw);requestAnimationFrame(frame);return}
 if(panel==='timeout'&&talk){showTalk(raw);requestAnimationFrame(frame);return}
 if(visual){intervalFrame(raw);requestAnimationFrame(frame);return}
 if(film){filmFrame(raw);requestAnimationFrame(frame);return}
 if(training){repFrame(raw);requestAnimationFrame(frame);return}
 let elapsed=0,poseDt=0;
 if(playing){
   view.observe?.(raw*1000);
   const ax=joyX+Number(held.has('d')||held.has('arrowright'))-Number(held.has('a')||held.has('arrowleft'));
   const ay=joyY+Number(held.has('s')||held.has('arrowdown'))-Number(held.has('w')||held.has('arrowup'));
   const rate=game.manual||watching?1:speed;
   booth.rate=rate;
   const actor=game.players[game.ball.owner];
   const cinematic=watching||cam===3&&!game.manual&&rate===1;
   const board=game.phase==='rebound'&&game.flight?.duration-game.flight?.time<.32;
   const lob=game.phase==='pass'&&game.flight?.style==='alley'&&!game.flight.intercepted;
   const slam=actor?.style==='twohand'||actor?.style==='alley';
   const keyPlay=actor?.move||actor?.finish||game.phase==='shot'||board||actor?.impact>.57||lob;
   const target=cinematic&&keyPlay?(slam?.56:lob?.68:actor?.finish==='double'?.60:board?.69:game.phase==='shot'?.78:actor?.impact>.57?.83:.75):1;
   timeScale+=(target-timeScale)*(1-Math.exp(-raw*(target<1?18:8)));
   const ending=game.clock<=1.25&&game.phase==='shot';
   const duration=tickStep(raw)*(ending?1:rate)*(cinematic?timeScale:1);
   if(pressTime!==null){
     const val=meterValue();$('meter').lastElementChild.style.left=val*100+'%';
     if(now-pressTime>1250){releaseShot();clearFlick()}
   }
   const input=view.control(ax,ay);
   input.assist=assist&&game.manual&&joyId===null&&Math.hypot(ax,ay)<.05&&pressTime===null;
   const start=game.time;
   const added=tape.advance(game,duration,input,stepPose);
   if(added)$('filmOpen').classList.toggle('ready',true);
   elapsed=game.time-start;poseDt=game.time-tape.poseTime;
   if(game.sheet.timeout){
     run(false);buttons();open('timeout');updateScore();
     if(game.tipAnnounced){
       talk.onAir=true;
       booth.start(game,{home:teams[0].short,away:teams[opp].short},1);
       sound.running(true);booth.event(game,'timeout','');booth.tick()
     }
     showTalk(0);requestAnimationFrame(frame);return
   }else if(!game.active){
     beginOutro();
     intervalFrame(0);
     requestAnimationFrame(frame);return
   }
   const reel=highlights.consider(game,added?tape.clips[0]:null,booth.cfg.autoReplay&&!game.manual&&rate===1);
   if(reel&&startInsert(reel)){
     updateScore();save();insertFrame(0);requestAnimationFrame(frame);return
   }
   if(now-lastSave>4000){lastSave=now;autosave()}
   sound.update(game);booth.tick()
 }
 if(playing||view.needsRender){
   if(restPose&&!game.active)view.draw(restPose,3,0,1,true,0);
   else view.draw(game,watching?3:cam,elapsed,watching?1:zoom,watching,poseDt);
   updateScore()
 }
 requestAnimationFrame(frame)
}
function cancelPeriod(){
 if(!quarterTimer)return;
 clearInterval(quarterTimer);quarterTimer=0;
 if(panel==='results'&&game.breakTime)renderPanel()
}
function continuePeriod(){
 const next=$('panel').querySelector('[data-act=next]');
 if(!next)return;
 let sec=5;
 const label=next.textContent;
 const paint=()=>{next.textContent=label+' · '+sec};
 paint();
 quarterTimer=setInterval(()=>{
    if(panel!=='results'||!game.breakTime||document.hidden){cancelPeriod();return}
    if(--sec>0){paint();return}
    clearInterval(quarterTimer);quarterTimer=0;nextGame()
 },1000)
}
// The director is a temporary view. Keep the user's camera, zoom and game speed.
function watchKeys(show){
 clearTimeout(watchTimer);
 $('app').classList.toggle('clearCourt',!show);
 if(show&&playing&&watching)watchTimer=setTimeout(()=>{
   if(watching&&playing)$('app').classList.toggle('clearCourt',true)
 },3200)
}
function watch(value,fromHistory=false){
 if(value===watching||!view||film||training||inClub)return;
 if(value&&(panel||!game.active))return;
 if(value)priorManual=game.manual;
 if(value&&priorManual){
   game.manual=false;cam=cameras.coach;game.directed=false;cancelInput()
 }
 if(!value&&priorManual){priorManual=false;switchMode(true)}
 setText('homeName',value?teams[0].short:teams[0].name);
 setText('awayName',value?teams[opp].short:teams[opp].name);
 watching=value;
 $('app').classList.toggle('watching',value);
 $('broadcast').hidden=true;$('comment').className='';
 if(value){
   if(!fromHistory)try{window.history.pushState({fastbreakWatch:true},'','#cinema')}catch{}
   if(!playing)run(true)
 }else if(!fromHistory&&window.location.hash==='#cinema'){
   try{
     if(window.history.state?.fastbreakWatch)window.history.back();
     else window.history.replaceState(null,'',window.location.pathname+window.location.search)
   }catch{}
 }
 watchKeys(true);timeScale=1;buttons();view.resize()
}
function switchMode(manual){
 game.manual=manual;cam=manual?cameras.player:cameras.coach;game.directed=false;cancelInput();
 if(manual){
   if(game.ball.owner>=0&&game.ball.owner<5)game.selected=game.ball.owner;else game.switchPlayer();
   toast('왼쪽 스틱으로 이동 · 초록색에서 슛 버튼 떼기')
 }
 buttons();updateScore();save();
}
function meterValue(){return clamp((performance.now()-pressTime)/925,0,1)}
function beginShot(){
 if(!game.manual||!playing||pressTime!==null||game.whistle)return;
 if(game.possession===1){game.shoot();return}
 if(game.ball.owner!==game.selected){game.switchPlayer();view.resize();return}
 pressTime=performance.now();shotSlot=game.selected;$('meter').style.display='block';
}
function releaseShot(){
 if(pressTime===null)return;
 const v=meterValue(),good=1-Math.min(1,Math.abs(.60-v)*1.94);
 if(playing&&game.manual&&game.ball.owner===shotSlot&&game.selected===shotSlot){
   const accuracy=v<.17?.53:.24+.76*good;
   if(game.shoot(accuracy,shotChoice)){
     const actual=game.pendingChain?.preferred||game.pickup?.preferred||game.players[shotSlot].style;
     const timing=accuracy>.92?'완벽한 타이밍':v<.17?'퀵 슛':v<.6?'조금 빠른 슛':'조금 늦은 슛';
     announce((skillInfo[actual]?skillInfo[actual][0]+' · ':'')+timing)
   }
 }
 pressTime=null;$('meter').style.display='';
}
function joystick(e){
 if(e.pointerId!==joyId)return;
 const {left,top,width:w}=$('joy').getBoundingClientRect(),x=e.clientX-left-w/2,y=e.clientY-top-w/2;
 const scale=Math.max(w*.32,Math.hypot(x,y));
 joyX=x/scale;joyY=y/scale;
 $('knob').style.transform='translate('+joyX*w*.28+'px,'+joyY*w*.28+'px)';
}
$('joy').onpointerdown=e=>{joyId=e.pointerId;$('joy').setPointerCapture(e.pointerId);joystick(e)};
$('joy').onpointermove=joystick;
$('joy').onlostpointercapture=e=>{if(e.pointerId===joyId){joyX=joyY=0;joyId=null;$('knob').style.transform=''}};
let flick=null,shotChoice='auto';
const gestureNames={advanced:'응용',dribble:'드리블',pass:'패스',shoot:'슛'};
const gestureHints={advanced:'탭 스핀　↑ 유로스텝　↓ 페이크　↔ 훅',dribble:'↑ 다리 사이　↗ 투핸드 덩크　↙ 스텝백',pass:'↑ 오버헤드　↗ 앨리웁　↓ 바운드',shoot:'↑ 덩크　← 레이업　↓ 더블 클러치'};
function clearFlick(){
 if(flick)$(flick.button).classList.toggle('dragging',false);
 flick=null;shotChoice='auto';$('flick').className='';
}
function showFlick(){
 if(!flick)return;
 const {button,dir}=flick, choice=swipes[button][dir];
 $('flick').textContent=dir==='tap'?gestureHints[button]:skillInfo[choice]?.[0]||gestureNames[button];
 $('flick').className=dir==='tap'?'hint':'highlight';
}
function tapSpecial(style){
 if(!game.manual||!playing||pressTime!==null||game.selected!==game.ball.owner||game.possession)return;
 if(style==='alley'){game.pass(undefined,style);return}
 if(style==='spin'||skillGroups[0][1].includes(style)){triggerDribble(style);return}
 if(game.shoot(.76,style)){
   const actual=game.pendingChain?.preferred||game.pickup?.preferred||game.players[game.selected].style;
   if(skillInfo[actual])announce(skillInfo[actual][0]+(actual===style&&signature(game.players[game.selected].data)===style?' · 시그니처':''))
 }
}
function useSignature(){
 if(!playing){toast('경기 시작 후 공을 잡으면 사용할 수 있습니다');return}
 tapSpecial(signature(game.players[game.selected].data))
}
function triggerDribble(style){
 if(!game.manual||!playing||pressTime!==null)return;
 if(!game.dribble(style)&&game.ball.owner!==game.selected)announce('공을 가진 선수만 드리블할 수 있습니다')
}
function startFlick(e,button){
 if(!game.manual||!playing||flick||pressTime!==null)return;
 e.preventDefault();
 if(game.possession||game.selected!==game.ball.owner){
   if(button==='shoot')beginShot();
   else if(button==='pass')game.pass();
   else triggerDribble('cross');
   return
 }
 $(button).setPointerCapture(e.pointerId);
 flick={button,id:e.pointerId,x:e.clientX,y:e.clientY,dir:'tap'};
 $(button).classList.toggle('dragging',true);
 if(button==='shoot')beginShot();
 showFlick();
}
function moveFlick(e){
 if(!flick||flick.id!==e.pointerId)return;
 const dx=e.clientX-flick.x,dy=e.clientY-flick.y,ax=Math.abs(dx),ay=Math.abs(dy);
 let dir='tap';
 if(Math.hypot(dx,dy)>=17){
   const h=dx<0?'left':'right',v=dy<0?'up':'down';
   dir=swipes[flick.button][v+h]&&ax>.45*ay&&ay>.45*ax?v+h:ax>ay?h:v;
 }
 if(dir!==flick.dir){
   flick.dir=dir;if(flick.button==='shoot')shotChoice=swipes.shoot[dir];
   showFlick()
 }
}
function endFlick(e){
 if(!flick||flick.id!==e.pointerId)return;
 moveFlick(e);
 const {button,dir}=flick,style=swipes[button][dir];
 if(button==='shoot')releaseShot();
 else if(button==='pass')game.pass(undefined,style);
 else if(button==='advanced'||specialGroup[1].includes(style))tapSpecial(style);
 else triggerDribble(style);
 clearFlick()
}
function stopFlick(e){
 if(!flick||flick.id!==e.pointerId)return;
 clearFlick();pressTime=null;$('meter').style.display='';
}
for(const id of ['shoot','dribble','pass','advanced']){
 const el=$(id);
 el.onpointerdown=e=>startFlick(e,id);
 el.onpointermove=moveFlick;el.onpointerup=endFlick;
 el.onpointercancel=el.onlostpointercapture=stopFlick;
 el.onclick=e=>{if(e.detail!==0||!game.manual||!playing)return;
   if(id==='advanced')triggerDribble('spin');else if(id==='pass')game.pass();else if(id==='dribble')triggerDribble('cross');else {beginShot();releaseShot()}
 }
}
$('scrub').oninput=e=>seekPose(+e.target.value);
$('stage').onpointermove=e=>{
 if(!orbit||orbitDrag?.id!==e.pointerId)return;
 const size=Math.max(250,Math.min($('stage').clientWidth,$('stage').clientHeight));
 orbit.yaw=orbitDrag.yaw+(e.clientX-orbitDrag.x)*5/size;
 orbit.pitch=clamp(orbitDrag.pitch+(e.clientY-orbitDrag.y)*1.8/size,-.14,.82);
 view.resize()
};
$('stage').onpointerup=$('stage').onpointercancel=$('stage').onlostpointercapture=e=>{
 if(e.pointerId===orbitDrag?.id)orbitDrag=null
};
$('stage').onpointerdown=e=>{
 if(intro||film||insert||visual||panel)return;
 if(watching){watchKeys(!playing||$('app').classList.contains('clearCourt'));return}
 if(orbit&&training&&!orbitDrag){
   orbitDrag={id:e.pointerId,x:e.clientX,y:e.clientY,...orbit};
   $('stage').setPointerCapture(e.pointerId);return
 }
 if(training||flick||game.whistle)return;
 const n=view?.select(e.clientX,e.clientY);if(n==null||n<0)return;
 if(inClub)return;
 if(game.manual){if(playing&&game.ball.owner===game.selected&&game.selected!==n)game.pass(n);else game.switchPlayer(n);view.resize()}
 else {lastId=game.players[n].data.id;slot=n;chosen='';open('sub')}
};
window.addEventListener('keydown',e=>{
 if(document.querySelector('dialog.fbShow[open]')||e.target.closest?.('[data-showcase]'))return;
 if(!game||soundMenu.open||e.target===$('demoRoster')||e.target===$('wordmark'))return;
 if(intro){
   if(['Escape','Enter',' '].includes(e.key)){e.preventDefault();if(!e.repeat)leaveIntro()}
   return
 }
 if(insert){
   if(['Escape','Enter',' ','c','C'].includes(e.key)){
     e.preventDefault();if(!e.repeat)insertAction(e.key.toLowerCase()==='c'||e.target.id==='insertCamera'&&e.key!=='Escape'?'insertCamera':'skipInsert')
   }
   return
 }
 if(visual){
   if(['Escape','Enter',' '].includes(e.key)){e.preventDefault();if(!e.repeat)leaveOutro()}
   return
 }
 const k=e.key.toLowerCase();if(e.ctrlKey||e.metaKey||e.altKey)return;
 if(film){
   if(k==='escape')endFilm();
   else if(k===' '){e.preventDefault();filmAction('filmPlay')}
   else if(k==='arrowleft'||k==='arrowright'){e.preventDefault();slideFilm(film.elapsed+(k==='arrowleft'?-1:1)/30)}
   else if(k==='c')filmAction('filmCamera');
   return
 }
 if(inClub){
   if(k==='escape'){e.preventDefault();leaveClub()}
   return
 }
 if(training){
  if(k==='escape'){if(orbit)poseCamera(null);else leaveLab()}
  else if(k==='arrowleft'||k==='arrowright'){
    e.preventDefault();
    seekPose((seekTo??Math.round(training.time*60))+(k==='arrowleft'?-1:1))
  }
  else if(k===' '){e.preventDefault();repControl(!repPlaying)}
  else if(shortcuts[k])labAction('rep',shortcuts[k]);
  return
 }
 if(watching&&!panel){
   if(k==='escape'||k==='v')watch(false);
   else if(k===' '){e.preventDefault();if(!e.repeat)run(!playing)}
   else if(k==='h')playFilm();
   return
 }
 if(k==='escape'){if(panel)close();else if(playing)run(false);return}
 if(panel||e.repeat)return;
 if(k===' '||k==='enter'&&e.target===document.body){e.preventDefault();run(!playing);return}
 if(k==='v'&&!game.manual){watch(true);return}
 if(k==='c'){cycleCam();return}
 if(k==='h'&&!game.manual){playFilm();return}
 if(k==='z'){changeZoom();return}
 if(k==='t'&&!game.manual){changePace();return}
 if(!game.manual||!playing||game.whistle)return;
 if(k==='shift'&&!flick){useSignature();return}
 if(shortcuts[k]&&!game.possession&&game.selected===game.ball.owner&&!flick&&pressTime===null){
   const style=shortcuts[k];
   if(style==='spin'||skillGroups[0][1].includes(style))triggerDribble(style);
   else if(style==='alley'||skillGroups[1][1].includes(style))game.pass(undefined,style);
   else {shotChoice=style;beginShot()}
   return
 }
 held.add(k);
 if(k==='j')game.pass();
 if(k==='k')beginShot();
 if(k==='l')game.switchPlayer();
 if(/^[1-5]$/.test(k)){const i=+k-1;if(game.ball.owner===game.selected&&i!==game.selected)game.pass(i);else game.switchPlayer(i)}
});
window.addEventListener('keyup',e=>{const k=e.key.toLowerCase();held.delete(k);if(k==='k' || (shortcuts[k]&&shortcuts[k]===shotChoice)){releaseShot();shotChoice='auto'}});
document.addEventListener('visibilitychange',()=>{lastFrame=0;if(document.hidden){
 setupResume=false;booth.stop();if(talk)sound.running(false);
 if(insert)leaveInsert();
 if(visual)leaveOutro(false);
 filmResume=false;repReturn=false;cancelPeriod();if(playing)run(false);else save()}else refreshClub()});
window.addEventListener('blur',cancelInput);window.addEventListener('pagehide',()=>{booth.stop();save()});
document.addEventListener('fullscreenchange',()=>{$('full').innerHTML=icon(document.fullscreenElement?'exit':'full')});
document.addEventListener('contextmenu',e=>e.preventDefault());
function changeZoom(){
 if(cam===1)return;
 zoom=(zoom+1)%3;
 buttons();save();toast(['와이드 · 넓은 시야','기본 · 선수 중심','확대 · 근접 추적'][zoom])
}
function changePace(){
 game.tempo=club.tempo=speeds[(speeds.indexOf(game.tempo)+1)%3];
 $('tempoText').textContent=paceNames[game.tempo];$('tempo').dataset.pace=game.tempo;
 announce({fast:'속공 · 빠르게 전진하고 초반 슛 기회를 노립니다',normal:'균형 · 수비 대형을 보고 공격합니다',slow:'지공 · 패스로 수비를 흔들고 찬스를 기다립니다'}[game.tempo]);
 save()
}
function selectCamera(value){
 cam=value;
 cameras[game.manual?'player':'coach']=cam;
 buttons();save();
}
function cycleCam(){
 selectCamera((game.manual?[1,2,0,0]:[3,2,0,1])[cam]);toast(['중계 시점','전술 시점 · 코트 전체','코트 시점','시네마 시점 · 슛 슬로 모션'][cam])
}
let panel='',resume=false,slot=0,chosen='',filter=-1,prospect='',statTeam=0,returnResult=false;
function open(id){
 if(panel==='timeout'&&id!=='timeout')autoResume=0;
 cancelPeriod();
 if(panel==="results"&&id!=="results")returnResult=true;
 if(!panel){resume=playing;if(playing)run(false)}
 panel=id;$('shade').hidden=false;renderPanel()
}
function close(){
 cancelPeriod();
 if(!panel)return;
 if(game.sheet.timeout){
   if(panel!=='timeout'){panel='timeout';renderPanel();return}
   game.sheet.timeout=false;setTalk(false);resume=true;
 }
 if(returnResult&&!game.active&&panel!=='results'){returnResult=false;panel='results';renderPanel();return}
 returnResult=false;
 $('shade').hidden=true;panel='';$('panel').innerHTML='';if(resume&&game.active)run(true);resume=false;view?.resize()
}
function nextGame(){
 restPose=null;cancelPeriod();
 if(watching&&game.finished)watch(false);
 if(game.breakTime){
  view?.resetPose();view?.resize();game.nextQuarter();if(game.manual){if(game.ball.owner>=0&&game.ball.owner<5)game.selected=game.ball.owner;else game.switchPlayer()}started=true;
 }else if(game.finished){
  if(seasonOver(club))nextSeason(club);
  const manual=game.manual;prepareStarters(club);undoFive=null;reserveId="";events=[];started=false;lastId=club.roster[0];cardKey='';scoreUntil=0;slot=0;
  setup();game.manual=manual;
 }
 close();buttons();save();if(started)run(true)
}
document.addEventListener('click',async e=>{
 if(e.target.closest('[data-showcase],.fbShow'))return;
 if(refreshClub())return;
 if(e.target.closest('#wordmark')){
   if(playing)run(false);
   save();location.replace(location.pathname+location.search);return
 }
 if(e.target===$('shade')){close();return}
 const btn=e.target.closest('[data-act]');if(!btn||btn.disabled)return;
 const a=btn.dataset.act,id=btn.dataset.id;
 if(intro){if(a==='skipIntro')leaveIntro();return}
 if(insert){insertAction(a);return}
 if(visual){if(a==='skipWrap')leaveOutro();return}
 if(film){filmAction(a,id);return}
 if(training){labAction(a,id);return}
 if(a==='replay'&&!game.sheet.timeout){playFilm();return}
 if(a==='showStar'&&inClub&&db[id]){
   sourceTab=clubTab;featured=db[id];repId=signature(featured);
   destination(false);enterLab();return
 }
 if(['club','roster','scout','season','practice','office'].includes(a)){if(watching)watch(false);enterClub(a==='club'?'roster':a);return}
 if(inClub&&a!=='full'&&a!=='sound'){clubAction(a,id);return}
 switch(a){
 case 'court':case 'close':close();break;
 case 'coach':case 'player':switchMode(a==='player');break;
 case 'watch':watch(true);break;
 case 'unwatch':watch(false);break;
 case 'toggle':run(!playing);break;
 case 'swap':game.switchPlayer();view?.resize();break;
 case 'pass':if(playing)game.pass();break;
 case 'sound':configureSound();break;
 case 'full':
  try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{toast('이 브라우저에서는 전체 화면을 지원하지 않습니다')}break;
 case 'cam':cycleCam();break;
 case 'lab':enterLab();break;
 case 'signature':useSignature();break;
 case 'guide':open('guide');break;
 case 'map':selectCamera(1);toast('전술 시점 · 코트 전체');break;
 case 'tempo':changePace();break;
 case 'assist':assist=!assist;game.directed=false;buttons();save();toast(assist?'이동 보조 켬 · 스틱을 움직이기 전까지 전술에 맞춰 이동합니다':'이동 보조 끔 · 스틱으로 직접 이동');break;
 case 'zoom':changeZoom();break;
 case 'speed':speed=({1:2,2:4,4:1})[speed]||1;buttons();save();break;
 case 'next':nextGame();break;
 case 'sub':
   if(game.finished){enterClub('roster');return}
   slot=game.manual?game.selected:0;chosen='';open(a);break;
 case 'stats':statTeam=0;open(a);break;
 case 'offense':case 'defense':case 'help':case 'results':open(a);break;
 default: panelAction(a,id);
 }
});
export async function boot(){
 setup(old);lastId=game.players[0].data.id;
 view=await makeView();view.draw(game,cam,0,zoom);$('loading').hidden=true;
 if(window.location?.hash==='#replay'){
   try{window.history.replaceState(null,'',window.location.pathname+window.location.search)}catch{}
   toast('이전 리플레이가 만료되어 저장된 경기로 돌아왔습니다')
 }
 if(window.location?.hash==='#cinema'&&!game.active){
   try{window.history.replaceState(null,'',window.location.pathname+window.location.search)}catch{}
 }
 // Club management is the lobby, including on a resumed career.
 try{window.history.replaceState(null,'',location.pathname+location.search+'#team')}catch{}
 enterClub('roster',true);
 save(true);readyToSave=true;
 requestAnimationFrame(frame);
}

const action=(a,id,label,cls='',disabled=false)=>'<button class="'+cls+'" data-act="'+a+'" data-id="'+id+'" '+(disabled?'disabled':'')+'>'+label+'</button>';
const heading=(str,b='')=>'<div class="row"><h3>'+str+'</h3>'+b+'</div>';
const price=n=>'<span class="gold">'+currency+money(n)+'</span>';
function compact(d,n=-1){
 const current=n>=0,selected=current?slot===n:chosen===d.id;
 const pf=game.stats[d.id]?.pf||0,q=game.sheet.queue.find(item=>current?item.slot===n:item.id===d.id);
 const status=fouledOut(game,d.id)?'5반칙 퇴장':q?(current?'교체 대기':'투입 대기'):(current?positions[n]:positions[d.pos])+' · 체력 '+Math.round(game.energyOf(d.id))+'%';
 return action(current?'slot':'bench',current?n:d.id,portrait(d)+'<span><b>'+d.name+'</b><small>'+status+'</small><small class="personal '+(pf>=4?'risk':'')+'">'+(pf<5?'개인 파울 '+pf+'개':'출전 불가')+'</small></span><strong>'+d.ovr+'</strong>','card'+(selected?' selected':'')+(q?' waitSub':''),!current&&(pf>=5||q&&q.slot!==slot));
}
function ratings(d,base){
 return '<div class="ratings">'+Object.keys(attributes).map(key=>{
  const diff=base?d[key]-base[key]:0;
  return '<div><div class="row"><span>'+attributes[key]+'</span><b>'+(diff?'<small class="'+(diff>0?'pos':'neg')+'">'+(diff>0?'+':'')+diff+'</small>':'')+d[key]+'</b></div><div class="bar"><i style="width:'+d[key]+'%"></i></div></div>'
 }).join('')+'</div>'
}
function showSignature(d){
 return action('showStar',d.id,'<em>시그니처</em>'+skillInfo[signature(d)][0]+icon('play',13),'specialLink')
}
function hero(d,base){
 return '<div class="profile">'+portrait(d)+'<div><span class="accent">'+positions[d.pos]+' &nbsp; #'+d.no+' &nbsp; '+d.height+' cm</span><h2>'+d.name+'</h2><small>'+(d.tag||('체력 '+Math.round(game.energyOf(d.id))+'%'))+'</small></div><div class="overall">OVR<b>'+d.ovr+'</b></div></div>'+'<div class="sigText">시그니처 · '+skillInfo[signature(d)][0]+'</div>'+ratings(d,base);
}
function timeout(){
 const reason=game.sheet.timeoutTeam?game.awayReason:'';
 const info=reason?reason+(autoResume?'<span id="opponentClock"> · 6초 후 재개</span>':''):tactics.offense[game.offense][0]+' · '+tactics.defense[game.defense][0];
 return '<div class="talkScore"><span>'+teams[0].short+' <b>'+game.score[0]+'</b></span><small>'+quarter(game.quarter)+'　'+time(game.clock)+'</small><span><b>'+game.score[1]+'</b> '+teams[opp].short+'</span></div>'+
  '<div class="ruleInfo"><b>'+info+'</b><p>'+(autoResume?'선수 교체나 전술을 선택하면 자동 재개가 멈춥니다.':'선수 교체와 전술 변경 후 경기를 재개하세요.')+'</p></div>'+
  '<div id="huddleCall" aria-live="polite"></div><div class="timeoutActions">'+action('sub','',icon('sub')+'선수 교체','soft')+action('offense','','공격 전술','soft')+action('defense','','수비 전술','soft')+'</div>'+
  action('close','','작전 종료 · 경기 재개','primary resumeTime')
}
function lineup(){
 const field=game.players.slice(0,5).map(p=>p.data),a=field[slot],b=db[chosen],bench=benchList(game);
 const profile=b||a,s=game.sheet,label=windowLabel(game);
 const protectedNow=game.whistle?.total&&game.whistle.shooterId===a.id;
 const immediate=b&&canEnter(game,slot,b.id),valid=b&&available(game,slot,b.id);
 const note=protectedNow?'자유투를 던질 선수는 마지막 자유투 성공 후 또는 다음 교체 기회에 나갑니다.':
   label==='경기 시작 전'?'이 경기의 선발만 변경합니다.':
   label?'새로 들어온 선수와 나간 선수는 경기가 다시 진행된 뒤 다음 교체 기회부터 바꿀 수 있습니다.':
   '일시정지는 교체 기회가 아닙니다. 파울·바이얼레이션, 마지막 자유투 성공, 쿼터 휴식 또는 작전타임에 투입합니다. 4쿼터·연장 마지막 2분에는 상대 야투 성공 직후에도 가능합니다.';
 const pending=s.queue.map(q=>'<div class="subItem"><b>'+db[q.out].name+' 대신 '+db[q.id].name+'</b>'+action('cancelSub',q.slot,'신청 취소','withdraw')+'</div>').join('');
 const timeoutBtn=canTimeout(game)?action('timeoutRequest','',s.requested?'작전타임 요청 취소':'작전타임 요청 · '+timeouts(game)+'회 남음','clockRequest'):'';
 const intro='<div class="ruleInfo"><div class="row"><b>'+(label||'다음 교체 기회에 투입')+'</b>'+timeoutBtn+'</div><p>'+note+'</p>'+
  (s.requested?'<p class="gold">다음 파울·바이얼레이션, 상대 득점 또는 마지막 자유투 성공 시 작전타임</p>':'')+pending+'</div>';
 return intro+rotationBar(s.rotation,action)+heading('코트 위 선수','<small>출전 등록 '+s.home.length+'명</small>')+
 '<div class="starters">'+field.map((d,i)=>compact(d,i)).join('')+'</div>'+
 '<div class="cols"><div>'+heading('벤치 · '+bench.length+'명')+'<div class="bench">'+bench.map(d=>compact(d)).join('')+'</div></div><div class="detail">'+hero(profile,b?a:null)+
 '<p>'+(b?positions[slot]+' '+a.name+' 대비 능력치 차이입니다.':a.name+' 대신 투입할 벤치 선수를 선택하세요.')+'</p>'+
 action('applySub','',b?b.name+(immediate?' 투입':' 교체 신청'):'교체 선수 선택','primary',!valid||s.queue.some(q=>q.slot===slot&&q.id===chosen))+'</div></div>';
}
function teamStats(team){
 const stats=Object.entries(game.stats).filter(([id])=>team?!db[id]:db[id]).map(([,a])=>a);
 return ['fgm','fga','threeMade','threeAtt','reb','ast','stl','blk','to','ftm','fta','pf'].reduce((o,k)=>{o[k]=stats.reduce((n,a)=>n+a[k],0);return o},{})
}
function splitScores(){
 const periods=game.periods||[];
 if(!periods.length)return '';
 const cells=periods.map((score,i)=>{
   const before=i?periods[i-1]:[0,0];
   if(!score||!before)return '';
   const a=score[0]-before[0],b=score[1]-before[1];
   return '<span><small>'+quarter(i+1)+'</small><b class="'+(a>b?'lead':'')+'">'+a+'</b> – <b class="'+(b>a?'lead':'')+'">'+b+'</b></span>'
 }).join('');
 return cells?'<div class="byPeriod" aria-label="쿼터별 득점">'+cells+'</div>':''
}
function summary(){
 const a=teamStats(0),b=teamStats(1);
 return '<div class="summary"><div class="versus">'+badge(0,58)+'<b>'+teams[0].name+'</b><strong>'+game.score[0]+'</strong><span>VS</span><strong>'+game.score[1]+'</strong><b>'+teams[opp].name+'</b>'+badge(opp,58)+'</div>'+splitScores()+
 [['야투',a.fgm+' / '+a.fga,b.fgm+' / '+b.fga],['3점슛',a.threeMade+' / '+a.threeAtt,b.threeMade+' / '+b.threeAtt],['자유투',a.ftm+' / '+a.fta,b.ftm+' / '+b.fta],['팀 파울 · '+quarter(game.quarter),...game.teamFouls],['누적 파울',a.pf,b.pf],['리바운드',a.reb,b.reb],['어시스트',a.ast,b.ast],['스틸',a.stl,b.stl],['턴오버',a.to,b.to]].map(([label,x,y])=>'<div class="boxrow"><b>'+x+'</b><small>'+label+'</small><b>'+y+'</b></div>').join('')+'</div>'
}
function lateDefense(){
 const selected=game.endPlan||'auto';
 return '<section class="rotationBar"><h3>접전 막판 수비</h3><div>'+
   [['auto','자동'],['foul','파울 작전'],['stay','정상 수비']].map(([id,label])=>action('endPlan',id,label,selected===id?'on':'')).join('')+
   '</div><small>'+({auto:'남은 시간과 점수 차에 따라 파울 여부를 결정합니다.',foul:'4쿼터·연장 마지막 17초에 1~7점 뒤지면 공을 가진 선수를 압박해 파울을 시도합니다.',stay:'경기 종료까지 고의로 파울을 시도하지 않습니다.'})[selected]+'</small></section>'
}
function planStats(){
 const [a,b]=game.readStats||[{},{}],co=game.coachChange;
 const rows=Object.keys(readLabels).filter(k=>a[k]||b[k]);
 return '<div class="ruleInfo"><b>'+teams[opp].short+' · '+tactics.offense[game.awayPlay][0]+' / '+tactics.defense[game.awayDefense][0]+'</b><p>'+(co?quarter(co.quarter)+' 변경 사유 · '+co.reason:'상대 감독의 최초 경기 계획')+'</p></div>'+
   '<div class="planRow sides"><b>'+teams[0].short+'</b><span>전술 선택 횟수</span><b>'+teams[opp].short+'</b></div>'+
   (rows.length?rows.map(k=>{
      const x=a[k]||0,y=b[k]||0,m=Math.max(1,x,y);
      return '<div class="planRow"><b>'+x+'</b><i><em style="width:'+100*x/m+'%"></em></i><span>'+readLabels[k]+'</span><i><em style="width:'+100*y/m+'%"></em></i><b>'+y+'</b></div>'
   }).join(''):'<p>경기가 진행되면 양 팀의 선택이 쌓입니다.</p>')+
   '<p class="planNote">한 번의 공격에서 같은 전술은 한 번만 집계합니다. 한 공격에 여러 전술이 기록될 수 있습니다.</p>'
}
function gameStats(){
 const players=(statTeam?game.sheet.away:game.sheet.home.map(id=>db[id])).filter(d=>game.stats[d.id]);
 return summary()+filmResultButton()+'<div class="tabs">'+[teams[0].name,teams[opp].name,'경기 일지','전술'].map((t,i)=>action('statTeam',i,t,i===statTeam?'sel':'')).join('')+'</div>'+
 (statTeam===3?planStats():statTeam===2?(events.length?events.map(e=>'<div class="history"><small>'+e[0]+' &nbsp; '+e[1]+'</small>'+e[2]+'</div>').join(''):'<p>경기를 시작하면 주요 장면이 기록됩니다.</p>'):
 '<div class="scroll"><table><thead><tr><th>선수</th><th>득점</th><th>파울</th><th>자유투</th><th>리바운드</th><th>도움</th><th>스틸</th><th>블록</th><th>야투</th><th>3점</th></tr></thead><tbody>'+players.map(d=>{const s=game.stats[d.id];return '<tr><td>'+d.name+'</td>'+[s.pts,s.pf>=5?'퇴장':s.pf,s.ftm+'/'+s.fta,s.reb,s.ast,s.stl,s.blk,s.fgm+'/'+s.fga,s.threeMade+'/'+s.threeAtt].map(n=>'<td>'+n+'</td>').join('')+'</tr>'}).join('')+'</tbody></table></div>')
}
function results(){
 const r=club.history.at(-1),champ=game.finished&&club.round===7&&r.win;
 return '<div class="result"><h2>'+(game.finished?champ?teams[0].name+' 우승!':r.win?'경기 승리':'경기 패배':game.quarter>=4?'연장전 진입':game.quarter+'쿼터 종료')+'</h2>'+
 (game.finished?'<p>경기 보상 '+price(r.reward)+(r.sponsor?' <small>스폰서 '+money(r.sponsor)+' 포함</small>':'')+(club.round===6?' · '+(seasonOver(club)?'정규 시즌 종료':'결승 진출'):'')+'</p>':'')+'</div>'+summary()+filmResultButton()+
 '<div class="row resultbuttons">'+action('stats','','경기 기록','soft')+action(game.finished?'club':'sub','',game.finished?'팀 빌딩':'선수 교체','soft')+action('next','',game.finished?(seasonOver(club)?'다음 시즌':club.round===6?'결승 준비':'다음 경기'):(game.quarter>=4?'연장전 시작':(game.quarter+1)+'쿼터 시작'),'primary')+'</div>'
}
function help(){
 return '<div class="guide"><h3>감독 모드</h3><p>공격과 수비 전술을 정하고 경기 시작을 누르세요. 경기 기록의 전술 탭에서 양 팀의 전술 선택 횟수를 볼 수 있습니다. 수비 전술에서 접전 막판 파울 작전을 지정하세요. 경기 중에는 전술을 바꾸거나 교체를 신청할 수 있습니다. 경기 운영 버튼으로 속공·지공·균형을 바로 바꿀 수 있습니다. 속공은 체력 소모가 큽니다. 쿼터가 끝나면 마지막 슛과 선수들이 벤치로 향하는 장면이 이어집니다. 건너뛰기를 누르면 바로 기록을 볼 수 있습니다. 1배속 감독 모드와 몰입 관전에서는 주요 득점 직후 해당 장면이 자동으로 재생됩니다. 블록슛과 스틸은 상단 리플레이 목록에서 볼 수 있습니다. 중계 설정에서 끌 수 있습니다. 리플레이 중 카메라 버튼이나 C 키로 골대 뒤, 코트 바닥, 선수 추적 시점을 선택하세요. 감독 모드에서는 결과 창이 열린 뒤 5초 후 다음 쿼터를 시작합니다. 기록이나 교체를 누르면 자동 진행이 멈춥니다.</p><p>오른쪽 위 돋보기로 화면 배율을 바꿀 수 있습니다. 미니 코트를 누르면 전체 코트를 볼 수 있습니다. 감독 모드는 시네마 시점으로 시작합니다. 카메라 버튼을 누르면 전술, 코트, 중계, 시네마 순으로 바뀝니다. 감독 모드와 선수 모드에서 선택한 시점은 따로 저장됩니다. 전술 시점의 점선은 우리 선수들의 이동 방향입니다. 감독 모드의 시네마 시점에서는 1배속일 때 슛, 강한 몸싸움, 리바운드 순간이 잠시 느려집니다.</p><h3>중계와 소리</h3><p>상단 스피커 버튼에서 한국어 중계, 해설, 자막, 경기장 효과음을 따로 조절할 수 있습니다. 기기의 한국어 음성을 사용합니다. 빠른 배속에서는 중요한 장면을 먼저 전합니다.</p><h3>몰입 관전</h3><p>감독 모드에서 몰입 관전 버튼이나 V를 누르면 1배속 시네마로 경기가 진행됩니다. 코트를 탭하면 조작 버튼을 숨기거나 다시 띄울 수 있습니다. 관전 종료를 누르면 기존 시점과 속도로 돌아갑니다.</p><h3>선수 교체와 작전타임</h3><p>경기 시작 시 출전 명단을 최대 12명으로 확정하며 종료까지 영입할 수 없습니다. 선수 교체에서 교체 신청 후 다음 교체 기회에 실제 교체가 이뤄집니다. 신청은 적용 전 취소할 수 있습니다. 체력 안배나 파울 관리를 선택하면 교체 기회마다 최대 한 명을 자동으로 교체합니다. 직접 신청한 교체가 우선이며 선수 모드에서 조작 중인 선수는 자동 교체에서 제외됩니다. 경기 일시정지는 심판이 경기를 중단한 것으로 보지 않습니다. 작전타임은 전반 2회, 후반 3회 중 4쿼터 마지막 2분에는 최대 2회, 연장마다 1회입니다. 단축 경기이므로 4쿼터와 연장 전체가 마지막 2분에 해당합니다.</p><h3>선수 모드</h3><p>왼쪽 스틱으로 이동하고, 슛을 길게 눌렀다가 초록색 영역 중앙에서 놓으세요. 동료를 누르면 지정 패스, 패스 버튼은 자동으로 동료를 찾습니다. 공이 없을 때는 공을 요청할 수 있습니다. 이동 보조를 켜면 자동으로 수비하고 빈 공간을 찾습니다. 공을 받으면 전술에 따라 드리블합니다. 스틱을 움직이는 순간부터 패스나 슛을 할 때까지 직접 이동합니다.</p><p>수비할 때는 상대가 공을 든 쪽으로 접근해 스틸을 시도하거나 슛에 맞춰 블록하세요. 전환 버튼이나 동료를 누르면 조작할 선수가 바뀝니다. 우리 팀은 중계 시점에서 오른쪽, 세로 화면의 기본 시점에서는 위쪽으로 공격합니다.</p><h3>개인 기술</h3><p>드리블·패스·슛 버튼을 누른 채 밀면 기술이 표시됩니다. 방향을 고른 뒤 손을 떼세요. 슛은 대각선 방향까지 8가지입니다. 선수 모드의 기술표에서 방향과 단축키를 볼 수 있습니다. 기술 시연에서는 경기를 멈추고 원하는 동작을 반복해서 볼 수 있습니다. 경합 탭에서는 돌파할 때의 몸싸움과 박스아웃 후 리바운드를 볼 수 있습니다. 점프슛·페이드어웨이·레이업·덩크·투핸드 덩크는 두 가지 폼을 비교할 수 있습니다. 포즈 보기에서 폼을 바꾸면 같은 시점과 프레임을 유지합니다. 클로즈업을 누르면 선수의 표정과 상체를 가까이서 볼 수 있습니다. 아래 장면 이름을 누르면 해당 자세로 바로 이동합니다. 화면을 끌어 시점을 회전하고 하단 막대나 좌우 방향키로 한 프레임씩 살펴보세요.</p><h3>시그니처와 스페셜</h3><p>팀 빌딩에서 선수의 시그니처를 누르면 영입 전에도 동작을 볼 수 있습니다. 선수 모드에서 공을 잡고 금색 기술 버튼이나 Shift를 누르면 해당 선수의 특기를 시도합니다. 림 근처로 동료가 파고들 때 패스를 대각선 위로 밀면 앨리웁을 시도합니다. 드리블을 대각선 위로 밀면 투핸드 덩크, 대각선 아래로 밀면 스텝백 점퍼입니다. 거리와 남은 공격 시간에 따라 다른 슛으로 바뀔 수 있습니다.</p><h3>하이라이트 리플레이</h3><p>상단 되감기 아이콘에서 직전 플레이와 최근 주요 장면 6개를 볼 수 있습니다. 시점과 재생 속도를 바꾸거나 막대를 끌어 원하는 순간을 찾아보세요. 다시 보는 동안 경기는 멈춥니다. 영상 기록은 새로고침하거나 새 경기를 시작하면 사라집니다.</p><h3>키보드</h3><p>WASD 또는 방향키로 이동합니다. J는 패스와 스틸, K는 슛과 블록, L은 선수 전환, 숫자 1~5는 지정 패스와 선수 선택, 스페이스는 시작과 일시정지, C는 시점 전환, Z는 화면 확대, T는 감독 모드에서 경기 운영 변경, 선수 모드에서 페이드어웨이입니다.</p><h3>시즌과 스카우트</h3><p>한 쿼터는 90초이고 4쿼터 종료 시 동점이면 45초씩 연장합니다. 수비 파울에 따른 자유투는 자동 진행됩니다. 쿼터당 팀 파울 5개째부터 일반 수비 파울도 자유투 2개입니다. 연장은 4쿼터 팀 파울을 이어갑니다. 개인 5반칙은 퇴장입니다. 아웃, 공격자 파울, 트래블링 등은 별도로 판정하지 않습니다. 점수판 아래 막대는 팀 파울입니다. 네 칸이 모두 차면 다음 수비 파울부터 자유투를 줍니다.</p><h3>훈련과 구단 운영</h3><p>팀 빌딩에서 선수별 훈련과 휴식을 정하세요. 훈련으로 오른 능력치는 유지되지만 다음 경기의 시작 체력이 줄어듭니다. 경기마다 한 번씩 훈련할 수 있습니다. 구단 운영에서 코치진과 회복 시설을 강화하거나 스카우트 비용을 낮추고, 스폰서 계약을 선택하세요. 구단 예산은 영입과 시설 투자에 함께 사용됩니다. 선수단이 12명을 넘으면 선발 구성에서 벤치 등록을 바꿀 수 있습니다. 경기 중 팀 빌딩으로 이동하면 시간이 멈추고, 이때 정한 선발은 다음 경기부터 적용됩니다. 코트의 선수 교체는 이번 경기에만 적용됩니다. 경기와 선수단은 이 브라우저에 자동 저장됩니다. 왼쪽 위 메뉴를 누르면 시작 화면으로 돌아갑니다. 새 게임에서 기존 기록을 유지하면 같은 구단의 시즌을 별도로 시작합니다. 저장 데이터 관리에서 기록별로 이어하기, 초기화, 삭제가 가능합니다.</p><small>FASTBREAK 3D v8.1 &nbsp; · &nbsp; '+(view?.accelerated?'WebGL 2':'호환 렌더링')+'</small></div>'
}
function renderPanel(){
 if(panel==='timeout'||$('app').classList.contains('talking'))setTalk(panel==='timeout');
 const title={timeout:(game.sheet.timeoutTeam?teams[opp].short+' ':'')+'작전타임',guide:'기술 조작표',sub:'선수 교체',offense:'공격 전술',defense:'수비 전술',stats:'경기 기록',help:'게임 방법',results:'경기 결과'}[panel];
 let html='';
 if(tactics[panel]){
  const key=game[panel];
  html=(panel==='defense'?lateDefense():'')+'<div class="choices">'+Object.entries(tactics[panel]).map(([id,[name,txt]])=>action('plan',id,diagram(id,92)+'<span><b>'+name+'</b><small>'+txt+'</small></span>'+(key===id?icon('check',22):''),'tactic'+(key===id?' selected':''))).join('')+'</div>';
 }else html=({timeout,guide,sub:lineup,stats:gameStats,help,results})[panel]();
 const el=$('panel'),scrollY=el.querySelector('.body')?.scrollTop||0;
 el.className=panel;el.innerHTML='<div class="head"><div><small>시즌 '+club.season+' &nbsp; / &nbsp; '+(game.finished?(club.round===7?'챔피언 결정전':'정규 시즌 '+club.round+'경기'):fixture(club))+'</small><h2 id="panelTitle">'+title+'</h2></div>'+action('close','',icon('cross',23),'dismiss')+'</div><div class="body">'+html+'</div>';
 el.querySelector('.dismiss').setAttribute('aria-label','닫기');
 el.querySelector('.body').scrollTop=scrollY;
 crests();
}
function panelAction(a,id){
 switch(a){
 case 'endPlan':
  if(['auto','foul','stay'].includes(id)){game.endPlan=id;save();renderPanel()}
  return;
 case 'plan':
  if(!tactics[panel]?.[id])return;
  club[panel]=game[panel]=id;buttons();save();close();announce(tactics.offense[id]?.[0]||tactics.defense[id][0]);return;
 case 'slot':slot=+id;chosen='';break;
 case 'bench':chosen=id;break;
 case 'applySub':{
  const who=db[chosen],result=requestSub(game,slot,chosen);
  if(!result){toast('지금은 이 선수를 등록할 수 없습니다');return}
  if(result==='now'){lastId=who.id;game.switchPlayer(slot)}
  else toast(who.name+' 교체 신청 · 다음 교체 기회에 투입');
  save();view.resize();chosen='';updateScore();close();return
 }
 case 'rotation':
  if(Object.hasOwn(rotationModes,id)){club.rotation=game.sheet.rotation=id;save()}
  break;
 case 'cancelSub':cancelSub(game,+id);chosen='';save();updateScore();toast('교체 신청 취소');break;
 case 'timeoutRequest':{
  if(!requestTimeout(game))return;
  if(game.sheet.timeout){panel='timeout';resume=true}
  save();updateScore();break
 }
 case 'statTeam':statTeam=+id;break;
 default:return;
 }
 renderPanel();
 if(a==='bench'){
   if(innerWidth<=680)$('panel').querySelector('.detail')?.scrollIntoView({block:'nearest',behavior:'smooth'});
 }
}

function destination(isClub){
 inClub=isClub;
 $('app').classList.toggle('inClub',isClub);
 $('matchTab').classList.toggle('active',!isClub);
 $('clubTab').classList.toggle('active',isClub);
 $('matchTab').setAttribute('aria-current',isClub?'false':'page');
 $('clubTab').setAttribute('aria-current',isClub?'page':'false');
 $('clubRoom').hidden=!isClub;
 $('pausedLight').hidden=!(isClub&&started&&!game.finished);
 $('notice').className='';$('comment').className='';
}
function enterClub(tab='roster',fromHistory=false){
 if(!game)return;
 const first=!inClub;
 if(first){
   if(training)leaveLab(true);
   cancelPeriod();
   resume=false;returnResult=false;
   if(panel)close();
   if(playing)run(false);
   cancelInput();destination(true);
   if(!fromHistory&&window.location&&window.location.hash!=='#team'){
     try{window.history.pushState({fastbreakTeam:true},'','#team')}catch{}
   }
 }
 clubTab=['roster','scout','season','practice','office'].includes(tab)?tab:'roster';
 if(clubTab==='scout'){filter=-1;prospect=''}
 if(clubTab==='roster'){reserveId='';whole=false;slotPinned=false}
 renderClub(true);if(!fromHistory)save();
}
function leaveClub(fromHistory=false,advance=false){
 if(!inClub)return;
 destination(false);
 if(!fromHistory&&window.location?.hash==='#team'){
   try{
     if(window.history.state?.fastbreakTeam)window.history.back();
     else window.history.replaceState(null,'',window.location.pathname+window.location.search)
   }catch{}
 }
 lastFrame=0;previousStep=0;view?.resize();
 if(game.sheet.timeout)open('timeout');
 else if(advance&&game.finished)nextGame();
 else if(!game.active)open('results');
 else buttons();
 save();
}
window.addEventListener('popstate',()=>{
 if(insert)leaveInsert();
 if(visual)leaveOutro(false);
 if(soundMenu.open)soundMenu.close();
 if(film)endFilm(true);
 if(window.location.hash==='#replay'){
   if(tape.recent.length>1)playFilm(true);
   else try{window.history.replaceState(null,'',window.location.pathname+window.location.search)}catch{}
   return
 }
 if(window.location.hash==='#cinema'){watch(true,true);return}
 if(watching)watch(false,true);
 if(window.location.hash==='#team'&&training&&sourceTab){leaveLab(true);return}
 if(window.location.hash==='#team'&&inClub)return;
 if(window.location.hash==='#team'){enterClub(clubTab,true);return}
 if(inClub)leaveClub(true);
 const id=linkedDrill();
 if(id){
   if(panel)close();
   if(training)labAction('rep',id);
   else {repId=id;enterLab(true)}
 }else if(training){
   leaveLab(true);
   if(!game.active)open('results')
 }
});
function renderClub(first=false,focus=''){
 const room=$('clubRoom'),body=$('clubBody');
 const y=room.scrollTop,marketY=body.querySelector('.recList')?.scrollTop||0,benchY=body.querySelector('.reserveBoard,.prList')?.scrollTop||0;
 const ctx={club,game,started,opp,quarter,time,recordNumber:career.number,tab:clubTab,action,price,ratings,portrait,filter,prospect,showSignature,
             slot:starterSlot,chosen:reserveId,undo:undoFive,whole};
 if(first)$('clubHead').innerHTML=clubHeader(ctx);
 body.innerHTML=clubContent(ctx);crests();
 room.scrollTop=first?0:y;
 const m=body.querySelector('.recList'),b=body.querySelector('.reserveBoard,.prList');
 if(m&&!first&&focus!=='filter')m.scrollTop=marketY;
 if(b&&!first)b.scrollTop=benchY;
 if(focus&&focus!=='filter'){
   const target=body.querySelector(focus);
   if(target&&(innerWidth<810||window.innerHeight<685)){
     target.scrollIntoView?.({block:'nearest',behavior:'smooth'});
   }
 }
}
function setFive(ids,message,remember=true){
 const previous=starters(club);
 if(previous.every((id,i)=>id===ids[i])){toast('이미 포지션별 최고 OVR 선발입니다');return}
 undoFive=remember?previous:null;club.lineup=ids.slice();
 // Match substitutions remain temporary. Only rebuild an unplayed tip-off.
 if(!started&&!game.finished&&!game.breakTime){
   const manual=game.manual,selected=game.selected;
   prepareStarters(club);
   setup();game.manual=manual;game.selected=selected;
   lastId=club.roster[0];cardKey='';buttons();updateScore()
 }
 reserveId='';whole=false;slotPinned=false;
 renderClub(true);save();toast(message+(started&&!game.finished?' · 다음 경기부터 적용':''))
}
function clubAction(a,id){
 if(a.startsWith('practice')||a.startsWith('office')){
   const trainingAction=a.startsWith('practice');
   const message=trainingAction?practiceAction(club,game,a,id):officeAction(club,game,a,id);
   applyPreparation();
   $('clubHead').innerHTML=clubHeader({club,game,started,action,price,recordNumber:career.number,tab:clubTab,opp,quarter,time});
   renderClub(false,['practicePick','practiceGroup'].includes(a)?'.prPlan':'');
   save();if(message)toast(message);return
 }
 const five=starters(club);
 switch(a){
  case 'court':leaveClub();return;
  case 'advance':leaveClub(false,true);return;
  case 'pickStarter':
   if(!positions[+id])return;
   starterSlot=+id;slotPinned=true;whole=false;break;
  case 'rotation':
   if(!Object.hasOwn(rotationModes,id))return;
   club.rotation=id;
   if(!started&&!game.finished)game.sheet.rotation=id;
   save();renderClub();toast(rotationModes[id][0]+(started&&!game.finished?' · 다음 경기부터 적용':' 적용'));return;
  case 'priority':
   if(!club.roster.includes(id)||five.includes(id))return;
   club.priority=[id,...(club.priority||[]).filter(k=>k!==id)];
   if(!started&&!game.finished)register(game,club,visitors(club),opp,false);
   save();renderClub();toast(db[id].name+(started?' 다음 경기':' 이번 경기')+' 명단 등록');return;
  case 'pickReserve':
   if(!club.roster.includes(id)||five.includes(id))return;
   if(!slotPinned)starterSlot=db[id].pos;
   reserveId=reserveId===id?'':id;whole=false;break;
  case 'avgFive':whole=!whole;reserveId='';break;
  case 'confirmFive':
   if(!club.roster.includes(reserveId)||five.includes(reserveId))return;
   five[starterSlot]=reserveId;
   setFive(five,db[reserveId].name+' 선발 등록');return;
  case 'autoFive':
   setFive(bestFive(club),'포지션별 최고 OVR 선발 적용');return;
  case 'revertFive':
   if(undoFive)setFive(undoFive,'이전 선발 복원',false);
   return;
  case 'filter':filter=+id;prospect='';break;
  case 'prospect':prospect=id;break;
  case 'sign':{
   if(game.sheet.locked&&!game.finished){toast('경기 종료 후 영입할 수 있습니다');return}
   const d=db[id];if(!d?.cost||club.roster.includes(id)||recruitPrice(club,d)>club.cash)return;
   const cost=recruitPrice(club,d);club.cash-=cost;club.roster.push(id);recordRecruit(club,d,cost);
   club.priority=[id,...(club.priority||[]).filter(k=>k!==id)];
   if(!started&&!game.finished)register(game,club,visitors(club),opp,false);
   starterSlot=d.pos;slotPinned=false;reserveId=id;whole=false;clubTab='roster';
   renderClub(true,'.clubCompare');save();
   toast(d.name+' 영입 완료 · '+(game.finished?'다음 경기부터 출전 가능':'경기 명단 등록'));return
  }
  default:return
 }
 renderClub(false,a==='prospect'?'.recDetail':a==='filter'?'filter':reserveId?'.clubCompare':'');
}
