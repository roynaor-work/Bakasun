import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {buildBank,ROOT,speechParts} from './generate.mjs';
import {validate} from './validate.mjs';
import {present,past,plural,comparative,solve} from './rules.mjs';

const {bank}=buildBank();
test('Final JSON exactly reproduces from authored sources',async()=>{
  assert.deepEqual(JSON.parse(await readFile(new URL('data/english.json',ROOT),'utf8')),bank);
});
test('Complete bank passes semantic, language, length and follow-up checks',()=>{
  const result=validate(bank);
  assert.equal(result.errors.length,0,result.errors.slice(0,8).join('\n'));
  assert.equal(result.total,1260);
  assert.equal(result.lexicalEntries,1008);
  for(let age=6;age<=12;age++) {
    assert.equal(result.counts.age[age],180);
    assert.deepEqual([0,1,2,3].map(n=>bank.filter(q=>q.age===age&&q.answer===n).length),[45,45,45,45]);
  }
});
test('Grammar anchors cover exceptions and pronunciation rather than letter heuristics',()=>{
  for(const [verb,subject,want] of [['play','I','play'],['play','she','plays'],['study','he','studies'],['wash','she','washes'],['have','it','has']]) assert.equal(present(verb,subject),want);
  for(const [verb,want] of [['go','went'],['eat','ate'],['write','wrote'],['carry','carried'],['dance','danced'],['play','played']]) assert.equal(past(verb),want);
  for(const [noun,want] of [['box','boxes'],['baby','babies'],['child','children'],['tooth','teeth'],['mouse','mice'],['goose','geese']]) assert.equal(plural(noun),want);
  for(const [adj,want] of [['big','bigger'],['happy','happier'],['nice','nicer'],['good','better'],['bad','worse']]) assert.equal(comparative(adj),want);
  assert.equal(solve({kind:'articles',vowelSound:true}),'an'); // hour, honest
  assert.equal(solve({kind:'articles',vowelSound:false}),'a'); // useful, uniform
  assert.equal(solve({kind:'articles',definite:true}),'the');
  assert.equal(solve({kind:'present_simple',subject:'she',verb:'teach',negative:true}),'does not');
  assert.equal(solve({kind:'to_be',subject:'I'}),'am');
  assert.equal(solve({kind:'to_be',subject:'they'}),'are');
});
test('Mixed speech changes language, verbalizes a blank, and spells option letters',()=>{
  assert.deepEqual(speechParts('הַשְׁלִימוּ: I ___ six.'),[
    {text:'הַשְׁלִימוּ',lang:'he'},{text:'I blank six',lang:'en-US'},
  ]);
  assert.deepEqual(speechParts('cat',{spell:true}),[{text:'see ay tee',lang:'en-US'}]);
  assert.deepEqual(speechParts('12'),[{text:'twelve',lang:'en-US'}]);
  assert.deepEqual(speechParts('120'),[{text:'one hundred twenty',lang:'en-US'}]);
});

const cases=[
  ['wrong answer',b=>b[0].answer=(b[0].answer+1)%4,'Answer fails'],
  ['answer out of range',b=>b[0].answer=4,'Invalid answer'],
  ['duplicate ID',b=>b[1].id=b[0].id,'Duplicate ID'],
  ['duplicate options',b=>b[0].options[1]=b[0].options[0],'Options must differ'],
  ['duplicate prompt',b=>b[1].prompt=b[0].prompt,'Duplicate prompt'],
  ['missing link',b=>b[0].followUps.correct='english-6-9999','Missing correct'],
  ['self link',b=>b[0].followUps.correct=b[0].id,'another question'],
  ['other age',b=>b[0].followUps.correct=b.find(q=>q.age===7).id,'same age'],
  ['non-harder success',b=>b[0].followUps.correct=b[1].id,'Correct follow-up difficulty'],
  ['non-easier failure',b=>{const q=b.find(q=>q.difficulty===2);q.followUps.incorrect=b.find(p=>p.age===q.age&&p.topic===q.topic&&p.difficulty===3).id},'Incorrect follow-up difficulty'],
  ['too long young prompt',b=>b[0].prompt+=' a'.repeat(70),'age length'],
  ['unknown language',b=>b[0].speech.prompt[0].lang='xx','Invalid speech segment'],
  ['wrong language tag',b=>b[0].speech.prompt.find(p=>p.lang==='en-US').lang='he','language mismatch'],
  ['unspoken symbol',b=>b[0].speech.prompt[0].text+=' ___','unspoken'],
  ['unnumbered speech',b=>b[0].speech.prompt[0].text+=' 12','unspoken'],
  ['missing vowel points',b=>b[0].hint='מילה','lacks vowel points'],
  ['forbidden script',b=>b[0].hint+=String.fromCodePoint(0x0627),'Forbidden script'],
  ['exclamation',b=>b[0].hint+='!','Exclamation'],
  ['renamed field',b=>{b[0].answers=b[0].options;delete b[0].options},'Exact field'],
  ['missing question',b=>b.pop(),'missing'],
];
for(const [name,mutate,expected] of cases) test(`Validator rejects ${name}`,()=>{
  const changed=structuredClone(bank);mutate(changed);
  assert.ok(validate(changed).errors.some(e=>e.includes(expected)),expected);
});
