import {teams} from './league.js';
import {drawCrest} from './insignia.js';
export {drawCrest};
import * as T from './three.module.js';
import {makeSidelines} from './sideline.js';
import {gameBoard,firstRows} from './house.js';

const navy='#101a2d', white='#fffaf1', red='#fc3a23', coral='#ff5830', ink='#080f1d';
const TAU=Math.PI*2;
function rng(seed) {
  return () => ((seed=(Math.imul(seed,1664525)+1013904223)>>>0) / 4294967296);
}
function surface(w,h) {
  const c=document.createElement('canvas'); c.width=w; c.height=h;
  return c.getContext('2d');
}
function polygon(c,color,points,outline,width) {
  c.beginPath(); c.moveTo(points[0],points[1]);
  for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);
  c.closePath();
  if(outline){c.lineJoin='round'; c.strokeStyle=outline; c.lineWidth=width; c.stroke()}
  c.fillStyle=color; c.fill();
}
function lettering(c,text,x,y,w,h,color,slant=0) {
  c.save(); c.translate(x,y);
  c.font='900 100px "Arial Black","DejaVu Sans",sans-serif';
  const metrics=c.measureText(text);
  c.transform(w/metrics.width,0,-slant*h/73,h/73,0,0);
  c.textAlign='center'; c.textBaseline='alphabetic'; c.fillStyle=color; c.fillText(text,0,36);
  c.restore();
}
function speed(c,x,y,h,color) {
  for(let i=0;i<3;i++){
    const ax=x+h*.41*i,az=y-h*.5;
    polygon(c,color,[ax,az+h,ax+h*.45,az,ax+h*.73,az,ax+h*.28,az+h]);
  }
}
function mark(c,x,y,w,h,color=navy,stripe=red) {
  c.save(); c.translate(x,y); c.scale(w/8,h);
  speed(c,-4.15,0,1,stripe);
  lettering(c,'FASTBREAK',.71,0,6.35,1,color,.24); c.restore();
}
function glow(c,x,y,w,h,color) {
  c.save(); c.translate(x,y); c.scale(w,h);
  const b=c.createRadialGradient(0,0,0,0,0,1);
  b.addColorStop(0,color); b.addColorStop(1,color.slice(0,7)+'00');
  c.fillStyle=b; c.fillRect(-1,-1,2,2); c.restore();
}
function hardwood(c){
  const random=rng(1380);
  c.save();
  c.beginPath(); c.rect(-14,-7.5,28,15); c.clip();
  c.fillStyle='#c3905e'; c.fillRect(-14,-7.5,28,15);
  for(let row=0;row<100;row++) {
    const y=-7.5+.15*row;
    let x=-14-2*random();
    while(x<14) {
      const l=1.1+random()*1.65, shift=Math.floor((random()+random()-1)*21);
      const r=222+shift;
      const g=165+shift+Math.floor(random()*7),b=99+shift;
      c.fillStyle='rgb('+r+','+g+','+b+')'; c.fillRect(x+.003,y+.002,l-.004,.146);
      c.fillStyle='#fff6d02b'; c.fillRect(x,y+.004,l,.007);
      c.lineWidth=.005;
      for(let i=0;i<9;i++){
        const a=x+random()*.4*l,t=y+.01+random()*.124,amp=(random()-.5)*.048;
        c.beginPath(); c.moveTo(a,t);
        c.bezierCurveTo(a+l*.2,t+amp,a+l*.34,t-amp,x+l*random(),t);
        c.strokeStyle=random()<.5?'#7a350d2e':'#fff8d134'; c.stroke();
      }
      x+=l;
    }
  }
  glow(c,-6,1,13,9,'#ffe5a831'); glow(c,9,2,10,10,'#ffeece35');
  c.restore();
}
function fillCircle(c,x,y,r,color){
  c.beginPath(); c.arc(x,y,r,0,TAU); c.fillStyle=color; c.fill();
}
function line(c,x,y,xx,yy){
  c.beginPath(); c.moveTo(x,y); c.lineTo(xx,yy); c.stroke();
}
function halfCourt(c) {
  // Positive-x basket. The hooped ends stay symmetric when the floor is flipped.
  const arc=Math.asin(6.6/6.75), courtX=12.425;
  c.beginPath(); c.moveTo(14,6.6);
  c.arc(courtX,0,6.75,Math.PI-arc,Math.PI+arc);
  c.lineTo(14,-6.6);
  c.fillStyle='#fff4ce1e'; c.fill();
  c.strokeStyle='#6e351170'; c.lineWidth=.103; c.stroke();
  c.strokeStyle='#fffef4'; c.lineWidth=.067; c.stroke();
  c.fillStyle='#12203ef8'; c.fillRect(8.2,-2.45,5.8,4.9);
  c.fillStyle='#08142930'; c.fillRect(8.2,0,5.8,2.45);
  c.fillStyle='#df301a'; c.fillRect(13.77,-2.45,.23,4.9);
  c.strokeRect(8.2,-2.45,5.8,4.9);
  for(const side of [-1,1]){
    for(const t of [1.75,2.65,3.6,4.5,5.4]) {
      c.fillStyle=white;
      c.fillRect(14-t,side*2.45,t===2.65?.28:.062,.18*side);
    }
    c.fillStyle=red; c.fillRect(5.7,7.6*side,.1,.28*side);
    c.fillStyle=white; c.fillRect(5.7,7.49*side,.1,.21*side);
  }
  c.beginPath(); c.arc(8.2,0,1.8,Math.PI*.5,Math.PI*1.5); c.stroke();
  c.setLineDash([.23,.25]); c.lineWidth=.049;
  c.beginPath(); c.arc(8.2,0,1.8,Math.PI*1.5,Math.PI*2.5); c.stroke(); c.setLineDash([]);
  c.strokeStyle=white; c.lineWidth=.055;
  c.beginPath(); c.moveTo(12.8,1.25); c.arc(courtX,0,1.25,Math.PI*.5,Math.PI*1.5);
  c.lineTo(12.8,-1.25); c.stroke();
  c.fillStyle=white; c.fillRect(13.95,-7.5,.05,15);
  // Painted baseline trim, with a clear break at the stanchion.
  c.fillStyle=red; c.fillRect(16.09,-7.55,.065,15.1);
  c.save(); c.translate(15.04,0); c.rotate(-Math.PI/2);
  lettering(c,teams[0].city,-4.42,0,4.68,.98,white,.16);
  lettering(c,teams[0].nick,4.44,0,5.34,.98,white,.16);
  c.restore();
  c.fillStyle=red; c.fillRect(14.1,-7.54,2,.074); c.fillRect(14.1,7.47,2,.074);
  glow(c,14.98,.3,1.55,1.14,'#02050dca');
  glow(c,13.3,.2,1.24,.72,'#01031340');
  glow(c,12.42,.13,.55,.37,'#00000028');
}
export function courtTexture() {
  const red=teams[0].color;
  const unit=96, c=surface(33*unit,19*unit);
  c.translate(c.canvas.width*.5,c.canvas.height*.5); c.scale(unit,unit);
  c.fillStyle='#0c1628'; c.fillRect(-16.5,-9.5,33,19);
  c.fillStyle='#152341'; c.fillRect(-16.18,-9.18,32.36,18.36);
  c.fillStyle=ink; c.fillRect(-15.95,-8.94,31.9,17.88);
  c.fillStyle=navy; c.fillRect(-15.83,-8.85,31.66,17.7);
  c.fillStyle=red; c.fillRect(-16.12,-9.1,32.24,.06); c.fillRect(-16.12,9.04,32.24,.06);
  hardwood(c);
  for(let i=0;i<2;i++) {
    c.save(); c.rotate(i*Math.PI); halfCourt(c);
    c.lineWidth=.065; c.strokeStyle=white;
    line(c,-14.04,7.5,14.04,7.5); line(c,0,1.8,0,7.75);
    mark(c,-6.75,5.99,3.12,.38,'#172039d9','#df2f17ef');
    lettering(c,teams[0].city+'  '+teams[0].nick,0,8.33,6.55,.52,white,.19);
    for(const x of [-12.5,12.5]) speed(c,x-.52,8.26,.56,red);
    c.restore();
  }
  fillCircle(c,0,0,1.88,navy);
  fillCircle(c,0,0,1.827,white);
  fillCircle(c,0,0,1.754,navy);
  fillCircle(c,0,0,1.665,red);
  fillCircle(c,0,0,1.59,navy);
  drawCrest(c,0,0,4.25);
  // Diffuse reflections in the lacquer. The dark key gets the same finish as the hardwood.
  c.save();
  c.beginPath(); c.rect(-14,-7.5,28,15); c.clip();
  for(const x of [-12.2,-7.2,7.2,12.2]){
    glow(c,x,-2.7,3.1,7.8,'#fffce42b');
    glow(c,x,1.7,2.4,3.7,'#fffbea16');
    for(let j=-1;j<=1;j++)glow(c,x+.37*j,-3.9,.3,2.08,'#fffef61e');
  }
  const light=c.createLinearGradient(0,-7.5,0,7.5);
  light.addColorStop(0,'#fb531512'); light.addColorStop(.16,'#fff8e00a');
  light.addColorStop(.5,'#fffadc00'); light.addColorStop(.84,'#fff6d306'); light.addColorStop(1,'#e3691809');
  c.fillStyle=light; c.fillRect(-14,-7.5,28,15);
  c.restore();
  return c.canvas;
}

function texture(canvas,aniso=2) {
  const t=new T.CanvasTexture(canvas);
  t.colorSpace=T.SRGBColorSpace; t.anisotropy=aniso;
  return t;
}
function add(scene,geometry,material,x=0,y=0,z=0){
  const mesh=new T.Mesh(geometry,material); mesh.position.set(x,y,z); scene.add(mesh); return mesh;
}
function screen(scene,w,h,x,y,z,angle,mat) {
  const m=add(scene,new T.PlaneGeometry(w,h),mat,x,y,z); m.rotation.y=angle;
  return m;
}
function billboards(inverted=false,spot=0) {
  const c=surface(2048,96);
  const stripe=inverted?teams[0].color:ink, bg=inverted?ink:teams[0].color;
  c.fillStyle=bg; c.fillRect(0,0,2048,96);
  polygon(c,stripe,[654,0,1450,0,1394,96,598,96]);
  polygon(c,white,[652,0,673,0,617,96,596,96]);
  polygon(c,white,[1431,0,1452,0,1396,96,1375,96]);
  for(let i=0;i<5;i++) {
    c.globalAlpha=.34-i*.043;
    speed(c,461-104*i,48,108,white); speed(c,1457+104*i,48,108,white);
  }
  c.globalAlpha=1;
  c.fillStyle='#00000047'; c.fillRect(0,0,2048,96);
  if(spot){
    // Fictional club campaigns alternate with the home sponsor.
    const slogan=spot===1?teams[0].nick+'   BASKETBALL':teams[0].city+'   BASKETBALL   CLUB';
    const side=spot===1?teams[0].nick+'  TV':teams[0].nick+'  LAB';
    for(const x of [305,1743]){
      speed(c,x-212,48,55,white);
      lettering(c,side,x+41,48,321,43,white,.23);
    }
    drawCrest(c,760,48,88);lettering(c,slogan,1065,48,493,41,white,.16);
  }else{
    mark(c,302,47,398,48,white,inverted?red:white);
    mark(c,1752,47,398,48,white,inverted?red:white);
    drawCrest(c,768,48,100); lettering(c,teams[0].city+' '+teams[0].nick,1058,48,427,40,white,.22);
  }
  for(let j=1;j<96;j+=4){c.fillStyle='#04070f44';c.fillRect(0,j,2048,1)}
  return c.canvas;
}
function staticGeometry() {
  const pos=[],col=[],idx=[];
  const cache=new Map();
  function quad(a,b,c,d,color,gain=1) {
    let clr=cache.get(color);
    if(!clr){clr=new T.Color(color); cache.set(color,clr)}
    const n=pos.length/3;
    pos.push(...a,...b,...c,...d);
    for(let i=0;i<4;i++)col.push(clr.r*gain,clr.g*gain,clr.b*gain);
    idx.push(n,n+1,n+2,n,n+2,n+3);
  }
  function install(scene){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('color',new T.Float32BufferAttribute(col,3)); g.setIndex(idx);
    add(scene,g,new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true}));
  }
  return {quad,install};
}
// All floodlights share one texture and draw call, facing the court.
function courtsideLights(scene) {
  const c=surface(512,128);
  glow(c,256,64,256,64,'#7fbbf467');
  glow(c,256,64,204,29,'#cde9ffaa');
  for(let i=0;i<8;i++){
    const x=128+i*34;
    c.fillStyle='#cae0f7';c.fillRect(x,51,23,26);
    c.fillStyle='#fffefa';c.fillRect(x+2,52,19,24);
    c.fillStyle='#afc8e9';c.fillRect(x,63,23,2);
  }
  const lights=new T.MeshBasicMaterial({map:texture(c.canvas),transparent:true,depthWrite:false});
  const pos=[],uv=[],idx=[];
  function bank(x,z,dx,dz){
    const n=pos.length/3,y=10.75;
    pos.push(x-dx,y-.93,z-dz,x+dx,y-.93,z+dz,x+dx,y+.93,z+dz,x-dx,y+.93,z-dz);
    uv.push(0,0,1,0,1,1,0,1);idx.push(n,n+1,n+2,n,n+2,n+3);
  }
  for(const s of [-1,1]){
    for(const x of [-12,-6,0,6,12])bank(x,s*19.5,-s*3.4,0);
    for(const z of [-6,0,6])bank(s*26.5,z,0,3.4*s)
  }
  const strip=new T.BufferGeometry();
  strip.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  strip.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  strip.setIndex(idx);
  add(scene,strip,lights);
}

// Evaluate the ceiling and court-side reflections in court coordinates.
// One texture sample per floor pixel, no offscreen scene pass.
function courtFinish(beat) {
  const wood=new T.MeshBasicMaterial({map:texture(courtTexture(),4)});
  wood.onBeforeCompile=shader=>{
    shader.uniforms.fxScore=beat;
    shader.fragmentShader='uniform vec2 fxScore;\n'+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      vec2 floorXZ=(vMapUv-.5)*vec2(33.,-19.);
      vec3 ray=vec3(floorXZ.x,0.,floorXZ.y)-cameraPosition;
      vec2 sky=floorXZ+ray.xz*(10.75/max(.55,-ray.y));
      // Project a softly diffused bank and its tighter specular core.
      vec2 bankDist=min(vec2(abs(abs(sky.y)-19.5),abs(abs(sky.x)-26.5))+
        max(vec2(0.),abs(sky)-vec2(13.55,7.55)),vec2(220.));
      vec2 across=max(abs(mod(sky+3.,6.)-3.)-1.08,0.);
      vec2 glare=1./(1.+bankDist*bankDist*.16+across*across*1.4);
      vec2 hot=1./(1.+bankDist*bankDist*.97+across*across*4.8);
      float sheen=clamp(dot(ray.xz,ray.xz)/max(1.,dot(ray,ray)),0.,1.);
      diffuseColor.rgb+=vec3(.84,.92,1.)*(.010+.085*sheen)*
        dot(glare*.42+hot,vec2(1.));
      // Trace soft spills from the baseline and sideline LED boards.
      vec2 edge=max(vec2(0.),abs(floorXZ)-vec2(11.5,5.37));
      float spill=dot(min(edge,vec2(4.4,3.85)),edge)*.00145;
      vec3 led=mix(vec3(.16,.49,1.),vec3(1.,.255,.065),step(0.,fxScore.y));
      diffuseColor.rgb+=spill*(vec3(.35,.2,.22)+led*fxScore.x*1.75);
    `);
  };
  return wood
}
function ledDisplay(inverted,beat){
  const spots=[0,1,2].map(i=>texture(billboards(i===1?!inverted:inverted,i)));
  const mat=new T.MeshBasicMaterial({map:spots[0]});
  const wipe={value:3};
  mat.userData.cycle=time=>{
    const shift=time+(inverted?3.6:0);
    mat.map=spots[Math.floor(shift/7.2)%3]||spots[0];
    wipe.value=(shift%7.2)*1.23;
  };
  mat.onBeforeCompile=shader=>{
    shader.uniforms.fxScore=beat;shader.uniforms.ribbon=wipe;
    shader.fragmentShader='uniform float ribbon;uniform vec2 fxScore;\n'+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      float sweep=abs(vMapUv.x+.025*vMapUv.y-ribbon+.12);
      diffuseColor.rgb+=vec3(.31,.35,.52)*(1.-smoothstep(.01,.13,sweep));
      if(fxScore.x>0.){
        float x=abs((vMapUv.x-.5)*2.)+.054*(.5-vMapUv.y);
        float d=x-(abs(fxScore.y)-1.)*2.12+.1;
        float peak=1.-smoothstep(.0,.12,abs(d));
        float echo=1.-smoothstep(.0,.038,abs(d+.205));
        vec3 team=mix(vec3(.12,.48,1.),vec3(1.,.36,.08),step(0.,fxScore.y));
        diffuseColor.rgb+=fxScore.x*(team*(.13+.62*peak+.45*echo)+vec3(.31)*peak);
      }
    `);
  };
  return mat
}

function stands(scene,fans,beat) {
  const shell=staticGeometry(), quad=shell.quad, rand=rng(8341);
  const path=[];
  // One continuous bank wrapping around the two basket ends.
  path.push([-18.6,13,-1,0]);
  for(let j=0;j<=8;j++){
    const a=Math.PI*.5*j/8;
    path.push([-12.8-5.8*Math.cos(a),-5.55-5.8*Math.sin(a),-Math.cos(a),-Math.sin(a)]);
  }
  for(let j=0;j<=8;j++){
    const a=Math.PI*.5*j/8;
    path.push([12.8+5.8*Math.sin(a),-5.55-5.8*Math.cos(a),Math.sin(a),-Math.cos(a)]);
  }
  path.push([18.6,13,1,0]);
  function shellPoint(pt,d,h){return [pt[0]+pt[2]*d,h,pt[1]+pt[3]*d]}
  function band(d,y,d2,y2,color){
    for(let i=0;i<path.length-1;i++){
      const a=path[i],b=path[i+1];
      quad(shellPoint(a,d,y),shellPoint(b,d,y),shellPoint(b,d2,y2),shellPoint(a,d2,y2),color);
    }
  }
  const fanClothes=['#1e304a','#576379','#182842','#c0bfc1','#a32925','#242f46','#10192f','#566688','#7e232b','#1e2d4e','#cf3928','#26324e','#e3e6ef','#23324a','#2d3f56','#142e43','#441722','#1d2842','#aaacac'];
  const skin=['#dfa477','#b66f4d','#fbc39a','#8d513a','#dd9a74','#794838'];
  function spectator(x,y,z,tx,tz,gain){
    const ww=.93+rand()*.28,hh=.83+rand()*.32;
    const face=skin[Math.floor(rand()*skin.length)];
    const shirt=fanClothes[Math.floor(rand()*fanClothes.length)];
    function p(t,h,d=0){return [x+tx*t*ww-tz*d,y+h*hh,z+tz*t*ww+tx*d]}
    function q(a,b,c,d,color,f=1){quad(p(...a),p(...b),p(...c),p(...d),color,gain*f)}
    q([-.25,0],[.25,0],[.215,.47],[.12,.53],shirt,.72);
    q([-.25,0],[.12,.53],[-.13,.53],[-.21,.47],shirt,.86);
    q([-.215,.47],[.215,.47],[.145,.535,-.15],[-.145,.535,-.15],shirt,1.12);
    q([-.23,.06,.05],[-.19,.4,.03],[-.13,.38,.07],[-.13,.07,.09],shirt,.36);
    q([.23,.06,.05],[.19,.4,.03],[.13,.38,.07],[.13,.07,.09],shirt,.41);
    q([-.095,.48,.06],[.095,.48,.06],[.12,.66,.025],[-.12,.66,.025],face,.92);
    q([-.12,.66,.025],[.12,.66,.025],[.075,.74,-.08],[-.075,.74,-.08],rand()<.12?red:'#151620',1.05);
    if(rand()<.13) {
      const s=rand()<.5?1:-1;
      q([s*.18,.32,.02],[s*.27,.32,.02],[s*.37,.81,.08],[s*.31,.82,.08],face,.7);
    }
    if(rand()<.065)q([-.024,.285,.08],[.024,.285,.08],[.024,.373,.08],[-.024,.373,.08],'#d2ecff',2.5);
  }
  function row(depth,y,r,brightness){
    for(let i=0;i<path.length-1;i++){
      const a=shellPoint(path[i],depth,y), b=shellPoint(path[i+1],depth,y);
      const length=Math.hypot(b[0]-a[0],b[2]-a[2]),tx=(b[0]-a[0])/length,tz=(b[2]-a[2])/length;
      const n=Math.ceil(length/.595);
      for(let j=0;j<n;j++) {
        const t=(j+.5)/n*length;
        const x=a[0]+t*tx,z=a[2]+t*tz;
        if((i===9&&Math.abs(Math.abs(x)-7.5)<.58)||(Math.abs(tx)<.01&&Math.abs(z-1.5)<.64)){
          if(r%2===0)quad([x-.27*tx,y+.025,z-.27*tz],[x+.27*tx,y+.025,z+.27*tz],
            [x+.27*tx+.047*tz,y+.025,z+.27*tz-.047*tx],[x-.27*tx+.047*tz,y+.025,z-.27*tz-.047*tx],'#607085');
          continue;
        }
        if(rand()<.067) continue;
        spectator(x,y+rand()*.105,z,tx,tz,brightness*(.46+rand()*.76));
      }
    }
  }
  band(0,-.04,0,.52,ink);
  for(let r=0;r<15;r++){
    const d=r*.765+(r>=10?.9:0), y=.52+r*.435+(r>=10?1.38:0);
    band(d,y,d+.765,y,'#24314a'); band(d+.765,y,d+.765,y+.435,'#0d182c');
    band(d,y+.01,d+.04,y+.01,'#35415a');
    if(!fans?.naturalWidth)row(d+.35,y+.23,r,.35-r*.016);
  }
  const railY=4.87;
  band(7.65,railY,7.22,railY+.18,navy);
  band(7.22,railY+.18,7.22,railY+1.27,'#192538');
  band(7.22,railY+1.27,8.55,railY+1.38,ink);
  band(7.2,railY+.23,7.2,railY+.27,red);
  band(7.2,railY+1.13,7.2,railY+1.16,'#6981a7');
  band(12.375,8.4,12.375,18,'#080e19');
  shell.install(scene);
  if(fans?.naturalWidth){
    const map=texture(fans,4);
    map.wrapS=T.MirroredRepeatWrapping;
    const material=new T.MeshBasicMaterial({map,color:'#c0c8de'});
    // Curved upper and lower banks follow the actual tier geometry.
    for(const [depth,y,end,high,uvLo,uvHi] of [[-.5,.44,5.73,5.43,0,.69],[7.8,6.2,12.28,11.2,.52,1]]){
      const pos=[],uv=[],idx=[];
      let along=0;
      for(let i=0;i<path.length;i++){
        if(i)along+=Math.hypot(path[i][0]-path[i-1][0],path[i][1]-path[i-1][1]);
        pos.push(...shellPoint(path[i],depth,y),...shellPoint(path[i],end,high));
        uv.push(along/29,uvLo,along/29,uvHi);
        const n=i*2;if(i)idx.push(n-2,n,n+1,n-2,n+1,n-1);
      }
      // Single sided front bank for reverse-angle shots and the orbit tool.
      const base=pos.length/3;
      for(const s of [1,-1]){
        pos.push(s*(18.6+depth),y,11.35+depth,s*(18.6+end),high,11.35+end);
        const u=(1-s)*.75;
        uv.push(u,uvLo,u,uvHi)
      }
      idx.push(base,base+2,base+3,base,base+3,base+1);
      const bank=new T.BufferGeometry();
      bank.setAttribute('position',new T.Float32BufferAttribute(pos,3));bank.setAttribute('uv',new T.Float32BufferAttribute(uv,2));bank.setIndex(idx);
      add(scene,bank,material,0,0,0);
    }
  }
  const ad1=ledDisplay(false,beat), ad2=ledDisplay(true,beat);
  courtsideLights(scene);
  screen(scene,32.46,.794,0,.47,9.44,Math.PI,ad1);
  screen(scene,36,.83,0,railY+.71,18.54,Math.PI,ad2);
  const body=new T.MeshBasicMaterial({color:'#090f1f'});
  function board(x,z,width,angle,mat){
    const chassis=add(scene,new T.BoxGeometry(width,.93,.28),body,x,.455,z); chassis.rotation.y=angle;
    screen(scene,width-.032,.794,x+Math.sin(angle)*.146,.47,z+Math.cos(angle)*.146,angle,mat);
  }
  board(-8.37,-9.58,16.72,0,ad1); board(8.37,-9.58,16.72,0,ad1);
  for(const side of [-1,1]){
    board(16.84*side,-5.5,7.85,-side*Math.PI/2,ad2);
    board(16.84*side,5.5,7.85,-side*Math.PI/2,ad2);
    screen(scene,18.27,.83,25.8*side,railY+.71,3.82,-side*Math.PI/2,ad2);
  }
  screen(scene,25.58,.83,0,railY+.71,-18.54,0,ad2);
  const cheers=firstRows(scene,beat,rng(7614));
  const display=gameBoard();
  const boardMap=texture(display.canvas,4);
  const live=new T.MeshBasicMaterial({map:boardMap});
  // The centre board and end boards sit on the fascia above the lower
  // tier, clear of the bench and all on-court camera positions.
  screen(scene,10.32,2.22,0,5.66,-17.88,0,live).name='Centre scoreboard';
  for(const s of [-1,1])
    screen(scene,8.84,1.9,25.08*s,5.66,0,-s*Math.PI/2,live).name='End scoreboard';
  return (time,g)=>{
    cheers(time);
    ad1.userData.cycle(time);ad2.userData.cycle(time);
    live.color.setScalar(1+.3*beat.value.x);
    if(display.update(g))boardMap.needsUpdate=true;
  };
}

// Each row is shared by both windings. Keep the twelve hooks fixed to
// the ring, while a travelling wave pushes out and twists the lower rows.
function rimNet(scene,side,rim) {
  const pivot=new T.Group();
  pivot.position.set(side*12.663,3.05,0);
  rim.position.set(-side*.238,0,0);
  pivot.add(rim);
  scene.add(pivot);
  const radius=[.226,.194,.157,.139,.132],knots=[],links=[];
  for(let j=0;j<5;j++)for(let i=0;i<12;i++){
    const a=(i+j*.5)*TAU/12,n=j*12+i;
    knots.push(new T.Vector3(Math.cos(a),0,Math.sin(a)));
    if(j)links.push(n-12,n,n-12+(i===11?-11:1),n);
  }
  const net=new T.InstancedMesh(new T.CylinderGeometry(.006,.006,1,4,1,true),
    new T.MeshBasicMaterial({color:'#fbfbff'}),links.length/2);
  net.position.copy(rim.position);
  net.instanceMatrix.setUsage(T.DynamicDrawUsage);
  net.boundingSphere=new T.Sphere(new T.Vector3(0,-.29,0),.66);
  pivot.add(net);
  const obj=new T.Object3D(),down=new T.Vector3(0,-1,0),dir=new T.Vector3();
  const pts=knots.map(p=>p.clone());
  let active=true;
  return (t,power,miss)=>{
    const rest=t<0||t>.72;
    if(rest&&!active)return;
    active=!rest;
    const age=rest?0:t;
    const spring=Math.exp(-age*14)*Math.sin(age*30);
    pivot.rotation.z=side*(power?.25:miss?.034:.008)*spring;
    const effort=rest?0:miss?.19:1;
    for(let j=0;j<5;j++){
      const w=j*.25,a=Math.max(0,age-w*.082);
      const wave=effort*w*Math.exp(-a*6.6)*Math.sin(a*23);
      const sway=effort*w*w*Math.exp(-a*5.9)*Math.sin(a*15);
      const angle=wave*.56,cr=Math.cos(angle),sr=Math.sin(angle);
      const r=radius[j]+wave*.067;
      const x=side*sway*.17,z=-sway*.046;
      const height=-j*.106-.011-wave*.148;
      for(let i=j*12;i<j*12+12;i++){
        const k=knots[i];
        pts[i].set(x+r*(k.x*cr-k.z*sr),height,z+r*(k.z*cr+k.x*sr));
      }
    }
    for(let i=0;i<links.length;i+=2){
      const a=pts[links[i]],b=pts[links[i+1]];
      obj.position.copy(a).lerp(b,.5);obj.scale.y=dir.subVectors(b,a).length();
      obj.quaternion.setFromUnitVectors(down,dir.normalize());obj.updateMatrix();
      net.setMatrixAt(i/2,obj.matrix);
    }
    net.instanceMatrix.needsUpdate=true;
  }
}
function hoopAssembly(scene,beat) {
  const paint=surface(128,128);
  paint.fillStyle=navy; paint.fillRect(0,0,128,128); drawCrest(paint,64,64,117);
  const cushion=new T.MeshBasicMaterial({map:texture(paint.canvas)});
  const clock=surface(192,128),display=texture(clock.canvas);
  display.generateMipmaps=false;
  display.minFilter=T.LinearFilter;
  const digits=new T.MeshBasicMaterial({map:display});
  const glass=surface(256,144);
  const tint=glass.createLinearGradient(0,0,0,144);
  tint.addColorStop(0,'#c9e9ff45');tint.addColorStop(1,'#97b7d321');
  glass.fillStyle=tint;glass.fillRect(0,0,256,144);
  polygon(glass,'#f8feff22',[78,0,111,0,28,144,-5,144]);
  polygon(glass,'#ffffff29',[117,0,125,0,42,144,34,144]);
  polygon(glass,'#ffffff13',[243,0,264,0,181,144,160,144]);
  const panes=new T.MeshBasicMaterial({map:texture(glass.canvas),transparent:true,depthWrite:false,side:T.DoubleSide});
  const rimMat=new T.MeshLambertMaterial({color:'#ff4917',emissive:'#a52400'});
  // Construction and glass are different layers. A baseline camera can
  // look through the pane without looking through the bulky steel tower.
  const nets=[],racks=[];
  const unit=new T.BoxGeometry(1,1,1),steel=new T.MeshLambertMaterial();
  const enamel=new T.MeshBasicMaterial();
  const rearGlass=panes.clone();rearGlass.opacity=.47;
  const rearPaint=enamel.clone();
  rearPaint.transparent=true;rearPaint.opacity=.86;rearPaint.depthWrite=false;
  function fittings(group,boxes,material){
    const mesh=new T.InstancedMesh(unit,material,boxes.length),obj=new T.Object3D();
    boxes.forEach(([x,y,z,w,h,l,color,angle],i)=>{
      obj.position.set(x,y,z);obj.scale.set(w,h,l);obj.rotation.z=angle;obj.updateMatrix();
      mesh.setMatrixAt(i,obj.matrix);mesh.setColorAt(i,new T.Color(color));
    });
    group.add(mesh);
    return mesh
  }
  for(const s of [-1,1]){
    const axis=12.82*s,boards=new T.Group(),frame=new T.Group();
    boards.name='Stanchion '+s;frame.name='Backboard '+s;
    scene.add(boards,frame);
    const support=[],marks=[];
    const box=(x,y,z,w,h,l,color,angle=0)=>support.push([x,y,z,w,h,l,color,angle]);
    const stripe=(x,y,z,w,h,l,color)=>marks.push([x,y,z,w,h,l,color,0]);
    box(15.74*s,.15,0,2.04,.30,1.26,'#11192b');
    box(15.44*s,.88,0,1.42,1.66,1.05,'#202d45');
    box(15.44*s,1.67,0,1.42,.13,1.06,red);
    box(14.81*s,.97,0,.28,1.94,1.15,navy);
    box(14.81*s,1.87,0,.29,.15,1.16,'#f73820');
    box(14.81*s,.16,0,.29,.11,1.16,'#f73820');
    screen(boards,.88,.88,14.66*s,1.0,0,-s*Math.PI/2,cushion);
    screen(boards,.82,.82,15.52*s,.91,.53,0,cushion);
    box(14.35*s,2.46,0,.50,2.16,.54,'#16243d',s*.55);
    box(14.79*s,2.45,0,.16,2.28,.29,'#61728b',s*.66);
    box(13.51*s,3.32,0,1.44,.27,.43,'#132038');
    box(13.51*s,3.49,0,1.44,.07,.43,'#fa3f26');
    for(const z of [-.36,.36])box(13.15*s,3.61,z,.79,.072,.079,'#a2acbe',-s*.64);
    const pane=screen(frame,1.8,1.05,axis,3.425,0,-s*Math.PI/2,panes);
    stripe(axis,2.916,0,.122,.093,1.86,'#f13e22');
    stripe(axis,3.965,0,.076,.043,1.86,'#e9eef5');
    for(const z of [-1,1]) {
      stripe(axis,3.43,z*.905,.066,.99,.045,'#e5edf7');
      stripe(12.805*s,3.263,z*.289,.04,.45,.036,'#fffef2');
    }
    for(const y of [3.05,3.49]) stripe(12.805*s,y,0,.04,.035,.60,'#fffef2');
    stripe(s*12.717,3.042,0,.188,.053,.167,'#fc380e');
    stripe(s*12.75,2.998,0,.12,.091,.136,'#b42711');
    const rim=add(scene,new T.TorusGeometry(.228,.022,8,36),rimMat,s*12.425,3.05,0);
    rim.rotation.x=Math.PI/2;
    nets.push(rimNet(scene,s,rim));
    box(12.97*s,3.98,0,.123,.74,.115,'#1a253a');
    box(12.97*s,4.384,0,.415,.49,.69,'#050915');
    screen(boards,.635,.425,12.758*s,4.384,0,-s*Math.PI/2,digits);
    for(const side of [-1,1])screen(boards,.415,.34,12.97*s,4.384,side*.35,side>0?0:Math.PI,digits);
    fittings(boards,support,steel);
    const trim=fittings(frame,marks,enamel);
    // Draw the paint after the tinted pane when both are translucent.
    trim.renderOrder=1;
    racks.push({boards,pane,trim});
  }
  function face({boards,pane,trim},reverse){
    boards.visible=!reverse;
    pane.material=reverse?rearGlass:panes;
    trim.material=reverse?rearPaint:enamel;
  }

  let shown=-1,shownTime=-1,pulseAt=-2,pulseSide=0;
  return (time,shotClock,ball,ghost=false,behindGlass=false,g)=>{
    face(racks[0],ghost);
    face(racks[1],behindGlass);
    if(time<pulseAt)pulseAt=-2;
    // Clock and shot timer share one small texture. Redraw only when a
    // visible digit changes, including the last five seconds in tenths.
    const left=Math.max(0,Math.min(99,shotClock??24));
    const seconds=left<5?Math.ceil(left*10)/10:Math.ceil(left);
    const remaining=g&&!g.training&&Number.isFinite(g.clock)?Math.ceil(g.clock):-1;
    if(seconds!==shown||remaining!==shownTime){
      shown=seconds;shownTime=remaining;
      clock.fillStyle='#05070c';clock.fillRect(0,0,192,128);
      const dual=remaining>=0;
      if(dual){
        const time=Math.floor(remaining/60)+':'+String(remaining%60).padStart(2,'0');
        lettering(clock,time,96,20,93,26,'#ffcb6e');
      }
      const small=seconds<5;
      clock.shadowBlur=7;clock.shadowColor='#ff351a';
      lettering(clock,small?seconds.toFixed(1):String(seconds).padStart(2,'0'),
        96,dual?81:64,small?155:122,dual?75:90,'#ff4828');
      clock.shadowBlur=0;display.needsUpdate=true;
    }
    // Use the actual scoring flight instead of proximity. A rim-out
    // or a rebound never lights the signs. Replays reconstruct the same
    // response even when the viewer seeks backwards through a basket.
    const f=g?.flight;
    let t=-1,side=0,miss=false,power=false;
    if(f){
      side=Math.sign(f.x0);
      if(g.phase==='drop'){
        t=f.time;power=f.finish==='dunk';
      }else if(g.phase==='inbound'&&f.fromGoal){
        t=.419+f.time;
      }else if(g.phase==='rebound'&&!f.blocked&&(f.iron||Math.hypot(Math.abs(f.x0)-12.425,f.z0)<.26)){
        t=f.time;miss=true;
      }
    }else if(!g&&ball){
      if(ball.y<3.12&&ball.y>2.72&&Math.hypot(Math.abs(ball.x)-12.425,ball.z)<.14&&time-pulseAt>.45){
        pulseAt=time;pulseSide=Math.sign(ball.x)
      }
      t=time-pulseAt;side=pulseSide;
    }
    const light=t>=0&&t<.71&&!miss ? Math.min(1,t*13,(.71-t)*3.1) : 0;
    beat.value.set(light,side*(1+Math.max(t,0)));
    nets[0](side<0?t:-1,power,miss);
    nets[1](side>0?t:-1,power,miss);
  };
}
export function makeArena(scene,fans) {
  const floor=add(scene,new T.PlaneGeometry(62,61),new T.MeshBasicMaterial({color:'#0d1625'}),0,-.022,0);
  floor.rotation.x=-Math.PI*.5;
  const beat={value:new T.Vector2()};
  const court=add(scene,new T.PlaneGeometry(33,19),courtFinish(beat));
  court.rotation.x=-Math.PI*.5;
  const show=stands(scene,fans,beat);
  const hoops=hoopAssembly(scene,beat),benches=makeSidelines(scene);
  function update(time,shotClock,ball,ghost,behindGlass,g){
    hoops(time,shotClock,ball,ghost,behindGlass,g);
    show(time,g);
    benches.update(g,time)
  }
  update(0,24);
  return {update};
}
