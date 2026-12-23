import {db,home,positions,opponent,fixture,seasonOver} from './league.js';

const count=positions.length;
const known=id=>typeof id==='string' && Object.hasOwn(db,id);

function pool(club) {
  const ids=[...new Set(club.roster.filter(known))];
  // A damaged legacy save must still be able to field five unique players.
  if(ids.length<count) {
    for(const {id} of home) {
      if(!ids.includes(id)) ids.push(id);
      if(ids.length===count) break;
    }
  }
  return ids;
}

export function starters(club) {
  const roster=pool(club), plan=club.lineup;
  if(Array.isArray(plan) && plan.length===count && new Set(plan).size===count &&
     [...plan].every(id=>roster.includes(id))) return plan.slice();
  return roster.slice(0,count);
}

// Call only at lineup confirmation or when a new match is prepared.
export function prepareStarters(club) {
  const five=starters(club), bench=pool(club).filter(id=>!five.includes(id));
  club.roster.splice(0,club.roster.length,...five,...bench);
  club.lineup=five.slice();
  return five;
}

export function bestFive(club) {
  const roster=pool(club), current=starters(club);
  // Stable ranking keeps roster order after position and incumbent preferences.
  const ranked=roster.slice().sort((a,b)=>db[b].ovr-db[a].ovr ||
    Number(current.includes(b))-Number(current.includes(a)));
  const five=positions.map((_,slot)=>{
    const top=ranked.find(id=>db[id].pos===slot);
    const incumbent=current[slot];
    return top && db[incumbent].pos===slot && db[incumbent].ovr===db[top].ovr ? incumbent : top;
  });
  // Reserve every natural starter before filling a missing position.
  const unused=ranked.filter(id=>!five.includes(id));
  return five.map(id=>id??unused.shift());
}

export function teamRatings(ids) {
  const profiles=ids.filter(known).map(id=>db[id]);
  return Object.fromEntries(['ovr','three','inside','def','pass','speed','reb'].map(key=>{
    const sum=profiles.reduce((total,p)=>total+p[key],0);
    return [key,Math.round(sum/(profiles.length||1))];
  }));
}

export function incoming(club,game,started) {
  // finish() has already advanced the league round on a completed game.
  const live=!game?.finished && (started || game?.breakTime);
  let season=club.season, round=club.round+(live?1:0);
  if(round===6 && (live || club.history.length<6)) {
    return {season,round,opp:null,label:'순위 확정 후 결정'};
  }
  if(round>6 || (round===6 && seasonOver(club))) {
    season++;
    round=0;
  }
  const next={...club,season,round};
  return {season,round,opp:opponent(next),label:fixture(next)};
}
