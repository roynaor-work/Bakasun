import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {forRuntime} from '../../../assets/learning-v3/src/bank.mjs';
import {createQuestion} from '../../../learning/questions.mjs';
import {createLearningVoice} from '../../../learning/voice.mjs';
import {localHebrewVoices} from '../../../kid-ux.mjs';
import {feedbackVoice, roundVoice} from '../../../learning/spoken-copy.mjs';

const letters=/[א-ת]/u;
const vowel=/[\u05b0-\u05bb\u05c7]|וּ/u;
const unassigned=/\b(?:undefined|null)\b/u;
const vowelsMissing=text=>letters.test(text)&&!vowel.test(text);
let state=28;
const rng=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/0x100000000);
const templates=new Set();
const examples=new Map();
const totals={questions:0,fields:0,hebrewFields:0,hebrewFieldsWithoutVowel:0,undefinedFields:0};
for(const station of ['language','math','animals','puzzles']) {
  for(let level=1;level<=7;level++) {
    for(let index=0;index<24;index++) {
      const q=createQuestion(station,level,{index,rng});
      totals.questions++;
      templates.add(q.template);
      for(const [field,value] of Object.entries({
        voice:q.voice,hintVoice:q.hintVoice,answerVoice:q.answerVoice,
        wrongVoice:feedbackVoice(q,{correct:false,resolved:true}),
      })) {
        totals.fields++;
        assert.equal(typeof value,'string');
        if(unassigned.test(value))totals.undefinedFields++;
        if(letters.test(value))totals.hebrewFields++;
        if(vowelsMissing(value)){
          totals.hebrewFieldsWithoutVowel++;
          examples.set(station+'/'+q.template+'/'+field,value);
        }
      }
    }
  }
}

const local={lang:'he-IL',localService:true};
const remote={lang:'he-IL',localService:false};
const english={lang:'en-US',localService:true};
const calls=[];
class Utterance { constructor(text){this.text=text;} }
const make=voices=>({
  getVoices:()=>voices,
  cancel(){},
  speak(utterance){calls.push(utterance);},
});
const remoteOnly=createLearningVoice({synthesis:make([remote,english]),Utterance,legacyVoices:false});
assert.equal(remoteOnly.speak('שָׁלוֹם'),false);
assert.deepEqual(localHebrewVoices(make([remote,english,local]),'?hebrewCopy=v1'),[local]);
const device=createLearningVoice({synthesis:make([remote,english,local]),Utterance,legacyVoices:false});
assert.equal(device.speak(roundVoice({money:21,stars:2})),true);
assert.equal(calls.length,1);
assert.equal(calls[0].voice,local);
assert.equal(calls[0].lang,'he-IL');
assert.equal(totals.undefinedFields,0);
remoteOnly.dispose();
device.dispose();
const [example]=JSON.parse(readFileSync(new URL('../../../assets/learning-v3/data/english.json',import.meta.url)));
const rawPrompt=example.speech.prompt;
const runtimePrompt=forRuntime(example).speech.prompt;
assert.deepEqual(rawPrompt.map(part=>part.lang),['he','en-US']);
assert.equal(runtimePrompt,rawPrompt.map(part=>part.text).join(' '));
const bilingual={question:example.id,rawPrompt,runtimePrompt};
console.log(JSON.stringify({totals,templates:[...templates].sort(),examples:Object.fromEntries(examples),localOnly:true,bilingual},null,2));
