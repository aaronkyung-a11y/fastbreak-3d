// A depth-buffered software pass for close-ups on browsers without WebGL.
// Uses the same skinned meshes and world transforms as the GPU pass.
import {Matrix4} from './three.module.js';
const maxSize=680;
const clip=new Matrix4();
const srgb = new Uint8Array(4096);
for(let i=0;i<4096;i++){
 const c=i/4095;
 srgb[i]=Math.round(255*(c<.0031308?12.92*c:1.055*Math.pow(c,1/2.4)-.055))
}
const toByte=n=>srgb[n>=1?4095:n<=0?0:0|4095*n];
const ink=0xff1d1013;
const STRIDE=1360;
// Warm key and blue fill, stored in linear colour per channel.
const skinRamp=[[.33,.43,.63,.79,.92,1,1,1],[.16,.23,.38,.54,.74,.99,1,1],[.24,.28,.38,.52,.68,.96,.98,1]];
const clothRamp=[[.22,.265,.4,.61,.81,1,1,1],[.23,.29,.4,.64,.84,.99,1,1],[.38,.432,.58,.806,.91,.98,1,1]];
function prepare(geometry,boneCount){
 const {position,normal,color,paint,skinIndex}=geometry.attributes;
 const count=position.count,palette=new Uint32Array(8*count);
 // Cel tones are fixed by the material, independent of camera pose.
 for(let i=0;i<count;i++){
   const t=paint.array[2*i],skin=t===1;
   const r=color.array[i*3],g=color.array[i*3+1],b=color.array[i*3+2];
   const [rr,gg,bb]=skin?skinRamp:clothRamp;
   for(let k=0;k<8;k++){
      const band=t>=3?5:k;
      const hi=band===7?(skin?.216:.149):band===6?(skin?.107:.042):0;
      const glint=t===2?(band>5?.062:band===5?.031:band===4?.012:0):0;
      palette[8*i+k]=(0xff000000|(toByte(b*bb[band]+hi*.47+.004+glint)<<16)|(toByte(g*gg[band]+hi*.65+.002+glint*.67)<<8)|toByte(r*rr[band]+hi+glint*.49));
   }
 }
 return {count,indices:geometry.index.array,positions:position.array,normals:normal.array,bones:skinIndex.array,weights:geometry.attributes.skinWeight.array,palette,
    x:new Float32Array(count),y:new Float32Array(count),z:new Float32Array(count),light:new Float32Array(count),
    width:0,height:0,scale:1,left:0,top:0,ax:0,ay:0,radius:1,
    sample:new Float64Array(boneCount*10),snap:new Float64Array(boneCount*10),pixels:null,reuse:false};
}
// Non-WebGL cameras use the same head, UVs, joints and depth surface.
// Read each local atlas once, then project the mesh alongside the kit.
const cpuHeads=new WeakMap();
function headTile(mesh,a,mat,hw,hh){
 const g=mesh.geometry,u=mesh.material.uniforms;
 let t=cpuHeads.get(g);
 if(!t){
   const image=u.atlas.value.image;
   const c=document.createElement('canvas');
   c.width=image.width;c.height=image.height;
   const ctx=c.getContext('2d',{willReadFrequently:true});
   ctx.drawImage(image,0,0);
   const arr=()=>new Float32Array(g.attributes.position.count);
   t={x:arr(),y:arr(),z:arr(),l:arr(),glint:arr(),uv:g.attributes.uv.array,
     indices:g.index.array,map:new Uint32Array(ctx.getImageData(0,0,c.width,c.height).data.buffer),w:c.width,h:c.height};
   cpuHeads.set(g,t);
 }
 const {x,y,z,l,glint}=t,m=mat.elements;
 const po=g.attributes.position.array,no=g.attributes.normal.array;
 const eye=u.eyes.value,lip=u.lips.value,pose=u.pose.value;
 const drive=u.drive.value;
 t.facePosition=po;t.features=u;
 const cap=n=>Math.min(1,Math.max(0,n));
 const inv=1/Math.hypot(m[3],m[7],m[11]);
 for(let j=0,k=0;j<x.length;j++,k+=3){
   let X=po[k],Y=po[k+1],Z=po[k+2];
   if(Z>.037){
     const dx=Math.abs(X)-eye.x,dy=Y-eye.y;
     const front=cap((Z-.037)*36),blink=front*cap((.022-Math.hypot(dx,dy))*76);
     Y+=pose.z*front*cap((.034-Math.hypot(dx,dy-.019))*50)-blink*pose.x*dy*.83;
     X+=pose.w*blink;
     Y+=drive.x*blink;
     if(Math.abs(Y-lip.x)<.018){
       const corner=front*cap((.018-Math.hypot(Math.abs(X)-lip.y,Y-lip.x))/.015);
       Y+=corner*(.0028*drive.z-.0008*drive.w);
     }
     const jaw=front*cap((lip.x+.005-Y)*47);
     Y-=jaw*pose.y*.009;Z-=jaw*pose.y*.003;
   }
   const d=m[3]*X+m[7]*Y+m[11]*Z+m[15];
   z[j]=d;
   x[j]=(hw*(1+(m[0]*X+m[4]*Y+m[8]*Z+m[12])/d)-a.left)*a.scale-.5;
   y[j]=(hh*(1-(m[1]*X+m[5]*Y+m[9]*Z+m[13])/d)-a.top)*a.scale-.5;
   const nx=no[k],ny=no[k+1],nz=no[k+2];
   const vx=(m[0]*nx+m[4]*ny+m[8]*nz)*inv/clipScaleX;
   const vy=(m[1]*nx+m[5]*ny+m[9]*nz)*inv/clipScaleY;
   const vz=-(m[3]*nx+m[7]*ny+m[11]*nz)*inv;
   l[j]=-.534*vx+.65*vy+.543*vz;
   const spec=cap((-.31*vx+.36*vy+.879*vz-.877)*8.13);
   glint[j]=spec*spec*(21+drive.y*16*cap((Z-.035)*32))+cap((.29-vz)*4)*cap(.7*vy+.67*Math.abs(vx))*71;
 }
 return t;
}
let clipScaleX=1,clipScaleY=1;
function paintHead(a,depth){
 const {width,height,pixels}=a;
 const {indices,x,y,z,l,glint,uv,w,h,map,facePosition:po,features:u}=a.face;
 const eyes=u.eyes.value,lip=u.lips.value,pose=u.pose.value,drops=u.drops.value;
 const wet=u.drive.value.y,blink=pose.x;
 const skin=u.tone.value;
 const lr=toByte(skin.x*.77),lg=toByte(skin.y*.77),lb=toByte(skin.z*.77);
 for(let j=0;j<indices.length;j+=3){
   const A=indices[j],B=indices[j+1],C=indices[j+2];
   const ax=x[A],ay=y[A],bx=x[B],by=y[B],cx=x[C],cy=y[C];
   const mid=po[A*3+1];
   const front=po[A*3+2]>.037&&mid<eyes.y+.062&&mid>lip.x-.025;
   const d=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy);
   if(d>=-.0001)continue;
   const x0=Math.max(1,Math.ceil(Math.min(ax,bx,cx))),x1=Math.min(width-2,Math.max(ax,bx,cx));
   const y0=Math.max(1,Math.ceil(Math.min(ay,by,cy))),y1=Math.min(height-2,Math.max(ay,by,cy));
   for(let Y=y0;Y<=y1;Y++)for(let X=x0;X<=x1;X++){
     const f=((by-cy)*(X-cx)+(cx-bx)*(Y-cy))/d,g=((cy-ay)*(X-cx)+(ax-cx)*(Y-cy))/d,k=1-f-g;
     if(f<-.00001||g<-.00001||k<-.00001)continue;
     const o=Y*width+X,zz=f*z[A]+g*z[B]+k*z[C];
     if(zz>=depth[o])continue;
     depth[o]=zz;
     const s=(f*uv[2*A]+g*uv[2*B]+k*uv[2*C])*w/65536|0;
     const t=(f*uv[2*A+1]+g*uv[2*B+1]+k*uv[2*C+1])*h/65536|0;
     const tex=map[t*w+s],key=f*l[A]+g*l[B]+k*l[C];
     const lit=key<-.27?.61:key<.16?.865:1.02;
     const shine=f*glint[A]+g*glint[B]+k*glint[C];
     const edge=(tex&255)<53&&key>.43?19:0;
     let r=Math.min(255,(tex&255)*lit*1.017+shine+edge);
     let green=Math.min(255,((tex>>8)&255)*lit+shine*.88+edge);
     let b=Math.min(255,((tex>>16)&255)*lit+shine*.93+edge*1.35);
     // Landmark-space accents follow the same joints as the WebGL material.
     if(front){
       const X=f*po[3*A]+g*po[3*B]+k*po[3*C];
       const Y=f*po[3*A+1]+g*po[3*B+1]+k*po[3*C+1];
       const ex=Math.abs(X)-eyes.x,ey=Y-eyes.y;
       if(Math.abs(ex)<eyes.z*1.35&&Math.abs(ey)<eyes.w*1.6){
         const dx=ex/eyes.z,dy=ey/eyes.w-dx*.29;
         const mask=blink*Math.min(1,Math.max(0,(1.75-dx*dx-dy*dy)*1.37));
         const lash=Math.abs(dy+.22-dx*dx*.24)<.19;
         r+=((lash?32:lr*lit)-r)*mask;
         green+=((lash?18:lg*lit)-green)*mask;
         b+=((lash?21:lb*lit)-b)*mask;
         const ix=(X<0?-ex:ex)+.0014,iy=ey-.0015;
         const light=(1-blink)*Math.max(0,1-(ix*ix+iy*iy)*460000);
         r+=(254-r)*light;green+=(252-green)*light;b+=(249-b)*light;
       }else if(Math.abs(Y-lip.x)<.006&&Math.abs(X)<lip.y){
         const dx=X/lip.y,dy=Y-lip.x-.00067*dx*dx;
         const fade=Math.min(1,(1-Math.abs(dx))*3.2);
         const open=fade*(.00058+.0038*pose.y);
         if(Math.abs(dy)<open){
           const teeth=pose.y>.57&&dy>.0005;
           const k=fade*(teeth?.76:.71);
           r+=((teeth?247:47)-r)*k;green+=((teeth?234:19)-green)*k;
           b+=((teeth?217:24)-b)*k;
         }
       }
       if(wet>.12){
         const brow=ey>.025;
         const radius=brow?.00126:X<0?.00205:.00162;
         const dx=(X-(brow?-.024:X<0?drops.x:drops.z))/radius;
         if(dx*dx<1.15){
           const dy=(Y-(brow?eyes.y+.035:X<0?drops.y:drops.w))/(radius*1.92);
           const q=dx*(1+.55*Math.max(0,dy));
           const radius2=q*q+dy*dy;
           if(radius2<1.1&&r>62){
             const litSpot=(q+.22)*(q+.22)+(dy-.43)*(dy-.43)<.12;
             const rim=radius2>.44&&dy<-.28;
             const k=wet*(litSpot?.9:rim?.56:.13)*(X>0?.84:1);
             r+=((litSpot?255:rim?226:48)-r)*k;
             green+=((litSpot?252:rim?237:38)-green)*k;
             b+=((litSpot?249:rim?255:65)-b)*k;
           }
         }
       }
     }
     pixels[o]=0xff000000|b<<16|green<<8|r;
   }
 }
}

function render(a,depth) {
 const {width,height,x,y,z,light,palette,indices,radius}=a,offset=0,STRIDE=width;
 const area=width*height;
 if(!a.pixels||a.pixels.length<area)a.pixels=new Uint32Array(Math.ceil(area/16384)*16384);
 const rgba=a.pixels;
 rgba.fill(0,0,area);depth.fill(999,0,area);
 const xmax=width-2,ymax=height-2;
 for(let tri=0;tri<a.limit;tri+=3){
   const i=indices[tri],j=indices[tri+1],k=indices[tri+2];
   const x0=x[i],y0=y[i],x1=x[j],y1=y[j],x2=x[k],y2=y[k];
   const abx=x1-x0,aby=y1-y0,acx=x2-x0,acy=y2-y0,det=abx*acy-aby*acx;
   if(det>=-.0001)continue;
   const xmin=Math.max(1,Math.ceil(Math.min(x0,x1,x2))),xx=Math.min(xmax,Math.floor(Math.max(x0,x1,x2)));
   if(xmin>xx)continue;
   const ymin=Math.max(1,Math.ceil(Math.min(y0,y1,y2))),yy=Math.min(ymax,Math.floor(Math.max(y0,y1,y2)));
   if(ymin>yy)continue;
   const baseZ=z[i],baseL=light[i], inv=1/det;
   const d1=(z[j]-baseZ)*inv,d2=(z[k]-baseZ)*inv,l1=(light[j]-baseL)*inv,l2=(light[k]-baseL)*inv;
   const pb=(xmin-x0)*acy,pc=-(xmin-x0)*aby;
   for(let py=ymin;py<=yy;py++){
     let b=pb-(py-y0)*acx,c=pc+(py-y0)*abx;
     let o=offset+py*STRIDE+xmin;
     for(let px=xmin;px<=xx;px++,o++,b+=acy,c-=aby){
       if(b>0||c>0||b+c<det)continue;
       const zz=baseZ+b*d1+c*d2;
       if(zz>=depth[o])continue;
       depth[o]=zz;
       const ll=baseL+b*l1+c*l2;
       rgba[o]=palette[8*i+(ll>.25?(ll>.79?ll>.92?7:6:5):(ll<-.244?ll<-.47?0:1:ll<-.16?2:ll<.18?3:4))];
     }
   }
 }
 if(a.face)paintHead(a,depth);
 // Emit silhouettes directly into transparent neighbors. The depth map
 // remains intact, so ink pixels never grow into an already drawn surface.
 for(let py=1;py<height-1;py++){
   let o=offset+py*STRIDE+1;
   for(let limit=o+width-2;o<limit;o++){
     const d=depth[o];
     if(d===999)continue;
     const a=depth[o-1],b=depth[o+1],u=depth[o-STRIDE],v=depth[o+STRIDE];
     if(d-Math.min(a,b,u,v)>.132)rgba[o]=ink;
     if(a<999&&b<999&&u<999&&v<999)continue;
     // Respect the crop boundary. A player may extend off screen, and
     // an outline at column zero must never wrap into the preceding row.
     const L=a===999 && o>limit-width+2,R=b===999 && o<limit-1;
     const U=u===999 && py>1,V=v===999 && py<height-2;
     if(radius===2&&(R||U)&&rgba[o]!==ink){
       const c=rgba[o];
       rgba[o]=0xff000000|(((c&0xfefefe)>>1)+0x48617f);
     }
     if(L)rgba[o-1]=ink;
     if(R)rgba[o+1]=ink;
     if(U)rgba[o-STRIDE]=ink;
     if(V)rgba[o+STRIDE]=ink;
     if(radius===2){
       if(L&&depth[o-2]===999)rgba[o-2]=ink;
       if(R&&depth[o+2]===999)rgba[o+2]=ink;
       if(U&&depth[o-STRIDE*2]===999)rgba[o-STRIDE*2]=ink;
       if(V&&depth[o+STRIDE*2]===999)rgba[o+STRIDE*2]=ink;
       if((L||U)&&depth[o-STRIDE-1]===999)rgba[o-STRIDE-1]=ink;
       if((R||U)&&depth[o-STRIDE+1]===999)rgba[o-STRIDE+1]=ink;
       if((L||V)&&depth[o+STRIDE-1]===999)rgba[o+STRIDE-1]=ink;
       if((R||V)&&depth[o+STRIDE+1]===999)rgba[o+STRIDE+1]=ink;
     }
   }
 }
}
// Render a small, independent ball tile with a true camera-space depth
// for every sample, then clip it against each player before reusing the
// shared depth buffer. The ball never gets baked into a cached player.
function ballLayer(c){
 const cap=320,canvas=document.createElement('canvas'),modelView=new Matrix4();
 canvas.width=canvas.height=cap;
 const ctx=canvas.getContext('2d'),image=ctx.createImageData(cap,cap);
 const pixels=new Uint32Array(image.data.buffer),depth=new Float32Array(cap*cap);
 let left,top,span,size,scale;
 function project(mesh,camera,w,h,dpr){
   const m=modelView.multiplyMatrices(camera.matrixWorldInverse,mesh.matrixWorld).elements;
   const x=m[12],y=m[13],d=-m[14];
   if(!(d>.5))return false;
   const p=camera.projectionMatrix.elements;
   const fx=w*p[0]*.5,fy=h*p[5]*.5,cx=w*(1-p[8])*.5,cy=h*(1+p[9])*.5;
   const radius=Math.max(mesh.geometry.parameters.radius,3.05*d/fy);
   const ext=radius*Math.max(fx,fy)/(d-radius)*Math.hypot(1,x/d,y/d)+1;
   left=cx+fx*x/d-ext;top=cy-fy*y/d-ext;span=ext*2;
   if(left>w||top>h||left+span<0||top+span<0)return false;
   size=Math.min(cap,Math.max(22,Math.ceil(1.65*dpr*span)));scale=size/span;
   const mag=radius*fy/d,inv=1/radius,dist=x*x+y*y+d*d-radius*radius;
   const seam=Math.max(.034,Math.min(.097,.53/mag)),edge=Math.max(.066,.89/mag);
   // Transform a view-space sphere normal back through the actual spin
   // and camera orientation. Use the same panel curves as the 3D ball.
   for(let v=0;v<size;v++){
     const ry=(cy-top-(v+.5)/scale)/fy;
     for(let u=0,off=v*cap;u<size;u++,off++){
       const rx=(left+(u+.5)/scale-cx)/fx;
       const k=rx*rx+ry*ry+1,b=rx*x+ry*y+d,disc=b*b-k*dist;
       if(disc<=0){pixels[off]=0;depth[off]=0;continue}
       const t=depth[off]=(b-Math.sqrt(disc))/k;
       const nx=(rx*t-x)*inv,ny=(ry*t-y)*inv,nz=(d-t)*inv;
       const lx=m[0]*nx+m[1]*ny+m[2]*nz,ly=m[4]*nx+m[5]*ny+m[6]*nz,lz=m[8]*nx+m[9]*ny+m[10]*nz;
       const panel=Math.min(Math.abs(lx),Math.abs(ly),Math.abs(Math.abs(lz)-.29-.445*ly*ly));
       const key=-.414*nx+.739*ny+.526*nz;
       pixels[off]=disc<edge*k*radius*radius?ink:panel<seam?0xff181023:
         key>.981?0xffa4dcff:key>.43?0xff3090ff:key>-.09?0xff176bfa:0xff1336b4;
     }
   }
   return true
 }
 function covers(x,y,w,h){return x<left+span&&y<top+span&&x+w>left&&y+h>top}
 function clipPlayer(a,body){
   if(!covers(a.left,a.top,a.width/a.scale,a.height/a.scale))return;
   const x0=(left-a.left)*a.scale,y0=(top-a.top)*a.scale,inc=a.scale/scale;
   const fade=1-a.opacity;
   const start=Math.max(0,Math.floor(-x0/inc)),end=Math.min(size,Math.ceil((a.width-x0)/inc));
   for(let v=0;v<size;v++){
     const y=Math.floor(y0+(v+.5)*inc);
     if(y<0||y>=a.height)continue;
     for(let u=start,off=v*cap+start;u<end;u++,off++){
       if(!pixels[off])continue;
       const x=Math.floor(x0+(u+.5)*inc);
       if(x<0||x>=a.width)continue;
       const at=x+y*a.width;
       let z=body[at];
       // Preserve one pixel of silhouette around fingers on the near side.
       if(z===999&&a.pixels[at]===ink&&x&&y&&x<a.width-1&&y<a.height-1)
         z=Math.min(body[at-1],body[at+1],body[at-a.width],body[at+a.width]);
       if(z<depth[off])pixels[off]=fade?((pixels[off]&0xffffff)|Math.round((pixels[off]>>>24)*fade)<<24):0;
     }
   }
 }
 function paint(){
   ctx.putImageData(image,0,0,0,0,size,size);
   c.drawImage(canvas,0,0,size,size,left,top,span,span)
 }
 return {project,covers,clipPlayer,paint}
}

export function softwareSkin(c){
 const surface=document.createElement('canvas');surface.width=STRIDE;surface.height=1;
 const g=surface.getContext('2d',{willReadFrequently:true});
 let image,rgba,version=0,frame=0;
 const depth=new Float32Array(maxSize*maxSize);
 const memo=new WeakMap(),batch=[];
 const matrices=[];
 let lit=new Float64Array(0);
 let dx=0,dy=0,dz=0;
 let tile,visibleBall=false;
 function begin(camera,ball,w,h,dpr=1){
   visibleBall=!!ball&&(tile??=ballLayer(c)).project(ball,camera,w,h,dpr);
   batch.length=0;frame++;
   const eye=camera.matrixWorld.elements;
   clipScaleX=camera.projectionMatrix.elements[0];clipScaleY=camera.projectionMatrix.elements[5];
   clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
   dx=-.38+.26*eye[8];dy=.615+.24*eye[9];dz=.27+.26*eye[10];
 }
 function draw(rig,camera,w,h,pixelRatio,ppu,opacity=1){
   if(!rig?.geometry||ppu<17||!Number.isFinite(ppu))return false;
   let a=memo.get(rig.geometry);
   if(!a){
     a=prepare(rig.geometry,rig.skeleton.bones.length);
     a.blit=()=>c.drawImage(surface,a.ax,a.ay,a.width,a.height,a.left,a.top,a.width/a.scale,a.height/a.scale);
     memo.set(rig.geometry,a);
   }
   const head=rig.userData.activeHead;
   const limit=Math.min(rig.geometry.drawRange.count,a.indices.length);
   if(a.limit!==limit)a.cacheable=false;
   a.limit=limit;a.opacity=opacity;
   const {positions:pos,normals:normal,bones:joints,weights,count,x,y,z,light}=a;
   const mats=rig.skeleton.bones;
   if(mats.length>matrices.length){
     while(matrices.length<mats.length)matrices.push(new Matrix4());
     lit=new Float64Array(mats.length*3)
   }
   for(let b=0;b<mats.length;b++){
     const W=mats[b].matrixWorld,e=W.elements,l=b*3;
     matrices[b].multiplyMatrices(clip,W);
     lit[l]=e[0]*dx+e[1]*dy+e[2]*dz;
     lit[l+1]=e[4]*dx+e[5]*dy+e[6]*dz;
     lit[l+2]=e[8]*dx+e[9]*dy+e[10]*dz;
   }
   let left=w,top=h,right=0,bot=0;
   const hw=w*.5,hh=h*.5;
   // A translated and scaled pose is reusable only while all joint anchors
   // change by less than a fraction of a pixel. Track the torso every frame
   // so the player still moves continuously. Compare with the last raster,
   // never the previous tick, to prevent accumulated drift.
   const samples=a.sample,snap=a.snap;
   const ref=matrices[0].elements,anchorX=hw*(1+ref[12]/ref[15]),anchorY=hh*(1-ref[13]/ref[15]);
   const magnification=ppu/a.ppu;
   let match=a.cacheable && a.frame===frame-1 && a.pixels && a.dpr===pixelRatio && magnification>.978 && magnification<1.023;
   const tol=.29/pixelRatio;
   for(let j=0,p=0;j<mats.length;j++){
     const m=matrices[j].elements;
     for(let r=0;r<5;r++){
       const l=r===1?.11:0,t=r===2?.33:r===4?-.13:0,b=r===3?.14:0;
       const q=1/(m[3]*l+m[7]*t+m[11]*b+m[15]);
       const sx=hw*(1+(m[0]*l+m[4]*t+m[8]*b+m[12])*q)-anchorX;
       const sy=hh*(1-(m[1]*l+m[5]*t+m[9]*b+m[13])*q)-anchorY;
       if(match && (Math.abs(sx-snap[p]*magnification)>tol || Math.abs(sy-snap[p+1]*magnification)>tol))match=false;
       samples[p++]=sx;samples[p++]=sy;
     }
   }
   // Cached sprites have no depth buffer. Only regenerate the ones
   // that could touch the projected ball this frame.
   if(match&&visibleBall&&tile.covers(anchorX+a.offsetX*magnification,anchorY+a.offsetY*magnification,
     a.width*magnification/a.lastScale,a.height*magnification/a.lastScale))match=false;
   if(match){
     a.reuse=true;
     a.left=anchorX+a.offsetX*magnification;
     a.top=anchorY+a.offsetY*magnification;
     a.scale=a.lastScale/magnification;
     batch.push(a);
     return a.blit;
   }
   a.reuse=false;
   for(let i=0,j=0;i<count;i++,j+=3){
     const u=pos[j],v=pos[j+1],t=pos[j+2],b=joints[4*i],m=matrices[b].elements;
     let d=m[3]*u+m[7]*v+m[11]*t+m[15];
     let px=m[0]*u+m[4]*v+m[8]*t+m[12],py=m[1]*u+m[5]*v+m[9]*t+m[13];
     const l=b*3;
     let shade=normal[j]*lit[l]+normal[j+1]*lit[l+1]+normal[j+2]*lit[l+2];
     const mix=weights[4*i+1];
     if(mix>0){
       // Match the second influence on the GPU's jersey and waistband.
       const bone=joints[4*i+1],n=matrices[bone].elements,k=bone*3;
       d+=mix*(n[3]*u+n[7]*v+n[11]*t+n[15]-d);
       px+=mix*(n[0]*u+n[4]*v+n[8]*t+n[12]-px);
       py+=mix*(n[1]*u+n[5]*v+n[9]*t+n[13]-py);
       shade+=mix*(normal[j]*lit[k]+normal[j+1]*lit[k+1]+normal[j+2]*lit[k+2]-shade);
     }
     if(d<.24&&!rig.userData.showcase)return true;
     if(d<.04)d=.04;
     const inv=1/d;
     const a=x[i]=hw*(1+px*inv);
     const f=y[i]=hh*(1-py*inv);
     z[i]=d;
     if(a<left)left=a;if(a>right)right=a;if(f<top)top=f;if(f>bot)bot=f;
     light[i]=shade;
   }
   if(left>w||top>h||right<0||bot<0)return true;
   left=Math.floor(Math.max(0,left))-4;top=Math.floor(Math.max(0,top))-4;
   right=Math.ceil(Math.min(w,right))+4;bot=Math.ceil(Math.min(h,bot))+4;
   const scale=Math.min(pixelRatio*(2-.36*Math.max(0,Math.min(1,(ppu-58)/51))),3.5,(maxSize-2)/Math.max(right-left,bot-top));
   a.width=Math.ceil((right-left)*scale);a.height=Math.ceil((bot-top)*scale);
   if(a.width<=2||a.height<=2)return true;
   a.scale=scale;a.left=left;a.top=top;a.radius=ppu>94?2:1;
   a.dpr=pixelRatio;a.ppu=ppu;a.lastScale=scale;a.offsetX=left-anchorX;a.offsetY=top-anchorY;
   a.snap.set(samples);
   a.cacheable=left>=-2&&top>=-2&&right<=w+2&&bot<=h+2;
   for(let i=0;i<count;i++){x[i]=(x[i]-left)*scale-.5;y[i]=(y[i]-top)*scale-.5}
   a.face=head?headTile(head,a,matrices[1],hw,hh):null;
   batch.push(a);
   return a.blit;
 }
 function flush(){
   if(!batch.length)return;
   batch.sort((a,b)=>b.height-a.height);
   let xx=0,yy=0,row=0,maxW=0;
   for(const a of batch){
     if(xx+a.width>STRIDE){yy+=row;xx=0;row=0}
     a.ax=xx;a.ay=yy;xx+=a.width;row=Math.max(row,a.height);
     maxW=Math.max(maxW,xx);
   }
   const H=yy+row;
   if(!image||surface.height<H){
     const bins=Math.ceil(H/400);
     surface.height=bins*400;version++;
     image=g.createImageData(STRIDE,surface.height);
     rgba=new Uint32Array(image.data.buffer);

   }
   let changed=false;
   for(const a of batch){
     if(!a.reuse){
       render(a,depth);
       if(visibleBall)tile.clipPlayer(a,depth);
     }
     const current=a.reuse&&a.prevX===a.ax&&a.prevY===a.ay&&a.version===version&&a.frame===frame-1;
     a.frame=frame;
     if(current)continue;
     changed=true;a.prevX=a.ax;a.prevY=a.ay;a.version=version;
     const {width,height,pixels}=a;
     for(let py=0,off=a.ay*STRIDE+a.ax,start=0;py<height;py++,off+=STRIDE,start+=width){
       rgba.set(pixels.subarray(start,start+width),off);
     }
   }
   if(!changed)return;
   g.putImageData(image,0,0,0,0,maxW,H);
 }
 draw.paintBall=()=>{if(visibleBall)tile.paint()};
 draw.begin=begin;draw.flush=flush;return draw;
}
