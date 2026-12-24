// Court and close-up faces share a head joint. Switching LOD never changes pose.
import * as T from './three.module.js';

const cast={7:'kang',11:'han',55:'carter'};
const controls=new Set([1,14,15,21,22,23]);
const clamp=x=>Math.min(1,Math.max(0,x));

// The game ships single-primitive GLBs with a tightly packed buffer and one
// embedded atlas. No general purpose scene loader is needed on the title page.
export function readHead(buffer){
  const header=new DataView(buffer);
  if(header.getUint32(0,true)!==0x46546c67||header.getUint32(4,true)!==2||
     header.getUint32(8,true)!==buffer.byteLength)throw Error('Invalid head asset');
  const length=header.getUint32(12,true);
  const doc=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,length)));
  const base=28+length;
  const prim=doc.meshes[0].primitives[0];
  const get=(id,size)=>{
    const a=doc.accessors[id],v=doc.bufferViews[a.bufferView];
    const Type=a.componentType===5126?Float32Array:Uint16Array;
    return new T.BufferAttribute(new Type(buffer,base+(v.byteOffset||0)+(a.byteOffset||0),a.count*size),size,!!a.normalized);
  };
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',get(prim.attributes.POSITION,3));
  geometry.setAttribute('normal',get(prim.attributes.NORMAL,3));
  geometry.setAttribute('uv',get(prim.attributes.TEXCOORD_0,2));
  geometry.setIndex(get(prim.indices,1));
  const img=doc.images[0],v=doc.bufferViews[img.bufferView];
  const blob=new Blob([new Uint8Array(buffer,base+(v.byteOffset||0),v.byteLength)],{type:img.mimeType});
  return {geometry,blob,landmarks:doc.meshes[0].extras};
}

async function load(name){
  const res=await fetch(new URL('./faces/'+name+'.glb',import.meta.url));
  if(!res.ok)throw Error('Missing portrait');
  const {geometry,blob,landmarks}=readHead(await res.arrayBuffer());
  const url=URL.createObjectURL(blob);
  try{
    const image=new Image();
    const decoded=new Promise((ok,fail)=>{image.onload=ok;image.onerror=fail});
    image.src=url;await decoded;
    const atlas=new T.Texture(image);
    atlas.flipY=false;atlas.colorSpace=T.SRGBColorSpace;
    atlas.anisotropy=4;atlas.needsUpdate=true;
    return {geometry,atlas,landmarks,dispose(){geometry.dispose();atlas.dispose()}};
  }catch(e){geometry.dispose();throw e}
  finally{URL.revokeObjectURL(url)}
}

// Keep both index buffers stable. Only the drawing range changes with camera
// distance, including for the ink silhouette, with no allocations during cuts.
function partition(g){
  const a=g.index.array,skin=g.attributes.skinIndex.array;
  const sorted=new a.constructor(a.length);
  let count=0,back=a.length;
  for(let i=0;i<a.length;i+=3){
    const face=controls.has(skin[4*a[i]]);
    const at=face?(back-=3):count;
    sorted[at]=a[i];sorted[at+1]=a[i+1];sorted[at+2]=a[i+2];
    if(!face)count+=3;
  }
  a.set(sorted);g.index.needsUpdate=true;
  return count;
}
function show(r,on){
  if(!r.closeup||on===r.closeup.visible)return;
  r.mesh.geometry.setDrawRange(0,on?r.bodyCount:Infinity);
  r.silhouette.setDrawRange(0,on?r.inkCount:Infinity);
  r.mesh.userData.activeHead=on?r.closeup:null;
  r.closeup.visible=on;
}
function attach(r,asset){
  const m=new T.Mesh(asset.geometry,faceShader(asset));
  m.name='Portrait · '+r.faceName;
  m.visible=false;m.frustumCulled=false;
  r.bodyCount=partition(r.mesh.geometry);
  r.inkCount=partition(r.silhouette);
  r.head.add(m);r.closeup=m;
}

export function makePortraits(rigs,loader=load){
  const cache=new Map(),point=new T.Vector3();
  let disposed=false;
  function request(key){
    let entry=cache.get(key);
    if(!entry||entry.failed&&Date.now()>entry.retryAt){
      entry={};cache.set(key,entry);
      loader(key).then(asset=>{
        if(disposed)asset.dispose();
        else entry.asset=asset;
      }).catch(()=>{entry.failed=true;entry.retryAt=Date.now()+12000});
    }
    return entry.asset;
  }
  function update(camera,force=false,software=false,court=false){
    if(disposed)return 0;
    let count=0;
    const projection=camera.projectionMatrix.elements;
    for(const r of rigs){
      if(!r.faceName||!r.mesh.visible)continue;
      if(court){show(r,false);continue}
      r.head.getWorldPosition(point).applyMatrix4(camera.matrixWorldInverse);
      const depth=-point.z;
      const size=.123*r.scale*projection[5]/Math.max(.01,depth);
      // Hysteresis prevents flicker when the camera tracks the ball.
      const visible=force||depth>.18&&size>(software?.074:.022)&&Math.abs(point.x)*projection[0]<1.25*depth&&Math.abs(point.y)*projection[5]<1.3*depth;
      if(!visible){show(r,false);continue}
      if(!r.closeup){
        const asset=request(r.faceName);
        if(!asset)continue;
        attach(r,asset);
      }
      show(r,force||size>(software?(r.closeup.visible?.078:.092):(r.closeup.visible?.030:.039)));
      if(!r.closeup.visible)continue;
      const bones=r.mesh.skeleton.bones;
      const u=r.closeup.material.uniforms;
      u.pose.value.set(clamp((.76-bones[14].scale.y)*1.58),
        clamp((bones[15].scale.y-.2)*1.05),bones[22].position.y,bones[21].rotation.y);
      const root=point.set(0,1.15,0).applyMatrix4(r.mesh.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
      u.coverage.value=r.mesh.material.uniforms.trackNear.value?T.MathUtils.smoothstep(-root.z,1.95,3.35):1;
      count++;
    }
    return count;
  }
  return {update,
    register(r){if(r.origin===0)r.faceName=cast[r.no]},
    detach(r){
      if(!r.closeup)return;
      show(r,false);r.head.remove(r.closeup);
      r.closeup.material.dispose();r.closeup=null;
    },
    dispose(){disposed=true;for(const entry of cache.values())entry.asset?.dispose();cache.clear()}
  };
}

// The original drawings have different eye and lip coordinates. Animate
// in head-local metres so expression controls stay aligned in profile.
function faceShader({atlas,landmarks}){
  return new T.ShaderMaterial({
    uniforms:{
      atlas:{value:atlas},pose:{value:new T.Vector4()},coverage:{value:1},
      eyes:{value:new T.Vector4(...landmarks.eyes)},
      lips:{value:new T.Vector2(...landmarks.mouth)},
      tone:{value:new T.Vector3(...landmarks.tone)}
    },
    vertexShader:`
      uniform vec4 eyes,pose;
      uniform vec2 lips;
      varying vec2 coords;
      varying vec3 rest,N,V;
      void main(){
        coords=uv;
        rest=position;
        vec3 p=position;
        float front=smoothstep(.036,.065,p.z);
        vec2 e=vec2(abs(p.x)-eyes.x,p.y-eyes.y);
        float brow=front*(1.-smoothstep(.012,.037,length(e-vec2(0.,.018))));
        p.y+=pose.z*brow;
        float focus=front*(1.-smoothstep(.007,.020,length(e)));
        p.x+=focus*pose.w*.042;
        p.y-=focus*pose.x*e.y*.38;
        float jaw=front*(1.-smoothstep(-.018,.005,p.y-lips.x));
        p.y-=jaw*pose.y*.009;
        p.z-=jaw*pose.y*.003;
        vec4 mv=modelViewMatrix*vec4(p,1.);
        N=normalMatrix*normal;
        V=-mv.xyz;
        gl_Position=projectionMatrix*mv;
      }
    `,
    fragmentShader:`
      uniform float coverage;
      uniform sampler2D atlas;
      uniform vec4 eyes,pose;
      uniform vec3 tone;
      uniform vec2 lips;
      varying vec2 coords;
      varying vec3 rest,N,V;
      void main(){
        if(coverage<1.&&coverage<=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))))discard;
        vec3 pigment=texture2D(atlas,coords).rgb;
        float front=smoothstep(.041,.065,rest.z);
        vec2 e=vec2(abs(rest.x)-eyes.x,rest.y-eyes.y)/eyes.zw;
        e.y-=.29*e.x;
        float lid=front*pose.x*(1.-smoothstep(.95,1.34,length(e)));
        float lash=1.-smoothstep(.04,.25,abs(e.y+.22-e.x*e.x*.24));
        pigment=mix(pigment,mix(tone*.85,vec3(.022,.009,.011),lash),lid);
        float dx=rest.x/lips.y;
        float cut=rest.y-lips.x-.00067*dx*dx;
        float width=1.-smoothstep(.68,1.,abs(dx));
        float gap=width*(.00068+pose.y*.0038);
        float line=front*width*(1.-smoothstep(gap*.56,gap+.0007,abs(cut)));
        pigment=mix(pigment,vec3(.037,.008,.011),line*.9);
        vec3 n=normalize(N),eye=normalize(V);
        float facing=max(0.,dot(n,eye));
        vec3 L=normalize(vec3(-.57,.68,.56));
        float key=dot(n,L);
        float dark=1.-smoothstep(.016,.073,max(pigment.r,max(pigment.g,pigment.b)));
        vec3 ambient=mix(vec3(.39,.29,.36),vec3(.86,.72,.72),smoothstep(-.31,-.22,key));
        vec3 colors=mix(ambient,vec3(1.13,1.04,.99),smoothstep(.135,.21,key));
        vec3 col=pigment*colors;
        float spec=dot(n,normalize(eye+L));
        float sheen=smoothstep(.891,.988,spec);
        col+=vec3(.12,.095,.081)*sheen*sheen*(1.-dark*.65);
        col+=dark*vec3(.043,.046,.069)*smoothstep(.4,.66,key)*(.55+.45*smoothstep(.82,.88,key));
        float rim=(1.-smoothstep(.08,.38,facing));
        col+=rim*vec3(.33,.19,.115)*smoothstep(.31,.83,dot(n,vec3(.8,.55,-.1)));
        col+=rim*vec3(.112,.184,.314)*smoothstep(.44,.91,dot(n,vec3(-.86,.45,-.17)));
        col=mix(col*.48,col,smoothstep(.008,.115,facing));
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }
    `
  });
}
