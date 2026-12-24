import {franchises,teamFive,positions,tactics,selectClub} from './league.js';
import {crest,icon} from './marks.js';
import {drawCrest} from './insignia.js';
import {openPreferences} from './preferences.js?fb=8.0';
import {records,emptySlot,erase,openCareer,ChangedRecord} from './careers.js';

const $=k=>document.getElementById(k),panel=$('instructions');
const manage=$('savesPanel'),promptBox=$('savePrompt'),choices=$('clubChoices');
let choice=0,entering=false,offer=null,timer,slots=[],recent=null,target=null;
function report(text,ms=3500){
 const display=$('launchStatus');display.textContent=text;display.hidden=false;
 clearTimeout(timer);if(ms)timer=setTimeout(()=>display.hidden=true,ms)
}
function savedLabel(slot){
 const s=slot.info;
 if(!s)return '기록을 읽을 수 없음';
 return '시즌 '+s.season+'  ·  '+(s.quarter?s.quarter+'Q 진행 중':s.round+'경기 완료')
}
function drawLogos(root){
 for(const el of root.querySelectorAll('canvas'))drawCrest(el.getContext('2d'),84,84,164,0)
}
function refresh(){
 try{slots=records(localStorage)}
 catch{report('기록을 읽을 수 없습니다. 브라우저의 사이트 저장 권한을 확인하세요.',0);return false}
 recent=slots.find(s=>s.info);
 const btn=$('resumeClub');
 btn.hidden=!recent;
 $('selectClub').classList.toggle('another',!!recent);
 if(recent){
   btn.textContent=franchises[recent.team].short+' 이어하기';
   const label=document.createElement('small');
   label.textContent='기록 '+recent.number+' · 시즌 '+recent.info.season;
   btn.append(label);btn.insertAdjacentHTML('beforeend',icon('play',17));
   btn.title=savedLabel(recent)
 }
 if(manage.open)renderSaves();
 if(!$('chooseView').hidden)pick(choice);
 return true
}
function saveCard(slot){
 const team=franchises[slot.team],s=slot.info,card=document.createElement('div');
 card.className='saveCard';card.style.setProperty('--club-tone',team.color);
 card.innerHTML=crest(slot.team,48)+'<div><b>'+team.name+' <em>기록 '+slot.number+'</em></b><span></span><small></small></div>';
 card.querySelector('span').textContent=savedLabel(slot);
 if(s){
   const stamp=s.savedAt?new Date(s.savedAt).toLocaleString('ko-KR',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):'';
   card.querySelector('small').textContent='선수 '+s.players+'명 · 예산 '+Number(s.cash).toLocaleString('ko-KR')+(stamp?' · '+stamp:'')
 }
 drawLogos(card);return card
}
function renderSaves(){
 const root=$('saveRows');root.replaceChildren();
 if(!slots.length){
   const blank=document.createElement('p');
   blank.textContent='아직 저장된 기록이 없습니다.';root.append(blank)
 }
 for(const slot of slots){
   const row=document.createElement('section'),actions=document.createElement('div');
   actions.className='saveTools';
   function add(name,handler,id){
     const btn=document.createElement('button');
     btn.textContent=name;btn.className=id;btn.onclick=handler;actions.append(btn)
   }
   if(slot.info)add('이어하기',()=>start(slot),'loadCareer');
   add('초기화',()=>ask(slot,'reset'),'resetCareer');
   add('삭제',()=>ask(slot,'delete'),'eraseCareer');
   row.append(saveCard(slot),actions);root.append(row)
 }
}
function ask(slot,mode){
 target=slot;
 const choosing=mode==='choose',reset=mode==='reset';
 $('promptTitle').textContent=choosing?'같은 구단으로 새 게임':reset?'이 기록을 초기화할까요?':'이 기록을 삭제할까요?';
 $('saveTarget').replaceChildren(saveCard(slot));
 $('promptText').textContent=choosing?
   '기존 기록을 유지하면 기록 '+emptySlot(slots,slot.team).number+'에서 시즌 1을 시작합니다. 저장 데이터 관리에서 원하는 기록을 이어갈 수 있습니다.':
   (reset?'이 기록의 선수단, 훈련, 예산과 경기 결과를 지우고 시즌 1부터 시작합니다.':'선택한 기록의 구단과 경기 데이터가 모두 삭제됩니다.')+' 되돌릴 수 없습니다. 다른 기록은 유지됩니다.';
 $('keepSave').hidden=$('resetSave').hidden=!choosing;
 $('confirmReset').hidden=!reset;
 $('confirmDelete').hidden=mode!=='delete';
 promptBox.classList.toggle('confirming',!choosing);
 if(!promptBox.open)promptBox.showModal();
 (choosing?$('keepSave'):$('cancelSave')).focus({preventScroll:true})
}
function closeDialogs(){
 if(promptBox.open)promptBox.close();
 if(manage.open)manage.close()
}
$('manageSaves').onclick=()=>{
 if(!refresh())return;
 manage.querySelector('.saveHint').textContent='이 브라우저에 저장된 기록입니다. 구단과 번호로 구분해 이어갈 수 있습니다.';
 renderSaves();manage.showModal();$('saveRows').scrollTop=0
};
$('closeSaves').onclick=()=>manage.close();
$('cancelSave').onclick=$('closePrompt').onclick=()=>promptBox.close();
$('resetSave').onclick=()=>ask(target,'reset');
$('confirmReset').onclick=()=>start(target,true);
$('keepSave').onclick=()=>start(emptySlot(slots,target.team));
$('confirmDelete').onclick=()=>{
 try{
   erase(localStorage,target);
   promptBox.close();refresh();
   manage.querySelector('.saveHint').textContent=franchises[target.team].name+' 기록 '+target.number+' 삭제 완료'
 }catch(e){closeDialogs();refresh();report(failure(e))}
};
$('openPreferences').onclick=openPreferences;
document.addEventListener('click',async e=>{
 const button=e.target.closest('[data-showcase]');
 if(!button||button.disabled||entering&&button.id==='showFaces')return;
 button.setAttribute('aria-busy','true');
 try{
   const {openShowcase}=await import('./showcase.js');
   if(button.isConnected&&button.getClientRects().length)openShowcase(+button.dataset.showcase);
 }catch{
   if(button.id==='showFaces')report('선수 화면을 열 수 없습니다. 연결 후 다시 시도해 주세요.');
   else {const label=button.innerHTML;button.textContent='다시 시도';setTimeout(()=>button.innerHTML=label,2400)}
 }finally{button.removeAttribute('aria-busy')}
});
$('resumeClub').onclick=()=>{if(recent)start(recent)};
choices.innerHTML=franchises.map(t=>'<button data-club="'+t.key+'" style="--team:'+t.color+'">'+
 '<i class="checkMark">'+icon('check',16)+'</i>'+crest(t.key,85)+'<b>'+t.name+'</b><small>'+t.city+' '+t.nick+'</small>'+
 '<span>'+tactics.offense[t.style][0]+'</span></button>').join('');
drawLogos(choices);
function pick(key){
 choice=key;const t=franchises[key];
 $('chooseView').style.setProperty('--team',t.color);
 for(const b of choices.children)b.setAttribute('aria-pressed',String(+b.dataset.club===key));
 const five=teamFive(key);
 const star=five.reduce((p,a)=>a.ovr>p.ovr?a:p);
 $('clubDossier').innerHTML='<div class="identity"><b>'+tactics.offense[t.style][0]+' <i>/</i> '+tactics.defense[t.def][0]+'</b>'+
 '<p>'+t.hint+'</p></div><div class="scoutFive">'+five.map((p,i)=>
 '<div><small>'+positions[i]+'</small><strong>'+p.name+'</strong><em class="'+(p.id===star.id?'best':'')+'">'+p.ovr+'</em></div>').join('')+'</div>';
 const count=slots.filter(s=>s.team===key).length;
 $('slotStatus').textContent=count?'기존 기록 '+count+'개 · 유지 또는 초기화 선택':'시즌 1  ·  선수 9명  ·  구단 예산 6,500';
 $('takeClub').firstChild.textContent=count?'새 게임 시작 ':'팀 빌딩으로 '
}
function changeScreen(active,track=false){
 $('lobby').classList.toggle('choosing',active);
 $('titleView').hidden=active;$('chooseView').hidden=!active;
 if(active){pick(choice);$('chooseView').scrollTop=0}
 if(track)history.pushState({selectTeam:true},'','#clubs')
}
choices.onclick=e=>{const b=e.target.closest('[data-club]');if(b&&!entering)pick(+b.dataset.club)};
$('selectClub').onclick=$('fromSaves').onclick=()=>{
 closeDialogs();if(refresh())changeScreen(true,true)
};
$('takeClub').onclick=()=>{
 if(!refresh())return;
 const slot=slots.find(s=>s.team===choice);
 if(slot)ask(slot,'choose');else start(emptySlot(slots,choice))
};
$('toTitle').onclick=()=>{if(history.state?.selectTeam)history.back();else changeScreen(false)};
window.addEventListener('popstate',()=>{if(!entering)changeScreen(location.hash==='#clubs')});
window.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!entering&&!document.querySelector('dialog[open]')&&!$('chooseView').hidden)$('toTitle').click()
});
window.addEventListener('storage',e=>{if(!entering&&(!e.key||e.key.startsWith('fastbreak.')))refresh()});
window.addEventListener('pageshow',e=>{if(!entering&&e.persisted)refresh()});
refresh();choice=recent?.team??0;
if(location.hash==='#clubs')changeScreen(true);
if(location.hash==='#players'){
 history.replaceState(history.state,'',location.pathname+location.search);
 $('showFaces').click();
}
function failure(e){
 return e instanceof ChangedRecord?'다른 탭에서 기록이 바뀌었습니다. 다시 선택해 주세요.':
   e.name==='QuotaExceededError'?'저장 공간이 부족합니다. 기존 기록은 유지됩니다.':
   e.name==='SecurityError'?'이 브라우저에서 저장을 허용해 주세요.':'기록을 불러오지 못했습니다.'
}
async function start(slot,restart=false){
 if(entering)return;
 closeDialogs();
 try{openCareer(localStorage,slot,restart)}
 catch(e){refresh();report(failure(e));return}
 entering=true;$('lobby').setAttribute('aria-busy','true');report('선수단을 준비하고 있습니다',0);
 try{
   selectClub(slot.team);
   const {boot}=await import('./app.js?fb=8.0');
   $('app').hidden=false;
   document.documentElement.style.setProperty('--team-color',franchises[slot.team].color);
   await boot();
   $('lobby').hidden=true;$('app').inert=false;
   document.title='FASTBREAK 3D · '+franchises[slot.team].name+' · 기록 '+slot.number
 }catch(e){
   console.error(e);$('app').hidden=true;
   $('launchStatus').textContent=failure(e)+' ';
   const retry=document.createElement('button');retry.textContent='시작 화면으로';
   retry.onclick=()=>location.replace(location.pathname);$('launchStatus').append(retry);
   retry.focus()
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
// Refresh only the inactive title on a later upgrade. Never interrupt a
// match, a save confirmation or a settings dialog.
if('serviceWorker' in navigator&&location.protocol==='https:'){
 const sw=navigator.serviceWorker;
 const previous=sw.controller;
 sw.addEventListener('controllerchange',()=>{
   if(!previous||!sw.controller||entering)return;
   if(!$('titleView').hidden&&!document.querySelector('dialog[open]'))location.reload();
   else report('새 버전이 준비됐습니다. 메뉴에서 다시 열어 주세요.')
 });
 sw.register('./sw.js',{scope:'./',updateViaCache:'none'}).then(reg=>{
   let checked=Date.now();
   document.addEventListener('visibilitychange',()=>{
     if(document.hidden||entering||Date.now()-checked<60000)return;
     checked=Date.now();reg.update().catch(()=>{})
   })
 }).catch(()=>{})
}
