import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from './generate.mjs';
import {validate,solve} from './validate.mjs';
import {words,R,N,equation} from './language.mjs';
import {createAdaptiveSelector} from '../../../assets/learning-v2/src/adaptive.mjs';
const bank=build().map(e=>e.question);
test('entire bank satisfies independent oracle and quality gates',()=>assert.deepEqual(validate(bank).errors,[]));
const mutations=[
  ['wrong answer',q=>{q.answer=(q.answer+1)%4;}],
  ['duplicate options',q=>{q.options[1]=q.options[0];}],
  ['dangling follow-up',q=>{q.followUps.correct='math-6-9999';}],
  ['wrong age follow-up',q=>{q.followUps.correct='math-7-02';}],
  ['unpointed speech',q=>{q.speech.hint='בדיקה';}],
  ['digits in speech',q=>{q.speech.prompt+=' 12';}],
  ['oversized prompt',q=>{q.prompt+=' '.repeat(130);}],
  ['unexpected field',q=>{q.extra=true;}],
  ['malformed speech options',q=>{q.speech.options={};}],
  ['non-string id',q=>{q.id=7;}],
  ['illegal answer index',q=>{q.answer=4;}],
  ['forbidden punctuation',q=>{q.prompt+=String.fromCodePoint(33);}],
  ['forbidden script',q=>{q.prompt+=String.fromCodePoint(0x628);}],
  ['floating-point artifacts',q=>{q.explanation='4.119999999999999 − 0.02 = 4.1.';}],
];
for(const [name,mutate] of mutations) test(`reject ${name}`,()=>{
  const changed=structuredClone(bank);mutate(changed[0]);assert.equal(validate(changed).ok,false);
});
test('reject duplicate ids and normalized prompts',()=>{
  const changed=structuredClone(bank);changed[1]=structuredClone(changed[0]);
  const errors=validate(changed).errors.join('\n');assert.match(errors,/duplicate id/u);assert.match(errors,/duplicate normalized prompt/u);
});
test('reject equivalent fraction distractor',()=>{
  const changed=structuredClone(bank),q=changed.find(q=>q.options[q.answer].includes('/'));
  const [n,d]=q.options[q.answer].split('/').map(Number);q.options[(q.answer+1)%4]=`${2*n}/${2*d}`;
  assert.match(validate(changed).errors.join('\n'),/exactly one mathematically correct/u);
});
test('independent oracle uses multiplication precedence and correct units',()=>{
  assert.equal(solve({rule:'multiply-first',args:[7,3,4]}),19);
  assert.equal(solve({rule:'percent-of',args:[240,25]}),60);
  assert.equal(solve({rule:'fraction-add',args:[1,2,8]}),3/8);
  assert.equal(solve({rule:'box-volume',args:[3,4,5]}),60);
});
test('number vocabulary: zero, teen gender, hundreds, thousands and decimals',()=>{
  assert.equal(words(0),'אֶפֶס');assert.equal(words(12,'m'),'שְׁנֵים עָשָׂר');
  assert.equal(words(12),'שְׁתֵּים עֶשְׂרֵה');assert.equal(words(2000),'אַלְפַּיִם');
  assert.match(words(321),/מֵאוֹת/u);assert.equal(words(0.25),'אֶפֶס נְקֻדָּה שְׁתַּיִם חָמֵשׁ');
});
test('spoken counts agree with masculine nouns and use the construct form of two',()=>{
  assert.equal(R`${N(2)} כַּדּוּרִים`.speech,'שְׁנֵי כַּדּוּרִים');
  assert.equal(R`${N(3)} כַּדּוּרִים`.speech,'שְׁלוֹשָׁה כַּדּוּרִים');
  assert.equal(R`${N(2)} קֻבִּיּוֹת`.speech,'שְׁתֵּי קֻבִּיּוֹת');
});
test('decimal equations retain meaningful digits without binary rounding tails',()=>{
  assert.equal(equation(4.1+0.02,'−',0.02,4.1).display,'4.12 − 0.02 = 4.1.');
  assert.equal(equation(0.1,'+',0.2,0.1+0.2).display,'0.1 + 0.2 = 0.3.');
});
test('existing adaptive selector consumes the unmodified schema for every age',()=>{
  for(let age=6;age<=12;age++) {
    let seed=age;
    const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
    const selector=createAdaptiveSelector(bank,{age,random});
    for(let i=0;i<300;i++) {
      const recent=selector.snapshot().recent;
      const q=selector.select({domains:['math']});
      assert.ok(q);assert.ok(Math.abs(q.age-age)<=1);assert.ok(!recent.includes(q.id));
      assert.equal(selector.record(q,{correct:i%4!==0,usedHint:i%11===0}),true);
      assert.equal(selector.record(q,{correct:true}),false);
    }
    const state=selector.snapshot();
    const resumed=createAdaptiveSelector(bank,{age,state,random});
    assert.deepEqual(resumed.snapshot(),state);
  }
});
