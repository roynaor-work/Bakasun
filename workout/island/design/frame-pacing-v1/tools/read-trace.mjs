import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {decodeTraceRun} from './trace-codec.mjs';
const [game='hoops',rate='90',gap='10',mode='after']=process.argv.slice(2);
if(!['hoops','soccer'].includes(game))throw Error('game must be hoops or soccer');
const runs=gunzipSync(await readFile(new URL(`../verification/traces-${game}.jsonl.gz`,import.meta.url))).toString().trim().split('\n').map(JSON.parse).map(decodeTraceRun);
const run=runs.find(x=>x.hz===Number(rate)&&x.drop===Number(gap)&&x.smooth===(mode==='after'));
if(!run)throw Error('Recorded case not found');
console.log(JSON.stringify(process.argv.includes('--all')?run:{game,hz:run.hz,drop:run.drop,smooth:run.smooth,frameCount:run.frames.length,firstFrames:run.frames.slice(0,3),skipped:run.skipped},null,2));
