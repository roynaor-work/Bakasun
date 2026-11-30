import {spawn} from 'node:child_process';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {writeFileSync,mkdirSync} from 'node:fs';
import {prepare,bundle} from './prepare.mjs';
const a=Object.fromEntries(process.argv.slice(2).map(x=>x.split('=')));
const root=a.root||prepare(),n=Number(a.n||30),seed0=Number(a.seed0||1);
if(n<30||!Number.isInteger(n))throw Error('n must be an integer at least 30');
const cases={tennis:[1,3,10,25,26,27,28,29,30],aliens:[1,3,10,25,28,29,30],hoops:[1,3,5,25,30],naval:[1,5,25,30],racing:[1,2],farm:[1,3,10,25,30,40]};
const jobs=(a.games||Object.keys(cases).join(',')).split(',');
const rows=[];
// At most two CPU workers by default, with independent module caches and URL globals.
let cursor=0;
async function work(){while(cursor<jobs.length){const game=jobs[cursor++];if(!cases[game])throw Error('Unknown game '+game);
 const args=[resolve(bundle,'sim/worker.mjs'),`root=${root}`,`game=${game}`,`stages=${a.stages||cases[game].join(',')}`,`n=${n}`,`seed0=${seed0}`,`arms=${a.arms||'before,after'}`];
 const child=spawn(process.execPath,args,{stdio:['ignore','pipe','inherit']});let pending='';
 child.stdout.on('data',chunk=>{pending+=chunk;let index;while((index=pending.indexOf('\n'))>=0){const line=pending.slice(0,index);pending=pending.slice(index+1);if(!line)continue;const row=JSON.parse(line);rows.push(row);process.stderr.write(`${game} ${row.stage} ${row.profile} ${row.arm}: ${row.wins}/${row.n}, ${row.meanSeconds}s\n`);}});
 await new Promise((ok,no)=>{child.on('error',no);child.on('exit',code=>code===0?ok():no(Error(`${game} exit ${code}`)));});
}}
await Promise.all(Array.from({length:Math.min(Number(a.jobs||2),jobs.length)},work));
rows.sort((x,y)=>x.game.localeCompare(y.game)||x.stage-y.stage||x.profile.localeCompare(y.profile)||x.arm.localeCompare(y.arm));
const output=resolve(a.out||resolve(bundle,'sim/results.json'));mkdirSync(dirname(output),{recursive:true});
writeFileSync(output,JSON.stringify({base:'6806a715a5507a62b6e07193e89c91b2519187be',n,seed0,rows},null,2)+'\n');
console.log(output);
