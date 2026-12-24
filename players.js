import * as T from './three.module.js';
import {makePortraits} from './detail.js';
import {shootingHand} from './shooting.js';
import {signature,teams} from './league.js';

const PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos;
const clamp = (n, a = 0, b = 1) => Math.min(b, Math.max(a,n));
const blend = (a,b,t) => a + (b-a)*t;
const vec = (x=0,y=0,z=0) => new T.Vector3(x,y,z);
// Common joint lengths in the two-metre reference frame. Use exactly the
// same attachment points for the model, contact solver and camera bounds.
export const armLength=.369, foreLength=.334, thighLength=.566;
const reachLimit=armLength+foreLength-.002;
const yAxis = vec(0,1,0);
const colors = new Map();
function color(c) {
  if (c.isColor) return c;
  if (!colors.has(c)) colors.set(c, new T.Color(c));
  return colors.get(c);
}
const skinTones = [0xffc496,0xf2a574,0xce7950,0xb56242,0x914e35,0x70392c];
const hairColors = [0x352730,0x172033,0x392825,0x261d29,0x321f21,0x271b22,0x292434,0x251a23,0x262034,0x161d2b];
const appearances={p0:1,p1:0,p2:2,p3:6,p4:4,p5:8,p6:5,p7:2,p8:9,
  s0:1,s1:4,s2:1,s3:2,s4:7,s5:8,s6:6,s7:1,s8:9,s9:2,r21:9,r24:8};

// Coverage for a close foreground player is constant across the entire
// skinned mesh. Both the ink and colour passes use the same screen pattern.
const nearFade=`
  varying float actorCoverage;
  void clipForeground() {
    if(actorCoverage<1.){
      float threshold=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
      if(actorCoverage<=threshold)discard;
    }
  }
`;
function celMaterial(ink=false) {
  return new T.ShaderMaterial({
    uniforms:{trackNear:{value:false}},
    vertexColors:true,side:ink?T.BackSide:T.FrontSide,
    vertexShader:`
      #include <common>
      #include <skinning_pars_vertex>
      attribute vec2 paint;
      uniform bool trackNear;
      varying float actorCoverage;
      varying vec3 N, V, pigment;
      varying vec3 knit;
      varying float kind;
      void main(){
        actorCoverage=trackNear?smoothstep(1.95,3.35,-modelViewMatrix[3].z-1.15*modelViewMatrix[1].z):1.;
        // Only the jersey needs a second joint, with the hem following the
        // hips and the chest following the shoulder line.
        mat4 local = getBoneMatrix(skinIndex.x);
        if(skinWeight.y>0.)local=local*skinWeight.x+getBoneMatrix(skinIndex.y)*skinWeight.y;
        mat4 joint = bindMatrixInverse * local;
        vec3 transformed = (joint * vec4(position,1.)).xyz;
        vec3 objectNormal = mat3(joint)*normal;
        vec4 mv = modelViewMatrix * vec4(transformed,1.);
        vec3 normalView=normalMatrix * objectNormal;
        N=normalView/max(length(normalView),0.00001);
        V=-mv.xyz;
        pigment=color;
        kind=paint.x;
        // Pin the knit to bind coordinates so it follows the garment through
        // shoulder rolls. Torso and thigh faces share one textile shader.
        float jersey=float(skinIndex.x==0. || skinIndex.x==20. || skinIndex.x>=24.);
        float shorts=float((skinIndex.x==2. || skinIndex.x==8.) && position.y>.182);
        knit=vec3(position.x+.19*position.z,position.y,(jersey+shorts)*float(kind<.5));
        ${ink?`
        float extent=clamp(-mv.z*.00077,.0044,.019)*paint.y;
        mv.xyz+=N*extent;
        mv.z-=.0025+extent*.3;
        `:''}
        gl_Position=projectionMatrix*mv;
      }
    `,
    fragmentShader:ink?`
      ${nearFade}
      void main(){
        clipForeground();
        gl_FragColor=vec4(.005,.004,.012,1.);
        #include <colorspace_fragment>
      }
    `:`
      ${nearFade}
      varying vec3 N,V,pigment;
      varying vec3 knit;
      varying float kind;
      void main(){
        clipForeground();
        vec3 n=normalize(N);
        vec3 eye=normalize(V);
        vec3 world=n*mat3(viewMatrix);
        float skin=1.-step(.4,abs(kind-1.));
        float hair=1.-step(.4,abs(kind-2.));
        float detail=step(2.5,kind);
        float key=dot(world,vec3(-.51,.762,.398))*.72
                 +dot(n,vec3(-.397,.267,.878))*.28;
        float blur=clamp(fwidth(key)*.55,.011,.084);
        float b1=smoothstep(-.244-blur,-.244+blur,key);
        float b2=smoothstep(.254-blur,.254+blur,key);
        float b3=smoothstep(.791-blur,.791+blur,key);
        vec3 cool=mix(vec3(.201,.254,.433),vec3(.394,.189,.297),skin);
        vec3 mid=mix(vec3(.60,.643,.802),vec3(.788,.537,.503),skin);
        vec3 light=mix(mix(cool,mid,b1),vec3(1.,.983,.947),b2);
        vec3 col=pigment*light+vec3(.002,.001,.004)*(1.-b2);
        col+=b3*mix(vec3(.042,.027,.021),vec3(.107,.072,.045),skin);
        col+=smoothstep(.92-blur,.92+blur,key)*vec3(.123,.087,.067);
        float facing=clamp(dot(n,eye),0.,1.);
        float rim=(1.-smoothstep(.141,.267,facing))*
          smoothstep(.03,.65,dot(n,vec3(.81,.55,-.08)));
        // Tight cool stadium fill on the shadow side and a hard, warm
        // edge on the key side give moving limbs a clear silhouette.
        float counter=(1.-smoothstep(.07,.245,facing))*
          smoothstep(.47,.86,dot(n,vec3(-.86,.42,-.12)));
        col+=mix(vec3(.356,.231,.155),vec3(.631,.391,.182),skin)*rim;
        col+=vec3(.119,.217,.368)*counter;
        // A narrow glint crosses the cheek and shoulder as the key light
        // passes the eye. The wider lobe reads during a quick camera pan.
        vec3 h=normalize(mat3(viewMatrix)*vec3(-.51,.762,.398)+eye);
        float gloss=dot(n,h);
        float sweat=.31*smoothstep(.896,.97,gloss)+smoothstep(.977,.999,gloss);
        col+=vec3(.151,.125,.111)*skin*sweat*b2;
        col+=hair*(vec3(.042,.056,.085)*smoothstep(.495,.565,key)*(1.-.34*b3)
          +vec3(.135,.153,.19)*(1.-smoothstep(.06,.40,facing))*smoothstep(.06,.57,n.y));
        col=mix(col, pigment*(.91+.09*b2),detail);
        // Stagger the vents, fading to solid cloth before the holes
        // become subpixel. Close-ups retain a narrower raised rib.
        vec2 thread=knit.xy*vec2(179.,217.);
        float footprint=max(fwidth(thread.x),fwidth(thread.y));
        if(knit.z>.5&&footprint<.69){
          thread.x+=.5*mod(floor(thread.y),2.);
          vec2 stitch=fract(thread)-.5;
          float hole=1.-smoothstep(.021,.074,dot(stitch,stitch));
          float ridge=1.-smoothstep(.012,.15,abs(stitch.x+.29));
          float resolve=1.-smoothstep(.24,.69,footprint);
          col*=1.+resolve*(ridge*.063-hole*.23);
        }
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }
    `
  });
}

// Shape coordinates are in the local space
// of each joint. All bind transforms are identity, with bone weights of one.
function makeRig(p, material, ink) {
  const {data, team} = p;
  // Accessories, facial profile and build travel with the player, even
  // when a drill changes his assignment or the coach plays a small lineup.
  const slot=data.pos??p.slot;
  // Roster slots and p/r IDs are reused when clubs change. Use the player's
  // original club and shirt number for both home and visiting portraits.
  const guard=data.origin===0&&data.no===7, shooter=data.origin===0&&data.no===11;
  const wing=data.origin===0&&data.no===23, forward=data.origin===0&&data.no===32;
  const center=data.origin===0&&data.no===55, portrait=guard||shooter||center;
  const skin = color(guard?0xf6b38c:shooter?0xe6a07c:wing?0xe8a377:forward?0xc78059:center?0x84422e:skinTones[data.skin] || skinTones[1]);
  const skinShade = skin.clone().multiplyScalar(.71);
  const style=wing?2:forward?6:appearances[data.id]??data.hair??0;
  const hair = color(wing?0x141825:forward?0x16141d:guard?0x171724:shooter?0x422725:center?0x21171a:data.id==='p7'||data.id==='s5'?0x59352a:data.id==='p1'?0x4e3029:
    (style===2||style===7)&&!team?0x191a25:hairColors[style]||hairColors[0]);
  const navy = 0x101d34, white = 0xfffcf4, red = 0xff351d;
  // Home identity belongs to the selected club even when a new signing
  // wears the kit. Road uniforms keep contrasting dark digits on ivory.
  const kit=team||p.showcase?data.kit:teams[0]?.kit;
  const uniform=team?white:kit||0xed202a;
  const shadow=team?0xb5bed1:color(uniform).clone().multiplyScalar(.48);
  const trim=team?navy:white;
  const panel=team?kit||navy:color(uniform).clone().multiplyScalar(.21).lerp(color(navy),.37);
  const sock = team && slot % 2 === 1 ? navy : white;
  const pos = [], index = [], rgb = [], joints = [], weights = [], paint=[];
  const bones = [];
  function joint() { const b = new T.Bone(); b.key = bones.length; bones.push(b); return b; }
  const torso = joint(), head = joint();
  // These local facial controls follow the head. Reserve their two
  // indices after the two arm and leg chains to keep every pose compatible.
  const eyes=new T.Bone(), mouth=new T.Bone();
  eyes.key=14; mouth.key=15;
  // Append small controls at the end of the rig. Existing captures and
  // wrist solvers can keep their joint numbers across different lineups.
  const pupils=new T.Bone(), brows=new T.Bone(), sweat=new T.Bone();
  const fabric=[new T.Bone(),new T.Bone()];
  pupils.key=21;brows.key=22;sweat.key=23;fabric[0].key=24;fabric[1].key=25;
  pupils.name='Gaze';brows.name='Brows';sweat.name='Sweat';
  fabric[0].name='Jersey L';fabric[1].name='Jersey R';
  // Build stays with the athlete when the starting lineup is reshuffled.
  const role=data.pos??slot;
  const build=guard?-.94:shooter?-.5:wing?-.08:forward?.78:center?1:({p0:-.94,p1:-.5,p2:.13,p3:.84,p4:1,p5:-.72,p6:-.2,p7:.35,p8:.59,
    s0:-.67,s1:.32,s2:.23,s3:1,s4:.53,s5:-1,s6:-.17,s7:.05,s8:.22,s9:.79})[data.id]
    ??clamp((role-2)*.39+.18*sin((data.no||0)*3.37),-1,1);
  const broad=build>.38;
  const clubAccent=team||p.showcase?data.accent||({1:0x39b7ff,2:0xffcc37,3:0xab98ff}[data.id?.[1]]||red):teams[0]?.color||red;
  const headband=wing||!forward&&!portrait&&(data.id==='s2'||data.id==='p2'||(team && (slot===0||slot===3)));
  const phase=((data.no||1)*.477+slot*.611)%3.71;
  function expression(action,time,effort,contact,breath,shout){
    const drive=action==='shoot'||action==='block';
    const cycle=(time+phase)%(3.84+phase*.32);
    const blink=drive?0:clamp(1-Math.abs(cycle-.151)*13);
    const focus=portrait?(guard?.94:shooter?.88:.98)+.09*shout-.065*Number(drive):1;
    const lid=(action==='defend'?.83:.97)*(1-.88*blink)*(1-.36*contact+.085*effort)*focus;
    eyes.scale.y=lid; eyes.position.y=-.012*headY*(1-lid);
    const exhale=sin(time*(4.47+phase*.116)+phase);
    brows.position.y=(.002*exhale*breath-.0045*contact-.0028*effort+.004*shout)*headY;
    // Keep the bead just beneath the skin when the player is fresh.
    const wet=smooth((breath+.22*effort+.12*contact-.07)/.32);
    const drip=(time*.43+phase)%1;
    sweat.position.y=headY*(.005-.013*smooth(drip));
    sweat.position.x=.0017*headY*sin(time*2.12+phase);
    sweat.position.z=-.016*(1-wet*smooth(drip/.11)*smooth((1-drip)/.12));
    const open=drive?.22+effort*.33:action==='pass'?.2:action==='run'?.11:.015;
    const gap=.161+open+.53*shout+(.022+.148*breath)*exhale+.218*breath;
    mouth.scale.y=gap;mouth.scale.x=.85+.076*contact+.05*effort;
    mouth.position.y=-.079*headY*(1-gap);
    if(portrait){
      brows.rotation.z=(guard?.034:shooter?-.012:0)*(1-contact);
      brows.position.y+=headY*(.0009*blink-.0017*Number(drive));
      mouth.rotation.z=(guard?.029:shooter?-.014:0)*(1-shout);
      mouth.position.z=-.002*headY*(1-gap);
      mouth.scale.x=.96+.034*contact;
      mouth.scale.y=gap+.016;
    }
  }
  function vert(b, c, x,y,z, contour=0) {
    const v = color(c);
    pos.push(x,y,z);
    joints.push(b.key,0,0,0);
    weights.push(1,0,0,0);
    paint.push(c===skin?1:c===hair?2:contour===0?3:0,contour);
    rgb.push(v.r,v.g,v.b);
  }
  // Build a surface from elliptical cross-sections. Each row is
  // [height, half-width, half-depth, forward-offset, lateral-offset].
  function loft(b, c, rows, n=12, from=0, to=TAU, outset=0, transform=null) {
    const full = to-from > TAU-.0001, count = full ? n : n+1;
    let start = pos.length/3;
    for (let k=0;k<rows.length;k++) {
      const [y,w,d,z=0,x=0] = rows[k];
      for(let i=0;i<count;i++) {
        const a = from + (to-from)*i/n;
        const v = vec(x+(w+outset)*sin(a), y, z+(d+outset)*cos(a));
        if(transform) transform(v,a,k);
        const outline=full&&Math.abs(rows[0][0]-rows[rows.length-1][0])>.052;
        vert(b,c,v.x,v.y,v.z,outline?(b===head?.77:b===torso?1.12:1):0);
      }
      if(k>0) {
        for(let i=0;i<n;i++) {
          let a = start+i, j = start+(i+1)%count;
          index.push(a,j,j+count,a,j+count,a+count);
        }
        start += count;
      }
    }
  }
  function oval(b,c,x,y,z,w,h,d,segments=8,levels=5) {
    const rows = [];
    for(let i=0;i<=levels;i++) {
      const angle = PI*(i/levels-.5);
      rows.push([y+h*sin(angle),w*cos(angle),d*cos(angle),z,x]);
    }
    loft(b,c,rows,segments);
  }
  function quad(b,c,a,d,e,f,reverse=false) {
    const i=pos.length/3;
    for (const v of [a,d,e,f]) vert(b,c,...v);
    if(reverse) index.push(i+2,i+1,i,i+3,i+2,i);
    else index.push(i,i+1,i+2,i,i+2,i+3);
  }
  // Project flat ink details onto the curved jersey, face or shorts.
  function surface(rows,x,y,f=1,bias=.004) {
    let i=1;
    while(i<rows.length-1&&rows[i][0]<y)i++;
    const a=rows[i-1], b=rows[i], t=clamp((y-a[0])/(b[0]-a[0]));
    const w=blend(a[1],b[1],t), d=blend(a[2],b[2],t);
    return [f*x,y,blend(a[3]||0,b[3]||0,t)+f*(d*Math.sqrt(Math.max(0,1-x*x/(w*w)))+bias)];
  }
  function stamp(b,rows,c,points,s=1,bias=.004,f=1) {
    const i=pos.length/3;
    for(const [x,y] of points) vert(b,c,...surface(rows,s*x,y,f,bias));
    for(let j=2;j<points.length;j++){
      const x=points[j-1][0]-points[0][0], y=points[j-1][1]-points[0][1];
      if(s*(x*(points[j][1]-points[0][1])-y*(points[j][0]-points[0][0]))>=0)index.push(i,i+j-1,i+j);
      else index.push(i,i+j,i+j-1);
    }
  }
  // Jersey and shoulder openings
  const shirt = [[.02,.195,.135,-.006],[.093,.19,.128],[.125,.197,.134],
    [.20,.187,.132,-.008],[.275,.207,.135],[.405,.237,.151,.01],
    [.47,.244,.158,.009],[.55,.239,.13],[.597,.219,.11,-.004],[.639,.133,.085,-.004],[.634,.062,.063]];
  function tankCut(v,a){
    const front=Math.max(0,cos(a));
    v.y-=clamp((v.y-.50)/.14)*Math.pow(front,3)*.077;
  }
  // Extra horizontal rings in the loose part of the vest. Use the same
  // cut for every row so the side piping follows the changing silhouette.
  const weave=[];
  for(let k=0;k<shirt.length;k++){
    const a=shirt[k],b=shirt[k+1];
    weave.push(a);
    if(k>=2&&k<=4)for(let j=1;j<=3;j++)
      weave.push([0,1,2,3].map(i=>blend(a[i]||0,b[i]||0,j*.25)));
  }
  loft(torso,uniform,weave,24,0,TAU,0,tankCut);
  loft(torso,shadow,[[.115,.195,.134],[.129,.198,.135],[.138,.197,.134]],20);
  const crease=team?0xabb5cb:color(uniform).clone().multiplyScalar(.59);
  const shine=team?0xfffdf4:color(uniform).clone().lerp(color(clubAccent),.48).lerp(color(white),.074);
  for(let s of [-1,1]) {
    let center = s*PI/2;
    function flare(v,a){
      const turn=.13*(1-smooth((v.y-.125)/.16))+.24*smooth((v.y-.27)/.18);
      v.z+=cos(a)*.047*turn;
      v.x+=s*clamp((v.y-.23)*.11)*Math.max(0,.69-v.y);
    }
    loft(torso,panel,shirt.slice(0,8),5,center-.38,center+.38,.0025,flare);
    loft(torso,team?clubAccent:navy,shirt.slice(0,8),2,center-.145,center+.145,.0044,flare);
    for(const d of [-1,1])loft(torso,trim,shirt.slice(0,8),1,center+d*.265-.041,center+d*.265+.041,.0057,flare);
    // Narrow armhole binding follows a curved cut from the chest to the back.
    for(const f of [-1,1]){
      const t=[.17,.4,.61,.687], run=shirt.slice(5,9);
      for(const [offset,pigment] of [[.04,trim],[.124,team?clubAccent:panel],[.198,trim]]){
        loft(torso,pigment,run,1,0,1,0,(v,a,k)=>{
          const turn=t[k]+offset+a*(offset===.04?.082:.055);
          const row=run[k];
          v.x=s*(row[1]+.006)*cos(turn);
          v.z=(row[3]||0)+f*(row[2]+.005)*sin(turn);
          tankCut(v,turn-PI*.5+(f<0?PI:0));
        });
        // Reverse half the trim pieces so every outer face points outward.
        if(s*f>0)for(let k=index.length-18;k<index.length;k+=3){
          const q=index[k];index[k]=index[k+1];index[k+1]=q;
        }
      }
    }
    for(const f of [-1,1]) {
      // Slanted panels run from the arm opening to the flank.
      stamp(torso,shirt,panel,[[.161,.238],[.207,.409],[.207,.361],[.182,.258]],s,.008,f);
      stamp(torso,shirt,team?clubAccent:trim,[[.155,.225],[.195,.383],[.19,.333]],s,.009,f);
      stamp(torso,shirt,crease,[[.087,.273],[.169,.348],[.149,.307]],s,.007,f);
      stamp(torso,shirt,shine,[[.099,.263],[.143,.289],[.157,.309]],s,.008,f);
      stamp(torso,shirt,crease,[[.018,.199],[.116,.209],[.153,.22],[.105,.195]],s,.007,f);
      stamp(torso,shirt,shine,[[.05,.182],[.149,.2],[.098,.18]],s,.007,f);
      stamp(torso,shirt,crease,[[.109,.212],[.153,.272],[.180,.329],[.164,.254],[.148,.237]],s,.006,f);
      stamp(torso,shirt,crease,[[.143,.318],[.19,.408],[.168,.339]],s,.006,f);
      stamp(torso,shirt,crease,[[.035,.152],[.109,.185],[.153,.188],[.085,.159]],s,.006,f);
      stamp(torso,shirt,shine,[[.114,.503],[.166,.527],[.198,.568],[.16,.54]],s,.006,f);
      stamp(torso,shirt,shine,[[.139,.228],[.171,.265],[.159,.238]],s,.006,f);
    }
  }
  // Tapered knit chevrons carry each club colour onto the chest and back.
  for(const f of [-1,1])for(const side of [-1,1]){
    const piping=team?clubAccent:color(clubAccent).clone().lerp(color(white),.21);
    stamp(torso,shirt,shadow,[[.083,.422],[.163,.439],[.194,.473],[.161,.422]],side,.005,f);
    stamp(torso,shirt,piping,[[.13,.428],[.169,.441],[.184,.467]],side,.009,f);
    stamp(torso,shirt,panel,[[.116,.213],[.167,.351],[.147,.247]],side,.006,f);
    stamp(torso,shirt,piping,[[.108,.208],[.14,.282],[.13,.224]],side,.008,f);
  }
  // V-neck and inset ribbing
  const neck=[[.547,.083,.095,.014],[.60,.104,.094,.016],[.644,.123,.095,.002],
    [.681,.082,.079,.011],[.728,.069,.073,.019],[.792,.074,.075,.025]];
  loft(torso,skin,neck,16);
  const tendon=skin.clone().multiplyScalar(.58);
  for(const side of [-1,1]) {
    stamp(torso,neck,tendon,[[.069,.729],[.055,.663],[.014,.599],[.044,.658]],side,.004);
    stamp(torso,neck,skinShade,[[.022,.651],[.061,.718],[.039,.656]],side,.004);
  }
  stamp(torso,neck,tendon,[[-.055,.703],[.057,.718],[.023,.653],[.003,.63],[-.017,.645]],1,.006);
  stamp(torso,neck,skinShade,[[-.046,.633],[.014,.607],[-.018,.607]],1,.007);
  stamp(torso,neck,skin.clone().lerp(color(0xffe9cb),.32),[[.056,.65],[.092,.646],[.027,.604]],-1,.007);
  function neckline(v,a,k){
    v.y -= Math.pow(Math.max(0,cos(a)),3)*.076*(1-k*.13);
    v.z += cos(a)*.024;
  }
  loft(torso,trim,[[.619,.134,.116],[.65,.127,.106]],24,0,TAU,0,neckline);
  loft(torso,skin,[[.647,.127,.104],[.666,.084,.081]],24,0,TAU,0,neckline);
  for(const s of [-1,1]) {

    stamp(torso,shirt,shadow,[[.12,.559],[.095,.527],[.114,.535]],s,.005);
  }
  // Embroidered wing on the left chest, and inset seams on the ribbing.
  stamp(torso,shirt,trim,[[.115,.533],[.175,.545],[.155,.528],[.13,.526]],1,.006);
  stamp(torso,shirt,trim,[[.129,.523],[.151,.525],[.135,.507]],1,.006);
  loft(torso,team?clubAccent:navy,[[.632,.137,.112],[.636,.136,.111]],24,0,TAU,.002,
    (v,a)=>{v.y-=.074*Math.max(0,cos(a))**3;v.z+=.027*cos(a)});
  // League shield stitched opposite the embroidered wing.
  stamp(torso,shirt,navy,[[.113,.516],[.116,.548],[.141,.541],[.14,.514],[.127,.505]],-1,.007);
  stamp(torso,shirt,white,[[.117,.521],[.119,.545],[.128,.54],[.124,.513]],-1,.008);
  stamp(torso,shirt,red,[[.127,.516],[.131,.54],[.138,.536],[.136,.516]],-1,.009);
  // Bevelled varsity wordmarks. Each stroke is listed as two endpoints.
  const varsity={
    S:['5828','2817','1716','1615','1554','5452','5241','4111'],
    E:['1811','1858','1444','1151'],O:['1712','1221','2141','4152','5257','5748','4828','2817'],
    U:['1812','1221','2141','4152','5258'],L:['1811','1151'],B:['1811','1858','5851','1454','1151'],
    A:['1116','1728','2848','4857','5651','1454'],N:['1118','1851','5158'],I:['1858','3831','1151'],
    C:['2817','1712','1221','2151','2858'],H:['1811','1454','5851'],D:['1811','1848','4857','5752','5241','1141'],
    K:['1811','1458','1451'],M:['1118','1834','3458','5851'],P:['1118','1848','4857','5755','5544','4414'],
    R:['1118','1848','4857','5755','5544','4414','3451'],T:['1858','3831'],Y:['1835','5835','3531'],
    J:['1858','5852','5241','4121','2112','1213'],W:['1811','1135','3551','5158'],F:['1811','1858','1444'],
    G:['2817','1712','1221','2151','2858','5154','5434']
  };
  // A sewn double layer, cut from a 10 x 16 varsity block. Counters are
  // independent paths. Project each horizontal band onto the jersey instead
  // of stretching one flat face through the chest and shoulder blades.
  const numerals=[
    ['2 0 8 0 10 2 10 14 8 16 2 16 0 14 0 2','3 3 3 13 7 13 7 3'],
    ['0 3 4 0 7 0 7 13 10 13 10 16 0 16 0 13 4 13 4 4 0 6'],
    ['0 5 0 2 2 0 8 0 10 2 10 7 3 12 3 13 10 13 10 16 0 16 0 10 7 5 7 3 3 3 3 5'],
    ['0 0 10 0 10 6 8 8 10 10 10 14 8 16 2 16 0 14 0 11 3 11 3 13 7 13 7 10 3 10 3 7 7 5 7 3 0 3'],
    ['0 0 3 0 3 8 6 8 6 0 9 0 9 8 10 8 10 11 9 11 9 16 6 16 6 11 0 11'],
    ['0 0 10 0 10 3 3 3 3 6 8 6 10 8 10 14 8 16 2 16 0 14 0 11 3 11 3 13 7 13 7 9 0 9'],
    ['0 2 2 0 10 0 10 3 3 3 3 6 8 6 10 8 10 14 8 16 2 16 0 14','3 9 3 13 7 13 7 9'],
    ['0 0 10 0 10 4 5 16 1.5 16 7 3 3 3 3 5 0 5'],
    ['0 2 2 0 8 0 10 2 10 6.5 8.5 8 10 9.5 10 14 8 16 2 16 0 14 0 9.5 1.5 8 0 6.5','3 3 3 6.5 7 6.5 7 3','3 9.5 3 13 7 13 7 9.5'],
    ['0 2 2 0 8 0 10 2 10 14 8 16 0 16 0 13 7 13 7 10 2 10 0 8','3 3 3 7 7 7 7 3']
  ];
  const numbers=String(data.no??slot+1).slice(-2);
  const keyline=team?clubAccent:0x121126;
  function numeral(front,x,y,unit,value){
    const loops=numerals[value].map(path=>{
      const a=path.split(' ').map(Number),out=[];
      for(let i=0;i<a.length;i+=2)out.push([a[i],a[i+1]]);
      return out
    });
    const project=([u,v])=>[x+(u-.038*(v-8))*unit,y+(16-v)*unit];
    // The dark backing follows each mitred corner, including open counters.
    for(const loop of loops){
      const edge=loop.map(([u,v],i)=>{
        const [x,y]=loop[(i+1)%loop.length];
        const n=1/Math.hypot(x-u,y-v);
        return [(y-v)*n,(u-x)*n];
      });
      const expanded=loop.map(([x,y],i)=>{
        const [a,b]=edge[i],[c,d]=edge[(i+edge.length-1)%edge.length];
        const m=.59/Math.max(.53,1+a*c+b*d);
        return [x+(a+c)*m,y+(b+d)*m];
      });
      for(let i=0;i<loop.length;i++){
        const j=(i+1)%loop.length;
        stamp(torso,shirt,keyline,[loop[i],loop[j],expanded[j],expanded[i]].map(project),1,.012,front);
      }
    }
    const lines=[...new Set(loops.flat().map(q=>q[1]).concat([4,8,12]))].sort((a,b)=>a-b);
    for(let i=1;i<lines.length;i++){
      const a=lines[i-1],b=lines[i],mid=.5*(a+b),edges=[];
      for(const loop of loops)for(let j=0;j<loop.length;j++){
        const [x,y]=loop[j],[u,v]=loop[(j+1)%loop.length];
        if((y>mid)===(v>mid))continue;
        const slope=(u-x)/(v-y);
        edges.push([x+(a-y)*slope,x+(b-y)*slope]);
      }
      edges.sort((p,q)=>p[0]+p[1]-q[0]-q[1]);
      for(let k=0;k<edges.length;k+=2){
        const [l0,l1]=edges[k],[r0,r1]=edges[k+1];
        // A narrow seam allowance covers T junctions in the warped bands.
        stamp(torso,shirt,trim,[[l0,a-.058],[l1,b+.058],[r1,b+.058],[r0,a-.058]].map(project),1,.013,front);
      }
    }
  }
  for(const f of [1,-1]) {
    const unit=f===1?.01035:.0124,y=f===1?.232:.216;
    for(let j=0;j<numbers.length;j++)numeral(f,((j-(numbers.length-1)*.5)*12.2-5)*unit,y,unit,+numbers[j]);
    const word=team||p.showcase?data.city||({1:'BUSAN',2:'INCHEON',3:'DAEGU'}[data.id?.[1]]||'AWAY'):teams[0]?.city||'SEOUL';
    const surname=data.surname||{
      p0:'KANG',p1:'HAN',p2:'YOON',p3:'KIM',p4:'CARTER',p5:'LEE',p6:'JO',p7:'SHIN',p8:'BAEK',
      s0:'JANG',s1:'REED',s2:'LEE',s3:'MOON',s4:'COLE',s5:'HONG',s6:'NO',s7:'OH',s8:'GO',s9:'LEE',
      r10:'SEO',r11:'JUNG',r12:'PARK',r13:'ALLEN',r14:'CHOI',r20:'JUNG',r21:'SONG',r22:'BELL',r23:'LEE',r24:'SON',
      r30:'YOON',r31:'MA',r32:'KIM',r33:'KANG',r34:'KING'
    }[data.id]||word;
    const label=f>0?word:surname;
    const size=Math.min(f>0?.0077:.0067,.305/(7.6*label.length-1.6));
    for(let j=0;j<label.length;j++){
      const arc=.015*(1-((2*j+1-label.length)/label.length)**2);
      const x=(7.6*(j-(label.length-1)*.5)-3)*size,y=(f>0?.418:.436)+arc;
      for(const stroke of varsity[label[j]]||varsity.I){
        const [a,b,c,d]=Array.from(stroke,Number);
        const theta=Math.atan2(d-b,c-a),u=cos(theta),v=sin(theta),r=f>0?.91:.835;
        const coords=[[-.48,-r],[.48,-r],[r,-.48],[r,.48],[.48,r],[-.48,r],[-r,.48],[-r,-.48]];
        const points=coords.map(([m,n],i)=>{
          const x0=i>0&&i<5?c:a,y0=i>0&&i<5?d:b;
          const yy=y+(y0+u*n+v*m)*size*1.087;
          return [x+(x0+u*m-v*n)*size+.073*(yy-.45),yy];
        });
        stamp(torso,shirt,trim,points,1,.009,f);
      }
    }
  }
  // A different jaw, cheek and eye profile for each position. Layered
  // pigments and catchlights remain visible on the software depth pass.
  const character=sin((data.no+2)*1.63+3*style);
  const innerEar=skin.clone().multiplyScalar(.49);
  const lowlight=skin.clone().multiply(color(0xe7b099));
  const sheen=skin.clone().lerp(color(0xffe8cd),data.skin>3?.225:.418);
  const catchLight=skin.clone().lerp(color(0xfff8e4),.64);

  // Sculpt the Seoul starters in the same local frame as the stock heads.
  // No extra meshes or animation tracks. All points deform in the original
  // eye, iris, brow, lip and perspiration groups, including in replays.
  function portraitHead(){
    const ink=0x190f19, lash=0x130f19, iris=center?0x734b3d:shooter?0x995637:0x534259;
    const umber=skin.clone().multiply(color(0xe0a78d)), plane=skin.clone().multiply(color(0xf0c4ae));
    const bone=skin.clone().lerp(color(0xffe1c0),center?.16:.35);
    const lip=skin.clone().multiply(color(0xd58d8d)), edge=skin.clone().multiplyScalar(.34);
    const cheek=guard?.112:shooter?.119:.122, jaw=guard?.089:shooter?.096:.097;
    const chin=guard?.037:shooter?.042:.047;
    const face=[[-.148,0,0,.076],[-.144,chin,.04,.069],[-.133,chin+.017,.065,.05],
      [-.109,jaw-.012,.084,.033],[-.092,jaw,.093,.023],[-.077,jaw+.007,.099,.019],
      [-.045,cheek-.003,.108,.011],[-.029,cheek,.112,.006],[-.009,cheek-.002,.108,.004],
      [.016,cheek-.001,.116,.001],[.057,cheek,.117,-.005],[.096,.103,.109,-.012],
      [.131,.08,.089,-.016],[.15,.039,.048,-.015],[.156,0,0,-.013]];
    loft(head,skin,face,28);
    // Split long strokes into projected segments so they stay flush in
    // profile and don't disappear as the face curves away from the light.
    function stroke(b,c,points,s,depth){
      for(let i=1;i<points.length;i++){
        const [x,y,h]=points[i-1], [u,v,k]=points[i];
        stamp(b,face,c,[[x,y],[x,y+h],[u,v+k],[u,v]],s,depth);
      }
    }
    for(const s of [-1,1]){
      const ear=cheek-.001;
      loft(head,skin,[[-.061,.005,.006,-.004,s*ear],[-.055,.014,.013,-.005,s*ear],
        [-.037,.021,.019,-.014,s*(ear+.004)],[-.009,.019,.021,-.015,s*(ear+.01)],
        [.002,.012,.015,-.013,s*(ear+.008)],[.004,0,0,-.012,s*ear]],9);
      oval(head,innerEar,s*(ear+.009),-.024,-.001,.013,.022,.011,7,4);
      oval(head,skin,s*(ear+.005),-.031,.006,.009,.009,.009,6,3);
      oval(head,bone,s*(ear+.014),-.011,.006,.004,.009,.004,5,2);
      // Temple, brow saddle, socket and planes around the zygomatic arch.
      const mark=(c,pts,bias=.0025)=>stamp(head,face,c,pts,s,bias);
      const lift=guard?(s<0?.0025:0):shooter?.001:.002;
      mark(plane,[[.014,.012],[.045,.03],[.081,.033],[.094,.019],[.081,-.009],[.038,-.018]],.004);
      stroke(head,umber,[[.01,.004,.006],[.032,-.009,.025],[.058,-.017,.038],[.083,-.009,.032],[.092,.01,.003]],s,.003);
      stroke(head,innerEar,[[.016,.001,.001],[.04,.002,.011],[.068,.008,.009],[.086,.011,0]],s,.004);
      mark(bone,[[.015,.024],[.033,.039],[.049,.043],[.027,.032]]);
      mark(umber,[[.017,.015],[.004,.034],[.009,.015],[.017,.007]],.004);
      mark(edge,[[.012,.009],[.006,.025],[.007,.016]],.004);
      // A controlled asymmetry in Kang's leading eyebrow, a long high
      // taper for Han, and a fuller low ridge for Carter.
      const arch=shooter?.029:.026, thick=center?.014:.011;
      stroke(brows,lash,[[.009,.012,.001],[.016,.006,thick],[.036,.013+lift,thick+.002],
        [.062,arch+lift-.008,thick],[.077,arch+lift-.006,.007],[.094,.016+lift,0]],s,.006);
      mark(edge,[[.022,-.002],[.046,.008],[.071,.011],[.041,.004]],.005);
      const slant=shooter?.004:guard?.001:-.001;
      const eye=(c,pts,d)=>stamp(eyes,face,c,pts,s,d);
      eye(lash,[[.016,-.012],[.035,.002],[.057,.006+slant],[.085,.007+slant],[.072,-.008],
        [.057,-.019],[.039,-.022],[.025,-.019]],.006);
      eye(0xf7e1d9,[[.02,-.013],[.035,-.005],[.057,-.001+slant],[.071,.0005+slant],
        [.065,-.01],[.054,-.017],[.038,-.019],[.028,-.017]],.008);
      eye(0xb5a1a0,[[.025,-.01],[.036,-.004],[.059,-.001+slant],[.067,.001+slant],
        [.057,-.005+slant],[.037,-.008]],.009);
      eye(lash,[[.052,.005+slant],[.091,.009+slant],[.068,-.002]],.008);
      const gaze=(c,pts,d)=>stamp(pupils,face,c,pts,s,d);
      gaze(lash,[[.033,-.004],[.051,-.001],[.055,-.007],[.053,-.014],
        [.047,-.019],[.039,-.019],[.033,-.014],[.031,-.009]],.01);
      gaze(iris,[[.034,-.011],[.051,-.009],[.05,-.015],[.044,-.018],[.038,-.016]],.011);
      gaze(0x0e0c14,[[.036,-.005],[.049,-.004],[.048,-.012],[.042,-.015],[.037,-.013]],.0118);
      gaze(0xfffbec,[[.033,-.005],[.0375,-.004],[.037,-.008],[.034,-.008]],.0125);
      gaze(0xffdfb5,[[.047,-.014],[.052,-.012],[.049,-.016]],.0126);
      eye(lash,[[.034,-.019],[.051,-.022],[.067,-.014],[.056,-.022]],.007);
      stroke(head,umber,[[.023,-.024,.004],[.04,-.031,.007],[.062,-.026,.007],[.079,-.013,0]],s,.0035);
      mark(edge,[[.047,-.029],[.063,-.025],[.077,-.017],[.063,-.023]],.005);
      mark(bone,[[.067,-.034],[.085,-.025],[.093,-.03],[.083,-.037]],.004);
      mark(plane,[[.076,-.045],[.096,-.036],[.097,-.047],[.089,-.057]],.003);
      for(let j=0;j<3;j++)mark(umber,[[.076+.005*j,-.047-.002*j],[.08+.005*j,-.043-.002*j],
        [.078+.005*j,-.05-.002*j]],.0045);
      const drop=s===1?.093:.067,bead=s>0?.009:-.055;
      stamp(sweat,face,innerEar,[[drop,bead+.009],[drop+.004,bead-.011],[drop,bead-.019],[drop-.004,bead-.013]],s,.005);
      stamp(sweat,face,0xffebce,[[drop,bead+.005],[drop+.002,bead-.011],[drop-.001,bead-.016],[drop-.002,bead-.011]],s,.006);
    }
    const wide=center?.021:shooter?.016:.015;
    loft(head,skin,[[-.061,.005,.007,.116],[-.055,wide,.011,.122],[-.047,wide,.016,.127],
      [-.04,.012,.016,.128],[-.011,.009,.013,.112],[.016,.006,.007,.111]],10);
    for(const s of [-1,1]){
      oval(head,skin,s*wide*.83,-.052,.121,.007,.006,.007,6,3);
      oval(head,edge,s*wide*.78,-.055,.128,wide*.36,.0022,.003,6,3);
    }
    stamp(head,face,bone,[[-.005,-.041],[-.004,-.031],[.002,-.043],[-.004,-.043]],1,.027);
    // The dark lip seam and teeth scale around the same pivot. Keep
    // highlights below it so the mouth still reads when barely open.
    const corner=guard?-.076:-.081;
    stroke(mouth,0x391725,[[-.039,-.082,.001],[-.027,-.09,.016],[-.011,-.093,.024],
      [.012,-.094,.024],[.027,-.09,.016],[.039,corner,.001]],1,.005);
    stamp(mouth,face,0xedcab5,[[-.026,-.078],[-.012,-.072],[.01,-.073],[.027,-.078],[.003,-.077]],1,.0075);
    stamp(mouth,face,0xaf5657,[[-.02,-.089],[-.008,-.086],[.009,-.086],[.02,-.09],[.003,-.092]],1,.0075);
    stamp(head,face,lip,[[-.026,-.084],[.028,-.084],[.013,-.092],[-.011,-.092]],1,.0023);
    stamp(head,face,bone,[[-.016,-.086],[.01,-.087],[.003,-.089],[-.012,-.088]],1,.003);
    stamp(head,face,innerEar,[[-.021,-.097],[.021,-.096],[.009,-.102],[-.009,-.102]],1,.004);
    stamp(head,face,ink,[[-.016,-.097],[.016,-.096],[.009,-.099]],1,.005);
    // Sampling the same cross sections as the skin keeps the beard and
    // the hairline attached around both temples, even at a grazing angle.
    function contour(v,a,y,pad){
      let j=1;
      while(j<face.length-1&&face[j][0]<y)j++;
      const [ay,ax,az,ac]=face[j-1],[by,bx,bz,bc]=face[j],t=clamp((y-ay)/(by-ay));
      v.set((blend(ax,bx,t)+pad)*sin(a),y,blend(ac,bc,t)+(blend(az,bz,t)+pad)*cos(a));
    }
    if(center){
      loft(head,hair,face.slice(0,9),28,0,TAU,0,(v,a,k)=>{
        const side=smooth((Math.abs(sin(a))-.3)/.7), front=Math.max(0,cos(a));
        const trim=-.113+side*.091-.028*Math.max(0,-cos(a))-.002*sin(11*a)*front;
        contour(v,a,Math.min(face[k][0],trim),k===0?0:.0038);
        v.y-=.0016;
      });
      for(const s of [-1,1]){
        stroke(head,ink,[[.001,-.07,.006],[.012,-.069,.008],[.025,-.072,.008],
          [.04,-.081,.01],[.047,-.096,.013],[.05,-.112,.01],[.056,-.113,0]],s,.005);
        for(let j=0;j<17;j++){
          const x=.0034*j+.003, y=-.11+Math.pow(x/.06,3)*.021+.003*cos(1.71*j);
          stamp(head,face,j%3?ink:edge,[[x,y],[x+.003,y-.005],[x-.002,y-.011]],s,.006);
        }
      }
    }
    const cap=[[.083,.119,.115],[.095,.119,.122],[.102,.119,.121],[.116,.116,.116],[.126,.105,.11],
      [.15,.079,.092,-.013],[.167,.04,.054,-.013],[.171,0,0,-.012]];
    loft(head,hair,cap,36,0,TAU,0,(v,a,k)=>{
      if(k<5){
        const f=cos(a);
        const base=.004+.082*smooth((f-.39)/.34)-.096*smooth(-f)+.003*sin(7*a);
        contour(v,a,blend(base,.13,k*.23),k===0?.005:.011);
      }
    });
    if(center){
      // A staggered, corrugated surface reads as a continuous tight
      // crop. The smaller ripples break up the rim on the stadium side.
      const crown=[[.086,.116,.118],[.102,.121,.12],[.124,.118,.118],
        [.145,.108,.111],[.16,.083,.087],[.173,.05,.054],[.178,0,0]];
      const rings=[];
      for(let i=1;i<crown.length;i++)for(let j=0;j<2;j++)
        rings.push(crown[i-1].map((u,k)=>blend(u,crown[i][k],j/2)));
      rings.push(crown.at(-1));
      loft(head,hair,rings,34,0,TAU,0,(v,a,k)=>{
        const f=cos(a), taper=(1-k/12)**2, peak=k===12;
        const ripple=.004*cos(15*a+sin(k))*(k%2?1:-1)+.003*cos(9*a-2.6*k)+.0026*sin(7*a-1.7*k);
        if(!peak){
          v.y+=ripple*(1-.8*taper)-taper*(.043*smooth((.87-f)/.84)+.043*smooth(-f));
          v.x+=sin(a)*ripple;
          v.z+=cos(a)*ripple;
        }
        v.z-=.009;
      });
      // Only the outward caps of the curls are visible. Orient a fan
      // along each local normal and bury its rim in the layer beneath.
      for(const [row,n] of [21,18,13,8].entries())for(let i=0;i<n;i++){
        const a=TAU*(i+.45*row)/n, f=cos(a), r=sin(a), radius=[.118,.112,.089,.047][row];
        const y=[.101,.129,.154,.168][row]-.022*(1-f)*(1-row/3)+.004*sin(7.8*a+row);
        const size=.017+.003*sin(4.7*i+row), tilt=.12+row*.35;
        const first=pos.length/3;
        for(let j=0;j<=6;j++){
          const turn=j*TAU/6+i, depth=j===0?.014:-.004;
          const dx=j===0?0:size*sin(turn), dy=j===0?0:size*cos(turn);
          const width=radius+depth*cos(tilt)-dy*sin(tilt);
          vert(head,hair,r*width+f*dx,y+depth*sin(tilt)+dy*cos(tilt),f*width-r*dx-.01,.06);
          if(j>0)index.push(first,first+1+j%6,first+j);
        }
      }
    }else portraitLocks();
  }
  function portraitLocks(){
    // Hand-placed tapered sections, from the falling ends back into
    // the crown. Each glint follows the exact arc of its parent strand.
    const mid=guard?0x383547:0x603a34,glow=guard?0x726d81:0xa67154;
    function lock(s,points,shine=false){
      const rows=points.map(([x,y,z,r])=>[y*.001,r*.001,r*.00088,z*.001,s*x*.001]);
      loft(head,hair,rows,shine?7:5);
      if(!shine)return;
      const point=(i,t)=>{
        const [y,w,d,z,x]=rows[i];
        return [x+w*t,y,z+d*(1-.4*Math.abs(t))+.0015];
      };
      for(let j=1;j<rows.length-1;j++){
        const t=j/(rows.length-1);
        quad(head,j===2?glow:mid,point(j,.1),point(j,.25+t*.15),
          point(j+1,.25+t*.15),point(j+1,.1));
      }
    }
    for(const s of [-1,1]){
      // Layered temples and swept nape sit behind the ears.
      lock(s,[[112,-26,28,0],[113,14,35,8],[112,57,42,12],[98,103,45,15],[72,148,22,12]]);
      for(let j=0;j<5;j++){
        const a=1.47+.375*j, x=sin(a),z=cos(a);
        lock(s,[[111*x,-8+84*z,119*z-12,0],[114*x,29+73*z,112*z-9,13],
          [114*x,67+37*z,116*z-9,22],[98*x,111+17*z,104*z-12,28],
          [63*x,150,76*z-14,28],[30*x,164,35*z-12,16]]);
      }
      if(shooter){
        lock(s,[[120,21,65,0],[107,53,86,16],[93,91,85,26],[71,135,74,32],[51,162,47,26],[30,177,19,21],[12,181,-9,8],[0,174,-14,0]],true);
        lock(s,[[108,3,67,0],[95,32,78,11],[81,72,93,22],[67,116,98,27],[42,155,84,31],[27,174,55,23],[6,165,28,4]],true);
        lock(s,[[82,14,102,0],[66,41,114,9],[59,78,121,18],[55,111,114,23],[36,143,103,29],[21,155,86,23],[7,149,71,12],[-3,127,68,0]],true);
        lock(s,[[31,22+6*s,123,0],[43,46,132,7],[48,78,129,12],[42,110,124,15],[24,128,109,18],[11,128,101,13],[2,118,97,10],[0,87,102,0]],true);
        lock(s,[[137,86,30,0],[115,93,54,12],[90,122,69,21],[64,147,54,22],[31,169,26,14]]);
      }else{
        for(let i=0;i<3;i++){
          const t=i*19;
          lock(s,[[127-i*5,57+t,55,0],[110-i*6,50+t,73,10],[92-i*5,63+t,89,18],
            [73-i*5,87+t,94,22],[53-i*8,105+t,85,25],[20,124+t,59,21],[8,132+t,22,10]],i!==1);
        }
        lock(s,[[8,76,111,0],[28,90,113,13],[46,110,111,21],[50,130,102,26],
          [44,151,85,24],[39,168,47,18],[34,176,12,6],[31,172,-5,0]],true);
      }
    }
    if(guard){
      lock(1,[[25,29,125,0],[39,36,131,6],[49,49,135,10],[52,64,135,12],[48,79,134,13],
        [37,94,127,16],[16,107,113,14],[4,131,87,7]],true);
      lock(1,[[29,41,128,0],[43,51,134,4],[46,74,133,7],[34,91,125,8],[18,100,116,5]]);
      lock(1,[[-12,78,108,3],[-15,111,102,14],[-10,148,85,19],[7,169,60,17],[26,181,36,10],[42,184,22,6],[58,176,8,0]],true);
      lock(-1,[[17,74,106,0],[38,89,116,12],[60,101,105,19],[80,110,85,16],[105,114,66,9],[128,125,43,0]],true);
    }
  }

  if(portrait)portraitHead();
  else {
  const square=forward?.014:wing?.003:.005+build*.010+.007*character, long=.003-.002*build+.002*character;
  const face=[[-.142-long,.017+.008*build,.018,.071],[-.136-long,.033+square,.054,.053],
    [-.119,.061+square,.081,.03],[-.087,.089+square,.092,.018],
    [-.048,.113,.106,.009],[-.012,.116,.109,.004],
    [.036,.116,.115,-.003],[.089,.105,.105,-.009],[.14,.063,.068,-.007],[.152,0,0,-.011]];
  loft(head,skin,face,20);
  const inkFace=0x21141d;
  const brow=.0065*sin(data.no*.67)+.001*build, iris=[0x344664,0x835239,0x362e3b,0x523426,0x684737][slot]||0x463528;
  const narrow=.0036*cos(data.no*1.72)-.0013*build;
  for(const s of [-1,1]){
    oval(head,skin,s*.115,-.027,-.009,.019,.034,.019,6,3);
    oval(head,innerEar,s*.121,-.023,.001,.01,.019,.009,5,3);
    // The outside corner of the eye leads the brow and the cheek hatch.
    // A broad brow shadow with a break at the bridge of the nose.
    stamp(head,face,lowlight,[[.009,.018],[.055,.04],[.098,.031],[.088,-.017],[.037,-.023]],s,.004);
    stamp(head,face,skinShade,[[.092,.024],[.107,.036],[.113,-.023],[.098,-.03]],s,.005);
    stamp(head,face,innerEar,[[.021,.004],[.081,.018],[.089,.006],[.066,.001]],s,.006);
    stamp(head,face,sheen,[[.025,.024],[.061,.041],[.071,.041],[.041,.028]],s,.006);
    stamp(brows,face,inkFace,[[.013,.012],[.007,.028],[.014,.022]],s,.007);
    stamp(brows,face,inkFace,[[.009,.008],[.057,.028+brow],[.084,.032+brow],[.098,.025+brow],[.069,.021+brow],[.022,.000]],s,.008);
    stamp(brows,face,hair,[[.046,.026],[.068,.036+brow],[.091,.034+brow]],s,.01);
    stamp(head,face,innerEar,[[.043,.003],[.078,.016+brow],[.088,.015+brow]],s,.006);
    stamp(head,face,innerEar,[[.012,.014],[.02,.034],[.018,.019]],s,.006);
    stamp(eyes,face,inkFace,[[.015,-.009],[.032,.001+narrow],[.078,.008],[.071,-.011],[.058,-.024],[.032,-.023]],s,.007);
    stamp(eyes,face,0xfffcf6,[[.02,-.012],[.035,-.005+narrow],[.07,.001],[.064,-.012],[.054,-.02],[.033,-.02]],s,.0095);
    stamp(pupils,face,0x231925,[[.03,-.004],[.053,-.001],[.056,-.013],[.048,-.021],[.036,-.02],[.031,-.015]],s,.012);
    stamp(pupils,face,iris,[[.034,-.011],[.052,-.011],[.049,-.017],[.042,-.02],[.035,-.016]],s,.013);
    stamp(pupils,face,0x100d18,[[.037,-.005],[.049,-.004],[.047,-.014],[.041,-.016],[.037,-.015]],s,.014);
    stamp(pupils,face,0xffffff,[[.033,-.004],[.04,-.003],[.04,-.009],[.034,-.009]],s,.0155);
    stamp(pupils,face,0xffe9ca,[[.047,-.014],[.051,-.013],[.049,-.017]],s,.015);
    // Separate line weights on the upper lid, lower lash and tear duct.
    stamp(eyes,face,inkFace,[[.052,.005],[.087,.012+brow],[.07,-.001]],s,.011);
    stamp(eyes,face,innerEar,[[.012,-.007],[.026,-.017],[.016,-.015]],s,.008);
    stamp(eyes,face,inkFace,[[.029,-.021],[.057,-.023],[.051,-.026]],s,.009);
    stamp(head,face,skinShade,[[.024,-.028],[.036,-.032],[.063,-.03],[.051,-.038]],s,.006);
    stamp(head,face,innerEar,[[.038,-.029],[.071,-.022],[.083,-.015],[.066,-.026]],s,.004);
    stamp(head,face,lowlight,[[.069,-.044],[.099,-.032],[.09,-.052]],s,.003);
    stamp(head,face,sheen,[[.064,-.036],[.087,-.024],[.098,-.032],[.084,-.035]],s,.005);
    stamp(head,face,innerEar,[[.096,-.053],[.086,-.086],[.063,-.105],[.082,-.084]],s,.003);
    for(let j=0;j<2;j++)stamp(head,face,innerEar,
      [[.064+j*.008,-.051],[.071+j*.008,-.041],[.066+j*.008,-.052]],s,.005);
    stamp(head,face,innerEar,[[.049,-.113],[.09,-.087],[.066,-.108]],s,.005);
    stamp(head,face,inkFace,[[.048,-.025],[.073,-.018],[.065,-.024]],s,.007);
    if(s<0)stamp(head,face,sheen,[[.032,-.073],[.059,-.048],[.042,-.07]],s,.006);
    // Follow the mandibular plane down to the jaw instead of shading
    // both cheekbones identically on broad and narrow faces.
    stamp(head,face,lowlight,[[.093,-.075],[.077+square,-.099],[.032+square,-.129],[.062,-.103]],s,.004);
    stamp(head,face,innerEar,[[.077,-.094],[.062+square,-.113],[.026+square,-.132]],s,.006);
    const drop=s===1?.096:.091,bead=s>0?.006:-.046;
    stamp(sweat,face,skinShade,[[drop,bead+.009],[drop+.006,bead-.012],[drop-.002,bead-.022],[drop-.006,bead-.011]],s,.006);
    stamp(sweat,face,0xfff5df,[[drop,bead+.005],[drop+.003,bead-.012],[drop-.001,bead-.017],[drop-.003,bead-.013]],s,.007);
  }
  // Faceted bridge, nostril shadows and animated teeth.
  loft(head,skin,[[-.061,.008,.008,.112],[-.052,.018,.016,.124],[-.041,.013,.021,.128],[-.006,.008,.01,.114],[.015,.008,.006,.108]],7);
  stamp(head,face,lowlight,[[.004,-.034],[.015,-.036],[.021,-.056],[.003,-.062]],1,.013);
  stamp(head,face,inkFace,[[.003,-.059],[.016,-.055],[.012,-.061]],1,.018);
  stamp(head,face,innerEar,[[-.002,-.059],[-.014,-.056],[-.012,-.06]],1,.016);
  stamp(head,face,sheen,[[-.009,-.043],[-.005,-.021],[-.002,-.047]],1,.033);
  stamp(head,face,innerEar,[[.001,-.059],[.017,-.053],[.021,-.051],[.012,-.061]],1,.023);
  stamp(mouth,face,0x421d25,[[-.039,-.083],[-.025,-.074],[-.006,-.07],[.017,-.071],[.031,-.073],[.039,-.081],[.027,-.088],[.012,-.093],[-.014,-.093],[-.025,-.09]],1,.01);
  stamp(mouth,face,0xddb8a1,[[-.023,-.078],[-.016,-.075],[.002,-.073],[.021,-.075],[.01,-.076],[-.008,-.076]],1,.012);
  stamp(mouth,face,0x9a4549,[[-.022,-.089],[-.011,-.086],[.001,-.085],[.017,-.087],[.007,-.091],[-.015,-.09]],1,.0125);
  stamp(head,face,innerEar,[[-.036,-.083],[-.025,-.08],[-.032,-.08]],1,.012);
  stamp(head,face,innerEar,[[.027,-.078],[.034,-.08],[.038,-.084]],1,.011);
  if(style===2||style===6)stamp(head,face,innerEar,[[.021,-.061],[.04,-.076],[.03,-.064]],1,.008);
  stamp(head,face,sheen,[[-.016,-.115],[-.007,-.109],[.015,-.112],[.006,-.115]],1,.006);
  stamp(head,face,lowlight,[[-.017,-.099],[.02,-.096],[-.005,-.106]],1,.005);
  if(style===4||style===7){
    loft(head,hair,[[-.149,.02,.02,.058],[-.139,.06,.058,.05],[-.122,.082,.084,.03],[-.106,.091,.089,.02]],14,0,TAU,.002);
    for(let s of [-1,1]){
      stamp(head,face,hair,[[.048,-.107],[.096,-.067],[.089,-.097],[.039,-.132]],s,.008);
      stamp(head,face,hair,[[.01,-.074],[.039,-.084],[.054,-.11],[.036,-.085]],s,.009);
      loft(head,hair,face.slice(2,6),6,s*1.18-.32,s*1.18+.32,.002);
      for(let j=0;j<7;j++)stamp(head,face,inkFace,[[.01+j*.01,-.112],[.008+j*.01,-.104+.002*j],[.014+j*.01,-.109]],s,.009);
      stamp(head,face,hair,[[.003,-.066],[.02,-.066],[.044,-.078],[.04,-.083],[.022,-.073]],s,.008);
    }
  }
  // Continuous tapered hairline wraps the temples and the nape.
  const cap=[[.04,.123,.122,-.004],[.083,.124,.12,-.006],[.126,.103,.098,-.009],[.15,.068,.06,-.009],[.161,0,0,-.008]];
  loft(head,hair,cap,20,0,TAU,.002,
    (v,a,k)=>{
      if(k<=1){
        const back=1-cos(a),taper=(k===0?1:.39);
        v.y-=Math.pow(back,1.47)*.049*taper;
        if(k===0){
          v.y+=.01*Math.max(0,cos(a));v.z+=.011*back;
          if(style===2||style===6)v.y+=.009*cos(4*a)*cos(3*a)-.009*sin(5*a)+.004;
          else v.y+=.014*sin(6*a)-.005*cos(9*a);
          if(style===0)v.y+=.035*Math.max(0,cos(3*a+.23))**2;
        }
      }
    });
  // Swept locks use a broad root, a curved ridge, a narrow tip and a
  // hand-placed glint. Vary the part and length for guards and forwards.
  const warm=style===0||data.id==='p7';
  const inkLight=forward?0x394052:wing?0x505a75:warm?0xab6c53:style===4?0x885446:0x5e7698;
  const inkMid=forward?0x2c2933:wing?0x2b2e49:warm?0x714438:style===4?0x492b29:0x303d58;
  const tipLight=warm?0xe8986a:0x95adcf;
  if(style===8){
    // An asymmetric fringe. Locks rise from behind the part, then turn
    // across the forehead. Leave one temple open even at profile angles.
    const brown=data.id==='s5';
    for(let i=-3;i<=3;i++){
      const x=i*.027, arch=1-i*i*.052, y=.119+.057*arch, z=.059+.062*arch;
      const tipY=.018+.005*i+.008*sin(4*i)+.0022*(i+1)*(i+1);
      const rows=[[tipY,0,0,z+.023,x-.029],
        [tipY+.031,.011,.011,z+.021,x-.014],
        [Math.max(tipY+.033,.089+.004*i),.024,.025,z+.006,x+.012],
        [y-.024,.031,.039,z-.029,x+.03],
        [y+.01,.021,.047,z-.096,x+.025],
        [y+.014,.009,.016,z-.157,x+.01]];
      loft(head,hair,rows,7);
      const gleam=brown?0xa96548:0x535077;
      const mid=rows[2][0];
      quad(head,gleam,[x-.003,mid-.022,z+.036],[x+.019,mid+.006,z+.035],
        [x+.009,mid+.009,z+.036],[x-.001,mid-.006,z+.036]);
      if(i<=0)quad(head,brown?0xd38c60:0x877fa8,[x+.023,mid+.011,z+.031],[x+.032,mid+.022,z+.029],
        [x+.024,mid+.019,z+.031],[x+.017,mid+.012,z+.031]);
    }
    for(let i=-3;i<=3;i++){
      const x=.032*i,y=.184-.007*i*i;
      loft(head,hair,[[y-.09,.028,.069,-.049,x],[y-.038,.038,.06,-.072,x+.006],[y,.005,.005,-.13,x-.015]],6);
    }
  }else if(style===9){
    // Brushed back with a widow's peak and short, tapered sides.
    for(let i=-4;i<=4;i++){
      const x=i*.025, y=.181-.0027*i*i+.008*cos(3*i),z=.128-.0036*i*i;
      const a=.032+.018*Math.abs(i)-.003*i*i;
      const rows=[[a,0,0,z,x],[a+.023,.021,.013,z,x],
        [y-.049,.026,.042,z-.036,x-.004],[y-.017,.028,.065,.006,x-.009],
        [y,.021,.044,-.074,x-.012],[y+.026,0,0,-.139,x-.021]];
      loft(head,hair,rows,7);
      quad(head,inkMid,[x-.009,a+.018,z+.015],[x-.007,y-.049,z+.009],
        [x+.002,y-.057,z+.014],[x-.003,a+.032,z+.017],true);
      if(i<1)quad(head,inkLight,[x-.008,y-.07,z+.015],[x-.007,y-.05,z+.012],
        [x+.004,y-.047,z+.012],[x-.001,y-.059,z+.017],true);
    }
  }else if(style===0||style===1){
    const sweep=style===0?1:-1;
    const part=style===0?-.012:.008;
    for(let i=-4;i<=4;i++){
      const x=i*.026,s=x<part?-1:1,fall=i*i*.0023,z=.124-i*i*.0029;
      const bow=s*(.009+.014*Math.abs(cos(i*3.4)))+.014*sweep;
      const fringe=(headband?.078:.004)+.027*cos(i*4.7+phase*.42)+.032*Math.max(0,1-3*Math.abs(i*.12))+(warm?.012:0);
      const gap=warm?Math.max(0,1-Math.abs(i+.5)*.48):0;
      const tip=x+.007*sweep-.014*s+.011*sin(2.27*i+slot)+gap*.066*s;
      const lift=gap*.05;
      const peak=.167-fall*.56+.021*cos(i*1.46+slot);
      const rows=[[fringe+lift,0,0,z+.006,tip],
        [.059-fall*.66+lift,.016,.014,z+.016,x+bow*.6+gap*s*.044],
        [.099-fall*.72+lift*.68,.029,.033,z-.002,x+bow+gap*s*.018],
        [.143-fall*.77,.031,.039,z-.032,x+bow*.63],
        [peak,.019,.024,z-.074,x-.012*s],
        [peak+.012,.002,.002,z-.115,x-.026*s]];
      loft(head,hair,rows,6);
      // Ink brush highlights are independent faces, visible on both renderers.
      const at=(k,frac,extra=0)=>{
        const [yy,ww,dd,zz,xx]=rows[k];
        return [xx+ww*frac,yy+extra,zz+dd*(1-.25*Math.abs(frac))+.002];
      };
      quad(head,i%2?inkMid:inkLight,at(1,-.06),at(2,.12),at(3,.58),at(3,-.09));
      const mixLock=(k,t,f)=>at(k,f).map((u,j)=>blend(u,at(k+1,f)[j],t)+(j===2?.002:0));
      quad(head,i%2?inkLight:tipLight,mixLock(1,.52,.08),mixLock(1,.89,.35),mixLock(2,.13,.24),mixLock(1,.77,-.01));
      quad(head,0x111320,at(0,0),at(1,-.2),at(2,-.48),at(1,-.55));
      quad(head,inkMid,at(2,-.66),at(3,-.41),at(4,.05),at(4,-.49));
      if((i+slot)%3===0)quad(head,tipLight,at(2,.09),at(2,.17),at(3,.52),at(3,.47));
    }
    for(let i=0;i<13;i++){
      const a=1.03+i*.35,rx=sin(a),rz=cos(a),flick=.014*cos(i*3.1);
      loft(head,hair,[
        [-.021+.039*rz+flick,.001,.001,.117*rz-.023,.136*rx],
        [.028,.029,.032,.121*rz-.016,.11*rx],
        [.084,.038,.041,.113*rz-.009,.113*rx],
        [.132,.034,.035,.084*rz-.015,.083*rx],
        [.145+.017*cos(i*4),.001,.001,.145*rz-.028,.112*rx+.023*sweep]
      ],5);
    }
    for(let j=-3;j<=3;j++){
      const x=.029*j;
      loft(head,j%3?hair:inkMid,[[.116,.024,.047,-.029,x],[.166-.003*j*j,.028,.044,-.012,x+.011*sweep],
        [.191-.002*j*j+.016*sin(j),.001,.001,-.064,x+.054*sweep]],5);
    }
  }else if(wing){
    // Lift the curls above a wide white headband and drop a pair of
    // irregular hooks back over its leading edge.
    for(let i=-5;i<=5;i++){
      const x=i*.023,edge=i*i*.0014,z=.128-edge*1.61;
      const side=i<0?-1:1,bend=Math.sin(i*3.05+.45)*.013;
      const h=.178-edge+.018*cos(i*1.47),fringe=.058+.018*sin(i*2.2+.7);
      loft(head,hair,[[fringe,0,0,z+.019,x+.011*side+bend],
        [.087,.012,.013,z+.016,x-.002*side],
        [.106,.022,.023,z+.001,x-.009*side],
        [.134-edge*.4,.027,.039,z-.028,x-.014*side],
        [h-.012,.017,.026,z-.053,x+.01*side+bend],
        [h,0,0,z-.057,x+.027*side+bend]],7);
      loft(head,hair,[[.093,.027,.055,-.031,x*.82],
        [.132-edge*.5,.032,.072,-.009,x*.91],
        [.158-edge,.023,.038,-.025,x+.005*side],
        [h+.017,0,0,-.05,x+.025*side-bend]],6);
      if(i%2===0){
        stamp(head,cap,inkMid,[[x-.01,.103],[x+.016,.137-edge],[x+.006,.109]],1,.015);
        quad(head,inkLight,[x-.014*side,.091,z+.03],[x-.006*side,.115,z+.022],
          [x+.001*side,.124,z+.018],[x-.006*side,.104,z+.025],side<0);
      }
    }
    for(const s of [-1,1]){
      loft(head,hair,[[-.071,0,0,-.071,s*.107],[-.027,.015,.026,-.072,s*.097],[.068,.027,.042,-.06,s*.089]],6);
    }
  }else if(style===2){
    for(let i=-5;i<=5;i++){
      const x=i*.021,z=.117-.0025*i*i;
      const h=.149+.023*cos(i*2.36);
      loft(head,hair,[[.036+(headband?.037:0)-.001*Math.abs(i)+.017*cos(i*3.5),0,0,z+.009,x+.021],
        [.097,.022,.021,z-.005,x],[.125,.024,.037,z-.038,x-.011],
        [h,.001,.001,.083-.002*i*i,x+.026*sin(i*3.2+.88)]],5);
      if(i%2===0){
        const sy=.0015*sin(i*4.3);
        quad(head,inkLight,[x-.003,.071+sy,z+.023],[x+.009,.104+sy,z+.021],[x+.004,.107+sy,z+.021],[x-.003,.09+sy,z+.024]);
      }
      loft(head,hair,[[.117,.026,.061,.008,x*.81],[.145,.025,.043,-.009,x],
        [.18+.019*sin(i*1.16)-.00096*i*i,0,0,-.069,x+.023*sin(i*2.85+.88)]],5);
    }
  }else if(style===3){
    oval(head,hair,0,.118,-.114,.072,.072,.08,9,5);
    for(const s of [-1,1])for(let i=0;i<3;i++){
      loft(head,hair,[[(headband?.059:.003)+i*.009,0,0,.111-i*.009,s*(.051+.02*i)],
        [.057,.023,.015,.102-i*.013,s*(.065+.017*i)],
        [.119,.027,.041,.031,s*.074]],6);
    }
  }else if(style===4){
    // Tapered fade with tight, irregular curls and a short boxed beard.
    for(let row=0;row<2;row++)for(let i=0;i<12;i++){
      const a=TAU*(i+row*.45)/12,rad=row?.073:.108,rr=.041+.006*cos(i*5.2);
      const x=rad*sin(a),y=(row?.15:.091)+.016*sin(a*4.3),z=rad*cos(a);
      oval(head,i%3?hair:0x402324,x,y,z,rr,rr*1.14,rr,6,3);
      if(z>0)quad(head,inkLight,[x-.018,y+.006,z+rr],[x-.009,y+.017,z+rr],[x+.009,y+.026,z+rr*.74],[x-.007,y+.026,z+rr*.74]);
    }
    oval(head,hair,0,.151,0,.093,.056,.091,9,4);
  }else if(style===7){
    for(let i=0;i<14;i++){
      const a=TAU*(i+.48)/14;
      const rx=sin(a),rz=cos(a);
      const bottom=rz>.8?.025+.012*sin(i*3.2):rz>.48?-.024:-.113+.034*sin(3.7*i);
      loft(head,hair,[[bottom,.01,.012,.16*rz,.175*rx],[bottom+.026,.017,.016,.15*rz,.18*rx],
        [Math.max(.043,bottom+.033),.018,.019,.155*rz,.16*rx],[.116,.019,.018,.139*rz,.147*rx],
        [.158,.018,.017,.085*rz,.097*rx],[.162,.015,.015,.029*rz,.04*rx]],5);
      if(i%3===1)loft(head,0xcd9155,[[bottom+.014,.018,.016,.155*rz,.178*rx],[bottom+.026,.019,.019,.15*rz,.18*rx]],6);
    }
  }else if(style===5){
    for(let j=-4;j<=4;j++){
      const x=j*.027,h=.149-j*j*.004;
      oval(head,hair,x,h,-.032,.019,.032,.109,6,4);
      const y=.053-.0015*j*j, z=.119-.0024*j*j;
      loft(head,hair,[[y,.004,.004,z,x],[y+.021,.013,.015,z,x],
        [h-.018,.018,.026,z-.014,x-.005],[h+.02,.014,.036,z-.067,x],[h+.029,0,0,z-.109,x]],6);
      for(let k=0;k<2;k++)quad(head,k?inkMid:inkLight,[x-.011,y+.016+k*.018,z+.015],
        [x+.003,y+.029+k*.018,z+.015],[x+.007,y+.029+k*.018,z+.017],[x-.002,y+.016+k*.018,z+.018],true);
    }
  }else if(style===6){
    // Closely cropped temple fade and two razor-cut part lines.
    for(let i=-3;i<=3;i++){
      const a=i*.26, x=.121*sin(a), z=.121*cos(a);
      quad(head,0x191620,[x-.004,.055,z-.002],[x+.002,.074,z],[x+.007,.067,z],[x+.003,.054,z],true);
    }
    // Staggered hairline and rim shine keep the close crop graphic.
    for(let i=-5;i<=5;i++){
      const x=.019*i, y=.107-.0015*i*i;
      stamp(head,cap,inkMid,[[x-.013,y-.025],[x+.009,y],[x+.015,y-.007],[x-.003,y-.018]],1,.006);
      if(i<1)stamp(head,cap,inkLight,[[x-.006,y-.017],[x+.011,y-.004],[x+.002,y-.018]],1,.007);
    }
    const fade=[[.006,.123,.105,-.006],[.032,.126,.117,-.006],[.049,.124,.119,-.004]];
    for(const s of [-1,1]) {
      loft(head,forward?0x342630:0x4a3031,fade,7,s*PI*.5-.61,s*PI*.5+.61,.004);
      for(let i=0;i<2;i++){
        const a=s*(1.034+.106*i);
        loft(head,skinShade,[[.014,.129,.121],[.065,.125,.125]],1,Math.min(a,a+s*.035),Math.max(a,a+s*.035),.001,
          (v,theta,k)=>{if(k){v.x+=s*.005;v.z-=.015}});
      }
    }
  }
  // Small asymmetric temple locks break up the perimeter in profile.
  if(style!==4&&style!==7)for(const s of [-1,1]){
    const clipped=style===6?.032:0;
    loft(head,hair,[[-.032+clipped,0,0,.013,s*.115],[.025,.011,.017,.017,s*.116],[.065,.012,.022,.027,s*.112]],5);
    if(style===0||style===1||style===2)for(let i=0;i<3;i++){
      const length=style===2?.119:.156;
      loft(head,hair,[[.03+.017*i,.012,.015,-.061+.026*i,s*.097],
        [.086+.011*i,.018,.026,-.061+.023*i,s*.093],
        [.103+.019*i,0,0,-.094+.009*i,s*(length-.009*i)]],5);
    }
  }
  if(wing){
    const wrap=(v,a)=>{v.y+=.004*sin(a)+.008*cos(a);v.z+=.004*cos(a)};
    const band=[[.035,.131,.133,-.004],[.043,.132,.135,-.004],[.075,.132,.134,-.005],[.087,.13,.132,-.007]];
    loft(head,0xfffbf4,band,24,0,TAU,0,wrap);
    loft(head,0xcac9d0,[[.033,.131,.133,-.004],[.037,.132,.134,-.004]],24,0,TAU,0,wrap);
    for(const side of [-1,1]){
      stamp(head,band,0xddd9db,[[.089,.048],[.115,.06],[.093,.054]],side,.005);
      stamp(head,band,0xe6e1de,[[.077,.079],[.1,.081],[.117,.073]],side,.004);
    }
  }else if(headband){
    const wrap=(v,a)=>{v.y+=.007*sin(a)+.011*cos(a);v.z+=.006*cos(a)};
    loft(head,team?navy:white,[[.018,.131,.134,-.004],[.069,.132,.137,-.005]],20,0,TAU,0,wrap);
    loft(head,team?clubAccent:navy,[[.025,.133,.137,-.004],[.031,.134,.138,-.004]],20,0,TAU,0,wrap);
    loft(head,clubAccent,[[.034,.134,.139,-.004],[.039,.134,.139,-.004]],20,0,TAU,0,wrap);
    const ribbon=[[.043,.134,.144,-.003],[.08,.134,.144,-.003]];
    stamp(head,ribbon,team?white:red,[[-.02,.064],[.023,.075],[.012,.061],[-.009,.057]],1,.003);
    stamp(head,ribbon,team?white:red,[[-.009,.056],[.009,.059],[-.003,.051]],1,.003);
  }

  }

  // Shorts are split at the hips, so the hems move with the thighs.
  // Round the seat into the moving thigh panels. The tapered crotch stays
  // inside both legs during a cut.
  loft(torso,uniform,[[-.104,.042,.038],[-.088,.129,.076],[-.055,.187,.109],
    [-.022,.206,.129],[.013,.205,.137],[.082,.19,.135],[.094,.185,.124]],18);
  for(const s of [-1,1]){
    const waist=[[.029,.204,.137],[.054,.204,.139],[.083,.192,.136]];
    for(let k=0;k<5;k++){
      const x=.035+.024*k;
      stamp(torso,waist,crease,[[x,.028],[x+.014,.035],[x+.024,.059],[x+.014,.052]],s,.004);
    }
  }
  loft(torso,shadow,[[.05,.203,.14],[.086,.194,.138]],16);
  loft(torso,trim,[[.071,.2,.141],[.079,.197,.14]],16,-.16,.16,.002);
  const limbs=[];
  for (const s of [-1,1]) {
    const thigh=joint(), lower=joint(), foot=joint(), arm=joint(), fore=joint(), hand=joint();
    const sleeve=(slot===1 && s===-1)||(slot===3 && s===1);
    const compression=slot===2||(slot===4&&s===1);
    const base = compression?navy:skin;
    const armColor=sleeve?(team?navy:white):skin;
    const shorts = [[.108,.117,.125,.005],[.133,.12,.13],[.249,.119,.131],
      [.362,.111,.128],[.454,.104,.115],[.471,.082,.101]];
    // Quadriceps narrow above the joint. The medial head drops lower
    // than the outside sweep, with a separate forward patellar contour.
    const kneeRows=[[-.064,.01,.02],[-.04,.065,.061],[-.012,.079,.083,.006],
      [.017,.083,.089,.007],[.047,.082,.089,.002],[.083,.092,.096],
      [.126,.099,.102,-.004],[.18,.105,.111,-.005],[.24,.107,.114,-.004]];
    loft(thigh,base,kneeRows,14,0,TAU,0,(v,a)=>{
      const medial=Math.max(0,-s*sin(a)),outer=Math.max(0,s*sin(a));
      const quad=clamp(1-Math.abs(v.y-.106)/.097);
      v.x+=s*(.005*outer*quad-.007*medial*clamp(1-Math.abs(v.y-.075)/.046));
      v.z+=.0045*Math.max(0,cos(a))*quad;
    });
    loft(thigh,uniform,[[.108,0,0],...shorts],14);
    function shortPanel(v,a){
      v.z+=cos(a)*.08*(1-smooth((v.y-.11)/.146));
    }
    loft(thigh,panel,shorts,5,s*PI/2-.47,s*PI/2+.47,.003,shortPanel);
    loft(thigh,team?clubAccent:white,shorts,2,s*PI/2-.104,s*PI/2+.104,.005,shortPanel);
    loft(thigh,trim,[[.107,.12,.13,.005],[.13,.123,.133]],14);
    loft(thigh,shadow,[[.136,.123,.133],[.147,.123,.133]],14);
    loft(thigh,team?clubAccent:navy,[[.109,.121,.132,.005],[.117,.124,.134,.004]],14);
    // Wing crest echoes the small chest embroidery, with a bound hem.
    if(s>0){
      stamp(thigh,shorts,panel,[[-.033,.197],[.045,.215],[.038,.164],[.007,.146],[-.026,.158]],1,.011);
      stamp(thigh,shorts,white,[[-.027,.192],[.042,.209],[.017,.184],[-.013,.181]],1,.014);
      stamp(thigh,shorts,clubAccent,[[-.01,.177],[.014,.181],[.002,.163]],1,.015);
    } else{
      stamp(thigh,shorts,trim,[[-.042,.189],[.033,.218],[.025,.198],[-.027,.18]],1,.01);
      stamp(thigh,shorts,trim,[[-.026,.171],[.012,.188],[.001,.171],[-.018,.165]],1,.01);
    }
    for(const f of [-1,1]) {
      stamp(thigh,shorts,panel,[[.069,.127],[.106,.268],[.109,.129]],s,.007,f);
      stamp(thigh,shorts,team?clubAccent:trim,[[.061,.128],[.093,.241],[.072,.129]],s,.009,f);
      stamp(thigh,shorts,crease,[[.086,.177],[.065,.25],[.045,.364],[.074,.295],[.08,.239]],s,.006,f);
      stamp(thigh,shorts,crease,[[-.045,.312],[-.082,.235],[-.061,.254]],s,.006,f);
      stamp(thigh,shorts,shine,[[.034,.292],[.078,.347],[.045,.275]],s,.006,f);
    }
    const quadShade=compression?0x111d32:lowlight;
    const quadGlow=compression?0x283856:sheen;
    stamp(thigh,kneeRows,quadShade,[[.027,.038],[.054,.079],[.059,.127],[.04,.096]],-s,.009);
    stamp(thigh,kneeRows,quadGlow,[[.009,.05],[.024,.077],[.026,.11],[.016,.095]],-s,.008);
    stamp(thigh,kneeRows,quadShade,[[.045,.015],[.014,.035],[.029,.039],[.052,.035]],s,.006);
    stamp(thigh,kneeRows,quadShade,[[.02,.001],[.035,.061],[.019,.032]],s,.007,-1);
    stamp(thigh,kneeRows,compression?0x1b2d49:skinShade,[[.012,-.001],[.062,.041],[.069,.098],[.05,.048]],s,.004);
    stamp(thigh,kneeRows,compression?0x273753:sheen,[[.034,.007],[.001,.03],[-.026,.019]],s,.005);
    const shinRows=[[-.023,.044,.049],[.117,.054,.061,-.008],[.166,.059,.067,-.013],
      [.216,.068,.077,-.017],[.267,.081,.088,-.021],[.301,.082,.087,-.02],
      [.337,.077,.081,-.013],[.374,.071,.074,-.005],[.405,.071,.071,.001],
      [.452,.079,.082,.006],[.493,.063,.064,.005],[.517,.018,.019],[.52,0,0]];
    loft(lower,base,shinRows,14,0,TAU,0,(v,a)=>{
      const split=clamp(1-Math.abs(v.y-.285)/.098);
      const achilles=clamp(1-Math.abs(v.y-.168)/.082);
      v.x-=s*.004*split;
      v.z+=.007*split*Math.min(0,cos(a))*Math.abs(sin(2*a));
      v.z-=.0035*achilles*Math.max(0,-cos(a))**5;
    });
    stamp(lower,shinRows,quadShade,[[.044,.222],[.024,.263],[.004,.321],[.014,.278]],s,.007,-1);
    stamp(lower,shinRows,quadGlow,[[.02,.286],[.025,.34],[.037,.316],[.033,.305]],-s,.007,-1);
    stamp(lower,shinRows,quadShade,[[.042,.393],[.019,.416],[.035,.408],[.051,.389]],s,.005);
    stamp(lower,shinRows,compression?0x28375a:skinShade,[[.018,.159],[.037,.294],[.065,.359],[.05,.285]],s,.005);
    stamp(lower,shinRows,compression?0x243147:sheen,[[.014,.226],[.005,.33],[.014,.397],[.02,.321]],-s,.004);
    const sockLength=slot===1?.142:slot===3?.224:.182;
    const sockRow=(y,pad=0)=>{
      const t=smooth((y-.061)/.17);
      return [y, .057+.018*t+pad,.064+.024*t+pad,-.004-.013*t];
    };
    const cuff=[sockRow(sockLength-.039),sockRow(sockLength-.025)];
    loft(lower,sock,[[-.025,.055,.058],sockRow(.061),...cuff,
      sockRow(sockLength,.001),sockRow(sockLength+.012)],12);
    loft(lower,team?clubAccent:navy,cuff,12,0,TAU,.001);
    const lace=team?(slot%2?navy:clubAccent):slot===3?navy:clubAccent;
    const shoe = slot===1?navy:white;
    const shape = [[-.1,.077,.145,.065],[-.097,.087,.166,.07],[-.065,.088,.168,.071],
      [-.03,.084,.156,.062],[.007,.078,.109,.018],[.046,.067,.084,-.011],[.054,.05,.062,-.005]];
    loft(foot,shoe,[[ -.1,0,0,.065],...shape,[.055,0,0]],12);
    loft(foot,lace,shape.slice(0,3),12,0,TAU,.002);
    loft(foot,lace,shape.slice(3,6),5,s*PI/2-.83,s*PI/2+.39,.003);
    loft(foot,uniform,shape.slice(3,5),4,-.37,.37,.003);
    loft(foot,navy,[[-.099,.089,.167,.07],[-.088,.09,.169,.07]],12);
    loft(foot,white,[[-.072,.09,.169,.07],[-.06,.089,.167,.069]],12);
    loft(foot,shoe,[[-.051,.09,.133,.04],[-.032,.085,.14,.046]],4,s*PI*.5-.41,s*PI*.5+.41,.001,
      (v,a,k)=>{v.y+=.034*cos(a)});
    stamp(foot,shape,team?clubAccent:navy,[[.001,-.047],[.044,-.043],[.014,-.036]],s,.011);

    for(let j=0;j<3;j++) {
      const y=-.024+j*.011;
      const x=.035-j*.004;
      for(const wing of [-1,1])
        stamp(foot,shape,shoe,[[-x,y-.004],[x,y+.003],[x,y+.007],[-x,y]],wing,.011);
    }
    // Arms are formed from overlapping tapered volumes for the shoulder, elbow and wrist.
    const upper=[[-.043,.025,.029],[0,.064,.065],[.043,.064,.067],
      [.085,.07,.077],[.132,.078,.088,.003],[.168,.081,.09,.003],[.198,.08,.085],
      [.231,.078,.082,-.003],[.265,.082,.088,-.002],[.298,.095,.097],
      [.335,.104,.106],[.371,.102,.105],[.402,.09,.092],[.424,.072,.077],
      [.441,.045,.054],[.452,0,0]];
    // The biceps and shoulders share a continuous surface. A slight
    // offset of the cap and biceps gives the outstretched arm a tapered line.
    function contourArm(v,a){
      const belly=clamp(1-Math.abs(v.y-.166)/.11);
      const deltoid=clamp(1-Math.abs(v.y-.323)/.09);
      v.x+=s*(.004*deltoid-.003*belly);
      v.z+=.006*belly*cos(a)*(.75+.25*cos(2*a));
      v.y-=.008*deltoid*Math.max(0,s*sin(a));
    }
    if(!sleeve)loft(arm,skin,upper,14,0,TAU,0,contourArm);
    else loft(arm,armColor,[...upper.slice(0,7),[.225,.08,.086]],14,0,TAU,0,contourArm);
    // Compression cuffs, fabric stripe and tapered deltoid shadow.
    if(sleeve){
      loft(arm,team?clubAccent:navy,[[.183,.086,.101,.003],[.203,.086,.098]],14);
      loft(arm,team?white:red,[[.169,.087,.103,.003],[.176,.087,.102,.003]],14);
    }
    if(sleeve)loft(arm,skin,[[.202,.08,.085],...upper.slice(7)],14,0,TAU,0,contourArm);
    const armBand=!sleeve&&s===1&&(slot===4||data.id==='s3');
    const muscle=upper;
    for(const f of [-1,1]){
      stamp(arm,muscle,catchLight,[[.017,.388],[.048,.408],[.034,.39],[.021,.384]],-s,.008,f);
      stamp(arm,muscle,catchLight,[[.051,.383],[.056,.39],[.058,.384]],-s,.009,f);
      stamp(arm,muscle,lowlight,[[.076,.288],[.098,.347],[.078,.329]],s,.007,f);
      stamp(arm,muscle,skinShade,[[.006,.256],[.094,.343],[.072,.291],[.035,.262]],s,.004,f);
      stamp(arm,muscle,lowlight,[[.012,.253],[.063,.318],[.066,.304],[.044,.275]],-s,.006,f);
      stamp(arm,muscle,innerEar,[[.017,.247],[.049,.271],[.044,.263]],s,.006,f);
      stamp(arm,muscle,skinShade,[[.058,.263],[.077,.315],[.074,.341],[.064,.299]],s,.008,f);
      if(!sleeve){
        stamp(arm,muscle,skinShade,[[.026,.088],[.057,.16],[.063,.216],[.044,.162]],-s,.008,f);
        stamp(arm,muscle,sheen,[[.012,.101],[.027,.149],[.026,.179],[.016,.159]],s,.010,f);
      }
      stamp(arm,muscle,sheen,[[.013,.316],[.054,.365],[.039,.359]],-s,.007,f);
      stamp(arm,muscle,sheen,[[.022,.388],[.043,.406],[.069,.386],[.074,.366]],s,.004,f);
      if(!sleeve&&!armBand){
        stamp(arm,muscle,skinShade,[[.033,.138],[.059,.16],[.056,.116],[.022,.079]],-s,.008,f);
        stamp(arm,muscle,lowlight,[[.049,.222],[.067,.164],[.03,.11],[.052,.165]],s,.005,f);
        stamp(arm,muscle,sheen,[[.022,.234],[.039,.182],[.029,.141],[.019,.166]],-s,.005,f);
      }
    }
    if(armBand){
      loft(arm,0x142137,[[.15,.087,.102,.003],[.184,.088,.1,.003]],14);
      loft(arm,0xfbd790,[[.164,.089,.104,.003],[.169,.089,.104,.003]],14);
    }
    const radius=[[-.025,.038,.037],[.024,.045,.046],[.071,.047,.049],
      [.128,.055,.059],[.173,.065,.069],[.214,.073,.076],[.249,.074,.075],
      [.277,.068,.069],[.308,.063,.065],[.333,.058,.058],[.358,.036,.038],[.369,0,0]];
    loft(fore,armColor,radius,12);
    for(const f of [-1,1]){
      stamp(fore,radius,sleeve?(team?0x26324c:0xb4bed2):skinShade,[[.018,.083],[.041,.17],[.055,.267],[.034,.177]],s,.005,f);
      if(!sleeve){
        stamp(fore,radius,lowlight,[[.01,.065],[.046,.206],[.041,.153]],-s,.005,f);
        stamp(fore,radius,catchLight,[[.044,.244],[.047,.258],[.052,.265],[.051,.245]],s,.006,f);
      }
      stamp(fore,radius,sleeve?(team?0x354260:white):sheen,[[.015,.106],[.025,.201],[.018,.25],[.012,.208]],-s,.005,f);
    }
    if(sleeve){
      for(const f of [-1,1]){
        stamp(fore,radius,team?clubAccent:navy,[[.004,.108],[.044,.139],[.033,.122]],s,.009,f);
        stamp(fore,radius,team?white:red,[[.003,.098],[.028,.117],[.023,.107]],s,.009,f);
        stamp(fore,radius,team?0x294062:0xc2cbde,[[.054,.225],[.027,.305],[.046,.274]],s,.008,f);
      }
    }
    if((slot===0 && s===-1)||sleeve) loft(fore,team?clubAccent:navy,[[.014,.048,.049],[.072,.053,.055]],10);
    if((slot===2&&s===-1)||(slot===4&&s===1)){
      loft(fore,white,[[.016,.047,.05],[.06,.054,.053]],10);
      loft(fore,team?navy:red,[[.036,.054,.052],[.045,.055,.053]],10);
    }
    loft(hand,skin,[[-.119,0,0,.007],[-.095,.052,.022,.004],
      [-.077,.052,.029],[-.033,.048,.035],[.017,.04,.037],[.033,0,0]],8);
    // Fingertips fold into the palm on a relaxed hand, opening before
    // a catch. Two hinges share the motion of the four fingers.
    const fingers=new T.Bone(), tips=new T.Bone();
    fingers.key=16+2*limbs.length;tips.key=fingers.key+1;
    for(let i=0;i<4;i++) {
      const fingerX=-s*(i-1.5)*.023, fingerL=[.181,.19,.177,.16][i];
      loft(fingers,skin,[[-.138,.008,.009,.009,fingerX*1.09],[-.123,.012,.014,.007,fingerX*1.08],
        [-.091,.013,.016,.002,fingerX],[-.076,0,0,0,fingerX]],7);
      loft(tips,skin,[[-fingerL,0,0,.021,fingerX*1.19],[-fingerL+.009,.01,.01,.018,fingerX*1.17],
        [-.129,.012,.014,.008,fingerX*1.09],[-.115,0,0,.006,fingerX*1.08]],7);
    }
    oval(hand,skin,s*.049,-.069,.015,.022,.048,.023,7,5);
    limbs.push({s,thigh,lower,foot,arm,fore,hand,fingers,tips,wrist:vec(),palm:vec(),pole:vec(),bendDir:vec()});
  }

  // Fit the joint-local anatomy once at build time. Work from each
  // hair silhouette so a taller crest never shortens the body's proportions.
  let crown=-Infinity,chin=Infinity;
  for(let i=0,v=0;i<pos.length;i+=3,v+=4)if(joints[v]===head.key){
    crown=Math.max(crown,pos[i+1]);chin=Math.min(chin,pos[i+1]);
  }
  const headY=(broad?.246:.245)/(crown-chin);
  const headX=headY*(guard?.949:shooter?.967:center?.983:.966+.031*character-.012*build);
  // Width is part of the athlete's identity, even at a different position.
  const frame=.986+.071*build, muscleScale=.946+.103*build;
  const taper=guard?.986:shooter?.975:wing?.978:forward?1.012:center?1.024:1;
  const sockets=.187+.012*build, hipWidth=.099+.004*build;
  const pelvis=new T.Bone();pelvis.key=20;
  for(let i=0,v=0;i<pos.length;i+=3,v+=4){
    const b=joints[v],x=pos[i],y=pos[i+1],z=pos[i+2];
    if(b===head.key||b===eyes.key||b===mouth.key||(b>=21&&b<=23)){
      // Narrow, angular eye apertures, longer jaw and brow-to-chin line.
      const eye=b===eyes.key||b===pupils.key;
      const jaw=portrait?0:clamp((-y-.072)/.067);
      pos[i]=x*headX*(1+(.023+.056*build)*jaw+(eye&&!portrait?.045*character:0));
      pos[i+1]=headY*(eye?-.011+(y+.011)*(portrait?.808:.739+.043*character-.041*build):y);
      pos[i+2]=(z+(eye?.001:0))*headY*.97;
      paint[v/2+1]*=.84;
    }else if(b===torso.key){
      // A shallow rib cage, fitted vest and a slightly higher waistband.
      // The trunks keep their volume as the waist turns underneath the shirt.
      const chest=smooth((y-.119)/.335);
      const neck=smooth((y-.558)/.116),seat=1-smooth((y+.065)/.195);
      const waist=smooth((y+.025)/.17)*(1-smooth((y-.241)/.20));
      pos[i]=x*frame*(.776+.067*chest+.143*seat-.079*neck+.012*waist)
        *(1+(taper-1)*waist);
      pos[i+1]=y+.028*smooth((y+.05)/.132)*(1-smooth((y-.091)/.146));
      pos[i+2]=z*(1+.046*build)*(.789+.056*chest+.178*seat-.127*neck);
      const follow=1-smooth((y-.105)/.258);
      if(follow>0){
        joints[v+1]=pelvis.key;
        weights[v]=1-follow;weights[v+1]=follow;
      }
      // Two influences per vertex for both renderers. At waist height
      // the pelvis anchors the hem. The upper ends fade into the chest.
      if(y>.105&&y<.536){
        const fold=fabric[x<0?0:1];
        const flank=smooth((Math.abs(x)-.037)/.103);
        const gather=smooth((y-.113)/.060)*(1-smooth((y-.266)/.133));
        const flankFold=(.032*sin(66*y-28*Math.abs(x)+phase)
          +.014*cos(109*y+32*x-.7*phase))*flank;
        const crease=gather*(flankFold+.016*sin(y*86+14*x+phase)
          *(1-smooth((y-.159)/.067)));
        pos[i]*=1+crease;
        pos[i+2]*=1+crease;
        if(paint[v/2]===0){
          // Tonal fabric valleys persist in the reduced software palette.
          const dye=1+clamp(3.7*crease,-.16,.09);
          rgb[i]*=dye;rgb[i+1]*=dye;rgb[i+2]*=dye;
        }
        if(follow>0)joints[v]=fold.key;
        else{
          joints[v+1]=fold.key;
          weights[v+1]=1-smooth((y-.363)/.173);
          weights[v]=1-weights[v+1];
        }
      }
      if(y>.666 && paint[v/2]===1){
        // A band of bounced warm colour below the jaw separates chin and neck.
        const occlusion=smooth((y-.666)/.071);
        rgb[i]*=1-.32*occlusion;rgb[i+1]*=1-.51*occlusion;rgb[i+2]*=1-.51*occlusion;
      }
    }else{
      const part=b>=16?5:(b-2)%6;
      if(part===0){
        // Lift the hem and cut it up toward the outside of each thigh.
        const outer=clamp((b===2?-x:x)/.121);
        const hem=clamp((y-.043)/.061)*clamp((.421-y)/.296);
        const quad=smooth((y+.012)/.203), full=1-smooth((y-.212)/.27);
        pos[i]=x*frame*(.83+.157*quad+.026*full);
        pos[i+1]=(y+.076*hem+.017*outer*outer*hem)*(thighLength/.493);
        pos[i+2]=z*(1+.04*build)*(.867+.138*quad+.033*full);
      }else if(part===1){
        const calf=1-clamp(Math.abs(y-.271)/.151);
        pos[i]=x*frame*(.854+.136*calf);
        pos[i+1]=y*(.535/.466);
        pos[i+2]=z*(1+.041*build)*(.895+.132*calf);
      }else if(part===2){
        pos[i]=x*.875;
        pos[i+1]=-.1+(y+.1)*.91;
        pos[i+2]=z*.88;
      }else if(part===3){
        const delt=smooth((y-.21)/.126);
        pos[i]=x*muscleScale*(.746-.009*delt);
        // Round down the cap rather than bulging above the collar.
        pos[i+1]=(y-.205*Math.max(0,y-.332))*(armLength/.355);
        pos[i+2]=z*muscleScale*(.753-.002*delt);
      }else if(part===4){
        pos[i]=x*(.724+.057*build);
        pos[i+1]=y*(foreLength/.324);
        pos[i+2]=z*(.752+.059*build);
      }else{
        pos[i]=x*.875;pos[i+1]=y*.88;pos[i+2]=z*.88;
      }
      paint[v/2+1]*=.91;
    }
  }
  bones.push(eyes,mouth);
  for(const {hand,fingers,tips} of limbs){
    hand.add(fingers);fingers.add(tips);
    bones.push(fingers,tips)
  }
  // Append after the hands, preserving all previous joint indices.
  bones.push(pelvis,pupils,brows,sweat,...fabric);
  const g=new T.BufferGeometry();
  g.setIndex(index);
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4));
  g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  g.setAttribute('paint',new T.Float32BufferAttribute(paint,2));
  g.computeVertexNormals();
  const mesh = new T.SkinnedMesh(g,material);
  mesh.name = data.name;
  mesh.add(...bones.slice(0,14),pelvis);
  head.add(eyes,mouth,brows,sweat);eyes.add(pupils);torso.add(...fabric);
  mesh.bind(new T.Skeleton(bones));
  // The ink pass only needs the silhouette, not the embroidery and facial hatching.
  const silhouette=new T.BufferGeometry();
  for(const key of Object.keys(g.attributes))silhouette.setAttribute(key,g.attributes[key]);
  const border=[];
  for(let i=0;i<index.length;i+=3)if(paint[index[i]*2+1]>0)border.push(index[i],index[i+1],index[i+2]);
  silhouette.setIndex(border);
  const lineArt=new T.SkinnedMesh(silhouette,ink);
  lineArt.name='Ink';
  lineArt.bind(mesh.skeleton,new T.Matrix4());
  lineArt.frustumCulled=false;
  lineArt.boundingSphere=new T.Sphere(vec(0,1,0),1.7);
  mesh.add(lineArt);
  mesh.frustumCulled=false;
  const scale=(data.height||198)/200;
  mesh.scale.setScalar(scale);
  mesh.userData.frame=frame;
  return {mesh,torso,pelvis,pupils,fabric,build,breathPhase:phase,sockets,hipWidth,head,limbs,scale,silhouette,expression,id:data.id,kit,team};
}

// Reusable scratch vectors keep animation allocation-free. Each pose is solved
// in the athlete's local basis. The only world-space targets are planted feet.
const ray=vec(), axisToEnd=vec(), aim=vec(), anchor=vec(), ankle=vec(), knee=vec();
const shoulder=vec(), wrist=vec(), palm=vec(), pole=vec(), elbow=vec(), localBall=vec();
const priorHand=new T.Quaternion(),deltaHand=new T.Quaternion();
const hinge=vec(),untwist=new T.Quaternion();
function segment(b,from,to,len) {
  ray.subVectors(to,from);
  const d=ray.length();
  b.position.copy(from);
  b.quaternion.setFromUnitVectors(yAxis,ray.multiplyScalar(1/(d||1)));
  b.scale.y=d/len;
}
// Keep the painted patella and the shin facing the same sagittal
// plane as the knee. Mapping only the long axis can turn the fabric
// and the calf toward the camera when the thigh is driven forward.
function alignLeg(bone,amount){
  ray.copy(hinge).applyQuaternion(untwist.copy(bone.quaternion).invert());
  bone.rotateY(Math.atan2(-ray.z,ray.x)*amount)
}
function bend(result,origin,end,pole,a,b,previous=null,dt=0,extension=0) {
  axisToEnd.subVectors(end,origin);
  const len=axisToEnd.length()||.001;
  axisToEnd.multiplyScalar(1/len);
  // Preserve a small amount of knee flex as the heel reaches forward.
  // A hard clamp at full extension makes the knee pop twice per stride.
  let d=clamp(len,Math.abs(a-b)+.004,a+b-.0001);
  if(!previous&&d>a+b-.102)d=blend(a+b-.102+.084*(1-Math.exp(-(d-a-b+.102)/.084)),d,extension);
  const m=(a*a-b*b+d*d)/(2*d);
  pole.addScaledVector(axisToEnd,-pole.dot(axisToEnd)).normalize();
  if(previous){
    // At the crossover the wrist can pass directly in front of the
    // preferred elbow direction. Parallel-transport the preceding bend
    // onto the new arm plane to avoid a one-frame 180 degree elbow flip.
    previous.addScaledVector(axisToEnd,-previous.dot(axisToEnd));
    if(previous.lengthSq()>.0001){
      previous.normalize();
      const angle=Math.atan2(ray.crossVectors(previous,pole).dot(axisToEnd),previous.dot(pole));
      const step=Math.min(PI,dt*16.3);
      if(Math.abs(angle)>step)pole.copy(previous).applyAxisAngle(axisToEnd,clamp(angle,-step,step));
    }
    previous.copy(pole);
  }
  result.copy(origin).addScaledVector(axisToEnd,m).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-m*m)));
}
const easeAngle=(a,b)=>Math.atan2(sin(b-a),cos(b-a));
const smooth=n=>{n=clamp(n);return n*n*(3-2*n)};
const attenuate=(rate,dt)=>1-Math.exp(-rate*dt);

// Rotate around a knuckle while keeping the bind pose at the origin.
function fold(b,y,angle){
  b.rotation.x=-angle;
  b.position.set(0,y*(cos(angle)-1),-y*sin(angle))
}

function animate(r,p,ball,owns,dt,time,shadow,feed,carrier,serve,players,swatFlight) {
  const {mesh,torso,pelvis,sockets,hipWidth,head,limbs,scale}=r;
  const {x,z,vx,vz,action}=p, jump=p.jump||0;
  const speed=Math.hypot(vx,vz), facing=Math.atan2(p.fx,p.fz);
  const reset=!r.ready||time<r.lastTime||Math.abs(x-r.x)+Math.abs(z-r.z)>3.2||
    ((action==='freeReady'||action==='dead')&&action!==r.previous&&Math.hypot(x-r.x,z-r.z)>.46);
  const shoot=action==='shoot', pass=action==='pass', block=action==='block';
  // Once the jumpers are back on their feet the simulation starts their
  // run upcourt while the tapped ball is still travelling to the guard.
  const tip=action==='jumpball'&&p.tip?.t<.405?p.tip:null;
  const tipT=tip?.t??-2;
  // Centre jump: settle on two feet, dip with the referee's toss, then
  // extend one hip and the reaching shoulder through the tap.
  const coilTip=tip?smooth((tipT+.73)/.23)*(1-smooth((tipT+.48)/.195)):0;
  const reachTip=tip?smooth((tipT+.415)/.345)*(1-smooth((tipT-.066)/.284)):0;
  const tipSide=tip?.side===-1?-1:1;
  const protect=action==='screen', reach=action==='catch'||serve, defending=action==='defend'&&!serve;
  const freeReady=action==='freeReady', dead=action==='dead'&&!feed;
  const freeLine=freeReady||!!p.freeThrow&&shoot;
  const stopped=dead||freeLine;
  const dribble=owns&&!shoot&&!pass&&!reach&&!stopped;
  const style=p.style||p.finish||'';
  const reverse=shoot&&style==='reverse', floater=shoot&&style==='floater';
  const double=shoot&&(style==='double'||p.finish==='double');
  const alley=shoot&&style==='alley', twohand=shoot&&style==='twohand';
  const hammer=shoot&&style==='dunk', alt=shoot&&p.shotForm===1;
  const slam=alley||twohand||hammer, lob=pass&&style==='alley';
  const dunk=shoot&&(p.finish==='dunk'||slam);
  const finish=shoot&&(double||dunk||reverse||floater||p.finish==='layup'||style==='layup');
  const fade=shoot&&style==='fade', pullup=shoot&&style==='pullup';
  const stepback=shoot&&style==='stepback';
  const jumper=shoot&&!finish&&!freeLine;
  const crane=fade&&alt, high=jumper&&alt&&!fade;
  const cock=hammer&&alt, behindHead=twohand&&alt;
  const glass=shoot&&style==='layup'&&alt;
  // Simulation hands off ownership before the renderer sees the contact
  // frame. Retain the final grip until the ball actually starts its arc.
  if(shoot&&p.releaseAge>0&&Math.abs(p.duration-p.anim-p.releaseAge)<.0001)owns=true;
  const bounce=pass&&style==='bounce', overhead=pass&&(style==='overhead'||lob);
  const cross=dribble&&p.move==='cross', between=dribble&&p.move==='between';
  const spin=dribble&&p.move==='spin',behind=dribble&&p.move==='behind';
  const handle=cross||between||behind||spin;
  const t=handle?clamp(p.moveT||0):0;
  const from=p.moveFrom===-1?-1:1;
  // A move has a plant, a low transfer through the opposite hip, then a push-off.
  // These phases are driven by simulation time even in slow motion.
  const plant=smooth(t/.285)*(1-smooth((t-.59)/.39));
  const unload=smooth((t-.49)/.315)*(1-smooth((t-.8)/.2));
  // Ease out of the lunge before the second hand meets the rising
  // bounce so the receiving shoulder does not overtake the ball.
  const clearance=1-.82*smooth((t-.384)/.29);
  const wrongfoot=from*(1-2*smooth((t-.232)/.464))*plant;
  const transfer=from*(1-2*smooth((t-.338)/.326))*plant;
  if(reset){
    r.specialty=signature(p.data);
    r.ready=true; r.yaw=facing; r.speed=speed; r.vx=vx; r.vz=vz; r.guard=+defending;
    r.jump=jump; r.land=1;r.apex=jump; r.load=0; r.lean=.1; r.turn=0; r.roll=0; r.pitch=0; r.gaze=0;
    r.hip=1.117; r.weight=0; r.side=0; r.accel=0; r.cut=0; r.dribble=+dribble;
    r.direction=1;r.lateral=0;r.footwork=0;r.previous=action;r.age=0;
    r.phase=(.129*p.slot+.262*p.team+.07)%1;
    r.offball=r.receive=r.offer=r.handBias=r.shade=undefined;
    r.lastMark=r.delayLength=r.wrongSide=r.touchdown=0;
    r.slow=0;r.ft=+freeLine;r.inbound=false;r.falling=false;r.support=0;
    for(const limb of limbs){limb.planted=false;limb.lockX=limb.lockZ=0;limb.step=0;limb.escape=false;limb.release=limb.rock=0}
  }
  const k=reset?1:attenuate(13,dt), quick=reset?1:attenuate(23,dt), soft=reset?1:attenuate(8.7,dt);
  const battery=clamp((100-(p.energy??100))*.01);
  r.ft=blend(r.ft,+freeLine,quick);
  if(action!==r.previous) {r.inbound=pass&&r.previous==='freeReady';r.previous=action;r.age=0}
  else r.age+=dt;
  const age=p.duration&&p.anim>0?p.duration-p.anim:r.age;
  const ratio=p.duration&&p.anim>0?clamp(age/p.duration):clamp(age/.72);
  const hop=stepback&&age<.31;
  const airborne=hop?0:smooth(jump/.27);
  // The collision normal is in court space. Filter it there, so a pivot
  // under contact keeps the same opponent on the same side of the body.
  const grounded=1-airborne;
  const control=shoot||pass||handle||stopped||!!tip;
  const pressure=clamp(p.contact||0), strike=clamp(p.impact||0);
  const px=p.pushX||0,pz=p.pushZ||0;
  const recoil=reset?1:attenuate(31,dt);
  r.hitX=blend(reset?0:r.hitX,px*strike,recoil);
  r.hitZ=blend(reset?0:r.hitZ,pz*strike,recoil);
  r.pressX=blend(reset?0:r.pressX,px*pressure,k);
  r.pressZ=blend(reset?0:r.pressZ,pz*pressure,k);
  r.box=blend(reset?0:r.box,control||owns?0:clamp(p.boxout||0),quick);
  r.board=blend(reset?0:r.board,control?0:clamp(p.rebound||0),quick);
  const board=control?0:r.board;
  const secure=owns?board:0;
  const box=r.box*grounded*(1-board)*(1-Number(owns));
  const absorb=control?.18:1;
  const brake=absorb*grounded*clamp(p.brake||0);
  const change=absorb*grounded*clamp(p.cut||0);
  // Stance and release signatures are deterministic for each player.
  const jersey=p.data.no??p.slot;
  const big=(p.data.pos??p.slot)>=3;
  const leadSide=(jersey+p.slot)%2===0?1:-1;
  const flair=sin(jersey*2.177+.91*p.slot);
  const special=Number(r.specialty===(handle?p.move:style));
  const handSide=dunk?1:shootingHand(p.data);
  const shotHand=reverse?-handSide:handSide;
  const euro=shoot&&style==='euro',postShot=shoot&&style==='post',pumpShot=shoot&&style==='pump';
  // Both hands stay on the gather until the long step or shoulder pivot ends.
  const uncradle=euro?smooth((age-.42)/.188):postShot?smooth((age-.477)/.19):
    double?smooth((age-.296)/.159):smooth((age-.028)/.206);
  const toss=p.releaseAge>0?p.releaseAge:p.releasePlan||(stepback?.57:alley?.42:twohand?.4:double?.51:dunk||reverse?.38:fade||style==='layup'?.31:floater?.29:.274);
  // The step-back has a separate push, retreat and two-foot gather before
  // the vertical jump. The ball stays under the right hip until the plant.
  const retreat=stepback?smooth(age/.046)*(1-smooth((age-.332)/.127)):0;
  const backDrive=stepback?smooth((age-.019)/.101)*(1-smooth((age-.188)/.118)):0;
  const replant=stepback?smooth((age-.178)/.113)*(1-smooth((age-.331)/.108)):0;
  const gather=stepback?smooth((age-.269)/.301):shoot?smooth(age/toss):0;
  const coil=stepback?replant:pumpShot?smooth((age-.24)/.18)*(1-smooth((age-.49)/.15)):
    euro||postShot?smooth((age-(euro?.293:.38))/.167)*(1-smooth((age-(euro?.457:.585))/.141)):shoot?smooth(age/.048)*(1-smooth((age-.066)/.096))*(1-airborne):0;
  const snap=shoot?smooth((age-toss+.008)/(jumper?.088:.126)):0;
  const flexWrist=jumper?smooth((age-toss+.012)/.086):0;
  const armHold=jumper?smooth((age-toss-.145)/.238):0;
  const highKnee=crane?smooth((age-.052)/.185)*(1-smooth((age-.422)/.229)):0;
  const loadArm=(cock||behindHead)?smooth((age-.053)/.171)*(1-smooth((age-.281)/.116)):0;
  const settle=shoot?smooth((ratio-.716)/.28):0;
  // A lob is met in flight. Catch the descending ball first, rotate the
  // chest toward the basket, then drive the wrist over the front iron.
  const intercept=alley?smooth(age/.196)*(1-smooth((age-.257)/.147)):0;
  const slamLoad=twohand?smooth((age-.052)/.201)*(1-smooth((age-.259)/.132))*(alt?1.14:.42):0;
  const tallReach=twohand&&owns?smooth(((ball.y-jump)/scale-2.453)/.165):0;
  const rimPull=slam?smooth((age-toss+.074)/.128)*(1-smooth((age-toss-(twohand?.167:.112))/.197)):0;
  // Reactions are timed from the actual call. Always yield to a live
  // catch, a launch or a contested rebound before posing the shoulders.
  const reaction=p.reaction, mood=reaction?.kind;
  const since=reaction?time-reaction.at:-1, part=since/(reaction?.life||1);
  let act=part<=0||part>=1||owns||feed||shoot||block||pass||reach||freeLine||protect||jump>.035?0:
    smooth(since/.19)*smooth((reaction.life-since)/.23)*(1-smooth(board/.36));
  const partner=act&&mood==='five'?players.find(v=>v.data.id===reaction.mate):null;
  if(partner){
    const gap=Math.hypot(x-partner.x,z-partner.z);
    act*=1-smooth((gap-1.25)/.32);
    if(partner===carrier||partner.jump>.06||partner.reaction?.mate!==p.data.id)act=0;
  }
  const raised=mood==='pump'||mood==='chest';
  r.scorerReaction=clamp(p.scorerReaction||0);
  r.faceTime=time;
  r.faceEffort=clamp(Math.max(airborne,rimPull,board,battery,strike));
  const shout=Math.max(r.scorerReaction,raised?act*(1-smooth((part-.31)/.4)):0);
  r.expression(action,time,Math.max(airborne,rimPull,board),strike,battery,shout);
  const swingThrough=slam?smooth((age-toss+.016)/.211)*(1-smooth((age-toss-.243)/.195)):0;
  if(shoot&&!finish&&!owns) r.follow=.91-.42*armHold;
  else r.follow=blend(reset?0:r.follow||0,0,attenuate(action==='idle'?7.9:15,dt));
  const airtime=shoot?smooth((age-(stepback?.322:euro?.47:pumpShot?.54:postShot?.61:0))/.17)*(1-settle):0;
  const accent=special*airtime;
  // The second extension of the double clutch starts after a pronounced tuck.
  const fake=double?smooth(age/.127)*(1-smooth((age-.133)/.156)):0;
  const tuck=double?smooth((age-.134)/.145)*(1-smooth((age-.307)/.169)):0;
  const second=double?smooth((age-.316)/.185)*(1-settle):0;
  const passing=pass&&(!(p.reach>0)||!!p.style);
  const send=passing?smooth(age/(lob?.24:overhead?.208:.185)):0;
  const stridePass=passing?smooth(age/.177)*(1-smooth((ratio-.48)/.52)):0;
  const drivePass=passing?smooth((age-.064)/(lob?.176:.124))*(1-smooth((ratio-.646)/.354)):0;
  // Short, spring-damped flexion on landing. Do not snap a planted knee straight.
  if(r.jump>.001&&jump<=.001)r.land=0;
  else r.land+=dt;
  const land=clamp(r.land/(big?.354:.305));
  if(jump>r.jump&&r.jump<=.001)r.apex=jump;
  r.apex=Math.max(r.apex,jump);
  const impactScale=.77+.37*smooth((r.apex-.12)/.59);
  const compression=sin(land*PI)*(1-land)*(stepback&&age<.54?.62:1.73*impactScale);
  if(jump>.09)r.touchdown=crane?-handSide:shoot?shotHand:leadSide;
  // Recover on a staggered base after a shot, closeout or rebound.
  // Keep that base through the first compression even if action has
  // already changed. The short hop of a step-back has its own landing.
  if(jump>r.jump+.001||hop)r.falling=false;
  if(!hop&&r.jump>.12&&jump<r.jump-.0001)r.falling=true;
  // Brace before the sole reaches the court. Keep the landing base until
  // the weight transfer has finished, including when the play changes.
  const brace=r.falling?smooth((.245-jump)/.23)*(jump>.001?1:1-smooth(r.land/.102)):0;
  const landing=r.falling?smooth((.39-jump)/.35)*(1-smooth((r.land-.054)/.151)*Number(jump<.001)):0;
  const leadLanding=-(r.touchdown||1);
  const support=Number(limbs[1].planted)-Number(limbs[0].planted);
  r.support=blend(r.support,support*grounded*(1-smooth((speed-.46)/2.31)),k);
  r.jump=jump; r.x=x;r.z=z; r.lastTime=time;
  r.speed=blend(r.speed,speed,k);
  // Let a closeout run wind down before extending a hand. A defender
  // sprinting back in transition needs both arms to run.
  r.guard=blend(r.guard,defending?1-smooth((r.speed-2.83)/1.37):0,k);
  r.dribble=blend(r.dribble,+dribble,k);
  const guard=r.guard, flex=smooth(r.speed/6.1), moving=smooth(r.speed/1.38);
  // Once fooled by a change of direction a defender commits to the first
  // shoulder, plants the outside foot, then recovers instead of freezing.
  const penalty=p.mark||0;
  if(penalty>(r.lastMark||0)+.032) {
    r.delayLength=penalty;
    r.wrongSide=((ball.x-x)*p.fz-(ball.z-z)*p.fx)<0?-1:1;
  }
  r.lastMark=penalty;
  const stumble=guard*sin(PI*clamp(penalty/(r.delayLength||1)));
  const stumbleSide=stumble*(r.wrongSide||1);
  const actionLock=shoot||pass||block||protect||reach||stopped||!!tip;
  // At a dead ball, winded players take a moment before resting both
  // palms on their knees. Always leave the inbounder and receiver free.
  const spent=smooth((battery-.213+.054*flair)/.207);
  const resting=dead&&!owns&&!feed&&speed<.34&&(!act||mood==='listen');
  const restTarget=resting?spent*smooth((r.age-.22-.095*flair)/.55):0;
  const rest=r.rest=blend(reset?0:r.rest,restTarget,resting?soft:quick);
  // The head acquires the target first. The torso follows, then the feet.
  // Blend unit vectors instead of signed angles, avoiding 180-degree flips.
  const lead=actionLock||owns||defending||Number.isFinite(p.turnRate)?0:smooth((speed-1.1)/2.6)*.76;
  const inv=1/(speed||1);
  const ballRange=Math.hypot(ball.x-x,ball.z-z);
  const pursue=owns?0:board*smooth((ballRange-.13)/.49);
  const targetYaw=Math.atan2(
    blend(p.fx,vx*inv,lead)*(1-pursue)+(ball.x-x)*pursue/(ballRange||1),
    blend(p.fz,vz*inv,lead)*(1-pursue)+(ball.z-z)*pursue/(ballRange||1));
  const error=easeAngle(r.yaw,targetYaw);
  const maxTurn=(owns?17:shoot||pass?15.4:11.6)*dt;
  // The spin already has a simulation-time rotation curve. A second
  // layer of easing would leave the receiving wrist behind the new hip.
  r.yaw+=spin||postShot&&owns?error:clamp(error*(owns?quick:k),-maxTurn,maxTurn);
  const C=cos(r.yaw), S=sin(r.yaw);
  const hitSide=(r.hitX*C-r.hitZ*S)*absorb,hitFront=(r.hitX*S+r.hitZ*C)*absorb;
  const pressSide=(r.pressX*C-r.pressZ*S)*absorb,pressFront=(r.pressX*S+r.pressZ*C)*absorb;
  const impact=Math.hypot(hitSide,hitFront);
  // Preserve the direction of a sudden hit after the physics impulse
  // decays. Buckle, reach out, then take the weight on the outside foot.
  const knock=actionLock||owns||feed||board>.24?0:smooth((strike-.45)/.45)*grounded;
  if(reset||actionLock||owns||feed){r.shock=0;r.stagger=0;r.forceX=0;r.forceZ=0}
  if(knock>r.shock){
    r.shock=knock;
    r.forceX=px;r.forceZ=pz;
  }else r.shock*=Math.exp(-dt*5.7);
  const stagger=r.stagger=actionLock||owns||feed?0:blend(r.stagger,r.shock,quick)*grounded;
  const spillX=(C*r.forceX-S*r.forceZ)*stagger,spillZ=(S*r.forceX+C*r.forceZ)*stagger;
  const contactLoad=clamp(pressure*.72+impact*.46)*grounded*absorb;
  const braceLoad=clamp(contactLoad+.73*box+.49*secure*grounded);
  const slide=(C*vx-S*vz)*inv,forward=(S*vx+C*vz)*inv;
  r.lateral=blend(r.lateral,slide,k);
  r.direction=blend(r.direction,forward,k);
  // Respond to acceleration and braking with a weight transfer, then recover.
  const ax=(vx-r.vx)*9.5, az=(vz-r.vz)*9.5;
  r.vx=blend(r.vx,vx,soft); r.vz=blend(r.vz,vz,soft);
  r.side=blend(r.side,clamp((C*ax-S*az)/18,-1,1),k);
  r.accel=blend(r.accel,clamp((S*ax+C*az)/22,-1,1),k);
  r.cut=blend(r.cut,clamp(Math.max(change,brake,Math.abs(r.side)*.86+Math.max(0,-r.accel)*.83)),k);
  const plantSide=clamp(r.side*2.3,-1,1)*change;
  const launch=clamp(r.accel*1.4)*grounded*(1-guard)*absorb;
  r.footwork=blend(r.footwork,clamp(Math.abs(error))*(1-moving),k);
  const effort=stopped?0:clamp(moving+r.footwork*.68), turnStep=r.footwork*.66;
  // Stride distance and foot speed share one clock. Treat lateral movement
  // as a slide even when the player is a cutter rather than a defender.
  const sideSpeed=Math.abs(r.lateral), shuffle=smooth((sideSpeed-.18)/.77);
  const glide=shuffle*moving;
  // A defensive slide has a much shorter recovery than a run. The lead
  // foot opens a lane, the rear foot follows without meeting its heel.
  const slideWeight=glide*(1-airborne)*(1-plant)*(1-retreat)*(1-Number(shoot));
  const back=smooth((-r.direction-.24)/.67)*moving;
  // Guards take shorter steps. A second, jersey-specific variation
  // links cadence, knee lift and shoulder swing to each athlete.
  const rhythmBias=.034*flair-.049*r.build-.033*battery;
  const beat=(blend(.708+.09*moving*(1-flex)*(1-guard)+flex*1.33+.307*moving+.147*guard+.14*back+
    .059*sin(1.28*p.slot+2.5*p.team),1.17+.576*r.speed,glide)+.147*change+.073*launch)*(1+rhythmBias*moving*(1-.73*guard));
  // A moving crossover covers several metres at pace. Keep cycling the
  // legs under the transfer instead of carrying a wide split downcourt.
  const runningMove=smooth((r.speed-.46)/2.01);
  const cadence=stopped?0:beat*clamp(r.speed*1.47+turnStep)*(1-.94*airborne)*(1-.42*plant*(1-runningMove));
  r.phase=(r.phase+dt*cadence)%1;
  const stride=r.speed/(beat*scale);
  const stance=clamp(Math.min(.51-.252*flex+.032*guard,
       (.746-.446*shuffle)/(stride+.001)),.217,.54);
  const center=TAU*(r.phase-.5*stance), beat2=cos(center*2);
  // While settling or pivoting, pick up one foot only when its intended
  // footprint has moved. Keeping both heels on the floor while yawing the
  // mesh causes the characteristic sideways slide of an in-place turn.
  const runningTakeoff=finish&&!twohand&&!alley&&!postShot&&!euro&&age<.202;
  const plantedIdle=stopped||jump<.004&&!runningTakeoff&&!handle&&!stepback&&!euro&&!postShot&&!passing&&!protect&&
    (r.speed<.53||r.slow&&r.speed<.79)&&speed<.96;
  r.slow=+plantedIdle;
  const rhythm=time*(3.9+.26*p.slot)+p.slot*3.4+p.team*1.82;
  const breathWave=sin(time*(4.47+r.breathPhase*.116)+r.breathPhase);
  const breathe=blend(sin(rhythm*.72),breathWave*1.7,spent), shift=sin(rhythm*(stopped||!dribble&&!actionLock?.566:1.25));
  const prepare=shoot||block?(1-smooth(age/.19)):pass?.46*(1-smooth(age/.24)):0;
  const carry=r.dribble;
  // Signed offset in the carrier's basis remains stable during hard turns.
  // The off hand begins protecting the ball as the bounce crosses the body.
  const ballSide=(ball.z-z)*p.fx-(ball.x-x)*p.fz;
  const rightHand=handle?.5+.5*from*(1-2*smooth((t-.378)/.228)):
    (dribble||owns&&reach)?(p.hand===-1?0:p.hand===1?1:smooth(.5+ballSide*2.7)):1;
  r.handBias=blend(r.handBias??rightHand,rightHand,quick);
  const handSign=r.handBias*2-1;
  const dip=carry*smooth((ball.y-.19)/.89);
  // Load the forward leg during a low stationary bounce instead of
  // standing on rigid stilts and pumping only the dribbling arm.
  const ballLoad=carry*(1-plant)*(1-moving)*grounded*(1-dip);
  const ready=(1-moving)*(1-airborne);
  const steady=1-smooth((r.speed-.22)/2.66);
  const liveReady=steady*(1-airborne)*(1-plant);
  const faceUp=carry*liveReady;
  const free=!actionLock&&!owns&&!defending;
  r.offball=blend(r.offball??+free,+free,k);
  const option=r.offball*liveReady*(1-guard)*(1-moving);
  const onBall=guard*smooth((3.86-ballRange)/2.36);
  const shade=guard*liveReady;
  const flank=clamp(((ball.x-x)*C-(ball.z-z)*S)*1.79,-1,1);
  r.shade=blend(r.shade??leadSide,clamp(flank+.31*leadSide,-1,1),soft);
  const markSide=r.shade;
  // Read the actual passer and target. Non-receivers keep moving
  // through the lane instead of all calling for every pass in sync.
  const offering=feed>0&&!owns&&!actionLock?feed:0;
  r.offer=blend(r.offer??offering,offering,reset?1:attenuate(offering>r.offer?17:10,dt));
  const showHand=r.offer*(1-guard)*(1-airborne);
  const pressureHand=smooth((4.06-ballRange)/2.66);
  const alert=carrier?.action==='shoot'||carrier?.action==='pass';
  // A high hand tracks the release briefly instead of dropping on the
  // very tick possession changes. Catch anticipation uses the receiving
  // pocket in the passer's flight plan, never the ball still metres away.
  const highHand=guard*pressureHand*(alert?1:0);
  const contest=r.contest=blend(reset?highHand:r.contest,highHand,highHand>r.contest?quick:soft);
  const catchWindow=feed>0&&reach&&!owns&&swatFlight?.to===p.slot+5*p.team&&
    swatFlight.style!=='alley'&&!swatFlight.intercepted&&Number.isFinite(swatFlight.y);
  const timeLeft=catchWindow?swatFlight.duration-swatFlight.time:1;
  const cushion=owns&&reach&&!serve&&board<.15?1-smooth((p.catchBlend||0)/.87):0;
  const drawIn=r.drawIn=blend(reset?0:r.drawIn,cushion,quick);
  const shield=faceUp*handSign;
  const split=shade*(.58*leadSide+.42*markSide);
  const power=euro||postShot?smooth((age-(euro?.45:.63))/.24)*(1-settle):finish?smooth(ratio/.34)*(1-smooth((ratio-.56)/.4)):0;
  const stopJump=pullup?(1-smooth(age/.224)):0;
  const shotArch=(fade?-.295-.046*special-.144*highKnee:reverse?-.226:stepback?-.167-.045*special:
    twohand?.188:alley?.203:dunk?.173:floater?.102:pullup?.024:0)*airtime
    -.192*slamLoad-.191*intercept+.04*rimPull-.369*swingThrough+.079*tallReach
    -(cock?.393:behindHead?.136:0)*loadArm-.084*Number(high)*airtime;
  const openShot=(reverse?-.496:twohand?.036:alley?.296:dunk?.342:floater?.169:
    fade?.305:stepback?.246:postShot?.086:finish?.293:.128)*airtime*handSide;
  const driveTurn=(spin?.079:behind?-.79:between?.427:.282+.139*special)*transfer;
  const load=plant*(between?.262:behind?.149:.207)*(1-.8*smooth((t-.527)/.286));
  const dipPass=overhead?-.039*stridePass:(bounce?.107:.044)*stridePass;
  // A walk vaults over a planted foot. Running instead compresses the
  // support leg at mid-stance. Blend the two around the jog transition.
  // Contact and rebound weights decay continuously after the play.
  // The relaxed stance must recover with them, even at a nonzero tail.
  const easy=free||dead?1-clamp(board+box):0;
  r.easy=blend(reset?easy:r.easy,easy,quick);
  const stroll=r.easy*(1-guard)*(1-carry)*(1-smooth((r.speed-1.44)/1.54))*
    (1-braceLoad)*(1-r.cut)*(1-glide)*(1-prepare)*(1-showHand)*(1-airborne);
  const base=1.124-.219*rest-.118*stagger+(.053-.008*moving)*stroll+.013*(1-stroll)*(1-braceLoad)-.095*guard-.052*flex-.039*carry-.046*Number(protect)
    -.061*r.cut-.056*prepare-.137*compression-.016*battery-load-dipPass-.085*stumble-.117*stopJump
    -.024*ballLoad-.036*faceUp-.026*onBall-.006*option-.018*showHand-coil*(pullup?.048:finish?.087:.081)
    -.052*brake-.023*change-.031*glide-.075*braceLoad-.048*box-.029*impact*grounded
    -.096*retreat-.017*backDrive-.041*replant-.057*coil*Number(twohand)-.054*brace-.044*drawIn;
  const bob=(2*stroll-1)*(.017+.023*flex-.011*guard)*moving*beat2+
    ready*(.006*breathe+.006*shift+.007*guard*sin(rhythm*2.7))+.014*dip;
  const ftGather=shoot?smooth(age/.29):0;
  const ftBase=1.026-.058*clamp((scale-.96)*10)+.014*flair-.013*breathe;
  const lineHip=blend(ftBase,1.145,ftGather)-.057*sin(PI*ftGather);
  const setHip=tip?1.038-.167*coilTip-.10*compression+.075*reachTip+.009*breathe:blend(base+bob,lineHip,r.ft);
  const hip=r.hip=blend(r.hip,blend(setHip,1.159+.024*power-.08*tuck+.097*tallReach,airborne),quick);
  const leanAngle=.054+.905*rest+.035*spent*(1-moving)+.247*spillZ-.037*flex*r.build-.027*stroll+.231*flex*(1-.77*glide)+.124*guard-.18*back+.106*carry+.095*ready*carry*(1-plant)+.076*r.accel+
    .136*compression+.079*brace+.036*drawIn+.052*prepare-.055*dip+.016*breathe+
    .075*onBall+.038*option+.047*showHand+.037*faceUp*(1-dip)
    +.104*launch-.138*brake+.075*box+.088*secure-.072*pressFront+.158*hitFront;
  const lower=(plant*(behind?.02:between?.157:.144)+.13*unload)*clearance+.111*stumble+
    .201*stopJump+.128*coil+.154*retreat-.361*backDrive+.089*replant;
  const throwLean=overhead?-.236*stridePass+.261*drivePass:(bounce?.271:.132)*drivePass;
  const airLean=.038-.091*power+shotArch+.334*tuck-.041*fake-.083*second
    -.126*board+.178*secure+.096*hitFront;
  r.lean=blend(r.lean,tip?.241+.257*coilTip-.177*reachTip+.137*compression:blend(blend(leanAngle+lower+throwLean,.16-.152*ftGather,r.ft),airLean,airborne),handle||double||slam||stepback?quick:k);
  // The shoulder counter-rotates with the opposite knee. Phase lead
  // compensates for damping in the wrist solver at sprint cadence.
  const swingWave=cos(TAU*r.phase+.37+1.12*flex)*r.direction;
  const jog=smooth((r.speed-1.28)/2.17);
  const sprint=smooth((r.speed-3.42)/3.28);
  const twist=-(.059+(.092+.022*flair)*jog+.025*sprint)*swingWave*moving*(1-.63*guard)*(1-plant);
  const carryTurn=.128*carry*handSign*(1-plant)+driveTurn;
  const shotTurn=openShot-.319*loadArm*Number(cock)+.317*rimPull*Number(hammer)
    +.168*highKnee-.162*Number(glass)*airtime-(.516+.098*special)*tuck+.11*second+.077*fake+.055*flair*airtime
    -.329*intercept+.142*swingThrough+accent*(twohand?.106*snap:.096);
  const shotTilt=twohand?.029*flair:-(.064+.117*power)*shotHand-.084*loadArm-.084*highKnee-.065*second+.189*tuck-.103*intercept;
  const readyAngle=-.414*shield+.247*split+option*leadSide*(.105+.056*flair)
    -.295*backDrive+.164*replant+(lob?.137*drivePass:0);
  r.turn=blend(r.turn,blend(twist+carryTurn+clamp(error,-1,1)*.32+readyAngle
    +ready*.033*shift+.207*drivePass+.29*stumbleSide-.182*pressSide+.27*hitSide
    +.21*box*leadSide+.127*plantSide,shotTurn+.21*board*leadSide+.13*hitSide,airborne),quick);
  r.roll=blend(r.roll,blend(-.288*spillX-r.lateral*flex*.14-.205*r.side+.033*swingWave*effort+
    .076*carry*handSign+(behind?.124:.214)*wrongfoot-.11*unload*from-.241*stumbleSide+
    .066*shield*(1-dip)-.067*split+.016*option*leadSide*shift
    -.211*hitSide+.103*pressSide-.084*plantSide-.056*r.support+.047*compression*leadLanding,
    shotTilt-.146*hitSide+.124*board*leadSide,airborne),handle||impact>.06?quick:k);
  if(tip){
    r.roll=blend(r.roll,tipSide*(-.142*reachTip+.029*coilTip),quick);
    r.turn=blend(r.turn,tipSide*(.23*reachTip-.102*coilTip),quick)
  }
  if(handle)r.roll*=1-.92*smooth((t-.55)/.21)*quick;
  const moveLoad=((between?-.087:-.128)*wrongfoot+.086*from*unload)*clearance;
  r.weight=blend(r.weight,(.093*spillX-.038*cos(center)*moving+.016*shift*ready+.052*r.side+moveLoad+.089*stumbleSide
    -.047*shield+.066*split+.036*option*leadSide+.059*hitSide-.039*pressSide+.036*plantSide
    +.048*r.support*(1-plant)+.028*compression*leadLanding+.02*handSign*ballLoad)
    *(1-airborne)+.068*tuck-.047*second-.089*retreat+.131*backDrive-.065*intercept,quick);
  mesh.position.set(x,jump,z);mesh.rotation.y=r.yaw;
  const throughLegs=between?smooth((t-.45)/.193)*(1-smooth((t-.731)/.218)):0;
  torso.position.set(r.weight,hip,-.058*guard-.044*carry-.032*compression-.018*drawIn-.017*brace+
    .083*drivePass-.052*plant+.071*unload+.113*Number(fade)*airtime+
    .075*throughLegs-.129*tuck+.037*Number(dunk)*airtime-.061*coil
    -.084*box-.042*brake+.067*hitFront-.044*pressFront+.044*launch
    -.036*backDrive-.059*replant+.023*rimPull-.074*swingThrough+.062*tallReach);
  if(tip)torso.position.z-=.059*(1-reachTip)+.076*coilTip;
  torso.scale.y=.962;
  torso.rotation.set(r.lean,r.turn,r.roll,'YXZ');
  // Compress folds on the inside of a turn and stretch the other flank.
  // Only scale around the centreline, keeping the two panels stitched.
  const puff=(.009+.027*battery)*breathe;
  // Cloth lags the torso on a hard stop. Re-seed the drape on replay seeks
  // and cuts so an old collision never leaks into a new possession.
  const tension=.032*moving*sin(center*2-.56)+.043*r.accel-.049*impact
    +.024*airborne-.023*compression+.017*rimPull;
  r.drape=blend(reset?tension:r.drape,tension,attenuate(13.7,dt));
  const billow=r.drape+.011*moving*sin(center*2+.41);
  const lift=.008*airborne+.010*rimPull+.004*board+.003*strike;
  const tug=clamp(r.roll+.57*r.turn,-.64,.64);
  for(let j=0;j<2;j++){
    const cloth=r.fabric[j],side=j?1:-1;
    const gather=side*(.041*tug+.017*r.side);
    cloth.scale.set(1+gather+.24*puff+.51*billow,1+.39*billow-.87*lift,1+puff+billow);
    cloth.position.y=.327*(1-cloth.scale.y)+lift;
    cloth.position.z=-.005*r.accel-.004*brake+.004*impact;
    cloth.rotation.z=-.076*tug-.017*r.side-.013*leadSide*rimPull;
    cloth.position.x=.327*cloth.rotation.z;
  }
  // A separate pelvis carries the leading thigh forward as the
  // shoulder on that side travels back. Keep the waistband continuous.
  const groundStride=moving*grounded*(1-plant)*(1-.84*glide);
  r.hipWave=blend(reset?twist:r.hipWave,twist,quick);
  pelvis.position.copy(torso.position);
  pelvis.scale.y=torso.scale.y;
  pelvis.rotation.set(r.lean*(.38+.28*airborne),r.turn*(.63-.38*groundStride)
    -.98*r.hipWave*groundStride, r.roll*.39+.041*cos(center)*groundStride,'YXZ');
  head.position.set(0,.758,.031).applyQuaternion(torso.quaternion).add(torso.position);
  const bx=ball.x-x,bz=ball.z-z;
  localBall.set((C*bx-S*bz)/mesh.scale.x,(ball.y-jump)/scale,(S*bx+C*bz)/scale);
  const watchBall=clamp(Math.atan2(localBall.x,localBall.z),-1.03,1.03);
  const ballDistance=Math.hypot(bx,bz);
  const approach=reset?0:clamp(((r.ballDistance??ballDistance)-ballDistance)/Math.max(.001,dt)*.12);
  r.ballDistance=ballDistance;
  const incoming=feed>0&&ball.owner<0&&localBall.z>0&&ball.y<2.35&&!shoot&&!pass&&!block?
    approach*smooth((2.8-ballDistance)/1.85):0;
  r.receive=blend(r.receive??0,incoming,quick);
  const tracking=alley&&!owns?.86*intercept:(owns||shoot||pass||block)?0:clamp((guard>.5?.38:.55)+.55*board+.32*box+.33*r.receive);
  const gazeTarget=blend(clamp(easeAngle(r.yaw,facing),-1.01,1.01),watchBall,tracking);
  r.gaze=blend(r.gaze,gazeTarget+.214*wrongfoot-.133*transfer+.076*from*unload,k);
  // Rotate both irises about the face centre as the head tracks the
  // receiver. The small residual gaze leads the slower neck rotation.
  r.pupils.rotation.y=clamp((watchBall*tracking-r.gaze)*.064,-.039,.039);
  r.pupils.position.y=clamp((ball.y-1.56)*tracking*.0011,-.0011,.0013);
  const lookUp=clamp((ball.y-1.6)/(ballDistance+.81),-.14,.52);
  r.pitch=blend(r.pitch,tip?-clamp(.092+lookUp*1.17,.035,.72):shoot||block?-.366-.125*power+.161*tuck+.197*retreat-.22*intercept+.388*rimPull+.256*swingThrough:
    lob?-.135-.167*drivePass:
    dribble?.04+.032*dip-.129*plant:blend(-lookUp-.057*flex-.185*board,.139,secure),quick);
  let nod=0,shake=0;
  if(act){
    if(mood==='miss'){nod=.32*act;shake=sin(part*10)*.31*act}
    else if(mood==='appeal'){nod=-.14*act;shake=sin(part*8)*.33*act}
    else if(mood==='listen'){
      nod=act*(.081+.13*Math.max(0,sin(since*2.08+jersey))**5);
      shake=act*.086*sin(since*1.45+flair);
    }else if(raised)nod=act*(-.166+.182*smooth((part-.28)/.19));
    else if(partner)shake=act*.58*clamp(easeAngle(r.yaw,Math.atan2(partner.x-x,partner.z-z)),-1,1);
  }
  head.rotation.set(r.pitch+.009*breathe+.05*impact+nod+rest*(.46+.038*breathe)+.126*spillZ,
    r.gaze*(1-.66*rest)-.061*hitSide+shake,.36*r.roll-.089*spillX,'YXZ');
  const width=.174-.031*stroll*moving+.111*guard+.053*Number(protect)-(.077*flex+.045*moving)*(1-guard)*(1-glide)+
    .078*faceUp+.043*onBall+.011*option+.039*compression
    +.048*braceLoad+.047*box+.031*brake+(.138-.084*guard)*glide;
  // Let the shoulder line settle below the collar on a walk. Blend it
  // out early enough for the receiving hand to lead into the catch.
  const settleShoulders=clamp(r.easy*(1-.82*smooth((r.speed-1.5)/2.6))*
    (1-showHand)*(1-guard)*(1-carry)*(1-airborne));
  // Allow for the thickness of a palm as it closes over a 25 cm ball.
  const gripX=.125/mesh.scale.x+.021;
  const gripY=.125/scale+.021;
  shadow(x+.07,z-.037,.73+airborne*.062,.49+guard*.08);

  for(let j=0;j<2;j++) {
    const limb=limbs[j],{s,thigh,lower,foot,arm,fore,hand}=limb;
    const right=s<0;
    const dominant=s===-shotHand, source=s===-from;
    const leadFoot=s*r.lateral;
    const u=(1+r.phase+j*.5-.043*glide*leadFoot)%1;
    const sweep=clamp((u-stance)/(1-stance));
    const recovery=sin(PI*sweep);
    // Sweep the shoe along a tangential arc with zero world velocity
    // at either end. The heel folds early and the shin unfolds late.
    const arc=.26*smooth(sweep)+.74*(sweep-sin(TAU*sweep)/TAU);
    // Accelerate at each end but maintain a more even speed across a
    // slide. A long sinusoidal recovery makes both ankles scissor under
    // the hips then rebound into a split as the other foot catches up.
    const edge=.138;
    const coast=sweep<edge?.5*sweep*sweep/edge:sweep>1-edge?
        1-edge-.5*(1-sweep)*(1-sweep)/edge:sweep-.5*edge;
    const curve=blend(arc,coast/(1-edge),slideWeight);
    const cycle=.5*stance-u+curve;
    const travel=cycle*stride;
    const gait=clamp((r.speed-.07)/.75);
    const pushOff=smooth((u/stance-.60)/.40)*(u<stance?1:1-smooth(sweep/.16))*gait;
    const strikeHeel=smooth((sweep-.67)/.19)*(1-smooth((sweep-.86)/.14))*gait;
    let contact=u<stance&&jump<=.005&&!reset;
    const height=blend(.114-.035*stroll+(.231+.027*flair-.039*battery)*flex-.041*guard,.102+.009*leadFoot,glide);
    const recoveryArc=recovery*(1+.25*cos(PI*sweep))*
        smooth(sweep/.118)*smooth((1-sweep)/.146);
    const lift=gait*height*recoveryArc*(1-.285*slideWeight);
    const maxSlide=Math.max(.11,width-.069-.073*slideWeight);
    const extensionLimit=blend(maxSlide,Math.min(maxSlide,.149),slideWeight);
    const sideReach=clamp(r.lateral*travel,-extensionLimit,extensionLimit);
    let fx=s*width+sideReach, fz=r.direction*travel-s*(.041*(1-flex)*(1-moving)+guard*.055);
    // Keep the dribbling lane outside the rear knee. The other foot is
    // already pointed into the drive. Defenders show a staggered lead foot.
    const stagger=.212*shield+.152*split+.126*option*leadSide;
    fz+=s*(stagger+.081*liveReady*(carry+guard+r.offball*(1-moving)));
    fz-=s*.078*compression*(r.touchdown||1);
    // Roll over the forefoot before the heel folds up. On a stop, lead
    // with the heel and get the outside shoe out beyond the centre of mass.
    const toePush=pushOff*(.092+.298*flex+.12*launch)*(1-.9*glide)*(1-.79*back)*(1-.8*brake)*(1-plant);
    const heelStrike=strikeHeel*(.109+.128*brake)*(1-glide)*(1-back)*(1-plant);
    let fy=.103+lift+turnStep*recovery*.075+.189*toePush+.075*heelStrike;
    let toeOut=.087*shade+(s*shield<0?.176:.021)*faceUp+.058*option;
    const outsidePlant=Math.max(0,-s*plantSide);
    const catchStep=Math.max(0,s*spillX)+Math.abs(spillZ)*(s===leadSide?.86:.12);
    const stepOut=(.062*braceLoad+.099*outsidePlant+.154*catchStep);
    fz+=spillZ*(s===leadSide?.216:.017);
    toeOut+=.156*catchStep;
    fx+=s*stepOut*(.74+.26*cos(TAU*u));
    fz+=.095*brake*(.39+.61*cos(TAU*u))-.088*launch*pushOff+
      s*(.152*box*leadSide+.069*pressSide+.096*hitSide);
    toeOut+=.123*outsidePlant+.098*braceLoad+.062*glide*leadFoot;
    if(grounded>.99&&(braceLoad>.39||brake>.52||compression>.12)&&effort<.31&&!reset)
      contact=true;
    // The driving foot brakes on the same side as the ball. The opposite
    // foot clears a path for the transfer, then takes the first attacking step.
    if(spin) {
      // Alternate the supporting toe as the player's back crosses the rim.
      // Do not spread both feet as in a front crossover on this turn.
      const weight=smooth(t/.13)*(1-smooth((t-.81)/.19));
      const pivot=smooth((t-.26)/.16)*(1-smooth((t-.48)/.12));
      const around=source?smooth((t-.45)/.31):smooth((t-.09)/.365);
      fx=blend(fx,s*(.173+.087*sin(PI*around)),weight);
      fz=blend(fz,(source?.173:-.197)*(1-2*pivot),weight);
      fy=blend(fy,.103+.157*sin(PI*around),weight);
      toeOut+=.138*weight;
      contact=!reset&&(source?t<.45:t>.455&&t<.75);
    } else if(postShot&&age<.78) {
      // Pivot on the inside toe. Only the outside shoe swings around,
      // first into the defender and then away for the hook.
      const swing=sin(PI*smooth(age/.401))+.81*sin(PI*smooth((age-.422)/.254));
      const set=smooth(age/.077)*(1-smooth((age-.681)/.099));
      fx=blend(fx,s*(dominant?.252+.099*swing:.163),set);
      fz=blend(fz,dominant?.14-.262*smooth(age/.396)+.303*smooth((age-.417)/.266):0,set);
      fy=blend(fy,dominant?.103+.174*swing:.103,set);
      contact=!reset&&(!dominant||swing<.085);
    } else if(euro&&age<.612) {
      // Two distinct contacts. Sell the wide strong-side step then
      // load the opposite foot and swing the shooting knee through.
      const step=smooth((age-(dominant?.012:.185))/(dominant?.144:.214));
      const push=smooth((age-(dominant?.236:.476))/(dominant?.199:.111));
      const load=smooth(age/.081)*(1-smooth((age-.493)/.119));
      const follow=dominant?smooth((age-.406)/.173):0;
      fx=blend(fx,s*(.169+.201*step*(1-push)),load);
      fz=blend(fz,-.21+.469*step-.502*push+.483*follow,load);
      fy=blend(fy,.103+.157*sin(PI*step)+.152*push+.097*follow,load);
      toeOut+=.226*load*step*(1-push);
      contact=!reset&&step>.987&&push<.025;
    } else if(handle) {
      const swingIn=source?smooth(t/.23):smooth((t-.04)/.315);
      const swingOut=source?smooth((t-.51)/.395):smooth((t-.715)/.285);
      const brace=swingIn*(1-swingOut);
      const split=between?smooth((t-.212)/.215)*(1-smooth((t-.554)/.212)):0;
      const anchorBias=brace*blend(1,split,runningMove);
      const reach=between?(source?-.407:.462):behind?(source?.162:-.138):
        source?.093-.278*smooth((t-.234)/.36):-.139+.371*smooth((t-.28)/.45);
      const spread=between?.311:behind?.267:source?.406:.345;
      // The leading shoe lands first. Give the ball the open lane
      // between the ankles until it clears the trailing leg.
      fx=blend(fx,s*spread,brace*(1-.68*runningMove*(1-split)));
      fz=blend(fz,reach+clamp((.49-t)*.57*speed,-.15,.15)*runningMove,anchorBias);
      fy=blend(fy,.103,anchorBias)+(.058*sin(PI*swingIn)+.102*sin(PI*swingOut))*(1-runningMove);
      toeOut=brace*(between?.227:source?.249:.056);
      contact=anchorBias>.89&&!reset||contact&&runningMove>.5&&split<.5;
    } else if(stepback&&age<.459) {
      // The left foot drives the retreat. The right shoe finds the floor
      // first and holds its spot while the left foot closes to shooting width.
      const rearReach=smooth((age-.045)/.139);
      const recover=smooth((age-.096)/.179);
      const plantZ=dominant?-.242-.172*rearReach+.481*replant:
        .308+.135*rearReach-.562*recover;
      const strideLift=dominant?.121*sin(PI*rearReach):.171*sin(PI*recover);
      fx=blend(fx,s*(.263-.063*replant+.04*backDrive),retreat);
      fz=blend(fz,plantZ,retreat);
      fy=blend(fy,.103+strideLift,retreat);
      toeOut+=.178*retreat-.112*replant;
      contact=!reset&&jump<.004&&(dominant?age>.188:age<.099||age>.275);
    } else if(runningTakeoff) {
      // The final step comes off the foot opposite the finishing hand.
      // Load it under the hip and raise the free knee before the body
      // starts climbing, rather than changing legs in mid-air.
      const load=smooth((age+.015)/.065)*(1-smooth((age-.103)/.099));
      const launch=smooth((age-.019)/.108);
      fx=blend(fx,s*(dominant?.14:.182),load);
      fz=blend(fz,dominant?.156+.124*launch:-.043-.162*launch,load);
      fy=blend(fy,.103+(dominant?.181*launch:0),load);
      toeOut=blend(toeOut,dominant?.038:.079,load);
      if(load>.44)contact=!dominant&&jump<.004&&!reset
    } else if(twohand&&age<.19) {
      const load=smooth(age/.071)*(1-smooth((age-.088)/.102));
      fx=blend(fx,s*.262,load);
      fy=blend(fy,.103,load);
      fz=blend(fz,s*.085,load);
      contact=load>.61&&jump<.004&&!reset;
    } else if(passing) {
      const step=stridePass*(1-.68*moving);
      fz=blend(fz,right?-.179:.237,step);
      fx=blend(fx,s*.219,step);
      fy=blend(fy,.103,step)+(right?.046*drivePass:.062*sin(PI*send))*(1-moving);
    } else if(stumble>.001) {
      fx+=.153*stumbleSide;
      fz+=s*.207*stumbleSide;
      if(s*stumbleSide<0)fy+=.095*stumble;
    }
    const inner=.15-(.033+.023*flex)*moving*(1-glide)*(1-guard)+.039*slideWeight;
    if(s*fx<inner)fx=s*(.066+(inner-.066)*Math.exp((s*fx-inner)/(inner-.066)));
    if(stopped){
      fx=s*(freeLine?.184:.195);
      fz=freeLine?-s*.069*handSide:s*.052*leadSide;
      fy=.103;toeOut=freeLine?.005:.041;
    }
    if(tip){
      fx=s*(.207+.011*big);fz=-s*.086*tipSide;
      fy=.103;toeOut=.026
    }
    const plannedX=fx,plannedZ=fz;
    const ox=reset?0:limb.plantX-x,oz=reset?0:limb.plantZ-z;
    const px=(C*ox-S*oz)/mesh.scale.x,pz=(S*ox+C*oz)/scale;
    if(plantedIdle){
      limb.escape=false;limb.release=0;
      const d=Math.hypot(fx-px,fz-pz);
      const heading=Math.abs(easeAngle(limb.footYaw||0,r.yaw+s*.114));
      // Continue an unfinished swing into the stop. A whistle or a sudden
      // deceleration must not snap a raised shoe straight to the floor.
      const settling=!limb.planted&&(foot.position.y>.119||d>.085);
      const holding=landing>.21&&Math.hypot(px,pz)<.39;
      const restep=jump<.004&&!reset&&!holding&&(settling||!freeLine&&(d>.125||heading>.49||s*px<.131));
      if(restep&&!limb.step&&(!limbs[1-j].step||settling)){
        limb.step=.00001;
        limb.stepX=limb.plantX;limb.stepZ=limb.plantZ;limb.stepH=foot.position.y-.103;
        // Lead the turn so the recovering toe is already pointed at the
        // next stance when it touches down.
        const extra=clamp(error*.56,-.42,.42), cs=cos(r.yaw+extra),sn=sin(r.yaw+extra);
        limb.endX=x+cs*fx*mesh.scale.x+sn*fz*scale+vx*.153;
        limb.endZ=z-sn*fx*mesh.scale.x+cs*fz*scale+vz*.153;
        limb.stepTime=settling?clamp(.079+.158*d,.091,.178):clamp(.231-.097*r.speed-.211*r.footwork,.117,.228);
      }
      contact=true;fy=.103;
      if(limb.step){
        limb.step+=dt;
        const ratio=clamp(limb.step/limb.stepTime),h=smooth(ratio);
        const dx=blend(limb.stepX,limb.endX,h)-x,dz=blend(limb.stepZ,limb.endZ,h)-z;
        fx=(C*dx-S*dz)/mesh.scale.x;fz=(S*dx+C*dz)/scale;
        fy+=limb.stepH*(1-h)+(.076-.051*smooth(limb.stepH/.134))*sin(PI*ratio);
        contact=ratio>=1;
        if(contact)limb.step=0;
      }else if(!reset&&limb.planted){
        fx=px;fz=pz;
      }
    }else{
      limb.step=0;
      // During an abrupt reversal the trailing foot has to leave early.
      // Release it before the hip crosses its stance line, then recover
      // the lateral offset through the next ordinary swing.
      const inward=-(C*vx-S*vz)*s;
      if(!contact||reset)limb.escape=false;
      else if(limb.planted&&
        (s*px<.066+.066*slideWeight+.021*Math.max(0,inward)*smooth(Math.abs(r.side)/.5)||
          Math.hypot(px-s*.1,pz)>(handle&&between?.68:.565)||
          Math.hypot(px-fx,pz-fz)>.24+.11*flex+.081*glide)){
        limb.escape=true;
      }
      limb.release=blend(reset?0:limb.release||0,+!!limb.escape,attenuate(limb.escape?25:19,dt));
      if(limb.escape)contact=false;
      fy+=.087*limb.release*(1-recovery);
      if(!reset&&(!limb.planted||!contact)) {
        // Carry the last plant correction through toe-off. Ease it out
        // by mid-swing before the shoe enters the next contact zone.
        const retain=grounded*Math.exp(-dt*(4+27*sweep+14*limb.release));
        fx+=limb.lockX*retain;fz+=limb.lockZ*retain;
      }
    }
    if(s*fx<.06)fx=s*.06;
    // Scissor through the second shot of a double clutch. A fadeaway kicks
    // the lead foot out to balance the lean. A reverse mirrors the layup.
    let kneeRise=dominant?power*(dunk?.396:floater?.279:.495):0;
    let trail=dominant?0:power*(floater?.116:.216);
    let kick=dominant?power*(floater?.167:.309):0;
    if(twohand){
      // Both legs fold behind on takeoff and swing under the hips as
      // both arms pull down. The opposite foot opens to absorb the landing.
      kneeRise=(right?.178:.111)*power+.114*slamLoad+(right?.505:.437)*swingThrough;
      kick=(right?-.071:.046)*power+(right?.565:.497)*swingThrough;
      trail=((right?.263:.311)*power+.124*slamLoad)*(1-swingThrough);
    } else if(alley){
      kneeRise=right?.364*intercept+.158*power:.083*intercept+.236*rimPull;
      kick=right?.353*intercept-.283*rimPull:-.139*intercept+.247*rimPull;
      trail=right?.168*swingThrough:.143*intercept;
    } else if(stepback) {
      const extension=airtime*(1-.65*snap);
      kneeRise=(dominant?.126:.046)*extension+(dominant?.052:0)*accent;
      kick=(dominant?.252:.135)*airtime+(dominant?.123:-.093)*accent;
    } else if(double) {
      kneeRise=dominant?.331*fake+.379*tuck+.095*second:.096*fake+.234*tuck+.401*second;
      kick=dominant?.214*fake+.281*tuck-.227*second:-.12*fake-.092*tuck+.289*second;
      trail=(dominant?second:fake)*.142;
    } else if(fade) {
      // Hip flexion and the bent lead knee counter the torso's retreat.
      // The trailing foot stays under the support hip until the descent.
      kneeRise=dominant?.105*airtime+.43*highKnee:.029*airtime;
      kick=dominant?.291*airtime+.232*highKnee:(.245-.224*Number(crane))*airtime;
      trail=dominant?0:.073*highKnee;
    } else if(pullup) {
      kick=blend(dominant?.297:-.134,dominant?.072:.151,snap)*airtime;
      kneeRise=blend(dominant?.142:.022,dominant?.031:.061,snap)*airtime;
      kick+=(dominant?.104:-.057)*accent;
    } else if(dunk){
      trail+=right?0:.161*loadArm;
      kneeRise+=right?.124*loadArm-.131*rimPull:.181*swingThrough;
      kick+=right?.212*swingThrough:.352*swingThrough;
    } else if(jumper){
      // A compact, slightly staggered stance and a small forward sweep.
      kneeRise=(dominant?.015:.035)*airtime;
      kick=(dominant?.073:.184)*airtime+(dominant?.08:.097)*snap;
    } else if(euro||postShot){
      // Drive the knee on the finishing side and trail the take-off foot.
      kneeRise+=(dominant?(euro?.113:.061):-.019)*power;
      trail+=dominant?0:(euro?.217:.085)*power;
      kick+=(dominant?(euro?.179:.084):-.09)*power;
    } else if(style==='layup'){
      kneeRise+=(dominant?.051:-.016)*power;
      kick+=dominant?.039*power:.128*snap;
      trail+=dominant?0:.116*power;
    }
    // Unfold a driving knee over the first third of the leap. This keeps
    // the trailing ankle moving through the gather on a full-speed layup.
    const airPose=hop?0:smooth(jump/(finish?.352:board>.1?.296:.212));
    if(board>.01){
      const leading=s===leadSide;
      kneeRise+=board*(leading?.24:.085)*(1-.55*secure);
      kick+=board*(leading?.159:-.129);
    }
    fx=blend(fx,s*(.153+.052*power+.031*tuck+.061*board+.074*intercept
      +.061*slamLoad-.051*swingThrough),airPose);
    if(tip){
      const leading=s===-tipSide;
      const swing=smooth((tipT+.255)/.327);
      fx=blend(fx,s*(leading?.142:.186),airPose);
      kneeRise=leading?.091+.036*swing:.021;
      kick=(leading?.032:-.078)*swing;
      trail=leading?0:.08*(1-swing);
    }
    if(twohand)fx+=s*.24*swingThrough*airPose;
    if(jumper&&!fade)fx-=s*.059*airPose;
    fy=blend(fy,.167+kneeRise+trail*.47+(!dominant&&!jumper?.071:0),airPose);
    fz=blend(fz,(dominant?.079:-.155)+kick-trail,airPose);
    // Extend the knees during the jump. Bring the feet forward a
    // little as the shooting arm straightens, then soften the landing.
    if(jumper){
      const straighten=fade?(dominant?1-highKnee:.94):pullup||stepback?.76:1;
      const line=airPose*straighten;
      const lead=dominant?.137:.063;
      if(!fade&&!stepback&&!pullup)fz=blend(fz,lead+.076*snap,line);
      const under=Math.sqrt(Math.max(0,1.088**2-(fx-s*hipWidth)**2-fz*fz));
      fy=blend(fy,Math.max(.038,hip-under),line)
    }
    if(landing>0&&(!plantedIdle||!limb.planted)){
      const first=s===leadLanding;
      const settle=landing*(1-.51*flex);
      const width=.191+.061*braceLoad+.063*brake+.033*big;
      fx=blend(fx,s*width,settle);
      fz=blend(fz,(first?.119:-.091)+.107*r.direction*flex,settle);
      // Both knees yield, with the trail foot following the lead.
      fy=blend(fy,.103+(first?0:.039)*(jump>.001?1:1-smooth(r.land/.068)),settle);
    }
    const toe=plantedIdle?0:clamp((fy-.103-.189*toePush)*3.19,0,.89)*
      (1-smooth((sweep-.38)/.37))*(1-.82*glide)*(1-.74*back)
      -.06*recovery*sweep+toePush-heelStrike;
    const yaw=s*(.082+.094*guard+.71*toeOut)+.164*r.lateral*moving;
    const airborneToe=twohand?.543+power*.287-1.29*kick:jumper?.539-.92*kick:
      .484+power*(dominant?.07:.398)-.91*kick;
    const freePitch=blend(stepback?blend(toe,Math.min(.159*backDrive,(fy-.103)*4),retreat):toe,airborneToe,airPose);
    // Receive the landing on the forefoot; the heel settles as the
    // knees compress. Short hops need a shallower ankle roll.
    const heelDrop=jump>.001?1:1-smooth(r.land/.091);
    const pitch=blend(freePitch,(s===leadLanding?.168:.135)*impactScale*heelDrop,landing);
    // Ankle rolls over the stationary front of the sole at toe-off. A
    // fixed ankle would drag the toe backwards during this rotation.
    const end=pitch>=0?.208:-.085;
    const rock=.099*sin(pitch)+end*(1-cos(pitch));
    const floor=.099*cos(pitch)+end*sin(pitch)+.003;
    fy=Math.max(fy,floor-jump/scale);
    contact=jump<.004&&fy<floor+.011;
    if(limb.escape&&!limb.planted)contact=false;
    // A shoe may stay planted while the hips begin to turn, but a
    // loaded knee cannot wind up through a half turn. Pivot around the
    // ball of the foot, keeping that contact patch still in world space.
    const previousYaw=reset?yaw:easeAngle(r.yaw,limb.footYaw);
    const turn=easeAngle(previousYaw,yaw);
    const still=contact&&limb.planted&&!postShot;
    const allowance=spin?.274:.35;
    const unwind=turn-clamp(turn,-allowance,allowance);
    const angle=previousYaw+(still?unwind:blend(unwind,turn,quick));
    limb.footYaw=r.yaw+angle;
    if(contact&&limb.planted&&!reset){
      const roll=rock-limb.rock;
      const pivot=blend(.057,.208,smooth(pitch/.077));
      const nx=px+sin(angle)*roll+(sin(previousYaw)-sin(angle))*pivot;
      const nz=pz+cos(angle)*roll+(cos(previousYaw)-cos(angle))*pivot;
      const widthLimit=.045+.092*slideWeight;
      if(s*nx>widthLimit&&s*nx<.75-.244*slideWeight&&Math.hypot(nx-fx,nz-fz)<.37){
        fx=nx;fz=nz;
      }else{
        contact=false;fy+=.026;
      }
    }
    limb.rock=rock;
    // Retarget a swing already in progress instead of snapping it to
    // a new formation when leaving a pivot or changing assignments.
    if(!reset&&(!contact||!limb.planted)){
      const dx=fx-px,dz=fz-pz,d=Math.hypot(dx,dz);
      const step=dt*(3.65+2.16*speed+(shoot||handle||block?3.72:0))/scale;
      if(d>step&&jump<.13){
        fx=px+dx*step/d;fz=pz+dz*step/d;
        fy=Math.max(fy,floor+.038*smooth((d-step)/.139));
      }
      fy=Math.max(fy,foot.position.y-dt*(4.09+.43*speed+1.2*Number(shoot)));
      if(fy>floor+.011)contact=false;
    }
    anchor.set(s*hipWidth,.003,0).applyQuaternion(pelvis.quaternion).add(pelvis.position);
    // If the projected support point would hyperextend the leg, roll
    // off the floor vertically before folding the shin into recovery.
    const span=(fx-anchor.x)**2+(fz-anchor.z)**2;
    const reachY=anchor.y-Math.sqrt(Math.max(0,1.099**2-span));
    if(!jump&&reachY>fy){
      fy=Math.min(fy+.078,reachY);
      if(fy>floor+.011)contact=false;
    }
    const retain=plantedIdle?0:1-airPose;
    limb.lockX=clamp((fx-plannedX)*retain,-.33,.33);
    limb.lockZ=clamp((fz-plannedZ)*retain,-.39,.39);
    ankle.set(fx,fy,fz);
    if(ankle.distanceToSquared(anchor)>1.099*1.099) {
      const horizontal=Math.sqrt(Math.max(0,1.099**2-(anchor.y-ankle.y)**2));
      const fraction=Math.min(1,horizontal/(Math.hypot(ankle.x-anchor.x,ankle.z-anchor.z)||1));
      ankle.x=blend(anchor.x,ankle.x,fraction);ankle.z=blend(anchor.z,ankle.z,fraction);
    }
    const footX=x+C*ankle.x*mesh.scale.x+S*ankle.z*scale;
    const footZ=z-S*ankle.x*mesh.scale.x+C*ankle.z*scale;
    limb.planted=contact;limb.plantX=footX;limb.plantZ=footZ;
    // The patella tracks the toe rather than pointing out to the sides
    // during a defensive slide. Free knees lead into the next stride.
    const turnout=yaw+s*(.067*tuck+.074*braceLoad)+.092*plantSide;
    const alignment=turnout+easeAngle(turnout,angle)*(contact?.74:.44);
    const heading=clamp(alignment,-.79,.79);
    const kneeYaw=limb.kneeYaw=reset?heading:blend(limb.kneeYaw,heading,quick);
    aim.set(sin(kneeYaw),0,cos(kneeYaw));
    const extension=blend(.31+.48*stroll,jumper?.94:.34,airPose);
    bend(knee,anchor,ankle,aim,thighLength,.535,null,dt,extension);
    hinge.crossVectors(aim,axisToEnd).normalize();
    segment(thigh,knee,anchor,thighLength);
    segment(lower,ankle,knee,.535);
    alignLeg(thigh,.61);alignLeg(lower,.87);
    foot.position.copy(ankle);
    foot.rotation.set(pitch,angle,contact?0:.047*r.side*recovery+.041*plantSide*recovery,'YXZ');
    const amount=clamp(1-(jump+ankle.y-.103)*2);
    if(amount>.1)shadow(footX,footZ,.256*amount,.196*amount);

    // Counter-swing the shoulders against the legs. Off-ball players keep
    // their hands available for a catch and the near defender shows a hand.
    const slope=settleShoulders*(.028+.005*s*leadSide+.003*breathe);
    shoulder.set(s*sockets,.537-slope,.006+.16*slope).applyQuaternion(torso.quaternion).add(torso.position);
    if(tip&&s===-tipSide){
      shoulder.y+=.041*reachTip;
      shoulder.z+=.039*reachTip
    }
    if(slam&&(twohand||right)){
      shoulder.y+=.053*power+.037*tallReach;
      shoulder.z+=.028*rimPull;
    }
    // Define relaxed swing at the shoulder and elbow first. Blending
    // two distant wrist positions alone folds the elbow during a walk.
    const outside=s===leadSide;
    const pump=s*swingWave*moving;
    // Roll the collar above the advancing arm while the opposite elbow
    // recovers. Preserve shoulder-to-tank attachment near ball contact.
    const reachSwing=groundStride*(1-guard)*(1-carry)*(1-showHand)*(1-braceLoad)*Number(!actionLock);
    shoulder.z+=.026*pump*reachSwing;
    shoulder.y+=.012*Math.max(0,pump)*reachSwing-.009*drawIn;
    const runGain=moving*(1-.81*glide)*(1-.74*back);
    const walkSwing=.225+.043*flair;
    const stroke=(walkSwing+(.308+.037*flair)*jog+(.301-.054*r.build-.058*battery)*sprint)*(1-.74*glide)*(1-.59*back);
    const idle=ready*(outside?1:.46);
    const armDrift=sin(rhythm*.51+s)*.024*ready;
    const relax=settleShoulders*(1-.5*jog)*(1-showHand);
    const trailing=s*cos(TAU*r.phase+.18+.81*flex)*r.direction*moving;
    const drive=-.146-.254*jog-.099*sprint-.055*launch+.066*idle+stroke*pump+armDrift;
    const curl=drive+.465+.69*jog+.167*sprint+.112*idle+.11*brake+
       (.086+.146*jog)*pump+.073*flair+.063*change-.21*relax+
       stroke*.36*(trailing-pump)*(1-glide);
    const balance=.108*brake+.164*change+.137*glide+.077*back;
    const side=s*(.141+.037*Number(big)+.031*idle+.036*jog+balance-.04*relax);
    pole.set(side,-cos(drive),sin(drive)).normalize();
    palm.set(s*(.043-.14*jog-.087*pump-.062*idle+.23*balance),-cos(curl),sin(curl)).normalize();
    wrist.copy(pole).multiplyScalar(armLength).addScaledVector(palm,foreLength);
    // Use the bend plane of the constructed arm, not its line of reach.
    aim.copy(wrist).normalize();
    pole.addScaledVector(aim,-pole.dot(aim)).normalize();
    palm.y-=.11+.077*runGain;
    palm.z-=.064;
    if(showHand>.001){
      const target=outside&&big?.164:outside?-.086:-.194;
      wrist.lerp(aim.set(s*(outside?.054:-.057),target,.429),showHand);
      palm.lerp(aim.set(-s*.33,.51,.92),showHand);
      pole.lerp(aim.set(s*.41,-.89,-.39),showHand)
    }
    let deny=0;
    if(guard>.001) {
      // Deny with the hand nearest the ball, leaving the other low
      // for the passing lane. Only a nearby release calls for a high hand.
      const high=blend(smooth(.5+s*(.56*markSide+.27*leadSide)),s*stumbleSide>0?1:0,stumble);
      const check=pressureHand, rising=high*Math.max(contest,check*clamp(lookUp*2.6));
      const lane=(1-high)*check;
      deny=check*high;
      const sideArm=.106+.064*high+.262*lane+.052*glide-.112*rising;
      const laneRead=guard*smooth((6.3-ballRange)/3.43);
      const up=-.554+.159*high+.121*check+.344*deny+.421*rising
        +.015*sin(rhythm+s)-.043*back+.036*pump;
      wrist.lerp(aim.set(s*sideArm,up,.24+.105*high+.128*check-.133*rising+
        .052*pump+.059*s*glide*sin(center)),guard*.61+.39*laneRead);
      palm.lerp(aim.set(s*(.16+.44*lane),-.54+.574*high+.796*deny+.19*rising,.885-.415*deny),guard);
      pole.lerp(aim.set(s*(.338+.266*lane),-.638,-.86+.598*high),guard)
    }
    const crowded=clamp(.32*contactLoad-s*(.88*pressSide+.47*hitSide));
    if(!actionLock&&!owns&&contactLoad>.01) {
      // The near forearm folds in to brace. The opposite hand stays free.
      wrist.lerp(aim.set(s*.026,-.115,.312),crowded);
      palm.lerp(aim.set(-s*.21,.928,.37),crowded);
      pole.lerp(aim.set(s*.847,-.73,-.17),crowded);
      wrist.x+=s*.099*impact*(1-crowded);
    }
    if(stagger>.001){
      const outside=clamp(.49+s*(C*r.forceX-S*r.forceZ)*.53);
      wrist.lerp(aim.set(s*(.262+.313*outside),.147-.37*outside,.256-.24*spillZ),stagger);
      pole.lerp(aim.set(s*.49,-.67,-.61),stagger);
      palm.lerp(aim.set(s*.61,-.43,.65),stagger);
    }
    wrist.add(shoulder);
    let pronation=0,grip=0;
    let loose=actionLock||owns||box>.01||board>.01?0:1-Math.max(showHand,r.receive,r.follow,crowded,guard*.76);
    loose=clamp(loose);
    if(r.receive>.012&&!owns&&!actionLock) {
      const anticipation=r.receive*.91;
      wrist.lerp(aim.set(s*.187,clamp(localBall.y-.041,.944,1.79),.588),anticipation);
      palm.lerp(aim.set(-s*.33,.38,.91),anticipation);
      pole.lerp(aim.set(s*.721,-.77,-.38),anticipation);
    }
    if(freeReady){
      // Cradle the ball at the line. The shooting hand sits slightly below
      // the other so it can roll directly underneath during the lift.
      const angle=dominant?.41:.19;
      palm.set(-s*.042,.246,.97);
      wrist.set(s*gripX*cos(angle),-gripY*sin(angle),0).addScaledVector(palm,-.085).add(localBall);
      pole.set(s*.524,-.811,-.763);
      grip=1;
    }else if(dead){
      wrist.set(s*(.108+.012*flair),-.662+.009*shift,.074+.023*s*flair).add(shoulder);
      palm.set(s*.03,-.98,.137+.042*s);
      pole.set(s*.73,-.174,-.917);
      loose=1;
    }else if(slam&&(twohand||right)) {
      const approaching=alley&&!owns&&age<.324;
      if(approaching){
        // Find the lob above the right shoulder before the actual catch.
        // The right elbow rises first, then the hand takes the incoming arc.
        const extend=smooth((age-.015)/.193);
        const catchBall=smooth((age-.138)/.143);
        wrist.set(-.319+.207*extend,-.142+.85*extend,.219+.064*extend).add(shoulder);
        aim.set(clamp(localBall.x,-.53,.132),clamp(localBall.y-.082,1.83,2.464),
          clamp(localBall.z-gripY,-.16,.532));
        wrist.lerp(aim,catchBall);
        palm.set(.184,.47+.519*extend,.69-.648*extend);
        pole.set(-.864,-.632,.251);
        grip=catchBall*smooth((1-localBall.distanceTo(shoulder))/.304);
      } else if(owns){
        // Keep the thumbs behind the ball through the two-handed load,
        // then roll both palms over its sides. The lob stays in one palm.
        const raise=smooth((localBall.y-1.36)/.89);
        if(twohand){
          // Shorter finishers cup the bottom of the ball at maximum
          // extension before sliding their palms back out to the panels.
          const pitch=.285+.916*raise-.586*tallReach+.92*loadArm;
          const cup=tallReach*.756;
          palm.set(s*sin(cup)*sin(pitch),cos(cup)*sin(pitch),cos(pitch));
          wrist.set(s*gripX*cos(cup),-gripY*sin(cup),0).addScaledVector(palm,-.094).add(localBall);
          pole.set(s*(.79+.378*slamLoad),-.826,.323*raise-.096);
        }else{
          // Load above the shoulder, then rotate over the ball as it
          // travels towards the centre of the rim.
          const palmArc=cock?.23+.926*loadArm:hammer?.486*raise:0;
          palm.set(.141,.989*cos(palmArc),-sin(palmArc));
          wrist.set(-.024,-gripY*sin(palmArc),-gripY*cos(palmArc)).addScaledVector(palm,-.083).add(localBall);
          pole.set(-.546-.501*loadArm,-.778+.482*loadArm,.349-1.04*loadArm);
        }
        grip=1;
      } else {
        // Briefly hold the front of the rim in world space as the legs
        // swing through. Let go before the descending torso pulls the arms taut.
        const release=age-toss;
        const open=p.hang?smooth((time-p.hang.at-p.hang.hold+.023)/.105):smooth((release-(twohand?.226:hammer?.147:.057))/.116);
        const rimX=(p.team?-12.425:12.425)-x;
        const rimSide=(C*rimX+S*z)/mesh.scale.x;
        const rimFront=(S*rimX-C*z)/scale;
        const curl=smooth((release+.021)/.067);
        wrist.set(rimSide+s*(twohand?.157:.068),(3.105-jump)/scale,rimFront-(twohand?.181:.234));
        aim.set(s*(.169+.192*open+.119*accent),.342-.653*settle,.491-.353*settle).add(shoulder);
        wrist.lerp(aim,open);
        palm.set(s*.312,.887-1.917*curl,.175+.248*sin(PI*curl)+.308*open);
        pole.set(s*.72,-.847,.118-.554*open);
        pronation=-s*(.29+.542*open);
      }
    } else if(hammer) {
      // The off hand guards the pickup, reaches out through the load and
      // drops past the ribs as the ball hand turns over.
      const fan=smooth((age-.052)/.172),fold=smooth((age-.251)/.19);
      wrist.set(gripX,-.062,-.072).add(localBall);
      wrist.lerp(aim.set(.453-.205*fold,.113-.469*fold,.357-.556*fold).add(shoulder),fan);
      palm.set(.145+.545*fan,.335-.93*fan,.72-.835*fold);
      pole.set(.885,-.566,-.767);
      grip=owns?1-fan:0;
    } else if(alley) {
      // The opposite arm reaches out for balance and whips back on the slam.
      wrist.set(.306+.141*intercept,-.074+.231*intercept-.303*rimPull,
        .21-.509*intercept-.408*rimPull).add(shoulder);
      palm.set(.669,-.374,-.486);
      pole.set(.788,-.571,-.64);
    } else if(shoot) {
      // Lift underneath the ball. The free hand guides a jumper, clears
      // the defender on a layup, and returns for the second gather.
      const lift=smooth((localBall.y-1.317)/.841);
      if(owns){
        // Rotate the shooting palm from a cradle under the ball to a
        // vertical launch plane. A scoop keeps the palm under the ball.
        const cradle=finish&&!dunk?(glass||floater?1.13*lift:.019):1.571*lift;
        const c=cos(cradle),h=sin(cradle),roll=cos(cradle*2);
        if(dominant) {
          // The ball rolls over the finger pads as the elbow extends.
          palm.set(-s*(.046+2*h*c),-h*roll,c*roll).normalize();
          wrist.set(s*.009,-gripY*c,-gripY*h).addScaledVector(palm,-.082).add(localBall);
          grip=1;
        } else {
          wrist.set(s*gripX,-.047,-.086).add(localBall);
          if(jumper){
            const fan=smooth((gather-.68)/.32);
            wrist.x+=s*.068*fan;wrist.y-=.077*fan;wrist.z-=.064*fan
          }
          palm.set(-s*.032,.42,.89);
          grip=finish?1-uncradle:1;
        }
        pole.set(s*(dominant?.298-.108*gather:.659),-.91,.341*lift-.227);
        if(jumper&&dominant){
          // Elbow tucked under the ball at the set point, then driven up.
          pole.set(s*(.246-.231*lift),-.978,.203+.326*lift)
        }
        if(dominant){
          // Across the defender's body on a reverse, underhand on a scoop.
          wrist.y+=.068*tuck;
          wrist.z-=.062*tuck;
          palm.x-=s*.238*tuck;
          pole.y+=.36*tuck;
          pronation=s*(finish?.92:.34)*lift;
        }
        if(freeLine){
          const cradle=1-smooth(age/.134),angle=dominant?.41:.19;
          wrist.lerp(aim.set(s*gripX*cos(angle),-gripY*sin(angle)-.021,-.082).add(localBall),cradle);
          palm.lerp(aim.set(-s*.042,.246,.97),cradle);
          pole.lerp(aim.set(s*.524,-.811,-.763),cradle);
        }
        if(stepback&&age<.407){
          // Protect on the last dribble side, then collect with both hands.
          const low=1-smooth((age-.224)/.183);
          if(right===(p.hand!==-1)){
            wrist.lerp(aim.set(s*gripX,.059,-.061).add(localBall),low);
            palm.lerp(aim.set(-s*.035,-.671,.739),low);
            pole.lerp(aim.set(s,-.356,-.874),low);
          }else{
            const guardHand=1-smooth((age-.093)/.157);
            wrist.lerp(aim.set(s*.133,-.182,.406).add(shoulder),guardHand);
            palm.lerp(aim.set(-s*.38,.409,.812),guardHand);
            grip=1-guardHand;
          }
        }
      } else {
        let up=finish?.698:dominant?.654:.46;
        let out=finish?.238:.342;
        if(dunk){up=.655-.284*snap;out=.275+.23*snap;}
        if(floater){up=.726;out=.157;}
        if(reverse){up=.67;out=.308;}
        if(fade)out+=.105;
        if(!finish) {
          up+=dominant?.021+.022*flair:-.208*snap;
          out+=dominant?-.042*flair:.028*flair;
          const extension=stepback?.108:.043;
          out+=dominant?extension-.053*accent:0;
          up+=dominant?.066*accent:-.068*accent;
        }
        const releaseDown=settle*(dominant?(finish?.427:.201):.49);
        const offset=finish?s*(reverse?.126:.028):handSide*(dominant?.089:-.067+(.239+.129*accent)*snap);
        wrist.set(offset,up-releaseDown,out+.088*settle).add(shoulder);
        const snapAngle=floater?.28:finish&&!dunk?.488:dunk?1.4:.964+.39*accent;
        palm.set(-s*.12,dominant?blend(.893,-snapAngle,snap):.73-.71*snap,
          .655+(finish?.334:.064)*snap);
        pole.set(s*(dominant?.167:.712),-.966,.426);
        pronation=-s*.62*snap;
        if(jumper){
          // Keep the elbow high while the wrist flexes through the basket.
          // The guide hand opens separately and drops first.
          if(dominant){
            const angle=(high||fade?1.153:.908)+.046*flair-.38*armHold;
            const radius=reachLimit-.001-.086*armHold;
            wrist.set(handSide*(.02+.046*flair),Math.sin(angle)*radius-.095*armHold,Math.cos(angle)*radius).add(shoulder);
            const roll=blend(1.17,-1.167-.1*flair,flexWrist);
            palm.set(.071*handSide,sin(roll),cos(roll));pole.set(-.102*handSide,-.947,.558);
            pronation=.81*flexWrist*handSide
          }else{
            const clear=smooth((age-toss+.03)/.221),drop=smooth((age-toss-.036)/.229);
            wrist.set(handSide*(-.075+.364*clear),.523-.631*drop,.291+.091*clear-.167*drop).add(shoulder);
            palm.set(handSide*(-.15+.39*clear),.946-.809*drop,.28+.352*clear);
            pole.set(.665*handSide,-.855,.179);pronation=-.33*handSide
          }
        }else if(finish&&dominant&&!dunk){
          const shoulderLift=glass||floater?.708:postShot?.658:.609;
          wrist.set(s*(reverse?.209:postShot?.327:.17),shoulderLift-.272*settle,(glass||floater?.12:.344)+.115*settle).add(shoulder);
          palm.set(-s*.168,.516-.66*snap,.857+.076*snap)
        }
      }
      if(finish&&!dominant) {
        const guardHand=uncradle;
        const reachBack=dunk?.613:reverse?.461:floater?.279:.441;
        wrist.lerp(aim.set(s*(.165+.217*power+.096*accent),-.126-.274*power,.295-reachBack*power-.096*accent)
          .add(shoulder),guardHand);
        palm.lerp(aim.set(s*.579,-.646,.29-power*.63),guardHand);
        pole.lerp(aim.set(s*.747,-.354,-.917),guardHand);
      }
    } else if(tip) {
      const leading=s===-tipSide;
      const recover=smooth((tipT-.076)/.35);
      const wind=smooth((tipT+.482)/.212);
      // Sweep both arms back and up. The free arm opens to balance the
      // turn; only the contesting hand reaches inside the centre circle.
      wrist.set(s*(.126+.078*coilTip),-.431-.052*coilTip,.127-.32*coilTip).add(shoulder);
      pole.set(s*.497,-.43,-.84);
      palm.set(s*.082,-.758,.65);
      if(leading){
        const follow=smooth((tipT+.016)/.169);
        const swing=smooth((tipT+.445)/.161)*(1-smooth((tipT+.28)/.155));
        wrist.lerp(aim.set(s*.197,-.032,.132).add(shoulder),swing);
        const contest=tip.winner?.404:.564;
        wrist.lerp(aim.set(s*(tip.winner?.043:.129),contest-.148*follow,.067-.171*follow).add(shoulder),reachTip);
        palm.lerp(aim.set(-s*.044,.962-.273*follow,.065-.536*follow),reachTip);
        pole.lerp(aim.set(s*.87,-.29,-.81),reachTip);
        if(tip.winner){
          // Meet the underside of the ball at the centre spot, then snap
          // the wrist back toward the guard without chasing the outlet.
          const tap=smooth((tipT+.144)/.116)*(1-smooth(tipT/.092));
          const swipe=clamp(tipT,0,.092);
          const bias=clamp(-tipT*1.25,0,.17);
          const centreX=(-C*x+S*z)/scale,centreZ=(-S*x-C*z)/scale;
          const contactY=(tip.power+2.25*p.data.height/195-jump)/scale;
          wrist.lerp(aim.set(centreX-s*.008,contactY-.282/scale-bias-2.3*swipe,
            centreZ-.08/scale-1.89*swipe),tap);
          palm.lerp(aim.set(-s*.03,.884,.573-8.37*swipe),tap);
          grip=tap
        }
      }else{
        const balance=wind*(1-recover);
        wrist.lerp(aim.set(s*.405,-.203-.132*reachTip,.267-.431*reachTip).add(shoulder),balance);
        palm.lerp(aim.set(s*.677,-.73,-.23),balance)
      }
      loose=.43*(1-reachTip)
    } else if(block) {
      const challenge=smooth(.5+s*(markSide+.31*leadSide));
      const swat=sin(PI*smooth((ratio-.211)/.547))*challenge;
      wrist.set(s*(.232-.176*challenge),.49+.213*challenge-.111*swat,
        .171+.245*swat+.069*challenge).add(shoulder);
      palm.set(s*.192,.979-.383*swat,.206+.562*swat);
      pole.set(s*.7,-.48,-.48);
      // Close the moving hand on the seam, then let the loose ball go.
      const tip=swatFlight?.tip;
      if(tip&&tip.id===p.data.id&&s===tip.side) {
        const rebound=swatFlight.winner!=null;
        const meet=rebound?Number(swatFlight.time<1e-6):smooth(swatFlight.time/swatFlight.duration);
        wrist.lerp(aim.set(s*.007,-.084,-.163/scale).add(localBall),meet);
        palm.lerp(aim.set(s*.025,.985,.17),meet);
        grip=meet;
      }
    } else if(board>.01&&!owns&&reach) {
      // Extend into the flight path. A contested ball gets a single high
      // hand first, then both palms close as the ball reaches the player.
      const ballward=smooth(.5+s*(localBall.x*1.73+.21*leadSide));
      const high=.508+.197*ballward;
      const gather=smooth((1.095-localBall.distanceTo(shoulder))/.426);
      wrist.set(s*.152,.246+high*.58,.207+.109*ballward).add(shoulder);
      wrist.lerp(aim.set(s*gripX,-.103,-.049).add(localBall),gather);
      palm.set(-s*.152,.979,.214);
      pole.set(s*.93,-.604,-.37);
      pronation=-s*.37;
    } else if(protect) {
      wrist.set(-s*.064,hip+.242+.075*s,.264);
      palm.set(-s,.18,-.12);pole.set(s*.74,-1,-.03);
    } else if(reach && jump>.01 && !owns) {
      wrist.set(-s*.112,.579,.389).add(shoulder);
      palm.set(-s*.3,.83,.47);pole.set(s*.7,-.81,-.58);
    } else if(passing) {
      // Hands rotate outward after the push. A bounce pass follows the
      // downward path, chest passes stay flat and overheads start above the brow.
      const end=smooth((ratio-.444)/.255);
      const recover=smooth((ratio-.678)/.313);
      if(owns) {
        const release=.673*send;
        palm.set(s*sin(release),overhead?.496:bounce?-.419:.136,cos(release)).normalize();
        wrist.set(s*gripX*cos(release),0,-gripY*sin(release)).addScaledVector(palm,-.087).add(localBall);
        grip=1;
      } else {
        const dirY=lob?.534-.109*end:overhead?.388-.246*end:bounce?-.41:-.052;
        wrist.set(-s*(.129-.143*end),dirY-.235*recover,
          (overhead?.518:bounce?.518:.647)-.226*recover).add(shoulder);
        palm.set(s*(.26+.318*end),bounce?-.81:overhead?-.344:-.122,.824);
        if(lob) {
          // Keep the throwing hand pointing along the parabola after
          // the pass. The guide arm fans away from the sight line.
          wrist.x+=s*(right?.041:.197)*end;
          wrist.y+=(right?.074+.073*special:-.312-.106*special)*end;
          palm.y+=.636*(1-end)-(right?.183:.309)*end;
          palm.x*=right?.249:1;
        }
      }
      pole.set(s*(overhead?.715:.609),-1,overhead?.147:-.58);
      pronation=-s*(.53*send+.471*end);
    } else if(pass) {
      // A defensive jab uses only the hand on the side of the ball.
      const jab=sin(PI*ratio);
      const toward=smooth(.5+s*localBall.x*3);
      wrist.lerp(aim.set(-s*.136,-.318,.588).add(shoulder),toward*jab);
      palm.lerp(aim.set(-s*.32,-.41,1),toward*jab);
    } else if(reach) {
      const high=smooth((localBall.y-1.59)/.61);
      const turn=owns&&!serve?(p.catchBlend??0):0;
      const freeHand=p.hand===-1?right:!right;
      if(owns||serve){
        // Receive on both sides, then roll the control hand onto the top.
        const angle=freeHand?0:turn*PI*.5;
        wrist.set(s*gripX*cos(angle),gripY*sin(angle)-(.028+.062*high)*(1-turn),-.087+.046*high).add(localBall);
        const leave=freeHand?smooth((turn-.045)/.55):0;
        wrist.lerp(aim.set(s*.034,-.34,.352).add(shoulder),leave);
        grip=1-leave;
      } else {
        wrist.set(-s*.055,-.051+.086*sin(ratio*PI),.48).add(shoulder);
        const close=smooth((1.25-localBall.distanceTo(shoulder))/.562);
        wrist.lerp(aim.set(s*(gripX+.052*(1-close)),-.028,-.063).add(localBall),close);
      }
      palm.set(-s*.047,.22+.71*high,.98-.72*high);
      if(turn&&!freeHand)palm.lerp(aim.set(-s*.127,-.03,.989),turn);
      pole.set(s*(.653+.561*secure),-1+.34*secure,-.57+.26*secure);
      if(catchWindow){
        const gather=smooth((.157-timeLeft)/.118);
        const open=1-smooth((.096-timeLeft)/.089);
        const xPocket=(C*p.fx-S*p.fz)*.36/mesh.scale.x;
        const zPocket=(S*p.fx+C*p.fz)*.36/scale;
        const yPocket=(swatFlight.y-jump)/scale;
        const up=smooth((yPocket-1.59)/.61);
        wrist.lerp(aim.set(xPocket+s*(gripX+.052*open),yPocket-.028-.062*up,
          zPocket-.087+.046*up+.123*open),gather);
        palm.lerp(aim.set(-s*.047,.22+.71*up,.98-.72*up),gather);
        pronation=-s*1.51*gather;
      }
    } else if(handle) {
      // A hand never follows the ball to the floor. The first wrist flicks
      // inward at release and the other hand opens outside the receiving hip.
      const uHand=source?t:1-t;
      const guide=1-smooth((uHand-.244)/.254);
      const sweeping=smooth((uHand-.058)/.285)*(1-smooth((uHand-.543)/.271));
      const reaching=smooth((localBall.y-.525)/.432)*guide;
      const front=behind?-.349:between?(source?.201:-.257):.506;
      const outward=behind?.327:between?(source?.238:.322):.183;
      const low=between?.698:behind?.884:.801;
      wrist.set(s*(.25+.146*plant),-.241-.139*plant,.365+.102*plant).add(shoulder);
      wrist.lerp(aim.set(s*outward,low,front),sweeping);
      const y=Math.max(low,localBall.y+(source?.106:.123+.043*sweeping));
      wrist.lerp(aim.set(localBall.x+s*(.037+.033*plant),y,localBall.z-(behind?.022:.092)),
        Math.max(reaching,guide*(1-.684*sweeping)));
      wrist.y=Math.max(wrist.y,blend(low,y,smooth(guide*1.5)));
      palm.set(-s*.41,-.197,.936).lerp(
        aim.set(-s*(behind?.731:.978),source?-.67:.113,behind?-.57:between?-.124:.385),sweeping);
      grip=smooth((localBall.y-.79)/.276)*guide;
      wrist.lerp(aim.set(s*.012,gripY,-.081).add(localBall),grip);
      palm.lerp(aim.set(-s*.127,-.03,.989),grip);
      pole.set(s*(.697+.354*sweeping),-.438,behind?.332*sweeping-.614:-.827);
      if(!source){
        const rise=smooth((t-.525)/.22);
        pole.lerp(aim.set(s*.27,-.24,-1.16),rise);
      }
      pronation=-s*sweeping*(behind?1.077:.583);
    } else if(dribble) {
      const active=right?r.handBias:1-r.handBias;
      const touching=smooth((localBall.y-.54)/.46);
      const returnSwing=sin((p.beat??(time*6.42+.27))*2);
      // The free arm swings naturally in the open court. Keep it
      // compact when a defender is within reach, elbow below the ribs.
      const protectBall=clamp(Math.max(contactLoad,pressure,faceUp*.56)+.17*flex);
      wrist.lerp(aim.set(s*(.071-.116*protectBall),-.48+.12*pump+.246*protectBall,
        .26+.105*pump+.149*protectBall).add(shoulder),.43+.57*protectBall);
      wrist.lerp(aim.set(localBall.x+s*.029*(1-touching),
        blend(1.024-.076*returnSwing,localBall.y+gripY,touching),
        localBall.z-.077+.066*returnSwing*(1-touching)),active);
      palm.lerp(aim.set(-s*.522,-.49+.588*protectBall,.85),.57+.43*protectBall).lerp(
        aim.set(-s*.107,(-.25-.42*returnSwing)*(1-.83*touching),.987),active);
      wrist.x+=s*.075*crowded*(1-active);
      wrist.z-=.094*crowded*(1-active);
      grip=active*touching;
      pole.lerp(aim.set(s*(.37+.18*protectBall),-.65,-.69),.58+.42*protectBall);
      pole.lerp(aim.set(s*.667,-.628,-1),active);
      loose=(1-active)*(.8-.43*protectBall);
      pronation=-s*.521*(1-active);
    }
    if(!actionLock&&!owns&&r.follow>.005) {
      const continuation=r.follow*(dominant?1:.469);
      wrist.lerp(aim.set(handSide*(dominant?.081:.205),dominant?.454:-.222,.363).add(shoulder),continuation);
      palm.lerp(aim.set(.108*handSide,dominant?-.914:.078,.693),continuation);
      pole.lerp(aim.set(s*.3,-.955,.256),continuation);
    }
    if(box>.01&&!owns&&!shoot&&!block) {
      const high=s===leadSide;
      wrist.lerp(aim.set(s*(high?.426:.502),high?.164:-.106,high?.097:-.193).add(shoulder),box);
      palm.lerp(aim.set(s*.354,.904,high?.398:-.224),box);
      pole.lerp(aim.set(s*.489,-.636,-.886),box);
    }
    let fist=0;
    if(act>.0001){
      // Coordinates are relative to this player's moving shoulder. Both
      // partners target the same world-space point through the high five.
      const poseHand=(x,y,z,dx,dy,dz,strength,turn=0)=>{
        wrist.lerp(aim.set(x,y,z).add(shoulder),strength);
        palm.lerp(aim.set(dx,dy,dz).normalize(),strength);
        pole.lerp(aim.set(s*.51,-.83,-.71),strength);
        loose*=1-strength;pronation+=strength*easeAngle(pronation,turn);
      };
      if(mood==='appeal'){
        poseHand(s*.355,-.186+.067*sin(part*6),.423,s*.33,.18,.91,act,-s*1.14)
      }else if(mood==='pump'&&right){
        const down=smooth((part-.23)/.23);
        poseHand(-.119,.28-.61*down,.391-.176*down,.117,1-.27*down,.14+.55*down,act,1.2);
        fist=act
      }else if(mood==='chest'&&right){
        const tap=sin(PI*clamp((part-.107)/.326))**2+.91*sin(PI*clamp((part-.47)/.304))**2;
        poseHand(.104+.113*tap,.023-.081*tap,.376-.183*tap,.62,.68,-.24,act,1.35);
        fist=act
      }else if(mood==='point'&&right){
        poseHand(-.102,.218,.567,-.062,.55,.94,.92*act,.71)
      }else if(mood==='listen'&&p.slot%2===0){
        poseHand(s*.071,-.433,.078,-s*.47,-.84,.26,act*.86,-s*.74)
      }else if(partner){
        const ax=partner.x-x,az=partner.z-z;
        const localX=(C*ax-S*az),localZ=S*ax+C*az;
        if(s===(localX<0?-1:1)&&localZ>-.52){
          const k=act*smooth((localZ+.52)/.38);
          const level=Math.min(p.data.height,partner.data.height)/100-.083;
          poseHand(localX*.474/mesh.scale.x-shoulder.x,level/scale-shoulder.y,
            localZ*.474/scale-shoulder.z,.038*s,.99,.037,k,s*1.57);
        }
      }
    }
    if(dead&&!owns&&rest>.001){
      // Target the solved knee, including its planted foot offset. The
      // wrist rests above the patella and the fingers wrap over its front.
      wrist.lerp(aim.set(knee.x+s*.009,knee.y+.165,knee.z+.019),rest);
      palm.lerp(aim.set(-s*.084,-.83,.54),rest);
      pole.lerp(aim.set(s*.84,-.12,-.73),rest);
      loose*=1-rest;pronation=blend(pronation,s*.46,rest);
    }
    if(!reset&&owns&&!freeLine&&!r.inbound&&(shoot||passing)&&age<.118){
      // The free hand may start almost a metre away from a low dribble.
      // Sweep it in over the first part of the gather instead of snapping.
      const receiving=right===(p.hand!==-1);
      if(receiving&&age<.101){
        // Sweep the dribbling hand around the outside of the ball before
        // rolling it underneath. A linear interpolation cuts through it.
        const wrap=smooth(age/.096)*(shoot&&!stepback&&!slam&&dominant?PI:PI*.5);
        const active=1-smooth((age-.055)/.046);
        wrist.lerp(aim.set(s*gripX*sin(wrap),gripY*cos(wrap),-.082).add(localBall),active);
        palm.lerp(aim.set(0,0,1),active);
      }
      if((passing||hammer||twohand)&&!receiving){
        const out=smooth((-s*localBall.x-.065)/.194)*(1-smooth((age-.065)/.05));
        wrist.lerp(aim.set(s*.014,-.301,.356).add(shoulder),out);
      }
      wrist.sub(limb.wrist).clampLength(0,dt*14.6).add(limb.wrist);
      grip*=receiving?1:smooth(age/.1);
    }
    // Open the elbow during a tight scoop. A low dribble rises through the
    // shoulder line in just a few frames, so prepare the bend in advance.
    if(owns&&(shoot||overhead)&&!freeLine){
      const near=1-smooth((wrist.distanceTo(shoulder)-.278)/.32);
      const weight=near*(1-smooth((age-.151)/.18));
      pole.lerp(aim.set(s*1.27,-.26,-.18),weight);
    }
    let response=reset?1:attenuate(owns?(handle||shoot||passing||reach?67:44):slam?44:tip?42:shoot||block||board>.1?29:19,dt);
    if(!reset&&(!owns||handle&&grip<.01)){
      // Let the arms travel back down from the release before returning
      // to running or the relaxed lane stance. Do not delay a live grip.
      const rate=dead?4.72:catchWindow?7.8:slam||block||tip?12:actionLock?10.8:handle?9.4:7.86;
      response=Math.min(response,dt*rate/(limb.wrist.distanceTo(wrist)||.001));
    }
    limb.wrist.lerp(wrist,response);
    limb.palm.lerp(palm,response);
    limb.pole.lerp(pole,response);
    if(grip>.01&&(dt>0||reset)) {
      // Correct the final few centimetres of lag during a rapid gather.
      // The shoulders and elbows keep their damped follow-through.
      const bind=grip*smooth((.448-limb.wrist.distanceTo(wrist))/.294);
      limb.wrist.lerp(wrist,bind*.84);
      limb.palm.lerp(palm,bind*.57);
      // Keep the base of the fingers outside the ball through the hand
      // change, even when the catch transitions into a shot in one frame.
      aim.copy(limb.palm).normalize();
      ray.subVectors(limb.wrist,localBall);
      ray.addScaledVector(aim,clamp(-ray.dot(aim),0,.151));
      const pad=ray.length();
      if(pad>.018&&pad<gripX)limb.wrist.addScaledVector(ray,
        grip*Math.min(.078,gripX-pad)/pad);
    }
    // Measure clearance in the turning torso's basis. Keep the hand
    // close to the seam of the shorts without catching a swinging thumb
    // on the hip. A ball grip or a reach takes priority over clearance.
    if(loose>.15&&!owns){
      ray.subVectors(limb.wrist,torso.position);
      aim.set(0,0,1).applyQuaternion(torso.quaternion);
      const overlap=1-smooth((Math.abs(ray.dot(aim))-.103)/.207);
      aim.set(s,0,0).applyQuaternion(torso.quaternion);
      const gap=(hipWidth*2.22+.075)*overlap-ray.dot(aim);
      if(gap>0)limb.wrist.addScaledVector(aim,Math.min(reset?gap:4.2*dt,gap*smooth((loose-.15)/.68)))
    }
    ray.subVectors(limb.wrist,shoulder);
    // Let the shoulder blade follow a high release or catch. The arm
    // bones stay at their fitted lengths, even at full extension.
    const demand=ray.length();
    ray.normalize();
    const overheadReach=clamp((ray.y-.06)/.83);
    const extensionNeed=clamp(demand-reachLimit,0,.024+.038*overheadReach);
    shoulder.addScaledVector(ray,extensionNeed*clamp(grip+Number(shoot||block||reach)+board));
    wrist.copy(shoulder).addScaledVector(ray,clamp(shoulder.distanceTo(limb.wrist),.124,reachLimit));
    if(reset)limb.bendDir.set(0,0,0);
    bend(elbow,shoulder,wrist,pole.copy(limb.pole),armLength,foreLength,limb.bendDir,dt);
    segment(arm,elbow,shoulder,armLength);
    segment(fore,wrist,elbow,foreLength);
    hand.position.copy(wrist);
    const relaxed=limb.relaxed=blend(reset?loose:limb.relaxed,loose,grip>.01?1:quick);
    // A relaxed wrist follows the forearm even while the hand target
    // eases out of a jump or swing. Turn the thumb toward the running lane.
    ray.subVectors(wrist,elbow).normalize();
    aim.copy(limb.palm).normalize().lerp(ray,.74*relaxed).normalize();
    priorHand.copy(hand.quaternion);
    hand.quaternion.setFromUnitVectors(yAxis,aim.negate());
    // At a closeout the high palm faces the ball, the low hand
    // shades the passing lane. Avoid exposing both palms skyward.
    const activeGuard=actionLock||owns||board>.01||box>.01?0:guard;
    if(relaxed>.001||activeGuard>.001) {
      const angle=activeGuard*(.61+.31*pressureHand);
      ray.set(-s*(1-angle*.73),-.12-angle*.59, .057+.68*angle);

      const side=ray.dot(aim.set(1,0,0).applyQuaternion(hand.quaternion));
      const front=ray.dot(aim.set(0,0,1).applyQuaternion(hand.quaternion));
      pronation+=clamp(relaxed+activeGuard*.77)*easeAngle(pronation,Math.atan2(side,front))
    }
    const grasp=relaxed*(.292+.34*jog+.035*flair);
    fold(limb.fingers,.079,.583*grasp+1.38*fist);
    fold(limb.tips,.111,.862*grasp+1.47*fist);
    if(grip>.01) {
      // The hand's local +Z points toward the thumb pad. Turn that surface
      // inward so the fingers contour the ball instead of crossing its core.
      ray.subVectors(localBall,wrist);
      const facingX=ray.dot(aim.set(1,0,0).applyQuaternion(hand.quaternion));
      const facingZ=ray.dot(aim.set(0,0,1).applyQuaternion(hand.quaternion));
      pronation+=grip*easeAngle(pronation,Math.atan2(facingX,facingZ));
    }
    if(jumper&&dominant&&!owns){
      // During the snap the fingers swing forward over the ball. The
      // palm follows the same arc until the elbow starts to relax.
      const roll=blend(1.17,-1.167-.1*flair,flexWrist);
      ray.set(.067*handSide,-cos(roll),sin(roll));
      const sx=ray.dot(aim.set(1,0,0).applyQuaternion(hand.quaternion));
      const sz=ray.dot(aim.set(0,0,1).applyQuaternion(hand.quaternion));
      pronation+=(1-armHold)*easeAngle(pronation,Math.atan2(sx,sz));
    }
    // Twist is measured from the preceding physical hand frame. A raw
    // roll angle is discontinuous when the fingers pass through vertical.
    if(!reset){
      deltaHand.copy(hand.quaternion).invert().multiply(priorHand);
      const old=2*Math.atan2(deltaHand.y,deltaHand.w);
      pronation=old+easeAngle(old,pronation)*blend(quick,response,grip);
    }
    hand.rotateY(pronation);
    if(!reset&&grip<.01){
      const limit=dt*(shoot||block?34:reach||pass||handle?29:22);
      const angle=priorHand.angleTo(hand.quaternion);
      if(angle>limit)hand.quaternion.slerp(priorHand,1-limit/angle)
    }
    if(dribble&&(handle?(source?t<.51:t>.49):right?r.handBias>.66:r.handBias<.34)&&wrist.distanceToSquared(localBall)<.118){
      // Keep a small palm and individual pads above the sphere after wrist rotation.
      let lift=0;
      for(let pad=0;pad<11;pad++){
         if(pad<3)ray.set((pad-1)*.025,-.034,.014);
         else if(pad<6)ray.set((pad-4)*.036,-.076,.012);
         else if(pad<9)ray.set((pad-7)*.034,-.134,.014);
         else if(pad===9)ray.set(s*.043,-.061,.014);else ray.set(0,.004,0);
         ray.applyQuaternion(hand.quaternion).add(wrist).sub(localBall);
         const radius=.125/scale+(pad<3?.017:pad<6?.013:pad<9?.011:pad===9?.019:.033);
         const dy=Math.sqrt(Math.max(0,radius*radius-ray.x*ray.x-ray.z*ray.z));
         if(dy>0&&ray.y>=-.017)lift=Math.max(lift,dy-ray.y)
      }
      if(lift>.0001){
         wrist.y+=Math.min(.118,lift);
         wrist.sub(shoulder).clampLength(0,reachLimit).add(shoulder);
         bend(elbow,shoulder,wrist,pole.copy(limb.pole),armLength,foreLength,limb.bendDir,0);
         segment(arm,elbow,shoulder,armLength);
         segment(fore,wrist,elbow,foreLength);
         hand.position.copy(wrist);
      }
    }
    if(relaxed>.15&&!owns&&grip<.01&&wrist.y<hip+.247){
      // Clear the moving shorts as the hand passes the opposite-moving
      // thigh. Sample the palm and curled fingertips along the thigh axis.
      aim.subVectors(anchor,knee).normalize();
      let offset=0;
      for(let pad=0;pad<4;pad++){
        if(pad){
          ray.set((pad-2)*.037,pad===2?-.157:-.145,.017).applyQuaternion(limb.tips.quaternion).add(limb.tips.position)
            .applyQuaternion(limb.fingers.quaternion).add(limb.fingers.position);
        }else ray.set(0,-.069,.014);
        ray.applyQuaternion(hand.quaternion).add(wrist).sub(knee);
        const along=ray.dot(aim);
        ray.addScaledVector(aim,-clamp(along,0,thighLength));
        const rad=(.123-.022*smooth((along-.28)/.246))*mesh.userData.frame+(pad?.025:.038);
        const lateral=s*ray.x;
        const gap=rad-Math.hypot(lateral,ray.y,.85*ray.z);
        offset=Math.max(offset,gap*(1+.68*smooth((.115-lateral)/.105)));
      }
      if(offset>0){
        wrist.x+=s*Math.min(.102,offset)*smooth((relaxed-.15)/.65);
        wrist.sub(shoulder).clampLength(0,reachLimit).add(shoulder);
        bend(elbow,shoulder,wrist,pole.copy(limb.pole),armLength,foreLength,limb.bendDir,0);
        segment(arm,elbow,shoulder,armLength);
        segment(fore,wrist,elbow,foreLength);
        hand.position.copy(wrist);
      }
    }
  }
}
function basketball() {
  const w=256,h=128, pixels=new Uint8Array(w*h*4);
  for(let i=0;i<w*h;i++){
    const a=TAU*((i%w)+.5)/w, b=PI*((Math.floor(i/w)+.5)/h-.5);
    const x=cos(b)*cos(a), y=sin(b), z=cos(b)*sin(a);
    const distance=Math.min(Math.abs(y),Math.abs(x),Math.abs(Math.abs(z)-.29-.445*y*y));
    const k=clamp((distance-.028)*68);
    const grain=5.5*sin(i*1.1738);
    pixels[4*i]=blend(37,248+grain,k);
    pixels[4*i+1]=blend(18,100+grain,k);
    pixels[4*i+2]=blend(12,14+grain,k);
    pixels[4*i+3]=255;
  }
  const tex=new T.DataTexture(pixels,w,h,T.RGBAFormat);
  tex.colorSpace=T.SRGBColorSpace;
  tex.generateMipmaps=true;
  tex.minFilter=T.LinearMipmapLinearFilter;
  tex.magFilter=T.LinearFilter;
  tex.needsUpdate=true;
  const mat=new T.ShaderMaterial({
    uniforms:{panel:{value:tex}},
    vertexShader:`
      varying vec2 coords;
      varying vec3 N,V;
      void main() {
        coords=uv;
        N=normalMatrix*normal;
        vec4 point=modelViewMatrix*vec4(position,1.);
        V=-point.xyz;
        gl_Position=projectionMatrix*point;
      }
    `,
    fragmentShader:`
      uniform sampler2D panel;
      varying vec2 coords;
      varying vec3 N,V;
      void main() {
        vec3 n=normalize(N);
        float k=dot(n,vec3(-.414,.739,.526));
        float d=dot(n,normalize(V));
        float bands=.51+.29*smoothstep(-.11,-.07,k)+.31*smoothstep(.42,.47,k);
        vec3 result=texture2D(panel,coords).rgb*bands;
        result+=vec3(.28,.193,.102)*smoothstep(.87,.89,k);
        result+=vec3(.57,.29,.102)*(1.-smoothstep(.24,.32,d))*max(0.,n.y);
        gl_FragColor=vec4(mix(vec3(.015,.005,.009),result,smoothstep(.12,.23,d)),1.);
        #include <colorspace_fragment>
      }
    `
  });
  const mesh=new T.Mesh(new T.SphereGeometry(.125,24,16),mat);
  mesh.name='Ball';
  return mesh;
}
function softShadows() {
  const dim=64, data=new Uint8Array(dim*dim*4);
  for(let i=0;i<dim*dim;i++) {
    const x=((i%dim)-31.5)/32,y=(Math.floor(i/dim)-31.5)/32;
    data.set([255,255,255,Math.round(255*clamp(1-x*x-y*y)**1.72)],4*i);
  }
  const tex=new T.DataTexture(data,dim,dim,T.RGBAFormat);
  tex.magFilter=T.LinearFilter; tex.minFilter=T.LinearFilter; tex.needsUpdate=true;
  const material = new T.MeshBasicMaterial({map:tex,color:0x211923,opacity:.435,transparent:true,depthWrite:false});
  const shadows=new T.InstancedMesh(new T.PlaneGeometry(2,2).rotateX(-PI/2),material,32);
  shadows.instanceMatrix.setUsage(T.DynamicDrawUsage);
  shadows.frustumCulled=false;
  shadows.renderOrder=-10;
  shadows.name='Player and ball shadows';
  return shadows;
}

export function makeAthletes(scene) {
  const rigs=[], basket=basketball(), shadows=softShadows();
  const portraits=makePortraits(rigs);
  const material=celMaterial(), ink=celMaterial(true);
  scene.add(basket, shadows);
  const matrix=new T.Matrix4();
  function addShadow(x,z,w,d) {
    matrix.makeScale(w,1,d).setPosition(x,.012,z);
    shadows.setMatrixAt(shadows.count++,matrix);
  }
  function removeRig(r) {
    portraits.detach(r);
    scene.remove(r.mesh);
    r.mesh.skeleton.dispose();
    r.silhouette.dispose();
    r.mesh.geometry.dispose();
  }
  function update(players,ball,dt=0,time=0,cinema=false,state=null) {
    material.uniforms.trackNear.value=ink.uniforms.trackNear.value=cinema;
    shadows.count=0;
    const sending=state?.windup?.kind==='pass'?state.windup:null;
    const flight=(state?.phase==='pass'||state?.flight?.jumpBall)?state.flight:null;
    const inbound=state?.phase==='inbound'?state.flight:null;
    const w=state?.whistle;
    const sideline=w&&!w.total&&['release','flight'].includes(w.stage)?w.receiver:null;
    const target=sending?.to??flight?.to??inbound?.passer??sideline??
      (w?.stage==='feed'?(w.total?w.from:w.passer):null);
    const carrier=players[ball.owner];
    while(rigs.length>players.length) removeRig(rigs.pop());
    for(let i=0;i<players.length;i++) {
      const p=players[i];
      // A reset can keep the same athlete ID in another team's colors.
      const kit=p.team||p.showcase?p.data.kit:teams[0]?.kit;
      if(!rigs[i]||rigs[i].id!==p.data.id||rigs[i].origin!==p.data.origin||rigs[i].no!==p.data.no||rigs[i].kit!==kit||rigs[i].team!==p.team){
        if(rigs[i]) removeRig(rigs[i]);
        const r = rigs[i] = makeRig(p,material,ink);
        r.mesh.boundingSphere=new T.Sphere(vec(0,1,0),1.7);
        r.origin=p.data.origin;r.no=p.data.no;
        r.mesh.userData.showcase=!!p.showcase;
        portraits.register(r);
        scene.add(r.mesh);
      }
      rigs[i].mesh.visible=!p.practiceHidden;
      if(p.practiceHidden)continue;
      const feed=target!==i ? 0 : sending||w?.stage==='release' ? .64 : flight?.style==='alley' ? .62 : 1;
      // A baseline pass can be in the inbounder's hands for several
      // frames before legal possession resumes outside the endline.
      const serve=inbound?.passer===i&&(inbound.periodStart||inbound.duration-inbound.time<.073)&&!p.jump;
      // Keep contact for the last push even when ownership transfers on this tick.
      const release=flight?.from===i&&flight.time<1e-6&&p.action==='pass'||
        w?.stage==='flight'&&w.t<1e-6&&(w.total?w.from:w.passer)===i||
        w?.stage==='dead'&&w.t<1e-6&&w.from===i&&p.action==='dribble';
      animate(rigs[i],p,ball,ball.owner===i||release,dt,time,addShadow,feed,carrier,serve,players,state?.flight);
    }
    basket.quaternion.set(ball.spinX??0,ball.spinY??0,ball.spinZ??0,ball.spinW??1).normalize();
    basket.visible=!ball.practiceHidden;
    basket.position.set(ball.x,ball.y,ball.z);
    const diameter=.173+clamp(ball.y*.035,0,.13);
    if(basket.visible)addShadow(ball.x,ball.z,diameter,diameter*.9);
    shadows.instanceMatrix.needsUpdate=true;
  }
  function resetPose(){
    for(const r of rigs)r.ready=false;
  }
  function dispose(){
    while(rigs.length)removeRig(rigs.pop());
    portraits.dispose();
    material.dispose();ink.dispose();
    for(const object of [shadows,basket]){
      scene.remove(object);
      object.traverse(child=>{
        if(child.isInstancedMesh)child.dispose();
        child.material?.uniforms?.panel?.value?.dispose();child.geometry?.dispose();child.material?.map?.dispose();child.material?.dispose();
      });
    }
  }
  return {update,resetPose,dispose,detail:portraits.update,headAt(index,out){return rigs[index]?.head.getWorldPosition(out)}};
}
