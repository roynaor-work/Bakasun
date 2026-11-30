// Builds the runtime banks of learning v3 (?learningV3=1) from the two Codex deliveries:
//   design/learning-banks-audit-v1   math, hebrew, english after the audit (removed and unverifiable questions are already out of data/)
//   design/learning-science-geo-v1   science and geo, 180 questions per age
// Keeps ages 7-12, the fields the island reads, and one short `source` per question. A question whose
// audit outcome is not valid/corrected, whose recorded final answer differs, that has no evidence
// record, or that fails validQuestion() is not written. `--check` fails when the files on disk are stale.
//   node workout/island/tools/learning-v3-banks.mjs [--check]
import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {validQuestion,V3_DOMAINS,MIN_AGE,MAX_AGE} from '../assets/learning-v3/src/bank.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const AUDIT='design/learning-banks-audit-v1',SG='design/learning-science-geo-v1',OUT='assets/learning-v3/data';
const json=async p=>JSON.parse(await readFile(path.join(root,p),'utf8'));
const KEEP=['id','domain','topic','age','difficulty','prompt','options','answer','hint','explanation','speech','followUps'];

export async function buildBanks(){
  const audit=new Map((await readFile(path.join(root,AUDIT,'verification/questions.jsonl'),'utf8')).trim().split('\n').map(line=>{const q=JSON.parse(line);return [q.id,q];}));
  const evidence=await json(SG+'/data/evidence.json'),sources=await json(SG+'/data/sources.json');
  const out={},dropped=[],young={};
  for(const domain of V3_DOMAINS){
    const fromAudit=['math','hebrew','english'].includes(domain);
    const raw=await json(fromAudit?`${AUDIT}/data/${domain}.json`:`${SG}/data/${domain}.json`);
    const rows=[];
    for(const q of raw){
      if(q.age<MIN_AGE||q.age>MAX_AGE){young[domain]=(young[domain]||0)+1;continue;}
      let source;
      if(fromAudit){
        const a=audit.get(q.id);
        if(!a||!['valid','corrected'].includes(a.outcome)||a.finalAnswer!==q.answer){dropped.push([q.id,'audit']);continue;}
        source=`Codex audit v1 · ${a.method} · ${a.reference}`;
      }else{
        const e=evidence[q.id],s=e&&sources[e.source];
        if(!s||!e.locator){dropped.push([q.id,'evidence']);continue;}
        source=`${s.publisher}, ${s.work} · ${e.locator}`;
      }
      const row=Object.fromEntries(KEEP.map(k=>[k,q[k]]));row.source=source;
      const problem=validQuestion(row);
      if(problem){dropped.push([q.id,problem]);continue;}
      rows.push(row);
    }
    out[domain]=rows;
  }
  return {out,dropped,young};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const {out,dropped,young}=await buildBanks();let stale=0,total=0;
  for(const [domain,rows] of Object.entries(out)){
    const file=path.join(root,OUT,domain+'.json'),body=JSON.stringify(rows)+'\n',bytes=Buffer.byteLength(body);
    if(process.argv.includes('--check')){if((await readFile(file,'utf8').catch(()=>''))!==body){stale++;console.error('stale',domain);}}
    else await writeFile(file,body);
    total+=bytes;console.log(domain,rows.length,'questions',(bytes/1048576).toFixed(2),'MB');
  }
  console.log('total',(total/1048576).toFixed(2),'MB; age 6 not used',JSON.stringify(young),'; dropped',dropped.length,JSON.stringify(dropped));
  if(stale)process.exit(1);
}
