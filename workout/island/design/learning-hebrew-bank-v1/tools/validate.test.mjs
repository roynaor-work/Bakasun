import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {validate,DATA,pointingIssues} from './validate.mjs';
import {sampleQuestions} from './preview.mjs';
import {createAdaptiveSelector} from '../../../assets/learning-v2/src/adaptive.mjs';
import {strip} from './lexicon.mjs';
import {futureFor,normalize} from './build.mjs';

const bank=JSON.parse(fs.readFileSync(DATA,'utf8'));
test('the complete bank satisfies all content and package constraints',()=>{
 const result=validate(bank,{packageChecks:true,gitChecks:true});assert.deepEqual(result.errors,[]);assert.equal(result.count,1232);
 for(let age=6;age<=12;age++){assert.equal(result.byAge[age],176);assert.deepEqual(result.byAgeDifficulty[age],{1:66,2:66,3:44});}
});

const mutations=[
 ['duplicate id',b=>{b[1].id=b[0].id;},'duplicate id'],
 ['duplicate prompt',b=>{b[1].prompt=b[0].prompt;},'duplicate prompt'],
 ['duplicate options',b=>{b[0].options[1]=b[0].options[0];},'duplicate options'],
 ['three options',b=>{b[0].options.pop();},'four string options'],
 ['invalid answer',b=>{b[0].answer=4;},'answer index'],
 ['plausible wrong answer',b=>{b[0].answer=(b[0].answer+1)%4;},'answer rule'],
 ['no correct option',b=>{b[0].options[b[0].answer]='תְּשׁוּבָה אַחֶרֶת';},'answer rule'],
 ['unknown follow-up',b=>{b[0].followUps.correct='hebrew-6-9999';},'missing followUp'],
 ['cross-age follow-up',b=>{b[0].followUps.correct=b.find(q=>q.age===7&&q.topic===b[0].topic&&q.difficulty===2).id;},'followUp age or topic'],
 ['cross-topic follow-up',b=>{b[0].followUps.correct=b.find(q=>q.age===6&&q.topic!==b[0].topic&&q.difficulty===2).id;},'followUp age or topic'],
 ['self follow-up',b=>{b[0].followUps.incorrect=b[0].id;},'self followUp'],
 ['no upward progression',b=>{b[0].followUps.correct=b[1].id;},'correct followUp difficulty'],
 ['incorrect response increases difficulty',b=>{b[0].followUps.incorrect=b.find(q=>q.age===6&&q.topic===b[0].topic&&q.difficulty===3).id;},'incorrect followUp difficulty'],
 ['invalid domain',b=>{b[0].domain='math';},'domain'],
 ['unexpected schema field',b=>{b[0].extra=true;},'schema keys'],
 ['missing speech field',b=>{delete b[0].speech.hint;},'speech schema'],
 ['speech digit',b=>{b[0].speech.prompt+=' 7';},'non-Hebrew text'],
 ['speech blank marker',b=>{b[0].speech.prompt+=' ___';},'unspoken symbol'],
 ['unpointed prompt',b=>{b[0].prompt='מה התשובה';},'pointing prompt'],
 ['unpointed hint',b=>{b[0].speech.hint='רמז';},'pointing speech.hint'],
 ['exclamation',b=>{b[0].prompt+='!';},'forbidden character'],
 ['forbidden script',b=>{b[0].prompt+='\u0628';},'forbidden character'],
 ['hidden bidi override',b=>{b[0].prompt+='\u202e';},'forbidden character'],
 ['overlong young prompt',b=>{b[0].prompt='אֵיזוֹ '.repeat(25);},'prompt length'],
 ['insufficient age coverage',b=>{b.splice(0,176);},'at least 150 questions'],
];
for(const[name,mutate,expected]of mutations)test(`rejects ${name}`,()=>{
 const copy=structuredClone(bank);mutate(copy);const result=validate(copy);assert.equal(result.ok,false);assert.ok(result.errors.some(e=>e.includes(expected)),result.errors.slice(0,6).join('\n'));
});

test('empty and malformed top-level input fail',()=>{assert.equal(validate([]).ok,false);assert.equal(validate({}).ok,false);assert.equal(validate(null).ok,false);});
test('pointing coverage detects a missing internal vowel and missing shin dot',()=>{assert.ok(pointingIssues('מַחבֶּרֶת').length);assert.ok(pointingIssues('שָלוֹם').length);assert.deepEqual(pointingIssues('מַחְבֶּרֶת'),[]);});
test('the level-three exception always selects a different same-topic question',()=>{
 const ids=new Map(bank.map(q=>[q.id,q]));for(const q of bank.filter(q=>q.difficulty===3)){const next=ids.get(q.followUps.correct);assert.notEqual(next.id,q.id);assert.equal(next.age,q.age);assert.equal(next.topic,q.topic);assert.equal(next.difficulty,3);}
});
test('the preview contains exactly ten diverse questions for every age',()=>{
 const samples=sampleQuestions(bank);assert.equal(samples.length,70);assert.equal(new Set(samples.map(q=>q.id)).size,70);
 for(let age=6;age<=12;age++){const group=samples.filter(q=>q.age===age);assert.equal(group.length,10);assert.equal(new Set(group.map(q=>q.topic)).size,10);assert.deepEqual([...new Set(group.map(q=>q.difficulty))].sort(),[1,2,3]);}
});
test('gender forms that share consonants remain distinct when pointed',()=>{
 const q=bank.find(q=>q.topic==='agreement'&&q.options.some(s=>strip(s)==='יפה'));
 assert.ok(q);assert.equal(new Set(q.options).size,4);assert.equal(q.options.filter(s=>strip(s)==='יפה').length,2);assert.equal(validate(bank).ok,true);
});
test('subordinate conjunctions attach to the following word',()=>{
 for(const q of bank.filter(q=>q.topic==='connectives'))assert.ok(!/(?:^|\s)ש\s+[א-ת]/u.test(strip(q.prompt)),q.id);
});
test('future person rules produce documented regular, intensive and causative forms',()=>{
 const cases=[
  ['יִשְׁמֹר','she','תִּשְׁמֹר'],['יִשְׁמֹר','we','נִשְׁמֹר'],['יִשְׁמֹר','I','אֶשְׁמֹר'],
  ['יְצַיֵּר','she','תְּצַיֵּר'],['יְצַיֵּר','we','נְצַיֵּר'],['יְצַיֵּר','I','אֲצַיֵּר'],
  ['יַסְבִּיר','she','תַּסְבִּיר'],['יַסְבִּיר','we','נַסְבִּיר'],['יַסְבִּיר','I','אַסְבִּיר'],
 ];
 for(const[future,person,expected]of cases)assert.equal(normalize(futureFor({future},person)),normalize(expected));
 assert.throws(()=>futureFor({future:'יוֹדֵעַ'},'I'),/Undocumented future prefix/);
});

for(let age=6;age<=12;age++)test(`existing adaptive selector accepts age ${age} and survives state restoration`,()=>{
 let seed=age;
 const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32;};
 let selector=createAdaptiveSelector(bank,{age,random});const recent=[];
 for(let i=0;i<240;i++){
  const q=selector.select({domains:['hebrew']});assert.ok(q);assert.equal(q.domain,'hebrew');assert.ok(Math.abs(q.age-age)<=1);assert.ok(!recent.includes(q.id));
  recent.push(q.id);if(recent.length>24)recent.shift();
  assert.equal(selector.record(q,{correct:i%5<3,usedHint:i%11===0,skipped:i%19===0}),true);
  assert.equal(selector.record(q,{correct:true}),false);
  if(i===119)selector=createAdaptiveSelector(bank,{age,state:JSON.parse(JSON.stringify(selector.snapshot())),random});
 }
});
