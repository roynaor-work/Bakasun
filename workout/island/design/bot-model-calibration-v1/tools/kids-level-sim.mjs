/** Kids level measurement (28/11/2026): headless child bots with three skill profiles play the games stage by stage, with the kids tuning
 * (minigames/kids-level.mjs) and with `?kidsLevel=0`. No browser. The bots are not perfect players: late reactions, noisy aim, lost taps.
 * Usage: node workout/island/tools/kids-level-sim.mjs game=naval [stages=1,5,10] [n=10] [profiles=k7,k9,k12] [kids=1,0]
 * Prints one JSON line per game, stage, profile and arm: win share, seconds to the first failure, tries to a win, errors per minute, hazards per second. */
import {readFileSync} from 'node:fs';
import {applyKidsLevel} from '../../../minigames/kids-level.mjs';
import {GAMES,PROFILES,modelGame} from './kids-level-bots.mjs';
export function loadConfig(kids){const c=JSON.parse(readFileSync(new URL('../../../data/config.json',import.meta.url),'utf8'));return applyKidsLevel(c,kids?'':'?kidsLevel=0');}
const mean=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null,f=(v,d=2)=>v==null?null:+v.toFixed(d);
export async function measure(game,stage,profile,kids,n,seed0=1,query=''){
 const config=loadConfig(kids),params=new URLSearchParams(query),rs=[];
 if(!kids)params.set('kidsLevel','0');else params.delete('kidsLevel');
 const adapter=modelGame(game,params);params.delete('botModel');
 const search=params.size?'?'+params:'';
 for(let i=0;i<n;i++)rs.push(await adapter.play({config,stage,seed:seed0+i,profile:PROFILES[profile],search,kids}));
 const wins=rs.filter(r=>r.win).length,lost=rs.filter(r=>!r.win);
 return {game,stage,profile,kids:kids?1:0,n,win:Math.round(100*wins/n),tries:wins?f(n/wins,1):null,seconds:f(mean(rs.map(r=>r.seconds)),1),firstFail:f(mean(rs.filter(r=>r.failAt!=null).map(r=>r.failAt)),1),lostAt:f(mean(lost.map(r=>r.seconds)),1),
  errorsPerMin:f(mean(rs.map(r=>60*(r.errors||0)/Math.max(1,r.seconds))),1),hazardsPerSec:f(mean(rs.map(r=>(r.hazards||0)/Math.max(1,r.seconds))),2),note:rs.map(r=>r.note).filter(Boolean).slice(0,3).join('|')||undefined};
}
if(import.meta.url===`file://${process.argv[1]}`){
 const a=Object.fromEntries(process.argv.slice(2).map(x=>[x.slice(0,x.indexOf('=')),x.slice(x.indexOf('=')+1)])),game=a.game,g=GAMES[game];if(!g)throw Error('game= one of '+Object.keys(GAMES));
 const stages=(a.stages||g.stages.join(',')).split(',').map(Number),profiles=(a.profiles||'k7,k9,k12').split(','),arms=(a.kids||'0').split(',').map(Number),n=Number(a.n||10);
 for(const stage of stages)for(const p of profiles)for(const k of arms)console.log(JSON.stringify(await measure(game,stage,p,k,n,Number(a.seed0||1),a.search||(a.botModel==='legacy'?'?botModel=legacy':''))));
}
