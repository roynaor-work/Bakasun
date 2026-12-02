// Fingerprint: origin/main modules vs branch modules, with the address given by argv[3] ('' = no flag).
// BASE_TREE=<extracted origin/main> node fingerprint.mjs <branchRoot> <search>
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const SP=process.env.BASE_TREE; // `git archive origin/main workout/island | tar -x -C $BASE_TREE`
const roots={base:SP,branch:process.argv[2]};
const search=process.argv[3]??'';
globalThis.location={search};
const h=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0,16);
function rng(s){return()=>{s=(s*1664525+1013904223)>>>0;return s/2**32;};}
const out={};
for(const [name,root] of Object.entries(roots)){
  const m=f=>import(pathToFileURL(`${root}/workout/island/minigames/${f}`).href);
  const {applyKidsLevel}=await m('kids-level.mjs');
  const {createAlpineRunner}=await m('alpine-runner-engine.mjs');
  const {createRacing}=await m('racing-physics.mjs');
  const cfg=JSON.parse(readFileSync(`${root}/workout/island/data/config.json`,'utf8'));
  const r={kids:h(applyKidsLevel(structuredClone(cfg),search)),kidsOff:h(applyKidsLevel(structuredClone(cfg),search+'&kidsLevel=0'))};
  const ski=[];
  for(const d of [1,2,3])for(let seed=1;seed<=6;seed++){
    const run=createAlpineRunner({seed:'fp'+seed,difficulty:d,kids:true}),R=rng(seed*7+d),acts=['left','right','jump','slide'];
    const trace=[];for(let i=0;i<1800;i++){if(R()<.04)run.command(acts[Math.floor(R()*4)]);run.step(1/60);if(i%60===0)trace.push(run.snapshot());}
    ski.push(h(trace));
  }
  r.ski=h(ski);
  const race=[];
  for(const stage of [1,15,30])for(let seed=1;seed<=2;seed++){
    const model=createRacing({stage,seed,difficulty:'easy',config:{feel:true,tight:28}});const R=rng(seed+stage);const trace=[];
    for(let i=0;i<60*40;i++){const s=model.step(1/60,{steer:Math.sin(i/90)*.8+(R()-.5)*.2});if(i%120===0)trace.push({p:s.player??null,c:s.cars?.map?.(c=>[c.x,c.z,c.speed]),ph:s.phase});}
    race.push(h(trace));
  }
  r.race=h(race);
  out[name]=r;
}
console.log(search||'(no flag)',JSON.stringify(out));
for(const k of Object.keys(out.base))console.log(k,out.base[k]===out.branch[k]?'SAME':'DIFF');
