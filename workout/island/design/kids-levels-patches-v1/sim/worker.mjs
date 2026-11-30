import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const a=Object.fromEntries(process.argv.slice(2).map(x=>x.split('=')));
const root=resolve(a.root),u=p=>pathToFileURL(resolve(root,p));
const {GAMES,PROFILES}=await import(u('workout/island/tools/kids-level-bots.mjs'));
const {makeCurrentTennis}=await import('./tennis-current.mjs');
GAMES.tennis.play=await makeCurrentTennis(root);
const {applyKidsLevel}=await import(u('workout/island/minigames/kids-level.mjs'));
const {adaptiveBalance}=await import(u('workout/island/minigames/kids-adaptive.mjs'));
const n=Number(a.n||30),seed0=Number(a.seed0||1),game=a.game;
const gameIds={tennis:'tennis',aliens:'alienDefense',hoops:'streetSlam',naval:'navalDuel'};
for(const stage of a.stages.split(',').map(Number))for(const profile of (a.profiles||'k7,k9,k12').split(','))for(const arm of (a.arms||'before,after').split(',')){
 const search=arm==='before'?'?kidsPatches=0&kidsAdaptive=0':'?kidsAdaptive=0';
 globalThis.location={search};
 const config=applyKidsLevel(JSON.parse(readFileSync(u('workout/island/data/config.json'),'utf8')),search);
 if(arm==='adaptive'){
  const id=gameIds[game];if(!id)throw Error('No fixed-step adapter for '+game);
  config.minigames[id]=adaptiveBalance(id,config.minigames[id],1);
 }
 const samples=[];
 for(let i=0;i<n;i++){
  globalThis.location={search};
  const result=await GAMES[game].play({config,stage,profile:PROFILES[profile],seed:seed0+i,search,kids:true});
  samples.push({seed:seed0+i,...result});
 }
 const wins=samples.filter(r=>r.win).length,seconds=samples.map(r=>r.seconds).sort((x,y)=>x-y),mean=xs=>xs.length?xs.reduce((x,y)=>x+y,0)/xs.length:null;
 const z=1.96,p=wins/n,den=1+z*z/n,center=(p+z*z/(2*n))/den,half=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/den;
 console.log(JSON.stringify({game,stage,profile,arm,n,seed0,wins,winPct:+(100*p).toFixed(2),ci95:[+(100*(center-half)).toFixed(1),+(100*(center+half)).toFixed(1)],meanSeconds:+mean(seconds).toFixed(2),p95Seconds:seconds[Math.ceil(n*.95)-1],meanErrors:+mean(samples.map(r=>r.errors||0)).toFixed(2),samples}));
}
