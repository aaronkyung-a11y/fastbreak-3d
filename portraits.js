import {teams,teamFive} from './league.js';

// Starter portraits are game renders in the same order as the original five,
// independent of the coach's current lineup, position and substitution order.
const numbers=teamFive(0).map(data=>data.no);
const portraitIndex=[null,[0,1,2,3,4,5,6,7,8],[0,1,2,3,4,5,6,7,8],[0,5,6,7,8,1,2,3,4]];
export function portraitStyle(p){
 const starter=p.origin===0?numbers.indexOf(p.no):-1;
 if(starter>=0)return 'background-image:url(faces/seoul.webp),radial-gradient(ellipse at 65% 26%,#61515b,#232d44 60%,#111a2a);background-size:500% auto,cover;background-position:'+starter*25+'% 30%,center';
 const local=p.id[0]==='p',clubId=p.origin??teams[0].key;
 if(local&&portraitIndex[clubId]){
   const index=portraitIndex[clubId][Number(p.id.slice(1))];
   return 'background-image:url(squad-'+clubId+'.webp);background-size:300% 300%;background-position:'+((index%3)*50)+'% '+(Math.floor(index/3)*50)+'%';
 }
 const i=local?+p.id.slice(1):9+(+p.id.slice(1));
 return 'background-position:'+((i%4)*100/3)+'% '+(Math.floor(i/4)*25)+'%';
}
