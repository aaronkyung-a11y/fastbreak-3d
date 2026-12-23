import {signature} from './league.js';

// Shot geometry in a moving player frame. The ball is the shared target for
// the simulation, two-bone arm constraints, replays and the shooting lab.
const sat=x=>Math.max(0,Math.min(1,x));
const smooth=x=>(x=sat(x),x*x*(3-2*x));
const mix=(a,b,t)=>a+(b-a)*t;
const PI=Math.PI;

// Stable mechanics belong to the player, not his slot. The last four
// values shape the gather and set point; even two players sharing a
// favourite finish can have different timing and shooting pockets.
// [cadence, bounce height, outside pocket, push ahead, release delay,
//  dip, elbow offset, ball depth at set, lead through gather]
const mechanics={
 alley:    [1.065,.956,-.019,.020,-.005,.061,-.028,.044,.037],
 cross:    [1.088,.923,.024,.011,-.012,.044,.016,.056,.035],
 stepback: [1.028,.981,.009,.002,-.017,.083,-.036,-.048,.048],
 pullup:   [1.052,.947,-.022,.036,-.014,.049,-.016,.034,.043],
 double:   [.996,.997,.036,.017,.012,.092,.042,.025,-.012],
 fade:     [.954,1.025,.025,-.028,.031,.008,.032,-.064,-.036],
 dunk:     [.974,1.015,.034,.028,.007,.048,.031,.027,-.021],
 twohand:  [.941,1.031,.014,-.037,.041,.009,.019,-.044,-.048]
};
const styles=new WeakMap();
// Handedness follows the athlete through trades, substitutions and replays.
const lefties=new Set(['p1','p6','s1','s5','r10','r23','r32']);
export const shootingHand=data=>lefties.has(data.id)?-1:1;
export function technique(data){
 let v=styles.get(data);
 if(v)return v;
 const kind=signature(data);
 const [rate,height,side,lead,delay,dip,elbow,set,timing]=mechanics[kind]||mechanics.double;
 const accent=Math.sin((data.no??0)*1.733+(data.pos??0)*.82);
 v={
   rate:rate+.021*accent,height:height+.008*accent,side:side+.009*accent,lead,
   delay:delay+.007*accent,dip,elbow:elbow+.013*accent,set,timing,
   shift:kind==='cross'?1.086:kind==='double'?1.043:data.pos>=3?.925:1
 };
 styles.set(data,v);
 return v
}

export function chooseForm(g,p,style,gap,range){
 if(g.training&&(g.formChoice===0||g.formChoice===1))return g.formChoice;
 // Reproducible player preferences. No random draws from the match engine.
 const big=p.data.pos>=3,fast=Math.hypot(p.vx,p.vz)>2.25;
 const strong=p.energy>42,room=gap>1.02;
 switch(style){
   case 'dunk':return +(strong&&room&&range>1.04&&(fast||p.data.inside>=80));
   case 'twohand':return +(strong&&room&&range>1.04&&p.data.height>=198);
   case 'fade':return +(big||p.data.height>=195||gap<1.31);
   case 'layup':return +(Math.abs(p.z)>.73&&p.x*(p.team?-1:1)<12.03&&range>1.15);
   case 'jumper':return +(big||gap<1.5||p.data.pos===2&&range<6.7);
   case 'pullup':return +(gap<1.42&&p.data.height>=191);
   default:return 0
 }
}

export function shotLabel(style,form){
 if(!form)return '';
 return ({jumper:'하이 릴리스',fade:'원 레그 페이드어웨이',dunk:'토마호크 덩크',
   twohand:'백 스크래처 덩크',layup:'하이 글라스 레이업'})[style]||''
}

// Each stack is [phase, right, forward, height] in units of a 2 m athlete.
// Slopes are shared across keys, with zero speed through a reversal.
const quick=[[0,.295,.43,1.01],[.34,.205,.495,1.49],[.61,.153,.438,1.913],[.78,.127,.375,2.116],[1,.116,.617,2.409]];
const high=[[0,.25,.43,1.1],[.33,.164,.466,1.526],[.56,.122,.423,1.967],[.765,.125,.249,2.237],[1,.128,.418,2.493]];
const stop=[[0,.28,.442,1.025],[.32,.205,.545,1.402],[.58,.172,.564,1.855],[.79,.136,.382,2.151],[1,.131,.584,2.438]];
const lean=[[0,.262,.49,1.178],[.39,.186,.463,1.61],[.605,.138,.369,2.024],[.78,.113,.173,2.211],[1,.11,.345,2.475]];
const crane=[[0,.251,.412,1.176],[.38,.169,.445,1.671],[.6,.117,.317,2.041],[.78,.084,.077,2.254],[1,.07,.187,2.493]];
const scoop=[[0,.31,.41,1.08],[.33,.344,.496,1.369],[.62,.429,.614,1.791],[.82,.397,.66,2.116],[1,.312,.574,2.445]];
const glass=[[0,.3,.42,1.01],[.34,.357,.5,1.46],[.62,.489,.395,1.968],[.82,.441,.332,2.282],[1,.354,.374,2.495]];
const reverse=[[0,.29,.431,1.08],[.28,.096,.5,1.352],[.465,-.287,.583,1.661],[.77,-.566,.485,2.025],[1,-.454,.418,2.414]];
const soft=[[0,.264,.442,1.155],[.4,.226,.549,1.54],[.67,.303,.497,1.973],[1,.245,.42,2.54]];
const double=[[0,.305,.477,1.012],[.274,.34,.534,2.035],[.446,.045,.51,1.375],[.579,-.104,.403,1.147],[.794,.242,.603,1.697],[1,.337,.504,2.459]];
const one=[[0,.257,.406,1.01],[.3,.331,.515,1.51],[.54,.416,.45,2.069],[.77,.312,.253,2.48],[1,.202,.41,2.361]];
const hammer=[[0,.297,.382,1.02],[.277,.42,.478,1.488],[.463,.62,.165,1.968],[.631,.523,-.331,2.314],[.76,.331,-.154,2.562],[1,.142,.381,2.384]];
const pair=[[0,.235,.425,1.09],[.31,.05,.57,1.51],[.525,.003,.485,2.017],[.755,0,.257,2.409],[1,0,.421,2.353]];
const overhead=[[0,.241,.456,1.088],[.281,.041,.592,1.55],[.474,.004,.401,2.073],[.572,0,.145,2.394],[.715,0,-.37,2.352],[.809,0,-.125,2.467],[1,0,.377,2.321]];
// Two-step gather, opposite shoulder fake, or a protected pivot hook.
// The two dips in a pump fake never return the ball to the hardwood.
const euro=[[0,.29,.41,1.17],[.203,.419,.422,1.54],[.366,.06,.498,1.69],
 [.559,-.315,.482,1.406],[.684,-.094,.481,1.214],[.804,.315,.521,1.61],[1,.355,.502,2.462]];
const pump=[[0,.298,.4,1.19],[.161,.163,.434,1.751],[.253,.113,.336,2.051],
 [.335,.106,.363,2.036],[.546,.184,.513,1.297],[.66,.221,.487,1.424],
 [.81,.151,.384,1.844],[.903,.122,.344,2.193],[1,.121,.513,2.429]];
const post=[[0,.321,.385,1.15],[.217,.317,.388,1.454],[.407,.239,.415,1.29],
 [.63,.354,.457,1.524],[.746,.498,.4,1.662],[.897,.552,.292,2.11],[1,.384,.212,2.47]];
const slope=(a,b)=>a*b<=0?0:2*a*b/(a+b);
function sample(path,j,t,ch){
 const a=path[j],b=path[j+1],prev=path[j-1],next=path[j+2],delta=b[0]-a[0];
 const u=sat((t-a[0])/delta),s=(b[ch]-a[ch])/delta;
 const m=prev?slope(s,(a[ch]-prev[ch])/(a[0]-prev[0])):s;
 const n=next?slope(s,(next[ch]-b[ch])/(next[0]-b[0])):s;
 return mix(a[ch],b[ch],u*u*(3-2*u))+delta*u*(1-u)*((1-u)*m-u*n)
}
export function ballTrack(p,w,t){
 const s=w.style,alt=!!p.shotForm,h=p.data.height/200;
 const path=s==='euro'?euro:s==='post'?post:s==='pump'?pump:
   s==='dunk'?alt?hammer:one:s==='twohand'?alt?overhead:pair:
   s==='fade'?alt?crane:lean:s==='layup'?alt?glass:scoop:
   s==='floater'?soft:s==='reverse'?reverse:s==='double'?double:
   alt?high:s==='pullup'?stop:quick;
 let u=t;
 if(s==='stepback')u=sat((w.time-.262)/(w.delay-.262));
 const jump=p.finish==='jumper',form=jump&&s!=='pump'?technique(p.data):null;
 // A quick one-motion shooter brings the ball through early. A post
 // shooter rises into a higher, longer set before extending the elbow.
 if(form)u+=form.timing*4*u*(1-u);
 let j=0;
 while(j<path.length-2&&path[j+1][0]<u)++j;
 let side=sample(path,j,u,1);
 // A retreat after a left-hand drive starts in the left pocket. Transfer
 // toward the shooting shoulder once the retreating foot is on the floor.
 const hand=p.finish==='dunk'?1:shootingHand(p.data);
 if(s==='stepback'&&p.hand!==hand)side*=2*smooth((w.time-.147)/.175)-1;
 // Close the dribble pocket on retreat. Keep the set point close to the
 // right shoulder even as the torso travels away from the basket.
 let front=sample(path,j,u,2)-(s==='stepback'?.041-.025*smooth(u):0);
 let y=sample(path,j,u,3)*h+p.jump;
 if(form){
   const sit=smooth(u/.15)*(1-smooth((u-.16)/.35));
   const load=smooth((u-.14)/.45)*(1-smooth((u-.76)/.24));
   side+=form.elbow*(.23+.77*load);
   front+=form.set*load;
   y-=form.dip*h*sit;
 }
 if(p.finish==='dunk'){
   const iron=3.315+sat((p.data.height-194)/16)*.112;
   const strike=smooth((u-(alt?.814:.743))/(alt?.186:.257));
   y=mix(y,iron,strike)
 }
 if(s==='stepback')y-=h*(-.034*(1-smooth(u/.4))+.065*smooth((u-.65)/.35));
 return [side*h*hand,front*h,y]
}

// The glass changes horizontal velocity at contact. Height remains a single
// continuous parabola, so the shot keeps descending after it hits the board.
export function bank(f,t,ball){
 const out=12.681*Math.sign(f.x),gap=Math.abs(f.x0-out),back=Math.abs(f.x-out);
 const hit=Math.min(.747,Math.max(.49,gap/(gap+back/.635)));
 const off=f.z0+(f.z-f.z0)*Math.min(.84,hit+.1);
 ball.x=t<=hit?mix(f.x0,out,t/hit):mix(out,f.x,(t-hit)/(1-hit));
 ball.z=t<=hit?mix(f.z0,off,t/hit):mix(off,f.z,(t-hit)/(1-hit))
}

