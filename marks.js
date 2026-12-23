import {teams} from './league.js';
const symbols={
 court:'<rect x="2" y="4" width="20" height="16" rx="2"/><circle cx="12" cy="12" r="3"/><path d="M12 4v5m0 6v5M2 9h3v6H2m20-6h-3v6h3"/>',
 team:'<circle cx="9" cy="8" r="3.4"/><path d="M2 20v-1c0-3.5 3.2-5.5 7-5.5s7 2 7 5.5v1M15 5a3.3 3.3 0 0 1 0 6.4m2 2.6c3 .4 5 2 5 5v1"/>',
 scout:'<circle cx="10" cy="10" r="7.5"/><path d="m16 16 5.5 5.5M6 15a4 4 0 0 1 8 0"/><circle cx="10" cy="8" r="2.1"/>',
 stats:'<path d="M3 20h18M5 16v-5m7 5V4m7 12V8" stroke-width="2.4"/>',
 season:'<path d="M6.5 3h11v5c0 9-11 9-11 0zM6 5H2.5c0 4 1.5 6 4.5 6m11-6h3.5c0 4-1.5 6-4.5 6m-5 4v5m-4 1h8"/>',
 sound:'<path d="M3 9h4l5-5v16l-5-5H3zM16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
 mute:'<path d="M3 9h4l5-5v16l-5-5H3zM17 10l5 5m0-5-5 5"/>',
 full:'<path d="M3 9V3h6m6 0h6v6m0 6v6h-6M3 15v6h6"/>',
 exit:'<path d="M3 9h6V3m6 0v6h6m0 6h-6v6M3 15h6v6"/>',
 coach:'<rect x="4" y="4.5" width="16" height="17" rx="2"/><rect x="9" y="2" width="6" height="5" rx="1" fill="currentColor"/><path d="M8 17c5-1 3-6 8-6m-3-1 3 1-1 3m-7-4 1.6 2m0-2L8 12"/>',
 human:'<circle cx="12" cy="7" r="4"/><path d="M4.5 21v-2.5a7.5 5.5 0 0 1 15 0V21z"/>',
 camera:'<rect x="2" y="5.5" width="14" height="13" rx="2"/><path d="M16 10l6-3v10l-6-3"/>',
 sub:'<path d="M3 7h17m-4-4 4 4-4 4m5 6H4m4-4-4 4 4 4"/>',
 play:'<path d="M6 3.7a.8.8 0 0 1 1.3-.6l13 8.2a.85.85 0 0 1 0 1.4l-13 8.2a.8.8 0 0 1-1.3-.6Z" stroke="none" fill="currentColor"/>',
 pause:'<path d="M8 5v14m8-14v14" stroke-width="4.8"/>',
 cross:'<path d="M5 5l14 14M19 5 5 19"/>',
 check:'<path d="M4 12l5 5L20 6" stroke-width="2.6"/>',
 more:'<path d="m6 9 6 6 6-6"/>',
 help:'<circle cx="12" cy="12" r="9.5"/><path d="M9 9a3 3 0 1 1 4.5 2.6c-1 .6-1.5 1-1.5 2.4M12 17h.01"/>',
 speed:'<path d="M3.5 17a9.5 9.5 0 1 1 17 0M12 14l5-6M3 13h2M7 7l1 1m4-4v2"/> <circle cx="12" cy="14" r="1"/>',
};
export function icon(key,size=20){return '<svg aria-hidden="true" class="i i-'+key+'" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">'+(symbols[key]||'')+'</svg>'}
export const currency='<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 1 22 6.5v11L12 23 2 17.5v-11Z" fill="#fdac32"/><path d="m12 2.5 8.5 4.8v9.4L12 21.5l-8.5-4.8V7.3Z" fill="#ffce4a" stroke="#ffe494" stroke-width="1.5"/><path d="M17 7H9L6.5 17h3l1-3.6h4l.6-2.4h-4l.5-1.6h4.7Z" fill="#834405"/></svg>';
export function badge(i,size=46){return crest(teams[i].key,size)}
export function crest(i,size=46){
 let code=[
 '',
 '<path d="M3 44Q22 20 46 15Q76 9 88 37Q67 25 62 49Q76 40 89 49C82 74 58 88 23 83L11 70Q38 72 46 58Q25 64 3 44Z" fill="#1055b6" stroke="#eafaff" stroke-width="4"/><path d="M3 44Q51 6 79 33C59 24 43 54 25 52Z" fill="#39bcff"/><path d="M13 44Q40 53 58 32Q43 63 20 54ZM15 69Q43 74 64 54Q52 76 23 77Z" fill="white"/><path d="M45 80Q74 70 81 50L89 49Q81 81 45 80" fill="#2ad8ff"/>',
 '<path d="M13 20L51 6L85 20L79 60L49 88L18 60Z" fill="#002b58" stroke="white" stroke-width="4"/><path d="M48 13L19 55H43L31 90L80 38H56L77 13Z" fill="#ffd125" stroke="#fff" stroke-width="3"/>',
 '<path d="M7 25L48 5L89 25L80 68L48 89L16 68Z" fill="#432d8d" stroke="white" stroke-width="4"/><path d="M15 28L48 14L81 28L68 43L56 36V64L48 76L40 64V36L28 43Z" fill="#cebaff"/>'
 ][i];return i===0?'<canvas class="crest" width="168" height="168" style="width:'+size+'px;height:'+size+'px"></canvas>':'<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 96 96">'+code+'</svg>'
}
export function diagram(k,w=68){
 const pts={pick:[[18,40],[50,28],[78,42],[19,13],[83,12]],space:[[50,50],[11,36],[89,36],[8,8],[92,8]],post:[[20,40],[45,43],[82,37],[68,16],[33,14]],motion:[[15,14],[29,42],[62,46],[83,22],[53,26]],man:[[27,40],[7,17],[59,43],[84,28],[58,14]],zone:[[30,37],[70,37],[15,14],[50,14],[85,14]],press:[[13,39],[85,39],[30,24],[70,24],[50,9]]}[k];
 const atk=['pick','space','post','motion'].includes(k),color=atk?'#ff673c':'#59c1ff';
 const line={pick:'M18 40Q22 23 44 27L59 35M50 28Q45 16 59 11',space:'M50 49Q20 46 8 8M50 49Q82 43 92 8',post:'M45 43L20 40L33 14L51 10',motion:'M15 14Q48 3 62 46M29 42Q85 36 83 22',man:'',zone:'M15 14L30 37H70L85 14H15',press:'M13 39L30 24L50 9L70 24L85 39'}[k];
 return '<svg aria-hidden="true" width="'+w+'" viewBox="0 0 100 58" class="diagram"><g stroke="#748097" stroke-width="1.3" fill="none"><rect x="1" y="1" width="98" height="56" rx="4"/><path d="M34 1v21a16 14 0 0 0 32 0V1M34 22h32M10 2v11a40 34 0 0 0 80 0V2M44 6h12"/><circle cx="50" cy="9" r="2.5"/></g><path d="'+line+'" stroke="'+color+'" stroke-width="2.5" stroke-dasharray="4 2" fill="none"/>'+pts.map(([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="4.8" stroke="#101923" fill="'+color+'"/>'+(k==='man'?'<path d="M'+(x+5)+' '+(y-7)+'l6 6m0-6-6 6" fill="none" stroke="#eee" stroke-width="2"/>':'')).join('')+'</svg>';
}
