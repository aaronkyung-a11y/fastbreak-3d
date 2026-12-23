import {teams} from './league.js';
const white='#fffaf1',red='#fc3a23',coral='#ff5830',ink='#080f1d';
function polygon(c,color,points,outline,width) {
  c.beginPath(); c.moveTo(points[0],points[1]);
  for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);
  c.closePath();
  if(outline){c.lineJoin='round'; c.strokeStyle=outline; c.lineWidth=width; c.stroke()}
  c.fillStyle=color; c.fill();
}
export function drawCrest(c,x,y,size,id=teams[0].key) {
  if(id!==0){
    c.save();c.translate(x,y);c.scale(size/96,size/96);c.translate(-48,-48);
    const shape=(fill,points,stroke,line=3)=>polygon(c,fill,points,stroke,line);
    if(id===1){
      shape('#1055b6',[4,44,19,31,45,16,61,14,77,20,88,36,74,33,65,38,62,49,74,45,89,49,83,64,68,77,52,83,24,83,12,71,33,70,46,58,26,61],white,4);
      shape('#39bcff',[4,44,36,23,59,20,79,33,62,33,40,49,25,52]);
      shape(white,[13,44,25,48,42,43,59,31,45,51,35,56,20,54]);
      shape(white,[15,69,38,70,55,62,64,54,54,70,39,77,23,77]);
    }else if(id===2){
      shape('#002b58',[13,20,51,6,85,20,79,60,49,88,18,60],white,4);
      shape('#ffd125',[48,13,19,55,43,55,31,90,80,38,56,38,77,13],white);
    }else{
      shape('#432d8d',[7,25,48,5,89,25,80,68,48,89,16,68],white,4);
      shape('#cebaff',[15,28,48,14,81,28,68,43,56,36,56,64,48,76,40,64,40,36,28,43]);
    }
    c.restore();return
  }
  c.save(); c.translate(x,y); c.scale(size/204,size/204); c.translate(-102,-83);
  const p=(color,...points)=>polygon(c,color,points);
  const outer=[4,19,67,24,108,4,155,14,173,37,191,45,200,68,196,88,180,106,178,86,161,92,151,108,169,106,141,132,109,141,76,162,80,143,47,149,68,118,43,116,62,101,21,72,51,70];
  polygon(c,ink,outer,white,7);
  p(red,20,27,77,32,110,12,151,21,163,37,125,30,99,41,140,40,151,50,82,43,57,50);
  p(coral,86,31,111,13,151,21,158,30,122,22);
  p(red,41,43,109,57,132,70,78,64,92,72,69,72);
  p(white,88,48,161,55,172,45,157,61,131,61);
  p(red,132,64,154,65,147,74,140,73);
  p(white,146,66,151,66,147,69);
  p(coral,161,66,175,46,186,51,194,69,190,86,185,91,185,76,177,72,144,82);
  p(white,166,65,177,51,185,54,190,64,183,59);
  p('#b52b23',178,74,142,84,132,95,156,87);
  p(red,46,79,98,78,75,88,113,82,80,102,65,109,77,96);
  p(white,65,137,89,106,120,81,140,78,117,99,151,91,133,111,144,110,119,124,95,132,87,146,91,122);
  p('#b5c2d1',97,126,139,99,130,111,143,111,117,124,96,131,88,145);
  p(red,117,132,150,117,139,125);
  c.restore();
}

