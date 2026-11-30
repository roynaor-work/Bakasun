import {readFileSync,readdirSync,statSync} from 'node:fs';
import {resolve,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {build,ROOT,TOPICS,BASE} from './generate.mjs';

const fields=['id','domain','topic','age','difficulty','prompt','options','hint','explanation','answer','speech','followUps'];
const speechFields=['prompt','options','hint','explanation'];
const canonical=s=>s.normalize('NFC').replace(/[\u0591-\u05C7]/gu,'').replace(/\s+/gu,' ').trim();
const keys=(o,expected)=>o && typeof o==='object' && !Array.isArray(o) && Object.keys(o).sort().join('|')===[...expected].sort().join('|');
export function value(s) {
  if(typeof s!=='string') return NaN;
  if(/^\d+\/\d+$/u.test(s)) {const [a,b]=s.split('/').map(Number);return b?a/b:NaN;}
  return /^\d+(?:\.\d+)?$/u.test(s)?Number(s):NaN;
}

// Independent oracle: no call into generator arithmetic or number rendering.
// Fraction equivalence is checked numerically, including the distractors.
export function solve({rule,args:a}) {
  switch(rule) {
    case '+': return a.reduce((s,v)=>s+v,0);
    case '−': return a[0]-a[1];
    case '×': return a.reduce((p,v)=>p*v,1);
    case '÷': case 'divide': return a[0]/a[1];
    case 'max': return [...a].sort((x,y)=>y-x)[0];
    case 'min': return [...a].sort((x,y)=>x-y)[0];
    case 'round': {const low=Math.floor(a[0]/a[1])*a[1];return a[0]-low<a[1]/2?low:low+a[1];}
    case 'digit': return Number(String(Math.floor(a[0]/a[1])).at(-1));
    case 'compose': return a[0]*a[1]+a[2];
    case 'floor-divide': return (a[0]-(a[0]%a[1]))/a[1];
    case 'sum': return a.reduce((s,v)=>s+v,0);
    case 'multiply-first': return a[1]*a[2]+a[0];
    case 'remainder': return a[0]-Math.trunc(a[0]/a[1])*a[1];
    case 'percent-of': return (a[0]/100)*a[1];
    case 'fraction-add': return a[0]/a[2]+a[1]/a[2];
    case 'fraction-of': return (a[0]/a[2])*a[1];
    case 'percent-rate': return a[0]*100/a[1];
    case 'fraction-complement': return 1-a[0]/a[1];
    case 'rectangle-perimeter': return a[0]+a[1]+a[0]+a[1];
    case 'triangle-area': return (a[0]/2)*a[1];
    case 'box-volume': return a[0]*a[1]*a[2];
    case 'mean': return a.reduce((s,v)=>s+v,0)/a.length;
    case 'midpoint': return a[0]+(a[1]-a[0])/2;
    case 'repeat-first': return a[0];
    case 'next-step': return a[1]+(a[1]-a[0]);
    case 'alternating-next': return a[0]+a[1]+a[2]+a[1];
    case 'subtract-two': return a[0]-(a[1]+a[2]);
    default: throw new Error(`Undocumented oracle rule: ${rule}`);
  }
}
export function validate(bank) {
  const errors=[], ceiling=[], counts={}, positions=[0,0,0,0];
  const check=(ok,id,message)=>{if(!ok) errors.push(`${id}: ${message}`);};
  if(!Array.isArray(bank)) return {ok:false,errors:['root: expected array']};
  check(bank.length>=1200,'root','fewer than 1200 questions');
  const expected=new Map(build().map(e=>[e.question.id,e]));
  const ids=new Set(), prompts=new Set(), byId=new Map(bank.filter(q=>q&&typeof q==='object').map(q=>[q.id,q]));
  let maxYoungPrompt=0, maxPrompt=0, verifiedAnswers=0, verifiedDistractors=0;
  for(const q of bank) {
    const id=q?.id??'<missing>';
    if(!keys(q,fields)) {check(false,id,'schema fields'); if(!q||typeof q!=='object')continue;}
    check(/^math-(?:[6-9]|1[0-2])-\d{2,}$/u.test(id),id,'id format');
    check(!ids.has(id),id,'duplicate id'); ids.add(id);
    check(q.domain==='math',id,'domain');
    check(TOPICS.includes(q.topic),id,'unknown topic');
    check(Number.isInteger(q.age)&&q.age>=6&&q.age<=12,id,'age');
    check(typeof id==='string'&&id.startsWith(`math-${q.age}-`),id,'id/age mismatch');
    check([1,2,3].includes(q.difficulty),id,'difficulty');
    const options=Array.isArray(q.options)?q.options:[];
    const speechOptions=Array.isArray(q.speech?.options)?q.speech.options:[];
    check(options.length===4,id,'four options required');
    check(new Set(options.filter(s=>typeof s==='string').map(canonical)).size===4,id,'options must be distinct');
    const answerOK=Number.isInteger(q.answer)&&q.answer>=0&&q.answer<4;
    check(answerOK,id,'answer index'); if(answerOK)positions[q.answer]++;
    check(keys(q.speech,speechFields)&&Array.isArray(q.speech?.options)&&q.speech.options.length===4,id,'speech schema');
    check(keys(q.followUps,['correct','incorrect']),id,'followUps schema');
    const text=[q.prompt,...options,q.hint,q.explanation,q.speech?.prompt,...speechOptions,q.speech?.hint,q.speech?.explanation];
    for(const t of text) {
      if(typeof t!=='string'||!t.trim()) {check(false,id,'nonempty text required');continue;}
      check(!/\d\.\d{7,}/u.test(t),id,'floating-point tail in teaching text');
      check(!/[!\u061C\u0620-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/u.test(t),id,'forbidden character');
      for(const word of t.match(/[א-ת][א-ת\u0591-\u05C7]*/gu)??[]) check(/[\u05B0-\u05BC\u05C1\u05C2\u05C7]/u.test(word),id,`unpointed word: ${word}`);
    }
    for(const t of [q.speech?.prompt,...speechOptions,q.speech?.hint,q.speech?.explanation]) {
      if(typeof t==='string') check(!/[0-9A-Za-z+−×÷=/%▮]/u.test(t),id,'unspoken numeral or symbol in speech');
    }
    if(typeof q.prompt==='string') {
      const p=canonical(q.prompt);
      check(!prompts.has(p),id,'duplicate normalized prompt');prompts.add(p);
      maxPrompt=Math.max(maxPrompt,q.prompt.length);
      if(q.age<=8) {maxYoungPrompt=Math.max(maxYoungPrompt,q.prompt.length);check(q.prompt.length<=120,id,`young prompt length ${q.prompt.length}>120 (including niqqud)`);}
      else check(q.prompt.length<=240,id,'older prompt length >240');
    }
    counts[q.age]??={total:0,difficulty:{1:0,2:0,3:0},topics:{}};
    const band=counts[q.age];band.total++;band.difficulty[q.difficulty]=(band.difficulty[q.difficulty]??0)+1;
    band.topics[q.topic]??={total:0,difficulty:{1:0,2:0,3:0}};
    band.topics[q.topic].total++;band.topics[q.topic].difficulty[q.difficulty]++;
    for(const kind of ['correct','incorrect']) {
      const target=byId.get(q.followUps?.[kind]);
      check(Boolean(target),id,`missing followUps.${kind}`);
      if(!target)continue;
      check(target.id!==id,id,`self followUps.${kind}`);
      check(target.age===q.age&&target.topic===q.topic&&target.domain===q.domain,id,`followUps.${kind} age/topic/domain`);
      if(kind==='correct') {
        check(q.difficulty===3?target.difficulty===3:target.difficulty>q.difficulty,id,'correct progression');
        if(q.difficulty===3)ceiling.push(id);
      } else check(q.difficulty===1?target.difficulty===1:target.difficulty<q.difficulty,id,'incorrect remediation');
    }
    const entry=expected.get(id);
    check(Boolean(entry),id,'missing calculation provenance');
    if(entry) {
      const result=solve(entry.evidence);
      const numeric=options.map(value);
      check(numeric.every(Number.isFinite),id,'numeric/fraction option format');
      check(numeric.filter(n=>Math.abs(n-result)<1e-9).length===1,id,'exactly one mathematically correct option');
      check(answerOK&&Math.abs(numeric[q.answer]-result)<1e-9,id,'independent answer oracle');
      check(new Set(numeric.map(n=>n.toFixed(9))).size===4,id,'equivalent numeric options');
      check(JSON.stringify(q)===JSON.stringify(entry.question),id,'bank differs from deterministic source');
      check(entry.evidence.misconceptions.filter(Boolean).length===3,id,'three documented misconception rules');
      if(answerOK&&Math.abs(numeric[q.answer]-result)<1e-9)verifiedAnswers++;
      verifiedDistractors+=entry.evidence.misconceptions.filter(Boolean).length;
    }
  }
  for(let age=6;age<=12;age++) {
    const band=counts[age];
    check((band?.total??0)>=150,`age-${age}`,'fewer than 150 questions');
    check(band?.total===180,`age-${age}`,'expected 180 questions');
    for(const topic of TOPICS) {
      check(band?.topics[topic]?.total===18,`age-${age}/${topic}`,'expected 18 questions');
      for(const d of [1,2,3]) check(band?.topics[topic]?.difficulty[d]===6,`age-${age}/${topic}/${d}`,'expected six questions at each difficulty');
    }
  }
  check(positions.every(n=>n===315),'root','answer positions must be balanced');
  return {ok:errors.length===0,total:bank.length,errors,verifiedAnswers,verifiedDistractors,counts,positions,maxYoungPrompt,maxPrompt,ceilingPracticeLinks:ceiling.length};
}

export function checkFiles() {
  const files=[];
  const walk=dir=>{for(const name of readdirSync(dir)){const path=resolve(dir,name),st=statSync(path);if(st.isDirectory())walk(path);else files.push({path:relative(ROOT,path),bytes:st.size});}};
  walk(ROOT);
  const bytes=files.reduce((s,f)=>s+f.bytes,0);
  const repository=fileURLToPath(new URL('../../../../../',import.meta.url));
  const prefix='workout/island/design/learning-math-bank-v1/';
  const diff=execFileSync('git',['diff','--name-status',BASE,'--'],{cwd:repository,encoding:'utf8'}).trim().split('\n').filter(Boolean);
  const outside=diff.filter(line=>!line.startsWith(`A\t${prefix}`));
  const untracked=execFileSync('git',['ls-files','--others','--exclude-standard'],{cwd:repository,encoding:'utf8'}).trim().split('\n').filter(Boolean).filter(p=>!p.startsWith(prefix));
  const errors=[];
  if(files.length>40)errors.push(`file count ${files.length}>40`);
  if(bytes>12_000_000)errors.push(`package bytes ${bytes}>12000000`);
  if(outside.length||untracked.length)errors.push(`changes outside allowed new-file scope: ${[...outside,...untracked].join(', ')}`);
  for(const f of files) {
    if(!/\.(?:md|mjs|html|json|py)$/u.test(f.path))errors.push(`unexpected asset ${f.path}`);
    const content=readFileSync(resolve(ROOT,f.path),'utf8');
    if(/[\u0620-\u06FF\u0750-\u077F\u08A0-\u08FF]/u.test(content))errors.push(`forbidden script in ${f.path}`);
  }
  return {ok:errors.length===0,errors,files:files.length,bytes};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try {
    const path=process.argv[2]?resolve(process.argv[2]):resolve(ROOT,'data/math.json');
    const bytes=readFileSync(path);
    const report=validate(JSON.parse(bytes));
    report.files=checkFiles();
    report.sha256=createHash('sha256').update(bytes).digest('hex');
    report.ok &&=report.files.ok;
    console.log(JSON.stringify(report,null,2));
    process.exitCode=report.ok?0:1;
  } catch(error) {console.error(error.stack);process.exitCode=1;}
}
