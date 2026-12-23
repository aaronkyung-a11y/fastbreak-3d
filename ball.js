// Integrate in world space once per simulation step. The orientation travels
// with the ball through pauses, replay seeks, saved matches and camera changes.
export function turnBall(g,dt,x,y,z){
  const b=g.ball,p=g.players[b.owner],f=g.flight;
  const dx=b.x-x,dz=b.z-z,dy=b.y-y;
  let ax,ay,az,rate;
  if(p) {
    if(p.action!=='dribble'||g.windup)return;
    const side=p.hand||1,wrap=p.move?Math.sin(Math.PI*p.moveT):0;
    const cut=(p.moveFrom||side)*wrap;
    ax=p.fz+p.fx*cut;
    ay=.27*side+cut*(p.move==='behind'?1.19:.47);
    az=-p.fx+p.fz*cut;
    rate=2.8+.43*Math.hypot(p.vx,p.vz)+6.7*wrap+.22*Math.min(9,Math.abs(dy)/dt);
  }else{
    if(!f&&dx*dx+dz*dz+dy*dy<1e-10)return;
    const alongX=f?f.x-f.x0:dx,alongZ=f?f.z-f.z0:dz;
    const shot=g.phase==='shot'||g.phase==='free'||g.whistle?.total&&g.whistle.stage==='flight';
    ax=-alongZ;ay=.029*alongX;az=alongX;
    rate=shot?(f?.finish==='dunk'?2.9:10.7):g.phase==='drop'?5.3:6.82;
  }
  const mag=Math.hypot(ax,ay,az);
  if(!(mag>1e-6))return;
  const half=dt*rate*.5,k=Math.sin(half)/mag,c=Math.cos(half);
  const i=ax*k,j=ay*k,l=az*k;
  const a=b.spinX??0,r=b.spinY??0,s=b.spinZ??0,w=b.spinW??1;
  const X=c*a+i*w+j*s-l*r,Y=c*r+j*w+l*a-i*s,Z=c*s+l*w+i*r-j*a,W=c*w-i*a-j*r-l*s;
  const norm=1/Math.hypot(X,Y,Z,W);
  b.spinX=X*norm;b.spinY=Y*norm;b.spinZ=Z*norm;b.spinW=W*norm;
}
