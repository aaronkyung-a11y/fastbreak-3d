import {rimResponse} from './director.js';
import {softwareSkin} from "./software.js";
import * as T from './three.module.js';
import {courtTexture,drawCrest} from './arena.js';
import {makeAthletes,armLength,thighLength} from './players.js';
import {makeSidelines} from './sideline.js';
import {teams} from './league.js';
import {gameBoard} from './house.js';

const tau=Math.PI*2,navy='#12213b',white='#fffaf0',red='#fa3d23',ink='#070f20';
const skins=['#ffc798','#e99d6b','#c87c51','#a7603f','#8b5136','#633929'];
function surface(w,h){
  const el=document.createElement('canvas'); el.width=w;el.height=h;return el.getContext('2d');
}
function backdrop(fans){
  const c=surface(2400,880);
  let seed=17;
  const rnd=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
  const colors=['#f84723','#8295bf','#293955','#f2efe7','#213d63','#343d61','#9698ac','#131a2c','#1a2849'];
  c.fillStyle='#070b18'; c.fillRect(0,0,2400,880);
  for(let row=0;row<12;row++){
    const y=70+row*64;
    c.fillStyle='#172136';c.fillRect(0,y-8,2400,8);
    for(let i=0;i<55;i++){
      const x=20+i*43.6;
      if(i%14<2) { c.fillStyle='#62708a'; c.fillRect(x-21,y-4,43.6,4); continue; }
      if(rnd()<.05) continue;
      const h=23+16*rnd();
      c.fillStyle=colors[Math.floor(rnd()*colors.length)];
      c.fillRect(x-17,y-h+6,34,h-6);c.beginPath();c.ellipse(x,y-h+7,17,7,0,0,tau);c.fill();
      c.fillStyle=skins[Math.floor(rnd()*6)];
      c.beginPath();c.arc(x,y-h-6,9,0,tau);c.fill();
      c.fillStyle=rnd()<.1?red:ink;
      c.beginPath();c.arc(x,y-h-8,10,Math.PI,Math.PI*2);c.fill();
      if(rnd()<.045){c.fillStyle='#d4edff';c.fillRect(x-3,y-h+7,5,10)}
    }
  }
  if(fans?.naturalWidth)c.drawImage(fans,0,0,2400,800);
  const shade=c.createLinearGradient(0,0,0,800);
  shade.addColorStop(0,'#04071aee'); shade.addColorStop(.7,'#08112470'); shade.addColorStop(1,'#11182b54');
  c.fillStyle=shade;c.fillRect(0,0,2400,800);
  c.fillStyle='#f33824';c.fillRect(0,793,2400,75);
  c.fillStyle='#172038';c.beginPath();c.moveTo(720,793); c.lineTo(1760,793); c.lineTo(1700,868); c.lineTo(660,868);c.fill();
  c.fillStyle=white;c.font='italic 900 58px sans-serif';c.textAlign='center';
  c.fillText('FASTBREAK',340,851);c.fillText(teams[0].city+'   '+teams[0].nick,1200,851);c.fillText('FASTBREAK',2060,851);
  drawCrest(c,845,830,82);drawCrest(c,1555,830,82);
  c.fillStyle='#0c132945';for(let y=796;y<868;y+=5)c.fillRect(0,y,2400,1);
  return c.canvas;
}

// Retain the five painted surfaces in the compositor. A local pixel is
// transformed into the same homogeneous screen coordinates as a 3D vertex.
// The host clips the planes that cross the eye in courtside close-ups.
function makeBackdropLayer(canvas,wood,crowd) {
  if(!canvas.parentElement || !globalThis.CSS?.supports?.('transform','matrix3d(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1)'))return null;
  const host=document.createElement('div');
  host.setAttribute('aria-hidden','true');
  host.style.cssText='position:absolute;inset:0;overflow:hidden;pointer-events:none;background:#0a1324;contain:strict;isolation:isolate';
  canvas.parentElement.insertBefore(host,canvas);
  const planes=[],projection=new T.Matrix4();
  function plane(el,ox,oy,oz,dx,dy,dz,ex,ey,ez,visible){
    const U=[dx/el.width,dy/el.width,dz/el.width];
    const V=[ex/el.height,ey/el.height,ez/el.height];
    el.style.cssText='position:absolute;top:0;left:0;transform-origin:0 0;pointer-events:none;max-width:none;max-height:none;width:'+el.width+'px;height:'+el.height+'px;will-change:transform';
    host.appendChild(el);
    planes.push({el,U,V,O:[ox,oy,oz],visible,last:''});
  }
  function panel(x,z,dx,dz,visible,original=false){
    const end=Math.abs(dx)<1;
    let texture=crowd;
    if(!original){
      const copy=surface(end?1440:1920,end?528:704);
      copy.drawImage(crowd,0,0,copy.canvas.width,copy.canvas.height);
      texture=copy.canvas;
    }
    plane(texture,x,11.14,z,dx,0,dz,0,-11.14,0,visible);
  }
  panel(-16.5,-9.5,33,0,pos=>pos.z> -9.5,true);
  panel(16.5,-9.5,0,19,pos=>pos.x<16.5);
  panel(-16.5,9.5,0,-19,pos=>pos.x> -16.5);
  panel(16.5,9.5,-33,0,pos=>pos.z<9.5);
  plane(wood,-16.5,0,-9.5,33,0,0,0,0,19,()=>true);
  return (camera,width,height)=>{
    const m=projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).elements;
    function column([x,y,z],t){
      const q=m[3]*x+m[7]*y+m[11]*z+m[15]*t;
      const a=(q+m[0]*x+m[4]*y+m[8]*z+m[12]*t)*width*.5;
      const b=(q-m[1]*x-m[5]*y-m[9]*z-m[13]*t)*height*.5;
      return [a,b,0,q].join(',');
    }
    for(const plane of planes){
      const {el,U,V,O,visible}=plane;
      const hide=!visible(camera.position);
      if(plane.hidden!==hide){el.style.visibility=hide?'hidden':'visible';plane.hidden=hide}
      if(hide)continue;
      const style='matrix3d('+column(U,0)+','+column(V,0)+',0,0,1,0,'+column(O,1)+')';
      if(style!==plane.last){el.style.transform=style;plane.last=style}
    }
  };
}

export function makeFallback(canvas,fans){
  const wood=courtTexture(),crowd=backdrop(fans),rotated=surface(1,1);
  const overhead=gameBoard(), display=crowd.getContext('2d');
  const fixed=makeBackdropLayer(canvas,wood,crowd);
  // The software renderer keeps its grandstand on a texture. Refresh the
  // ribbon at score/clock changes and animate towels only during cheers.
  display.drawImage(overhead.canvas,830,365,740,139);
  const rail=surface(2400,165);
  rail.drawImage(crowd,0,708,2400,165,0,0,2400,165);
  let key='';
  function atmosphere(g){
    if(overhead.update(g))display.drawImage(overhead.canvas,830,365,740,139);
    const t=g.time,age=t-(g.cheer?.start??-10),home=!g.cheer?.team;
    const rising=g.opening||home&&age>=0&&age<2.6;
    const beat=rising?Math.floor(t*8):-1,ad=Math.floor(t/8)%3;
    const stamp=beat+'-'+ad+'-'+Number(!!g.opening);
    if(stamp===key)return;
    key=stamp;
    display.drawImage(rail.canvas,0,708);
    display.save();
    if(rising){
      const progress=g.opening?1:Math.min(1,age*4,(2.6-age)*2);
      for(let j=0;j<23;j++){
        const x=j*104+39,phase=2.39*j+beat*.88;
        display.save();display.translate(x,796);
        display.rotate(Math.sin(phase)*.68);
        const peak=-progress*(41+9*Math.cos(phase*.56));
        display.fillStyle='#ba8164';display.fillRect(-3,peak,6,-peak);
        display.fillStyle=j%3?'#f85a3d':'#dddfee';
        display.beginPath();display.moveTo(-3,peak);
        display.lineTo(-13+8*Math.sin(phase),peak-18);
        display.lineTo(7+5*Math.sin(phase),peak-23);
        display.lineTo(4,peak+4);display.fill()
        display.restore()
      }
    }
    display.textAlign='center';display.textBaseline='middle';
    display.font='italic 900 48px sans-serif';
    for(const x of [330,2070]){
      display.fillStyle=rising?'#e7482b':ad===1?'#142545':'#ef3b24';
      display.fillRect(x-330,793,660,75);
      display.fillStyle='#fff3e5';
      display.fillText(rising?'LET’S GO  '+teams[0].city:['FASTBREAK',teams[0].nick+'  /  07',teams[0].city+'  ARENA'][ad],x,834,610);
    }
    display.fillStyle='#0c132945';for(let y=796;y<868;y+=5)display.fillRect(0,y,2400,1);
    display.restore()
  }
  const c=canvas.getContext('2d',{alpha:!!fixed});
  const raster=softwareSkin(c);
  const scene=new T.Scene(),actors=makeAthletes(scene),vec=new T.Vector3();
  const basket=scene.getObjectByName('Ball'),benches=makeSidelines(scene,true);
  let cam,w,h,f,dpr,prev=0,tex=wood,unit=96,orientation=NaN;
  function p(x,y,z) {
    const m=cam.matrixWorldInverse.elements;
    const d=-(m[2]*x+m[6]*y+m[10]*z+m[14]);
    vec.set(x,y,z).project(cam);
    return {x:(vec.x+1)*w*.5,y:(1-vec.y)*h*.5,k:f/Math.max(.01,d),d};
  }
  function line(a,b,color,width) {
    if(a.d<.32||b.d<.32)return;
    c.strokeStyle=color;c.lineWidth=Math.max(width,.05);
    c.beginPath();c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);c.stroke();
  }
  function oval(a,rx,ry,color,outline,width=1) {
    c.beginPath();c.ellipse(a.x,a.y,rx,ry,0,0,tau);
    if(color){c.fillStyle=color;c.fill()}
    if(outline){c.lineWidth=width;c.strokeStyle=outline;c.stroke()}
  }
  function poly(arr,color,stroke,weight=1){
    if(arr.some(v=>v.d<.32))return;
    c.beginPath();c.moveTo(arr[0].x,arr[0].y);
    for(let i=1;i<arr.length;i++)c.lineTo(arr[i].x,arr[i].y);
    c.closePath();if(color){c.fillStyle=color;c.fill()}
    if(stroke){c.strokeStyle=stroke;c.lineWidth=weight;c.stroke()}
  }
  function stands(x,z,xx,zz,n){
    c.save();
    for(let j=0;j<n;j++) {
      const a=p(x+(xx-x)*j/n,0,z+(zz-z)*j/n),b=p(x+(xx-x)*(j+1)/n,0,z+(zz-z)*(j+1)/n);
      if(a.d<.7||b.d<.7||Math.max(a.x,b.x)<0||Math.min(a.x,b.x)>w||b.x-a.x<.25)continue;
      const dw=b.x-a.x,dh=b.y-a.y;
      c.setTransform(dpr*dw/2,dpr*dh/2,0,dpr*(a.k+b.k)*.5/79,a.x*dpr,a.y*dpr);
      c.drawImage(crowd,j*2400/n,0,2400/n,880,0,-880,2+1.6/dw,880);
    }
    c.restore();
  }
  // A row of screen pixels intersects the court plane at constant depth.
  // Rotate the floor map only when camera yaw changes, then resample by row.
  function court(){
    const a=cam.matrixWorld.elements,rx=a[0],rz=a[2],angle=Math.atan2(rz,rx);
    if(!Number.isFinite(orientation)||Math.abs(orientation-angle)>.0006){
      orientation=angle;
      if(Math.abs(angle)<.0001){tex=wood;unit=96}
      else {
        unit=70;
        const x=Math.ceil(unit*(33*Math.abs(rx)+19*Math.abs(rz)));
        const y=Math.ceil(unit*(19*Math.abs(rx)+33*Math.abs(rz)));
        tex=rotated.canvas;
        tex.width=x;tex.height=y;
        rotated.setTransform(rx,-rz,rz,rx,x*.5,y*.5);
        rotated.drawImage(wood,-16.5*unit,-9.5*unit,33*unit,19*unit);
      }
    }
    const ox=tex.width*.5+unit*(a[12]*rx+a[14]*rz);
    const oy=tex.height*.5+unit*(a[14]*rx-a[12]*rz);
    const cos=a[5],sin=a[9],height=a[13],stride=canvas.height>1050?2:1;
    c.save(); c.setTransform(1,0,0,1,0,0);
    const fw=f*dpr, hh=.5*h*dpr;
    let sy=-Infinity;
    for(let y=0;y<canvas.height;y+=stride) {
      const k=(hh-y)/fw,next=k-stride/fw;
      const d=height/(sin-k*cos);
      if(!(d>0)) continue;
      if(!Number.isFinite(sy)) sy=oy-(cos+sin*k)*unit*d;
      const ny=oy-(cos+sin*next)*unit*height/(sin-next*cos);
      if(ny>0&&sy<tex.height){
        const sw=d*w/f*unit;
        c.drawImage(tex,ox-.5*sw,sy,sw,ny-sy,0,y,canvas.width,stride);
      }
      sy=ny;
    }
    c.restore();
  }
  function base(){
    if(fixed){fixed(cam,w,h);c.clearRect(0,0,w+1,h+1);return}
    c.fillStyle='#0a1324'; c.fillRect(0,0,w,h);
    if(cam.position.z>-9.6)stands(-17,-9.6,17,-9.6,26);
    if(cam.position.x<17)stands(17,-9.6,17,9.6,16);
    if(cam.position.x>-17)stands(-17,9.6,-17,-9.6,16);
    if(cam.position.z<9.6)stands(17,9.6,-17,9.6,26);
    court();
  }
  function hoop(s,clock,net,gameClock,queue,foreground,ball){
    const hub=p(s*12.425,3.05,0),u=hub.k;
    if(hub.d<.48||hub.x<-u*5||hub.x>w+u*5||hub.y>h+u*5)return;
    const point=(x,y,z=0)=>p(s*x,y,z);
    function box(x,y,z,dx,dy,dz,fill,shade,top){
      const a=point(x-dx,y+dy,z-dz),b=point(x+dx,y+dy,z-dz);
      const d=point(x-dx,y+dy,z+dz),e=point(x+dx,y+dy,z+dz);
      const side=cam.position.z<z?-dz:dz,front=cam.position.x*s<x?-dx:dx;
      poly([point(x-dx,y-dy,z+side),point(x+dx,y-dy,z+side),point(x+dx,y+dy,z+side),point(x-dx,y+dy,z+side)],shade,ink,.5);
      poly([point(x+front,y-dy,z-dz),point(x+front,y-dy,z+dz),point(x+front,y+dy,z+dz),point(x+front,y+dy,z-dz)],fill,ink,.6);
      poly([a,b,e,d],top,ink,.6);
    }
    const rear=s<0?cam.userData.ghost:cam.userData.behindGlass;
    // A glass plane, its support and the hoop have different depths from
    // a low or overhead lens. Sorting them all at floor height used to
    // send the entire backboard behind the dunker's body.
    if(!rear)queue.push({depth:point(14.43,2.24).d,draw:()=>{
      box(15.48,.83,0,.83,.83,.56,navy,'#0d182b','#243453');
      box(15.48,1.62,0,.84,.08,.57,red,'#ae2624','#fc6148');
      const badge=point(15.39,1.01,.564);
      if(badge.d>1&&Math.abs(cam.position.z)>7)drawCrest(c,badge.x,badge.y,badge.k*.76);
      line(point(15.1,1.52),point(13.98,3.36),ink,.5*u);
      line(point(15.1,1.52),point(13.98,3.36),'#233354',.34*u);
      line(point(14,3.34),point(12.91,3.34),navy,.29*u);
      line(point(14,3.46),point(12.91,3.46),red,.049*u);
      line(point(12.92,3.5),point(12.92,4.21),ink,.134*u);
      shotClock()
    }});
    const board=point(12.82,3.425),v=board.k;
    function pane(){
      const a=(y,z)=>point(12.82,y,z);
      const glass=[a(2.916,-.905),a(2.916,.905),a(3.965,.905),a(3.965,-.905)];
      c.save();
      if(rear)c.globalAlpha=.86;
      poly(glass,rear?'#bdddf322':'#bdddf33b',ink,Math.max(1.5,v*.059));
      poly([a(3.94,.25),a(3.94,.46),a(2.96,-.11),a(2.96,-.32)],'#f8feff1c');
      poly(glass,null,'#e8f1fa',Math.max(1,v*.042));
      line(glass[0],glass[1],red,.093*v);
      const square=[a(3.05,-.289),a(3.05,.289),a(3.49,.289),a(3.49,-.289)];
      poly(square,null,'#13233866',Math.max(1.32,.051*v));
      poly(square,null,white,Math.max(.84,.036*v));
      line(a(3.05,0),point(12.62,3.05),red,.059*v);
      c.restore()
    }
    if(!rear)queue.push({depth:board.d,draw:pane});
    // Interlaced cord segments follow a wave down from the hooks.
    const row=(i,k)=>{
      const t=k/3,ang=tau*(i+(k%2)*.5)/12;
      const r=net.r+(.221-net.r)*(1-t)*(1-t);
      const tip=net.dip*(1-.9*Math.cos(ang));
      return point(12.425+net.shift*t+r*Math.cos(ang),(3.05-tip)*(1-t)+net.h*t,r*Math.sin(ang))
    };
    const ring=Array.from({length:28},(_,i)=>row(i*12/28,0));
    const dark=Math.max(2,.056*u),hot=Math.max(1.24,.037*u);
    queue.push({depth:hub.d,draw:()=>{
      const count=u<41?1:3;
      for(let j=0;j<count;j++){
        const k=j*3/count,next=k+3/count;
        for(let i=0;i<12;i++){
          const m=row(i,k);
          for(const d of [0,k%2?1:-1])line(m,row(i+d,next),'#fffdf0cf',Math.max(.6,.009*u))
        }
      }
      poly(ring,'#55171321','#711e12',dark);
      poly(ring,null,'#ff5921',hot)
    }});
    // The software ball has its own depth pass. Only iron nearer the
    // camera than the ball can occlude it as it drops through the hoop.
    if(!ball.practiceHidden&&Math.hypot(ball.x-s*12.425,ball.y-3.05,ball.z)<.52){
      const depth=p(ball.x,ball.y,ball.z).d;
      foreground.push(()=>{
        for(const [color,size] of [['#711e12',dark],['#ff5921',hot]]){
          for(let i=0;i<ring.length;i++){
            const a=ring[i],b=ring[(i+1)%ring.length];
            if((a.d+b.d)*.5<depth)line(a,b,color,size)
          }
        }
      })
    }
    if(rear)foreground.push(pane);
    function shotClock(){
      const display=point(12.92,4.36);
      if(display.d<.72)return;
      // The timer is a screen-facing tile while the glass is projected.
      // Keep the entire tile above the sloping upper rail in low views.
      const u=display.k*.8;
      const top=Math.min(point(12.82,3.965,-.93).y,point(12.82,3.965,.93).y);
      display.y=Math.min(display.y,top-.425*u);
      line(point(12.92,4.09),display,ink,.13*u);
      c.fillStyle='#070b11'; c.fillRect(display.x-.41*u,display.y-.355*u,.82*u,.71*u);
      const seconds=Math.max(0,Math.ceil(gameClock));
      c.font='900 '+(.199*u)+'px monospace';c.fillStyle='#ffbd51';c.textAlign='center';c.textBaseline='middle';
      c.fillText(Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0'),display.x,display.y-.191*u);
      c.font='900 '+(clock<=5?.33:.377)*u+'px monospace';c.fillStyle='#ff533a';
      c.fillText(clock<=5?Math.max(0,Math.ceil(10*clock)/10).toFixed(1):String(Math.ceil(clock)).padStart(2,'0'),display.x,display.y+.131*u);
    }
  }
  function lerp(a,b,t){return{x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t}}
  // The 3D skeleton supplies world-space joint positions even without WebGL.
  function athlete(player,rig){
    const bones=rig.skeleton.bones;
    function joint(i,x=0,y=0,z=0){
      vec.set(x,y,z).applyMatrix4(bones[i].matrixWorld);
      return p(vec.x,vec.y,vec.z);
    }
    const hip=joint(0),top=joint(0,0,.57),head=joint(1),frame=rig.userData.frame;
    if(hip.d<1||hip.x<-hip.k*2||hip.x>w+hip.k*2||hip.y<-hip.k*2||hip.y>h+hip.k*2)return;
    const u=hip.k*player.data.height/200,stroke=Math.max(.51,.0118*u),away=!!player.team,slot=player.slot;
    const skin=skins[player.data.skin]||skins[1],dark=['#c47a55','#b45f41','#8f4637','#72362c','#602f27','#42232a'][player.data.skin]||'#934d33';
    const jersey=away?'#fffdf5':teams[0].kit,shade=away?'#b8c8db':['#aa1a21','#06437c','#0b2241','#381c76'][teams[0].key],trim=away?navy:white;
    const front=(player.fx*(cam.position.x-player.x)+player.fz*(cam.position.z-player.z))/Math.max(.1,Math.hypot(cam.position.x-player.x,cam.position.z-player.z));
    const look=player.fx*cam.matrixWorld.elements[0]+player.fz*cam.matrixWorld.elements[2];
    const order=joint(2).d>joint(8).d?[2,8]:[8,2];
    const armOrder=joint(5).d>joint(11).d?[5,11]:[11,5];
    const shadow=away?'#879dbb':['#7a132a','#062544','#041632','#221545'][teams[0].key],light=away?'#ffffff':teams[0].color;
    const detail=u>45;
    // Draw a tapered, inked contour around each projected anatomical axis.
    // Widths follow perspective scale while longitudinal lengths follow the joints.
    function panel(a,b,r,min,op){
      const dx=b.x-a.x,dy=b.y-a.y,l=Math.hypot(dx,dy),v=l<.001?0:dx/l,t=l<.001?1:dy/l;
      const span=Math.max(l,u*min),radius=r*u;
      const at=(x,y)=>({x:a.x+t*radius*x+v*span*y,y:a.y-v*radius*x+t*span*y});
      const path=(color,edge,...args)=>{
        c.beginPath();
        for(let i=0;i<args.length;i+=2){
          const x=args[i]*radius,y=args[i+1]*span;
          c.lineTo(a.x+t*x+v*y,a.y-v*x+t*y);
        }
        c.closePath();c.fillStyle=color;c.fill();
        if(edge){c.strokeStyle=ink;c.lineWidth=stroke*edge;c.stroke()}
      };
      op(path,at);
    }
    function shoes(i,ankle,toe) {
      const footDir=(toe.x-ankle.x)/u;
      const dir=footDir>0?1:-1;
      const span=.093+.16*Math.min(1,Math.abs(footDir/.20));
      const pitch=Math.max(-.05,Math.min(.17,(toe.y-ankle.y)/u));
      const shoe=slot===1?'#1c2b43':white, accent=slot===1?'#fa683c':away?navy:red;
      c.save();c.translate(ankle.x,ankle.y);
      c.transform(dir*u,0,0,u,0,0);
      function shape(color,edge,...arr){
        c.beginPath();for(let j=0;j<arr.length;j+=2)c.lineTo(arr[j],arr[j+1]);
        c.closePath();c.fillStyle=color;c.fill();if(edge){c.lineWidth=stroke/u;c.strokeStyle=ink;c.stroke()}
      }
      shape(shoe,true,-.087,-.019,.046,-.033,.081,.001,span-.018,pitch-.009,span,pitch+.023,span-.022,pitch+.062,.014,.102,-.089,.091);
      shape('#9aabc8',false,-.085,.049,.013,.076,span-.008,pitch+.028,span-.022,pitch+.061,.012,.1,-.084,.09);
      shape(accent,false,-.08,.002,.028,.038,span*.8,pitch-.002,.021,.062,-.08,.029);
      if(detail)shape('#e8f6ff',false,.032,-.026,.057,-.013,.031,.014,.011,.007);
      c.restore();
    }
    function leg(i){
      const knee=joint(i),ankle=joint(i+2),root=joint(i,0,thighLength),toe=joint(i+2,0,-.04,.19);
      const sleeve=slot===2||slot===4&&i===8;
      const far=i===order[0],base=sleeve?navy:far?dark:skin,tone=sleeve?ink:far?'#613a39':dark;
      panel(knee,ankle,.084*frame,.12,(shape,at)=>{
        shape(base,1,-.92,-.13,.78,-.12,1.03,.27,.88,.47,.56,.85,.54,1,-.62,1,-.6,.74,-1,.36);
        shape(tone,0,.22,-.1,.74,-.09,.98,.28,.80,.48,.48,.81,.07,.79,-.16,.43,.42,.33);
        shape(white,.75,-.79,.56,.79,.59,.65,1.02,-.65,1.02);
        shape('#9daecc',0,.23,.58,.72,.6,.63,.99,.1,.99);
        shape(away?red:navy,0,-.74,.63,.75,.65,.74,.69,-.73,.67);
      });
      panel(root,knee,.113*frame,.115,(shape)=>{
        shape(base,.79,-1,.13,1,.13,.75,.91,.52,1.09,-.42,1.12,-.77,.96);
        shape(tone,0,.16,.65,.77,.62,.68,.98,.37,1.08,.11,.97);
      });
      // Flat hems and inset panels follow the two thighs independently.
      panel(root,knee,.116*frame,.195,(shape)=>{
        shape(far?shade:jersey,1,-.84,-.12,.83,-.12,.95,.32,1.11,.69,.16,.77,-1.09,.72,-.96,.34);
        shape(far?shadow:shade,0,.34,.04,.8,-.04,.92,.42,1.05,.68,.35,.72,.61,.56,.1,.26,.68,.44);
        const s=i===2?1:-1;
        shape(trim,0,s*.64,.05,s*.81,.02,s*1.03,.65,s*.8,.65);
        shape(trim,0,-1.04,.62,.15,.67,1.05,.59,1.06,.65,.16,.73,-1.05,.68);
        if(detail)shape(light,0,-.67,.12,-.56,.49,-.21,.29,-.47,.39);
      });
      shoes(i,ankle,toe);
    }
    function arm(i){
      const a=joint(i,0,armLength),elbow=joint(i),wrist=joint(i+2),palm=joint(i+2,0,-.166);
      const sleeve=slot===1&&i===5||slot===3&&i===11;
      const far=i===armOrder[0],base=far?dark:skin,tone=far?'#6f3b3c':dark;
      panel(a,elbow,.077*frame,.08,(shape)=>{
        shape(base,.94,-.77,-.075,-.37,-.195,.45,-.176,.94,-.01,1,.24,.71,.62,.69,.95,.24,1.08,-.63,1,-.78,.56,-1,.33);
        shape(tone,0,.64,-.08,.94,.07,.91,.29,.65,.66,.56,.99,.1,.95,.29,.62,-.02,.34,.48,.43);
        if(detail&&!far)shape('#ffe2b690',0,-.77,.08,-.17,-.115,.41,-.065,-.28,-.02,-.74,.24);
      });
      panel(elbow,wrist,.061*frame,.09,(shape)=>{
        shape(sleeve?trim:base,.79,-.8,-.09,.75,-.07,.97,.21,.53,1,-.57,1,-.97,.3);
        shape(sleeve?(away?ink:'#9daec7'):tone,0,.23,-.045,.66,-.04,.88,.23,.46,.99,.16,.97,.16,.51);
        if(sleeve||slot===0&&i===5)shape(away?red:navy,0,-.69,.78,.66,.79,.58,.94,-.61,.93);
      });
      panel(wrist,palm,.057,.055,(shape)=>{
        shape(base,.8,-.61,-.07,.65,-.06,1,.43,.59,.85,.24,1,-.58,.94,-.81,.62,-1.17,.51,-.86,.21);
        shape(tone,0,.52,.13,.92,.44,.52,.81,-.32,.97,.24,.54);
      });
    }
    function kit(){
      const width=(.141+Math.abs(front)*.071)*frame;
      const neckline=lerp(top,head,.19);
      line(top,head,ink,.145*u);line(top,head,dark,.129*u);
      panel(neckline,hip,width,.16,(shape,at)=>{
        shape(jersey,1.08,-.44,-.01,.42,-.01,.91,.051,.95,.34,.79,.69,.85,.78,.78,.83,.92,1.07,-.87,1.07,-.77,.86,-.83,.81,-.74,.7,-.94,.35,-.91,.06);
        shape(shade,0,.74,.07,.9,.06,.93,.33,.76,.69,.83,.77,.73,.84,.89,1.04,.13,1.04,.55,.94,-.05,.78,.57,.84,.22,.64,.56,.68,.56,.32);
        shape(shadow,0,.71,.38,.88,.25,.76,.66,.8,.76,.55,.58);
        shape(trim,0,-.44,-.01,.43,-.01,.31,.114,.01,.186,-.32,.114);
        shape(skin,0,-.33,-.017,.31,-.017,.24,.074,.01,.129,-.22,.082);
        shape(trim,0,-.87,.077,-.73,.041,-.69,.24,-.85,.38,-.92,.29,-.84,.196);
        shape(away?navy:shadow,0,-.89,.38,-.7,.35,-.6,.68,-.65,.93,-.8,.97,-.74,.77);
        shape(trim,0,-.83,.39,-.76,.37,-.66,.74,-.71,.93,-.78,.94,-.72,.72);
        shape(shadow,0,-.81,.91,.8,.91,.86,.99,-.84,.98);
        shape(light,0,-.66,.1,-.48,.038,-.25,.25,-.54,.189,-.58,.41);
        if(detail){
          shape(shade,0,-.6,.76,-.12,.826,-.46,.807,.26,.89,-.54,.856);
          shape(shade,0,-.47,.47,-.34,.62,-.12,.63,-.34,.66);
        }
        if(Math.abs(front)>.19){
          const mid=at(look*.26,.515);
          c.save();c.translate(mid.x,mid.y);
          c.rotate(Math.atan2(neckline.x-hip.x,hip.y-neckline.y));
          c.font='900 '+u*.203+'px sans-serif';c.fillStyle=trim;c.textAlign='center';c.textBaseline='middle';
          c.fillText(String(player.data.no),0,0,width*1.31*u);
          if(u>61){
            c.font='900 '+u*.054+'px sans-serif';
            c.fillText((away?teams[+player.data.id?.[1]]:teams[0])?.city||'AWAY',0,-.144*u,width*1.24*u);
          }
          c.restore();
        }
      });
    }
    function face(){
      const r=.118*head.k*player.data.height/200;
      const style=player.data.hair,hair=['#211720','#18131d','#473029','#151929','#20181b','#251d27'][style]||ink;
      const profile=Math.min(1,Math.abs(look)),dir=look<0?-1:1;
      const behind=front<-.27;
      const pitch=Math.min(.45,Math.max(-.09,(cam.position.y-player.data.height*.01)*.033));
      c.save();c.translate(head.x,head.y);c.scale(r*dir,r);
      function piece(color,edge,...arr){
        c.beginPath();
        for(let i=0;i<arr.length;i+=2)c.lineTo(arr[i],arr[i+1]);
        c.closePath();c.fillStyle=color;c.fill();
        if(edge){c.strokeStyle=ink;c.lineWidth=edge;c.stroke()}
      }
      const eyes=.032+pitch*.65,chin=.36*profile,angle=profile*.61;
      piece(skin,.136,-.98,-.55,-.67,-1.02,.44,-1.13,.87,-.76,.98,.02,.89,.315,.706+chin*.42,.82,chin,1.205,-.57+.39*profile,.975,-.865,.57);
      piece(dark,0,-.91,-.31,.07,-.55,-.39+.49*profile,.095,-.58+.44*profile,.38,-.46+.51*profile,.65,chin,1.14,-.51+.39*profile,.923,-.8,.46);
      oval({x:-.86,y:.257},.176,.277,skin,dark,.081);
      if(!behind){
        for(const i of [-1,1]){
          const x=angle+.382*i*(1-profile*.36);
          if(i===1&&profile>.77)continue;
          piece(ink,0,x-.26*i,eyes-.021,x+.269*i,eyes-.215,x+.195*i,eyes-.067,x-.201*i,eyes+.039);
          if(detail){
            piece('#f8f5e9',0,x-.19*i,eyes+.071,x+.19*i,eyes+.02,x+.14*i,eyes+.204,x-.106*i,eyes+.19);
            oval({x,y:eyes+.11},.097,.117,ink);
            oval({x:x-.028,y:eyes+.062},.034,.032,white);
          }
          line({x:x-.212*i,y:eyes+.07},{x:x+.187*i,y:eyes+.017},ink,.075);
        }
        const nose=angle+.24*profile;
        piece(dark,0,nose-.051,eyes+.206,nose+.177,eyes+.39,nose-.089,eyes+.454);
        line({x:angle-.169,y:eyes+.64},{x:angle+.183,y:eyes+.602},'#5a2c2e',.092);
        if(style===4||slot===4)piece(hair,0,-.64,.538,-.14,.951,chin,.953,.56,.832,chin,1.19,-.53+.33*profile,.931);
      }
      const fringe=behind?.8:-.195+pitch*.69;
      piece(hair,.105,-1.02,.14,-1.136,-.56,-.85,-1.119,-.565,-1.252,.235,-1.393,.94,-.97,1.06,-.4,.87,fringe,.61,fringe-.22,.189,fringe+.178,.22,fringe-.189,-.4,fringe+.067,-.587,fringe-.116,-.695,.37);
      if(behind)piece(hair,0,-.943,-.083,1,-.23,.819,.601,.344,.947,-.52,.825,-.923,.56);
      if(style===0||style===1||style===5){
        const amp=style===5?.14:style===1?.246:.36;
        piece(hair,.069,-1.01,-.347,-1.27,-.675,-1.027,-.733,-1.24,-1.19,-.83,-1.104,-.768,-1.347-amp,-.474,-1.283,-.096,-1.367-amp,.138,-1.279,.82,-1.373-amp,.71,-1.086,1.244,-1.029,1.026,-.66,1.124,-.474,.293,-.538,-.189,-.827);
      }else if(style===4){
        for(let i=0;i<9;i++)oval({x:.935*Math.cos(i*Math.PI/8),y:-.412-.911*Math.sin(i*Math.PI/8)},.39,.396,hair);
      }else if(style===3)oval({x:-.727,y:-1.19},.58,.5,hair,ink,.088);
      piece('#4c4051',0,-.797,-.638,-.59,-1.119,-.23,-1.078,-.448,-.892,.167,-1.046,-.484,-.671,-.465,-.91);
      if(slot===0||away&&slot===3)piece(trim,.05,-1.118,-.542,-.22,-.612,1.05,-.494,1.009,-.281,-.36,-.348,-1.09,-.263);
      c.restore();
    }
    leg(order[0]);leg(order[1]);arm(armOrder[0]);kit();face();arm(armOrder[1]);
  }
  // A small, cached radial penumbra follows each sole. Project the
  // ankle-to-toe axis so a planted pivot stays grounded for every camera.
  const pen=surface(96,96),shade=pen.canvas;
  const fade=pen.createRadialGradient(48,48,0,48,48,48);
  fade.addColorStop(0,'#150d21ac');fade.addColorStop(.42,'#1d102962');fade.addColorStop(1,'#1d102900');
  pen.fillStyle=fade;pen.fillRect(0,0,96,96);
  function grounding(a,m,mesh,player){
    c.save();
    const tilt=Math.min(1,Math.max(.19,cam.position.y/a.d));
    const air=Math.min(1,player.jump||0);
    c.globalAlpha=.61-.26*air;
    const r=m*(.76+air*.18),h=r*tilt*.84;
    c.drawImage(shade,a.x-r,a.y-h,r*2,h*2);
    if(mesh&&m>18)for(const i of [4,10]){
      const e=mesh.skeleton.bones[i].matrixWorld.elements;
      const weight=1-Math.min(1,Math.max(0,(e[13]-.11)/.34));
      if(weight<.03)continue;
      const heel=p(e[12]-.08*e[8],0,e[14]-.08*e[10]);
      const toe=p(e[12]+.24*e[8],0,e[14]+.24*e[10]);
      const dx=toe.x-heel.x,dy=toe.y-heel.y;
      c.save();c.globalAlpha=.85*weight;
      c.translate((heel.x+toe.x)/2,(heel.y+toe.y)/2);
      const l=Math.max(.159*m,.5*Math.hypot(dx,dy)+m*.119);
      const w=m*.174*Math.min(1,.246*m*tilt/l+.17);
      c.rotate(Math.atan2(dy,dx));c.drawImage(shade,-l,-w,2*l,2*w);
      c.restore();
    }
    c.restore();
  }
  function draw(game,camera,width,height,scale,highlightedIndex,elapsed,quality=1) {
    cam=camera; w=width;h=height;dpr=scale||1;
    f=h*camera.projectionMatrix.elements[5]*.5;
    const cw=Math.round(w*dpr),ch=Math.round(h*dpr);
    if(canvas.width!==cw||canvas.height!==ch){canvas.width=cw;canvas.height=ch}
    c.setTransform(dpr,0,0,dpr,0,0);c.lineCap='round';c.lineJoin='round';
    atmosphere(game);
    base();
    const time=game.time,b=game.ball;
    // The scorer camera has already sampled the posed rig for this frame.
    if(!game.scorerShot)actors.update(game.players,b,Math.max(0,Math.min(.125,elapsed??(time-prev))),time,false,game);
    const sideline=camera.position.z>=-8.1||camera.position.y>=3.35;
    if(sideline)benches.update(game,time);
    prev=time; scene.updateMatrixWorld(true);
    actors.detail(camera,false,true);
    raster.begin(camera,b.practiceHidden?null:basket,width,height,dpr);
    const queue=[],foreground=[],rigs=new Map();
    for(const mesh of scene.children)if(mesh.isSkinnedMesh)rigs.set(mesh.name,mesh);
    if(sideline&&!game.training)for(const bank of benches.banks){
      for(const {mesh,center:v,coach} of bank){
        const a=p(v.x,v.y,v.z),r=mesh.boundingSphere.radius*a.k;
        if(!mesh.visible||a.d<.3||a.x< -r||a.x>w+r||a.y< -r||a.y>h+r)continue;
        // Reserve full coverage for the face and board in a huddle.
        // The background seats can use smaller software tiles.
        const focus=game.huddle&&coach;
        const density=focus?dpr*Math.max(.8,quality):Math.min(1.25,dpr)*Math.max(.435,quality*.572);
        const paint=raster(mesh,camera,width,height,density,Math.max(17,a.k));
        if(typeof paint==='function')queue.push({depth:a.d,draw:paint})
      }
    }
    for(const s of [-1,1]){
      const net=rimResponse(game,s);
      hoop(s,game.shotClock,net,game.clock,queue,foreground,b);
    }
    game.players.forEach((player,i)=>{
      if(player.practiceHidden)return;
      const a=p(player.x,0,player.z);
      if(a.d<1||a.x<-a.k||a.x>w+a.k)return;
      // A pass can carry the virtual dolly through a corner shooter.
      // Fade that foreground silhouette before it fills the entire lens.
      const depth=p(player.x,1.15+player.jump,player.z).d;
      const opacity=camera.userData.cinema?Math.max(0,Math.min(1,(depth-1.95)/1.4)):1;
      if(opacity<=0)return;
      const m=a.k;
      const mesh=rigs.get(player.data.name);
      grounding(a,m,mesh,player);
      if(i===highlightedIndex||!game.training&&game.manual&&b.owner===i) {
        const selected=i===highlightedIndex;
        const points=Array.from({length:32},(_,j)=>{
          const r=selected?.536:.48;
          return p(player.x+Math.cos(j*tau/32)*r,.018,player.z+Math.sin(j*tau/32)*r);
        });
        poly(points,null,'#191827',Math.max(2,m*.103));
        poly(points,null,selected?(player.team?'#57c5ff':'#ff461a'):'#fffacf',Math.max(1.45,m*.071));
      }
      if(mesh){
        const alpha=opacity*opacity*(3-2*opacity);
        const draw=raster(mesh,camera,width,height,dpr*Math.max(.73,quality),m,alpha);
        if(draw!==true){
          const paint=draw||(()=>athlete(player,mesh));
          queue.push({depth:a.d,draw:opacity===1?paint:()=>{
            c.save();c.globalAlpha=alpha;paint();c.restore()
          }})
        }
      }
    });
    raster.flush();
    const shadow=p(b.x,0,b.z);
    if(!b.practiceHidden&&shadow.d>0){
      const size=shadow.k*(.168+.039*b.y);
      c.save();c.globalAlpha=.88/(1+.74*b.y);
      c.drawImage(shade,shadow.x-size,shadow.y-size*.52,2*size,size*1.04);
      c.restore();
    }
    queue.sort((a,b)=>b.depth-a.depth);for(const item of queue)item.draw();
    raster.paintBall();
    for(const paint of foreground)paint();
  }
  return {draw,headAt:actors.headAt,rehearse:actors.update,resetPose:actors.resetPose};
}
