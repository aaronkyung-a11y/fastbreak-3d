export const positions=['PG','SG','SF','PF','C'];
export const attributes={three:'3점슛', inside:'골밑', def:'수비', pass:'패스', speed:'스피드', reb:'리바운드'};
export const franchises=[
 {key:0,city:'SEOUL',nick:'FALCONS',kit:'#e32b28',hint:'가드와 센터의 픽앤롤로 골밑을 엽니다.',name:'서울 팔콘스',short:'서울',color:'#ff4525',style:'pick',def:'man'},
 {key:1,city:'BUSAN',nick:'WAVE',kit:'#0065bc',hint:'넓게 벌려 선 슈터에게 3점 기회를 만듭니다.',name:'부산 웨이브',short:'부산',color:'#39b7ff',style:'space',def:'man'},
 {key:2,city:'INCHEON',nick:'BOLTS',kit:'#143362',hint:'전면 압박으로 공을 빼앗고 빠르게 달립니다.',name:'인천 볼츠',short:'인천',color:'#ffcc37',style:'motion',def:'press'},
 {key:3,city:'DAEGU',nick:'TITAN',kit:'#5c35af',hint:'장신 센터의 포스트업과 리바운드로 승부합니다.',name:'대구 타이탄',short:'대구',color:'#ab98ff',style:'post',def:'zone'}
];
export const teams=franchises.slice();
const lineup=[
 ['강지훈',7,185,0,0,1, 79,76,75,89,89,54],
 ['한도윤',11,190,1,1,2, 88,73,72,76,82,59],
 ['윤태오',23,196,2,1,0, 76,81,83,74,79,75],
 ['김현우',32,202,3,2,3, 64,82,76,69,70,80],
 ['J. 카터',55,210,4,5,4, 42,89,83,60,62,90],
 ['이준혁',4,182,0,1,3, 77,64,76,80,84,49],
 ['조민재',16,193,1,0,5, 82,70,71,69,79,62],
 ['신유찬',35,198,2,2,2, 72,74,78,65,75,77],
 ['백시훈',44,205,4,1,1, 45,82,75,53,63,84]
];
const market=[
 ['장시온',3,188,0,1,3, 86,79,83,96,94,55,4700,'패스 마스터'],
 ['M. 리드',21,193,1,4,4, 96,82,75,79,86,63,5200,'외곽 슈터'],
 ['이정후',8,199,2,1,1, 84,80,92,74,85,81,4600,'수비의 핵심'],
 ['문강호',34,205,3,2,0, 78,89,86,72,78,92,4900,'골밑 지배자'],
 ['A. 콜',50,214,4,5,5, 48,96,92,61,69,96,5800,'림 프로텍터'],
 ['홍재민',1,181,0,0,2, 74,71,81,82,95,52,1900,'속공 전문가'],
 ['노지호',9,192,1,2,3, 89,68,74,70,83,61,2400,'캐치 앤 슛'],
 ['오건우',20,197,2,0,1, 72,85,78,76,86,72,2600,'돌파 전문가'],
 ['고상민',41,203,3,1,0, 87,79,73,75,74,78,2800,'스트레치 4'],
 ['이태준',15,209,4,1,2, 44,83,85,67,68,89,3000,'리바운더']
];
const rivals=[
 lineup.slice(0,5),
 [['서하준',2,184,0,1,2, 81,72,71,87,89,55],['정우성',13,190,1,0,0, 91,73,74,77,81,57],['박지민',24,198,2,1,1, 82,76,80,70,77,70],['D. 앨런',42,204,3,4,5, 76,84,75,70,74,83],['최도형',33,208,4,2,3, 55,82,82,58,60,84]],
 [['정시현',6,185,0,0,3, 78,75,82,88,92,54],['송정민',12,193,1,1,2, 86,74,80,78,84,61],['K. 벨',22,200,2,5,4, 77,87,86,79,87,80],['이성준',17,206,3,1,0, 69,79,85,72,72,82],['손주호',45,210,4,2,1, 42,88,84,55,66,87]],
 [['윤주환',0,189,0,1,1, 83,78,82,88,90,56],['마동혁',5,194,1,1,0, 87,77,81,74,84,65],['박건',18,201,2,0,2, 81,84,84,73,79,79],['강민수',14,205,3,2,3, 68,88,82,76,77,86],['T. 킹',30,215,4,5,5, 43,95,90,62,68,93]]
];
const weights=[[2,1,2,3,3,0],[4,2,2,1,2,0],[2,2,2,1,2,1],[1,3,2,1,1,3],[0,4,3,0,1,4]];
function profile(id,[name,no,height,pos,skin,hair,three,inside,def,pass,speed,reb,cost,tag]){
 const w=weights[pos], ov=[three,inside,def,pass,speed,reb].reduce((v,a,i)=>v+a*w[i],0);
 const ovr=Math.round(ov/w.reduce((a,b)=>a+b,0));
 return {id,name,no,height,pos,skin,hair,three,inside,def,pass,speed,reb,cost,tag,ovr};
}
const reserves=[
 ['이준혁','조민재','신유찬','백시훈','이동훈'],
 ['신재욱','강민호','오승준','장진수','정한결'],
 ['박현준','권윤호','송도빈','김주원','임상빈'],
 ['양민수','이진규','전정훈','장건우','박윤성']
];
const shirts=[[4,16,35,44,28],[1,6,16,31,54],[3,8,11,27,44],[1,7,11,20,52]];
const surnames=[
 'KANG HAN YOON KIM CARTER LEE JO SHIN BAEK LEE',
 'SEO JUNG PARK ALLEN CHOI SHIN KANG OH JANG JUNG',
 'JUNG SONG BELL LEE SON PARK KWON SONG KIM LIM',
 'YOON MA PARK KANG KING YANG LEE JEON JANG PARK'
].map(row=>row.split(' '));
function athlete(key,i,id){
 const {kit,city,color}=franchises[key];
 let row=key===0&&i<lineup.length?lineup[i]:rivals[key][i];
 if(!row){
   const base=rivals[key][i-5];
   row=[reserves[key][i-5],shirts[key][i-5],[183,192,196,201,206][i-5]+key-2,i-5,i%3,(i+key)%6,
     ...base.slice(6).map(n=>Math.max(40,n-6))];
 }
 return {...profile(id,row),city,kit,accent:color,surname:surnames[key][i],origin:key};
}
export const scouts=market.map((a,i)=>profile('s'+i,a)),home=[],db=Object.fromEntries(scouts.map(p=>[p.id,p]));
export const teamFive=key=>rivals[key].map((_,i)=>athlete(key,i,'p'+i));
export const visitorBench=opp=>Array.from({length:5},(_,i)=>athlete(teams[opp].key,i+5,'r'+opp+(i+5)));
export const slotKey=key=>key?'fastbreak.kr.1.club.'+key:'fastbreak.kr.1';
// Engine and table always see the managed club at slot 0. Franchise keys
// never change, so one club can never load another club's save or schedule.
export function selectClub(key){
 if(!Number.isInteger(key)||!franchises[key])throw new RangeError('Unknown franchise');
 teams.splice(0,4,franchises[key],...franchises.filter(t=>t.key!==key));
 home.splice(0,home.length,...Array.from({length:9},(_,i)=>athlete(key,i,'p'+i)));
 for(const p of home)db[p.id]=p;
}
selectClub(0);
const schedule=[1,2,3,1,2,3];
export function fresh(){return {team:teams[0].key,season:1,history:[],cash:6500,round:0,roster:home.map(p=>p.id),offense:teams[0].style,defense:teams[0].def,career:[],honors:0}}
export function table(c){
 const rows=teams.map((t,id)=>({id,w:0,l:0,diff:0}));
 for(const m of c.history.slice(0,6)){
   for(const [a,b,x,y] of [[0,m.opp,...m.score],m.other]){
    rows[a].diff+=x-y;rows[b].diff+=y-x;rows[x>y?a:b].w++;rows[x>y?b:a].l++;
   }
 }
 return rows.sort((a,b)=> b.w-a.w || b.diff-a.diff || a.id-b.id);
}
export function opponent(c){
 if(c.round<6) return schedule[c.round];
 return table(c).find(r=>r.id!==0).id
}
export function visitors(c){
 const opp=opponent(c);
 return rivals[teams[opp].key].map((a,i)=>athlete(teams[opp].key,i,'r'+opp+i));
}
export function finish(c,g){
 const opp=opponent(c), win=g.score[0]>g.score[1],final=c.round===6;
 const other=[1,2,3].filter(t=>t!==opp);
 const a=20+Math.floor(Math.random()*20), b=20+Math.floor(Math.random()*20);
 const reward= (win?1750:950)+(final?(win?2800:1000):0);
 const best=Object.values(db).filter(d=>c.roster.includes(d.id)).map(d=>({name:d.name, ...g.stats[d.id]})).sort((a,b)=>(b.pts||0)-(a.pts||0))[0];
 c.history.push({opp,score:g.score.slice(),win,other:[...other,a,a===b?b+1:b],reward,best});
 c.cash+=reward;c.round++;
 if(final&&win)c.honors++;
}
export function seasonOver(c){return c.round>6 || (c.round===6 && !table(c).slice(0,2).some(t=>t.id===0))}
export function nextSeason(c){
 c.career.unshift({season:c.season,rank:table(c).findIndex(t=>t.id===0)+1,champ:c.round===7&&c.history[6].win});
 c.season++; c.round=0; c.history=[];
}
export function fixture(c){return c.round===6?'챔피언 결정전':'정규 시즌 '+(c.round+1)+'경기'}
export const tactics={
 offense:{pick:['픽앤롤','센터가 스크린을 걸고 골밑으로 파고듭니다. 가드의 패스와 센터의 골밑 능력이 중요합니다.'],space:['외곽 중심','선수들이 넓게 벌려 서서 빈 3점 기회를 만듭니다. 슈터가 많은 라인업에 유리합니다.'],post:['포스트업','빅맨에게 공을 연결해 골밑에서 득점을 노립니다. 수비가 몰리면 바깥으로 패스합니다.'],motion:['모션 오펜스','연속 패스와 컷인으로 빈 공간을 찾습니다. 빠르고 패스가 좋은 선수를 활용하세요.']},
 defense:{man:['대인 방어','선수마다 상대 한 명을 맡아 따라갑니다. 포지션별 수비 능력이 고르게 필요합니다.'],zone:['2-3 지역방어','앞선 두 명과 뒤쪽 세 명이 골밑을 지킵니다. 코너 3점슛에 주의하세요.'],press:['전면 압박','상대가 공을 잡는 순간부터 강하게 압박합니다. 가로채기를 노릴 수 있지만 체력이 빨리 소모됩니다.']}
};

// Keep a player's signature independent of the lineup slot and old saves.
const signatures={
 p:['alley','stepback','double','fade','twohand','cross','pullup','dunk','twohand'],
 s:['alley','stepback','fade','twohand','dunk','cross','pullup','double','stepback','twohand'],
 r1:['cross','stepback','double','dunk','twohand'],
 r2:['alley','pullup','dunk','fade','twohand'],
 r3:['cross','stepback','double','twohand','dunk']
};
export function signature(data){
 const id=data?.id||'';
 const key=data?.origin;
 const group=key==null?id.slice(0,-1):key?'r'+key:'p';
 return signatures[group]?.[Number(id.slice(-1))]||['cross','stepback','double','fade','twohand'][data?.pos]||'cross';
}
