import {frameInsert,replayFraming,launchFraming} from './angles.js';
import {armLength} from './players.js';
import {Vector3,MathUtils} from './three.module.js';
const {clamp,radToDeg}=MathUtils;
const blend=(from,to,k)=>from+(to-from)*k;
const vfov=(span,dist)=>radToDeg(2*Math.atan(span*.5/dist));
const ease=t=>t*t*(3-2*t);
class Spring {
 constructor(){this.x=0;this.v=0}
 step(target,rate,dt,snap){
  if(snap){this.x=target;this.v=0;return target}
  const e=Math.exp(-dt*rate),gap=this.x-target,offset=(this.v+gap*rate)*dt;
  this.v=(this.v-rate*offset)*e;
  this.x=target+(gap+offset)*e;
  return this.x
 }
}
// Choose a clear view of the lead player's chest slightly ahead of the
// current play. Penalise reversals so a screen cannot flick the lens back
// and forth between two nearly equally good lines of sight.
function clearAngle(players,p,ideal,heading){
 if(!p)return ideal;
 let best=Infinity,choice=ideal;
 for(let i=-4;i<=4;i++){
  const offset=i*.117,angle=clamp(ideal+offset,-.94,.94);
  let cost=offset*offset*1.38+(angle-heading)**2*.94;
  const sn=Math.sin(angle),cs=Math.cos(angle);
  for(const o of players){
   if(o===p)continue;
   const dx=o.x-p.x+.195*(o.vx-p.vx),dz=o.z-p.z+.195*(o.vz-p.vz);
   const depth=sn*dx+cs*dz;
   if(depth<.21||depth>6.64)continue;
   const width=Math.abs(cs*dx-sn*dz);
   cost+=Math.max(0,.57-width)*clamp(1.9-.32*depth,.1,1)*1.25;
  }
  if(cost<best){best=cost;choice=angle}
 }
 return choice
}
// Keep the receiving hands in frame when inspecting the end of a pass.
export function focusAthlete(g){
 const {mate,ball,flight,phase}=g;
 if(g.skillGroup===1){
   if(phase==='pass')return flight.time>=flight.duration*.5?mate:g.hero;
   return g.players[ball.owner]===mate?mate:g.hero
 }
 if(g.skill==='alley'&&(ball.owner===mate.slot||phase==='pass'&&flight.time<flight.duration*.48))return mate;
 return g.hero
}
// The rig has already been rehearsed at the requested scrub frame. Fit
// its extremities in camera space, so a sweep around a raised wrist or
// extended knee never cuts it off at the edge of a portrait screen.
export function frameForm(camera,g,aspect,head,mesh){
 const {pitch,yaw,close}=g.orbit;
 const ca=Math.cos(yaw),sa=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
 const axis=new Vector3(sa*cp,sp,ca*cp),right=new Vector3(ca,0,-sa);
 const up=new Vector3(-sa*sp,cp,-ca*sp),point=new Vector3();
 const distance=close?3.75:5.4;
 const hull=[];
 function bound(p,r){
   point.subVectors(p,head);
   hull.push({x:point.dot(right),y:point.dot(up),z:distance-point.dot(axis)-r,r})
 }
 const {ball,flight,skill}=g;
 const hero=focusAthlete(g);
 const h=hero.data.height/200;
 const finishing=skill==='dunk'||skill==='twohand'||skill==='alley';
 const shooting=hero.action==='shoot';
 bound(head,.187*h);
 if(mesh){
   mesh.updateWorldMatrix(true,true);
   const bones=mesh.skeleton.bones,world=new Vector3();
   const joint=(index,y,r,z=0)=>bound(world.set(0,y,z).applyMatrix4(bones[index].matrixWorld),r*h);
   // Chest, shoulder, elbow, hand and fingertip. Include each ankle and
   // a point near the end of each shoe when looking at the whole body.
   joint(0,.46,.225);if(!close)joint(0,0,.22);
   for(const base of [2,8]){
     joint(base+3,armLength,.114);joint(base+3,0,.118);
     joint(base+5,0,.071);joint(base+5,-.142,.073);
     if(!close){
       joint(base,0,.145);
       joint(base+2,-.03,.127);joint(base+2,-.046,.104,.137)
     }
   }
 }else{
   // The software renderer owns a private skeleton. A conservative
   // shoulder reach also covers a high follow-through in this path.
   bound(point.copy(head).addScaledVector(up,-.22),.79*h);
   if(!close)bound(point.set(hero.x,hero.jump+.47*h,hero.z),.81*h)
 }
 const outbound=g.phase==='shot'&&flight&&flight.time<.112;
 const nearBall=g.skillGroup!==6||Math.hypot(hero.x-ball.x,hero.z-ball.z)<1.08;
 if(nearBall&&!ball.practiceHidden&&(ball.owner>=0||outbound||g.phase==='pass'&&flight&&
    (g.skillGroup===1||flight.time>flight.duration-.14)))bound(ball,.134);
 if(finishing&&shooting&&Math.hypot(hero.x-12.425,hero.z)<1.28)bound(point.set(12.425,3.05,0),.26);
 // Find the smallest frustum enclosing all the pairs of left/right and
 // top/bottom constraints at their own depths. A centre found in world
 // space alone would give the nearest hand too little breathing room.
 function fit(k){
   let minimum=0,centre=0;
   for(const a of hull)for(const b of hull){
     const slope=(a[k]-b[k]+a.r+b.r)/(a.z+b.z);
     if(slope>minimum){minimum=slope;centre=a[k]+a.r-a.z*slope}
   }
   return [minimum,centre]
 }
 const [w,x]=fit('x'),[v,y]=fit('y');
 const target=new Vector3().copy(head).addScaledVector(right,x).addScaledVector(up,y);
 const margin=blend(.755,.867,ease(clamp((aspect-.62)/.61,0,1)));
 const tangent=Math.max((close?.5:1.16)/distance,w/(aspect*.884),v/margin);
 camera.position.copy(target).addScaledVector(axis,distance);
 camera.lookAt(target);
 camera.aspect=aspect;
 camera.fov=radToDeg(2*Math.atan(tangent));
 camera.updateProjectionMatrix();camera.updateMatrixWorld();
 camera.userData.behindGlass=camera.position.x>12.73
}
// Keep the outgoing lens at the horn. The crane follows the ball for
// a beat, then lowers to shoulder height alongside the walk to the bench.
function closingShot(lens,camera,g,aspect,dt){
 const {outro:o,players,ball:b}=g;
 const t=o.elapsed,compact=clamp((1.22-aspect)/.72,0,1);
 const ramp=(start,end)=>ease(clamp((t-start)/(end-start),0,1));
 let a=lens.closing;
 if(!a||a.scene!==o||t<a.time){
   const start=lens.look.clone(),ray=lens.eye.clone().sub(start);
   if(ray.lengthSq()<.1){
     start.set(b.x,1.47,b.z);ray.set(0,1.55,6.3)
   }
   const yaw=Math.atan2(ray.x,ray.z),distance=ray.length();
   const pitch=Math.asin(clamp(ray.y/distance,-1,1));
   const span=2*distance*Math.tan(camera.fov*Math.PI/360);
   let id=o.focus,lead=players[id]||players[0];
   // A long heave or a winning steal can leave the shooter offscreen.
   // Follow a nearby teammate rather than panning across an empty court.
   const separation=p=>Math.hypot(p.x-b.x,p.z-b.z);
   if(separation(lead)>5.4){
     for(let k=0;k<players.length;k++){
       const q=players[k];
       if(q.team===lead.team&&separation(q)<separation(lead)-.3){id=k;lead=q}
     }
   }
   const goal=o.paths?.[id];
   const travel=clamp(((goal?.x??(lead.team?6:-6))-lead.x)/4,-1,1);
   // Pick the side once. Do not cut across a player's back if a teammate
   // later crosses the rail. The live camera may start above either baseline.
   const side=Math.sign(.97*travel+.9*yaw-.17*lead.x)||1;
   const arc=new Spring(),rise=new Spring();
   arc.x=side*1.15;rise.x=.2;
   a=lens.closing={scene:o,start,distance,pitch,yaw,span,side,id,arc,rise,
     width:aspect,time:t};
 }
 a.time=t;
 const p=players[a.id]||players[0];
 const settle=ramp(.04,.92),pan=ramp(.79,2.89),crane=ramp(.58,3.64),push=ramp(1.62,5.25);
 // Preserve momentum on a fast break. Follow a carry at the waist,
 // but let an airborne pass cross all the way to its receiver.
 const grip=o.grip,holder=players[o.owner];
 let chase=(1-ramp(1,2.2))*clamp(1.14-a.span*.026,.14,1);
 // Round off the velocity discontinuity at the catch. The eye coasts
 // through the last few centimetres as the hands absorb the pass.
 const half=Math.min(.098,grip.gather*.74),tail=half-Math.abs(t-grip.gather);
 if(!holder&&grip.carrier>=0&&tail>0){
   chase*=1-tail*tail/(4*half*Math.min(t,grip.gather))
 }
 const shiftX=holder?holder.x-grip.x+grip.dx:b.x-grip.x;
 const shiftZ=holder?holder.z-grip.z+grip.dz:b.z-grip.z;
 const lastX=blend(a.start.x,grip.x,settle*.72)+shiftX*chase;
 const lastZ=blend(a.start.z,grip.z,settle*.72)+shiftZ*chase;
 // Keep the lead's shoulders clear of the score strip. Reserve some space
 // in front of a moving athlete, then let the frame settle as they stop.
 const lead=.11-.073*compact;
 const tx=p.x+lead*p.vx,tz=p.z+lead*p.vz;
 const x=blend(lastX,tx,pan),z=blend(lastZ,tz,pan);
 const y=blend(blend(a.start.y,1.38,settle),.82+(p.data.height-195)*.004,pan);
 const dist=blend(a.distance,5.68-.59*push,crane);
 const ideal=a.side*(1.03+.59*push);
 let best=Infinity,rail=ideal,traffic=0;
 // Predict crossing silhouettes briefly ahead, moving along the same
 // side of the rail and using elevation to clear the closest players.
 for(let i=-5;i<=5;i++){
   const angle=ideal+i*.135,s=Math.sin(angle),c=Math.cos(angle);
   let cost=(angle-ideal)**2*.52+(angle-a.arc.x)**2*.62;
   cost+=Math.max(0,Math.abs(p.x+5.5*s)-14.5)**2;
   cost+=Math.max(0,Math.abs(p.z+5.5*c)-8.85)**2;
   let cover=0;
   for(const q of players){
     if(q===p)continue;
     const dx=q.x-p.x+.24*(q.vx-p.vx),dz=q.z-p.z+.24*(q.vz-p.vz);
     const depth=s*dx+c*dz;
     if(depth<.11||depth>3.97)continue;
     const gap=Math.abs(c*dx-s*dz);
     const block=clamp((.7-gap)/.53,0,1)*clamp((3.93-depth)/1.41,0,1);
     cost+=block*1.15;cover=Math.max(cover,block)
   }
   if(cost<best){best=cost;rail=angle;traffic=cover}
 }
 const turn=a.arc.step(rail,4.15-1.88*ramp(3.95,5.35),dt,false);
 const height=a.rise.step(.18-.081*push+.28*traffic,4.6,dt,false);
 const yaw=blend(a.yaw,turn,crane),pitch=blend(a.pitch,height,crane);
 const range=dist*Math.cos(pitch);
 lens.look.set(x,y,z);
 lens.eye.set(x+range*Math.sin(yaw),y+dist*Math.sin(pitch),z+range*Math.cos(yaw));
 const travel=Math.hypot(tx-lastX,tz-lastZ);
 const bridge=Math.min(5.4,travel*.63)*4*pan*(1-pan);
 const final=Math.max(4.28-.79*push+.22*compact,1.68/aspect);
 const opening=a.span*Math.max(1,Math.min(1.95,a.width/aspect));
 const span=blend(opening,final,ramp(.38,3.53))+bridge;
 return vfov(span,dist)
}
// Keep the actual head joint above the lower third, including while the
// shoulders rise on a chest tap. Push in from a three-quarter sideline view.
function frameScorer(lens,camera,g,aspect,head){
 const shot=g.scorerShot,p=g.players[shot.index];
 const u=shot.elapsed/shot.duration,travel=ease(u);
 const yaw=shot.angle+shot.dir*shot.side*(.53-.76*travel);
 const distance=3.88-.44*travel;
 const span=Math.max(.92-.24*travel,(.592-.081*travel)/aspect)*p.data.height/200;
 const target=lens.look;
 if(head)target.copy(head);
 else target.set(p.x,p.data.height*.00932,p.z);
 target.y-=span*.146;
 const offset=shot.dir*shot.side*span*Math.min(1,aspect)*(.08-.054*travel);
 target.x+=Math.cos(yaw)*offset;
 target.z-=Math.sin(yaw)*offset;
 lens.eye.set(target.x+distance*Math.sin(yaw),target.y-.16+.155*travel,target.z+distance*Math.cos(yaw));
 lens.kind=8;lens.game=g;lens.q=g.quarter;lens.t=g.time;lens.insert=null;lens.closing=null;
 camera.position.copy(lens.eye);camera.lookAt(target);
 camera.userData.ghost=lens.eye.x< -12.73;camera.userData.behindGlass=lens.eye.x>12.73;
 camera.aspect=aspect;camera.fov=vfov(span,distance);
 camera.updateProjectionMatrix();camera.updateMatrixWorld()
}
// Track the play, rather than every change of dribbling hand. The lens opens
// during a fast break and tightens again once the offense has settled.
export class Broadcast {
 constructor(){
  this.pan=new Spring();this.depth=new Spring();this.lift=new Spring();this.span=new Spring();
  this.line=new Spring();this.high=new Spring();this.cx=new Spring();
  this.eye=new Vector3();this.look=new Vector3();
  this.cover=new Spring();this.margin=0;this.kind=-1;this.q=0;this.game=null;this.t=0;
 }
 frame(camera,g,mode,aspect,dt,zoom,uiChanged,head=null){
  if(g.scorerShot)return frameScorer(this,camera,g,aspect,head);
  if(g.opening||g.huddle||g.replay&&mode>=5&&g.angleClip)return frameInsert(this,camera,g,mode,aspect,g.angleClip);
  const returning=!!this.insert;
  this.insert=null;
  const portrait=aspect<1.05;
  const closing=g.outro&&!g.replay;
  if(!closing)this.closing=null;
  const kind=closing?4:mode===4?5:mode===3?4:mode===0?(portrait?2:0):mode===1?(portrait?3:1):(portrait?0:2);
  const snap=returning||this.kind!==kind||this.q!==g.quarter||this.game!==g||this.t>g.time||g.time-this.t>Math.max(.55,dt+.1)||(!dt&&uiChanged);
  this.kind=kind;this.q=g.quarter;this.game=g;this.t=g.time;
  const b=g.ball,p=g.players[b.owner],d=g.possession?-1:1,s=g.players[g.selected];
  const f=g.flight,pass=g.phase==='pass',rimward=g.phase==='shot'||g.phase==='drop'||g.phase==='rebound';
  let tx=p?p.x:b.x,tz=p?p.z:b.z;
  if(pass&&f){
    const lead=Math.min(1,(f.time+.1)/f.duration);
    tx=blend(tx,f.x0+(f.x-f.x0)*lead,.62);
    tz=blend(tz,f.z0+(f.z-f.z0)*lead,.57);
  }
  const v=p?Math.hypot(p.vx,p.vz):0;
  const push=p?clamp(v/7,0,1):0;
  const selectedFar=g.manual?clamp((Math.hypot(s.x-tx,s.z-tz)-3)/9,0,1):0;
  const pace=g.half<0&&!rimward&&g.phase!=='inbound';
  let fov;
  if(closing){
    fov=closingShot(this,camera,g,aspect,dt);
  }else if(kind===5){
    // A separate camera follows demonstrations, with enough room for the
    // entire split stance, the passing lane, or the flight to the rim.
    const a=g.hero,t=g.time,group=g.skillGroup;
    const alley=g.skill==='alley',power=g.skill==='twohand';
    const narrow=clamp((1.6-aspect)/1.06,0,1);
    const phase=ease(clamp(t/g.repLength,0,1));
    let x=a.x,z=a.z,cy=1.03,dx=0,dy=.6,dz=5,tall=3;
    if(group===6){
      // Stay on the runner. On a closeout include the ball handler as
      // the gap closes, looking across the lane to show the lateral slide.
      const q=g.mate,duel=g.skill==='closeout',run=g.skill==='stride';
      const yaw=run?.89-.64*ease(clamp((t-.52)/1.86,0,1))+.46*ease(clamp((t-2.42)/.88,0,1)):
        duel?-.82+.72*ease(clamp((t-.54)/1.41,0,1)):.19-.89*phase;
      const gap=Math.hypot(a.x-q.x,a.z-q.z);
      const mix=duel?.45*ease(clamp((3.82-gap)/2.18,0,1)):0;
      x=blend(a.x+.038*a.vx,q.x,mix);z=blend(a.z+.036*a.vz,q.z,mix);
      dx=5.62*Math.sin(yaw);dz=5.62*Math.cos(yaw);dy=.49;
      cy=duel?.98:1.03;
      tall=Math.max(2.81+.22*narrow+.33*mix,(duel?1.83+2.48*mix:1.64)/aspect)
    }else if(group===7) {
      // Keep the pivot foot and gathering hands in frame. Travel with the
      // shooter until release, then pan across the actual shot trajectory.
      const spin=g.skill==='spin',post=g.skill==='post',euro=g.skill==='euro';
      const falling=g.phase==='drop'||g.phase==='inbound';
      const flight=g.phase==='shot'?g.flight.time/g.flight.duration:falling?1:0;
      const aim=ease(clamp(flight*1.21,0,1));
      const rise=g.phase==='shot'||falling?1:ease(clamp(((g.windup?.time||0)-.43)/.35,0,1));
      const yaw=spin?.39-.83*phase:post?-.37+.84*phase:euro?1.08-.91*phase:.94-1.54*phase;
      const track=this.pan.step(aim,20,dt,snap);
      x=blend(a.x+.14,12.425,track);z=blend(a.z,0,track);
      cy=this.lift.step(falling?1.68:g.phase==='shot'?clamp(.93*b.y,2.04,3.85):1.21+.47*rise,17,dt,snap);
      dx=Math.sin(yaw)*6.35;dy=.66+.27*phase;dz=Math.cos(yaw)*6.35;
      tall=Math.max((spin?3.05:3.45)+.48*rise+.52*narrow,2.11/aspect)+.86*Math.sin(Math.PI*track);
    }else if(group===0) {
      const yaw=g.skill==='behind'?2.44+phase*.6:.54+phase*.38;
      dx=4.7*Math.cos(yaw);dz=4.7*Math.sin(yaw);
      dy=g.skill==='behind'?.88:.38;
      x+=.12;z+=.07;tall=2.86+.85*narrow;
    }else if(group===1) {
      const q=g.mate;
      const pan=clamp((b.x-a.x)/(q.x-a.x),0,1);
      const mix=this.pan.step(.33*(1-narrow)+(.34+.66*narrow)*pan,27,dt,snap);
      x=blend(a.x,q.x,mix);z=blend(a.z,q.z,mix);
      dx=1.34-.58*phase;dy=1.18;dz=7.5;
      cy=1.08;tall=3.68+1.87*narrow;
    }else if(alley){
      // Start across the passing lane. In portrait, shoot down the lane
      // so the passer and cutter can both be seen until the lob leaves.
      const q=g.mate;
      const u=pass?clamp(f.time/f.duration,0,1):p===q?0:1;
      const follow=ease(clamp(u*1.12,0,1));
      const run=a.x-q.x,cross=q.z-a.z;
      const lane=Math.atan2(cross,run)-Math.acos(Math.min(1,1.26/Math.hypot(run,cross)));
      const yaw=blend(blend(-.09,lane,narrow),-.42+.3*phase,follow);
      const gap=Math.abs(run*Math.cos(yaw)+cross*Math.sin(yaw));
      const start=.47-.104*narrow;
      x=blend(blend(q.x,a.x,start),blend(a.x,12.425,.32),follow);
      z=blend(blend(q.z,a.z,start),a.z*.76,follow);
      cy=1.02+.81*follow+.73*Math.sin(Math.PI*follow);
      dx=9.2*Math.sin(yaw);dz=9.2*Math.cos(yaw);dy=1.13+.8*narrow-.61*follow;
      tall=blend(Math.max(4.09+.9*narrow,(gap+1.86)/aspect),Math.max(4.28+.24*narrow,2.23/aspect),follow)
        +1.24*Math.sin(Math.PI*follow);
    }else if(g.skill==='stepback'){
      // Keep the planted foot in place on screen through the push-off.
      // A continuous arc follows the jumper to the basket after release.
      const u=g.phase==='shot'?clamp(f.time/f.duration,0,1):g.phase==='drop'?1:0;
      const retreat=ease(clamp((t-.3)/.35,0,1));
      x=blend(6.13-.81*retreat,12.425,u);z=blend(.55,0,u);
      const rise=ease(clamp((t-.54)/.42,0,1));
      const arc=Math.sin(Math.PI*u);
      const fall=g.phase==='drop'?ease(clamp(f.time/.4,0,1)):0;
      cy=1.16+.65*rise+.61*u+1.77*arc-.57*fall;
      dx=1.61-2.7*ease(u);dy=1.02;dz=6.95;
      tall=Math.max(3.21+.71*rise,2.02/aspect)+1.26*arc;
    }else if(group===2) {
      const arc=g.phase==='shot'||g.phase==='drop';
      const released=arc||g.phase==='inbound';
      const flight=g.phase==='shot'?clamp(f.time/f.duration,0,1):released?1:0;
      // For narrow screens lead the rising arc through the first third
      // of the pass to the rim. Ease out before the ball turns downward.
      const lead=.078*narrow*Math.sin(Math.PI*clamp(flight*1.55,0,1));
      const following=ease(clamp(flight*1.16,0,1))+lead;
      const track=this.pan.step(following,16,dt,snap);
      x=blend(a.x+.4-.09*narrow,12.425,track);z=blend(a.z,0,track);
      cy=this.lift.step(released?clamp(.94*b.y,2.23,4.25):1.45+.41*(g.windup?1:0),16,dt,snap);
      const rise=ease(clamp((t-.2)/.58,0,1));
      dx=1.16+.67*rise-3.1*track;dy=1.04-.54*rise+.79*track;dz=6.5;
      tall=Math.max(3.73+1.21*narrow+.25*rise,2.29/aspect)+(.93+.67*narrow)*Math.sin(track*Math.PI);
    }else if(group===4){
      // Keep the two shoulders readable at the point of contact. Ease the
      // framing out to show the rim as the driver escapes the defender.
      const q=g.mate,board=g.skill==='boardBattle';
      const gap=Math.hypot(q.x-a.x,q.z-a.z);
      const escape=board?0:ease(clamp((t-.90)/.50,0,1));
      const release=board?0:ease(clamp((t-.42)/.58,0,1));
      const mix=.42*(1-release);
      const arc=board||g.phase==='shot'||g.phase==='drop'||g.phase==='inbound';
      const aim=arc?board?.42:.74:.06;
      const follow=this.line.step(arc?aim:.12+release*.55,12,dt,snap);
      x=this.pan.step(blend(blend(a.x+.11+(board?0:Math.max(0,a.vx)*.058),q.x,mix),b.x,follow),24,dt,snap);
      z=this.depth.step(blend(blend(a.z,q.z,mix),b.z,follow),24,dt,snap);
      cy=this.lift.step(arc?clamp(b.y*.58,1.28,2.33):1.04+.51*escape,19,dt,snap);
      const yaw=board?.58+.63*ease(clamp((t-.26)/1.13,0,1)):.71-.79*ease(clamp((t-.47)/1.26,0,1));
      dx=5.95*Math.sin(yaw);dz=5.95*Math.cos(yaw);
      dy=board?.74:.58;
      const base=board?clamp(2.38+.62*b.y,3.54,5.12):3.18+escape*1.51;
      tall=this.span.step(Math.max(base+.56*narrow,(1.56+Math.min(2.8,gap)*(1-escape)+(board?Math.max(0,Math.abs(b.x-a.x)-1.29)*1.5:0))/aspect),12,dt,snap);
    }else {
      const after=ease(clamp((t-.28)/.55,0,1));
      const reverse=g.skill==='reverse';
      const nearRim=ease(clamp((t-.22)/.53,0,1));
      x=blend(a.x,12.425,(.26+.16*after)*(1-.64*narrow*(1-nearRim)));z=a.z*.77;
      cy=1.52+.26*after;dx=1.38-2.27*phase;dy=.49;
      if(g.skill==='layup')cy+=.23*ease(clamp((t-.48)/.36,0,1))*(1-ease(clamp((t-.95)/.36,0,1)));
      dz=reverse?-6.06:6.06;
      tall=Math.max(4.12+.71*narrow,2.28/aspect);
      if(power||g.skill==='dunk'){
        // Move from the takeoff foot to a low three-quarter angle behind
        // the finish, with headroom for the ball above the iron.
        cy=1.52+.39*nearRim-.28*ease(clamp((t-.86)/.43,0,1));
        dx=1.12-3*ease(clamp(t/1.06,0,1));
        dy=.17+.35*phase;
        tall=Math.max(4.09+.43*narrow,2.25/aspect);
      }
    }
    if(g.orbit){
      const a=focusAthlete(g);
      const {pitch,yaw}=g.orbit,reach=Math.hypot(b.x-a.x,b.z-a.z);
      const linked=clamp((1.6-reach)/.8,0,1);
      const top=Math.max(a.jump+.0106*a.data.height,Math.min(3.6,b.y+.16)*linked);
      x=a.x+.21*(b.x-a.x)*linked;z=a.z+.21*(b.z-a.z)*linked;
      cy=(top+a.jump)*.5;
      const reachWidth=g.skill==='dunk'||power||alley?2.22:group===3?1.96:g.skill==='stepback'?1.98:1.67;
      tall=Math.max(reachWidth/aspect,(top-a.jump+.62+.31*narrow)*(1+.13*Math.sin(Math.abs(pitch))));
      if(group===4){
        const q=g.mate;
        const gap=Math.hypot(q.x-a.x,q.z-a.z);
        const together=clamp((3.6-gap)/1.35,0,1);
        x=blend(x,(a.x+q.x)*.5,together);
        z=blend(z,(a.z+q.z)*.5,together);
        const cap=Math.max(top,q.jump+.0106*q.data.height);
        cy=blend(cy,(cap+Math.min(q.jump,a.jump))*.5,together);
        tall=Math.max(tall,cap+.61,(1.62+gap*together)/aspect)*(1+.08*together);
      }
      const range=group===4?5.95:4.35;
      dx=range*Math.cos(pitch)*Math.sin(yaw);
      dz=range*Math.cos(pitch)*Math.cos(yaw);
      dy=range*Math.sin(pitch);
    }
    this.look.set(x,cy,z);
    this.eye.set(x+dx,cy+dy,z+dz);
    fov=vfov(tall,Math.hypot(dx,dy,dz));
  }else if(kind===4){
    // Track the player's centre of mass through changes of dribbling hand.
    // Passes follow the projected catch point; the last part of the pan
    // already travels with the receiver before the catch actually happens.
    const call=g.whistle;
    const shooter=call?.total>0?g.players[call.from]:null;
    // Start the arc as the whistle sounds. Preserve continuous time when
    // the shooter takes the first step to his assigned mark.
    const elapsed=call?.stage==='dead'?call.t:call?.stage==='setup'?(call.elapsed??.52)+call.t:2;
    const line=shooter?ease(clamp(elapsed/1.26,0,1)):0;
    const w=g.windup,inbound=g.phase==='inbound',transfer=inbound||pass;
    const shot=g.phase==='shot',board=g.phase==='rebound',drop=g.phase==='drop';
    const style=w?.style||f?.style,shoot=w?.kind==='shot',feeding=w?.kind==='pass';
    const slam=p?.finish==='dunk'||f?.finish==='dunk';
    const lob=pass&&style==='alley'&&!f.intercepted;
    const rim=12.425*d,compact=clamp((1.18-aspect)/.65,0,1);
    const lead=blend(.31,.11,compact);
    const reveal=1-ease(clamp(g.time/1.72,0,1));
    let targetY=1.16,span=3.09+.35*push,track=16.8;
    const zoomRatio=zoom===2?.887:zoom===0?1.36:1;
    let stretch=0,align=0;
    if(shooter){
      // Keep the complete trip to the line in a single shot. An angled
      // sideline two-shot becomes an over-the-shoulder view on narrow phones.
      // A gentle tilt begins with the release, before the ball starts to rise.
      const t=call.stage==='flight'?clamp(f?.time/(f?.duration||.91)||0,0,1):0;
      const lift=call.stage==='release'?ease(clamp(call.t/.28,0,1)):
        call.stage==='flight'?1:call.stage==='reset'?1-ease(clamp(call.t/.49,0,1)):0;
      const mix=.463-.075*compact+.032*lift;
      // A bonus foul can happen in the backcourt. Include the loose
      // ball in the dolly path until the official feeds it to the shooter.
      const back=ease(clamp((d*(shooter.x-b.x)-.28)/1.22,0,1));
      const startX=blend(shooter.x,b.x,back),startZ=blend(shooter.z,b.z,back);
      const spread=Math.hypot(rim-startX,startZ);
      stretch=this.cover.step(line*Math.max(0,spread-4.86),14,dt,snap);
      align=Math.atan2(startZ,Math.abs(rim-startX))*.88*ease(clamp(stretch/4,0,1));
      tx=blend(b.x,blend(startX,rim,mix),line);
      tz=blend(b.z,startZ*(1-mix),line);
      targetY=blend(1.27,1.71+.25*lift+.09*Math.sin(Math.PI*t),line);
      span=blend(4.53,5.42+.33*lift+.47*compact,line)+.63*stretch;
      track=8.6;
    }else if(p){
      const velocity=shoot?.067:.106;
      const body=shoot?.27:feeding?.32:.075;
      tx=blend(p.x,b.x,body)+p.vx*velocity+d*lead*(feeding?.45:1);
      tz=blend(p.z,b.z,body)+p.vz*velocity;
      if(shoot){
        const gather=ease(clamp((w.time+.098)/w.delay,0,1));
        // Anticipate the leap. Following the hand itself during a double
        // clutch would drag the whole frame down with the mid-air fake.
        if(slam)targetY=style==='alley'?2.23:1.42+.86*ease(clamp((w.time+.055)/.245,0,1));
        else if(style==='double')targetY=1.84+.20*gather;
        else targetY=1.46+.56*gather;
        span=slam?3.52:3.73;
      }else if(feeding){
        targetY=style==='overhead'||style==='alley'?1.58:1.3;
        span=4.72;
      }else if(p.rebound>0||p.secureUntil>g.time){
        targetY=Math.max(1.21,b.y-.72);
        span=4.14;
      }
    }else if(transfer&&f){
      const q=g.players[pass?f.to:f.passer];
      const u=clamp(f.time/f.duration,0,1),left=f.duration-f.time;
      if(q){
        const catchUp=clamp(.104/Math.max(.05,left),0,1);
        const glide=ease(clamp(1-left/.23,0,1));
        const reach=lob?.41:.36*(1-glide);
        const anticipate=lob?.23:.098*glide;
        tx=blend(b.x,q.x+q.fx*reach+q.vx*anticipate+d*lead*glide,catchUp);
        tz=blend(b.z,q.z+q.fz*reach+q.vz*anticipate,catchUp);
      }
      track=20;
      targetY=lob?Math.max(1.62,b.y-.88):inbound?1.18:Math.max(1.13,b.y-.64);
      span=lob?3.71+1.64*Math.sin(Math.PI*u):4.67+1.56*Math.sin(Math.PI*u);
    }else if(shot){
      const left=f.duration-f.time,u=clamp(.12/Math.max(.1,left),0,1);
      tx=blend(b.x,f.x,u);tz=blend(b.z,f.z,u);
      targetY=Math.max(1.86,b.y-(slam?.96:.86));
      span=slam?3.72:4.36+Math.min(1.73,Math.hypot(rim-b.x,b.z)*.28);
    }else if(drop){
      targetY=blend(2.18,1.22,ease(clamp((f.time+.075)/f.duration,0,1)));
      span=4.55;
    }else if(board){
      targetY=Math.max(1.48,b.y-1);
      span=4.88;
    }
    if(f?.freeLast||f?.freeDead)track=8.5;
    const x=this.pan.step(tx,track,dt,snap),z=this.depth.step(tz,track,dt,snap);
    const y=this.lift.step(targetY,shooter?10:shoot?19:18,dt,snap);
    // The dolly looks across the driver's leading shoulder, then glides
    // towards a low lateral angle before the ball reaches the rim.
    const near=ease(clamp((5.38-Math.hypot(rim-x,z))/4.41,0,1));
    const finish=near*(slam||lob||shot||drop?1:.74);
    const face=d*(.51+.29*reveal-.91*finish-.15*(shot||board?1:0));
    const focus=shooter?null:p||(lob?g.players[f.to]:null);
    const distance=6.18+.58*compact+.7*stretch;
    const open=clearAngle(g.players,focus,face,snap?face:this.cx.x);
    const angle=shooter?blend(open,-d*clamp(Math.acos(clamp(aspect*.59,.17,.983))-align,.12,1.45),line):open;
    const heading=this.cx.step(angle,shooter?7.8:5.7,dt,snap);
    // The sideline camera cannot pass through the support or backboard.
    // Smoothly divert the track towards the court in the far corner.
    const room=12.44+Math.max(0,z-.8)*.55;
    const side=Math.sign(x);
    const bound=Math.asin(clamp((room-Math.abs(x))/distance,-.39,.96));
    const overlap=side*heading-bound;
    const shift=overlap>.2?overlap:overlap<-.2?0:1.25*(overlap+.2)**2;
    // A long bonus-pass view is already high above the stanchion.
    const yaw=heading-side*shift*(1-ease(clamp(stretch/5,0,1)));
    const sn=Math.sin(yaw),cs=Math.cos(yaw);
    let crowd=0;
    if(focus){
      for(const o of g.players){
        if(o===focus)continue;
        const dx=o.x-focus.x+.15*(o.vx-focus.vx),dz=o.z-focus.z+.15*(o.vz-focus.vz);
        const depth=sn*dx+cs*dz;
        if(depth<.12||depth>6.67)continue;
        const gap=Math.abs(cs*dx-sn*dz);
        crowd=Math.max(crowd,clamp((1.04-gap)*1.53,0,1)*clamp(1.85-depth*.21,0,1));
      }
    }
    // Crane over traffic before it crosses the optical axis. Loose balls,
    // rebounds and ordinary passes need more floor than a finishing drive.
    const action=board?.42:transfer&&!lob?.37:shot&&!slam?.22:drop?.26:.108-.16*finish;
    const pitch=this.high.step(blend(Math.max(action,.55*crowd-.19*finish),.182-.078*compact+.468*ease(clamp(stretch/12,0,1)),line),7,dt,snap);
    const cos=Math.cos(pitch),sin=Math.sin(pitch);
    const range=distance*cos;
    this.look.set(x,y,z);
    this.eye.set(x+sn*range,y+sin*distance,z+cs*range);
    const scale=Math.max(1+.13*compact,.53/aspect);
    const frame=this.span.step((span+.2*crowd)*scale*zoomRatio,8.56,dt,snap);
    // Measure the actual projected ball against the safe area below the
    // scoreboard. Fast, unusual passes can open this lens as a last resort.
    const dx=b.x-x,dy=b.y-y,dz=b.z-z;
    const along=sn*dx+cs*dz;
    const mag=distance/Math.max(.5,distance-along*cos-dy*sin);
    let pad=2*mag*Math.max((Math.abs(dx*cs-dz*sn)+.13)/(.89*aspect),
      (dy*cos-along*sin+.13)/(compact?.747:.66),(-dy*cos+along*sin+.13)/.88);
    if(p){
      const lateral=(p.x-x)*sn+(p.z-z)*cs;
      const rel=p.jump-y;
      const foot=distance/Math.max(.5,distance-lateral*cos-rel*sin);
      pad=Math.max(pad,2*foot*(lateral*sin-rel*cos+.045)/.952);
    }
    if(line>0){
      // Test all three bounds against the *actual* spring pose. This also
      // protects a paused replay or a change of orientation midway through
      // the release, without reacting to each bounce of the ball.
      const fit=(ax,ay,az,r)=>{
        const depth=sn*(ax-x)+cs*(az-z),height=ay-y;
        const factor=2*distance/Math.max(.55,distance-depth*cos-height*sin);
        const width=Math.abs(cs*(ax-x)-sn*(az-z))+r;
        const up=height*cos-depth*sin;
        return factor*Math.max(width/(.879*aspect),(up+r)/.66,(-up+r)/.79);
      };
      const screen=Math.max(fit(shooter.x,.08,shooter.z,.16),
        fit(shooter.x,shooter.data.height*.01,shooter.z,.24),fit(rim,3.05,0,.32));
      pad=blend(pad,Math.max(pad,screen),line);
    }
    const needed=Math.max(0,pad-frame);
    this.margin=snap?needed:Math.max(needed,this.margin*Math.exp(-dt*5.5));
    fov=vfov(frame+this.margin,distance);
  }else if(kind===1||kind===3){
    if(kind===1){
      this.eye.set(0,29,13.7);this.look.set(0,0,-1.45);fov=vfov(Math.max(19.5,35.8/aspect),32)
    }else{
      this.eye.set(-17,36,0);this.look.set(3,0,0);fov=vfov(Math.max(37.5,22.4/aspect),41)
    }
  }else{
    const wide=zoom===0,close=zoom===2;
    const proximity=close?.802:wide?1.31:1;
    const ahead=d*clamp((12.425-tx*d)*.34,-.45,pace?2.4:3.35);
    const back=g.phase==='drop'||g.phase==='inbound'||g.phase==='rebound';
    let targetX=tx+(back?-Math.sign(tx)*1.6:ahead);
    if(p)targetX+=clamp(p.vx*.18,-1.09,1.09);
    if(g.phase==='shot'&&f)targetX=blend(f.x0,f.x,.53+ease(f.time/f.duration)*.29);
    const limit=wide?7.9:close?10.15:9.25;
    const activeWeight=g.manual?(.23+.45*selectedFar):0;
    targetX=blend(clamp(targetX,-limit,limit),s.x,activeWeight);
    let targetZ=blend(tz,s.z,activeWeight)+(p?p.vz*.095:0);
    const trail=pace?.96:0;
    const arc=g.phase==='shot'&&f&&!f.blocked;
    const u=arc?clamp((f.time+.135)/f.duration,0,1):0;
    const ballY=arc?blend(f.y0,f.y,u)+4*u*(1-u)*f.lift:b.y;
    const addHeight=clamp((ballY-2.85)*.87,0,3.6);
    const near=clamp(Math.abs(targetZ)/6.6,0,1);
    const hero=g.manual&&b.owner===g.selected;
    const finish=clamp((Math.abs(tx)-7.4)/3.8,0,1)*clamp((5.4-Math.abs(tz))/4,0,1);
    const state=(hero?.91:1)*(1-(wide?0:.087)*finish);
    const onBall=g.manual&&!wide&&mode===0;
    const focus=onBall&&!rimward?clamp(1-selectedFar*.76,.16,1):0;
    if(kind===0){
      const span=Math.max(8.35,15.9/aspect)*proximity*state;
      // A shallower viewing angle gives the runners more screen height.
      const framing=Math.max(0,(1.56-aspect)*2.9);
      const tall=this.span.step((span+framing+near*.67+trail*.73)*(1-focus*.23)+selectedFar*3.45,6.7,dt,snap);
      const px=this.pan.step(blend(targetX,tx,focus*.44),pace?12:9.3,dt,snap);
      const pz=this.depth.step(clamp(targetZ*(wide?.31:close?.73:.56),-5.12,5.22),10,dt,snap);
      const cy=this.lift.step(.81+addHeight,arc?14:8,dt,snap);
      const level=this.high.step(focus,6.4,dt,snap);
      this.look.set(px,cy,pz);this.eye.set(px-3.4,cy+8.88-2.02*level,pz+19.67+.76*level);
      fov=vfov(tall,21.93);
    }else{
      const span=Math.max(10.3,11.48/aspect)*proximity*state;
      const tall=this.span.step((span+near*.55+trail*.64)*(1-focus*.385)+selectedFar*5.2,7.3,dt,snap);
      const px=this.pan.step(blend(targetX,tx,focus*.36)+(portrait?.35:1.48),pass?15:10.8,dt,snap);
      const lateral=targetZ*((wide?.4:close?.82:.66)+focus*.16);
      const wing=g.manual&&portrait?ease(clamp((Math.abs(tz)-2.3)/3.24,0,1)):0;
      const pz=this.depth.step(blend(lateral,tz*.83,wing),pass?22:12,dt,snap);
      const cy=this.lift.step((portrait?1.34:.88)+addHeight*.82,arc?13:8,dt,snap);
      // Gain elevation as the play approaches the near basket. Keep the
      // viewing direction consistent so left/right controls never reverse.
      const tilt=ease(clamp((1-px)/9,0,1));
      const level=this.high.step(focus,6.4,dt,snap);
      this.look.set(px,cy,pz);this.eye.set(px-19.85+2.36*tilt-level*1.27,cy+11.26+3.26*tilt-level*2.84,pz);
      fov=vfov(tall,22.83);
    }
  }
  const opening=!closing&&!g.training&&(!g.replay||mode===3&&g.angleClip?.type==='live')&&
    g.time-g.periodStart<(g.quarter===1?3.86:2.46);
  if(opening)fov=radToDeg(2*Math.atan(launchFraming(this,g,aspect,Math.tan(fov*Math.PI/360))));
  if(g.replay&&g.angleClip){
    const tangent=replayFraming(this,g,mode,aspect,Math.tan(fov*Math.PI/360));
    fov=radToDeg(2*Math.atan(tangent))
  }
  // From the high, full-floor crane the near support sits well below
  // the action. Keep the hoop attached until the lens enters the court.
  camera.userData.ghost=this.eye.x< -12.73&&!(opening&&g.quarter===1&&this.eye.y>6);
  camera.userData.behindGlass=this.eye.x>12.73;
  camera.position.copy(this.eye);camera.lookAt(this.look);
  if(camera.fov!==fov||camera.aspect!==aspect){
    camera.fov=fov;camera.aspect=aspect;camera.updateProjectionMatrix();
  }
  camera.updateMatrixWorld();
 }
}
