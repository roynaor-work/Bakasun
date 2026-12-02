/** Remove unneeded all-player/debug telemetry, keeping full-precision measured fields. */
import {readFile,writeFile,unlink} from 'node:fs/promises';
import {gzipSync,gunzipSync} from 'node:zlib';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {encodeTraceRun,decodeTraceRun} from './trace-codec.mjs';

const root=new URL('../',import.meta.url),repository=path.resolve(fileURLToPath(root),'../../../..');
export function compactMetrics(m){
  if(!m)return m;
  const keys=['quality','characterVersion','athleteBody','motionSource','arenaSource','arenaVersion','bufferWidth','bufferHeight','dpr','players','crowd','v4Fallbacks','clipCount','v5','v8','baked','triangles','calls','drawCalls','referee','assetStatus','modelCount','full','v24','characters','characterSet','gpu','webgl2','warmup','scene','sceneFailure'];
  const result=Object.fromEntries(keys.filter(k=>k in m).map(k=>[k,m[k]]));
  if(m.assetStats)result.assetStats=Object.fromEntries(['kind','characterSet','bodyVersion','bodyV2Fallback','source','triangles','lod','lodCount','independentSkeletons'].filter(k=>k in m.assetStats).map(k=>[k,m.assetStats[k]]));
  return result;
}
for(const game of ['hoops','soccer']){
  const traceUrl=new URL(`verification/traces-${game}.jsonl.gz`,root);
  const runs=gunzipSync(await readFile(traceUrl)).toString().trim().split('\n').map(JSON.parse).map(decodeTraceRun);
  for(const run of runs)for(const frame of run.frames){delete frame.players;delete frame.viewCpuMs;}
  await writeFile(traceUrl,gzipSync(runs.map(encodeTraceRun).map(JSON.stringify).join('\n')+'\n',{level:9}));
  const jsonUrl=new URL(`verification/browser-${game}.json`,root);
  let bytes;try{bytes=await readFile(jsonUrl);}catch(error){if(error.code!=='ENOENT')throw error;bytes=gunzipSync(await readFile(new URL(jsonUrl.href+'.gz')));}
  const data=JSON.parse(bytes.toString());
  for(const run of data.cases){run.loadMetrics=compactMetrics(run.loadMetrics);run.finalMetrics=compactMetrics(run.finalMetrics);}
  data.traceFields='fixed tracked player id/visible/xyz, rendered ball xyz, final camera xyz/look/FOV, projected ball/tracked/controlled, dt/alpha/steps/ticks/phase, skipped held display slots; full binary64 JSON numbers, no rounding';
  await writeFile(new URL(jsonUrl.href+'.gz'),gzipSync(JSON.stringify(data)+'\n',{level:9}));
  await unlink(jsonUrl).catch(error=>{if(error.code!=='ENOENT')throw error;});
}
const regressionUrl=new URL('verification/repository-tests.txt',root),regression=await readFile(regressionUrl,'utf8');
if(!regression.startsWith('# frame-pacing-v1 repository test summary')){
  await writeFile(new URL('verification/repository-tests.tap.gz',root),gzipSync(regression,{level:9}));
  const summary=regression.split('\n').filter(line=>/^# (tests|suites|pass|fail|cancelled|skipped|todo|duration_ms)\b/.test(line)||/^1\.\./.test(line)||/^not ok /.test(line));
  if(!summary.some(line=>line==='# fail 0'))throw Error('Regression did not finish with zero failures');
  await writeFile(regressionUrl,'# frame-pacing-v1 repository test summary\nCommand: NODE_OPTIONS=--test-reporter=tap npm test\nFull unmodified output: repository-tests.tap.gz\n\n'+summary.join('\n')+'\n');
}
// These were created by this experiment's exploratory runs, never present at base.
// Refuse removal if the pinned base owns any of the paths.
for(const name of ['traces.jsonl.gz','traces-smoke.jsonl.gz','browser-smoke.json','browser-run.txt']){
  const relative=`workout/island/design/frame-pacing-v1/verification/${name}`;
  let existsAtBase=false;try{execFileSync('git',['cat-file','-e',`54a94b1c17751b88581f8c91a0cc8697e1498e49:${relative}`],{cwd:repository,stdio:'ignore'});existsAtBase=true;}catch{}
  if(existsAtBase)throw Error('Refusing to remove a pre-existing base file: '+relative);
  await unlink(new URL(`verification/${name}`,root)).catch(error=>{if(error.code!=='ENOENT')throw error;});
}
console.log('Packed evidence without rounding any measured position, timestamp or physics sample');
