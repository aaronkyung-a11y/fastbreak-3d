import {rimStrike,reboundPath} from './rim.js';
import {turnBall} from './ball.js';
import {centerJump,advanceTip,baselineStart} from './tip.js';
import {beginTrip,scout,coverSlot,chaseTarget,weakRoute,screenSpot,clockRoute,lateRead,readCourt,passingLane} from './coaching.js';
import {chooseForm,ballTrack,shotLabel,bank,technique,shootingHand} from './shooting.js';
import {initWhistle,checkReach,tagShot,resolveFoul,stepWhistle} from './whistle.js';
import {openWindow,requestSub,canEnter,late} from './table.js';
import {signature} from './league.js';
import {routeVelocity,steer,orientBody,pivotBody,support} from './motion.js';

// Court units are metres. Positive X always attacks the right-hand basket.
const rim = 12.425, line = 6.75;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const rand = (a, b) => a + Math.random()*(b-a);
const length = (x, z) => Math.sqrt(x*x + z*z);
const dist = (p, q) => length(p.x-q.x, p.z-q.z);
// Check arm reach and lean against the ball itself so shielding protects the dribble.
const canSwipe = (p, ball) => dist(p,ball)<=clamp(0.97+(p.data.height-190)*0.0035,0.91,1.05);
const sign = team => team ? -1 : 1;
const range = p => length(sign(p.team)*rim - p.x, p.z);
const isThree = p => range(p) >= line || Math.abs(p.z) >= 6.60;
const ease = v => (v=clamp(v,0,1), v*v*(3-2*v));
const mix = (a,b,t) => a+(b-a)*t;
// Give the impact a short contact interval so the ball actually touches
// the hardwood even if the exact meeting point is between frames.
const atFloor=y=>y<.264?.125+(y-.125)*ease((y-.17)/.094):y;
const handOrigin=(b,p)=>({...b,
  front:(b.x-p.x)*p.fx+(b.z-p.z)*p.fz,
  right:(b.z-p.z)*p.fx-(b.x-p.x)*p.fz});
const handles = {
  spin:{name:'스핀 무브',duration:.817,shield:.29,shift:3.07},
  cross:{name:'크로스오버',duration:0.48,shield:0.82,shift:4.46},
  between:{name:'비트윈 더 레그',duration:0.57,shield:0.37,shift:2.92},
  behind:{name:'비하인드 백',duration:0.61,shield:0.23,shift:3.81}
};
// All dribbles, including the first one after a catch and the last
// frames of a hand change, meet the same per-player waist-height target.
const dribbleHeight=(p,form)=>1.045*p.data.height/195*(form.height-.046*(p.contact||0));
const passes = {bounce:'바운드 패스',chest:'체스트 패스',overhead:'오버헤드 패스',alley:'앨리웁 패스'};
// Label, finish family, seconds to release, total seconds, vertical leap.
const finishes={
  euro:['유로스텝','layup',.792,1.204,.576],
  pump:['펌프 페이크 점퍼','jumper',.858,1.247,.395],
  post:['포스트 훅','layup',.942,1.305,.426],
  double:['더블 클러치','double',0.51,0.85,0.71],
  dunk:['덩크','dunk',0.38,0.884,0.838],
  twohand:['투핸드 덩크','dunk',0.40,0.926,0.848],
  alley:['앨리웁 덩크','dunk',0.42,0.80,0.81],
  stepback:['스텝백 점퍼','jumper',0.57,0.97,0.43],
  layup:['레이업','layup',0.31,0.69,0.57],
  reverse:['리버스 레이업','layup',0.38,0.76,0.60],
  floater:['플로터','layup',0.29,0.67,0.44],
  jumper:['점프슛','jumper',0.274,0.70,0.4],
  fade:['페이드어웨이','jumper',0.31,0.74,0.45],
  pullup:['풀업 점퍼','jumper',0.274,0.70,0.42]
};
function shotName(style,three,form=0) {
  const name=shotLabel(style,form)||finishes[style]?.[0]||'점프슛';
  return three?(style==='jumper'&&!form?'3점슛':'3점 '+name):name;
}
const statsRow = () => ({pts:0, ast:0, reb:0, stl:0, blk:0, pf:0, ftm:0, fta:0, to:0, fgm:0, fga:0, threeMade:0, threeAtt:0});
function face(p, x, z, dt=1) {
  const cos = p.fx*x + p.fz*z, sin = p.fx*z - p.fz*x;
  const angle = clamp(Math.atan2(sin,cos), -13*dt,13*dt);
  const c = Math.cos(angle), s = Math.sin(angle);
  [p.fx,p.fz] = [p.fx*c-p.fz*s,p.fz*c+p.fx*s];
}
// The scripted poses still use the recorded frame timings. Only the
// live game needs to carry turn velocity from one assignment to the next.
function faceLive(g,p,x,z,dt,factor=1,gain=14) {
  if(g.training)face(p,x,z,dt*factor);
  else pivotBody(g,p,x,z,dt,13*factor,gain)
}
function pose(p, action, duration, height=0) {
  p.finish=''; p.style=''; p.shotForm=0;p.releaseAge=0;p.releasePlan=0;p.liftOff=null; p.move=''; p.moveT=0; p.moveOrigin=null;
  p.catchBlend=0; p.action = action; p.anim = duration; p.duration = duration;
  p.apex = height; if(!duration) p.jump=0;
}
function clearMotion(p) {
  p.contact=p.impact=p.pushX=p.pushZ=p.boxout=p.rebound=p.brake=p.cut=0;
  p.secureUntil=0;p.reachUntil=0;p.seal=-1;p.hang=null;
}
function createPlayer(team,slot,data) {
  return {team,slot,data,x:0,z:0,vx:0,vz:0,fx:sign(team),fz:0,energy:100,
    hand:shootingHand(data),move:'',moveT:0,moveFrom:1,style:'',finish:'',beat:0.27,jump:0,action:'idle',anim:0,duration:0,apex:0,mark:0,reach:0,screen:0};
}

export class Game {
  constructor(home, away, onEvent) {
    this.onEvent = onEvent || (()=>{});
    this.players = [...home.map((d,i)=>createPlayer(0,i,d)),...away.map((d,i)=>createPlayer(1,i,d))];
    this.ball = {x:0, y:1, z:0, owner:0,spinX:0,spinY:0,spinZ:0,spinW:1,bounces:0};
    this.stats = {}; this.bench = {};
    for (const p of this.players) this.stats[p.data.id] = statsRow();
    this.score = [0,0]; this.quarter = 1; this.clock = 90; this.shotClock = 24;
    this.periods=[];this.periodHorn=false;this.tipAnnounced=false;
    this.tempo='normal'; this.manual = false; this.selected = 0; this.breakTime = false; this.finished = false;
    this.offense = 'pick'; this.defense = 'man'; this.time = 0; this.trip = 0;
    this.awayPlay='space'; this.awayDefense='man';
    initWhistle(this);this._start(0);
  }
  // Isolated demonstrations use the same steering, contact and ball solver.
  _setupRep(kind,slot,rival) {
    this.training=true;this.practice=kind;this.manual=true;this.selected=slot;
    this.time=0;this._possession(0);
    this.hero=this.players[slot];this.mate=this.players[5+rival];
    for(let i=0;i<this.players.length;i++) {
      const p=this.players[i];
      clearMotion(p);pose(p,'idle',0);
      Object.assign(p,{x:-12.6+(i%2)*1.8,z:-6+2.58*(i>>1),vx:0,vz:0,fx:sign(p.team),fz:0,
        practiceHidden:p!==this.hero && p!==this.mate});
    }
    this.triggered=false;
    this.playRep=dt=>this.step(dt);
  }
  startReboundRep(slot=4,rival=4) {
    this._setupRep('rebound',slot,rival);
    Object.assign(this.hero,{x:10.16,z:0.31,vx:0.25,fx:1,fz:0,action:'defend'});
    Object.assign(this.mate,{x:8.94,z:0.56,vx:2.2,fx:1,fz:0,action:'run'});
    Object.assign(this.ball,{x:6.88,y:3.38,z:-1.06});
    this._fly('shot',rim-0.19,3.057,0.04,0.72,0.68,{made:false,blocked:false,points:2,
      from:5+rival,name:this.mate.data.name,id:this.mate.data.id,assist:null});
    this.repLength=2.45;
    return this;
  }
  startDriveRep(slot=0,rival=0) {
    this._setupRep('drive',slot,rival);
    this.ball.owner=slot;this.half=0;
    Object.assign(this.hero,{x:5.6,z:0.75,vx:2.4,fx:1,fz:0,action:'dribble',hand:1});
    Object.assign(this.mate,{x:8,z:0.24,fx:-1,fz:0,action:'defend'});
    this._carry();
    this.repLength=2.90;
    return this;
  }
  startAlleyRep(passer=0,receiver=4) {
    this._setupRep('alley',passer,0);
    this.mate.practiceHidden=true;
    this.mate=this.players[passer];this.hero=this.players[receiver];
    Object.assign(this.mate,{x:5.58,z:2.27,vx:1.12,fx:1,fz:0,action:'dribble',hand:1});
    Object.assign(this.hero,{x:8.54,z:-2.31,vx:2.12,vz:1.21,fx:1,fz:0,action:'run',practiceHidden:false});
    face(this.mate,rim-this.mate.x,-this.mate.z);face(this.hero,rim-this.hero.x,-this.hero.z);
    this.mate.beat=1.14;this.ball.owner=passer;this.half=0;this.repLength=2.70;
    this._carry();
    return this;
  }
  _repControl() {
    if(this.practice==='alley') {
      if(!this.triggered && this.time>=0.30) this.triggered=this.pass(this.hero.slot,'alley');
      return {};
    }
    if(this.practice!=='drive' || this.phase!=='live' || this.windup) return {};
    const p=this.hero;
    if(this.time>=0.48 && !this.triggered) this.triggered=this.dribble('cross');
    if(this.time>.955 && !p.move && (range(p)<2.75 || this.time>1.68)) {
      this._shoot(0.97,'layup');return {};
    }
    return {x:this.time<0.39?0.93:0.89,z:this.time<0.39?-0.16:this.time<1.05?0.54:clamp(-p.z*0.5,-0.50,0.50)};
  }
  get active() { return !(this.breakTime || this.finished); }
  get pace() { return this.possession ? 0 : this.tempo==='fast'?1:this.tempo==='slow'?-1:0; }
  get play() { return this.possession===0 ? this.offense : this.awayPlay; }
  get coverage() { return this.possession===1 ? this.defense : this.awayDefense; }
  // Called after roster selection. Keep training and simulations that set
  // their own initial possession independent of the opening ceremony.
  prepareTip(){
    if(this.training||this.time!==0||this.quarter!==1||!this.active||this.tip)return false;
    for(const p of this.players){clearMotion(p);pose(p,'idle',0)}
    centerJump(this);
    return true
  }
  _start(team) {
    this.cheer=null;
    this._possession(team);this.crossed=true;
    this.half = 0; this.side = 1; this.think = 1;
    const offsets = [[3.08,0.95],[6.35,-4.6],[10.78,5.94],[10.5,-2.24],[7.68,2.68]];
    const d = sign(team);
    for(let i=0;i<5;i++) {
      const [x,z] = offsets[i], a = this.players[team*5+i], b = this.players[(1-team)*5+i];
      const l = length(rim-x,z), gap = i===0 ? 1.93 : (i<3 ? 1.7 : 1.39);
      Object.assign(a,{x:x*d,z:z*d,fx:(rim-x)/l*d,fz:-z/l*d,vx:0,vz:0,mark:0,screen:0,reach:0});
      Object.assign(b,{x:a.x+a.fx*gap,z:a.z+a.fz*gap,fx:-a.fx,fz:-a.fz,vx:0,vz:0,mark:0,screen:0,reach:0});
      a.reaction=b.reaction=null;
      clearMotion(a); clearMotion(b);
      pose(a,i===0?'dribble':'idle',0); pose(b,'defend',0);
    }
    this.ball.owner = 5*team;
    this._carry();
  }
  _possession(team, secondChance=false) {
    this.serving=false;this.restartClock=false;this.backTime=0;this.crossed=secondChance;
    this.possession = team;
    this.shotClock = secondChance ? 14 : 24;
    this.trip++;
    beginTrip(this);
    this.side = Math.random() < 0.5 ? 1 : -1;
    this.phase = 'live'; this.windup = null; this.flight = null;
    this.lastPass = null; this.drive = 0; this.half = -1; this.held = 0; this.passes = 0;
    this.think = 0.56; this.trap = rand(0.7,1.8); this.plan = this.play;
    this.secondChance = secondChance;this.directed=false;
    const bigGap = this.players[team*5+3].data.inside - this.players[team*5+4].data.inside;
    this.finisher = Math.random() < clamp(0.42 + bigGap*0.018,0.14,0.81) ? 3 : 4;
    this.releaseBy = rand(5.95,8.95);
    if(!secondChance && this.players[5*team+2]?.z!=null){
      const diff=this.players[5*team+2].z-this.players[5*team+1].z;
      if(Math.abs(diff)>1.05)this.side=diff>0?1:-1;
    }
    this.handoff = false; this.push=false; this.pushPass=false; this.readHelp=false;
    this.cutter = Math.random()<0.5?1:2;
    this.counter = Math.random()<0.5?1:-1;
    this.pendingChain=this.pickup=null;this.movesInTrip=0; this.nextHandle=0.39;
    for (const p of this.players) {
      p.screen=0;p.move='';p.moveT=0;p.moveOrigin=null;p.moveReady=0;p.separation=0;
    }
  }
  _horn(){
    if(this.periodHorn||this.training)return;
    this.periodHorn=true;
    this.onEvent('horn','종료 버저');
  }
  _periodEnd() {
    if(!this.active) return;
    this.clock=0;
    this._horn();
    // Freeze the lineup before interval substitutions touch the live slots.
    this.onInterval?.(this);
    this.periods??=[];
    this.periods[this.quarter-1]=this.score.slice();
    this.pendingChain=this.pickup=null; this.ball.owner = -1; this.phase = 'end';
    this.flight = null; this.windup = null;
    this.finished = this.quarter>=4 && this.score[0]!==this.score[1];
    this.breakTime = !this.finished;
    if(this.sheet){
      this.sheet.timeout=this.sheet.requested=false;
      if(this.breakTime)this.openWindow('interval');
      else this.sheet.queue=[];
    }
    this.onEvent(this.finished?'end':'quarter',this.finished?'경기 종료':this.quarter>=4?'동점 · 연장전 진입':this.quarter+'쿼터 종료');
  }
  nextQuarter() {
    if(!this.breakTime || this.finished) return false;
    this.periodHorn=this.tipAnnounced=this.tenCalled=false;
    this.quarter++; this.clock = this.quarter>4 ? 45 : 90; this.breakTime = false;
    initWhistle(this);
    if(this.sheet&&(this.quarter===3||this.quarter>4))this.sheet.taken=0;
    // Quarters last 90s. Only two second-half timeouts can enter the final two minutes.
    if(this.sheet&&this.quarter===4)this.sheet.taken=Math.max(1,this.sheet.taken);
    for (const p of this.players) p.energy = Math.min(100,p.energy+(this.quarter===3?12:6));
    for (const id in this.bench) this.bench[id] = Math.min(100,this.bench[id]+12);
    if(this.arrow!=null){
      for(const p of this.players){clearMotion(p);pose(p,'idle',0)}
      baselineStart(this,this.arrow);
      this.arrow=1-this.arrow
    }else this._start(this.quarter%4===2 || this.quarter%4===3 ? 1 : 0);
    return true;
  }
  energyOf(id) {
    return this.players.find(p=>p.data.id===id)?.energy ?? this.bench[id] ?? 100;
  }
  openWindow(reason,shooter){openWindow(this,reason,shooter)}
  // Legacy callers can no longer put a player into a live possession.
  substitute(slot,data){
    if(!data||!canEnter(this,slot,data.id))return false;
    return requestSub(this,slot,data.id)==='now'
  }
  _violation(label){
    this.pickup=this.pendingChain=null;
    const p=this.players[this.ball.owner]||this.players[this.flight?.from]||this.players[this.possession*5];
    this.stats[p.data.id].to++;
    const team=1-this.possession,from=team*5;
    const spot={x:this.ball.x,z:this.ball.z};
    this._possession(team);
    this.phase='dead';this.ball.owner=-1;
    const a=this.players[from];
    this.whistle={kind:'common',violation:true,label,team,from,index:-1,offender:p.data.name,
      shooter:a.data.name,shooterId:a.data.id,stage:'dead',t:0,attempt:0,total:0,origin:{...this.ball},spot};
    this.openWindow('violation');
    this.onEvent('violation',p.data.name+' · '+label)
  }
  switchPlayer(slot) {
    if(Number.isInteger(slot) && slot>=0 && slot<5) this.selected = slot;
    else {
      const owner = this.ball.owner;
      if(owner>=0 && owner<5 && owner!==this.selected) this.selected = owner;
      else if(this.possession===1 || owner<0) {
        let best = Infinity;
        for(let i=0, current=this.selected;i<5;i++) {
          const gap = dist(this.ball,this.players[i]);
          if(i!==current && gap<best) {best=gap; this.selected=i;}
        }
      } else this.selected=(this.selected+1)%5;
    }
    if(this.pendingChain && this.pendingChain.from!==this.selected) this.pendingChain=null;
    if(this.pickup?.controlled && this.pickup.from!==this.selected)this.pickup=null;
    return this.selected;
  }
  dribble(kind='cross') {
    if(!this.active || !this.manual || this.whistle || this.handoff || this.possession || this.ball.owner!==this.selected) return false;
    return this._handle(kind);
  }
  // Continue the current bounce on a low input. Do not pull the ball out
  // of midair or change its direction halfway down. The last clock is live.
  _lowDribble(p,kind) {
    if(!p || p.move || p.action!=='dribble' || this.handoff)return false;
    if(Math.min(this.clock,this.shotClock)<=(kind==='shot'?.57:kind==='pass'?.81:1.18))return false;
    // Use the same crest as the active dribble, including the low
    // protected pocket. Always collect from a hand, not from the floor.
    return this.ball.y < .125 + .83*dribbleHeight(p,technique(p.data));
  }
  _waitForBall(kind,preferred,accuracy=null,to=null,manual=false) {
    const from=this.ball.owner,p=this.players[from];
    if(!this._lowDribble(p,kind)){this.pickup=null;return false}
    this.pickup={from,id:p.data.id,trip:this.trip,kind,preferred,accuracy,to,manual,controlled:this.manual&&this.selected===from,
      target:this.players[to]?.data.id,expires:this.time+.56};
    return true;
  }
  _flushPickup() {
    const c=this.pickup,p=this.players[c.from];
    if(c.controlled&&(!this.manual||this.selected!==c.from)||this.phase!=='live'||this.windup||this.ball.owner!==c.from||this.trip!==c.trip||
       p?.data.id!==c.id||this.players[c.to]?.data.id!==c.target||this.time>c.expires){
      this.pickup=null;return;
    }
    if(this._lowDribble(p,c.kind))return;
    this.pickup=null;
    if(c.kind==='pass')this._passTo(c.to,c.manual,c.preferred);
    else if(c.kind==='shot')this._shoot(c.accuracy,c.preferred);
    else this._handle(c.preferred);
  }
  _handle(kind) {
    const i=this.ball.owner,p=this.players[i];
    if(!Object.hasOwn(handles,kind) || !p || this.phase!=='live' || this.windup || p.move ||
        p.jump>0.04 || (p.moveReady>this.time && !this.training)) return false;
    if(kind==='spin'&&Math.min(this.clock,this.shotClock)<1.25&&!this.training)return false;
    if(this._waitForBall('move',kind))return true;
    const move=handles[kind];
    pose(p,'dribble',0);
    p.move=kind; p.moveT=0; p.moveFrom=p.hand||1;
    p.moveOrigin=handOrigin(this.ball,p);
    p.moveFX=p.fx; p.moveFZ=p.fz;
    p.moveDuration=move.duration/technique(p.data).rate;
    p.moveReady=this.time+p.moveDuration+0.095;
    p.energy=Math.max(8,p.energy-(kind==='between'?0.15:0.24));
    this.movesInTrip=(this.movesInTrip||0)+1;
    this.nextHandle=this.held+rand(1.34,1.94);
    this.onEvent('move',p.data.name+' '+move.name);
    return true;
  }
  _handleStep(p,dt) {
    const options=handles[p.move],before=p.moveT;
    p.moveT=Math.min(1,before+dt/(p.moveDuration||options.duration));
    if(before<0.5 && p.moveT>=0.5) {
      this.ball.bounces=(this.ball.bounces??0)+1;
      p.hand=-p.moveFrom;
      // An engaged defender commits to the first shoulder. A tight hand switch
      // protects the ball, while a wider crossover creates a stronger first step.
      const j=this._nearest(p), q=this.players[j], gap=dist(p,q);
      const lane=((q.z-p.z)*p.moveFX-(q.x-p.x)*p.moveFZ)*p.moveFrom;
      const skill=(p.data.speed*0.58+p.data.pass*0.42-q.data.def)*0.009;
      const bite=clamp(0.51+skill+0.22*lane+(p.move==='cross'?0.12:0),0.15,0.89);
      if(gap<2.16 && (this.training || Math.random()<bite)) {
        if(!this.manual || this.selected!==j) q.mark=Math.max(q.mark,p.move==='cross'?0.39:0.28);
        p.separation=this.time+0.81;
      }
    }
    if(p.moveT>=1) {
      p.hand=-p.moveFrom;p.move='';p.moveOrigin=null;p.beat=0.14;
    }
  }
  // Keep only the latest manual command through the hand change. The ID checks
  // protect a restored save when either end of a queued pass has been replaced.
  _chain(to,accuracy,preferred) {
    const from=this.selected,p=this.players[from];
    this.pendingChain=null;
    const incoming=this.pickup?.kind==='move'&&this.pickup.from===from?this.pickup:null;
    const spin=p.move==='spin'||incoming?.preferred==='spin';
    if(this.training || !(p.move||incoming) || p.move && p.moveT>=(spin?.96:.82) || !spin&&Math.min(this.shotClock,this.clock)<=(to==null?1.35:2)) return false;
    this.pendingChain={from,to,accuracy,preferred,id:p.data.id,target:this.players[to]?.data.id,
      trip:this.trip,move:p.move||incoming.preferred,expires:this.time+(spin?1.53:incoming?1.18:.64)};
    return true;
  }
  _flushChain() {
    const c=this.pendingChain, p=this.players[c.from];
    if(this.pickup?.kind==='move'&&this.pickup.from===c.from&&c.move===this.pickup.preferred)return;
    if(!this.manual || this.training || this.phase!=='live' || this.windup || this.possession!==0 ||
      this.selected!==c.from || this.ball.owner!==c.from || this.trip!==c.trip || this.time>c.expires ||
      p?.data.id!==c.id || p.move!==c.move || this.players[c.to]?.data.id!==c.target) {
      this.pendingChain=null;return;
    }
    if(p.move==='spin'&&p.moveT<.96||p.moveT<0.82 && Math.min(this.shotClock,this.clock)>(c.to==null?1.35:2)) return;
    this.pendingChain=null;
    if(c.to==null) this._shoot(c.accuracy,c.preferred);
    else this._passTo(c.to,true,c.preferred);
  }
  shoot(accuracy=0.7, preferred='auto') {
    if(!this.active || !this.manual || this.whistle || this.handoff || this.flight?.foul) return false;
    if(this.possession===1) {
      const p=this.players[this.selected];
      if(p.reach>0 || p.jump>0.05 || p.anim>0 || this.phase==='inbound') return false;
      p.reach=0.85; pose(p,'block',0.70,0.48+0.0016*p.data.def);
      return true;
    }
    if(this.phase!=='live' || this.windup || this.ball.owner<0) return false;
    if(this.ball.owner!==this.selected) return this._passTo(this.selected);
    const quality=clamp(Number.isFinite(accuracy)?accuracy:0.7,0,1);
    return this._chain(null,quality,preferred) || this._shoot(quality,preferred);
  }
  pass(targetSlot,preferred='auto') {
    if(!this.active || !this.manual || this.whistle || this.handoff || this.phase!=='live' || this.ball.owner<0) return false;
    if(this.possession===1) {
      const p=this.players[this.selected], a=this.players[this.ball.owner];
      if(p.reach>0 || p.anim>0 || this.windup) return false;
      const gap=dist(p,a), exposed=canSwipe(p,this.ball);
      p.reach=1.13; pose(p,'pass',0.28);
      if(gap<1.66 && exposed && Math.random()<clamp(0.38+0.008*(p.data.def-a.data.pass)+(1.1-gap)*0.44,0.09,0.72)*(handles[a.move]?.shield??1)) this._take(this.selected,a.data.id);
      else {this.onEvent('info',gap>=1.66?'상대에게 더 가까이 붙으세요':!exposed?'공이 있는 쪽으로 붙으세요':'스틸 실패'); p.mark=0.42;}
      return true;
    }
    if(this.windup) return false;
    if(preferred==='alley') {
      const from=this.ball.owner;
      const requested=from!==this.selected?this.selected:Number.isInteger(targetSlot)?targetSlot:-1;
      const target=this._lobTarget(this.players[from],requested);
      if(target<0) {
        this.onEvent('info',Math.min(this.shotClock,this.clock)<=1.5?'앨리웁을 시도할 시간이 부족합니다':'골밑으로 파고드는 장신 동료를 찾으세요');
        return false;
      }
      return from===this.selected && this._chain(target,null,preferred) || this._passTo(target,true,preferred);
    }
    if(this.ball.owner!==this.selected) return this._passTo(this.selected,false,preferred);
    const target = Number.isInteger(targetSlot) && targetSlot>=0 && targetSlot<5 && targetSlot!==this.selected ?
      targetSlot : this._bestTarget(this.players[this.selected]);
    return this._chain(target,null,preferred) || this._passTo(target,true,preferred);
  }
  _lobTarget(p,requested=-1) {
    if(Math.min(this.clock,this.shotClock)<=1.50 || range(p)>11) return -1;
    let best=-Infinity,target=-1;
    for(let i=5*p.team;i<5*p.team+5;i++) {
      const q=this.players[i], r=range(q);
      if(q===p || (requested>=0 && i!==requested) || q.practiceHidden || q.jump>0.08 ||
        r>4.6 || dist(q,p)<1.22 || (!this.training && (q.data.height<194 || q.energy<17)))continue;
      const open=dist(q,this.players[this._nearest(q)]);
      const approach=((sign(q.team)*rim-q.x)*q.vx-q.z*q.vz)/Math.max(0.1,r);
      const value=0.043*(q.data.inside+q.data.height-265)+Math.min(2.7,open)-r*0.46+
        clamp(approach*0.23,-1.2,1)+(signature(q.data)==='alley'?0.83:0);
      if(value>best){target=i;best=value;}
    }
    return target;
  }
  _passTo(to,manual=false,preferred='auto') {
    const from = this.ball.owner;
    if(to===from || to<0 || to>9 || from<0 || this.windup || this.phase!=='live') return false;
    const p = this.players[from], q = this.players[to];
    if(p.move==='spin'&&p.moveT<.96)return false;
    const gap=dist(p,q), crowd=dist(p,this.players[this._nearest(p)])<1.37;
    let style=preferred;
    if(!Object.hasOwn(passes,style)) {
      const postFeed=range(q)<4.05 || q.vx*sign(p.team)>2.51;
      if(gap>9.25 || (crowd && gap>6.5 && Math.random()<0.54)) style='overhead';
      else if(gap>1.54 && gap<8.64 && Math.random()<(postFeed?0.56:crowd?0.36:0.16)) style='bounce';
      else style='chest';
    }
    const overhead=style==='overhead',lob=style==='alley';
    if(lob && this._lobTarget(p,to)<0) return false;
    if(this._waitForBall('pass',style,null,to,manual))return true;
    this.windup={kind:'pass',style,time:0,delay:lob?0.24:overhead?0.208:0.185,from,to,id:p.data.id,
      data:p.data,manual,origin:handOrigin(this.ball,p)};
    pose(p,'pass',lob?0.52:overhead?0.47:0.43); p.style=style;
    return true;
  }
  _shotStyle(p,L,clock,gap,preferred) {
    const euro=L<=4.6&&clock>.865,post=L<=4.3&&clock>1.01,pump=clock>.93;
    if(euro&&preferred==='euro'||post&&preferred==='post'||pump&&preferred==='pump')return preferred;
    const power=L<=2.35 && p.data.height>=194 && (p.energy>17 || this.training) && clock>0.414;
    const canDouble=L<=3.25 && clock>0.54;
    const step=L>=2.75 && clock>0.62 && p.jump<0.04;
    if((preferred==='dunk'||preferred==='twohand') && power || preferred==='double' && canDouble ||
       preferred==='stepback' && step ||
       preferred==='reverse' && L<=2.95 && clock>0.414 ||
       preferred==='layup' && L<=3.45 || preferred==='floater' && L<=5.6 ||
       preferred==='fade' || preferred==='jumper' || preferred==='pullup') return preferred;
    if(preferred!=='auto') return L<=3.45?'layup':'jumper';
    const speed=length(p.vx,p.vz), lateral=Math.abs(p.z),special=signature(p.data);
    // Watch the help defender before committing to the finish. Reserve
    // these longer gathers for possessions with a full release window.
    if(!this.training&&gap<1.76){
      const defender=this.players[this._nearest(p)];
      if(post&&L>1.24&&speed<2.25&&p.data.pos>=3&&
         Math.random()<(this.play==='post'||p.data.height>defender.data.height+6?.48:.17))return 'post';
      if(euro&&L>1.94&&speed>2.21&&p.data.pos<=2&&Math.random()<.32)return 'euro';
      if(pump&&L>2.17&&L<7.68&&speed<2.65&&defender.reach<=0&&
         Math.random()<(length(defender.vx,defender.vz)>2.9?.38:.087))return 'pump';
    }
    if((power && (special==='twohand'||special==='dunk') ||
        canDouble && special==='double' || step && special==='stepback' && L<7.43 ||
        L>3.2 && (special==='fade'||special==='pullup') || L<2.45 && clock>0.414 && special==='reverse' ||
        L>2.2 && L<5.6 && special==='floater') && Math.random()<0.60)return special;
    if(L<2.9 && clock>0.36) {
      const under=sign(p.team)*p.x>11.35 && lateral>0.52;
      if(under && L<2.45 && clock>0.414 && Math.random()<0.43) return 'reverse';
      if(canDouble && gap<1.55 && Math.random()<(p.slot<3?0.43:0.24)) return 'double';
      if(power && L<2.04 && p.data.inside>=77 &&
          Math.random()<clamp(0.40+(p.data.inside-82)*0.024+(gap-1)*0.19,0.21,0.86)) return Math.random()<0.38?'twohand':'dunk';
      return 'layup';
    }
    if(L<5.3 && gap<1.85 && Math.random()<(p.slot<3?0.53:0.26)) return 'floater';
    if(step && L>4.45 && L<7.49 && speed<4.1 && Math.random()<(gap<1.74?0.34:0.135))return 'stepback';
    if(L<7.34 && gap<1.58 && Math.random()<(p.slot>=2?0.51:0.26)) return 'fade';
    return speed>2.58 && Math.random()<0.76?'pullup':'jumper';
  }
  _shoot(accuracy=null,preferred='auto') {
    const i=this.ball.owner, p=this.players[i];
    if(!p || this.windup || this.phase!=='live') return false;
    if(p.move==='spin'&&p.moveT<.96)return false;
    if(this._waitForBall('shot',preferred,accuracy))return true;
    const L=range(p), clock=Math.min(this.shotClock,this.clock), gap=dist(p,this.players[this._nearest(p)]);
    const style=this._shotStyle(p,L,clock,gap,preferred);
    const [,family,release,duration,jump]=finishes[style];
    const timing=family==='jumper'&&style!=='stepback'?technique(p.data).delay:0;
    const delay=Math.min(release+timing,Math.max(0.11,clock-0.025));
    this.windup={kind:'shot',style,time:0,delay,from:i,id:p.data.id,data:p.data,energy:p.energy,
      origin:handOrigin(this.ball,p),accuracy,points:isThree(p)?3:2,takeoff:L,side:p.z>0?1:-1,aimX:sign(p.team)*rim-p.x,aimZ:-p.z};
    pose(p,'shoot',duration,jump);
    p.finish=family; p.style=style;p.releasePlan=delay;
    // Only grounded attempts get a plant. Keep the original release and landing.
    this.windup.plant=style==='euro'?.506:style==='post'?.681:style==='pump'?delay-.243:style==='stepback'?0.345:p.jump>0.01 || delay<0.20 ? 0 : clamp(delay*0.19,0.05,0.08);
    p.shotForm=chooseForm(this,p,style,gap,L);
    p.liftOff=this.windup.plant;
    if(p.jump>.025)p.liftOff=null;
    if(!['stepback','euro','post','pump'].includes(style))this._contest(p);
    return true;
  }
  _contest(p) {
    const j=this._nearest(p), b=this.players[j];
    if(!(this.manual && this.selected===j) && dist(b,p)<1.88 && b.reach<=0 && b.anim<=0 && (this.practice==='drive' || Math.random()<0.82)) {
      b.reach=0.88; pose(b,'block',0.71,0.46+0.0014*b.data.def);
    }
  }
  _nearest(p,team=1-p.team) {
    let nearest=-1, best=Infinity;
    for(let k=team*5;k<team*5+5;k++) {
      const gap = dist(this.players[k],p);
      if(gap<best) {nearest=k;best=gap;}
    }
    return nearest;
  }
  _take(i,oldId) {
    const p=this.players[i];
    this.stats[oldId].to++; this.stats[p.data.id].stl++;
    this._possession(p.team);
    this.push=Math.random()<0.69+this.pace*0.29;
    this._receive(i);
    if(!p.team && this.manual) this.selected=i;
    this.onEvent('steal',p.data.name+' 스틸');
  }
  _receive(i) {
    const p=this.players[i]; this.ball.owner=i; this.phase='live'; this.flight=null; this.windup=null;
    this.pickup=null;this.held=0; this.drive=0; this.readHelp=false;this.directed=false;
    this.think=(this.push?rand(0.24,0.38):rand(0.37,0.74))*(1-this.pace*0.24);
    this.catchFrom={...this.ball}; this.catchTime=this.time; this.nextHandle=rand(0.26,0.49);
    if(p.rebound>0 && p.action==='catch' && p.jump>0.08) {
      p.secureUntil=this.time+p.anim+0.155;
    } else p.secureUntil=0;
    p.catchDX=this.ball.x-p.x;p.catchDZ=this.ball.z-p.z;p.catchH=this.ball.y-p.jump;
    const b=this.players[this._nearest(p)];
    p.hand=(b.z-p.z)*p.fx-(b.x-p.x)*p.fz>0?-1:1;
    p.beat=0;p.catchBlend=0;p.separation=0;
    if(p.action!=='catch' || p.jump<0.08) pose(p,'catch',0.18);
    this._carry();
  }
  _carry() {
    const p=this.players[this.ball.owner];
    if(!p) return;
    const h=p.data.height/195, v=length(p.vx,p.vz);
    const beat=p.beat??this.time*6.42+0.27;
    const form=technique(p.data),peak=dribbleHeight(p,form);
    // The ball carries slightly ahead of the outside shoe on a run.
    // Limit the push while gathering and as the defence closes the lane.
    const crest=Math.abs(Math.cos(beat)),run=ease(v/5.4);
    const pocket=.384+.04*(h-.95)+form.side;
    const reach=.31+v*.019+form.lead;
    let y=.125+peak*crest,origin=null,blend=1;
    let right=(pocket+.104*ease((1.07-y)/.46))*(p.hand||1);
    let front=reach+run*(1-crest)*(.124+.046*Math.sin(beat*2));
    if(this.windup) {
      const w=this.windup,t=w.time/w.delay, shot=w.kind==='shot',style=w.style||p.finish;
      if(!shot) {
        right=0;
        if(style==='alley') {front=0.421+0.129*t*t;right=0.16*t;y=h*(1.68+0.62*t)+0.14*Math.sin(t*Math.PI);}
        else if(style==='overhead') {front=0.337+0.073*t*t; y=h*(2.11+0.12*Math.sin(t*Math.PI));}
        else if(style==='bounce') {front=0.35+0.27*t; y=h*(1.46-0.41*t*t);right=0.11*(p.hand||1);}
        else {front=0.34+0.31*t; y=1.47*h;}
      } else {
        if(style==='alley'){
          right=.18;front=.41+.17*t;y=3.20+.064*Math.sin(Math.PI*t)
        }else [right,front,y]=ballTrack(p,w,t);
      }
      origin=w.origin;
      blend=style==='alley'&&shot?ease(t):ease(t*(style==='stepback'?5.7:style==='double'?3.86:shot?2.42:1.42));
      if(shot&&style!=='stepback'&&style!=='alley'){
        // A low dribble needs a longer pickup. Carry the forward inertia
        // of the bounce instead of freezing the pickup at a world point.
        const span=style==='double'?.128:Math.min(.165,w.delay*.46);
        const q=clamp(w.time/span,0,1);
        blend=1-(1-q)*(1-q)*(1+.68*q);
      }
    } else if(p.move) {
      const t=p.moveT, u=clamp((t-0.12)/0.76,0,1), edge=Math.abs(2*u-1);
      const down=1-edge, side=p.moveFrom;
      // Coordinates are forward/right in the handler's torso frame, in metres.
      if(p.move==='spin'){
        // The bounce crosses behind the pivot in court coordinates.
        // Convert it back to the moving shoulder frame so the ball does
        // not orbit the player's waist while it is out of both hands.
        const turn=2*Math.PI*ease((t-.034)/.932);
        const long=-.554+.275*edge,wide=.813*(1-2*u);
        const free=ease((.79-edge)/.354);
        right=side*mix(.394*(1-2*ease(u)),wide*Math.cos(turn)-long*Math.sin(turn),free);
        front=mix(.315,long*Math.cos(turn)+wide*Math.sin(turn),free);
      }else if(p.move==='cross') {
        right=side*(1-2*ease(u))*(0.43+0.17*Math.sin(Math.PI*u));
        front=0.31+0.352*Math.sin(Math.PI*u);
      } else if(p.move==='between') {
        right=side*(0.452-0.904*ease(u));
        front=0.32*ease((t-0.69)/0.28)+0.04*edge+0.286*Math.sin(2*Math.PI*u);
      } else {
        right=side*0.505*Math.cos(Math.PI*ease(u));
        front=0.25-0.706*Math.sin(Math.PI*u);
      }
      // Return the dribble to its normal pocket over the last few frames.
      // The first ordinary bounce must start where the receiving hand ends.
      const widen=p.move==='spin'?.018:p.move==='between'?.050:p.move==='behind'?.055:.052;
      right+=side*(widen+.62*form.side)*Math.cos(Math.PI*ease(u));
      const exit=ease((t-.855)/.145);
      right=mix(right,-side*pocket,exit);
      front=mix(front,reach,exit);
      y=.126+peak*(1-down)*(1+.25*down);
      y=mix(y,.125+peak*Math.cos(.14),exit);
      origin=p.moveOrigin;blend=ease(t/0.18);
    } else if(p.action==='catch') {
      // Keep the catch in the moving receiver's frame as the elbows flex.
      // Both hands absorb the pass before the guide hand rolls off.
      const age=Math.max(0,this.time-(this.catchTime??this.time));
      const board=p.secureUntil>this.catchTime;
      const absorb=ease(age/(board?.34:.08)),chest=board?.432:.4;
      const transfer=board?ease(1-(p.secureUntil-this.time)/.14):ease((age-.04)/.14);
      p.catchBlend=transfer;
      const dx=p.catchDX??(this.catchFrom?.x??this.ball.x)-p.x,dz=p.catchDZ??(this.catchFrom?.z??this.ball.z)-p.z;
      const x=p.x+mix(mix(dx,chest*p.fx,absorb),p.fx*front-p.fz*right,transfer);
      const z=p.z+mix(mix(dz,chest*p.fz,absorb),p.fz*front+p.fx*right,transfer);
      y=mix(p.jump+mix(p.catchH??1.45*h,(board?1.48:1.41)*h,absorb),.125+peak,transfer);
      Object.assign(this.ball,{x,y,z});return;
    }
    if(!this.windup && !p.move && p.contact>0.04 && p.action==='dribble') {
      const exposed=clamp(-(p.fx*p.pushX+p.fz*p.pushZ),0,1)*p.contact;
      front*=1-0.62*exposed;
      right*=1+0.18*exposed;
    }
    let x=p.x+p.fx*front-p.fz*right,z=p.z+p.fz*front+p.fx*right;
    if(p.finish==='dunk' && this.windup) {
      const u=this.windup.time/this.windup.delay;
      const k=p.style==='alley'?u**3:ease((u-(p.shotForm?.772:.732))/(p.shotForm?.228:.268));
      x+=(sign(p.team)*(rim-0.08)-x)*k;z*=1-k;
      const reach=length(x-p.x,z-p.z);
      if(reach>0.74) {x=p.x+(x-p.x)*0.74/reach;z=p.z+(z-p.z)*0.74/reach;}
      if(k>0.97 && reach>0.83) p.style=p.finish='layup';
    }
    if(origin && blend<1) {
      x=origin.x+(x-origin.x)*blend; y=origin.y+(y-origin.y)*blend;z=origin.z+(z-origin.z)*blend;
      if(origin.front!=null){
        const fx=p.x+p.fx*origin.front-p.fz*origin.right;
        const fz=p.z+p.fz*origin.front+p.fx*origin.right;
        const arc=(this.windup?.kind==='pass'?.115:this.windup?.kind==='shot'?.04:0)*4*blend*(1-blend);
        x+=(fx-origin.x)*(1-blend)+p.fx*arc;z+=(fz-origin.z)*(1-blend)+p.fz*arc;
      } else if(this.windup?.kind==='shot'&&p.style!=='alley'){
        const carry=this.windup.time*(1-blend);
        x+=p.vx*carry;z+=p.vz*carry;
      }
    }
    if(!this.windup)y=atFloor(y);
    Object.assign(this.ball,{x,y,z});
  }
  _fly(kind,x,y,z,duration,lift,meta={}) {
    const {x:x0,y:y0,z:z0}=this.ball;
    this.ball.owner=-1; this.windup=null; this.phase=kind;
    this.flight={x0,y0,z0,x,y,z,duration,lift,time:0,...meta};
  }
  _passRelease(w) {
    const p=this.players[w.from], q=this.players[w.to];
    const data=w.data || p.data;
    const style=w.style||'chest', bounce=style==='bounce', lob=style==='alley', overhead=style==='overhead'||lob;
    const speed=(12.7+0.044*data.pass)*(bounce?0.79:overhead?0.93:1.04);
    const gap=dist(p,q), duration=clamp(gap/speed,bounce?0.34:0.19,1.52);
    const pressure=this.coverage==='press';
    let defender=-1,best=0;
    for(let j=5*(1-p.team);j<5*(1-p.team)+5;j++) {
      const b=this.players[j], t=((b.x-p.x)*(q.x-p.x)+(b.z-p.z)*(q.z-p.z))/(gap*gap+0.001);
      if(t<0.09 || t>0.98) continue;
      const lane=length(b.x-p.x-(q.x-p.x)*t,b.z-p.z-(q.z-p.z)*t);
      // A high pass clears an early contest. A long bounce is readable in traffic.
      const penalty=overhead?(t<0.4?0.47:1.17):bounce?(gap>8.8?1.56:t<0.68?0.68:1.03):1;
      const risk=penalty*clamp(1-lane/1.15,0,1)*clamp(0.087+(b.data.def-data.pass)*0.0022+(pressure?0.047:0)+0.0062*(gap-6),0.02,0.31)*clamp(b.energy/70,0.45,1);
      if(risk>best){best=risk;defender=j;}
    }
    const movingLane=this.play==='motion' && length(q.vx,q.vz)>2.2;
    const intercepted=!this.training && defender!==-1 && Math.random()<best*(this.handoff?0.19:movingLane?0.68:1);
    if(lob && !intercepted) {
      const x=sign(p.team)*(rim-0.66),z=clamp(q.z*0.18,-0.42,0.42);
      const air=clamp(0.49+length(x-p.x,z-p.z)*0.052,0.62,1.07);
      this._fly('pass',x,3.20,z,air,9.81*air*air/8,
        {style,from:w.from,to:w.to,id:w.id,name:data.name,pass:data.pass,manual:w.manual});
      return;
    }
    const target=intercepted?defender:w.to, b=this.players[target];
    const air=intercepted?Math.max(0.17,dist(p,b)/16):duration;
    const lift=overhead?0.33+1.11*air*air:0.062+0.93*air*air;
    this._fly('pass',b.x,(bounce?1.21:overhead?1.70:1.49)*b.data.height/195,b.z,air,lift,
      {style,from:w.from,to:target,intercepted,id:w.id,name:data.name,pass:data.pass,manual:w.manual});
  }
  _shotRelease(w) {
    const p=this.players[w.from], d=sign(p.team), L=range(p), three=w.points?w.points===3:isThree(p);
    const rimShot=L<3.08, b=this.players[this._nearest(p)];
    // Mark the exact last frame of fingertip contact, including buzzer shots.
    p.releaseAge=p.duration-p.anim;
    let contest=0,help=0;
    for(let i=(1-p.team)*5;i<(1-p.team)*5+5;i++) {
      const a=this.players[i], gap=dist(p,a);
      const ahead=((a.x-p.x)*(d*rim-p.x)-(a.z-p.z)*p.z)/(gap*L+0.001);
      const pressure=clamp((2.12-gap)/1.59,0,1)*clamp(0.7+0.45*ahead,0.35,1)*(a.data.def/79)*(a.action==='block'?1.25:1)*clamp(0.61+a.energy/160,0.69,1);
      contest=Math.max(contest,pressure); help+=pressure;
    }
    const data=w.data || p.data;
    const skill=three?data.three:rimShot?data.inside:0.55*data.inside+0.45*data.three;
    const style=p.style||p.finish||'jumper';
    const base=three?0.493:style==='alley'?0.878+((this.lastPass?.pass??75)-75)*0.002:p.finish==='dunk'?0.91:style==='floater'?0.604:rimShot?0.752:0.58;
    const difficulty=style==='post'?.033:style==='euro'?.045:style==='double'?0.056:style==='reverse'?0.034:style==='fade'?0.032:
      style==='stepback'?0.033:style==='pullup'?0.012:style==='jumper' && rimShot?0.055:0;
    const screen=style==='pump'&&w.bit?.53:style==='post'?clamp(.76+(b.data.height-p.data.height)*.017,.61,.98):
      style==='euro'?.69:style==='double'?0.58:style==='reverse'?0.69:style==='floater'?0.86:
      style==='fade'?0.74:1;
    contest*=screen;help*=screen;
    const beatDefender=p.separation>this.time?0.028:0;
    const long=three?Math.max(0,L-7.26)*0.068:rimShot?Math.max(0,L-1.5)*0.056:Math.max(0,L-4)*0.017;
    const fatigue=Math.max(0,70-(w.energy??p.energy))*0.00165;
    const timing=w.accuracy===null ? 0 : (w.accuracy-0.59)*0.49;
    const inRhythm=this.play==='motion' && this.passes>=2 && this.lastPass && this.time-this.lastPass.time<2.35;
    const shotBonus=inRhythm?clamp(0.052+((this.lastPass.pass??75)+data.speed-150)*0.0013,0.012,0.082):0;
    // Deep zone defenders help contest close finishes. A broken press leaves space.
    const coverageEffect=this.coverage==='zone' && L<4.65 ? -0.064*clamp(help,0,1.3) :
      this.coverage==='press' && contest<0.55 ? 0.041 : 0;
    const odds=clamp(base+coverageEffect+shotBonus+beatDefender-difficulty+(skill-76)*0.0058-contest*(rimShot?0.2:three?0.127:0.147)-Math.max(0,help-contest)*0.096-long-fatigue+timing,L>10?0.012:0.085,0.962);
    const blocked=!this.training && b.action==='block' && b.jump>0.2 && b.anim>.131 &&
      dist(b,p)<1.35 && dist(b,this.ball)<1.29 && Math.random()<screen*screen*clamp((b.data.def-55)*0.0025+(b.data.height-data.height)*0.0023+(this.manual && b.team===0 && b.slot===this.selected?0.28:0.01),0.03,0.54);
    const made=!!this.training || !blocked && Math.random()<odds, points=three?3:2;
    let stats=this.stats[w.id]; stats.fga++; if(three) stats.threeAtt++;
    if(blocked) this.stats[b.data.id].blk++;
    if(p.data.id===w.id) p.energy=Math.max(8,p.energy-0.42);
    else if(this.bench[w.id]!=null) this.bench[w.id]=Math.max(8,this.bench[w.id]-0.42);
    const glass=style==='layup'&&p.shotForm===1&&this.ball.x*d<12.47&&!blocked;
    const t=style==='post'?.63+L*.057:style==='euro'?.368+L*.052:glass?.583+L*.044:p.finish==='dunk'?style==='alley'?.142:.119:style==='floater'?0.74+L*0.049:style==='double'?0.34+L*0.041:
      style==='reverse'?0.41+L*0.042:style==='layup'?0.36+L*0.051:clamp(0.53+L*0.086,0.57,1.90);
    const angle=rand(0,Math.PI*2);
    const iron=blocked||made?null:rimStrike(this.ball,d,angle,three);
    const assist=this.lastPass && this.time-this.lastPass.time<4.6 && this.lastPass.id!==w.id ? this.lastPass.id : null;
    // A deflection meets the near hand of the contesting defender.
    // Carry that hand through the rebound frame so slow motion shows
    // the contact on the exact tick the direction changes.
    const off=(this.ball.x-b.x)*b.fz-(this.ball.z-b.z)*b.fx;
    const tip=blocked?{id:b.data.id,index:b.team*5+b.slot,side:off<0?-1:1}:null;
    const reach=blocked?clamp(.055+.065*dist(b,this.ball),.066,.127):0;
    this._fly('shot',iron?.x??d*rim,iron?.y??3.057,iron?.z??0,blocked?reach:t,blocked?.034:9.81*t*t/8,
      {finish:p.finish,style,form:p.shotForm,glass,iron,made,blocked,points,id:w.id,name:data.name,from:w.from,assist,blocker:b.data.name,tip});
    if(tip)this._blockTarget(this.flight);
    tagShot(this,w,this.flight);
    this.onEvent('shoot',data.name+' '+shotName(style,three,p.shotForm));
  }
  _blockTarget(f) {
    const b=this.players[f.tip.index],scale=b.data.height/200;
    const side=f.tip.side*.266*scale,front=.534*scale;
    f.x=b.x+b.fx*front+b.fz*side;f.z=b.z+b.fz*front-b.fx*side;
    f.y=b.jump+2.324*scale;
  }
  _result(f) {
    if(resolveFoul(this,f))return;
    const d=sign(this.possession);
    if(f.made) {
      const finisher=this.players[f.from];
      if(f.finish==='dunk'&&finisher?.action==='shoot'&&finisher.jump>.43&&range(finisher)<1.02){
        const hold=f.style==='twohand'?.235:f.style==='alley'?.126:.164;
        finisher.hang={at:this.time,hold,height:finisher.jump,drop:Math.sqrt(2*finisher.jump/9.81)};
        const extension=Math.max(0,hold+finisher.hang.drop+.022-finisher.anim);
        finisher.anim+=extension;finisher.duration+=extension;
      }
      const stats=this.stats[f.id];
      stats.fgm++; if(f.points===3) stats.threeMade++; stats.pts+=f.points;
      if(f.assist!==null) this.stats[f.assist].ast++;
      this.score[this.possession]+=f.points;
      this._fly('drop',d*rim,0.14,0,0.419,0.216,{id:f.id,points:f.points,from:f.from,style:f.style,finish:f.finish,assist:f.assist,
        passer:this._inbounder(1-this.possession),side:this.players[(1-this.possession)*5+2].z>this.players[(1-this.possession)*5+1].z?1:-1});
      if(this.clock>0&&!this.training){
        this.openWindow('goal');
        this.flight.stopped=late(this)||!!this.sheet?.timeout;
      }
      this.onEvent('score',f.name+' '+shotName(f.style||f.finish,f.points===3,f.form)+' 성공  +'+f.points);
      if(this.clock===0) this._periodEnd();
    } else if(this.practice==='rebound') {
      this._fly('rebound',10.71,2.68,0.21,0.76,0.708,{winner:-1});
      this.triggered=true;
    } else {
      const a=rand(-1.61,1.61), r=rand(1.45,f.points===3?4.2:3.4);
      const path=f.iron?reboundPath(f,this.ball,d,Math.sin(a)):null;
      const x=path?.x??clamp(this.ball.x-d*r*Math.cos(a),-13.29,13.29);
      const z=path?.z??clamp(this.ball.z+r*Math.sin(a),-6.85,6.85);
      const duration=path?.duration??(f.blocked?.48:rand(.68,.88));
      this._fly('rebound',x,path?.y??(f.blocked?2.42:2.64),z,duration,9.81*duration*duration/8,
        {winner:-1,blocked:f.blocked,tip:f.tip,iron:!!f.iron});
      this.onEvent('miss',f.blocked?f.blocker+' 블록슛':f.name+' 슛 실패');
      if(this.clock===0) this._periodEnd();
    }
  }
  _inbounder(team) {
    let best=Infinity, index=team*5+4;
    for(let k=team*5+1;k<team*5+5;k++) {
      const p=this.players[k], gap=dist(p,this.ball)+(p.jump>0?0.64:0);
      if(gap<best) {index=k;best=gap;}
    }
    return index;
  }
  _inbound() {
    const team=1-this.possession, fromGoal=this.phase==='drop';
    const passer=fromGoal && this.flight.passer!=null ? this.flight.passer : this._inbounder(team);
    const stopped=this.flight?.freeLast||this.flight?.stopped||!!this.sheet?.timeout;
    const side=this.flight?.side, p=this.players[passer];
    this._possession(team);
    if(side&&Math.abs(this.players[5*team+2].z-this.players[5*team+1].z)<=1.05)this.side=side;
    this.push=Math.random()<[0.02,0.13,0.53][1+this.pace];
    this.restartClock=!!stopped;
    const duration=clamp(0.32+dist(p,this.ball)*0.064,0.36,0.85);
    this._fly('inbound',p.x,1.50*p.data.height/195,p.z,duration,0.43,{passer,fromGoal});
  }
  _rebound(f) {
    // Commit while the ball is descending. Contestants are ranked at the
    // predicted catch point, including their momentum and inside positioning.
    let best=-Infinity,winner=-1;
    const left=Math.max(0.01,f.duration-f.time);
    for(let i=0;i<10;i++) {
      const p=this.players[i];
      if(p.practiceHidden)continue;
      const gap=length(f.x-p.x-p.vx*0.16,f.z-p.z-p.vz*0.16);
      const rank=-gap+rand(-0.52,0.52)+(p.data.reb-74)*0.028+(p.data.height-195)*0.014+
        (p.team!==this.possession?0.225:0)+(p.boxout||0)*0.46-0.28*(p.jump>0.12)+
        (this.manual && p.team===0 && p.slot===this.selected && p.jump>0.1?0.52:0);
      if(rank>best){best=rank;winner=i;}
    }
    if(this.practice==='rebound')winner=this.selected;
    f.winner=winner;
    const p=this.players[winner],q=this.players[this._nearest(p)];
    const leap=(a,won)=>{
      const power=clamp(0.44+(a.data.reb-72)*0.0039+(a.data.speed-74)*0.0019,0.32,0.59);
      const apex=power*(0.86+0.14*Math.min(1,a.energy/64))*(won?1:0.83);
      const duration=clamp(2*left+(won?0.01:0.059),0.45,0.71);
      pose(a,'catch',duration,apex);
      a.reachUntil=this.time+duration+0.175;
      a.rebound=0.12;
      // Preserve some approach velocity during the jump, without changing
      // horizontal direction in mid-air when possession switches.
      a.liftTime=this.time;
    };
    leap(p,true);
    if(!q.practiceHidden && dist(p,q)<1.94 && dist(q,f)<2.2 && q.jump<0.19 && q.anim<0.18) {
      leap(q,false);f.challenger=q.team*5+q.slot;
    }
    f.grabTime=f.time;
  }
  _seal(p,ballX,ballZ) {
    let candidate=null,best=2.14;
    const d=sign(this.possession);
    const rimX=rim*d;
    const front=length(rimX-p.x,p.z);
    if(front>4.1)return;
    for(let i=(1-p.team)*5;i<(1-p.team)*5+5;i++) {
      const q=this.players[i],gap=dist(p,q);
      if(q.practiceHidden || gap>best || q.jump>0.17)continue;
      const inside=((rimX-p.x)*(p.x-q.x)-p.z*(p.z-q.z))/(front*gap+0.001);
      if(inside<0.16)continue;
      candidate=q;best=gap;
    }
    if(!candidate)return;
    const q=candidate, r=Math.max(0.01,length(rimX-q.x,q.z));
    p.seal=q.team*5+q.slot;
    const edge=clamp((1.88-best)/0.88,0,1);
    p.boxout=Math.max(p.boxout,edge);
    // Place the hips between the opponent and the rim, then track the carom.
    const fraction=this.phase==='shot'?0.24:0.67;
    return [mix(q.x+(rimX-q.x)*0.71/r,ballX,fraction),mix(q.z-q.z*0.71/r,ballZ,fraction)];
  }
  _flightStep(dt) {
    const f=this.flight;
    f.time+=dt;
    const t=Math.min(f.time/f.duration,1);
    const bounce=this.phase==='pass'&&f.style==='bounce'&&!f.intercepted;
    const impact=bounce?.525*f.duration:this.phase==='drop'?f.duration:Infinity;
    if(f.time>=impact&&!f.hitFloor){
      f.hitFloor=true;
      this.ball.bounces=(this.ball.bounces??0)+1;
    }
    // An isolated practice shot ends with the ball bouncing beneath the rim.
    if(this.training && this.phase==='drop' && t>=1) {
      let elapsed=f.time-f.duration,v=5.12;
      this.ball.x=f.x-elapsed*0.76*sign(this.possession); this.ball.z=f.z+elapsed*0.42;
      for(let n=0;n<12 && elapsed>2*v/9.81;n++){elapsed-=2*v/9.81;v*=0.72;}
      this.ball.y=0.14+Math.max(0,v*elapsed-4.905*elapsed*elapsed);
      return;
    }
    if(this.phase==='shot'&&f.tip)this._blockTarget(f);
    let x=f.x,z=f.z;
    const lob=this.phase==='pass' && f.style==='alley' && !f.intercepted;
    if(lob) {
      const p=this.players[f.to], left=f.duration-f.time;
      if(!f.ready && left<=0.29) {
        f.ready=true;
        const [,family,,duration,jump]=finishes.alley;
        pose(p,'shoot',duration,jump);p.finish=family;p.style='alley';
        this._contest(p);
      }
      // The receiver meets the lob at shoulder extension before redirecting it.
      const reach=ease(1-left/0.49);
      x=mix(x,p.x+0.41*p.fx-0.18*p.fz,reach);
      z=mix(z,p.z+0.41*p.fz+0.18*p.fx,reach);
    } else if(this.phase==='pass' || this.phase==='inbound') {
      const p=this.players[this.phase==='pass'?f.to:f.passer];
      const lead=this.phase==='pass'?Math.min(0.29,(1-t)*f.duration)*0.55:0;
      x=clamp(p.x+p.fx*0.36+p.vx*lead,-13.9,13.9);
      z=clamp(p.z+p.fz*0.36+p.vz*lead,-7.46,7.46);
      if(this.phase==='pass' && !f.ready && f.duration-f.time<0.138 && !p.anim && p.jump<0.04) {
        f.ready=true;pose(p,'catch',0.16);
      }
    }
    let targetY=f.y;
    if(this.phase==='rebound') {
      if(f.winner<0 && f.duration-f.time<=0.296) this._rebound(f);
      if(f.winner>=0) {
        const p=this.players[f.winner], start=f.grabTime??f.duration-0.24;
        const w=ease((f.time-start)/Math.max(0.001,f.duration-start));
        // Reach outward to intercept the ball. Contact is continuous with the
        // secure pose, including feet height and the actual direction of travel.
        const dx=f.x0-p.x,dz=f.z0-p.z, r=Math.max(0.001,length(dx,dz));
        const reach=clamp(0.24+0.17*dist(p,f),0.24,0.46);
        x=mix(x,p.x+reach*dx/r,w);z=mix(z,p.z+reach*dz/r,w);
        const grip=clamp(2.14*p.data.height/195,1.98,2.34);
        targetY=mix(f.y,grip+(p.rebound?p.apex:0),w);
      }
    }
    this.ball.x=f.x0+t*(x-f.x0); this.ball.z=f.z0+t*(z-f.z0);
    if(bounce) {
      // Two ballistic arcs joined at the floor, losing some speed at the bounce.
      const hit=0.525, first=t<hit, dx=first?hit:1-hit;
      const u=first?t/hit:(t-hit)/(1-hit), interval=dx*f.duration;
      this.ball.y=atFloor(mix(first?f.y0:.125,first?.125:f.y,u)+4.905*interval*interval*u*(1-u));
    } else this.ball.y=f.y0+t*(targetY-f.y0)+4*t*(1-t)*f.lift;
    if(f.glass)bank(f,t,this.ball);
    if(t<1) return;
    if(this.phase==='shot') this._result(f);
    else if(this.phase==='drop') this._inbound();
    else if(this.phase==='inbound') {
      const p=this.players[f.passer], to=this.possession*5;
      if(f.fromGoal&&Math.abs(p.x)<14.06&&f.time<f.duration+2.55){
        // Take possession of the ball and finish stepping out before serving.
        if(!p.jump&&p.action!=='pass')p.action='catch';
        return;
      }
      this._receive(f.passer);
      this._passTo(to,false,this.serving?'chest':'auto'); this.handoff=true;
    } else if(this.phase==='pass') {
      if(f.intercepted) {this._take(f.to,f.id);return;}
      const a=this.players[f.from], b=this.players[f.to];
      if(lob) {
        // Keep the jump running through the catch. No dribble or second takeoff.
        this.ball.owner=f.to;this.flight=null;this.phase='live';
        this.windup={kind:'shot',style:'alley',from:f.to,id:b.data.id,data:b.data,energy:b.energy,
          origin:{...this.ball},accuracy:null,points:2,time:0,delay:0.13};
      } else this._receive(f.to);
      if(!this.handoff) {
        this.lastPass={id:f.id,time:this.time,pass:f.pass,slot:a.slot,style:f.style};
        if(this.half>=0) this.passes++;
        this.onEvent('pass',(f.name || a.data.name)+' '+(passes[f.style]||'패스')+' · '+b.data.name);
      }
      if(this.manual && !b.team && (f.manual || this.handoff)) this.selected=f.to;
      this.handoff=false;this.restartClock=false;this.serving=false;
    } else if(this.phase==='rebound') {
      const p=this.players[f.winner], same=p.team===this.possession;
      this.stats[p.data.id].reb++;
      this._possession(p.team,same);
      this.push=!same && Math.random()<[0.08,0.37,0.76][this.pace+1];
      this._receive(f.winner);
      if(this.manual && !p.team) this.selected=f.winner;
      if(same) {this.half=2;this.think=0.37;}
      this.onEvent('rebound',p.data.name+(same?' 공격 리바운드':' 수비 리바운드'));
    }
  }
  _bestTarget(a) {
    const d=sign(a.team), play=this.play;
    let best=-Infinity, slot=0;
    for(let i=a.team*5;i<a.team*5+5;i++) {
      const p=this.players[i];
      if(p===a) continue;
      const gap=dist(p,this.players[this._nearest(p)]), forward=(p.x-a.x)*d;
      const away=range(p), three=isThree(p), skill=three?p.data.three:p.data.inside;
      let value=clamp(gap,0,3.5)*0.93 + (skill-75)*0.042+rand(0,1.52)-dist(a,p)*0.069;
      if(this.half<0) value+=forward*0.3+(p.slot===0?2.45:0);
      else {
        if(away<2.45) value+=1.22;
        const b=this.players[this._nearest(p)];
        if(!this.training){
          value-=Math.max(0,1.22-passingLane(this,a,p))*1.74;
          if(this.crossed&&p.x*d<.6)value-=21;
          if(away<4&&p.data.height-b.data.height>9)value+=1.24;
          if(three&&away<8.25&&gap>1.91)value+=Math.max(0,p.data.three-72)*.067;
        }
        if(away>8) value-=(away-8)*0.55;
        if(this.lastPass?.id===p.data.id) value-=1.25;
        if(play==='post' && p.slot===this.finisher) value+=this.passes?1.58:4.8;
        if(play==='space') value+=(three?1.31:0.11)+0.041*(p.data.three-78);
        if(play==='pick' && p.slot===4 && this.half>2.52) value+=1.34;
        if(play==='motion') value+=Math.max(0,p.vx*d)*0.22;
      }
      if(value>best) {best=value;slot=i;}
    }
    return slot;
  }
  _decide(dt) {
    if(this.windup || this.ball.owner<0) return;
    const i=this.ball.owner, p=this.players[i], play=this.play, L=range(p);
    const d=sign(p.team), back=p.x*d<2.1;
    const b=this.players[this._nearest(p)], gap=dist(b,p);
    this.held+=dt; this.think-=dt; this.trap-=dt;
    if(this.half<0 && !back) {this.half=0;this.think=0.45;}
    if(!this.training && this.trap<=0 && this.held>0.48) {
      this.trap=rand(1.08,1.8);
      const risk=(this.coverage==='press'?0.033:0.011)*clamp(1+(b.data.def-p.data.pass)*0.018,0.42,1.82)*clamp(b.energy/70,0.45,1);
      if(gap<1.24 && !b.anim && !(this.manual && b.team===0 && b.slot===this.selected) && Math.random()<risk*(handles[p.move]?.shield??1) && canSwipe(b,this.ball)) {
        this._take(5*b.team+b.slot,p.data.id);return;
      }
    }
    if(this.pickup || this.manual && i===this.selected) return;
    if(p.secureUntil>this.time+0.065 && Math.min(this.clock,this.shotClock)>0.62)return;
    const margin=this.score[p.team]-this.score[1-p.team];
    if(lateRead(this,p))return;
    if(Math.min(this.shotClock,this.clock)<0.47) {this._shoot();return;}
    if(p.move) return;
    // Read the defender's shoulders before the screen, on a switch, or in transition.
    if(!(this.quarter>=4&&this.clock<5.85) && this.held>=(this.nextHandle??0.36) && this.movesInTrip<2 &&
       this.shotClock>2 && this.clock>1.28 && L>3.71 && (p.slot<3 || this.drive)) {
      this.nextHandle=this.held+0.68;
      const openSide=((b.x-p.x)*-p.fz+(b.z-p.z)*p.fx)*(p.hand||1);
      const jam=this.coverage==='press' || gap<1.18;
      const odds=clamp(0.21+(jam?0.12:0)+(this.drive?0.18:0)+(p.data.speed-75)*0.005,0.15,0.65)*(this.movesInTrip?0.52:1);
      const first=this.trip===1 && !this.movesInTrip && !this.passes;
      if(first || (gap<2.44 || this.drive && gap<3.25) && Math.random()<odds) {
        const roll=Math.random();
        const cross=jam?0.28:0.51, behind=openSide>0.45?0.46:0.23;
        const preferred=signature(p.data);
        const spin=this.drive&&jam&&L<6.8&&roll<.21&&this.shotClock>2.45;
        const kind=first?'cross':spin?'spin':Object.hasOwn(handles,preferred) && Math.random()<0.54?preferred:
          roll<cross?'cross':roll>1-behind?'behind':'between';
        if(this._handle(kind))return;
      }
    }
    if(this.quarter>=4 && margin<=-3 && this.clock<6.4 && this.half>=0) {
      if(isThree(p) && L<8.2 && this.held>0.36) {this._shoot();return;}
      if(this.clock>1.53 && this.held>0.52) {
        let target=-1, best=-Infinity;
        for(let k=p.team*5;k<p.team*5+5;k++) {
          const wing=this.players[k];
          if(k===i || !isThree(wing) || range(wing)>8.68) continue;
          const value=wing.data.three+4*dist(wing,this.players[this._nearest(wing)])-dist(p,wing);
          if(value>best) {target=k;best=value;}
        }
        if(target>=0) {this._passTo(target);return;}
      }
    }
    if(this.think>0) return;
    this.think=0.17;
    if(readCourt(this,p,b))return;
    const pace=this.pace;
    // Look above a collapsing defense for a roller or an unmarked rim runner.
    if(L>3.5 && L<10.5 && (this.push || this.drive || this.half>1.65) && this.held>0.36 &&
       this.trip!==this.lobRead && !(this.quarter>=4 && margin<=-3 && this.clock<6.4)) {
      const to=this._lobTarget(p), q=this.players[to];
      if(q && range(q)<3.75 && dist(q,this.players[this._nearest(q)])>0.74) {
        this.lobRead=this.trip;
        const odds=(signature(p.data)==='alley'||signature(q.data)==='alley'?0.37:0.105)+
          (this.push?0.112:play==='pick'?0.045:0)+(p.data.pass-77)*0.004;
        if(Math.random()<odds && this._passTo(to,false,'alley'))return;
      }
    }
    // Hit a runner in stride before the defense can recover. Only one long outlet per break.
    if(this.push && !this.pushPass && this.half<0.58 && this.held>0.22) {
      let best=1.6,target=-1;
      for(let j=p.team*5;j<p.team*5+5;j++) {
        const q=this.players[j], forward=(q.x-p.x)*d, space=dist(q,this.players[this._nearest(q)]);
        if(j===i || forward<2.1 || dist(q,p)>16.7 || space<1.35 || q.vx*d<1) continue;
        const value=forward*0.27+space*0.36-Math.abs(q.z)*0.12+q.data.speed*0.012;
        if(value>best) {target=j;best=value;}
      }
      if(target>=0){this.pushPass=true;this._passTo(target);return;}
    }
    if(this.half<0) {
      if(p.slot!==0 && this.held<0.97 && this.players[p.team*5].x*d>p.x*d-1.6 && !this.pushPass) this._passTo(p.team*5);
      return;
    }
    if(this.push && !this.drive) {
      if(L<2.48){this._shoot();return;}
      if(gap>1.32 || p.x*d>6.5 || this.pushPass) this.drive=this.held+clamp((L-1.2)/5.4,0.61,1.86);
      else this.push=false;
    }
    if(this.drive>0) {
      if(!this.readHelp && L<5.3 && L>2.1 && this.passes<4 && this.shotClock>3 && this.clock>2.7) {
        this.readHelp=true;
        let crowded=0;
        for(let k=5*(1-p.team);k<5*(1-p.team)+5;k++) if(dist(p,this.players[k])<2.52) crowded++;
        if(crowded>=2 || gap<0.91 && Math.random()<0.4) {
          let best=1.71,target=-1;
          for(let k=p.team*5;k<p.team*5+5;k++) {
            const q=this.players[k];
            if(q===p || range(q)>8.1) continue;
            const open=dist(q,this.players[this._nearest(q)]), inside=range(q)<2.68;
            const value=open+(inside?0.039*(q.data.inside-65):0.028*(q.data.three-76));
            if(open>1.45 && value>best) {target=k;best=value;}
          }
          if(target>=0) {this.push=false;this.drive=0;this._passTo(target);return;}
        }
      }
      if(this.held>this.drive || L<1.8) this._shoot();
      return;
    }
    if(this.half>this.releaseBy*(1-pace*0.18)) {this._shoot();return;}
    if(L<3.05 && (gap>1.16 || this.secondChance || play!=='post' || Math.random()<0.69)) {this._shoot();return;}
    if(this.secondChance) {this.secondChance=false;this.drive=this.held+1.14;return;}
    const minBuild=(play==='pick'?3.02:play==='post'?1.59:play==='motion'?1.19:1.36)*(pace<0?1.5:pace>0?0.82:1);
    if(this.half<minBuild && this.passes===0) {
      if(pace<0 && play!=='pick' && this.half>1.32) this._passTo(this._bestTarget(p));
      return;
    }
    if(pace<0 && this.passes<2 && this.half<3.65) {this._passTo(this._bestTarget(p));return;}
    const shooter=isThree(p) && p.data.three>=71 && L<8.5;
    if(play==='pick' && !this.passes && p.slot===0 && (gap>2 || Math.random()<0.25)) {
      this.drive=this.held+1.42; return;
    }
    if(this.passes>=1 && (play==='post' && p.slot===this.finisher && L<4.8 && gap>0.94 ||
      play==='pick' && L<4.6 || play==='motion' && p.vx*d>2.2 && L<4.85)) {
      this.drive=this.held+1.05;return;
    }
    const threshold=play==='space'?1.64:2.3;
    if(shooter && play==='space' && this.passes && p.data.three>=84 && Math.random()<0.46) {this._shoot();return;}
    if(shooter && gap>threshold && this.passes>0 && Math.random()<0.76) {this._shoot();return;}
    if(this.passes<(play==='motion'?3:play==='space'?2:1) ||
       this.passes<4 && this.half<5.4 && (gap<1 && Math.random()<0.57 || play==='post' && L<3.1 || play==='space' && !shooter)) {
      this._passTo(this._bestTarget(p));return;
    }
    if(play==='space' && gap<1.1 && Math.random()<0.24) {this.drive=this.held+1.42;return;}
    if((play==='space' && shooter) || shooter && Math.random()<0.54 || L<=5.01 && Math.random()<0.42) this._shoot();
    else this.drive=this.held+rand(0.92,1.68);
  }
  _attack(p,has) {
    const t=this.half, s=this.side, i=p.slot, d=sign(p.team);
    const hasBall=this.players[this.ball.owner], lead=this.flight?.to===p.team*5+i;
    const tempo=this.pace, variation=this.counter||1;
    const route=clockRoute(this,p,has)||weakRoute(this,p,has);
    if(route)return route;
    if(has && this.drive>0) {
      const lane=clamp(p.z*0.3,-0.9,0.9);
      return [11.98,lane+0.32*variation];
    }
    // Transition lanes. The lead runner cuts toward the hoop while a trailer fills the top.
    if(t<0 || this.push && !has) {
      if(has) return this.push?[10.7,s*1.6]:[4.83,s*1.35];
      if(i===0) return [4.65,-s*1.83];
      if(t<0 && (i===1||i===2) && p.x*d<2.5 && !lead){
        // Take the wide channel early so the point guard has an outlet.
        const lane=i===1?-s:s;
        return [Math.min(8.4,p.x*d+6.84),lane*(6.22-0.65*clamp((p.x*d+4)/6,0,1))];
      }
      if(this.push && (i===this.cutter || lead)) return [11.68, s*(i===1?-1:1)*1.76];
      return [[4.65,-s*1.83],[7.75,-s*5.67],[9.18,s*5.57],[8.25,-s*2.47],[10.82,s*1.82]][i];
    }
    // A passer clears the lane. The next weak-side cutter reads the drive.
    const after=this.lastPass?this.time-this.lastPass.time:10;
    const tau=t*(tempo>0?1.19:tempo<0?0.78:1);
    if(!has && !lead && this.drive && hasBall) {
      if(i===4 || i===3 && hasBall.slot===4) {
        // Hold the weak side when the handler crosses the centre of the lane.
        const weak=hasBall.z>1.42?-1:hasBall.z< -1.42?1:i===4?-s:s;
        return [11.32,weak*2.62];
      }
      if(i===0) return [5.08,-s*1.7];
      if(i===1 || i===2) return [10.57+0.9*Math.sin(tau*1.9),s*(i===1?-6.67:6.67)];
    }
    if(!has && !lead && after<1.55 && i===this.lastPass?.slot && i<3 && this.play!=='space') {
      const side=i===0?s:i===1?-s:s;
      const cut=ease(after/1.55);
      return [i===0?8.74-2.38*cut:10.96-1.66*cut,side*(2.47+cut*(i?3.64:1.25))];
    }
    if(this.play==='pick') {
      if(i===4) {
        if(tau<2.2 && !has) return [5.65,0.12*s];
        return [11.14,-0.92*s];
      }
      const roll=clamp((tau-1.12)/1.08,0,1), wave=Math.sin(1.67*tau+variation*0.61);
      if(i===0) return [4.27+roll*2.48+0.39*wave,s*(1.55-3.29*roll+0.74*Math.sin(2.31*tau))];
      if(i===1) return [8.18+1.96*wave,-s*(5.58-0.73*Math.cos(tau*1.66))];
      if(i===2) return [10.17+1.84*Math.cos(tau*1.54),s*(5.69+0.92*wave)];
      return [9.2+1.9*Math.cos(tau*1.31),s*(2.35+1.19*Math.sin(tau*1.5))];
    }
    if(this.play==='space') {
      // Rotate around the arc rather than stopping at five fixed perimeter spots.
      const phase=tau*1.56+variation*0.64;
      if(i===0) return [5.09+0.31*Math.sin(phase*1.5),2.05*s*Math.sin(phase)];
      const side=(i===1||i===4?-1:1)*s;
      if(i<3) {
        const a=0.785+0.205*Math.sin(phase+i*1.15);
        return [rim-7.12*Math.cos(a),side*7.12*Math.sin(a)];
      }
      return [11.44+1.56*Math.sin(phase+i*1.81),side*(6.79+0.12*Math.cos(phase*2))];
    }
    if(this.play==='post') {
      const angle=tau*1.72, seal=Math.cos(angle);
      if(i===this.finisher) return [10.81+0.62*seal,s*(1.82+0.63*Math.sin(angle))];
      if(i>=3) return [8.64+1.71*seal,-s*(2.78+1.23*Math.sin(angle))];
      if(i===0) return [5.11+0.66*Math.sin(angle),s*1.99*seal];
      if(i===1) return [7.69-1.62*seal,s*(5.52+0.66*Math.sin(angle))];
      return [10.52+1.79*Math.cos(angle+1.72),-s*(5.56+0.89*seal)];
    }
    // Motion: two wings trade sides, one cuts through the lane every rotation.
    const a=tau*0.88, drift=0.54*Math.sin(2.15*tau);
    if(i===0) return [5.15+drift,2.97*s*Math.sin(a)];
    if(i===1) return [8.68-2.65*Math.sin(a),-5.92*s*Math.cos(a)];
    if(i===2) return [8.68+2.65*Math.sin(a),5.92*s*Math.cos(a)];
    if(i===3) return [10.32+1.46*Math.cos(a),-s*(4.43+1.91*Math.sin(a))];
    return [8.98+1.38*Math.cos(a),s*(2.65+1.97*Math.sin(a))];
  }
  _guard(p,lead,markScreen=true) {
    const team=this.possession, d=sign(team), i=p.slot;
    const a=this.players[team*5+coverSlot(this,i)],handler=this.players[this.ball.owner];
    const chase=chaseTarget(this,p,handler);
    if(chase&&markScreen)return chase;
    // Slide with the handler's hips instead of chasing each dribble bounce.
    const bx=handler?(handler.x+handler.vx*.087)*d:this.ball.x*d;
    const bz=handler?handler.z+handler.vz*.087:this.ball.z;
    const play=this.coverage, press=play==='press';
    if(play==='zone' && bx>-2.8) {
      let [x,z]=[[6.62,-2.63],[6.62,2.63],[10.54,-3.83],[10.54,3.83],[11.08,0]][i];
      x+=clamp((bx-x)*0.28,-1.35,0.91)+clamp((a.x*d-x)*0.17,-0.86,0.86);
      z+=bz*(i===4?0.28:0.24)+clamp((a.z-z)*0.16,-0.76,0.76);
      const close=.69*ease((4.09-length(x-bx,z-bz))/1.95);
      x=mix(x,bx+.78,close);z=mix(z,bz,close);
      return [x,z];
    }
    let recovery=0,dropX=0,dropZ=0;
    if(!press && this.half<.46) {
      // Recover toward our own paint first. Never backtrack to the inbounder.
      const guard=lead===a;
      const depth=guard?2.74:i===4?8.24:i===3?6.73:4.7;
      const line=Math.max(depth,bx+(guard?1.38:3.82),a.x*d+1.95);
      const lane=i===1?-4.07:i===2?4.07:i===3?-1.98:1.18;
      // At the top of the arc, ease out of the recovery run and into
      // the matchup. A fast pass may beat the handler across midcourt.
      const entry=this.half<0?0:ease(this.half/.46);
      recovery=(1-entry)*(1-ease((bx+.68)/4.28));
      dropX=Math.min(11.43,line);dropZ=guard?bz*.89:a.z*.55+this.side*lane*.45;
    }
    const len=Math.max(0.001,range(a)), isLead=lead===a;
    const gap=clamp((isLead?1.08:1.7)+(77-p.data.def)*0.009-(press?0.33:0)+1.1*ease(p.mark/.25),.64,.68+1.64*ease((len-.71)/1.17));
    // Bigs protect the rim during penetration and recover when the ball leaves the paint.
    const penetration=clamp((bx-5.6)/3.9,0,1)*clamp(1-Math.abs(bz)*0.14,0,1);
    const help=!isLead && !press ? (i>2?0.09+0.49*penetration:0.17*penetration) : 0;
    const offset=gap/Math.max(.65,len);
    const anticipate=isLead?.086:.14;
    let x=a.x*d+(rim-a.x*d)*offset+anticipate*a.vx*d;
    let z=a.z-a.z*offset+anticipate*a.vz;
    if(help>0) {x+=(Math.max(9,bx)-x)*help;z+=(bz-z)*help;}
    if(!this.scheme?.switched && this.play==='pick' && i===4 && this.half>1.17 && this.half<2.64 && lead?.slot===0) {
      const hedge=ease((this.half-1.17)/.32)*ease((2.64-this.half)/.48);
      x+=.48*(bx+1.4-x)*hedge;z+=.52*(bz-z)*hedge;
    }
    if(press && lead && i===(lead.slot+1)%5) {
      const trap=ease((this.half-.4)/.35)*ease((3.2-this.half)/.54)*ease((6.84-dist(p,lead))/1.68);
      x=mix(x,bx+.34,trap);
      z=mix(z,bz+clamp((a.z-bz)*1.2,-.92,.92),trap);
    }
    if(!this.scheme?.switched && this.play==='pick' && i===0 && this.half>0.83 && this.half<3.25) {
      const screener=this.players[team*5+4];
      if(markScreen && dist(p,screener)<0.91 && screener.action==='screen') p.screen=Math.max(p.screen,0.135);
    }
    return [mix(x,dropX,recovery),mix(z,dropZ,recovery)];
  }
  _move(dt,input) {
    const d=sign(this.possession), owner=this.ball.owner;
    const lead=this.players[owner] || (this.phase==='pass'?this.players[this.flight.to]:null);
    const lob=this.phase==='pass' && !this.flight.intercepted?this.flight:this.windup?.kind==='pass'?this.windup:null;
    const receiver=lob?.style==='alley'?lob.to:-1;
    for(let i=0;i<10;i++) {
      const p=this.players[i], defense=p.team!==this.possession, has=owner===i;
      const inbounder=!this.training && (this.phase==='drop'||this.phase==='inbound') &&
        this.flight.passer===i && (this.flight.fromGoal!==false||this.serving);
      if(p.contact==null)clearMotion(p);
      if(p.practiceHidden)continue;
      if(!this.training && p.routeQuarter!==this.quarter) {
        p.routeQuarter=this.quarter;p.routeTime=p.turnTime=p.strideTime=-1;
      }
      p.seal=-1;
      p.boxout*=Math.exp(-dt*7.8);
      p.contact*=Math.exp(-dt*8.6);
      p.impact*=Math.exp(-dt*11.2);
      const assist=input.assist===true && Math.abs(input.x||0)+Math.abs(input.z||0)<0.025;
      // Follow the current set until the user directs the ball handler.
      // A deliberate stop must hold the spot for a pull-up jumper.
      const selected=this.manual&&i===this.selected;
      if(selected&&has&&Math.abs(input.x||0)+Math.abs(input.z||0)>.05)this.directed=true;
      const control=selected&&!this.serving&&!(assist&&(!has||!this.directed));
      p.mark=Math.max(0,p.mark-dt); p.reach=Math.max(0,p.reach-dt);p.screen=Math.max(0,p.screen-dt);
      p.anim=Math.max(0,p.anim-dt);
      const jumpAge=p.duration-p.anim;
      // A loaded foot stays grounded. Once free of the floor, the centre
      // of mass follows one arc through release, even with no ball owner.
      let height=p.anim?4*p.apex*(1-p.anim/p.duration)*(p.anim/p.duration):0;
      if(p.action==='shoot'&&p.liftOff!=null&&p.anim>0){
        const airTime=Math.min(p.duration-p.liftOff,Math.sqrt(8*p.apex/9.81));
        const u=clamp((jumpAge-p.liftOff)/Math.max(.001,airTime),0,1);
        height=p.apex*4*u*(1-u);
      }
      p.jump=Math.max(0,p.jump-dt*5.15,height);
      if(p.hang){
        const h=p.hang,u=this.time-h.at;
        if(p.finish!=='dunk'||u>h.hold+h.drop) p.hang=null;
        else{
          const sag=.044*ease(u/.123);
          p.jump=(h.height-sag)*(1-Math.max(0,(u-h.hold)/h.drop)**2);
        }
      }
      // A pump is a single continuous gather. The trigger pulls the
      // defender off the floor, never giving the shooter another bounce.
      if(has&&this.windup?.kind==='shot'){
        const w=this.windup;
        if(p.style==='pump'&&jumpAge>.143&&!w.faked){
          w.faked=true;
          const j=this._nearest(p),q=this.players[j];
          const odds=clamp(.40+(p.data.three-q.data.def)*.009+length(q.vx,q.vz)*.044,.19,.73);
          if(!(this.manual&&j===this.selected)&&dist(p,q)<1.96&&q.reach<=0&&q.anim<=0&&
             (this.training||Math.random()<odds)){
            q.reach=1.03;pose(q,'block',.61,.446);w.bit=true
          }
        }
        if(!w.planted&&(p.style==='euro'&&jumpAge>.453||p.style==='post'&&jumpAge>.605||
            p.style==='pump'&&jumpAge>w.delay-.29)){
          w.planted=true;w.points=isThree(p)?3:2;
          this._contest(p)
        }
      }
      if(p.style==='stepback' && this.windup?.from===i) {
        const age=p.duration-p.anim;
        if(age<0.29) p.jump=0.095*Math.sin(Math.PI*clamp((age-0.038)/0.252,0,1));
        if(age>=0.31 && !this.windup.planted) {
          this.windup.planted=true;this.windup.points=isThree(p)?3:2;
          this._contest(p);
        }
      }
      if(!p.anim){p.finish='';p.style='';p.releaseAge=0;p.shotForm=0;p.releasePlan=0;p.liftOff=null}
      const recovering=p.reachUntil>this.time && p.action==='catch';
      p.rebound=recovering?Math.min(1,p.rebound+dt*6.7,ease((p.reachUntil-this.time)/0.214)):0;
      if(has && !this.windup) {
        if(p.move) this._handleStep(p,dt);
        else if(p.action!=='catch'){
          const prev=p.beat??.27;
          const pace=(5.85+Math.min(2.1,length(p.vx,p.vz)*.29))*technique(p.data).rate;
          const next=prev+dt*pace*(1+.057*p.contact);
          if(Math.floor(next/Math.PI+.5)>Math.floor(prev/Math.PI+.5))this.ball.bounces=(this.ball.bounces??0)+1;
          p.beat=next%(Math.PI*2);
        }
      }
      const physical=0.76+Math.min(1,p.energy/72)*0.24;
      let speed=(3.81+0.039*p.data.speed)*physical*(has?0.875:1);
      if(!control && !p.team && !defense) speed*=1+this.pace*0.094;
      let vx=0,vz=0, screen=false;
      if(this.practice==='alley') {
        if(!this.triggered) {vx=p===this.hero?2.6:1.15;vz=p===this.hero?1.42:-0.27;}
      } else if(this.practice==='rebound') {
        if(this.phase==='shot' || this.phase==='rebound') {
          const close=this.phase==='rebound';
          const dx=(p===this.hero?(close?10.65:10.16):10.47)-p.x;
          const dz=(p===this.hero?0.30:close?0.75:0.40)-p.z;
          vx=clamp(dx*4.4,-2.4,2.9);vz=clamp(dz*4.7,-2,2);
          if(p===this.hero && !recovering) {
            p.seal=this.mate.slot+5;p.boxout=Math.max(p.boxout,ease(this.time/0.23));
          }
        }
      } else if(this.practice==='drive' && p===this.mate) {
        const early=this.time<0.72;
        const dx=(this.hero.x+(early?0.61:-0.49))-p.x;
        const dz=(this.hero.z-(early?0.39:0.67))-p.z;
        vx=early?clamp(dx*2.2,-0.31,0.88):clamp(dx*3.9,-2.3,4.58);
        vz=clamp(dz*3.6,-2,2);
      } else if(this.training && this.phase==='drop') {
        vx=0;vz=0;
      } else if(this.serving&&!defense&&(p.slot===0||has||inbounder)) {
        // Hold outside the line through the release. The point guard
        // takes a short lead rather than sprinting away from the pass.
        vx=p.slot===0?d*1.26:0;vz=p.slot===0?this.side*.28:0;
      } else if(control && this.phase!=='inbound' && this.phase!=='drop') {
        const x=input.x||0,z=input.z||0,n=Math.max(1,length(x,z));
        vx=x/n*speed; vz=z/n*speed;
      } else {
        let x,z;
        if(this.phase==='shot' || this.phase==='rebound') {
          const f=this.flight;
          const crash=p.slot>2 || p.slot===2 && (this.play==='post' || defense) || length(d*rim-p.x,p.z)<4.65;
          if(crash) {
            const lane=(p.slot%2?1:-1);
            if(this.phase==='rebound') {
              const chase=f.winner<0||i===f.winner;
              x=f.x*d-(chase?0:0.87);z=f.z+lane*(chase?0.13:1.07);
            } else {
              x=rim-(defense?1.13:2.07)-(p.slot===2?1.24:0);
              z=lane*(defense?0.79:1.51);
            }
          } else {
            x=defense?(p.slot===0?5.4:1.2):0.42+p.slot*1.46;
            z=(p.slot===1?-1:1)*this.side*(defense?3.95:2.31);
          }
          if(crash && defense && !p.anim && !recovering &&
             (this.phase==='shot' || f.winner<0 && f.time<0.32)) {
            const seal=this._seal(p,x*d,z);
            if(seal){x=seal[0]*d;z=seal[1];}
          }
        } else if(this.phase==='drop' || this.phase==='inbound') {
          // Begin the next possession as soon as the ball crosses the net.
          const drop=this.phase==='drop', incoming=drop?defense:!defense;
          const next=drop?-1:1, serve=this.flight.passer===i, side=this.flight.side||this.side;
          if(serve) {
            if(this.flight.fromGoal===false) {x=p.x*d;z=p.z;}
            else {x=-(inbounder?14.28:12.96)*next;z=side*0.43;}
          } else if(incoming && p.slot===0) {
            x=-7.63*next;z=side*2.22;
          } else {
            x=(incoming?5.95:7.92)*next;z=[-1.61,-5.01,5.11,-2.48,2.29][p.slot]*side;
          }
        } else if(defense) [x,z]=this._guard(p,lead);
        else {
          [x,z]=this._attack(p,has);
          const high=this.play==='pick'&&p.slot===4&&this.half>=0&&this.half<2.86&&x<6;
          screen=!has&&(high||screenSpot(this,p))&&length(x-p.x*d,z-p.z)<.47;
        }
        const dx=(inbounder?x*d:clamp(x*d,-13.45,13.45))-p.x,dz=clamp(z,-6.98,6.98)-p.z;
        const n=length(dx,dz);
        if(!defense && this.half>=0 && !this.drive && this.phase==='live') speed*=has?0.78:0.89;
        if(!this.training) {
          [vx,vz]=routeVelocity(dx,dz,speed);
          if(!inbounder && !screen && p.jump<.05 && i!==receiver && !p.move && !p.finish)
            [vx,vz]=steer(this,p,lead,has,vx,vz,speed,dt);
        } else if(n>0.018) {
          const ratio=Math.min(speed/n,Math.sqrt(19/n),3.42);
          vx=dx*ratio;vz=dz*ratio;
        }
      }
      // Lead runners arc around a closing body before physical contact.
      if(this.training && !control && !screen && p.jump<0.05 && !this.windup && vx*vx+vz*vz>5.76) {
        let lean=0;
        const v=length(vx,vz), nx=vx/v,nz=vz/v;
        for(let j=0;j<10;j++) {
          const q=this.players[j],dx=q.x-p.x,dz=q.z-p.z;
          if(i===j || dx*dx+dz*dz>5.8) continue;
          const ahead=nx*dx+nz*dz;
          if(ahead<=0.08 || (q===lead && defense) || (defense && q.action==='screen')) continue;
          const closing=v-nx*q.vx-nz*q.vz;
          if(closing<1.5 || ahead>closing*0.31+0.47) continue;
          const side=nx*dz-nz*dx,wide=p.team===q.team?1.11:0.90;
          if(Math.abs(side)<wide) lean+=(side<0?1:-1)*(wide-Math.abs(side))*(2.59-ahead)*0.51;
        }
        const steer=clamp(lean,-0.88,0.88), scale=1/Math.sqrt(1+steer*steer);
        vx=(nx-nz*steer)*v*scale;vz=(nz+nx*steer)*v*scale;
      }
      // The fake and the exit stride share the same local frame as the ball path.
      if(has && p.move) {
        const t=p.moveT, lateral=handles[p.move].shift*technique(p.data).shift*p.moveFrom*
          (0.41*Math.sin(Math.PI*clamp(t/0.38,0,1))-Math.sin(Math.PI*clamp((t-0.26)/0.83,0,1)));
        const fx=p.moveFX,fz=p.moveFZ;
        const advance=(p.move==='behind'?2.1:p.move==='cross'?1.76:0.94)*
          Math.sin(Math.PI*t)*clamp((range(p)-0.9)/2.3,0,1);
        const keep=mix(control ? .65 : .54,1,ease((t-.78)/.22));
        vx=vx*keep-fz*lateral+fx*advance; vz=vz*keep+fx*lateral+fz*advance;
        const limit=Math.max(1,length(vx,vz)/(speed*1.09));
        vx/=limit;vz/=limit;
      }
      // Continue through passes and jumps, then decelerate into a balanced landing.
      if(has && this.windup?.kind==='pass') {vx=p.vx*0.97;vz=p.vz*0.97;}
      if(i===receiver) {
        screen=false;
        const remaining=this.phase==='pass'?lob.duration-lob.time:lob.delay-lob.time+0.76;
        const r=Math.max(0.1,range(p)), pace=clamp((r-0.60)/Math.max(0.20,remaining*0.73),-0.82,speed);
        vx=(d*rim-p.x)*pace/r;vz=-p.z*pace/r;
      } else if(p.style==='euro'&&this.windup?.from===i){
        const w=this.windup,r=Math.max(.16,w.takeoff),ax=w.aimX/r,az=w.aimZ/r;
        // The first wide step sells the drive. Push back across the key
        // from the opposite foot and carry the resulting vector into the air.
        const first=Math.sin(Math.PI*clamp(jumpAge/.245,0,1));
        const second=Math.sin(Math.PI*clamp((jumpAge-.218)/.305,0,1));
        const offset=shootingHand(p.data)*(3.75*first-4.38*second);
        const pace=clamp((r-.75)/.79,.32,4.72)*(1-.24*second);
        vx=ax*pace-az*offset;vz=az*pace+ax*offset;
      } else if((p.style==='pump'||p.style==='post')&&p.action==='shoot'){
        // Keep the pivot in place after the catch. A small hook step
        // opens the strong shoulder immediately before take-off.
        vx=vz=0;
      } else if(p.style==='stepback') {
        const age=p.duration-p.anim, r=Math.max(0.1,range(p));
        const pace=5.76*(1-ease((age-0.20)/0.10));
        vx=(p.x-d*rim)*pace/r;vz=p.z*pace/r;
      } else if(p.action==='shoot' && p.anim>0 && p.style==='fade') {
        const r=Math.max(0.12,range(p)), pace=(p.shotForm?1.92:1.46)*(1-.83*ease((jumpAge-.49)/.225));
        vx=(p.x-d*rim)*pace/r;vz=p.z*pace/r;
      } else if(p.finish && p.finish!=='jumper' && p.action==='shoot' && p.anim>0) {
        const remaining=this.windup && has ? this.windup.delay-this.windup.time : 0;
        if(remaining>0) {
          let dx=d*rim-p.x,dz=-p.z;
          const r=length(dx,dz);
          let pace=clamp((r-(p.finish==='dunk'?0.538:p.shotForm&&p.style==='layup'?.99:.79))/Math.max(0.112,remaining),0,4.7);
          if(p.style==='reverse') {
            dx+=0.31*d;dz-=this.windup.side*0.45;
            pace=Math.min(4.93,length(dx,dz)/Math.max(0.13,remaining));
          }else if(p.style==='floater') pace=Math.min(pace,1.63);
          else if(p.style==='double') pace=Math.min(pace,3.38);
          const ratio=pace/Math.max(0.001,length(dx,dz));
          vx=dx*ratio; vz=dz*ratio;
        }else if(p.finish==='dunk'&&p.releaseAge){
          // A rim grip decelerates the hips before the legs swing through.
          // Land slightly off line so the falling ball clears the head.
          const after=jumpAge-p.releaseAge,axis=Math.max(.07,range(p));
          const push=clamp((.566-axis)*8.0,-.91,1.22);
          const side=(p.team?-1:1)*(p.style==='twohand'?.625:.86);
          vx=push*(p.x-d*rim)/axis-side*p.fz;
          vz=push*p.z/axis+side*p.fx;
          const catchRim=Math.min(1,dt*(after<.085?24:13));
          p.vx=mix(p.vx,vx,catchRim);p.vz=mix(p.vz,vz,catchRim)
        }else {vx=p.vx*Math.exp(-dt*3.72);vz=p.vz*Math.exp(-dt*3.72);}
      } else if(p.action==='shoot' && (p.style==='pullup'||p.style==='jumper') &&
                (p.jump>.001 || has && this.windup?.kind==='shot')) {
        // Brake on the last stride and carry the residual momentum through
        // release. Neither a stick reversal nor a rebound route can steer
        // the shooter in midair. Physical contact can still deflect the body.
        const balance=ease((1.48-length(p.vx,p.vz))/1.04);
        const coast=p.releaseAge?1:ease((jumpAge-.13)/.13)*balance;
        vx=p.vx*coast;vz=p.vz*coast;
      } else if(p.jump>0.05 || has && this.windup?.kind==='shot') {
        const keep=p.action==='catch'?0.57:0.12;
        vx*=keep;vz*=keep;
      } else if(p.screen>0 || screen) {vx*=0.092;vz*=0.092;}
      if(p.mark>0) {
        // A beaten defender begins the recovery step as the wrong-foot
        // penalty wears off, without snapping back to full speed.
        const recover=1-.68*ease(p.mark/.132);
        vx*=recover;vz*=recover;
      }
      if(recovering && p.jump>0.025) {
        // Once airborne, conserve momentum through the rebound instead of
        // turning toward the other baseline before the landing.
        const drag=Math.exp(-dt*(this.time-p.liftTime<0.085?10.25:1.28));
        vx=p.vx*drag;vz=p.vz*drag;
      } else if(recovering && p.secureUntil>this.time+0.08) {vx*=0.27;vz*=0.27;}
      // Bound stopping distance at the sideline, and distinguish a forward
      // stride from braking or planting across the direction of travel.
      const old=length(p.vx,p.vz),norm=Math.max(0.01,old);
      if(!this.training && p.inboundReturn && !inbounder && !has && Math.abs(p.x)>13.5) {
        // The thrower crosses the baseline on foot even if manually selected.
        vx=-Math.sign(p.x)*Math.max(2.42,-Math.sign(p.x)*vx);
      }
      if(!inbounder && Math.abs(p.x)>11.65 && vx*p.x>0) vx=Math.sign(vx)*Math.min(Math.abs(vx),Math.sqrt(Math.max(0,25*(13.46-Math.abs(p.x)))));
      if(Math.abs(p.z)>5.23 && vz*p.z>0) vz=Math.sign(vz)*Math.min(Math.abs(vz),Math.sqrt(Math.max(0,25*(7.01-Math.abs(p.z)))));
      const parallel=(p.vx*vx+p.vz*vz)/norm;
      const lateral=Math.abs(p.vx*vz-p.vz*vx)/norm;
      const stopping=clamp((old-parallel-0.38)/4.1,0,1);
      const cutting=clamp((lateral-0.51)/4.6,0,1)*clamp(old/2.9,0,1);
      const load=1-Math.exp(-dt*14.7);
      p.brake=mix(p.brake,stopping,load);
      p.cut=mix(p.cut,cutting,load);
      const change=length(vx-p.vx,vz-p.vz);
      const launch=clamp(1-old/Math.max(speed,0.1),0,1);
      const gather=has && this.windup?.kind==='shot';
      const agility=clamp(1+(p.data.speed-75)*0.003+(195-p.data.height)*0.0025,0.87,1.115);
      const base=12.2+4.4*launch+3.3*cutting+6.1*stopping;
      const retreat=p.style==='stepback' && p.duration-p.anim<=0.37;
      const accel=retreat?54:gather?25:base*agility*physical*(control?1.38:p.move?1.21:1);
      const factor=Math.min(1-Math.exp(-dt*(retreat?29:control?13.6:10.6)),accel*dt/Math.max(change,0.0001));
      if(recovering && p.jump>0.025) {p.vx=vx;p.vz=vz;}
      else if(!this.training&&!control&&!has&&!p.anim&&!recovering&&i!==receiver&&!inbounder&&
              !p.screen&&!screen&&p.contact<.075&&Math.abs(p.x)<12.83&&Math.abs(p.z)<6.42){
        // An off-ball player loads the plant before redirecting. Limit
        // changes in acceleration, not collision impulses, and release the
        // limit at a sideline, a screen, or when taking manual control.
        const ax=(vx-p.vx)*factor/dt,az=(vz-p.vz)*factor/dt;
        const fresh=!(p.strideTime>=this.time-dt-.001);
        const oldX=fresh?0:p.strideX,oldZ=fresh?0:p.strideZ;
        const delta=length(ax-oldX,az-oldZ);
        const load=Math.min(1,dt*(defense?285:243)/Math.max(.001,delta));
        p.strideX=mix(oldX,ax,load);p.strideZ=mix(oldZ,az,load);
        p.strideTime=this.time;
        p.vx+=p.strideX*dt;p.vz+=p.strideZ*dt;
      }else {p.vx+=(vx-p.vx)*factor;p.vz+=(vz-p.vz)*factor;}
      p.x+=p.vx*dt; p.z+=p.vz*dt;
      const moving=length(p.vx,p.vz);
      if(p.anim<=0 && !recovering) {
        const retreatAt=this.training?3.88:p.action==='run'?3.26:4.14;
        const startAt=this.training?.28:p.action==='run'?.19:.45;
        p.action=has?'dribble':screen?'screen':defense && moving<retreatAt?'defend':moving>startAt?'run':'idle';
      }
      if(this.serving&&!defense&&p.slot===0&&!has){
        const passer=this.players[p.team*5+4];
        faceLive(this,p,passer.x-p.x,passer.z-p.z,dt,.64);
      } else if(inbounder && Math.abs(p.x)>12.61 && p.jump<.09) {
        // Turn back towards the point guard while stepping past the baseline.
        const guard=this.players[p.team*5];
        faceLive(this,p,guard.x-p.x,guard.z-p.z,dt,.68);
      } else if(i===receiver || this.practice==='alley' && p===this.hero) {
        faceLive(this,p,d*rim-p.x,-p.z,dt,.90);
      } else if(p.boxout>0.36 && !recovering) {
        faceLive(this,p,d*rim-p.x,-p.z,dt,.69);
      } else if(recovering && !has) {
        // Look through the rim-side shoulder when the ball is directly
        // overhead. Following its near-zero horizontal vector whips a
        // rebounder round as the carom crosses the top of his head.
        const ball=this.ball,dx=ball.x-p.x,dz=ball.z-p.z;
        const track=this.training?1:ease((length(dx,dz)-.16)/.48);
        faceLive(this,p,dx*track,dz*track,dt,.84);
      } else if(recovering && has && p.secureUntil>this.time && p.jump>0.025) {
        // Turn into the outlet only once the landing foot can pivot.
        faceLive(this,p,p.catchDX,p.catchDZ,dt,.27);
      } else if(has && p.move==='spin') {
        const a=2*Math.PI*ease((p.moveT-.034)/.932)*p.moveFrom;
        p.fx=p.moveFX*Math.cos(a)-p.moveFZ*Math.sin(a);
        p.fz=p.moveFZ*Math.cos(a)+p.moveFX*Math.sin(a);
      } else if(has && p.move) {
        faceLive(this,p,p.moveFX,p.moveFZ,dt,.69);
      } else if(p.style==='post'&&p.action==='shoot'){
        const a=shootingHand(p.data)*(2.51*ease(jumpAge/.389)-1.61*ease((jumpAge-.436)/.398)-.90*ease((jumpAge-.94)/.29));
        const dx=d*rim-p.x,dz=-p.z,oldX=p.fx,oldZ=p.fz;
        face(p,dx*Math.cos(a)-dz*Math.sin(a),dz*Math.cos(a)+dx*Math.sin(a),dt);
        // Roll the hips about the inside foot, leaving that shoe on
        // the same spot until takeoff. Impacts can still move the body.
        if(jumpAge<.681){
          const radius=.163*shootingHand(p.data)*p.data.height/200;
          p.x-=radius*(p.fz-oldZ);p.z+=radius*(p.fx-oldX);
        }
      } else if(has && this.windup) {
        const pass=this.windup.kind==='pass', q=pass?this.players[this.windup.to]:null;
        if(p.style==='reverse')faceLive(this,p,this.windup.aimX,this.windup.aimZ,dt,.43);
        else if(pass)faceLive(this,p,q.x-p.x,q.z-p.z,dt,1,24);
        else faceLive(this,p,d*rim-p.x,-p.z,dt,1,18);
      } else if(!this.training&&has&&this.pickup?.kind==='pass'){
        // On a low bounce read the passing lane before the ball reaches
        // the hand. Keep the feet travelling along the original route.
        const q=this.players[this.pickup.to];
        pivotBody(this,p,q.x-p.x,q.z-p.z,dt,6.15,10);
      } else if(!this.training&&p.action==='catch'){
        // Square through the catch, with a short cushion before pivoting.
        if(has&&this.time-this.catchTime<.047)pivotBody(this,p,p.fx,p.fz,dt,6.5);
        else orientBody(this,p,lead,has,moving,dt);
      } else if(!this.training&&p.anim>0&&p.action==='pass'&&this.phase==='pass'&&this.flight.from===i){
        const q=this.players[this.flight.to];
        // Finish the shoulder turn through the first few frames of flight.
        // A stolen pass must not turn the passer toward the thief.
        const follow=this.flight.intercepted?0:1-ease(this.flight.time/.124);
        pivotBody(this,p,q.x-p.x,q.z-p.z,dt,9.5*follow,16);
      } else if(!this.training&&p.anim>0&&p.turnTime>=this.time-dt-.001){
        pivotBody(this,p,p.fx,p.fz,dt,0,16);
      } else if(!p.anim || p.action==='catch') {
        // Keep the same gradual transition from facing the basket or ball
        // to facing the run when a player takes over from the coach.
        if(!p.anim && (!this.training || this.skillGroup===6 || (has && p.moveT>=1)))orientBody(this,p,lead,has,moving,dt);
        else if(moving>3.62 || moving>2.02 && !defense && !p.anim && (has || this.half<0)) face(p,p.vx,p.vz,dt*0.73);
        else if(has) face(p,d*rim-p.x,-p.z,dt*0.82);
        else if(defense && lead) face(p,lead.x-p.x,lead.z-p.z,dt*0.79);
        else if(dist(p,this.ball)>0.72) face(p,this.ball.x-p.x,this.ball.z-p.z,dt*0.65);
      }
      p.energy=Math.max(8,p.energy-dt*(0.071+moving*0.022+(p.team===0 && !defense ? this.pace*0.059:0)+(defense && this.coverage==='press'?0.136:0)));
    }
    this._contacts(dt,owner);
    for(const id in this.bench) this.bench[id]=Math.min(100,this.bench[id]+dt*0.34);
  }
  _pressure(p,nx,nz,pressure,impact,dt) {
    if(impact>p.impact || pressure>p.contact) {
      // Blend a competing shoulder into the existing lean. In a crowd
      // an instant normal reversal would whip the torso and ball sideways.
      const rising=impact>p.impact+.16;
      const alpha=p.contact<.06||rising?1:1-Math.exp(-dt*24);
      p.pushX=mix(p.pushX,nx,alpha);p.pushZ=mix(p.pushZ,nz,alpha);
    }
    p.contact+=Math.max(0,pressure-p.contact)*(1-Math.exp(-dt*38));
    p.impact=Math.min(1,Math.max(p.impact,impact));
  }
  _contacts(dt,owner) {
    // A planted screener resists displacement while an airborne player yields.
    // All pairs conserve tangential motion; remove only closing normal speed.
    const players=this.players;
    for(let i=0;i<10;i++) {
      const p=players[i];
      if(p.practiceHidden)continue;
      const size=clamp(1+(p.data.height-194)*0.008+(p.data.inside-78)*0.0045,0.79,1.26);
      const brace=support(p);
      const live=i===owner || (this.manual && i===this.selected);
      p.mobility=(p.jump>0.09?1.12:1)/(size*brace*(live?1.18:1));
    }
    for(let pass=0;pass<2;pass++) for(let i=0;i<10;i++) {
      const p=players[i];
      if(p.practiceHidden)continue;
      for(let j=i+1;j<10;j++) {
        const q=players[j];
        if(q.practiceHidden)continue;
        let dx=p.x-q.x,dz=p.z-q.z;
        const sq=dx*dx+dz*dz;
        if(sq>(pass?0.54:1.68))continue;
        let gap=Math.sqrt(sq);
        if(gap<0.0001){dx=1;dz=0;gap=0.0001;}
        else {dx/=gap;dz/=gap;}
        const allied=p.team===q.team, wide=p.action==='screen'||q.action==='screen';
        // Allow a slightly wider shoulder-to-shoulder screen than a
        // chest-to-chest stop, keeping the minimum clearance at the hips.
        const flank=2-(p.fx*dx+p.fz*dz)**2-(q.fx*dx+q.fz*dz)**2;
        const core=clamp(.596+.019*flank+(p.data.height+q.data.height-390)*.00125,.562,.681);
        const shell=core+(allied?.25:wide?.231:.141);
        const depth=shell-gap;
        const close=(q.vx-p.vx)*dx+(q.vz-p.vz)*dz;
        if(depth<=0){
          // Read the oncoming shoulder before the impact. Only a pose
          // here; no impulse or displacement until the two bodies meet.
          if(!pass&&!allied&&close>.65&&-depth<Math.min(.36,close*.103)){
            const arrival=-depth/close;
            const across=(q.vx-p.vx)*dz-(q.vz-p.vz)*dx;
            const direct=1-ease(Math.abs(across)*arrival/.46);
            const ready=.39*ease(1-arrival/.103)*direct;
            this._pressure(p,dx,dz,ready,0,dt);
            this._pressure(q,-dx,-dz,ready,0,dt);
          }
          continue;
        }
        const share=p.mobility/(p.mobility+q.mobility);
        if(!pass) {
          const load=clamp(depth/(shell-core),0,1);
          const force=clamp((close-0.37)/5.15,0,1);
          if(!allied) {
            const strength=clamp(0.15+load*0.76+0.42*force,0,1);
            this._pressure(p,dx,dz,strength,force*(.56+.72*share),dt);
            this._pressure(q,-dx,-dz,strength,force*(1.28-.72*share),dt);
            if(wide && close>0.52) {
              const blocked=p.action==='screen'?q:p;
              blocked.screen=Math.max(blocked.screen,0.16+force*0.12);
            }
          }
          if(close>0) {
            const impulse=Math.min((55+39*load)*dt,close*Math.min(1,(wide?42:28)*dt*(.51+load)));
            p.vx+=dx*impulse*share;p.vz+=dz*impulse*share;
            q.vx-=dx*impulse*(1-share);q.vz-=dz*impulse*(1-share);
            // Convert an oblique drive into a shoulder slip, without giving
            // the handler a teleport through a planted defender.
            if(!allied && !wide && (i===owner || j===owner)) {
              const a=i===owner?p:q;
              if(a.jump<0.07 && !this.windup) {
                const tangent=a.vz*dx-a.vx*dz;
                const dir=Math.abs(tangent)>0.18?Math.sign(tangent):(a.hand||1)*(i===owner?-1:1);
                const side=dir*impulse*(.116+.134*ease(Math.abs(tangent)/2.75));
                a.vx-=dz*side;a.vz+=dx*side;
              }
            }
          }
        }
        const correction=Math.max(0,core-gap,pass?0:depth*(1-Math.exp(-dt*10.4)));
        p.x+=dx*correction*share;p.z+=dz*correction*share;
        q.x-=dx*correction*(1-share);q.z-=dz*correction*(1-share);
      }
      const serving=(this.phase==='drop'||this.phase==='inbound')&&this.flight?.passer===i;
      if(serving)p.inboundReturn=true;
      else if(Math.abs(p.x)<13.5&&this.ball.owner!==i)p.inboundReturn=false;
      const limit=p.inboundReturn?14.38:13.51;
      p.x=clamp(p.x,-limit,limit);p.z=clamp(p.z,-7.04,7.04);
      if(Math.abs(p.x)===13.51 && p.vx*p.x>0)p.vx=0;
      if(Math.abs(p.z)===7.04 && p.vz*p.z>0)p.vz=0;
    }
  }
  step(dt,input={}) {
    if(!this.active || this.sheet?.timeout || !(dt>0) || !Number.isFinite(dt)) return;
    if(dt>0.017) {
      const n=Math.ceil(dt*60);
      for(let i=0;i<n && this.active;i++) this.step(dt/n,input);
      return;
    }
    const {x,y,z}=this.ball;
    this._advance(dt,input);
    turnBall(this,dt,x,y,z);
  }
  _advance(dt,input) {
    this.time+=dt;
    if(this.sheet&&!this.sheet.locked)this.sheet.locked=true;
    if(this.phase==='tip'&&this.tip){advanceTip(this,dt);return}
    if(this.whistle&&!this.whistle.total&&this.whistle.front===false)this.backTime=0;
    if(stepWhistle(this,dt))return;
    this.movesInTrip??=0;
    const f=this.flight;
    const stopped=this.restartClock||f?.foul||f?.freeDead||
      this.phase==='drop'&&(f?.stopped||f?.freeLast||late(this));
    if(!stopped){
      this.clock=Math.max(0,this.clock-dt);
      if(!this.clock)this._horn();
      else if(!this.tenCalled&&this.clock<=10&&!this.training){
        this.tenCalled=true;this.onEvent('last','종료 10초 전')
      }
      if(this.sheet?.hold.length)this.sheet.hold.length=0;
    }
    if(this.clock===0 && this.phase!=='shot') {this._periodEnd();return;}
    if((this.phase==='live'||this.phase==='pass')&&!this.handoff){
      this.shotClock=Math.max(0,this.shotClock-dt);
      if(!this.training){
        if(this.shotClock===0){this._violation('24초 공격 시간 초과');return}
        const p=this.players[this.ball.owner];
        if(p&&p.x*sign(this.possession)>.18&&this.ball.x*sign(this.possession)>0)this.crossed=true;
        if(!this.crossed){
          this.backTime=(this.backTime||0)+dt;
          if(this.backTime>=8){this._violation('8초 하프라인 위반');return}
        }
      }
    }
    if(this.half>=0) this.half+=dt;
    if(this.plan!==this.play) {
      this.plan=this.play;this.drive=0;
      if(this.half>=0) {this.half=0;this.passes=0;}
    }
    scout(this);
    if(this.pickup) this._flushPickup();
    if(this.pendingChain) this._flushChain();
    if(this.practice) input=this._repControl();
    else if(this.phase==='live') this._decide(dt);
    this._move(dt,input);
    if(!this.handoff&&checkReach(this,dt))return;
    if(this.phase==='live') {
      const w=this.windup;
      if(w) w.time=Math.min(w.time+dt,w.delay);
      this._carry();
      if(w && w.time>=w.delay) {
        if(w.kind==='shot') this._shotRelease(w); else this._passRelease(w);
      }
    } else if(this.flight) this._flightStep(dt);
  }
}
