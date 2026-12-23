import {shootingHand} from './shooting.js';
import {recordRead,resetCoverage} from './coaching.js';
// Defensive contact, stoppages and free throws. Everything needed to
// resume a stoppage is plain, serializable state on the game.
const rim=12.425;
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
const gap=(p,q)=>Math.hypot(q.x-p.x,q.z-p.z);
const attack=team=>team?-1:1;
const mix=(a,b,t)=>a+(b-a)*t;
const ease=x=>(x=clamp(x,0,1),x*x*(3-2*x));

export function initWhistle(g) {
  // Overtimes continue the fourth quarter's team penalty.
  const period=Math.min(g.quarter,4);
  if(!Array.isArray(g.teamFouls)||g.foulPeriod!==period)g.teamFouls=[0,0];
  g.foulPeriod=period;
  g.whistle??=null;
  for(const s of Object.values(g.stats)){s.pf??=0;s.fta??=0;s.ftm??=0}
}
const risk=b=>clamp(1+(78-b.data.def)*.018+Math.max(0,50-b.energy)*.008,.61,1.58);

// Non-shooting contact must be both close and active. A failed reach
// across the body or a defender sliding late into a live drive can foul.
// Convert exposure per second to probability for this simulation tick.
export function checkReach(g,dt) {
  if(g.phase!=='live'||g.training||g.whistle||g.windup)return false;
  const i=g.ball.owner,a=g.players[i];
  if(!a||a.jump>.05||a.team!==g.possession||a.action==='catch')return false;
  const chase=g.scheme?.chase??-1;
  if(chase>=0&&g.clock>.36){
    const b=g.players[chase];
    // Target a legal steal on the ball. No automatic foul far from the
    // handler, against a leaping shooter or on the manually selected player.
    if(b&&b.team!==a.team&&!(g.manual&&chase===g.selected)&&g.held>.19&&
       b.jump<.08&&gap(a,b)<1.02&&gap(b,g.ball)<1.29){
      const team=b.team,bonus=g.teamFouls[team]>=4;
      g._carry();g.foulWait=g.time+.85;
      recordRead(g,'takeFoul',b.data.name+'의 파울로 시간을 멈춥니다.',team);
      stop(g,i,chase,bonus?'bonus':'common','파울 작전',bonus?2:0);
      return true
    }
  }
  if(g.lastReachTrip===g.trip)return false;
  let best=0,offender=-1,label='';
  const speed=Math.hypot(a.vx,a.vz);
  for(let j=5*(1-a.team);j<5*(2-a.team);j++){
    const b=g.players[j],d=gap(a,b);
    if(d>1.14||b.jump>.14)continue;
    const swipe=b.action==='pass'&&b.reach>.82&&gap(b,g.ball)<1.37;
    const touch=Math.min(a.contact||0,b.contact||0);
    const drive=speed>1.52&&(a.move||g.drive||a.vx*attack(a.team)>1.2);
    const lateral=Math.abs(b.vx*a.vz-b.vz*a.vx)/Math.max(.1,speed);
    const closing=((a.x-b.x)*b.vx+(a.z-b.z)*b.vz)/Math.max(.1,d);
    const late=drive&&d<.8&&touch>.16&&(lateral>.82||closing>.35||b.impact>.24);
    if(!late&&!swipe)continue;
    const pressure=g.coverage==='press'?1.4:1;
    const rate=(swipe?1.16:touch*(.29+Math.min(lateral,3)*.096)+.14*b.impact)*pressure*risk(b);
    if(rate>best){best=rate;offender=j;label=swipe?'핸드체킹':'블로킹 파울'}
  }
  if(offender<0||Math.random()>=-Math.expm1(-best*dt))return false;
  // Motion has advanced this tick. Start the loose ball at the current
  // hand position instead of leaving it behind on the previous frame.
  g._carry();
  g.lastReachTrip=g.trip;
  const bonus=g.teamFouls[1-a.team]>=4;
  stop(g,i,offender,bonus?'bonus':'common',label,bonus?2:0);
  return true
}

// The original shot plays through the whistle. Record the defender now,
// before either participant can move out of contact range in the air.
export function tagShot(g,w,f) {
  if(g.training||g.whistle||!f||f.foul)return;
  const p=g.players[w.from];
  const d=gap(p,{x:attack(p.team)*rim,z:0}),inside=d<3.15;
  let best=0,index=-1;
  for(let j=5*(1-p.team);j<5*(2-p.team);j++){
    const b=g.players[j],r=gap(p,b);
    const hand=b.action==='block'&&b.jump>.11&&r<1.28;
    const body=r<.82&&Math.min(p.contact,b.contact)>.07;
    if(!hand&&!body)continue;
    // A straight-up contest is less risky than a late moving challenge.
    const lean=((p.x-b.x)*b.vx+(p.z-b.z)*b.vz)/Math.max(.1,r);
    const crowd=clamp((1.32-r)/.64,0,1);
    const odds=(body ? .125 : 0)+(hand ? .07+.092*crowd : 0)+clamp(lean,0,3)*.025;
    const chance=odds*risk(b)*(inside ? 1.14 : f.points===3 ? .47 : .76);
    if(chance>best){best=chance;index=j}
  }
  if(index>=0&&Math.random()<Math.min(.47,best)){
    f.foul={index,blockerId:f.blocked?g.players[g._nearest(p)].data.id:null};
  }
}

export function resolveFoul(g,f) {
  if(!f.foul||g.training)return false;
  const s=g.stats[f.id];
  if(f.made){
    s.fgm++;if(f.points===3)s.threeMade++;
    s.pts+=f.points;g.score[g.possession]+=f.points;
    if(f.assist!=null)g.stats[f.assist].ast++;
    g.onEvent('score',f.name+' '+f.points+'점 성공 · 추가 자유투  +'+f.points);
  }else{
    // Missed shots on a shooting foul do not count as field goal attempts.
    s.fga--;if(f.points===3)s.threeAtt--;
    if(f.foul.blockerId!=null)g.stats[f.foul.blockerId].blk--;
  }
  stop(g,f.from,f.foul.index,'shooting',f.made?'앤드원':'슈팅 파울',f.made?1:f.points);
  return true
}

function stage(w,name){w.stage=name;w.t=0}
function stop(g,from,index,kind,label,total) {
  const p=g.players[from],q=g.players[index];
  if(!total)g.shotClock=p.x*attack(p.team)>0?Math.max(14,g.shotClock):24;
  const s=g.stats[q.data.id];
  s.pf=(s.pf||0)+1;g.teamFouls[q.team]++;
  const w=g.whistle={kind,label,from,index,team:p.team,shooter:p.data.name,
    shooterId:p.data.id,offender:q.data.name,offenderId:q.data.id,
    total,attempt:1,stage:'dead',t:0,origin:{...g.ball},spot:{x:p.x,z:p.z}};
  if(kind==='common'||kind==='bonus'){
    w.rollX=p.vx*.82+p.fx*.66;w.rollZ=p.vz*.82+p.fz*.66;
  }
  g.phase='dead';g.flight=null;g.windup=null;g.pendingChain=g.pickup=null;g.lastPass=null;
  g.ball.owner=-1;
  // Retain the handler's planted feet during the instant of release.
  clearDead(g,p);
  g.openWindow('foul',w.shooterId);
  const reason=kind==='bonus'?label+' · 팀 파울':label;
  g.onEvent('foul',w.offender+' '+reason+' · '+w.shooter+(total?' 자유투 '+total+'개':' 사이드라인 공격'));
}
function clearDead(g,handler=null){
  for(const a of g.players){
    if(a!==handler){a.move='';a.moveOrigin=null;a.moveT=0}
    a.moveReady=a.separation=0;
    a.mark=a.screen=a.reach=a.contact=a.impact=a.boxout=a.rebound=a.brake=a.cut=0;
    a.secureUntil=a.reachUntil=0;a.seal=-1;
  }
}

// Choose the lowest total travel for each team's lane assignment. Better
// rebounders get a preference for the lane, but never quite across it.
function placeLane(g,w) {
  const dir=attack(w.team),targets=w.targets=[];
  targets[w.from]={x:dir*7.91,z:0};
  function assign(team,spots){
    const pool=[];
    for(let i=team*5;i<team*5+5;i++)if(i!==w.from)pool.push(i);
    let best=Infinity,choice=[];
    const order=[];
    function search(cost,used){
      const n=order.length;
      if(cost>=best)return;
      if(n===spots.length){choice=order.slice();best=cost;return}
      const [x,z]=spots[n];
      for(const i of pool){
        if(used&(1<<i))continue;
        const p=g.players[i],lane=x>8;
        const penalty=lane?Math.max(0,98-p.data.reb)*.086:0;
        order.push(i);
        search(cost+Math.hypot(x*dir-p.x,z-p.z)+penalty,used|(1<<i));
        order.pop();
      }
    }
    search(0,0);
    choice.forEach((id,j)=>targets[id]={x:spots[j][0]*dir,z:spots[j][1]});
  }
  // Three defenders and two offensive rebounders. Everyone else lines
  // up behind both the extended foul line and the three-point arc.
  assign(w.team,[[10.75,-2.81],[10.75,2.81],[4.2,-2.9],[4.2,2.9]]);
  assign(1-w.team,[[11.81,-2.81],[11.81,2.81],[9.77,w.spot.z>0?2.81:-2.81],
                   [5.4,-4.33],[5.4,4.33]]);
}

function placeSide(g,w) {
  const dir=attack(w.team),z=w.spot.z<0?-1:1;
  const x=clamp(w.spot.x,-13.1,13.1),front=x*dir>0;
  if(w.violation)g.shotClock=24;
  w.targets=g.players.map(p=>({x:clamp(p.x+p.vx*.14,-13.25,13.25),z:clamp(p.z+p.vz*.14,-6.82,6.82)}));
  const spot={x,z:7.82*z};
  let nearest=Infinity;
  for(let i=w.team*5;i<w.team*5+5;i++){
    const p=g.players[i],score=gap(p,spot)+(i===w.from?1.45:0);
    if(score<nearest){w.passer=i;nearest=score}
  }
  w.targets[w.passer]=spot;
  w.receiver=w.from===w.passer?w.team*5+(g.players[w.passer].slot===0?1:0):w.from;
  const target=w.targets[w.receiver];
  target.x=clamp(target.x,Math.max(x-4.2,front&&dir>0 ? .54 : -13.23),Math.min(x+4.2,front&&dir<0 ? -.54 : 13.23));
  target.z=z*clamp(target.z*z,1.1,5.44);
  // Clear the receiving spot before anyone moves. A mark standing on
  // top of that spot would otherwise pin the receiver in place.
  for(let i=0;i<10;i++){
    if(i===w.passer||i===w.receiver)continue;
    const q=w.targets[i],d=gap(q,target);
    if(d<1.12){
      const dx=d>.001?(q.x-target.x)/d:-dir;
      const dz=d>.001?(q.z-target.z)/d:0;
      q.x=clamp(target.x+dx*1.12,-13.33,13.33);
      q.z=clamp(target.z+dz*1.12,-6.68,6.68);
      if(gap(q,target)<.92)q.z=target.z-z*1.05;
    }
  }
  w.front=front;
}

// Bounded acceleration, turning and separation also apply in a dead ball.
// Never replace a player's location with an assigned lane coordinate.
function settle(g,w,dt,walk) {
  let remaining=0;
  for(let i=0;i<10;i++){
    const p=g.players[i],goal=walk?w.targets[i]:p;
    const dx=goal.x-p.x,dz=goal.z-p.z,d=Math.hypot(dx,dz);
    const airborne=p.jump>.001;
    p.anim=Math.max(0,p.anim-dt);
    if(airborne){
      const u=p.duration?p.anim/p.duration:0;
      p.jump=Math.max(0,p.jump-5.15*dt,4*(p.apex||0)*u*(1-u));
    }
    const speed=Math.min(5.55,Math.sqrt(26*d),d*9);
    let vx=dx*speed/Math.max(.01,d),vz=dz*speed/Math.max(.01,d);
    if(walk&&d>.29)for(let k=0;k<10;k++){
      if(i===k)continue;
      const q=g.players[k],x=q.x-p.x,z=q.z-p.z,dist=Math.hypot(x,z);
      const ahead=(x*dx+z*dz)/d;
      if(dist>1.61||ahead<0)continue;
      const side=(dx*z-dz*x)/d;
      if(Math.abs(side)>.72)continue;
      const steer=Math.sign(side||1)*Math.min(speed,3)*(.72-Math.abs(side))*(1.61-dist);
      vx+=dz*steer/d;vz-=dx*steer/d;
    }
    const k=Math.min(1,(airborne?4:19)*dt/Math.max(.001,Math.hypot(vx-p.vx,vz-p.vz)));
    p.vx=mix(p.vx,vx,k);p.vz=mix(p.vz,vz,k);
    p.x+=p.vx*dt;p.z+=p.vz*dt;
    const moving=Math.hypot(p.vx,p.vz)>.31;
    if(!airborne){
      p.anim=0;p.style=p.finish='';p.action=moving?'run':'dead';
    }
    const aim=w.total?{x:attack(w.team)*rim,z:0}:g.players[i===w.passer?w.receiver:w.passer]||w.spot;
    const fx=moving?p.vx:aim.x-p.x,fz=moving?p.vz:aim.z-p.z;
    const angle=clamp(Math.atan2(p.fx*fz-p.fz*fx,p.fx*fx+p.fz*fz),-10*dt,10*dt);
    const c=Math.cos(angle),s=Math.sin(angle),old=p.fx;
    p.fx=old*c-p.fz*s;p.fz=old*s+p.fz*c;
    if(w.total||i===w.passer)remaining=Math.max(remaining,d);
    else if(i===w.receiver)remaining=Math.max(remaining,d-.50);
  }
  for(let round=0;round<2;round++)for(let i=0;i<10;i++){
    const p=g.players[i];
    for(let j=0;j<i;j++){
      const q=g.players[j],x=p.x-q.x,z=p.z-q.z,d=Math.hypot(x,z);
      if(d<.605&&d>.0001){
        const a=(.605-d)/d*.5;
        q.x-=x*a;q.z-=z*a;p.x+=x*a;p.z+=z*a;
      }
    }
    const limit=p.inboundReturn?14.38:13.51;
    p.x=clamp(p.x,-limit,limit);
    if(i!==w.passer)p.z=clamp(p.z,-7,7);
  }
  return remaining
}

function releasePose(p,action,duration) {
  p.action=action;p.anim=p.duration=duration;p.apex=0;
  p.style=p.finish=action==='shoot'?'jumper':'';
}
function arc(ball,f,end,t,lift) {
  const u=clamp(t,0,1);
  ball.x=mix(f.x,end.x,u);ball.z=mix(f.z,end.z,u);
  ball.y=mix(f.y,end.y,u)+4*u*(1-u)*lift;
}
function deadBounce(g,w,t=w.t) {
  const origin=w.origin;
  // The ball falls off the iron (or through it) before the reset pass.
  const v=w.total&&origin.y>2.5?4.53:.58;
  const h=Math.max(0,origin.y-.127);
  const hit=(Math.sqrt(v*v+19.62*h)-v)/9.81;
  const after=Math.max(0,t-hit);
  const loose=w.stage!=='reset'&&w.rollX!=null;
  if(loose){
    const drift=-Math.expm1(-4.1*t)/4.1;
    g.ball.x=clamp(origin.x+w.rollX*drift,-14.4,14.4);
    g.ball.z=clamp(origin.z+w.rollZ*drift,-7.6,7.6);
  }
  if(t>=hit&&h>.02&&!w.floorContact){
    w.floorContact=true;g.ball.bounces=(g.ball.bounces??0)+1;
  }
  const bounceSpeed=(v+9.81*hit)*.35;
  g.ball.y=.127+Math.max(0,h-v*t-4.905*t*t,after*(bounceSpeed-4.905*after));
}
function feed(g,w) {
  w.feed={...g.ball};
  const p=g.players[w.total?w.from:w.passer];
  w.feedTime=clamp(gap(p,w.feed)/11+.19,.32,1.42);
  if(w.total)g.phase='free';
  stage(w,'feed')
}
function setUp(g,w,dt) {
  if(w.stage==='dead'){
    settle(g,w,dt,false);deadBounce(g,w);
    if(w.t>.52){
      if(w.total)placeLane(g,w);else placeSide(g,w);
      w.elapsed=w.t;stage(w,'setup');
    }
  }else if(w.stage==='setup'){
    deadBounce(g,w,w.t+(w.elapsed??.52));
    const distance=settle(g,w,dt,true);
    if(distance<.067||w.t>6.4)feed(g,w);
  }else{
    settle(g,w,dt,true);
    const p=g.players[w.total?w.from:w.passer];
    const u=w.t/w.feedTime;
    arc(g.ball,w.feed,{x:p.x+p.fx*.34,z:p.z+p.fz*.34,y:1.15},u,.41);
    if(u>.76)releasePose(p,'catch',.16);
    if(u>=1){
      for(const a of g.players){a.vx=a.vz=0;releasePose(a,'dead',0)}
      g.ball.owner=w.total?w.from:w.passer;
      p.freeThrow=!!w.total;
      releasePose(p,'freeReady',0);
      stage(w,'ready');
    }
  }
}

function sidePass(g,w,dt){
  const p=g.players[w.passer],q=g.players[w.receiver];
  if(w.stage==='ready'){
    if(w.t>.23){stage(w,'release');releasePose(p,'pass',.46)}
    return
  }
  p.anim=Math.max(0,p.anim-dt);
  if(w.stage==='release'){
    const u=ease(w.t/.208);
    Object.assign(g.ball,{x:p.x+p.fx*(.34+u*.30),z:p.z+p.fz*(.34+u*.30),y:mix(1.15,1.47*p.data.height/195,u)});
    if(w.t>=.208){
      w.feed={...g.ball};w.feedTime=.23+gap(p,q)*.048;
      g.ball.owner=-1;stage(w,'flight')
    }
    return
  }
  // The thrower can step back on court only after releasing the ball.
  const u=w.t/w.feedTime;
  p.vz=-Math.sign(w.spot.z||1)*Math.sin(Math.PI*clamp(u,0,1))*1.64/w.feedTime;
  p.z+=p.vz*dt;
  if(!p.anim)p.action='run';
  arc(g.ball,w.feed,{x:q.x+q.fx*.34,y:q.data.height/195*1.47,z:q.z+q.fz*.34},u,1.23*w.feedTime*w.feedTime);
  if(u>.73)releasePose(q,'catch',.15);
  if(u>=1){
    p.vz=0;p.action='idle';
    g.whistle=null;g.half=w.front?0:-1;g.handoff=false;
    resetCoverage(g);g.foulWait=g.time+.58;
    g.lastReachTrip=null;
    g.restartClock=false;g.backTime=0;g.crossed=w.front;
    g.passes=0;g.push=false;g.pushPass=false;g.trap=1;
    g._receive(w.receiver);
    if(g.manual&&w.team===0)g.selected=w.receiver;
  }
}

function throwBall(g,w,p) {
  const data=p.data;
  const odds=clamp(.761+(data.three-74)*.0052+(data.pass-73)*.0019-
    Math.max(0,55-p.energy)*.0017,.49,.94);
  const made=Math.random()<odds;
  const angle=Math.random()*Math.PI*2,r=made?0:.203,duration=.91;
  p.releaseAge=w.t;
  g.stats[w.shooterId].fta++;
  g._fly('free',attack(w.team)*rim+r*Math.cos(angle),3.057,r*Math.sin(angle),duration,
    9.81*duration*duration/8,{made,id:w.shooterId,name:w.shooter,points:1,from:w.from,style:'free',finish:'jumper'});
  stage(w,'flight')
}
function freeResult(g,w,f,p) {
  const stats=g.stats[w.shooterId],dir=attack(w.team),ball=g.ball;
  if(f.made){
    stats.ftm++;stats.pts++;g.score[w.team]++;
    g.onEvent('free',w.shooter+' 자유투 성공  +1');
  }else g.onEvent('miss',w.shooter+' 자유투 실패');
  g.flight=null;
  if(w.attempt<w.total){
    w.origin={...ball};w.floorContact=false;stage(w,'reset');
    return;
  }
  g.whistle=null;p.freeThrow=false;g.lastPass=null;
  if(!g.clock){g._periodEnd();return}
  if(f.made){
    g.openWindow('lastFT');
    const other=1-w.team;
    g._fly('drop',dir*rim,.14,0,.419,.216,{id:w.shooterId,points:1,from:w.from,freeLast:true,style:'free',finish:'jumper',
      passer:g._inbounder(other),side:g.players[5*other+2].z>g.players[5*other+1].z?1:-1});
  }else{
    const duration=.74;
    g._fly('rebound',dir*(10.04+Math.random()*1.46),2.63,(Math.random()<.5?-1:1)*(1.03+Math.random()*1.76),
      duration,9.81*duration*duration/8,{winner:-1,blocked:false,freeDead:true});
  }
}

function freeShot(g,w,dt) {
  const p=g.players[w.from],b=g.ball;
  p.anim=Math.max(0,p.anim-dt);
  if(w.stage==='ready'){
    if(w.t>.45){stage(w,'release');releasePose(p,'shoot',.70);p.releaseAge=0}
  }else if(w.stage==='release'){
    const u=ease(w.t/.274),side=.13*u*shootingHand(p.data);
    b.x=p.x+p.fx*(.34+.08*u)-p.fz*side;
    b.z=p.z+p.fz*(.34+.08*u)+p.fx*side;
    b.y=mix(1.15,2.22*p.data.height/195,u);
    if(w.t>=.274)throwBall(g,w,p);
  }else if(w.stage==='flight'){
    const f=g.flight;
    f.time=Math.min(f.duration,f.time+dt);
    arc(b,{x:f.x0,y:f.y0,z:f.z0},f,f.time/f.duration,f.lift);
    if(!p.anim)releasePose(p,'dead',0);
    if(f.time>=f.duration)freeResult(g,w,f,p);
  }else if(w.stage==='reset'){
    deadBounce(g,w);
    if(w.t>=.52){w.attempt++;feed(g,w)}
  }
}

export function stepWhistle(g,dt) {
  const w=g.whistle;
  if(!w||w.kind==='violation')return false;
  if(w.stage==='dead'&&!w.t)clearDead(g);
  w.t+=dt;
  if(w.stage==='dead'||w.stage==='setup'||w.stage==='feed')setUp(g,w,dt);
  else if(w.total)freeShot(g,w,dt);
  else sidePass(g,w,dt);
  return true
}
