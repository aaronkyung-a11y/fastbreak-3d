import * as T from './three.module.js';
import {softwareSkin} from './software.js';
import {makeAthletes} from './players.js';
import {teamFive,positions,attributes,franchises} from './league.js';
import {drawCrest} from './insignia.js';
import {icon} from './marks.js';

const lineup=teamFive(0);
const artwork=data=>'./faces/'+data.surname.toLowerCase()+'.webp';
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
const paths={
  spin:'M5 9c-2 1-3 2-3 3.5C2 15 6.5 17 12 17s10-2 10-4.5c0-2.2-3.1-4-7.8-4.4M16 5l-3 3 3 3',
  minus:'M5 12h14',plus:'M5 12h14m-7-7v14',
  reset:'M4 5v5h5M4.5 10A8 8 0 1 1 5 16'
};
function control(key,label){
  return `<button type="button" data-tool="${key}" aria-label="${label}" title="${label}">
    <svg width="21" height="21" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[key]}"/></svg>
    ${key==='spin'?'<b>'+label+'</b>':''}</button>`;
}

function panel(){
  const dlg=document.createElement('dialog');
  dlg.className='fbShow';
  dlg.setAttribute('aria-label','서울 팔콘스 선수 프로필');
  dlg.innerHTML=`
    <button type="button" class="fsClose" aria-label="닫기" autofocus>${icon('cross',22)}</button>
    <div class="fsStage">
      <div class="fsDigits" aria-hidden="true"></div>
      <div class="fsFloor" aria-hidden="true"></div>
      <div class="fsStill" hidden><img alt=""></div>
      <canvas class="fsModel" role="img" tabindex="0" aria-describedby="fsHelp"></canvas>
      <div class="fsClub"><canvas width="128" height="128" aria-hidden="true"></canvas>SEOUL FALCONS</div>
      <button type="button" class="fsCelebrate" data-tool="celebrate" title="득점 세리머니 재생">
        <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M3 2v12l11-6z"/></svg>세리머니
      </button>
      <div class="fsActions">
        <span id="fsHelp">드래그로 회전 · 휠 또는 두 손가락으로 확대</span>
        <div class="fsTools" role="group" aria-label="3D 시점">
          <button type="button" class="fsFrame" data-tool="frame">전신 보기</button>
          ${control('spin','자동 회전')}${control('minus','축소')}${control('plus','확대')}${control('reset','시점 초기화')}
        </div>
      </div>
    </div>
    <div class="fsPanel">
      <div class="fsHeading">
        <span>3D 모델</span>
        <button type="button" class="fsCompare" aria-pressed="false" title="같은 각도에서 코트용 모델과 비교">코트 모델</button>
        <button type="button" class="fsMode">원화 보기</button>
      </div>
      <div class="fsProfile" aria-live="polite" aria-atomic="true"></div>
      <div class="fsStats"></div>
      <div class="fsPicks" role="group" aria-label="선수 선택">
      ${lineup.map((p,i)=>`<button type="button" data-index="${i}"><span class="fsPortrait" style="${portrait(p)}"><img alt="" src="${artwork(p)}"></span>${p.name}</button>`).join('')}
      </div>
    </div>`;
  const logo=dlg.querySelector('.fsClub canvas');
  drawCrest(logo.getContext('2d'),64,64,118,0);
  return dlg;
}
function portrait(data){
  const index=Number(data.id.slice(1));
  return `background-position:${index%4*100/3}% ${Math.floor(index/4)*25}%`;
}
function cpuPreview(canvas){
  const ctx=canvas.getContext('2d');
  if(!ctx)throw Error('No canvas renderer');
  const draw=softwareSkin(ctx);
  let ratio=1,w=0,h=0;
  return {
    setPixelRatio(value){ratio=Math.min(1.65,value)},
    setSize(width,height){
      w=width;h=height;
      canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
      ctx.setTransform(ratio,0,0,ratio,0,0);
    },
    render(scene,camera){
      if(!w||!h)return;
      scene.updateMatrixWorld(true);
      const model=scene.children.find(c=>c.isSkinnedMesh);
      ctx.clearRect(0,0,w,h);
      draw.begin(camera,null,w,h,ratio);
      const paint=draw(model,camera,w,h,ratio,h);
      draw.flush();if(typeof paint==='function')paint();
    },
    dispose(){canvas.width=canvas.height=1},
    forceContextLoss(){}
  }
}
const wideZoom=.25;
// The renderer and its software counterpart both use a centred perspective.
// Leave room below the shoes for the toolbar without offsetting the projection.
export function frameShowcase(camera,target,head,unit,yaw,pitch,zoom,bar){
  const top=.042;
  const room=Math.max(.47,1-top-bar);
  const wide=Math.max(2.26/room,1.04/camera.aspect);
  const full=clamp((1/zoom-1)/(1/wideZoom-1),0,1);
  // On tall stages even a profile view must leave space behind the hair.
  const span=Math.max(.364,.263/camera.aspect,.626/zoom+(wide-.626/wideZoom)*full);
  const distance=span*unit/(2*Math.tan(camera.fov*Math.PI/360));
  const tilt=pitch*(1-.71*full);
  const bodyY=1.01+(top-bar)*wide*.5;
  // Track the animated head at portrait distance, then anchor the wide
  // camera to the floor so a breathing cycle never moves the feet.
  const faceY=head.y-Math.max(0,.395*span-.123)*unit;
  target.set(
    head.x*(1-full),
    faceY+(bodyY*unit-faceY)*full,
    head.z*(1-full)+.045*unit*full
  );
  camera.position.set(Math.sin(yaw)*Math.cos(tilt),Math.sin(tilt),Math.cos(yaw)*Math.cos(tilt))
    .multiplyScalar(distance).add(target);
  camera.lookAt(target);
  camera.updateMatrixWorld();
}

export function openShowcase(start=0){
  if(document.querySelector('dialog.fbShow[open]'))return;
  if(!document.querySelector('link[rel="stylesheet"][href*="showcase.css"]')){
    const css=document.createElement('link');
    css.rel='stylesheet';
    css.href=new URL('./showcase.css',import.meta.url).href;
    document.head.append(css);
  }
  const dlg=panel(), find=s=>dlg.querySelector(s);
  const canvas=find('.fsModel'), still=find('.fsStill'), stage=find('.fsStage');
  const picture=find('.fsStill img'),mode=find('.fsMode'),label=find('.fsHeading span');
  for(const img of dlg.querySelectorAll('.fsPortrait img')){
    img.onerror=()=>img.hidden=true;
  }
  const spin=find('[data-tool="spin"]'),compare=find('.fsCompare');
  const celebrate=find('.fsCelebrate');
  const framing=find('.fsFrame'),tools=find('.fsTools'),actions=find('.fsActions');
  const reduceMotion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  let court=false,bar=.14;
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(27,1,.04,18);
  const head=new T.Vector3(), target=new T.Vector3();
  const fill=new T.HemisphereLight(0xfff9f5,0xbab7d0,1.76);
  const key=new T.DirectionalLight(0xffeddb,2.1),rim=new T.DirectionalLight(0x9aceff,2.3);
  rim.position.set(3,3,-3);
  scene.add(fill,key,rim);

  const ball={x:0,y:1.6,z:3,owner:-1,practiceHidden:true};
  let renderer,athletes,frame=0,now=0,last=0,actor,subject,high=false;
  let angle=0,yaw=0,tilt=0,pitch=0,scale=1,zoom=1,rotating=false,disposed=false;
  const pointers=new Map();
  function auto(enabled){
    rotating=enabled;
    spin.setAttribute('aria-pressed',String(enabled));
  }
  function setZoom(value){
    zoom=clamp(value,wideZoom,1.8);
    const wide=zoom<=.32;
    if(wide!==stage.classList.contains('fsWide')){
      stage.classList.toggle('fsWide',wide);
      framing.textContent=wide?'얼굴 보기':'전신 보기';
    }
    if(reduceMotion)scale=zoom;
  }
  function reset(){
    auto(false);
    yaw=-.47;
    pitch=.035;
    setZoom(1);
    if(reduceMotion){angle=yaw;tilt=pitch}
    pointers.clear();
  }
  function identify(){
    compare.hidden=!still.hidden;
    label.textContent=still.hidden?(court?'코트 3D':high?'정밀 3D':'기본 3D'):
      (picture.hidden?'선수 프로필':'선수 원화');
  }
  picture.onerror=()=>{picture.hidden=true;identify()};
  function showArt(active){
    canvas.hidden=actions.hidden=celebrate.hidden=active;
    still.hidden=!active;
    stage.classList.toggle('fsArt',active);
    mode.textContent=active?'3D 보기':'원화 보기';
    identify();
    if(active)cancelAnimationFrame(frame);
    else if(!disposed){
      last=0;resize();
      frame=requestAnimationFrame(render);
    }
  }
  function choose(index){
    const data=Number.isInteger(index)&&lineup[index]||lineup[0];
    // Preserve orbit and framing across roster changes for a like-for-like view.
    if(!actor){
      reset();
      angle=yaw;tilt=pitch;scale=zoom;
    }
    actor={team:0,slot:data.pos,data,showcase:true,x:0,z:0,vx:0,vz:0,fx:0,fz:1,
      energy:100,action:'idle',anim:0,duration:0,jump:0,beat:.27,hand:1};
    subject=[actor];
    celebrate.disabled=false;
    find('.fsDigits').textContent=String(data.no).padStart(2,'0');
    find('.fsProfile').innerHTML=`
      <div><div class="fsName">${data.name}</div>
        <div class="fsMeta"><b>#${data.no}</b> · ${positions[data.pos]} · ${data.height} cm</div>
      </div>
      <div class="fsOvr"><b>${data.ovr}</b>OVR</div>`;
    find('.fsStats').innerHTML=Object.entries(attributes).map(([id,title])=>
      `<div><span>${title}</span><i><i style="width:${data[id]}%"></i></i><b>${data[id]}</b></div>`).join('');
    dlg.querySelectorAll('[data-index]').forEach(b=>b.setAttribute('aria-pressed',String(lineup[b.dataset.index]===data)));
    still.style.cssText=portrait(data);
    picture.hidden=false;
    picture.alt=data.name+' 얼굴 원화';
    picture.src=artwork(data);
    high=false;
    identify();
    canvas.setAttribute('aria-label',franchises[0].name+' '+data.name+' 3D 모델');
  }
  function resize(){
    if(!renderer||disposed)return;
    const w=stage.clientWidth,h=stage.clientHeight;
    if(!w||!h)return;
    if(!actions.hidden){
      const edge=actions.offsetTop+tools.offsetTop;
      bar=clamp((h-edge)/h+.026,.09,.43);
      stage.style.setProperty('--shoe-edge',(bar+.045)*100+'%');
    }
    camera.aspect=w/h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio,2,Math.sqrt(1900000/(w*h))));
    renderer.setSize(w,h,false);
  }
  function shutdown(){
    if(disposed)return;
    disposed=true;
    cancelAnimationFrame(frame);
    observer.disconnect();
    canvas.removeEventListener('webglcontextlost',fallback);
    try{athletes?.dispose?.()}
    finally{
      scene.clear();
      renderer?.dispose();
      renderer?.forceContextLoss();
    }
  }
  function fallback(){
    showArt(true);
    mode.hidden=true;
    shutdown();
  }
  function render(ms){
    if(disposed||!dlg.open||!still.hidden)return;
    try{
      const dt=last?clamp((ms-last)/1000,0,.075):1/60;
      last=ms;now+=dt;
      const ease=1-Math.exp(-dt*18);
      if(rotating)yaw+=dt*.49;
      angle+=(yaw-angle)*ease;
      tilt+=(pitch-tilt)*ease;
      // Move in log space so a single tap glides through the entire range.
      scale*=Math.pow(zoom/scale,1-Math.exp(-dt*10));
      if(Math.abs(zoom-scale)<.0003)scale=zoom;
      key.position.set(-3.4+.78*Math.sin(now*.59),4,4);
      // A hidden fixation point keeps the eyes active without a ball in frame.
      ball.x=-.73+.32*Math.sin(now*.75);
      ball.y=1.46+.041*Math.sin(now*.88);
      if(actor.reaction){
        const t=(now-actor.reaction.at)/actor.reaction.life;
        const smooth=x=>(x=clamp(x,0,1),x*x*(3-2*x));
        actor.scorerReaction=smooth(t/.21)*(1-smooth((t-.52)/.44));
        ball.x+=actor.scorerReaction*(actor.slot%2?1.56:-.98);
        ball.y+=actor.scorerReaction*.37;
        if(t>=1){actor.reaction=null;celebrate.disabled=false}
      }
      athletes.update(subject,ball,dt,now,false);
      athletes.headAt(0,head);
      frameShowcase(camera,target,head,actor.data.height/200,angle,tilt,scale,bar);
      const detailed=athletes.detail(camera,true,false,court)>0;
      if(detailed!==high){high=detailed;identify()}
      renderer.render(scene,camera);
      frame=requestAnimationFrame(render);
    }catch(err){console.warn('선수 사진으로 전환합니다.',err);fallback()}
  }
  const observer=new ResizeObserver(resize);
  function magnify(ratio){setZoom(zoom*ratio)}
  function distance(){
    const [a,b]=pointers.values();
    return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y));
  }
  canvas.onpointerdown=e=>{
    if(e.button||pointers.size>=2)return;
    auto(false);
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  };
  canvas.onpointermove=e=>{
    const p=pointers.get(e.pointerId);
    if(!p)return;
    const dx=e.clientX-p.x,dy=e.clientY-p.y;
    if(pointers.size===2){
      const before=distance();
      p.x=e.clientX;p.y=e.clientY;
      magnify(distance()/before);
    }else{
      p.x=e.clientX;p.y=e.clientY;
      yaw-=dx*4.5/canvas.clientWidth;
      pitch=clamp(pitch+dy*2/canvas.clientHeight,-.34,.44);
    }
  };
  canvas.onlostpointercapture=e=>pointers.delete(e.pointerId);
  canvas.onwheel=e=>{e.preventDefault();magnify(Math.exp(-clamp(e.deltaY,-150,150)*.0018))};
  dlg.onkeydown=e=>{
    e.stopPropagation();
    if(disposed||!still.hidden||e.ctrlKey||e.metaKey||e.altKey)return;
    switch(e.key){
      case 'ArrowLeft': auto(false); yaw-=.18;break;
      case 'ArrowRight':auto(false); yaw+=.18;break;
      case '+': case '=':magnify(1.2);break;
      case '-':magnify(1/1.2);break;
      case 'Home':reset();break;
      default:return;
    }
    e.preventDefault();
  };
  dlg.onkeyup=e=>e.stopPropagation();
  dlg.onclick=e=>{
    const button=e.target.closest('button');
    if(!button){
      if(e.target===dlg)dlg.close();
      return;
    }
    if(button.matches('.fsClose'))dlg.close();
    else if(button===mode)showArt(still.hidden);
    else if(button===compare){
      court=!court;
      compare.setAttribute('aria-pressed',String(court));
      compare.textContent=court?'정밀 모델':'코트 모델';
      identify();
    }
    else if(button.dataset.index!=null)choose(+button.dataset.index);
    else switch(button.dataset.tool){
      case 'celebrate':
        auto(false);
        actor.reaction={kind:actor.slot>2?'chest':'pump',at:now,life:1.34};
        celebrate.disabled=true;
        break;
      case 'frame':setZoom(zoom<=.32?1:wideZoom);break;
      case 'spin':auto(!rotating);break;
      case 'minus':magnify(1/1.2);break;
      case 'plus':magnify(1.2);break;
      case 'reset':reset();break;
    }
  };
  dlg.onclose=()=>{dlg.remove();shutdown()};
  choose(start);
  document.body.append(dlg);
  dlg.showModal();
  try{
    const gl=canvas.getContext('webgl2',{alpha:true,antialias:true});
    canvas.addEventListener('webglcontextlost',fallback);
    renderer=gl?new T.WebGLRenderer({canvas,context:gl,alpha:true,antialias:true}):cpuPreview(canvas);
    athletes=makeAthletes(scene);
    observer.observe(stage);
    resize();
    frame=requestAnimationFrame(render);
  }catch(err){console.warn('선수 사진으로 전환합니다.',err);fallback()}
}
