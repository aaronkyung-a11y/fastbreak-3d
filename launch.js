import {franchises,teamFive,db,positions,tactics,slotKey,selectClub} from './league.js';
import {crest,icon} from './marks.js';
import {drawCrest} from './insignia.js';

const $=k=>document.getElementById(k),last='fastbreak.lastClub',panel=$('instructions');
let choice=0,entering=false,offer=null,timer;
const saveFor=key=>{
 try{
   const data=JSON.parse(localStorage.getItem(slotKey(key)));
   if(data?.club?.roster?.length>=5&&(data.club.team??0)===key)return data;
 }catch{}
};
const slots=franchises.map(t=>saveFor(t.key));
try{choice=Number(localStorage.getItem(last))}catch{}
if(!slots[choice])choice=Math.max(0,slots.findIndex(Boolean));
const recent=choice;
function report(text,ms=3500){
 const display=$('launchStatus');display.textContent=text;display.hidden=false;
 clearTimeout(timer);if(ms)timer=setTimeout(()=>display.hidden=true,ms)
}
function savedLabel(s){
 return '시즌 '+s.club.season+'  ·  '+(s.started&&!s.game?.finished?s.game.quarter+'Q 진행 중':s.club.round+'경기 완료')
}
if(slots[recent]){
 const button=$('resumeClub');
 button.hidden=false;button.textContent=franchises[recent].short+' 이어하기';
 button.insertAdjacentHTML('beforeend',icon('play',19));
 button.title=savedLabel(slots[recent]);
 $('selectClub').classList.add('another');
 button.onclick=()=>start(recent)
}
const choices=$('clubChoices');
choices.innerHTML=franchises.map(t=>'<button data-club="'+t.key+'" style="--team:'+t.color+'">'+
 '<i class="checkMark">'+icon('check',16)+'</i>'+crest(t.key,85)+'<b>'+t.name+'</b><small>'+t.city+' '+t.nick+'</small>'+
 '<span>'+tactics.offense[t.style][0]+'</span></button>').join('');
for(const el of choices.querySelectorAll('canvas'))drawCrest(el.getContext('2d'),84,84,164,0);
function pick(key){
 choice=key;const t=franchises[key],s=slots[key];
 $('chooseView').style.setProperty('--team',t.color);
 for(const b of choices.children)b.setAttribute('aria-pressed',String(+b.dataset.club===key));
 selectClub(key);
 const five=teamFive(key);
 const team=s?.club||t;
 const lineup=s?.club.lineup||s?.club.roster;
 const squad=lineup?.slice(0,5).map(id=>db[id])||five;
 const star=five.reduce((p,a)=>a.ovr>p.ovr?a:p);
 $('clubDossier').innerHTML='<div class="identity"><b>'+tactics.offense[team.offense||t.style][0]+' <i>/</i> '+tactics.defense[team.defense||t.def][0]+'</b>'+
 '<p>'+(s?'저장된 선수단과 전술을 이어서 운영합니다.':t.hint)+'</p></div><div class="scoutFive">'+squad.map((p,i)=>
 '<div><small>'+positions[i]+'</small><strong>'+(p?.name||'선발')+'</strong><em class="'+(p?.id===star.id?'best':'')+'">'+(p?.ovr||'—')+'</em></div>').join('')+'</div>';
 $('slotStatus').textContent=s?savedLabel(s):'시즌 1  ·  선수 9명  ·  구단 예산 6,500';
}
function changeScreen(active,track=false){
 $('lobby').classList.toggle('choosing',active);
 $('titleView').hidden=active;$('chooseView').hidden=!active;
 if(active){pick(choice);$('chooseView').scrollTop=0}
 if(track)history.pushState({selectTeam:true},'','#clubs')
}
choices.onclick=e=>{const b=e.target.closest('[data-club]');if(b&&!entering)pick(+b.dataset.club)};
$('selectClub').onclick=()=>changeScreen(true,true);
$('takeClub').onclick=()=>start(choice);
$('toTitle').onclick=()=>{if(history.state?.selectTeam)history.back();else changeScreen(false)};
window.addEventListener('popstate',()=>{if(!entering)changeScreen(location.hash==='#clubs')});
window.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!entering&&!panel.open&&!$('chooseView').hidden)$('toTitle').click()
});
if(location.hash==='#clubs')changeScreen(true);
async function start(key){
 if(entering)return;
 entering=true;$('lobby').setAttribute('aria-busy','true');report('선수단을 준비하고 있습니다',0);
 try{
   selectClub(key);
   const {boot}=await import('./app.js');
   $('app').hidden=false;
   document.documentElement.style.setProperty('--team-color',franchises[key].color);
   await boot();
   try{localStorage.setItem(last,key)}catch{}
   $('lobby').hidden=true;$('app').inert=false;
   document.title='FASTBREAK 3D · '+franchises[key].name
 }catch(e){
   console.error(e);$('lobby').removeAttribute('aria-busy');
   $('launchStatus').innerHTML='경기를 불러오지 못했습니다. <button>다시 시도</button>';
   $('launchStatus').querySelector('button').onclick=()=>location.reload()
 }
}
function help(title,message,url){
 panel.querySelector('h2').textContent=title;panel.querySelector('p').textContent=message;
 $('copyArea').hidden=!url;panel.querySelector('input').value=url||'';
 $('copyGame').textContent='링크 복사';panel.showModal()
}
$('dismissHelp').onclick=()=>panel.close();
panel.onclick=e=>{if(e.target===panel)panel.close()};
const installed=()=>navigator.standalone||['standalone','fullscreen','minimal-ui'].some(x=>matchMedia('(display-mode: '+x+')').matches);
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();offer=e});
window.addEventListener('appinstalled',()=>{offer=null;report('설치되었습니다. 홈 화면에서 FASTBREAK를 열어 보세요.')});
$('installApp').onclick=async()=>{
 if(installed()){report('지금 앱 모드로 실행 중입니다.');return}
 if(offer){
   const event=offer;offer=null;
   try{await event.prompt();const result=await event.userChoice;if(result.outcome==='accepted')report('설치 중입니다.');return}catch{}
 }
 const agent=navigator.userAgent,apple=/iPhone|iPad|iPod/.test(agent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1;
 help('앱으로 설치',apple?'Safari에서 이 게임을 열고 공유 버튼을 누른 뒤 ‘홈 화면에 추가’를 선택하세요.':
  /Android/.test(agent)?'Chrome에서 이 게임을 열고 오른쪽 위 ⋮ 메뉴에서 ‘홈 화면에 추가’ 또는 ‘앱 설치’를 선택하세요. 앱 안에서 링크를 열었다면 먼저 Chrome으로 여세요.':
  'Chrome 또는 Edge에서 주소창 오른쪽의 설치 아이콘이나 브라우저 메뉴에서 앱 설치를 선택하세요. 설치 항목이 보이지 않으면 일반 브라우저 창에서 다시 여세요.')
};
// Share a clean public game URL. No career identifiers, query or replay hash.
const gameLink=new URL('./',location.href).href;
$('invite').onclick=async()=>{
 if(navigator.share)try{
   await navigator.share({title:'FASTBREAK 3D',text:'나만의 구단을 꾸리고 코트에서 만나요!',url:gameLink});return
 }catch(e){if(e.name==='AbortError')return}
 help('친구 공유','친구에게 아래 게임 주소를 보내세요. 구단과 경기 기록은 각 기기에 따로 저장됩니다.',gameLink)
};
$('copyGame').onclick=async()=>{
 const field=panel.querySelector('input');
 try{await navigator.clipboard.writeText(field.value);$('copyGame').textContent='복사 완료'}
 catch{field.focus();field.select();panel.querySelector('p').textContent='선택된 주소를 길게 누르거나 복사 단축키로 복사하세요.'}
};
if('serviceWorker' in navigator&&location.protocol==='https:')
 navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'}).catch(()=>{});
