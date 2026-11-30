import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {BASE,TOPICS,specifications,acceptable,normalize,spoken,spellSpeech,bare} from './build.mjs';

export const ROOT=fileURLToPath(new URL('../',import.meta.url));
export const DATA=path.join(ROOT,'data/hebrew.json');
const prefix='workout/island/design/learning-hebrew-bank-v1/';
const repo=fileURLToPath(new URL('../../../../../',import.meta.url));
const keys=['id','domain','topic','age','difficulty','prompt','options','answer','hint','explanation','speech','followUps'];
const registry=new Map(specifications().map((s,i)=>[`hebrew-${s.age}-${String(i%176+1).padStart(3,'0')}`,s]));
const sameKeys=(o,ks)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join('|')===[...ks].sort().join('|');
const vowel=/[\u05b0-\u05bb\u05c7]/u;
const words=s=>s.match(/[א-ת][א-ת\u0591-\u05c7]*/gu)??[];
const forbidden=/[!\u061c\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff\ufb50-\ufdff\ufe70-\ufeff\u202a-\u202e\u2066-\u2069]/u;
const speechChars=/[^א-ת\u05b0-\u05bc\u05c1\u05c2\u05c7\s.,?]/u;

// Coverage checks detect missing pointing; they cannot certify linguistic correctness.
export function pointingIssues(s){
 const issues=[];
 for(const word of words(s)){
  if(!vowel.test(word)&&!word.includes('וּ'))issues.push(word);
  const clusters=word.normalize('NFD').match(/[א-ת][\u0591-\u05c7]*/g)??[];
  for(let i=0;i<clusters.length;i++){
   const c=clusters[i],l=c[0],next=clusters[i+1];
   if(l==='ש'&&!/[\u05c1\u05c2]/.test(c))issues.push(`${word}: shin dot`);
   if(i<clusters.length-1&&!/[אהוי]/.test(l)&&!vowel.test(c)&&!next?.includes('ֹ')&&!next?.includes('וּ'))issues.push(`${word}: internal vowel`);
  }
 }
 return [...new Set(issues)];
}

export function validate(bank,{packageChecks=false,gitChecks=false}={}){
 const errors=[], byAge={},byTopic={},byDifficulty={},byAgeTopic={},byAgeDifficulty={},maxPrompt={},answerPositions=[0,0,0,0];
 const fail=(id,msg)=>errors.push(`${id}: ${msg}`);
 if(!Array.isArray(bank))return {ok:false,errors:['bank: expected an array']};
 const ids=new Map(),prompts=new Set(),barePrompts=new Set();
 for(const q of bank){
  if(!q||typeof q!=='object'){fail('bank','invalid question');continue;}
  const id=q.id??'missing-id';
  if(!sameKeys(q,keys))fail(id,'schema keys');
  if(typeof id!=='string'||!/^hebrew-(?:[6-9]|1[0-2])-\d{2,}$/.test(id))fail(id,'id format');
  if(ids.has(id))fail(id,'duplicate id');ids.set(id,q);
  if(q.domain!=='hebrew')fail(id,'domain');
  if(!Number.isInteger(q.age)||q.age<6||q.age>12)fail(id,'age');
  if(!TOPICS.includes(q.topic))fail(id,'topic');
  if(!Number.isInteger(q.difficulty)||q.difficulty<1||q.difficulty>3)fail(id,'difficulty');
  byAge[q.age]=(byAge[q.age]??0)+1;byTopic[q.topic]=(byTopic[q.topic]??0)+1;byDifficulty[q.difficulty]=(byDifficulty[q.difficulty]??0)+1;
  byAgeTopic[q.age]??={};byAgeTopic[q.age][q.topic]=(byAgeTopic[q.age][q.topic]??0)+1;
  byAgeDifficulty[q.age]??={};byAgeDifficulty[q.age][q.difficulty]=(byAgeDifficulty[q.age][q.difficulty]??0)+1;
  if(!Array.isArray(q.options)||q.options.length!==4||q.options.some(x=>typeof x!=='string'||!x.trim())){fail(id,'four string options required');continue;}
  if(new Set(q.options.map(normalize)).size!==4)fail(id,'duplicate options');
  if(q.topic!=='niqqud'&&new Set(q.options.map(bare)).size!==4)fail(id,'options differ only in pointing');
  if(!Number.isInteger(q.answer)||q.answer<0||q.answer>3)fail(id,'answer index');else answerPositions[q.answer]++;
  if(!sameKeys(q.speech,['prompt','options','hint','explanation'])||!Array.isArray(q.speech?.options)||q.speech.options.length!==4){fail(id,'speech schema');continue;}
  const strings=[['prompt',q.prompt],['hint',q.hint],['explanation',q.explanation],...q.options.map((s,i)=>[`options.${i}`,s]),['speech.prompt',q.speech.prompt],['speech.hint',q.speech.hint],['speech.explanation',q.speech.explanation],...q.speech.options.map((s,i)=>[`speech.options.${i}`,s])];
  for(const [field,value]of strings){
   if(typeof value!=='string'||!value.trim()){fail(id,`empty ${field}`);continue;}
   if(value!==normalize(value))fail(id,`noncanonical text ${field}`);
   if(forbidden.test(value))fail(id,`forbidden character ${field}`);
   if(/[A-Za-z0-9]/.test(value))fail(id,`non-Hebrew text ${field}`);
   if(!(q.topic==='spelling'&&field.startsWith('options.'))){const issues=pointingIssues(value);if(issues.length)fail(id,`pointing ${field}: ${issues.join(', ')}`);}
   if(field.startsWith('speech.')&&speechChars.test(value))fail(id,`unspoken symbol ${field}`);
  }
  if(typeof q.prompt!=='string')continue;
  const canonical=normalize(q.prompt),unpointed=bare(q.prompt).replace(/[״".,?:_]/g,'').replace(/\s+/g,' ').trim();
  if(prompts.has(canonical)||barePrompts.has(unpointed))fail(id,'duplicate prompt');prompts.add(canonical);barePrompts.add(unpointed);
  const length=[...q.prompt].length;maxPrompt[q.age]=Math.max(maxPrompt[q.age]??0,length);
  const limit=q.age<=8?120:({9:360,10:480,11:700,12:950}[q.age]??0);
  if(length>limit)fail(id,`prompt length ${length} exceeds ${limit}`);
  for(const field of ['prompt','hint','explanation'])if(q.speech[field]!==spoken(q[field]))fail(id,`speech mapping ${field}`);
  q.options.forEach((s,i)=>{if(q.speech.options[i]!==normalize(q.topic==='spelling'?spellSpeech(s):spoken(s)))fail(id,`speech option mapping ${i}`);});
  const spec=registry.get(id);
  if(!spec)fail(id,'missing documented answer rule');
  else{
   if(spec.age!==q.age||spec.topic!==q.topic||spec.difficulty!==q.difficulty)fail(id,'source classification');
   if(q.prompt!==spec.prompt)fail(id,'prompt differs from approved source');
   try{const accepted=acceptable(q,spec.proof);if(accepted.length!==1||accepted[0]!==q.answer)fail(id,'answer rule: expected exactly one accepted option');}catch(e){fail(id,`answer rule: ${e.message}`);}
   if(q.topic==='reading'){
    const passage=q.prompt.slice(0,q.prompt.length-spec.prompt.slice(spec.prompt.lastIndexOf('. ')+2).length);
    const sentences=(passage.match(/\./g)??[]).length;
    if(sentences<2||sentences>5)fail(id,'reading passage must have two to five sentences');
   }
  }
 }
 for(const q of bank){
  if(!q||!sameKeys(q.followUps,['correct','incorrect'])){fail(q?.id??'bank','followUps schema');continue;}
  for(const branch of ['correct','incorrect']){
   const target=ids.get(q.followUps[branch]);
   if(!target){fail(q.id,`missing followUp ${branch}`);continue;}
   if(target.id===q.id)fail(q.id,'self followUp');
   if(target.age!==q.age||target.topic!==q.topic)fail(q.id,'followUp age or topic');
   if(branch==='correct'&&(q.difficulty<3?target.difficulty<=q.difficulty:target.difficulty!==3))fail(q.id,'correct followUp difficulty');
   if(branch==='incorrect'&&target.difficulty>q.difficulty)fail(q.id,'incorrect followUp difficulty');
  }
 }
 if(bank.length<1200)fail('bank','at least 1200 questions required');
 for(let age=6;age<=12;age++){
  if((byAge[age]??0)<150)fail(`age-${age}`,'at least 150 questions required');
  for(const topic of TOPICS)if((byAgeTopic[age]?.[topic]??0)<8)fail(`age-${age}`,`topic coverage ${topic}`);
  for(let d=1;d<=3;d++)if(!(byAgeDifficulty[age]?.[d]>0))fail(`age-${age}`,`difficulty coverage ${d}`);
 }
 let files=0,bytes=0;
 if(packageChecks){
  function walk(dir){for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
   const name=path.join(dir,entry.name);if(entry.isSymbolicLink()){fail(name,'symlink');continue;}
   if(entry.isDirectory())walk(name);else{files++;bytes+=fs.statSync(name).size;if(!/\.(?:mjs|md|html|json)$/.test(name))fail(name,'unexpected asset type');}
  }}walk(ROOT);
  if(files>40)fail('package',`file cap ${files}`);if(bytes>12_000_000)fail('package',`size cap ${bytes}`);
 }
 if(gitChecks){
  try{
   execFileSync('git',['merge-base','--is-ancestor',BASE,'HEAD'],{cwd:repo});
   const changed=execFileSync('git',['diff','--name-status',BASE,'--'],{cwd:repo,encoding:'utf8'}).trim().split('\n').filter(Boolean);
   for(const line of changed){const [status,name]=line.split('\t');if(status!=='A'||!name.startsWith(prefix))fail('git',`only new scoped files permitted: ${line}`);}
   const untracked=execFileSync('git',['ls-files','--others','--exclude-standard'],{cwd:repo,encoding:'utf8'}).trim().split('\n').filter(Boolean);
   for(const name of untracked)if(!name.startsWith(prefix))fail('git',`untracked file outside scope: ${name}`);
  }catch(e){fail('git',e.message);}
 }
 return {ok:errors.length===0,count:bank.length,errors,byAge,byTopic,byDifficulty,byAgeTopic,byAgeDifficulty,maxPrompt,answerPositions,...(packageChecks?{files,bytes}:{})};
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  const result=validate(JSON.parse(fs.readFileSync(process.argv.find(x=>x.endsWith('.json'))??DATA,'utf8')),{packageChecks:true,gitChecks:!process.argv.includes('--no-git')});
  console.log(JSON.stringify(result,null,2));process.exitCode=result.ok?0:1;
 }catch(error){console.error(error.message);process.exitCode=1;}
}
