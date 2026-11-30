import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {bundle} from '../sim/prepare.mjs';
import {parseRows,validateRows,renderTables} from '../sim/summarize.mjs';
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const summary=()=>JSON.parse(readFileSync(resolve(bundle,'sim/results.json'),'utf8'));
const rawRows=report=>report.manifest.sources.flatMap(s=>parseRows(readFileSync(resolve(bundle,s.path),'utf8')).rows.map((row,sourceRow)=>({...row,source:s.path,sourceRow})));
const indexRaw=(result,row)=>rawRows(result).find(r=>key(r)===key(row));
const key=r=>[r.game,r.stage,r.profile,r.arm].join('/');

test('reported cell counts and input manifest match retained raw evidence and current patches',()=>{
 const result=summary(),raw=rawRows(result),index=new Map(raw.map(r=>[key(r),r]));
 for(const source of result.manifest.sources){const parsed=parseRows(readFileSync(resolve(bundle,source.path),'utf8'));if(parsed.rows.some(r=>r.game==='farm'))assert.equal(parsed.metadata.firePressModel,'edge-triggered-retry-v1','Outdated held-fire controller evidence');}
 for(const row of result.rows.filter(r=>r.game==='farm'))assert.equal(row.firePressModel,'edge-triggered-retry-v1');
 assert.equal(result.manifestSha256,digest(JSON.stringify(result.manifest)));
 for(const entry of [...result.manifest.sources,...result.manifest.patches,...result.manifest.scripts]){
  const bytes=readFileSync(resolve(bundle,entry.path));assert.equal(entry.bytes,bytes.length,entry.path);assert.equal(entry.sha256,digest(bytes),entry.path);
 }
 const embedded=result.manifest.sources.flatMap(s=>parseRows(readFileSync(resolve(bundle,s.path),'utf8')).metadata.holdout?.rows||[]);
 assert.equal(result.counts.holdoutCells,embedded.length);assert.equal(result.counts.holdoutRuns,embedded.reduce((n,r)=>n+r.samples.length,0));
 assert.equal(result.rows.length,raw.length);assert.equal(result.counts.cells,raw.length);
 assert.equal(result.counts.runs,raw.reduce((sum,r)=>sum+r.samples.length,0));
 for(const row of result.rows){
  assert.equal(row.durationKind,row.game==='hoops'?'nominal-game-clock':'elapsed-model-time');
  const source=index.get(key(row));assert.ok(source,key(row));assert.equal(row.source,source.source);assert.equal(row.sourceRow,source.sourceRow);
  assert.equal(row.samplesSha256,digest(JSON.stringify(source.samples)));assert.equal(source.n,source.samples.length);assert.ok(source.n>=30);
  assert.equal(source.wins,source.samples.filter(s=>s.win).length);
  const wins=source.samples.filter(s=>s.win).map(s=>s.seconds).sort((a,b)=>a-b);
  assert.equal(row.meanWinSeconds,wins.length?+(wins.reduce((a,b)=>a+b,0)/wins.length).toFixed(2):null);
  assert.equal(row.p95WinSeconds,wins.length?wins[Math.ceil(wins.length*.95)-1]:null);
 }
});

test('report covers all paired profiles and target cells; failed outcome gates stay explicit',()=>{
 const result=summary();validateRows(rawRows(result));
 assert.ok(result.rows.some(r=>r.arm==='adaptive'),'Fixed-step adaptive evidence is required');
 assert.equal(result.targets.filter(r=>r.status==='missing').length,0,'Missing targeted evidence');
 assert.equal(result.durationTargets.filter(r=>r.status==='missing').length,0,'Missing naval duration evidence');
 for(const target of [...result.targets,...result.policyTargets,...result.holdouts.flatMap(h=>h.targets)]){
  const expected=target.winPct>=target.bounds[0]&&target.winPct<=target.bounds[1]?'pass':'fail';assert.equal(target.status,expected);
 }
 for(const target of result.durationTargets)assert.equal(target.status,target.meanWinSeconds!==null&&target.meanWinSeconds<240?'pass':'fail');
 for(const cohort of result.holdouts){
  const source=JSON.parse(readFileSync(resolve(bundle,cohort.source),'utf8')).holdout;validateRows(source.rows);assert.equal(cohort.rows.length,source.rows.length);
  for(const row of cohort.rows){const r=source.rows[row.sourceRow];assert.equal(row.samplesSha256,digest(JSON.stringify(r.samples)));const calibration=result.rows.find(c=>key(c)===key(r));assert.ok(calibration);const main=indexRaw(result,calibration);const seeds=new Set(main.samples.map(s=>s.seed));assert.ok(r.samples.every(s=>!seeds.has(s.seed)));}
 }
 assert.equal(result.counts.targetsFailed,result.targets.filter(r=>r.status==='fail').length);
 const report=readFileSync(resolve(bundle,'REPORT.md'),'utf8'),region=report.match(/<!-- TABLES -->\s*([\s\S]*?)\s*<!-- \/TABLES -->/);
 assert.ok(region,'REPORT table marker region');assert.equal(region[1].trim(),renderTables(result).trim());
});

test('evidence validation rejects duplicates, unpaired profiles, invented wins and repeated seeds',()=>{
 const raw=rawRows(summary());assert.throws(()=>validateRows([...raw,raw[0]]),/Duplicate cell/);
 assert.throws(()=>validateRows(raw.filter(r=>r.profile!=='k9')),/Missing paired profile/);
 const badWins=structuredClone(raw);badWins[0].wins++;assert.throws(()=>validateRows(badWins),/Win count mismatch/);
 const badRange=structuredClone(raw);badRange[0].seed0=1000000;assert.throws(()=>validateRows(badRange),/Seed range mismatch/);
 const badSeeds=structuredClone(raw);badSeeds[0].samples[1].seed=badSeeds[0].samples[0].seed;assert.throws(()=>validateRows(badSeeds),/Duplicate seed/);
});
