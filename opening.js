// Pregame is a separate presentation clock, never an extra possession.
export function walkOn(g){
 const intro={...g,time:0,opening:true,tip:null,
  entry:g.phase==='tip'?g.players.map(({x,z,fx,fz})=>({x,z,fx,fz})):null,
  phase:'dead',whistle:null,windup:null,flight:null,
  replay:true,manual:false,ball:{...g.ball,owner:-1,practiceHidden:true,x:0,y:1,z:-8.4},
  players:g.players.map(p=>({...p,jump:0,anim:0,duration:0,move:'',style:'',finish:'',
   action:'run',practiceHidden:false,hang:null,tip:null,
   reaction:p.team?null:p.slot===0?{kind:'chest',at:.56,life:1.31}:
     p.slot===2?{kind:'pump',at:2.24,life:1.39}:p.slot===4?{kind:'chest',at:3.02,life:1.31}:null}))};
 if(intro.entry)intro.ball={...g.ball};
 advanceWalk(intro,0);
 return intro
}
export function advanceWalk(g,dt){
 const t=g.time+=dt;
 if(g.entry){
   // Approach the exact jump-ball marks in separate lanes, slowing down
   // before turning toward the circle. Stagger the final planted steps.
   for(let i=0;i<g.players.length;i++){
     const p=g.players[i],goal=g.entry[i],side=p.team?1:-1;
     const startX=side*[5.27,3.16,2.62,4.34,1.52][p.slot];
     const startZ=[-5.19,-8.24,-4.75,-6.63,-6.08][p.slot]-.16*p.team;
     const dx=goal.x-startX,dz=goal.z-startZ;
     const end=4.02+.082*p.slot+.047*p.team;
     const stop=Math.max(0,Math.min(1,(t-end+1.21)/1.21));
     const speed=(1-stop)/(end-.605);
     const u=stop===1?1:(t-.605*stop*stop)/(end-.605);
     // The jumpers arc around the official before planting side by side.
     const lane=p.slot===4?side*.65:0;
     const bend=lane*Math.sin(Math.PI*u);
     const turn=dx+2*bend*u+lane*Math.PI*Math.cos(Math.PI*u)*u*u;
     p.x=startX+dx*u+bend*u*u;p.z=startZ+dz*u;
     p.vx=turn*speed;p.vz=dz*speed;
     const heading=Math.atan2(turn,dz);
     const angle=heading+(Math.atan2(goal.fx,goal.fz)-heading)*stop*stop*(3-2*stop);
     p.fx=Math.sin(angle);p.fz=Math.cos(angle);
     p.action=stop===1?'idle':'run'
   }
   return
 }
 for(const p of g.players){
   const lane=[0,-1,1,-2,2][p.slot],side=p.team?1:-1;
   const v=1.47+.12*Math.sin(p.slot*4.2),slow=Math.max(0,t-3.15-p.slot*.073);
   const brake=Math.min(1,slow/1.06),run=v*(t-slow+1.06*brake*(1-.5*brake));
   p.x=side*3.72+lane*(.86+.085*run);p.z=-4.7+run-.61*Math.abs(lane)-(p.team?.87:0);
   p.vz=v*(1-brake);p.vx=lane*.085*p.vz;
   const angle=lane*(.094-.243*brake)-side*(.05+.26*brake);
   p.fx=Math.sin(angle);p.fz=Math.cos(angle);
   if(brake===1)p.action='idle'
 }
}
