// The score sheet provides the actual reserves. Pose directly from the match
// clock so a replay can scrub through a celebration in either direction.
import * as T from './three.module.js';
import {teams} from './league.js';
import {benchList} from './table.js';
import {tossRelease} from './tip.js';

const vec=()=>new T.Vector3();
const {sin,cos,PI}=Math,clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const smooth=t=>(t=clamp(t),t*t*(3-2*t)),mix=(a,b,t)=>a+(b-a)*t;
const ink=0x0d1221,navy=0x192945,white=0xf8f7ef,steel=0x617290;
const tones=[0xffbf8f,0xf1a371,0xc77950,0xad603b,0x8a4c34,0x6f3d31];
const hair=[0x1a1521,0x241b27,0x583327,0x151724,0x312226,0x302333];
const accents=[0xf63722,0x38b9ff,0xffbd30,0xb09dfa];

function uniforms(){
  return new T.ShaderMaterial({
    vertexColors:true,
    vertexShader:`
      #include <common>
      #include <skinning_pars_vertex>
      attribute vec2 paint;
      varying vec3 tint;
      void main(){
        mat4 part=getBoneMatrix(skinIndex.x);
        vec4 body=part*vec4(position,1.);
        vec3 n=mat3(part)*normal;
        n/=max(.0001,length(n));
        float k=dot(n,vec3(-.48,.73,.42));
        float face=1.-step(.4,abs(paint.x-1.));
        vec3 tone=mix(vec3(.27,.32,.5),vec3(.49,.26,.27),face);
        tone=mix(tone,vec3(.62,.65,.76),step(-.18,k));
        tone=mix(tone,vec3(1.,.95,.92),step(.28,k));
        tint=color*mix(tone,vec3(1.),step(2.5,paint.x));
        tint+=vec3(.061,.05,.04)*step(.82,k);
        vec3 ray=normalize(cameraPosition-body.xyz);
        tint*=.68+.32*smoothstep(.05,.23,abs(dot(ray,n)));
        gl_Position=projectionMatrix*viewMatrix*body;
        // Don't let a reverse courtside dolly pass through the bench.
        if(cameraPosition.z < -8.1 && cameraPosition.y<3.35)
          gl_Position=vec4(2.,2.,2.,1.);
      }`,
    fragmentShader:`
      varying vec3 tint;
      void main(){
        gl_FragColor=vec4(tint,1.);
        #include <colorspace_fragment>
      }`
  })
}

// A single skin per sideline in WebGL. The same data also feeds the small
// depth-buffered tiles in software, split at seat boundaries for culling.
function geometry(){
  const pos=[],rgb=[],indices=[],joints=[],weights=[],paint=[],bones=[];
  const colors=new Map();
  function bone(){
    const b=new T.Bone();b.indexInBench=bones.length;bones.push(b);
    return b
  }
  function vertex(b,c,x,y,z,kind=0){
    let v=colors.get(c);
    if(!v){v=new T.Color(c);colors.set(c,v)}
    pos.push(x,y,z);rgb.push(v.r,v.g,v.b);
    joints.push(b.indexInBench,0,0,0);weights.push(1,0,0,0);paint.push(kind,1)
  }
  // Each ring is [height, half width, half depth, offset Z, offset X].
  function loft(b,c,rings,n=8,kind=0){
    for(let j=0;j<rings.length;j++){
      const [y,w,d,z=0,x=0]=rings[j],v=pos.length/3;
      for(let i=0;i<n;i++){
        const a=2*PI*i/n;
        vertex(b,c,x+sin(a)*w,y,z+cos(a)*d,kind);
        if(j){
          const q=v+i,r=v+(i+1)%n;
          indices.push(q-n,r-n,r,q-n,r,q)
        }
      }
    }
  }
  function patch(b,c,points,kind=3){
    const k=pos.length/3;
    for(const p of points)vertex(b,c,...p,kind);
    for(let j=2;j<points.length;j++)indices.push(k,k+j-1,k+j)
  }
  function box(b,c,x,y,z,w,h,d){
    const a=x-w/2,A=x+w/2,u=y-h/2,U=y+h/2,r=z-d/2,R=z+d/2;
    const corners=[[a,u,R],[A,u,R],[A,U,R],[a,U,R],[a,u,r],[A,u,r],[A,U,r],[a,U,r]];
    for(const points of [[0,1,2,3],[5,4,7,6],[1,5,6,2],[4,0,3,7],[3,2,6,7],[4,5,1,0]])
      patch(b,c,points.map(i=>corners[i]),0)
  }
  function build(material){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    g.setAttribute('paint',new T.Float32BufferAttribute(paint,2));
    g.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4));
    g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
    g.setIndex(indices);g.computeVertexNormals();
    const mesh=new T.SkinnedMesh(g,material);
    for(const b of bones)if(!b.parent)mesh.add(b);
    mesh.bind(new T.Skeleton(bones));
    return mesh
  }
  return {loft,box,patch,bone,build}
}

function face(shape,b,tone,style,coach){
  const {loft,patch}=shape,h=coach?(style?0x68616a:0x302839):hair[style%hair.length];
  const jaw=coach?.078:.067;
  loft(b,tone,[[-.134,0,0,.046],[-.111,.048,.067,.04],[-.078,jaw,.088,.024],
    [-.027,.092,.103,.006],[.05,.092,.106],[.102,.065,.071],[.117,0,0]],coach?16:10,1);
  loft(b,tone,[[-.055,0,0,.113],[-.045,.013,.02,.115],[.007,.009,.009,.106]],6,1);
  for(const s of [-1,1]){
    loft(b,tone,[[-.055,0,0,0,s*.094],[-.018,.018,.022,0,s*.094],
      [.012,0,0,0,s*.094]],6,1);
    const local=(c,points)=>patch(b,c,s<0?points.map(([x,y,z])=>[-x,y,z]).reverse():points);
    local(white,[[.016,-.018,.112],[.052,-.017,.101],[.062,-.005,.091],[.016,-.007,.112]]);
    local(ink,[[.024,-.019,.117],[.041,-.018,.114],[.041,-.004,.114],[.024,-.005,.117]]);
    local(h,[[.01,.001,.113],[.07,.006,.083],[.059,.018,.096],[.015,.012,.113]]);
    local(coach?0x7c7b81:h,[[.081,-.024,.047],[.098,-.01,.016],[.094,.056,.031],[.079,.055,.07]]);
    local(ink,[[.015,-.008,.116],[.057,-.005,.1],[.067,-.001,.094],[.017,-.004,.116]]);
    if(coach&&!style){
      // Reading glasses with the brows visible over the upper rim.
      local(ink,[[.008,-.006,.124],[.074,-.004,.099],[.077,.002,.097],[.008,.001,.124]]);
      local(ink,[[.021,-.039,.121],[.066,-.035,.106],[.065,-.031,.106],[.019,-.035,.121]]);
      local(ink,[[.066,-.035,.106],[.077,.002,.097],[.071,.002,.101],[.061,-.033,.108]]);
      local(0x8f5142,[[.021,-.049,.112],[.05,-.08,.099],[.04,-.062,.104]]);
    }
  }
  if(coach&&!style)patch(b,ink,[[-.012,-.007,.122],[.012,-.007,.122],[.012,0,.122],[-.012,0,.122]]);
  const crown=coach?.16:.139+(style%3)*.017;
  loft(b,h,[[.031,.098,.117,-.006],[.086,.107,.12,-.003],
    [crown-.024,.075,.092,-.013,-.012],[crown,0,0,-.015,-.034]],12,2);
  loft(b,h,[[-.089,.059,.041,-.048],[-.012,.091,.058,-.051],
    [.068,.099,.079,-.046]],10,2);
  if(!coach&&(style===1||style===5))
    loft(b,style===1?white:navy,[[.023,.102,.12,-.004],[.047,.106,.123,-.004]],12);
  if(!coach&&style===3)
    loft(b,h,[[.043,.02,.017,-.096],[.092,.061,.068,-.122],[.14,.046,.044,-.122],[.152,0,0,-.122]],8,2);
  for(let k=0;k<(coach?2:4);k++){
    const x=-.09+k*.043,d=.119-6*x*x;
    patch(b,h,[[x+.027,.041-(coach?.021:.036)-.009*sin(k+style),d],
      [x+.052,.079,.117-4*(x+.05)**2],[x,.069,.122-4*x*x]]);
  }
  patch(b,coach?0x79717c:0x534555,[[-.085,.089,.077],[-.038,.121,.094],[.031,.128,.089],[-.045,.132,.082]]);
}

function playbook(shape,b){
  const {box,patch}=shape;
  box(b,navy,0,0,0,.414,.292,.024);
  box(b,white,0,0,.013,.391,.266,.004);
  box(b,steel,0,.126,.022,.088,.034,.011);
  function stroke(c,x,y,X,Y,w=.0035){
    const d=Math.hypot(X-x,Y-y),dx=(Y-y)*w/d,dy=(x-X)*w/d;
    patch(b,c,[[x+dx,y+dy,.017],[X+dx,Y+dy,.017],[X-dx,Y-dy,.017],[x-dx,y-dy,.017]])
  }
  stroke(navy,0,-.132,0,.109);
  for(const s of [-1,1]){
    for(const j of [-1,1])stroke(navy,s*.191,j*.047,s*.109,j*.047);
    stroke(navy,s*.109,-.047,s*.109,.047);
    for(let i=-4;i<4;i++){
      const a=PI*i/8,u=PI*(i+1)/8;
      stroke(steel,s*(.185-.13*cos(a)),.111*sin(a),s*(.185-.13*cos(u)),.111*sin(u),.002)
    }
    for(let i=0;i<5;i++){
      const x=s*(.107+.061*sin(i*3.46)),y=.047*(i-2);
      box(b,s===1?0xd62328:0x173865,x,y,.019,.014,.014,.004)
    }
  }
  stroke(0xe02920,-.061,-.048,.052,.019);stroke(0xe02920,.052,.019,.122,.017)
}

function chair(shape,b,accent){
  const {loft,box}=shape;
  for(const s of [-1,1]){
    for(const j of [-1,1])box(b,steel,s*.22,.217,j*.173,.032,.425,.03);
    box(b,steel,s*.219,.637,-.194,.029,.54,.031)
  }
  box(b,navy,0,.422,0,.534,.066,.441);
  box(b,0x253553,0,.769,-.203,.506,.258,.067);
  box(b,accent,0,.878,-.201,.506,.029,.073);
  loft(b,0x091121,[[.007,.38,.481,.163],[.008,0,0,.163]],10,3)
}
function person(shape,team,index,data,trim){
  const {bone,loft,patch,box}=shape,coach=index===-1,staff=index===-2,official=index===-3;
  const group=bone(),body=bone(),head=bone(),mouth=bone();
  const root=bone(),scale=coach?.955:staff?.944:data.height/196;
  const tone=tones[data?.skin??(team?2:1)]||tones[1];
  const top=official?0x979fae:coach?0x24304a:staff?navy:team?0xe9eef6:Number('0x'+teams[0].kit.slice(1));
  const band=official?0x161a21:coach?0x414b61:staff?trim:team?navy:white;
  const pants=official?0x111823:coach?0x1b2234:0x192640;
  if(!coach&&!official)chair(shape,root,trim);
  else loft(root,0x091121,[[.008,.409,.261,.057],[.009,0,0,.057]],12,3);
  group.add(body,head);head.add(mouth);
  loft(body,pants,[[-.095,.11,.112],[-.02,.192,.124],[.127,.164,.126]],10);
  loft(body,top,[[coach?-.075:.051,.187,.134],[.15,.18,.133],[.32,.195,.14],
    [.46,.222,.137],[.55,.231,.113],[.595,.19,.093],[.624,.084,.074]],12);
  loft(body,tone,[[.56,.074,.069],[.667,.073,.07],[.729,.074,.072,.021]],8,1);
  if(official){
    loft(body,band,[[.556,.162,.116],[.635,.086,.082]],10);
    for(const s of [-1,1]){
      const strap=[[0,.367,.148],[s*.014,.373,.148],[s*.079,.601,.101],[s*.066,.608,.101]];
      patch(body,band,s===1?strap:strap.reverse())
    }
    box(body,ink,0,.349,.156,.043,.048,.026);
    box(body,0xe95826,.107,.462,.127,.069,.048,.012);
    box(body,white,0,.449,-.139,.137,.052,.012)
  }else if(coach){
    // Lapels, shirt, tie and pocket square.
    patch(body,white,[[0,.234,.149],[.094,.622,.08],[0,.572,.123],[-.094,.622,.08]]);
    patch(body,trim,[[-.021,.357,.153],[.002,.278,.15],[.024,.357,.153],[.01,.577,.129],[-.012,.577,.129]]);
    for(const s of [-1,1]){
      const points=[[.003,.225,.149],[.144,.471,.121],[.113,.492,.125],[.141,.526,.106],[.094,.62,.081]];
      patch(body,band,s===1?points:points.map(([x,y,z])=>[-x,y,z]).reverse())
    }
    patch(body,white,[[.138,.414,.115],[.198,.429,.079],[.19,.448,.086],[.141,.436,.114]]);
    box(body,steel,0,.176,.14,.016,.016,.006)
  }else{
    loft(body,band,[[.576,.147,.116],[.636,.087,.081]],10);
    box(body,band,0,.335,.141,.009,.496,.005);
    box(body,band,.099,.463,.13,.066,.025,.007);
    for(const s of [-1,1]){
      const a=[[.014,.372,.151],[.204,.457,.082],[.19,.489,.095],[.016,.398,.154]];
      patch(body,band,s===1?a:a.map(([x,y,z])=>[-x,y,z]).reverse());
    }
  }
  face(shape,head,tone,data?.hair??team,coach);
  patch(mouth,0x54252f,[[-.024,-.008,0],[.016,-.01,0],[.03,.009,-.001],[-.03,.006,-.001]]);
  const limbs=[];
  for(const s of [-1,1]){
    const arm=bone(),fore=bone(),palm=bone(),thigh=bone(),shin=bone(),foot=bone();
    group.add(arm,fore,palm,thigh,shin,foot);
    loft(thigh,pants,[[-.59,0,0],[-.557,.072,.08],[-.466,.094,.087],[-.162,.114,.12],[.02,.101,.111],[.072,0,0]],8);
    loft(shin,pants,[[-.483,.06,.061],[-.411,.055,.061],[-.174,.079,.083],[-.029,.079,.087],[.048,.074,.074],[.079,0,0]],8);
    if(!coach&&!official)for(const [piece,w,d,L] of [[thigh,.113,.085,.51],[shin,.083,.059,.46]]){
      const stripe=[[s*d,-L,-.021],[s*d,-L,.021],[s*w,0,.021],[s*w,0,-.021]];
      patch(piece,trim,s<0?stripe:stripe.reverse())
    }
    loft(foot,coach||official?ink:white,[[-.097,0,0,.063],[-.094,.083,.161,.062],
      [-.044,.086,.148,.053],[.006,.074,.104,.01],[.052,.063,.072]],8);
    if(!coach)loft(foot,band,[[.035,.067,.076],[.074,.06,.064]],8);
    loft(foot,coach?0x35415b:trim,[[-.09,.084,.163,.062],[-.074,.087,.162,.06]],8);
    loft(arm,top,[[-.401,0,0],[-.368,.061,.064],[-.206,.073,.084],[-.028,.091,.091],[.04,.069,.068],[.072,0,0]],8);
    if(!coach)loft(arm,band,[[-.117,.084,.091],[-.086,.087,.093]],8);
    loft(fore,official?tone:top,[[-.321,.046,.044],[-.195,.056,.058],[-.039,.067,.068],[.043,.063,.061],[.066,0,0]],8);
    loft(fore,official?tone:coach?white:band,[[-.339,.045,.044],[-.303,.048,.048]],8);
    loft(palm,tone,[[-.14,0,0],[-.119,.042,.036],[-.059,.049,.046],[.007,.038,.037]],7,1);
    loft(palm,tone,[[-.109,0,0,.022,.039],[-.076,.021,.022,.026,.034],[-.024,.012,.012,.023,.022]],6,1);
    if(coach&&s===-1)loft(palm,tone,[[-.194,0,0,0,.024],[-.177,.011,.012,0,.024],[-.107,.013,.012,0,.024]],6,1);
    limbs.push({s,arm,fore,palm,thigh,shin,foot})
  }
  const pad=coach?bone():null;
  if(pad){group.add(pad);playbook(shape,pad)}
  return {group,root,body,head,mouth,limbs,pad,team,index,scale,staff,coach}
}

const origin=vec(),tip=vec(),elbow=vec(),axis=vec(),pole=vec(),down=new T.Vector3(0,-1,0);
const wrist=vec(),goal=vec(),hips=vec(),knee=vec(),ankle=vec(),prop=vec();
function segment(joint,a,b,length){
  joint.position.copy(a);axis.subVectors(b,a);
  joint.scale.y=axis.length()/length;
  joint.quaternion.setFromUnitVectors(down,axis.normalize())
}
function bend(a,b,target,L,R){
  axis.subVectors(b,a);
  const len=clamp(axis.length(),.035,L+R-.0001);
  axis.normalize();
  const along=(len*len+L*L-R*R)/(2*len);
  pole.addScaledVector(axis,-pole.dot(axis)).normalize();
  target.copy(a).addScaledVector(axis,along).addScaledVector(pole,Math.sqrt(Math.max(0,L*L-along*along)))
}

function pose(actor,g,clock){
  const {group,root,body,head,mouth,limbs,pad,team,index:i,coach,staff,scale}=actor;
  const side=team?1:-1,seat=staff?3.67:coach?6.25:9.05+i*.733;
  const x=side*seat,z=coach?-8.76:-9.078;
  const yaw=coach?0:side*(staff?.12:-.154);
  root.position.set(x,0,z);root.rotation.y=yaw;
  group.position.copy(root.position);group.rotation.y=yaw;
  group.scale.setScalar(scale);
  const h=g.huddle,meeting=!!h&&h.team===team;
  const time=h?h.elapsed:clock;
  const brief=meeting?smooth(time/.54):0;
  const seed=.65+i*2.676+team*1.34;
  const b=g.ball,track=Math.atan2(b.x-x,Math.max(1.8,b.z-z))-yaw;
  const aim=clamp(track,-1.14,1.14);
  const faceCourt=mix(aim,coach?.46*sin(time*2.06+.48):clamp(Math.atan2(6.25*side-x,.54)-yaw,-1.22,1.22),brief);
  const delay=.06+(i+2)*.031+.052*sin(seed);
  const t=(g.cheer&&!h?clock-g.cheer.start:-4)-delay;
  const us=g.cheer?.team===team;
  // The rank comes from the already-adjudicated play, so a routine layup
  // gets applause while the entire bench rises for a dunk or go-ahead shot.
  const rank=g.cheer?.rank??5;
  const stand=!staff&&(rank>=4||rank===3&&(i===0||i===2));
  const react=smooth(t/.24)*(1-smooth((t-1.64)/.54));
  const rise=us&&stand?smooth((t-.073)/.38)*(1-smooth((t-1.58-.18*sin(seed))/.56)):0;
  const energy=(us?1:0)*smooth((t-.105)/.315)*(1-smooth((t-(rank>=3?1.45:.82))/.48));
  const breath=.008*sin(seed+time*3.68);
  const leanLoad=us?(stand?.29:.044)*react*(1-rise):-.127*react;
  const airtime=clamp(t-.422,0,.253);
  const jump=us&&stand&&rank>=4&&!coach&&i%3===0?4.905*airtime*(.253-airtime):0;
  const seated=.46/scale+.113;
  const hip=coach?1.046:mix(seated,1.061+.012*sin(13*t+seed),rise);
  const forward=coach?0:mix(.012,.363,smooth(rise*1.55));
  const leaning=coach?.063+.095*brief+.026*sin(time*3.72):
    mix(.214+.106*sin(seed)+leanLoad,.072,rise)+.066*brief;
  const sway=coach?.021*sin(time*2.44):.021*sin(seed+time*1.71)+.026*energy*sin(t*8+seed);
  body.position.set(sway,hip+jump,forward);
  body.rotation.set(leaning+breath,faceCourt*(coach?.29:.184),sway*.57,'YXZ');
  const explaining=brief*smooth((.56+cos(3*time))/.91);
  head.position.set(0,.747+breath,.038).applyQuaternion(body.quaternion).add(body.position);
  head.rotation.set(.036+.35*explaining-.13*energy+.042*sin(time*4+seed)+.027*brief*sin(time*12),
    faceCourt*(coach?.91:.878)*(1-.72*explaining)+.047*sin(seed+time*2.21),
    sway*1.37,'YXZ');
  mouth.position.set(0,-.079,.115);
  mouth.scale.y=.247+(coach?brief*(.66+.44*sin(time*19)):1.14*energy);
  if(pad){
    // Tilt the playboard up to show the gathered team, and keep the grip
    // attached as the coach turns from one side of the huddle to the other.
    pad.position.set(mix(.31,.079,brief),mix(1.069,1.26+.041*sin(time*3),brief),mix(.167,.427,brief));
    pad.rotation.set(mix(-.05,-.98,brief),mix(1.2,faceCourt*.38,brief),-.056+.063*sin(time*2),'YXZ')
  }

  for(const {s,thigh,shin,foot,arm,fore,palm} of limbs){
    // The shoe remains in place during a rise. The hips move over the
    // feet before the legs extend, with one knee staggered in front.
    hips.copy(body.position);hips.x+=s*.104;
    ankle.set(s*(coach?.176:.19+.021*cos(seed+s)),.097+jump,coach?s*.09:.417+s*.036);
    pole.set(s*(.18+.14*(1-rise)),0,1);
    bend(hips,ankle,knee,.518,.484);
    segment(thigh,hips,knee,.517);segment(shin,knee,ankle,.478);
    foot.position.copy(ankle);foot.rotation.y=s*.146;

    origin.set(s*.212,.536,0).applyQuaternion(body.quaternion).add(body.position);
    if(coach){
      if(s===1){
        wrist.set(.192,.073,.023).applyQuaternion(pad.quaternion).add(pad.position);
        goal.set(.137,.007,.047).applyQuaternion(pad.quaternion).add(pad.position);
      }else{
        // Free hand taps the board, then directs a cut out on court.
        wrist.set(-.314,1.026+(stand?.917:.308)*energy,.172+.134*energy);
        goal.set(-.304,.869+(stand?1.21:.535)*energy,.205+.147*energy);
        if(brief){
          prop.set(-.115+sin(time*4.1)*.072,.027*cos(time*5.16),.028).applyQuaternion(pad.quaternion).add(pad.position);
          tip.set(-.31+.195*sin(time*2.05),1.682+.116*sin(time*3),.822).lerp(prop,explaining);
          goal.lerp(tip,brief);
          prop.copy(tip);
          prop.x-=.105*explaining;prop.y+=.112*explaining;prop.z-=.17-.14*explaining;
          wrist.lerp(prop,brief);
        }
      }
    }else{
      const clap=!stand||i%4===2||i%4===3;
      const double=i%4===0;
      const lifted=clap||double||s===side;
      const beat=sin(t*(13.55+.62*cos(seed))+seed);
      const open=.058+.172*(1-clamp(.4+beat*.85));
      const up=lifted?.507+.103*beat:-.274+.039*beat;
      const w=clap?open:lifted?.232+.039*sin(t*9+seed):.243;
      wrist.set(s*mix(.118+.052*cos(seed),w,energy),
        origin.y+mix(-.393+.039*sin(seed+s),clap?-.054+.06*beat:up,energy),
        origin.z+mix(.4,clap?.46:lifted?.132:.254,energy));
      // The assistant and a few reserves follow the play with a hand
      // under the chin. Release it first when they spring to their feet.
      const ponder=s===side&&(staff||i%4===1);
      const think=ponder?(1-smooth((t+.083)/.23)*(1-smooth((t-2.17)/.34)))*
        (.952+.048*sin(time*1.73+seed)):0;
      if(think){
        tip.set(0,-.202,.153).applyQuaternion(head.quaternion).add(head.position);
        wrist.lerp(tip,think);
      }
      goal.copy(wrist);goal.x-=s*mix(.056,clap?.013:.004,energy)*(1-think);
      goal.z+=mix(.082,clap?.094:.033,energy)-think*.11;
      goal.y+=mix(-.049,clap?.076:lifted?.135:.084,energy)+think*.145
    }
    axis.subVectors(wrist,origin);
    if(axis.lengthSq()>.666**2)wrist.copy(origin).addScaledVector(axis,.666/axis.length());
    // Rotate the hinge with the reach. A fixed down/back axis becomes
    // parallel to a rising fist halfway up and flips the elbow in one tick.
    if(coach)pole.set(s*.76,-1,-.87);
    else pole.set(s*.085,origin.z-wrist.z,wrist.y-origin.y);
    bend(origin,wrist,elbow,.347,.326);
    segment(arm,origin,elbow,.348);segment(fore,elbow,wrist,.326);
    palm.position.copy(wrist);palm.quaternion.setFromUnitVectors(down,axis.subVectors(goal,wrist).normalize())
  }
}

// The toss is driven by the same ball as the two jumpers. Evaluate the
// official from the game clock so scrubbing backwards never accumulates
// extra steps or starts a second toss.
function officiate(item,g,clock){
 const {root,group,body,head,mouth,limbs,scale}=item.actors[0];
 const t=g.opening?0:g.quarter===1?clock-g.periodStart:10;
 const load=smooth((t-.66)/.39)*(1-smooth((t-1.05)/.24));
 const release=t-tossRelease,follow=smooth(release/.16),lower=smooth((release-.23)/.56);
 const u=clamp((t-1.43)/3.8),dist=7.31*smooth(u);
 const stride=dist/.609,drive=smooth(u/.21)*(1-smooth((u-.79)/.21));
 const z=-.71-dist,x=0;
 const track=smooth((t-2.8)/1.9)*clamp(Math.atan2(g.ball.x,Math.max(1,g.ball.z-z)),-1.13,1.13);
 item.center.set(x,1.04,z);
 item.mesh.boundingSphere.center.copy(item.center);
 group.position.set(x,0,z);root.position.copy(group.position);group.scale.setScalar(scale);
 body.position.set(.021*drive*sin(PI*stride),1.045-.123*load-.067*drive+.019*drive*cos(2*PI*stride),0);
 body.rotation.set(.088+.196*load-.07*follow+.092*lower,.22*track+.068*drive*sin(PI*stride),0,'YXZ');
 head.position.set(0,.75,.041).applyQuaternion(body.quaternion).add(body.position);
 head.rotation.set(-.033-.57*smooth((t-1.16)/.43)*(1-smooth((t-2.04)/.55)),track+.17*sin(t*3.49)*(1-smooth(t/.8)),0,'YXZ');
 mouth.position.set(0,-.078,.115);mouth.scale.y=.19;
 for(const {s,thigh,shin,foot,arm,fore,palm} of limbs){
   // Backpedal without stepping through either center. A foot stays at
   // one court coordinate through stance and rolls up during its swing.
   const beat=(stride+(s===1?0:1))%2,swing=clamp(beat-1);
   const shift=drive*.609*(beat-2*smooth(swing)-.5);
   hips.copy(body.position);hips.x+=s*.107;
   ankle.set(s*.173,.097+.133*drive*sin(PI*swing),shift/scale+s*.074*(1-drive));
   pole.set(s*.19,0,1);bend(hips,ankle,knee,.518,.484);
   segment(thigh,hips,knee,.517);segment(shin,knee,ankle,.478);
   foot.position.copy(ankle);foot.rotation.set(.19*drive*sin(PI*swing),s*.153,0);
   origin.set(.207*s,.537,0).applyQuaternion(body.quaternion).add(body.position);
   const tossY=release<0?g.ball.y:1.67;
   const tossZ=release<0?g.ball.z:0;
   wrist.set(.096*s,(tossY-.122)/scale+.429*follow,(tossZ+.71-.125)/scale-.161*follow);
   prop.set(.279*s,1.016+.173*drive*(1+.35*sin(PI*stride)*s),.194+.217*drive*sin(PI*stride)*s);
   wrist.lerp(prop,lower);
   axis.subVectors(wrist,origin);
   if(axis.lengthSq()>.667**2)wrist.copy(origin).addScaledVector(axis,.667/axis.length());
   pole.set(s*.43,origin.z-wrist.z,wrist.y-origin.y);
   bend(origin,wrist,elbow,.347,.326);
   segment(arm,origin,elbow,.348);segment(fore,elbow,wrist,.326);
   palm.position.copy(wrist);
   goal.set(-.068*s,.029+.118*follow,.121-.085*follow).lerp(prop.set(-.033*s,-.132,.059),lower);
   palm.quaternion.setFromUnitVectors(down,goal.normalize())
 }
}

function bank(material,team,roster,indices,accent){
  const shape=geometry();
  const actors=indices.map(i=>person(shape,team,i,i===-3?{height:184,skin:2,hair:0}:roster[i],accent));
  const mesh=shape.build(material);
  mesh.name=team?'Visitor bench':'Home bench';
  const mid=indices.reduce((x,i)=>x+(i===-1?6.25:i===-2?3.67:9.05+i*.733),0)/actors.length;
  const center=new T.Vector3((team?1:-1)*mid,1.26,-8.88);
  mesh.boundingSphere=new T.Sphere(center,actors.length===1?1.68:actors.length<=3?2.09:6.72);
  return {mesh,actors,center,team,coach:indices.includes(-1)};
}

export function makeSidelines(scene,software=false){
  const material=uniforms(),banks=[[],[]],keys=['',''];
  let sheet=null,official=null;
  function update(g,clock){
    if(!g)return;
    if(g.sheet)sheet=g.sheet;
    const hidden=g.training||!sheet;
    const visible=!g.training&&g.periodStart!=null&&(!g.opening||!!g.entry)&&!g.huddle;
    if(visible&&!official){
      official=bank(material,0,[],[-3],ink);
      official.mesh.name='Center official';
      banks.push([official]);scene.add(official.mesh)
    }
    if(official){
      official.mesh.visible=visible;
      if(visible)officiate(official,g,clock)
    }
    for(let team=0;team<2;team++){
      if(hidden){
        for(const a of banks[team])a.mesh.visible=false;
        continue
      }
      const seats=benchList(g.sheet?g:{players:g.players,sheet},team);
      const opponent=Number(sheet.away[0]?.id?.[1])||1;
      const accent=accents[teams[team?opponent:0].key];
      const key=opponent+':'+seats.map(d=>d.id).join();
      if(keys[team]!==key){
        for(const {mesh} of banks[team]){
          scene.remove(mesh);mesh.geometry.dispose();mesh.skeleton.dispose()
        }
        keys[team]=key;
        const row=seats.map((_,i)=>i);
        const groups=software?[[-2],[-1]]:[[-2,-1,...row]];
        if(software)while(row.length)groups.push(row.splice(0,3));
        banks[team]=groups.map(group=>bank(material,team,seats,group,accent));
        for(const {mesh} of banks[team])scene.add(mesh)
      }
      for(const item of banks[team]){
        item.mesh.visible=true;
        for(const actor of item.actors)pose(actor,g,clock)
      }
    }
  }
  return {banks,update}
}
