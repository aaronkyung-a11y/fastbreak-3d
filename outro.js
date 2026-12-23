// The whistle ends play immediately. This small, deterministic timeline runs
// on a copy of that last frame. It never advances a possession or an award.
import {turnBall} from './ball.js';

const limit=(x,a,b)=>Math.max(a,Math.min(b,x));
const ease=t=>(t=limit(t,0,1),t*t*(3-2*t));
const mix=(a,b,t)=>a+(b-a)*t;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const floor=.125;

// Assign a loose half-circle in front of each bench. A minimum travel
// assignment also avoids players crossing over to take a specific place.
function bench(five,team){
  const seats=[-1.87,-.96,.02,1.03,1.89].map((x,k)=>({
    x:x+(team?6.25:-6.25),z:[-8.07,-7.48,-7.21,-7.42,-8.12][k]
  }));
  const choice=[];
  let best=Infinity,result;
  function search(used,total){
    if(total>=best)return;
    if(choice.length===five.length){best=total;result=choice.slice();return}
    const p=five[choice.length];
    for(let i=0;i<5;i++)if(!(used&(1<<i))){
      choice.push(seats[i]);
      search(used|(1<<i),total+dist(p,seats[i])**2);
      choice.pop();
    }
  }
  search(0,0);
  return result;
}

export function createOutro(g){
  const {players,phase:from,flight:f,ball:b,score}=g;
  const owner=b.owner;
  const last=g.quarter>=4&&score[0]!==score[1],winner=score[0]>score[1]?0:1;
  const receiver=from==='pass'?f?.to:from==='inbound'?f?.passer:from==='rebound'?f?.winner:owner;
  const carrier=players[receiver]?receiver:-1;
  let focus=from==='drop'?f.from:carrier;
  if(!players[focus]||last&&players[focus].team!==winner){
    let closest=Infinity;
    players.forEach((p,i)=>{
      const d=dist(p,b);
      if((!last||p.team===winner)&&d<closest){closest=d;focus=i}
    })
  }
  const p=players[carrier];
  const hand=from==='live'&&p?.action==='dribble';
  // Keep the last low dribble alive until it returns to the hand.
  const down=hand&&(p.move?p.moveT<.5:(p.beat||0)%Math.PI<Math.PI*.5);
  const dip=down&&b.y<.94?(b.y-floor)/5.7:0;
  const high=from==='rebound'||f?.style==='alley';
  const catchH=p&&high?(f?.style==='alley'?2.29:2.12)*p.data.height/195:limit(f?.y??1.25,1.14,1.72);
  // A receiver who is leaving the floor still catches overhead. Preserve
  // enough time to cover the remaining distance on a late change of target.
  const reach=p?Math.hypot(p.x+.371*p.fx-b.x,p.z+.371*p.fz-b.z,p.jump+catchH-b.y):0;
  const approach=p?limit(((p.x-b.x)*p.vx+(p.z-b.z)*p.vz)/Math.max(.1,reach),0,7):0;
  const gather=owner>=0?(hand&&b.y<.94?Math.max(0,dip)+.21:0):
    Math.max(reach/(15-.82*approach),(f?.duration||0)-(f?.time||0));
  const paths=bench(players.slice(0,5),0).concat(bench(players.slice(5),1));
  paths.forEach((a,i)=>{
    const q=players[i],k=(q.data.no*7+q.slot*3+q.team*5)%13/13;
    const pause=.36+.47*k+(last&&q.team!==winner?.19:0)+(focus===i?.17:0);
    a.start=Math.max(pause,carrier===i?gather+.27:0,q.jump>.01?q.anim+.14:0);
    const gap=dist(a,q);
    a.speed=limit(gap/(4.36-.36*k),1.48+.28*k,2.98+.39*k+.66*ease((gap-13)/6));
    if(carrier===i)a.speed=Math.min(2.69,a.speed);
    a.turn=0;
  });
  // A release at the horn has already been adjudicated by the live engine.
  // Only the trajectory after the verdict is needed by the visual timeline.
  const trace=f?{x0:f.x0,y0:f.y0,z0:f.z0,x:f.x,y:f.y,z:f.z,time:f.time,
    duration:f.duration,lift:f.lift,finish:f.finish,style:f.style,from:f.from,
    blocked:f.blocked,fromGoal:f.fromGoal,intercepted:f.intercepted}:null;
  const fall=from==='drop',arc=f?f.time/f.duration:0;
  const vx=f?(f.x-f.x0)/f.duration:0,vz=f?(f.z-f.z0)/f.duration:0;
  const vy=f?(f.y-f.y0+4*f.lift*(1-2*arc))/f.duration:-.6;
  return {elapsed:0,duration:5.6,from,owner,focus,paths,trace,
    free:{vx:fall?-.66*Math.sign(b.x):vx,vz:fall?.34:vz,vy,rolling:false},
    grip:{carrier,gather,catchH,dip:Math.max(0,dip),x:b.x,y:b.y,z:b.z,
      dx:p?b.x-p.x:0,dz:p?b.z-p.z:0,h:b.y-(p?.jump||0)}};
}

// Preserve the existing arc and horizontal momentum until touchdown.
// Players stagger their first steps, rather than pivoting all at once.
function walk(g,p,i,dt){
  const {elapsed:t,paths,grip}=g.outro,a=paths[i],carrying=i===grip.carrier;
  const air=p.jump>.001;
  p.anim=Math.max(0,p.anim-dt);
  if(air){
    const lift=p.liftOff||0, duration=p.duration-lift;
    const flight=lift?Math.min(duration,Math.sqrt(8*p.apex/9.81)):duration;
    const u=limit((duration-p.anim)/Math.max(.001,flight),0,1);
    const y=p.style==='stepback'&&p.duration-p.anim<.3?0:4*p.apex*u*(1-u);
    p.jump=Math.max(0,p.jump-5.15*dt,y);
  }else p.jump=0;
  const off=Math.exp(-dt*9);
  p.contact=(p.contact||0)*off;p.impact=(p.impact||0)*off;
  p.brake=(p.brake||0)*off;p.cut=(p.cut||0)*off;
  p.rebound=(p.rebound||0)*off;p.boxout=(p.boxout||0)*off;
  p.mark=p.screen=p.reach=0;
  const x=a.x-p.x,z=a.z-p.z,d=Math.max(.001,Math.hypot(x,z));
  const depart=ease((t-a.start)/.55);
  const pace=depart*Math.min(mix(a.speed,Math.min(a.speed,1.87),ease((t-4.32)/1.28)),d*2.46,Math.sqrt(6.8*d));
  let vx=x/d*pace,vz=z/d*pace;
  // Yield to a player ahead, sliding around the near shoulder with a
  // consistent passing side even in a head-on meeting.
  for(const q of g.players){
    if(q===p)continue;
    const dx=q.x-p.x,dz=q.z-p.z,r=Math.max(.001,Math.hypot(dx,dz));
    if(r>2.28)continue;
    const side=(x*dz-z*dx)/d,along=(x*dx+z*dz)/d;
    const closing=pace-(q.vx*x+q.vz*z)/d;
    if(along>0&&Math.abs(side)<.96&&closing>.28){
      const divert=(side<-.12?1:-1)*ease((.96-Math.abs(side))/.7)*ease((closing*.36+.89-along)/.96);
      vx-=z/d*pace*divert*.67;vz+=x/d*pace*divert*.67;
    }
    const keep=1.65*ease((.98-r)/.39);
    vx-=keep*dx/r;vz-=keep*dz/r;
  }
  const scale=Math.min(1,a.speed/Math.max(.01,Math.hypot(vx,vz)));
  const ax=vx*scale-p.vx,az=vz*scale-p.vz;
  const gain=Math.min(1-Math.exp(-9*dt),dt*(air?1.8:depart?6.4:12.3)/Math.max(.001,Math.hypot(ax,az)));
  p.vx+=ax*gain;p.vz+=az*gain;
  const speed=Math.hypot(p.vx,p.vz);
  p.x+=p.vx*dt;p.z+=p.vz*dt;
  if(!air){
    const turn=ease((t-a.start+.34)/.35);
    const seated=ease((.48-d)/.35);
    let tx=mix(speed>.32?p.vx:x,p.team?6.25-p.x:-6.25-p.x,seated);
    let tz=mix(speed>.32?p.vz:z,-8.97-p.z,seated);
    if(!turn&&!carrying){tx=g.ball.x-p.x;tz=g.ball.z-p.z}
    const angle=Math.atan2(p.fx*tz-p.fz*tx,p.fx*tx+p.fz*tz);
    const max=turn?5.9:1.55;
    a.turn+=(limit(angle*8,-max,max)-a.turn)*(1-Math.exp(-dt*15));
    const c=Math.cos(a.turn*dt),s=Math.sin(a.turn*dt),fx=p.fx;
    p.fx=c*fx-s*p.fz;p.fz=s*fx+c*p.fz;
  }
  if(carrying&&t>=grip.gather-.1){
    p.action='catch';p.catchBlend=0;p.freeThrow=false;p.move='';
  }else if(!air&&(!p.anim||!['shoot','block','pass'].includes(p.action))){
    p.move='';p.action=speed>.18?'run':'dead';p.style=p.finish='';p.freeThrow=false;
  }
}

function carry(g,p,dt){
  const {elapsed:t,grip:h,trace:f}=g.outro,b=g.ball;
  const age=t-h.gather,scale=p.data.height/195;
  const sweep=ease(t/.28),forward=.371+.011*Math.sin(7*t);
  const pocketX=p.x+p.fx*forward,pocketZ=p.z+p.fz*forward;
  if(age<0){
    // Let an airborne pass finish and a descending handle bounce exactly
    // once before the player gathers the ball with both hands.
    const u=t/h.gather;
    b.x=mix(h.x,pocketX,u);b.z=mix(h.z,pocketZ,u);
    const bounce=f?.style==='bounce'&&!f.intercepted?.525*f.duration-f.time:h.dip;
    const hit=bounce>0&&bounce<h.gather?bounce:0;
    const first=t<hit,span=first?hit:h.gather-hit;
    const v=first?t/hit:(t-hit)/span;
    b.y=mix(first||!hit?h.y:floor,first?floor:h.catchH+p.jump,v)+4.905*span*span*v*(1-v);
    if(hit&&t>=hit&&t-dt<hit)b.bounces=(b.bounces||0)+1;
    return
  }
  b.owner=h.carrier;
  const fall=h.gather>0?1:sweep;
  b.x=mix(p.x+h.dx,pocketX,fall);b.z=mix(p.z+h.dz,pocketZ,fall);
  b.y=p.jump+mix(h.gather>0?h.catchH:h.h,scale*(1.25-.115*ease(age/.64)+.011*Math.sin(7*age)),ease(age/.32));
}

function tumble(g,dt){
  const {free:v,trace:f,elapsed:t,from}=g.outro,b=g.ball;
  if(f&&t+f.time<.94&&(from==='drop'||from==='rebound')){
    g.phase=from;g.flight={...f,time:f.time+t,winner:-1}
  }else{g.phase='end';g.flight=null}
  const down=from==='drop'&&t+f.time<=f.duration;
  if(down){
    // Keep the scored ball inside the net through the full follow-through.
    const u=(t+f.time)/f.duration;
    b.x=mix(f.x0,f.x,u);b.z=mix(f.z0,f.z,u);
    b.y=mix(f.y0,f.y,u)+4*f.lift*u*(1-u);
    v.vy=(f.y-f.y0+4*f.lift*(1-2*u))/f.duration;
    return
  }
  if(!v.rolling){
    b.y+=v.vy*dt-4.905*dt*dt;v.vy-=9.81*dt;
    if(b.y<=floor){
      b.y=floor;
      if(v.vy<-.88)b.bounces=(b.bounces||0)+1;
      v.vy*=-.57;v.rolling=v.vy<.49;
      v.vx*=.76;v.vz*=.76;
    }
  }
  const drag=Math.exp(-(v.rolling?1.83:.34)*dt);
  v.vx*=drag;v.vz*=drag;
  b.x+=v.vx*dt;b.z+=v.vz*dt;
  if(Math.abs(b.x)>15.65)v.vx=-Math.sign(b.x)*Math.abs(v.vx)*.54;
  if(Math.abs(b.z)>8.82)v.vz=-Math.sign(b.z)*Math.abs(v.vz)*.54;
}

export function stepOutro(g,dt){
  const o=g.outro;
  dt=Math.min(dt,o.duration-o.elapsed);
  if(!(dt>0))return;
  g.time+=dt;o.elapsed+=dt;
  const {x,y,z}=g.ball;
  g.players.forEach((p,i)=>walk(g,p,i,dt));
  // Resolve any remaining close contact without pushing through the LED rail.
  for(let k=0;k<2;k++)g.players.forEach((p,i)=>{
    for(let j=i+1;j<g.players.length;j++){
      const q=g.players[j],r=dist(p,q);
      if(r>=.662||r<.00001)continue;
      const f=(.662-r)*.5/r,dx=f*(q.x-p.x),dz=f*(q.z-p.z);
      p.x-=dx;p.z-=dz;q.x+=dx;q.z+=dz;
    }
    p.x=limit(p.x,-14.46,14.46);p.z=limit(p.z,-8.63,8.63)
  });
  // The two closest teammates exchange a high five on the way to
  // their seats. No one diverts from their path or lets go of the ball.
  if(!o.salute&&o.elapsed>2.95&&o.elapsed<4.91&&g.score[0]!==g.score[1]){
    const team=g.score[0]>g.score[1]?0:1;
    const candidates=g.players.filter((p,i)=>i!==o.grip.carrier&&p.team===team&&
      p.jump<.01&&p.z< -3.5&&Math.hypot(p.vx,p.vz)<3.15);
    let pair,best=Infinity;
    for(let i=0;i<candidates.length;i++)for(let j=0;j<i;j++){
      const a=candidates[i],b=candidates[j];
      const dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz);
      if(d<.76||d>1.37||dx*a.fx+dz*a.fz<-.21||dx*b.fx+dz*b.fz>.21)continue;
      const next=Math.hypot(dx+.41*(b.vx-a.vx),dz+.41*(b.vz-a.vz));
      if(next<.72||next>1.31)continue;
      const focus=g.players[o.focus];
      const diff=Math.abs(d-1)+.25*Math.abs(next-d)+(focus?.team===team?.26*Math.min(dist(a,focus),dist(b,focus)):0);
      if(diff<best){pair=[a,b];best=diff}
    }
    if(pair){
      for(const p of pair)p.reaction={kind:'five',at:g.time,life:.89,mate:pair[p===pair[0]?1:0].data.id};
      o.salute=true
    }
  }
  const p=g.players[o.grip.carrier];
  if(p){g.phase='end';g.flight=null;carry(g,p,dt)}
  else tumble(g,dt);
  turnBall(g,dt,x,y,z);
}
