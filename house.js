import * as T from './three.module.js';
import {teams} from './league.js';

// The banks share one mesh and a single clock. A vertex on a raised arm
// carries the distance from its shoulder, so the hand leads the wave.
export function firstRows(scene,beat,random){
  const vertices=[],pigment=[],motion=[],index=[];
  const skin=[0xe8b68a,0xbc704b,0xffc698,0x915942,0xef9e70,0xb47c66];
  const kit=[0xd13c29,0x435374,0x233352,0xe4e6f8,0x98444c,0x111f31,0x7b98ba,0xde3928];
  const pick=list=>list[Math.floor(random()*list.length)];
  function fan(x,z,tx,tz){
    const phase=random()*6.28,energy=random(),base=.56+random()*.1;
    const tall=.91+random()*.19,shine=.24+random()*.28;
    const jersey=pick(kit),face=pick(skin),hair=random()<.19?0xdb322b:0x141827;
    function strip(color,shade,a,b,u,v,l,r,h,d,reach=0,extent=0){
      const i=vertices.length/3,c=new T.Color(color).multiplyScalar(shine*shade);
      for(const [w,y,t] of [[a,u,reach],[b,u,reach],[r,v,extent],[l,v,extent]]){
        vertices.push(x+tx*w-tz*d,base+y*tall,z+tz*w+tx*d);
        pigment.push(c.r,c.g,c.b);
        motion.push(phase,energy,t,h);
      }
      index.push(i,i+1,i+2,i,i+2,i+3);
    }
    strip(jersey,.7,-.19,.19,0,.44,-.232,.232,0,0);
    strip(jersey,1.2,-.232,.232,.44,.53,-.13,.13,0,0);
    strip(jersey,1.7,-.09,.09,.29,.335,-.09,.09,0,.015);
    strip(face,.7,-.056,.056,.47,.58,-.063,.063,0,.02);
    strip(face,1,-.061,.061,.53,.68,-.107,.107,0,.04);
    strip(face,.61,.014,.061,.53,.68,.035,.107,0,.045);
    strip(hair,1,-.111,.11,.665,.745,-.085,.078,0,.052);
    strip(hair,.9,-.085,.078,.745,.781,-.042,.036,0,.052);
    strip(0x301d28,.89,-.064,.064,.627,.645,-.082,.082,0,.056);
    for(const s of [-1,1]){
      strip(jersey,.88,s*.143,s*.24,.424,.506,s*.165,s*.269,s,.063,0,.17);
      strip(face,.84,s*.188,s*.261,.501,.557,s*.201,s*.272,s,.064,.17,.403);
      strip(face,1.25,s*.195,s*.273,.554,.638,s*.196,s*.279,s,.068,.403,.501);
    }
  }
  for(let j=-20;j<=20;j++)if(Math.abs(j)!==12)fan(.617*j,-10.51,1,0);
  for(const side of [-1,1])for(let j=-12;j<=12;j++)if(Math.abs(j)!==3)
    fan(side*17.68,.608*j,0,side);
  const g=new T.BufferGeometry();
  for(const [name,buffer,size] of [['position',vertices,3],['color',pigment,3],['motion',motion,4]])
    g.setAttribute(name,new T.Float32BufferAttribute(buffer,size));
  g.setIndex(index);
  const time={value:0};
  const m=new T.ShaderMaterial({
    vertexColors:true,side:T.DoubleSide,uniforms:{gameTime:time,beat},
    vertexShader:`
      uniform float gameTime;
      uniform vec2 beat;
      attribute vec4 motion;
      varying vec3 cloth;
      void main(){
        float phase=motion.x, energy=motion.y;
        float wave=sin(gameTime*(2.07+.88*energy)+phase);
        float cheer=smoothstep(.03,.87,beat.x)*(.63+.37*energy);
        float activeFan=smoothstep(.66,.94,energy);
        float up=clamp(cheer+activeFan*(.75+.24*wave),0.,1.);
        vec3 along=abs(position.x)<14.?vec3(1.,0.,0.):vec3(0.,0.,sign(position.x));
        vec3 p=position;
        float tip=motion.z;
        float sway=.035*wave+.106*cheer*sin(gameTime*9.+phase);
        p+=along*(sway*max(0.,p.y-.63)+tip*(motion.w*mix(-.28,.197,up)+up*.27*wave));
        p.y+=tip*mix(-1.,.735,up)+.013*wave+.23*cheer*(.77+.23*wave);
        vec3 spill=mix(vec3(.061,.117,.22),vec3(.22,.071,.036),step(0.,beat.y));
        cloth=color*(1.+.57*cheer)+spill*beat.x;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        // Reverse baseline and courtside camera positions must stay
        // clear of the row they are shooting over.
        float aisle=abs(position.x)<14.?cameraPosition.z+10.51:
          17.68-sign(position.x)*cameraPosition.x;
        if(aisle<1.08 && cameraPosition.y<3.45)gl_Position=vec4(0.,0.,2.,1.);
      }
    `,
    fragmentShader:`
      varying vec3 cloth;
      void main(){
        gl_FragColor=vec4(cloth,1.);
        #include <colorspace_fragment>
      }
    `
  });
  const spectators=new T.Mesh(g,m);
  spectators.name='Courtside supporters';
  scene.add(spectators);
  return t=>time.value=t;
}

// Shared by the hardware and software paths. Updating only on a changed
// digit keeps a full texture upload out of the animation loop.
export function gameBoard(){
  const canvas=document.createElement('canvas');
  canvas.width=1024;canvas.height=220;
  const c=canvas.getContext('2d');
  const title=(text,x,y,size,col,max)=>{
    c.fillStyle=col;c.font='900 '+size+'px "DejaVu Sans", sans-serif';
    c.textAlign='center';c.textBaseline='middle';c.fillText(text,x,y,max);
  };
  let last='';
  function update(g){
    const away=Number(g?.players?.[5]?.data?.id?.[1])||1;
    const quarter=g?.quarter||1, clock=Math.max(0,Math.ceil(g?.clock??90));
    const home=g?.score?.[0]??0,guest=g?.score?.[1]??0;
    const next=[away,quarter,clock,home,guest,g?.training].join('/');
    if(last===next)return false;
    last=next;
    const color=teams[away]?.color||'#39b7ff';
    c.fillStyle='#070c19';c.fillRect(0,0,1024,220);
    c.fillStyle='#253550';c.fillRect(4,4,1016,212);
    c.fillStyle='#080e1c';c.fillRect(9,9,1006,202);
    for(const [x,tint,team,score] of [[186,teams[0].color,teams[0].city,home],[838,color,teams[away]?.city||'AWAY',guest]]){
      c.fillStyle=tint;c.fillRect(x-168,15,336,44);
      title(team,x,40,40,'#090d18',307);
      title(String(score).padStart(2,'0'),x,143,148,'#fffafa',299);
      c.fillStyle=tint;c.fillRect(x-168,197,336,5);
    }
    title(g?.training?'PRACTICE':quarter>4?'OT '+(quarter-4):'Q'+quarter,512,56,50,'#f2f6ff',257);
    const digits=Math.floor(clock/60)+':'+String(clock%60).padStart(2,'0');
    title(g?.training?'LIVE':digits,512,144,91,clock<10?'#ff5642':'#ffcb6a',275);
    c.fillStyle='#03091822';
    for(let j=1;j<220;j+=5)c.fillRect(0,j,1024,1);
    return true;
  }
  update();
  return {canvas,update};
}
