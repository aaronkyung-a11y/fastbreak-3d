import assert from 'node:assert/strict';
import {Scene,PerspectiveCamera,Vector3} from '../three.module.js';
import {teamFive,fresh,selectClub,teams} from '../league.js';
import {clubContent} from '../club.js';
import {makeAthletes} from '../players.js';
import {frameShowcase} from '../showcase.js';

// Club lookup uses each player's identity even if the coach reorders the team.
for(const key of [0,1,2,3]){
  selectClub(key);
  const club=fresh(),empty=()=>'';
  club.lineup=club.roster.slice(0,5).reverse();
  for(let slot=0;slot<5;slot++){
    const html=clubContent({club,slot,action:empty,portrait:empty,game:{},showSignature:empty});
    if(key===0)assert(html.includes('data-showcase="'+(4-slot)+'"'));
    else assert(!html.includes('data-showcase'));
  }
}

// Test the whole animated silhouette at multiple angles and stage sizes.
// The last parameter is the part reserved for the zoom controls and safe area.
const sizes=[[638,718,.135],[393,525,.15],[320,292,.215],[461,370,.225],[258,327,.24]];
const scene=new Scene(),actors=makeAthletes(scene),ball={owner:-1,x:-.68,y:1.48,z:3,practiceHidden:true};
const head=new Vector3(),target=new Vector3(),p=new Vector3();
const subjects=teamFive(0);
assert.deepEqual(subjects.map(d=>d.no),[7,11,23,32,55]);
for(const data of subjects){
  const actor={team:0,slot:data.pos,data,showcase:true,x:0,z:0,vx:0,vz:0,fx:0,fz:1,energy:100,
    action:'idle',anim:0,duration:0,jump:0,beat:.27,hand:1};
  actors.update([actor],ball,1/60,.18);
  scene.updateMatrixWorld(true);
  const mesh=scene.getObjectByName(data.name);
  actors.headAt(0,head);
  const points=Array.from({length:mesh.geometry.attributes.position.count},(_,i)=>
    mesh.getVertexPosition(i,new Vector3()).applyMatrix4(mesh.matrixWorld));
  for(const [width,height,bar] of sizes){
    const camera=new PerspectiveCamera(27,width/height,.04,18);
    for(const yaw of [-.47,1.57,Math.PI,-1.7]){
      for(const tilt of [-.34,.035,.44]){
        frameShowcase(camera,target,head,data.height/200,yaw,tilt,.25,bar);
        let highest=0,lowest=0,side=0;
        for(const v of points){
          p.copy(v).project(camera);
          highest=Math.max(highest,p.y);lowest=Math.min(lowest,p.y);side=Math.max(side,Math.abs(p.x));
        }
        assert(highest<.98&&lowest>-1+2*bar&&side<.98,
          [data.name,width,height,yaw,tilt,highest,lowest,side].join(' '));
      }
      frameShowcase(camera,target,head,data.height/200,yaw,.035,1,bar);
      p.copy(head).project(camera);
      assert(Math.abs(p.x)<.05&&p.y>.25&&p.y<.55);
    }
  }
}
assert.equal(teams[0].key,3);
actors.dispose();
console.log('PASS: five individual profiles, reordered starters, full-body and head cameras at 5 aspect ratios.');
