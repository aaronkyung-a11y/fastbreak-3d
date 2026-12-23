// Live calls depend on the actual roster, score, clock and foul state.
// The queue uses wall time, independently of game time and slow motion.
import {broadcastLine} from './commentary.js';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const boothDefaults=Object.freeze({autoReplay:true,voice:true,captions:true,analysis:true,fx:true,volume:.87});
const key='fastbreak.booth.1';
// The title and the in-game mixer share one device preference, independent of all saves.
let temporary;
export function readBoothSettings(){
 if(temporary)return {...temporary};
 const cfg={...boothDefaults};
 try{
   const saved=JSON.parse(localStorage.getItem(key));
   for(const k of Object.keys(cfg))if(typeof saved?.[k]==='boolean'&&k!=='volume')cfg[k]=saved[k];
   if(Number.isFinite(saved?.volume))cfg.volume=clamp(saved.volume,0,1)
 }catch{}
 return cfg
}
export function writeBoothSettings(cfg){
 try{localStorage.setItem(key,JSON.stringify(cfg));temporary=null;return true}
 catch{temporary={...cfg};return false}
}
const speechText=text=>text.replace(/OT(\d+)/g,'연장 $1차').replace(/(\d)Q/g,'$1쿼터')
  .replace(/(\d+)\s*[:–-]\s*(\d+)/g,'$1 대 $2').replace(/·/g,', ').replace(/\s+/g,' ').trim();
const readTime=text=>clamp(960+text.replace(/\s/g,'').length*82,1650,4700);
const now=()=>performance.now();
export class Booth{
 constructor(sound,display,status){
   this.sound=sound;this.display=display;this.status=status;
   this.cfg=readBoothSettings();
   this.current=null;this.next=null;this.follow=null;this.lastLow=-Infinity;
   this.voices=[];this.utterance=null;this.serial=0;this.live=false;this.rate=1;
   try{this.engine=globalThis.speechSynthesis}catch{this.engine=null}
   this.unavailable=!this.engine||!globalThis.SpeechSynthesisUtterance;
   this.probe();
   this.engine?.addEventListener?.('voiceschanged',()=>this.probe());
   // A shared cinema link may have started before a user gesture.
   globalThis.addEventListener?.('pointerdown',()=>{
     if(!this.live)return;
     if(this.blocked)this.blocked=this.failed=false;
     if(this.cfg.fx&&this.sound.ctx?.state==='suspended')this.sound.enable(true)
   },{passive:true})
 }
 probe(){
   if(!this.engine)return;
   try{
     const voices=this.engine.getVoices();
     const list=voices.filter(v=>/^ko(?:[-_]|$)/i.test(v.lang))
       .sort((a,b)=>Number(b.localService)-Number(a.localService)||Number(b.default)-Number(a.default));
     const before=this.voices.length;
     this.voices=list.filter((a,i)=>list.findIndex(b=>b.name===a.name)===i);
     this.noKorean=!!voices.length&&!this.voices.length;
     if(!before&&this.voices.length)this.failed=false;
   }catch{this.unavailable=true}
   this.status?.();
 }
 get silent(){return this.unavailable||this.noKorean||this.failed}
 get voiced(){return this.cfg.voice&&this.cfg.volume>0&&!this.silent}
 set(k,v){
   if(!Object.hasOwn(boothDefaults,k))return;
   this.cfg[k]=v;
   if(k==='voice'&&v){this.failed=false;this.probe()}
   if(k==='fx')this.sound.enable(v);
   if(k!=='volume')this.clear();
   writeBoothSettings(this.cfg);
   this.status?.();
 }
 start(g,ctx,rate){
   this.clear();this.ctx=ctx;this.rate=rate;this.live=true;
   if(this.cfg.fx)this.sound.enable(true);
   if(this.blocked&&globalThis.navigator?.userActivation?.isActive)this.failed=this.blocked=false;
   this.probe();
   if(!g.tipAnnounced&&g.clock>1){
     g.tipAnnounced=true;
     this.event(g,'tip','');
     this.tick()
   }
 }
 stop(){
   this.live=false;this.clear()
 }
 clear(){
   this.next=null;this.follow=null;this.finish();
 }
 finish(){
   this.serial++;
   if(this.utterance){
     this.utterance=null;
     try{this.engine?.cancel()}catch{}
   }
   if(this.current){this.current=null;this.display(null)}
   this.sound.duck(false)
 }
 event(g,type,text){
   if(!this.live||type==='info'||type==='horn'||!this.cfg.voice&&!this.cfg.captions)return;
   const closing=type==='quarter'||type==='end';
   if(type==='sub'&&!g.active)return;
   const packet=broadcastLine(g,type,text,this.ctx);
   if(!packet)return;
   const t=now(),p=packet.priority||1;
   if(closing){
     this.clear();this.rate=1
   }else{
     if(type==='last'&&g.clock<8.95)return;
     // Do not call every pass in a fast break, or narrate a dead possession.
     if(p<=2&&(this.rate>1||g.clock<5||t-this.lastLow<4200||this.current||this.follow))return;
     if(this.rate>=4&&p<4&&type!=='tip'&&type!=='last')return;
     if(this.next&&this.next.priority>p&&this.next.expires>t)return;
     if(this.current&&p<3)return;
     if(p>=3)this.follow=null;
   }
   const role=packet.call?'call':'analysis';
   if(role==='analysis'&&!this.cfg.analysis)return;
   const line=packet.call||packet.analysis;
   if(!line)return;
   this.next={text:line,role,priority:p,closing,type,at:t+(closing?370:0),
     expires:t+(closing?5200:p>=4?2150:p>=3?1200:620),
     reply:role==='call'&&this.cfg.analysis&&(this.rate===1||closing)?packet.analysis:''}
 }
 speak(item,t,preview=false){
   this.current=item;
   if(item.priority<=2)this.lastLow=t;
   if(item.reply)this.follow={text:item.reply,role:'analysis',priority:2,closing:item.closing,
     at:t+380,expires:t+(item.closing?5500:4900)};
   item.started=t;item.until=t+readTime(item.text);
   const analysis=item.role==='analysis';
   if(!preview&&(this.cfg.captions||this.cfg.voice&&this.silent))this.display(item);
   if(!this.voiced&&!preview)return;
   if(this.silent)return;
   const serial=++this.serial;
   try{
     const u=this.utterance=new SpeechSynthesisUtterance(speechText(item.text));
     const voice=this.voices[analysis?1:0]||this.voices[0];
     if(voice)u.voice=voice;
     u.lang='ko-KR';
     const climax=/버저비터|역전|덩크|동점/.test(item.text);
     const calm=item.closing||item.type==='timeout'||item.type==='sub';
     const rush=this.rate>1||climax||item.type==='steal'||item.type==='last';
     u.rate=analysis?(calm?.95:1.01):rush?1.18:calm?1.02:1.105;
     u.pitch=analysis?(this.voices.length<2?.86:.96):climax?1.15:calm?1.02:item.priority>=4?1.10:1.055;
     u.volume=this.cfg.volume;
     u.onstart=()=>{
       if(this.serial!==serial)return;
       item.heard=true;item.until=Math.max(item.until,now()+1400);
       this.sound.duck(true)
     };
     u.onend=()=>{
       if(this.serial!==serial)return;
       this.utterance=null;this.sound.duck(false);
       item.until=Math.max(item.started+1200,now()+120);
       if(preview)this.finish()
     };
     u.onerror=e=>{
       if(this.serial!==serial)return;
       this.utterance=null;
       if(!['interrupted','canceled'].includes(e.error)){
         this.fail(item,preview);this.blocked=e.error==='not-allowed'
       }
       this.sound.duck(false)
     };
     this.engine.speak(u);
   }catch{this.fail(item,preview)}
 }
 fail(item,preview){
   this.blocked=this.failed=true;
   if(!preview)this.display(item);
   this.status?.()
 }
 sample(role){
   this.clear();this.failed=false;this.probe();
   if(this.silent)return;
   this.speak({role,text:role==='analysis'?'수비가 좁혀지기 전에 좋은 패스가 나왔어요.':(this.ctx?.home||'우리 팀')+'의 속공입니다. 시원한 덩크슛!',priority:4},now(),true)
 }
 tick(){
   if(!this.live)return;
   const t=now(),q=this.next,c=this.current;
   if(q&&t>q.expires)this.next=null;
   if(this.follow&&t>this.follow.expires)this.follow=null;
   if(c){
     const interrupt=this.next&&t>=q.at&&(q.priority>=4&&(c.priority<4||q.priority>c.priority||t-c.started>1120)
       ||q.priority===3&&c.priority<=1&&t-c.started>750);
     const timedOut=t>c.started+Math.max(3800,readTime(c.text)*1.65);
     if(timedOut&&this.utterance&&!c.heard)this.fail(c,false);
     if(!interrupt&&!timedOut&&(this.utterance||t<c.until))return;
     this.finish();
     if(this.follow)this.follow.at=t+185;
   }
   if(this.next&&t>=this.next.at){
     const item=this.next;this.next=this.follow=null;this.speak(item,t)
   }else if(!this.next&&this.follow&&t>=this.follow.at){
     const item=this.follow;this.follow=null;this.speak(item,t)
   }
 }
}
