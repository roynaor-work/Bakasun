import {readFile,readdir,stat} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {buildBank,ROOT,fields,speechParts} from './generate.mjs';
import {lexicon,PER_AGE} from './lexicon.mjs';
import {exercises} from './exercises.mjs';
import {solve,stripPoints} from './rules.mjs';

const normalize=s=>stripPoints(s).toLowerCase().replace(/\s+/g,' ').trim();
const hasArabic=/[\u0600-\u06FF\u0750-\u077F\u0870-\u089F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/u;
const hebrewWords=s=>s.match(/[\u05D0-\u05EA][\u0591-\u05C7\u05D0-\u05EA]*/g)??[];
// Shuruk is vav + dagesh, outside the contiguous vowel-codepoint range.
const hasVowel=w=>/[\u05B0-\u05BB\u05C7]|וּ/.test(w);
export function validate(bank) {
  const errors=[],counts={age:{},topic:{},difficulty:{},ageTopicDifficulty:{}},ids=new Map(),prompts=new Set();
  const fail=(id,message)=>errors.push(`${id}: ${message}`);
  if (!Array.isArray(bank)) return {errors:['Bank must be an array'],counts};
  const {bank:expected,proofs}=buildBank();
  const expectedById=new Map(expected.map(q=>[q.id,q]));
  let ceilingLinks=0;
  for (const [i,q] of bank.entries()) {
    if (!q||typeof q!=='object'||Array.isArray(q)) {fail(i,'Question must be an object');continue;}
    const id=q.id??i;
    if (JSON.stringify(Object.keys(q).sort())!==JSON.stringify([...fields].sort())) fail(id,'Exact field names required');
    if (!/^english-(6|7|8|9|10|11|12)-\d{2,}$/.test(q.id??'')||Number(q.id?.split('-')[1])!==q.age) fail(id,'Invalid ID');
    if (ids.has(q.id)) fail(id,'Duplicate ID');
    ids.set(q.id,q);
    if (q.domain!=='english') fail(id,'Invalid domain');
    if (!Number.isInteger(q.age)||q.age<6||q.age>12) fail(id,'Invalid age');
    if (![1,2,3].includes(q.difficulty)) fail(id,'Invalid difficulty');
    if (typeof q.topic!=='string'||!q.topic) fail(id,'Invalid topic');
    const expectedQuestion=expectedById.get(q.id),proof=proofs.get(q.id);
    for (const key of ['prompt','hint','explanation']) {
      if (typeof q[key]!=='string'||!q[key].trim()) fail(id,`Empty ${key}`);
    }
    if (typeof q.prompt==='string') {
      const norm=normalize(q.prompt);
      if (prompts.has(norm)) fail(id,'Duplicate prompt (including without vowel points)');
      prompts.add(norm);
      if ([...q.prompt].length>(q.age<=8?120:320)) fail(id,'Prompt exceeds age length limit');
    }
    const goodOptions=Array.isArray(q.options)&&q.options.length===4&&q.options.every(o=>typeof o==='string'&&o.trim());
    if (!goodOptions) fail(id,'Exactly four nonempty options required');
    else if (new Set(q.options.map(normalize)).size!==4) fail(id,'Options must differ beyond vowel points and case');
    if (!Number.isInteger(q.answer)||q.answer<0||q.answer>3) fail(id,'Invalid answer index');
    if (!expectedQuestion||!proof) fail(id,'No documented source certificate');
    else {
      // Certify each option against its source pair or documented grammar/fact rule.
      const expectedAnswer=proof.word?proof.word[proof.direction]:solve(proof.rule);
      if (!goodOptions||q.options.filter(o=>o===expectedAnswer).length!==1||q.options[q.answer]!==expectedAnswer) fail(id,'Answer fails documented rule');
      for (const key of ['age','topic','difficulty','prompt','hint','explanation']) {
        if (q[key]!==expectedQuestion[key]) fail(id,`${key} differs from authored certificate`);
      }
      if (goodOptions&&[...q.options].sort().join('\0')!==[...expectedQuestion.options].sort().join('\0')) fail(id,'Uncertified distractors');
      if (proof.rule?.kind==='reading') {
        const count=proof.rule.passage.match(/[.!?](?:\s|$)/g)?.length??0;
        if (count<2||count>4||!q.prompt.includes(proof.rule.passage)) fail(id,'Reading passage must contain two to four sentences in prompt');
      }
    }
    const display=[q.prompt,q.hint,q.explanation,...(goodOptions?q.options:[])].filter(x=>typeof x==='string');
    for (const value of display) {
      if (hasArabic.test(value)) fail(id,'Forbidden script');
      if (value.includes('!')) fail(id,'Exclamation mark');
      if (hebrewWords(value).some(w=>!hasVowel(w))) fail(id,'Hebrew word lacks vowel points');
    }
    const speech=q.speech;
    if (!speech||JSON.stringify(Object.keys(speech).sort())!==JSON.stringify(['prompt','options','hint','explanation'].sort())) fail(id,'Invalid speech fields');
    else {
      const checkParts=(parts,displayValue,spell=false)=>{
        if (!Array.isArray(parts)||!parts.length) {fail(id,'Speech must be a nonempty segment array');return;}
        for (const part of parts) {
          if (!part||JSON.stringify(Object.keys(part).sort())!==JSON.stringify(['lang','text'])||!['he','en-US'].includes(part.lang)||typeof part.text!=='string'||!part.text.trim()) {fail(id,'Invalid speech segment');continue;}
          if (hasArabic.test(part.text)||/[0-9_!?=:;(){}\[\]\/]/.test(part.text)) fail(id,'Speech contains unspoken number or symbol');
          if (part.lang==='he'&&/[A-Za-z]/.test(part.text)||part.lang==='en-US'&&/[\u05D0-\u05EA]/.test(part.text)) fail(id,'Speech language mismatch');
          if (hebrewWords(part.text).some(w=>!hasVowel(w))) fail(id,'Speech Hebrew lacks vowel points');
        }
        if (typeof displayValue==='string'&&JSON.stringify(parts)!==JSON.stringify(speechParts(displayValue,{spell}))) fail(id,'Speech does not match displayed content');
      };
      for (const key of ['prompt','hint','explanation']) checkParts(speech[key],q[key]);
      if (!Array.isArray(speech.options)||speech.options.length!==4) fail(id,'Speech needs four option arrays');
      else speech.options.forEach((parts,n)=>checkParts(parts,q.options?.[n],proof?.spell));
    }
    counts.age[q.age]=(counts.age[q.age]??0)+1;
    counts.topic[q.topic]=(counts.topic[q.topic]??0)+1;
    counts.difficulty[q.difficulty]=(counts.difficulty[q.difficulty]??0)+1;
    const key=`${q.age}/${q.topic}/${q.difficulty}`;
    counts.ageTopicDifficulty[key]=(counts.ageTopicDifficulty[key]??0)+1;
  }
  for (const q of bank.filter(q=>q&&typeof q==='object')) {
    if (!q.followUps||JSON.stringify(Object.keys(q.followUps).sort())!==JSON.stringify(['correct','incorrect'])) {fail(q.id,'Invalid followUps');continue;}
    for (const outcome of ['correct','incorrect']) {
      const target=ids.get(q.followUps[outcome]);
      if (!target) {fail(q.id,`Missing ${outcome} follow-up`);continue;}
      if (target.id===q.id||target.age!==q.age||target.topic!==q.topic||target.domain!==q.domain) fail(q.id,'Follow-up must be another question in the same age, topic and domain');
      if (outcome==='correct') {
        if (q.difficulty<3&&target.difficulty<=q.difficulty||q.difficulty===3&&target.difficulty!==3) fail(q.id,'Correct follow-up difficulty');
        if (q.difficulty===3) ceilingLinks++;
      } else if (q.difficulty>1&&target.difficulty>=q.difficulty||q.difficulty===1&&target.difficulty!==1) fail(q.id,'Incorrect follow-up difficulty');
    }
  }
  for (let age=6;age<=12;age++) {
    if ((counts.age[age]??0)<150) fail(age,'At least 150 questions required');
    for (const topic of Object.keys(counts.topic)) for (let d=1;d<=3;d++) {
      if (!counts.ageTopicDifficulty[`${age}/${topic}/${d}`]) fail(age,`Missing ${topic} difficulty ${d}`);
    }
  }
  if (bank.length<1200) fail('bank','At least 1200 questions required');
  if (bank.length!==expected.length) fail('bank','Question missing or unexpected extra question');
  for (const q of expected) if (!ids.has(q.id)) fail(q.id,'Authored question missing');
  if (lexicon.length!==1008||new Set(lexicon.map(w=>w.en)).size!==1008) fail('lexicon','Expected 1008 distinct English lexical entries');
  for (const [topic,perAge] of Object.entries(PER_AGE)) for (let age=6;age<=12;age++) {
    if (lexicon.filter(w=>w.topic===topic&&w.age===age).length!==perAge) fail('lexicon','Topic/age count mismatch');
  }
  return {errors,counts,total:bank.length,lexicalEntries:lexicon.length,ceilingLinks,
    skills:Object.fromEntries(Object.entries(Object.groupBy([...proofs.values()],p=>p.skill)).map(([skill,rows])=>[skill,rows.length])),
    maxPromptByAge:Object.fromEntries(Array.from({length:7},(_,i)=>i+6).map(age=>[age,Math.max(0,...bank.filter(q=>q?.age===age).map(q=>[...(q.prompt??'')].length))]))};
}
async function inventory(dir) {
  const files=[];
  for (const e of await readdir(dir,{withFileTypes:true})) {
    const path=new URL(e.name+(e.isDirectory()?'/':''),dir);
    if (e.isDirectory()) files.push(...await inventory(path));
    else files.push({path:fileURLToPath(path),bytes:(await stat(path)).size});
  }
  return files;
}
if (process.argv[1]===fileURLToPath(import.meta.url)) {
  const target=process.argv[2]?new URL(process.argv[2],`file://${process.cwd()}/`):new URL('data/english.json',ROOT);
  const result=validate(JSON.parse(await readFile(target,'utf8')));
  const files=await inventory(ROOT),bytes=files.reduce((n,f)=>n+f.bytes,0);
  if (files.length>40||bytes>12_000_000) result.errors.push('Package exceeds 40 files or 12 MB');
  result.package={files:files.length,bytes};
  result.exerciseSources=exercises.length;
  console.log(JSON.stringify(result,null,2));
  process.exitCode=result.errors.length?1:0;
}
