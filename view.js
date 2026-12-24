import {edgeInk} from './director.js';
import {Broadcast,frameForm,focusAthlete} from './camera.js';
import * as T from './three.module.js';
import {makeArena} from './arena.js';
import {makeAthletes} from './players.js';
import {positions} from './league.js';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export async function makeView(){
 const canvas=document.querySelector('#court'), stage=document.querySelector('#stage'), labels=document.querySelector('#labels');
 let renderer,arena,athletes,ring,other,soft;
 const scene=new T.Scene(), camera=new T.PerspectiveCamera(32,1,.1,120);
 scene.background=new T.Color(0x0c1423);
 let gl=canvas.getContext('webgl2',{alpha:false,antialias:true,powerPreference:'high-performance'});
 const fans=new Image();fans.src='stands.png';
 await fans.decode().catch(()=>{});
 if(gl){
  renderer=new T.WebGLRenderer({canvas,context:gl,antialias:true});
  const dir=new T.DirectionalLight('#fff4e3',2.13);dir.position.set(-4,16,8);
  const fill=new T.HemisphereLight('#ffffff','#e6d2bb',2.0);
  scene.add(fill,dir);
  arena=makeArena(scene,fans);athletes=makeAthletes(scene);
  function makeRing(color,rad,thin){
   const o=new T.Group();
   for(const [a,b,c] of [[rad-.01,rad+thin+.016,0x352d2b],[rad,rad+thin,color]]){
    const m=new T.Mesh(new T.RingGeometry(a,b,64).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:c,side:T.DoubleSide}));m.position.y=c===color?.023:.018;o.add(m)
   }
   scene.add(o);return o
  }
  ring=makeRing(0xff5426,.5,.075);other=makeRing(0xfffbce,.45,.048);
  canvas.addEventListener('webglcontextrestored',()=>location.reload());
 }else{soft=(await import('./fallback.js')).makeFallback(canvas,fans)}
 const tags=Array.from({length:10},()=>{const s=document.createElement('div');s.className='tag';labels.append(s);return s});

 const lens=new Broadcast();
 let width=0,height=0,rx=1,rz=0,projection=[],force=true;
 let needSize=true,stillPose=false,quality=1,frameCost=0,samples=0,fast=0,lastDraw=0;
 // Adapt the pixel budget only after a persistent frame-time change.
 function observe(ms){
   if(ms<=0||document.hidden)return;
   // Slow software WebGL can miss the 180 ms threshold on every frame.
   // Count persistent load, but ignore a long interruption on tab return.
   if(ms>180){if(ms>1600)return;ms=renderer?115:lastDraw||90}
   frameCost+=ms;samples++;
   // Respond sooner to sustained very slow frames, even in a short drill.
   if(samples<(frameCost/samples>52?10:renderer?42:27))return;
   const mean=frameCost/samples;
   samples=0;frameCost=0;
   fast=mean<18?fast+1:0;
   const prev=quality;
   if(mean>26){quality=Math.max(renderer&&(mean>72||quality<.63)?.49:.63,quality-(mean>45?.22:.14))}
   else if(fast>=5){quality=Math.min(1,quality+.09);fast=0}
   if(prev!==quality)needSize=true;
 }
 const point=new T.Vector3();
 function project(p,add=0){
  point.set(p.x,add,p.z).project(camera);return [(point.x+1)*.5*width,(1-point.y)*.5*height];
 }
 function control(x,y){return {x:x*rx-y*rz,z:x*rz+y*rx}}
 function select(clientX,clientY){
  const r=stage.getBoundingClientRect();let best=Infinity,idx=-1;
  projection.slice(0,5).forEach(([x,y],i)=>{const d=Math.hypot(clientX-r.left-x,clientY-r.top-y);if(d<best&&d<Math.max(40,height*.09)){best=d;idx=i}});return idx
 }
 const resize=()=>{force=true;needSize=true};
 new ResizeObserver(()=>{needSize=true;force=true}).observe(stage);
 let deviceDPR=1;
 const littleBall=Array.from({length:9},()=>({x:0,y:0,z:0}));
 let tracking=false;
 const trail=document.createElement('canvas');trail.id='trail';stage.insertBefore(trail,labels);
 const ctx=trail.getContext('2d');
 function directions(g){
  if(!g.active||!['pass','live'].includes(g.phase))return;
  ctx.save();
  for(const p of g.players.slice(0,5)){
   const d=g.possession?-1:1,lead=g.players[g.ball.owner]||g.players[g.flight?.to];
   const [destX,destZ]=g.possession?g._guard(p,lead,false):g._attack(p,p.slot===g.ball.owner);
   let [x,y]=project(p),[ex,ey]=project({x:destX*d,z:destZ});
   let len=Math.hypot(ey-y,ex-x);
   const step=clamp(height/80,4,9);
   if(len<step*3)continue;
   const dx=(ex-x)/len,dy=(ey-y)/len;
   const active=g.ball.owner===p.slot;
   const col=d<0?'#52cbff':active?'#fff4de':'#ff4828';
   ctx.shadowColor='#071022';ctx.shadowBlur=2;
   ctx.strokeStyle=col;ctx.lineWidth=step*.33;ctx.setLineDash([step*.9,step*.75]);ctx.lineDashOffset=-g.time*19;
   ctx.beginPath();ctx.moveTo(x+dx*step*1.45,y+dy*step*1.45);
   ctx.lineTo(ex,ey);ctx.stroke();ctx.setLineDash([]);
   ctx.save();ctx.translate(ex,ey);ctx.rotate(Math.atan2(dy,dx));
   ctx.beginPath();ctx.moveTo(-step,-step*.56);ctx.lineTo(0,0);ctx.lineTo(-step,step*.56);ctx.stroke();ctx.restore();
  }
  ctx.restore();tracking=true
 }
 function streak(g) {
  if(tracking)ctx.clearRect(0,0,trail.width,trail.height);
  if(g.phase!=='shot'||g.flight?.blocked||g.flight?.time<.06){tracking=false;return}
  const f=g.flight;
  let prev=null;
  ctx.lineCap='round';
  for(let i=8;i>=0;i--) {
   const t=clamp((f.time-i*.019)/f.duration,0,1);
   const q=littleBall[i];
   q.x=f.x0+(f.x-f.x0)*t;q.z=f.z0+(f.z-f.z0)*t;
   q.y=f.y0+(f.y-f.y0)*t+4*t*(1-t)*f.lift;
   const a=project(q,q.y);
   if(prev&&i>0){
    ctx.beginPath();ctx.moveTo(...prev);ctx.lineTo(...a);
    ctx.strokeStyle='rgba(255,239,193,'+(.55-i*.062)+')';
    ctx.lineWidth=Math.max(.45,(9-i)*height*.00086);ctx.stroke();
   }
   prev=a;
  }
  tracking=true;
 }

 // Only a few sweat droplets catch the light at a hard stop. Keep their
 // launch position in court space as the sideline camera moves past them.
 const droplets=[],beats=new Float32Array(10);
 let lastFX=null,fxTime=0;
 function impact(g,kind){
   if(kind<4||g.orbit||lastFX!==g||g.time<fxTime){
     lastFX=g;droplets.length=0;beats.fill(0);
     if(kind<4||g.orbit)return;
   }
   fxTime=g.time;
   for(let i=0;i<g.players.length;i++){
     const p=g.players[i];
     if(p.practiceHidden)continue;
     const hard=p.impact||0,cut=p.cut||0;
     const intensity=Math.max(hard,cut*.64);
     const burst=intensity>.49&&beats[i]<=.49;
     beats[i]=intensity;
     if(!burst||droplets.length>=21||Math.hypot(p.x-g.ball.x,p.z-g.ball.z)>2.9)continue;
     const jolt=hard>.49,dx=jolt?-p.pushX:-p.fz,dz=jolt?-p.pushZ:p.fx;
     const head=p.jump+p.data.height*.0091-.19;
     for(let k=0;k<4;k++){
       const az=k*2.3+1.34*i;
       const vx=dx*(.86+.17*k)+Math.cos(az)*1.24,vz=dz*(.86+.17*k)+Math.sin(az)*1.24;
       droplets.push({x:p.x+.14*p.fx+.08*vx,y:head+.032*k,z:p.z+.14*p.fz+.08*vz,
         vx:vx+p.vx*.46,vz:vz+p.vz*.46,vy:.58+(k%3)*.54,t:g.time,life:.21+k*.042});
     }
   }
   if(!droplets.length)return;
   ctx.save();ctx.strokeStyle='#f6fdff';ctx.lineCap='round';
   for(let i=droplets.length-1;i>=0;i--){
     const q=droplets[i],t=g.time-q.t;
     if(t>=q.life){droplets.splice(i,1);continue}
     const x=q.x+q.vx*t,y=q.y+q.vy*t-4.9*t*t,z=q.z+q.vz*t;
     point.set(x,y,z).project(camera);
     if(Math.abs(point.z)>1||Math.abs(point.x)>1||Math.abs(point.y)>1)continue;
     const px=(point.x+1)*width*.5,py=(1-point.y)*height*.5;
     point.set(x+q.vx*.009,y+(q.vy-9.8*t)*.009,z+q.vz*.009).project(camera);
     ctx.globalAlpha=.83*Math.sin(Math.PI*(.18+.82*t/q.life));
     ctx.lineWidth=clamp(height*.002,1,1.84);
     ctx.beginPath();ctx.moveTo(px,py);ctx.lineTo((point.x+1)*width*.5,(1-point.y)*height*.5);ctx.stroke();
   }
   ctx.restore();tracking=true;
 }

 const map=document.getElementById('map'),mc=map.getContext('2d');
 let mapLast=-1;
 function showMap(g,view){
   if(view===1||g.manual||(!force&&Math.abs(g.time-mapLast)<.043))return;
   mapLast=g.time;
   const w=map.width,h=map.height;
   mc.clearRect(0,0,w,h);mc.save();mc.translate(w/2,h/2);mc.scale((w-20)/28,(h-20)/15);
   mc.strokeStyle='#9eb4d076';mc.lineWidth=.14;
   mc.strokeRect(-14,-7.5,28,15);mc.beginPath();mc.moveTo(0,-7.5);mc.lineTo(0,7.5);mc.stroke();
   mc.beginPath();mc.arc(0,0,1.8,0,Math.PI*2);mc.stroke();
   for(const sign of [1,-1]){
    mc.save();mc.scale(sign,1);mc.strokeRect(8.2,-2.45,5.8,4.9);
    mc.beginPath();mc.moveTo(14,-6.6);mc.arc(12.425,0,6.75,4.5,1.78,true);mc.lineTo(14,6.6);mc.stroke();mc.restore();
   }
   for(let i=9;i>=0;i--){
    const p=g.players[i],own=g.ball.owner===i;
    mc.beginPath();mc.arc(p.x,p.z,.72,0,Math.PI*2);mc.fillStyle=p.team?'#f0f6ff':'#ff4e2e';
    mc.strokeStyle=own?'#ffdf75':'#121a26';mc.lineWidth=own?.27:.17;mc.fill();mc.stroke()
   }
   mc.beginPath();mc.arc(g.ball.x,g.ball.z,.42,0,Math.PI*2);mc.fillStyle='#ffd45d';mc.fill();mc.restore();
 }
 const gentle=matchMedia('(prefers-reduced-motion: reduce)');
 const portraitPoint=new T.Vector3(),offset=new T.Vector3();
 function closeShot(g,aspect){
   const who=focusAthlete(g);
   if(!(athletes||soft).headAt(g.players.indexOf(who),portraitPoint))return;
   if(g.skillGroup!==4){
     frameForm(camera,g,aspect,portraitPoint,renderer?scene.getObjectByName(who.data.name):null);
     return
   }
   // Dolly in along the existing orbit around the eye line rather than
   // the abdomen. The upper torso remains in view on a narrow phone.
   const {yaw,pitch}=g.orbit,h=Math.max(.92,.64/aspect);
   portraitPoint.y-=.145;
   offset.set(Math.cos(pitch)*Math.sin(yaw),Math.sin(pitch),Math.cos(pitch)*Math.cos(yaw));
   camera.position.copy(portraitPoint).addScaledVector(offset,3.15);
   camera.lookAt(portraitPoint);
   camera.fov=T.MathUtils.radToDeg(2*Math.atan(h/6.3));
   camera.updateProjectionMatrix();camera.updateMatrixWorld();
   camera.userData.behindGlass=camera.position.x>12.73
 }
 function draw(g,view,dt=0,zoom=1,watch=false,poseDt=dt){
  // Paused poses use the original pixel budget regardless of match load.
  if(stillPose!==!!g.orbit){stillPose=!!g.orbit;needSize=true}
  const resolution=stillPose?1:quality;
  if(needSize){
    const w=stage.clientWidth||1,h=stage.clientHeight||1;
    const base=Math.min(window.devicePixelRatio||1,Math.max(1,Math.min(renderer?2:1.35,Math.sqrt((renderer?1600000:900000)/(w*h)))));
    const ratio=Math.max(renderer?.56:.9,base*resolution);
    if(width!==w||height!==h){force=true;trail.width=w;trail.height=h}
    const changed=width!==w||height!==h||Math.abs(deviceDPR-ratio)>.04;
    width=w;height=h;needSize=false;
    if(changed){
      deviceDPR=ratio;
      if(renderer)renderer.setDrawingBufferSize(w,h,ratio);
    }
  }
  const ar=width/height,b=g.ball;
  // Sample the animated head before framing the scorer on either renderer.
  // A close shot uses a conventional lens, without foreground transparency.
  let head=null;
  if(g.scorerShot){
    (athletes?.update||soft.rehearse)(g.players,b,poseDt,g.time,false,g);
    head=(athletes||soft).headAt(g.scorerShot.index,portraitPoint);
    poseDt=0;
  }
  lens.frame(camera,g,view,ar,dt,zoom,force,head);
  const kind=lens.kind;camera.userData.cinema=kind===4;
  if(g.orbit&&(g.orbit.close||g.skillGroup!==4))closeShot(g,ar);
   rx=camera.matrixWorld.elements[0];rz=camera.matrixWorld.elements[2];
  const selected=kind>=4||g.replay?-1:g.manual?g.selected:b.owner;
  if(renderer){
    const mark=g.players[selected];ring.visible=!!mark;
    if(mark){ring.position.set(mark.x,0,mark.z);ring.children[1].material.color.set(mark.team?0x57c5ff:0xff461a)}
    other.visible=!g.training&&g.manual&&b.owner>=0&&b.owner!==selected;if(other.visible)other.position.set(g.players[b.owner].x,0,g.players[b.owner].z);
    arena.update(g.time,g.shotClock,b,camera.userData.ghost,camera.userData.behindGlass,g);
    if(!g.scorerShot)athletes.update(g.players,b,poseDt,g.time,kind===4,g);
    athletes.detail(camera);
    renderer.render(scene,camera);
  }else{
    const start=performance.now();
    soft.draw(g,camera,width,height,deviceDPR,selected,poseDt,resolution);
    lastDraw=clamp(performance.now()-start,0,90);
  }
  if(!g.training&&!g.replay&&!watch)showMap(g,view);
  streak(g);impact(g,kind);
  if(kind>=4&&!g.orbit&&!gentle.matches&&edgeInk(ctx,g,width,height))tracking=true;
  if(view===1&&!g.manual)directions(g);
  if(g.training||g.replay||watch){force=false;return}
  const main=selected;
  const padded=[];
  projection=g.players.map(p=>project(p,p.jump+.95));
  for(const i of [main,...[0,1,2,3,4,5,6,7,8,9].filter(i=>i!==main)]){
    if(i<0)continue;
    const p=g.players[i],el=tags[i],isMain=i===main;
    if(!isMain&&(!g.manual||p.team||g.possession||b.owner!==g.selected)){el.hidden=true;continue;}
    const [x,y]=project(p),sy=y+Math.max(5,height*.014);
    if(x<-5||x>width+5||sy>height-17||!isMain&&padded.some(a=>Math.abs(a[0]-x)<72&&Math.abs(a[1]-sy)<24)){el.hidden=true;continue}
    padded.push([x,sy]);el.hidden=false;
    const key=p.data.id+(isMain?'!':'')+p.slot;
    if(el.dataset.key!==key){
     el.dataset.key=key;el.className='tag'+(p.team?' away':'')+(isMain?'':' teammate');
     el.innerHTML='<b>'+(isMain?positions[p.slot]:p.slot+1)+'</b>'+p.data.name;
    }
    el.style.transform='translate('+Math.round(clamp(x,40,width-40))+'px,'+Math.round(sy)+'px) translateX(-50%)';
  }
  force=false;
 }
 return {draw,select,control,resize,observe,resetPose:athletes?.resetPose||soft?.resetPose,rehearse:athletes?.update||soft?.rehearse,accelerated:!!renderer,get needsRender(){return force}};
}
