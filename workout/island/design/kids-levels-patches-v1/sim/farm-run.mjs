/** Farm replay, independent attempts plus the actual saved-streak policy. Node only. */
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const args=Object.fromEntries(process.argv.slice(2).map(a=>a.split('=')));
const root=resolve(args.root||process.env.PATCHED_REPO||process.env.KIDS_PATCHED_ROOT||'');
const u=p=>pathToFileURL(resolve(root,p));
const {playFarm,farmGear,FIRE_PRESS_MODEL}=await import(u('workout/island/tools/boar-headless.mjs'));
let recordBoarOutcome;
try{({recordBoarOutcome}=await import(u('workout/island/minigames/boar-island/boar-adaptive.mjs')));}catch(error){if(error.code!=='ERR_MODULE_NOT_FOUND'||(args.arms||'before,after,policy').split(',').includes('policy'))throw error;}
if(FIRE_PRESS_MODEL!=='edge-triggered-retry-v1')throw Error('Farm fire press model version mismatch');
// Read the repository's canonical profile literal without importing unrelated game renderers.
const literal=readFileSync(u('workout/island/tools/kids-level-bots.mjs'),'utf8').match(/export const PROFILES=(.+);/);
if(!literal)throw Error('Canonical child profile declaration changed');
const profiles=new Function('return ('+literal[1]+')')();
const n=+(args.n||30),seed0=+(args.seed0||1),rows=[];
if(!Number.isInteger(n)||n<30)throw Error('n must be an integer of at least 30');
const trace=save=>structuredClone(save.kidsAdaptive?.games?.boarDefense||{step:0,losses:0,wins:0});
for(const stage of (args.stages||'1,3,10,25,30,40').split(',').map(Number))for(const profile of (args.profiles||'k7,k9,k12').split(','))for(const arm of (args.arms||'before,after,policy').split(',')){
 if(arm==='policy'&&stage<10)continue;
 const search=arm==='before'?'?kidsPatches=0&kidsAdaptive=0':arm==='after'?'?kidsAdaptive=0':'';
 const save=farmGear(stage),samples=[];
 for(let i=0;i<n;i++){
  const adaptiveBefore=arm==='policy'?trace(save):undefined;
  const result=playFarm({stage,seed:seed0+i,profile:profiles[profile],search,save});
  if(arm==='policy')recordBoarOutcome(save,result.win?'win':'lose',search);
  samples.push({seed:seed0+i,...result,...(arm==='policy'?{adaptiveBefore,adaptiveAfter:trace(save)}:{})});
 }
 const wins=samples.filter(r=>r.win).length,p=wins/n,z=1.96,den=1+z*z/n,center=(p+z*z/(2*n))/den,half=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/den;
 const seconds=samples.map(r=>r.seconds).sort((a,b)=>a-b),mean=xs=>xs.reduce((a,b)=>a+b,0)/xs.length;
 const row={game:'farm',stage,profile,arm,n,seed0,wins,winPct:+(p*100).toFixed(2),ci95:arm==='policy'?null:[+(100*(center-half)).toFixed(1),+(100*(center+half)).toFixed(1)],meanSeconds:+mean(seconds).toFixed(2),p95Seconds:seconds[Math.ceil(n*.95)-1],meanErrors:+mean(samples.map(s=>s.errors||0)).toFixed(2),...(arm==='policy'?{series:'sequential-attempts',intervalAssumption:'dependent-series-no-binomial-interval'}:{}),samples};
 rows.push(row);console.log(JSON.stringify({...row,samples:undefined}));
 if(args.out)writeFileSync(resolve(args.out),JSON.stringify({firePressModel:FIRE_PRESS_MODEL,rows},null,2)+'\n');
}
