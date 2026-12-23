// A local crowd recording layers over synthesized court sounds. Playback waits
// for a user gesture on browsers with autoplay restrictions.
const rand = (a,b) => a + (b-a)*Math.random();
const clamp = (x,a,b) => Math.min(b,Math.max(a,x));
const target = (param,value,time,smoothing=.036) => {
  param.cancelScheduledValues(time);
  param.setTargetAtTime(value,time,smoothing);
};

export class CrowdAudio {
  constructor() {
    this.enabled=false;
    this.playing=false;
    this.ctx=null;
    this.lastFrame=-1;
    this.lastOwner=-1;
    this.lastBounce=-1;
    this.nextShoe=0;
    this.nextCut=0;
    this.nextBump=0;
    this.peaks=new WeakMap();
    this.nextBed=0;
    this.possession=0;
    this.pan=0;
    this.phase='';
  }
  enable(value) {
    this.enabled=!!value;
    if(this.enabled) {
      try {
        const Audio=globalThis.AudioContext || globalThis.webkitAudioContext;
        if(!Audio) {this.enabled=false;return false;}
        if(!this.ctx) this.init(new Audio({latencyHint:'interactive'}));
        if(this.ctx.state!=='running') this.ctx.resume()?.catch(()=>{});
      } catch {
        this.ctx?.close()?.catch(()=>{});
        this.ctx=null; this.enabled=false; return false;
      }
    }
    this.gate();
    return this.enabled;
  }
  running(value) {
    if(!!value===this.playing) return;
    this.playing=!!value;
    this.gate();
  }
  duck(value){
    if(this.ducked===value)return;
    this.ducked=value;
    if(this.ctx&&this.playing&&this.enabled)
      target(this.master.gain,value?.38:.71,this.ctx.currentTime,value?.066:.24);
  }
  gate() {
    const c=this.ctx;
    if(!c) return;
    clearTimeout(this.pendingSuspend);
    const live=this.enabled && this.playing;
    target(this.master.gain,live?(this.ducked?.38:.71):0,c.currentTime,live?.042:.016);
    if(!live) {
      this.stopRally();
      this.lastOwner=-1;
      this.lastFrame=-1;
      this.phase='';
    }
    if(!this.enabled) {
      this.pendingSuspend=setTimeout(()=>{
        if(!this.enabled && c.state==='running') c.suspend()?.catch(()=>{});
      },130);
    }
  }
  filter(type,freq,q) {
    const node=this.ctx.createBiquadFilter();
    node.type=type; node.frequency.value=freq; node.Q.value=q;
    return node;
  }
  gain(level) {
    const g=this.ctx.createGain();
    g.gain.value=level;
    return g;
  }
  init(c) {
    this.ctx=c;
    if(typeof fetch==='function'&&typeof c.decodeAudioData==='function'){
      this.crowd=fetch(new URL('./rally.mp3',import.meta.url)).then(r=>r.ok?r.arrayBuffer():null)
       .then(data=>data?c.decodeAudioData(data):null).catch(()=>null)
    }
    const bus=this.bus=this.gain(1);
    const master=this.master=this.gain(0);
    const limiter=c.createDynamicsCompressor();
    limiter.threshold.value=-16;
    limiter.knee.value=10;
    limiter.ratio.value=4.5;
    limiter.attack.value=.004;
    limiter.release.value=.14;
    bus.connect(limiter);
    limiter.connect(master);
    master.connect(c.destination);

    // Two damped reflections imply a large hall while keeping impacts crisp.
    for(const [dt,pan] of [[.064,-.71],[.109,.71]]) {
      const tap=c.createDelay(.35);
      tap.delayTime.value=dt;
      const damp=this.filter('lowpass',2300,.53);
      bus.connect(tap);
      tap.connect(damp);
      const feedback=this.gain(.215);
      damp.connect(feedback); feedback.connect(tap);
      const ret=this.gain(.123);
      damp.connect(ret); this.direct(ret,pan,limiter);
    }

    // Independent stereo channels. The short clap impulses are baked into
    // a single buffer so even a three-point celebration needs very few nodes.
    const rate=24000, n=rate*5;
    this.noise=c.createBuffer(2,n,rate);
    this.applause=c.createBuffer(2,n,rate);
    for(let ch=0;ch<2;ch++) {
      const white=this.noise.getChannelData(ch), clap=this.applause.getChannelData(ch);
      for(let i=0;i<n;i++) white[i]=rand(-1,1);
      for(let i=0;i<370;i++) {
        const start=Math.floor(rand(0,n-1500)), volume=rand(.08,.64);
        const decay=rand(.992,.998), pitch=rand(.15,.39);
        let amp=volume;
        for(let j=0;j<1300;j++) {
          clap[start+j]+=amp*(white[start+j]+.33*Math.sin(pitch*j));
          amp*=decay;
        }
      }
    }
    // A quiet, broad vocal band and an independent low rumble form the crowd.
    this.beds=[];
    for(const [hz,q,level,rate] of [[465,.69,.105,.92],[1030,.76,.039,1.08],[158,.72,.096,.81]]) {
      const src=c.createBufferSource(), band=this.filter('bandpass',hz,q), amp=this.gain(level);
      src.buffer=this.noise;
      src.loop=true;
      src.playbackRate.value=rate;
      src.connect(band); band.connect(amp); amp.connect(limiter);
      src.start(0,rand(0,4));
      this.beds.push({amp,band,hz,level});
    }
    this.nextShoe=c.currentTime+rand(.47,1.1);
  }
  direct(source,pan,dest=this.bus) {
    if(this.ctx.createStereoPanner && Math.abs(pan)>.01) {
      const p=this.ctx.createStereoPanner();
      p.pan.value=clamp(pan,-.9,.9);
      source.connect(p); p.connect(dest);
    } else source.connect(dest);
  }
  play(source,out,t,len,level,attack,pan,offset) {
    const env=this.gain(0);
    env.gain.setValueAtTime(0,t);
    env.gain.linearRampToValueAtTime(level,t+attack);
    env.gain.exponentialRampToValueAtTime(.00006,t+len);
    out.connect(env);
    this.direct(env,pan);
    if(offset===undefined) source.start(t);
    else source.start(t,offset);
    source.stop(t+len+.015);
  }
  tone(freq,end,len,amp,pan,delay=0,wave='sine',attack=.003) {
    const c=this.ctx, osc=c.createOscillator(), t=c.currentTime+delay;
    osc.type=wave;
    osc.frequency.setValueAtTime(freq,t);
    osc.frequency.exponentialRampToValueAtTime(end,t+len*.55);
    this.play(osc,osc,t,len,amp,attack,pan);
  }
  burst(freq,q,len,amp,pan,attack=.003,delay=0,buffer=this.noise) {
    const c=this.ctx, src=c.createBufferSource(), eq=this.filter('bandpass',freq,q);
    src.buffer=buffer;
    src.connect(eq);
    this.play(src,eq,c.currentTime+delay,len,amp,attack,pan,rand(0,Math.max(.01,4.98-len)));
  }
  bounce(amount) {
    const pan=this.pan, k=rand(.956,1.045);
    this.tone(152*k,91*k,.213,.24*amount,pan);
    this.tone(266*k,199*k,.125,.091*amount,pan);
    this.burst(824,.68,.087,.183*amount,pan);
    this.burst(2580,1,.037,.078*amount,pan);
  }
  shoe(pan,amount) {
    const f=rand(920,1390);
    this.tone(f,f*1.3,.098,.035*amount,pan,.003,'triangle',.021);
    this.tone(f*1.94,f*2.44,.081,.009*amount,pan,.006,'sine',.018);
    this.burst(f*1.3,3.5,.154,.122*amount,pan,.026);
    if(Math.random()<.36) this.tone(f*1.09,f*.81,.094,.021*amount,pan,.085,'triangle',.013);
  }
  cheer(k) {
    for(const [hz,q,len,level,t] of [[474,.88,2.62,.76,.04],[969,1.03,2.22,.39,.085],[1540,1.4,1.74,.19,.112]]) {
      this.burst(hz,q,len,level*k,rand(-.22,.22),.29,t);
    }
    this.burst(1790,.53,2.24,.32*k,0,.24,.19,this.applause);
  }
  whistle(short) {
    // Two detuned chambers beating together, with a little breath before
    // the resonances lock on and a short fall as the referee releases.
    const c=this.ctx,t=c.currentTime,d=short?.174:.264,pan=this.pan*.58;
    this.burst(3160,2.17,d,.111,pan,.014);
    for(const [hz,level] of [[2745,.049],[2772,.027],[3270,.023]]) {
      const osc=c.createOscillator(),env=this.gain(0);
      osc.frequency.setValueAtTime(hz*.89,t);
      osc.frequency.linearRampToValueAtTime(hz,t+.018);
      osc.frequency.linearRampToValueAtTime(hz*1.012,t+d*.71);
      osc.frequency.exponentialRampToValueAtTime(hz*.91,t+d);
      env.gain.setValueAtTime(0,t);
      env.gain.linearRampToValueAtTime(level,t+.019);
      env.gain.linearRampToValueAtTime(level*.77,t+d*.71);
      env.gain.exponentialRampToValueAtTime(.00006,t+d);
      osc.connect(env);this.direct(env,pan);
      osc.start(t);osc.stop(t+d+.018);
    }
  }
  stopRally(){
    this.rallyId=(this.rallyId||0)+1;
    if(this.sample){try{this.sample.stop()}catch{}this.sample=null}
  }
  async rally(big=false) {
    const c=this.ctx;
    if(!this.enabled||!this.playing||!this.crowd||this.sample)return;
    const id=this.rallyId||0, t=c.currentTime, clip=await this.crowd;
    if(!clip||this.sample||(this.rallyId||0)!==id||!this.enabled||!this.playing||c!==this.ctx||c.currentTime-t>1.35)return;
    const src=c.createBufferSource(),env=this.gain(0),at=c.currentTime;
    const length=big?5.6:4.38,offset=big?4.46:0;
    src.buffer=clip;src.connect(env);env.connect(this.bus);
    env.gain.setValueAtTime(0,at);
    env.gain.linearRampToValueAtTime(big?.49:.42,at+.14);
    env.gain.setValueAtTime(big?.49:.42,at+length-1.14);
    env.gain.linearRampToValueAtTime(0,at+length);
    this.sample=src;src.onended=()=>{if(src===this.sample)this.sample=null};
    src.start(at,offset,length)
  }
  event(type,text='') {
    if(!this.enabled || !this.playing || !this.ctx) return;
    const pan=this.pan;
    if(type==='foul'||type==='violation') {
      this.whistle(type==='violation');
    } else if(type==='free') {
      // A lighter net snap and brief applause for a single point.
      this.burst(3720,.92,.174,.156,pan,.018);
      this.burst(1650,.82,.217,.176,pan,.024,.034);
      this.burst(2510,.73,.124,.099,pan,.012,.105);
      this.burst(1810,.67,1.36,this.possession===0?.223:.13,0,.156,.134,this.applause);
      this.burst(662,.9,1.17,this.possession===0?.28:.135,0,.192,.11);
    } else if(type==='score') {
      this.burst(3010,.82,.239,.22,pan,.032);
      this.burst(1370,.88,.265,.26,pan,.039,.038);
      this.burst(4710,.61,.147,.125,pan,.012,.128);
      const home=this.possession===0, three=text.includes('3점');
      const dunk=text.includes('덩크');
      if(home&&(three||dunk))this.rally(true);
      if(dunk) {
        this.tone(162,72,.205,.19,pan);
        this.tone(389,283,.27,.087,pan,.017);
        this.burst(790,.87,.134,.36,pan);
        this.burst(1680,2.4,.19,.14,pan,.004,.029);
      }
      this.cheer((home?.89:.47)*(dunk?1.34:three?1.22:1));
    } else if(type==='miss') {
      if(text.includes('블록')) {
        this.burst(1230,.52,.18,.41,pan);
        this.tone(173,122,.13,.141,pan);
        this.cheer(.36);
      } else {
        this.bounce(.64);
        this.tone(412,397,.295,.079,pan);
        this.tone(714,703,.27,.043,pan);
        this.tone(1105,1088,.182,.027,pan);
        this.burst(1920,.7,.13,.151,pan);
      }
    } else if(type==='rebound') {
      // Two palms close around the ball, then the forearms draw it in.
      this.burst(2340,.75,.071,.29,pan);
      this.burst(812,.9,.133,.31,pan,.004,.018);
      this.tone(173,87,.143,.13,pan,.008);
    } else if(type==='steal'||type==='pass') {
      const k=type==='pass'?.63:1;
      this.burst(1330,.71,.103,k*.267,pan);
      this.tone(211,126,.112,k*.103,pan);
      if(type==='steal') this.shoe(pan,.8);
    } else if(type==='shoot') {
      this.burst(1080,.8,.098,.09,pan,.022);
    } else if(type==='horn'||(type==='info' && text.includes('24초'))) {
      for(const f of [146,149.6,293,439]) {
        this.tone(f,f,.782,f<200?.06:.033,0,.001,'triangle',.072);
      }
    } else if(type==='end'||type==='quarter'){
      this.cheer(type==='end'?.87:.49);
    }
  }
  update(game) {
    if(!this.enabled || !this.playing || !this.ctx || !game) return;
    const t=this.ctx.currentTime;
    const ball=game.ball, owner=ball.owner, phase=game.phase;
    this.possession=game.possession;
    this.pan=clamp(ball.x/23,-.58,.58);
    if(game.time===this.lastFrame) return;
    // Only physical impacts create a sound. Rendering can skip the low frame.
    const count=ball.bounces??0;
    if(this.lastFrame>=0&&count>this.lastBounces&&t-this.lastBounce>.06){
      this.bounce(this.phase==='drop'?.69:rand(.72,.88));
      this.lastBounce=t;
    }
    this.lastBounces=count;
    let hit=null,step=null;
    for(const p of game.players){
      if(p.practiceHidden)continue;
      const peak=this.peaks.get(p)||{impact:0,cut:0};
      const cut=Math.max(p.cut||0,(p.brake||0)*.87);
      if(p.impact>.45 && peak.impact<=.45 && (!hit||p.impact>hit.impact))hit=p;
      if(cut>.59 && peak.cut<=.59 && p.jump<.04 && (!step||p===game.players[owner]))step=p;
      peak.impact=p.impact||0;peak.cut=cut;this.peaks.set(p,peak);
    }
    if(hit&&t>=this.nextBump){
      const pan=hit.x/23,k=hit.impact;
      this.burst(317,.73,.15,.38*k,pan,.009);
      this.burst(1480,.58,.096,.12*k,pan,.015,.008);
      this.tone(103,61,.127,.107*k,pan,.006);
      this.nextBump=t+.39;
    }
    if(step&&t>=this.nextCut){
      this.shoe(step.x/23,step===game.players[owner]?.96:.67);
      this.nextCut=t+.48;
      this.nextShoe=t+1.27;
    }else if(t>=this.nextShoe && (phase==='live'||phase==='pass')){
      let fastest=0,position=0;
      for(const p of game.players){
        const speed=p.vx*p.vx+p.vz*p.vz;
        if(speed>fastest&&p.jump<.02){fastest=speed;position=p.x}
      }
      if(fastest>12){
        this.shoe(position/22,rand(.44,.65));this.nextCut=t+.36;
        this.nextShoe=t+rand(1.19,2.14);
      }else this.nextShoe=t+.27;
    }
    if(t>=this.nextBed) {
      const tension=(game.shotClock<5?1.24:1)*(game.quarter>=4 && game.clock<20?1.29:1);
      for(const b of this.beds) {
        target(b.amp.gain,b.level*rand(.84,1.09)*tension,t,.52);
        target(b.band.frequency,b.hz*rand(.91,1.07),t,.62);
      }
      this.nextBed=t+rand(.73,1.41);
    }
    this.lastFrame=game.time;
    this.lastOwner=owner;
    this.phase=phase;
  }
}
