import {boothDefaults,readBoothSettings,writeBoothSettings} from './booth.js?fb=7.3.1';
import {icon} from './marks.js';

function toggle(name,title,note=''){
 return '<label><span>'+title+(note?'<small>'+note+'</small>':'')+
  '</span><input type="checkbox" role="switch" name="'+name+'"></label>'
}

export function openPreferences(){
 if(document.getElementById('preferences'))return;
 const dialog=document.createElement('dialog');
 dialog.id='preferences';
 dialog.setAttribute('aria-labelledby','preferencesTitle');
 dialog.innerHTML=`
  <div class="prefHead">
   <h2 id="preferencesTitle">환경설정</h2>
   <button aria-label="환경설정 닫기" class="prefClose">${icon('cross',22)}</button>
  </div>
  <div class="prefOptions">
   <section aria-label="음성 및 효과음">
    ${toggle('voice','한국어 음성 중계')}
    <label class="prefVolume"><span>중계 음량</span>
     <input type="range" name="volume" min="0" max="100" step="1" aria-label="중계 음량">
     <output></output>
    </label>
    ${toggle('fx','경기장 효과음')}
   </section>
   <section aria-label="해설 및 화면">
    ${toggle('analysis','해설위원 참여')}
    ${toggle('captions','중계 자막')}
    ${toggle('autoReplay','자동 리플레이','감독 · 관전 1배속')}
   </section>
  </div>
  <p role="status">이 기기의 모든 구단에 적용됩니다.</p>
  <div class="prefActions">
   <button class="prefReset">기본값으로</button>
   <button class="prefApply">적용</button>
  </div>`;
 const find=s=>dialog.querySelector(s);
 const inputs=dialog.querySelectorAll('input[role=switch]');
 const level=find('input[type=range]');
 level.oninput=()=>{
   const value=level.value+'%';
   find('output').value=value;
   level.setAttribute('aria-valuetext',value)
 };
 function render(cfg){
   for(const input of inputs)input.checked=cfg[input.name];
   level.value=Math.round(cfg.volume*100);
   level.oninput()
 }
 render(readBoothSettings());
 const apply=find('.prefApply');
 let temporary=false;
 function dirty(){
   temporary=false;
   apply.textContent='적용';
   find('p').textContent='이 기기의 모든 구단에 적용됩니다.'
 }
 dialog.addEventListener('input',dirty);
 find('.prefReset').onclick=()=>{render(boothDefaults);dirty()};
 find('.prefClose').onclick=()=>dialog.close();
 apply.onclick=()=>{
   if(temporary){dialog.close();return}
   const next={volume:Number(level.value)/100};
   for(const input of inputs)next[input.name]=input.checked;
   if(writeBoothSettings(next)){dialog.close();return}
   temporary=true;
   find('p').textContent='저장 공간을 사용할 수 없어 이 창에서만 적용됩니다.';
   apply.textContent='닫기'
 };
 dialog.onclose=()=>dialog.remove();
 document.body.append(dialog);
 dialog.showModal()
}
