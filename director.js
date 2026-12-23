import {db,teams} from './league.js';
import {badge} from './marks.js';

// Use the scorer and passer at the release, even if a player changes during flight.
export function goalGraphic(g,opp,text){
 const f=g.flight,team=g.possession,side=team?opp:0;
 const find=id=>db[id]||g.players.find(p=>p.data.id===id)?.data;
 const shooter=find(f.id),passer=f.assist&&find(f.assist);
 if(!shooter)return '';
 const st=g.stats[f.id],total=st.pts;
 const touch=g.momentum?.id===f.id?g.momentum.personal:0;
 const extra=touch>=4?'연속 '+touch+'점':g.momentum?.points>=5?teams[side].short+' '+g.momentum.points+'–0':passer?'도움 '+passer.name:'';
 const margin=g.score[team]-g.score[1-team];
 const clutch=g.clock===0?'버저비터':margin===0?'동점':margin>0&&margin<f.points?'역전':'';
 const skill=text.slice(shooter.name.length).split(' 성공')[0].trim();
 const by='야투 '+st.fgm+'/'+st.fga+' ('+Math.round(st.fgm*100/Math.max(st.fga,1))+'%)'+(extra?'　'+extra:'');
 return '<div class="scoringPlay" style="--accent:'+teams[side].color+'">'+
   '<div class="playMeta">'+badge(side,42)+'<div><strong>'+shooter.name+
   '</strong><span>'+total+'득점</span><small>'+by+'</small></div></div>'+
   '<div class="playShot">'+(clutch?'<em>'+clutch+'</em>':'')+skill+'</div>'+
   '<b>+'+f.points+'</b></div>'
}

// Run effects off of game time so they remain in sync at any replay speed.
export function rimResponse(g,s){
 const f=g.flight;
 if(g.phase==='rebound'&&f?.iron&&f.x0*s>0){
   const t=f.time,v=Math.exp(-8*t)*Math.sin(44*t);
   return {shift:.015*v,r:.13+.005*v,h:2.62-.012*v,dip:.022*v,age:t}
 }
 const active=(g.phase==='drop'||g.phase==='inbound'&&f?.fromGoal)&&f.x0*s>0;
 const t=active?f.time+(g.phase==='drop'?0:.419):1.2;
 const thump=active&&f.finish==='dunk'?1:0;
 const snap=t<.84?Math.min(1,t*12)*Math.exp(-4.6*t):0;
 const whip=Math.sin(Math.min(1,t/.33)*Math.PI);
 return {shift:Math.sin(t*15)*.101*snap,r:.13+.065*whip+.032*snap,
         h:2.62-.14*whip-.095*snap+.058*Math.sin(t*23)*snap,
         dip:thump*.069*Math.sin(t*28)*Math.exp(-7*t),age:t};
}

// Short, hand-inked peripheral strokes, never across the action or scoreboard.
// The camera stays stable. Their length and speed track the actual movement.
export function edgeInk(ctx,g,w,h){
 const a=g.players[g.ball.owner];
 let power=0;
 if(a){
   const speed=Math.hypot(a.vx,a.vz);
   const high=a.finish==='dunk'||a.finish==='double';
   const gather=high&&a.duration>0?Math.sin(Math.PI*Math.min(1,Math.max(0,1-a.anim/a.duration))):0;
   power=Math.max(gather*.96,(a.impact||0)*.71,Math.min(1,Math.max(0,(speed-5.8)*.29))*.56);
 }else if(g.phase==='pass'&&g.flight?.style==='alley'){
   power=.46*Math.sin(Math.PI*g.flight.time/g.flight.duration);
 }else if(g.phase==='shot'&&g.flight?.finish==='dunk')power=.94-g.flight.time*3.3;
 else if(g.phase==='drop'&&g.flight?.finish==='dunk')power=.46-g.flight.time*3;
 if(power<.12)return false;
 ctx.save();
 const size=Math.min(w,h);
 for(let j=0;j<24;j++){
   const side=(j%2),t=(j*.618+g.time*(.98+j%4*.13))%1;
   const dx=side?-1:1,x=w*side,y=(j*.31607+.09)%1*h;
   const length=(.096+.1*((j*37)%17)/16)*power*(.58+.42*t);
   const sx=dx*size*length,sy=(h*.47-y)*length*1.01;
   ctx.fillStyle=j%3===0?'#152337':'#fff5db';
   ctx.globalAlpha=(.18+power*.21)*Math.sin(Math.PI*t)*power;
   ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+sx,y+sy);
   ctx.lineTo(x,y+.00245*size);ctx.closePath();ctx.fill()
 }
 ctx.restore();
 return true
}

