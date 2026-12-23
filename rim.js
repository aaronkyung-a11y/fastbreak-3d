// A 0.125 m ball brushes the circular rim. The release already selected
// the shot result. Incoming speed, spin and a sampled point around the
// iron determine the rebound, not another make / miss decision.
const cap=(x,a,b)=>Math.min(b,Math.max(a,x));
const r=.226,pad=.133;
export function rimStrike(b,side,angle,three){
 const ax=b.x-12.425*side,az=b.z,dist=Math.hypot(ax,az);
 const bearing=dist>.05?Math.atan2(az,ax):Math.PI*(side>0);
 // Most misses catch the near iron. A long shot can hit the rear or shoulders.
 const face=bearing+Math.sin(angle)*1.36+(Math.cos(angle)<(three?-.49:-.74)?Math.PI:0);
 const slope=cap(.27+.23*Math.sin(angle*3+.4)+.12*Math.cos(angle)+.09*Math.min(dist/7,1),.016,.62);
 const radius=r+pad*slope;
 return {x:12.425*side+Math.cos(face)*radius,z:Math.sin(face)*radius,
   y:3.05+pad*Math.sqrt(1-slope*slope),normal:face,slope}
}
export function reboundPath(f,b,d,spin){
 const v=(f.y0-f.y+4*f.lift)/f.duration;
 const vx=(f.x-f.x0)/f.duration,vz=(f.z-f.z0)/f.duration;
 const speed=Math.hypot(vx,vz);
 const nx=Math.cos(f.iron.normal),nz=Math.sin(f.iron.normal);
 const {slope}=f.iron,up=Math.sqrt(1-slope*slope),near=vx*nx+vz*nz;
 const radial=Math.max(.92,near*.49+1.51*slope*Math.max(.2,v*up-near*slope));
 const tangent=(vz*nx-vx*nz)*.51+spin*.72;
 // Upper backboard plane turns a long carom toward the paint.
 let x=radial*nx-tangent*nz,z=radial*nz+tangent*nx;
 if(d*x>.13){z+=(z<0?-1:1)*x*d*.48;x=-x*.61}
 const rise=cap(v*(.48-.14*slope)+speed*.119+.22*spin,1.21,4.01);
 const y=2.59+spin*.07;
 const duration=(rise+Math.sqrt(rise*rise+19.62*(b.y-y)))/9.81;
 const factor=Math.min(1,(f.points===3?4.76:3.48)/(Math.hypot(x,z)*duration||1));
 return {x:cap(b.x+x*factor*duration,-13.23,13.23),y,z:cap(b.z+z*factor*duration,-6.84,6.84),duration}
}
