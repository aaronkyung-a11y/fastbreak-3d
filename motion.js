// Off-ball movement in metres, seconds and radians. Keep a player's intended
// velocity separate from physical velocity: a screen can arrest the latter
// immediately without sending the whole formation back the other way.
const cap=(n,a,b)=>Math.max(a,Math.min(b,n));
const ease=n=>(n=cap(n,0,1),n*n*(3-2*n));
const length=(x,z)=>Math.sqrt(x*x+z*z);

export function routeVelocity(dx,dz,speed) {
  const r=length(dx,dz);
  // Allow a planted foot to stay put through centimetre-scale changes to
  // the target. This applies to AI movement only, never to a stick input.
  if(r<.042)return [0,0];
  // Arrive on balance. A short closeout takes small steps, while a full
  // recovery sprint must begin shedding speed well before reaching its mark.
  const gain=Math.min(speed/r,Math.sqrt(16.2/r),2.96)*ease((r-.042)/.157);
  return [dx*gain,dz*gain];
}

export function steer(g,p,lead,has,vx,vz,limit,dt) {
  const defense=p.team!==g.possession;
  const set=g.phase==='live'||g.phase==='pass';
  const receiver=g.phase==='pass'&&p===lead;
  const cut=g.scheme?.cut;
  const pin=cut?.big===p.slot&&g.half<cut.release&&!g.drive;
  const picking=!defense&&!has&&(pin||p.slot===4&&g.play==='pick'&&g.half>=0&&g.half<2.2);
  const pace=length(vx,vz), inv=1/Math.max(.001,pace);
  const nx=vx*inv,nz=vz*inv;
  let slip=0,px=0,pz=0;
  for(const q of g.players){
    if(q===p||q.practiceHidden)continue;
    const dx=q.x-p.x,dz=q.z-p.z,rr=dx*dx+dz*dz;
    if(rr>10.89 || rr<.00001)continue;
    const ally=p.team===q.team;
    const screen=q.action==='screen';
    if(!ally&&(defense&&q===lead||screen))continue;
    if(picking&&(q===lead||q.slot===(pin?cut.wing:0)))continue;
    const r=Math.sqrt(rr);
    // Allow the screen and roll. The other teammates fill a passing window
    // instead of converging on the same spot as a cutter or receiver.
    if(ally&&set&&!has&&!receiver&&!screen) {
      const space=defense?1.51:q===lead?2.53:2.04;
      const keep=ease((space-r)/(space-.74))*(defense?1.85:q===lead?3.66:2.89);
      px-=dx/r*keep;pz-=dz/r*keep;
    }
    if(pace<.72||p.boxout>.17)continue;
    // Resolve crossing paths from relative velocity. A player moving out
    // of the lane requires no evasive step, even at short range.
    const ahead=nx*dx+nz*dz;
    if(ahead<=.05)continue;
    const closing=pace-nx*q.vx-nz*q.vz;
    if(closing<.52)continue;
    const horizon=cap(ahead/closing,0,.39);
    const side=nx*(dz+q.vz*horizon)-nz*(dx+q.vx*horizon);
    const width=ally?1.32:has?.78:.95;
    if(Math.abs(side)>=width)continue;
    const collision=ease((closing*.36+width*.74-ahead)/1.23);
    // Hold the chosen shoulder during a head-on encounter. Reversal of a
    // tiny cross product at the centre line would otherwise cause weaving.
    const turn=Math.abs(side)>.17?-Math.sign(side):Math.sign(p.laneTurn||1);
    const priority=ally?(has||receiver?.43:1):defense?.66:has?.57:.83;
    slip+=turn*collision*ease((width-Math.abs(side))/width)*priority;
  }
  const fresh=!(p.routeTime>=g.time-dt-.001);
  const bend=cap(slip,-.93,.93);
  const turn=p.laneTurn=fresh?bend:p.laneTurn+(bend-p.laneTurn)*(1-Math.exp(-dt*15));
  const forward=pace/Math.sqrt(1+turn*turn);
  vx=(nx-nz*turn)*forward+px;
  vz=(nz+nx*turn)*forward+pz;
  // Round the outside foot on a change of assignment. Running straight
  // back along the same line forces a full stop even if the lane is open.
  const old=length(p.vx,p.vz);
  if(!has&&old>.65&&pace>1.3&&!p.mark&&p.boxout<.1) {
    const reverse=-(p.vx*nx+p.vz*nz)/old;
    const exit=ease((reverse-.27)/.56)*ease((old-.65)/1.18)*ease((pace-1.3)/1.39);
    if(exit>0) {
      const cross=(p.vx*nz-p.vz*nx)/old;
      // Keep pushing off the planted foot when the intended lane moves
      // through the exact reverse direction during a change of possession.
      const side=Math.abs(cross)>.24?Math.sign(cross):
        (!fresh&&p.bendSide)||Math.sign(cross)||(p.slot%2?1:-1);
      p.bendSide=side;
      const bend=side*exit*2.94/old;
      vx-=p.vz*bend;vz+=p.vx*bend;
    }
  }
  if(old<.65||pace<1.3||p.vx*nx+p.vz*nz>0)p.bendSide=0;
  const gain=Math.min(1,limit/Math.max(.01,length(vx,vz)));
  vx*=gain;vz*=gain;
  // A pass, rebound or stopped drive may change a target by metres in a
  // single tick. Ease toward its new velocity before applying acceleration.
  // Close out with two shorter steps. A defender tracking a moving hip
  // still gets a fast first step. At rest a dribble cannot pull him loose.
  const closeout=!has&&defense&&set?ease((old-.65)/2.65)*ease((2.54-pace)/1.93):0;
  const follow=fresh?1:1-Math.exp(-dt*(has?25:defense?19+9*closeout:16));
  p.routeTime=g.time;
  p.routeX=(p.routeX||0)*(1-follow)+vx*follow;
  p.routeZ=(p.routeZ||0)*(1-follow)+vz*follow;
  if(old<.084&&vx*vx+vz*vz<.0001&&p.routeX*p.routeX+p.routeZ*p.routeZ<.0016){
    p.routeX=p.routeZ=0;
  }
  return [p.routeX,p.routeZ];
}

export function orientBody(g,p,lead,has,moving,dt) {
  const defense=p.team!==g.possession;
  let dx, dz;
  if(has){
    dx=(p.team?-12.425:12.425)-p.x;dz=-p.z;
  }else if(defense&&lead){
    // Protect the lane with the chest open to both the mark and the ball.
    const mark=g.players[g.possession*5+(g.training?p.slot:g.scheme?.marks?.[p.slot]??p.slot)];
    // Split vision by bearing. A long skip pass should not swing the
    // defender's torso completely away from a nearby cutter.
    const mx=mark.x-p.x,mz=mark.z-p.z,bx=lead.x-p.x,bz=lead.z-p.z;
    const watch=mark===lead?0:g.coverage==='zone'?.30:.61;
    const m=watch/Math.max(.53,length(mx,mz)),b=(1-watch)/Math.max(.53,length(bx,bz));
    dx=mx*m+bx*b;dz=mz*m+bz*b;
  }else{
    dx=g.ball.x-p.x;dz=g.ball.z-p.z;
  }
  const r=length(dx,dz);
  if(r<(defense&&lead ? .157:.43)){dx=p.fx;dz=p.fz;}else{dx/=r;dz/=r;}
  // The intended receiver opens up to the passer before contact. Keep
  // the running line on lobs and on passes thrown well ahead of a sprint.
  const feed=g.windup?.kind==='pass'?g.windup:g.phase==='pass'?g.flight:g.pickup?.kind==='pass'?g.pickup:null;
  const target=feed&&feed.style!=='alley'&&g.players[feed.to]===p&&!defense;
  const opening=target?ease((5.85-moving)/2.12)*(g.phase==='pass'?.91:feed===g.pickup?.31:.57):0;
  const run=(defense?ease((moving-2.68)/1.95):ease((moving-1.17)/2.08))*(1-opening);
  if(run>0) {
    // A running closeout turns into a defensive slide over several steps.
    // Interpolate angles, since opposing vectors have a zero midpoint.
    let angle=Math.atan2(dx*p.vz-dz*p.vx,dx*p.vx+dz*p.vz);
    if(Math.abs(angle)>2.82&&p.turnSide)angle=p.turnSide*Math.abs(angle);
    p.turnSide=Math.sign(angle);
    const turn=angle*run;
    const c=Math.cos(turn),s=Math.sin(turn),nx=c*dx-s*dz;
    dz=s*dx+c*dz;dx=nx;
  }
  pivotBody(g,p,dx,dz,dt,has?8.3:defense?6.87:6.47,has?14:11);
}

// Carry angular velocity through a change of action. A catch can arrive
// just as the hips are turning the other way; reverse the turn over several
// frames, and brake as the shoulders line up. Rate and gain are in radians/s
// and inverse seconds. The pass gather gets a faster but still eased pivot.
export function pivotBody(g,p,dx,dz,dt,rate,gain=14){
  const spin=p.turnTime>=g.time-dt-.001?p.turnRate||0:0;
  let error=dx*dx+dz*dz>.012?Math.atan2(p.fx*dz-p.fz*dx,p.fx*dx+p.fz*dz):0;
  if(Math.abs(error)>2.81&&Math.abs(spin)>1)error=Math.sign(spin)*(2*Math.PI-Math.abs(error));
  const desired=cap(error*gain,-rate,rate);
  const response=Math.max(23,gain*1.85);
  const delta=(desired-spin)*(1-Math.exp(-dt*response));
  const limit=dt*(gain>18?193:151);
  p.turnRate=spin+cap(delta,-limit,limit);
  p.turnTime=g.time;
  const theta=p.turnRate*dt,c=Math.cos(theta),s=Math.sin(theta);
  const fx=c*p.fx-s*p.fz;
  p.fz=s*p.fx+c*p.fz;p.fx=fx;
}

// Inverse resistance along a collision normal. A defender who squares
// up on two feet can absorb more of the drive than a late closeout.
// A sharp cut, an airborne contest and a tired stand all remove leverage.
export function support(p) {
  if(p.action==='screen')return 3.85;
  const stable=1-ease((p.vx*p.vx+p.vz*p.vz)/7.8);
  const stance=p.action==='defend'?.52:p.action==='dribble'?.12:.20;
  const base=(stable*stance+.25*p.brake)*(1-.67*p.cut);
  const grounded=1-ease(p.jump/.115);
  return 1+grounded*(1.75*p.boxout+base*(.69+.31*ease(p.energy/68)));
}
