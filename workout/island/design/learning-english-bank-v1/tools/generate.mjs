import {mkdir, writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {lexicon, TOPIC_LABELS} from './lexicon.mjs';
import {exercises} from './exercises.mjs';
import {misspellings, solve, stripPoints} from './rules.mjs';

export const BASE_COMMIT='6806a715a5507a62b6e07193e89c91b2519187be';
export const ROOT=new URL('../',import.meta.url);
export const LABELS={...TOPIC_LABELS,grammar:'דִּקְדּוּק'};
// Topic is a curriculum subject, skill is internal provenance, not a new JSON field.
const topicForSkill={spelling:'food',sentence:'school',opposites:'colors',reading:'nature',phrases:'school'};
const fields=['id','domain','topic','age','difficulty','prompt','options','hint','explanation','answer','speech','followUps'];
export {fields};
const letterNames='ay bee see dee ee ef jee aitch eye jay kay el em en oh pee cue ar ess tee you vee double-you ex why zee'.split(' ');
const digitNames=['zero','one','two','three','four','five','six','seven','eight','nine'];
const teens=['ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen'];
const tens=['','','twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety'];
function numberWords(value) {
  const n=Number(value);
  if(!Number.isSafeInteger(n)||n<0||n>999999) throw new Error('Author this number in words: '+value);
  if(n<10)return digitNames[n];
  if(n<20)return teens[n-10];
  if(n<100)return tens[Math.floor(n/10)]+(n%10?' '+numberWords(n%10):'');
  if(n<1000)return digitNames[Math.floor(n/100)]+' hundred'+(n%100?' '+numberWords(n%100):'');
  return numberWords(Math.floor(n/1000))+' thousand'+(n%1000?' '+numberWords(n%1000):'');
}
export function speechParts(value,{spell=false}={}) {
  if (spell) return [{text:[...value.toLowerCase()].map(c=>c===' '?'space':letterNames[c.charCodeAt(0)-97]?.replace('-',' ')??c).join(' '),lang:'en-US'}];
  const tokens=value.match(/___|[0-9]+|[A-Za-z]+(?:['’-][A-Za-z]+)*|[\u05D0-\u05EA][\u0591-\u05C7\u05D0-\u05EA]*/g)??[];
  const parts=[];
  for (let token of tokens) {
    const lang=/[\u05D0-\u05EA]/.test(token)?'he':'en-US';
    if (token==='___') token='blank';
    if (/^[0-9]+$/.test(token)) token=numberWords(token);
    const last=parts.at(-1);
    if (last?.lang===lang) last.text+=' '+token;
    else parts.push({text:token,lang});
  }
  return parts;
}
export function buildBank() {
  const bank=[],proofs=new Map();
  const put=(age,topic,difficulty,prompt,correct,distractors,hint,explanation,proof,spell=false)=>{
    const n=bank.filter(q=>q.age===age).length;
    const options=[correct,...distractors];
    if (options.length!==4 || new Set(options.map(stripPoints)).size!==4) throw new Error('Invalid authored options: '+prompt);
    // Balanced without randomness: each answer position appears 45 times per age.
    const answer=n%4;
    options.unshift(...options.splice(4-answer,answer));
    const q={id:`english-${age}-${String(n+1).padStart(2,'0')}`,domain:'english',topic,age,difficulty,
      prompt,options,hint,explanation,answer,speech:{prompt:speechParts(prompt),options:options.map(o=>speechParts(o,{spell})),
        hint:speechParts(hint),explanation:speechParts(explanation)},followUps:{correct:'',incorrect:''}};
    bank.push(q);proofs.set(q.id,{...proof,expected:correct,spell});
  };
  for (let age=6;age<=12;age++) {
    const ageWords=lexicon.filter(w=>w.age===age);
    const topics=[...new Set(ageWords.map(w=>w.topic))];
    for (const topic of topics) {
      const words=ageWords.filter(w=>w.topic===topic);
      for (let i=0;i<words.length;i++) {
        const word=words[i],difficulty=Math.min(3,1+Math.floor(i*3/words.length));
        const forward=difficulty===1;
        const spell=difficulty===3;
        const correct=forward?word.he:word.en;
        const distractors=spell?misspellings(word.en):[1,2,3].map(k=>words[(i+k)%words.length][forward?'he':'en']);
        const prompt=spell?`אֵיזֶה אִיּוּת מַתְאִים לְ־${word.he}?`:
          forward?`בְּנוֹשֵׂא ${LABELS[topic]}, מָה פֵּרוּשׁ ${word.en}?`:
            `בְּנוֹשֵׂא ${LABELS[topic]}, אֵיךְ אוֹמְרִים ${word.he} בְּאַנְגְּלִית?`;
        put(age,topic,difficulty,prompt,correct,distractors,
          spell?'בִּדְקוּ אֶת כָּל הָאוֹתִיּוֹת וְאֶת הַסֵּדֶר שֶׁלָּהֶן.':`חִשְׁבוּ עַל מִלָּה בְּנוֹשֵׂא ${LABELS[topic]}.`,
          `בְּנוֹשֵׂא ${LABELS[topic]}, פֵּרוּשׁ הַמִּלָּה ${word.en} הוּא ${word.he}.`,
          {skill:spell?'vocabulary_spelling':forward?'english_to_hebrew':'hebrew_to_english',word,direction:forward?'he':'en'},spell);
      }
    }
    for (const source of exercises.filter(e=>e.age===age)) {
      const correct=solve(source.rule);
      put(age,topicForSkill[source.topic]??'grammar',source.difficulty,source.prompt,correct,
        source.choices.filter(c=>c!==correct),source.hint,source.explanation,
        {skill:source.topic,rule:source.rule,source},source.topic==='spelling');
    }
  }
  for (const q of bank) {
    const peers=bank.filter(p=>p.age===q.age&&p.topic===q.topic&&p.id!==q.id);
    const matchingSkill=p=>proofs.get(p.id).skill===proofs.get(q.id).skill;
    const order=(a,b)=>Number(matchingSkill(b))-Number(matchingSkill(a))||a.id.localeCompare(b.id,'en',{numeric:true});
    const harder=peers.filter(p=>p.difficulty>q.difficulty).sort((a,b)=>a.difficulty-b.difficulty||order(a,b));
    const ceiling=peers.filter(p=>p.difficulty===3).sort(order);
    const lower=peers.filter(p=>p.difficulty<q.difficulty).sort((a,b)=>b.difficulty-a.difficulty||order(a,b));
    const review=peers.filter(p=>p.difficulty===q.difficulty).sort(order);
    q.followUps.correct=(harder[0]??ceiling[0]).id;
    q.followUps.incorrect=(lower[0]??review[0]).id;
  }
  return {bank,proofs};
}
export function samples(bank,proofs) {
  return Array.from({length:7},(_,i)=>i+6).flatMap(age=>{
    const own=bank.filter(q=>q.age===age);
    const pick=(skill,difficulty)=>own.find(q=>proofs.get(q.id).skill===skill&&q.difficulty===difficulty);
    return [pick('english_to_hebrew',1),pick('hebrew_to_english',2),pick('vocabulary_spelling',3),
      pick('spelling',2),pick('to_be',1),pick('present_simple',2),pick('past_simple',3),
      pick('prepositions',2),pick('phrases',3),pick('reading',3)];
  });
}
const escape=s=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const mixed=s=>s.split(/([A-Za-z0-9_][A-Za-z0-9_\s.,?!'’:-]*)/g).map(t=>/[A-Za-z]/.test(t)?`<bdi dir="ltr" lang="en-US">${escape(t)}</bdi>`:escape(t)).join('');
export function sampleHTML(bank,proofs) {
  const selected=samples(bank,proofs);
  return `<!doctype html>
<html lang="he" dir="rtl">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>מַאֲגַר אַנְגְּלִית · תְּצוּגַת שְׁאֵלוֹת</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f4f6fb;color:#15233e;font-family:system-ui,sans-serif;line-height:1.8}header,main{max-width:900px;margin:auto;padding:24px}header{padding-bottom:0}h1{font-size:clamp(1.6rem,5vw,2.4rem);line-height:1.4}h2{font-size:1.25rem}p{margin:.6rem 0}.note{color:#445575}.toolbar{display:flex;align-items:center;gap:14px;flex-wrap:wrap;margin:24px 0}select,button{font:inherit;border:1px solid #8996af;border-radius:12px;padding:10px 16px;background:white;color:inherit;min-height:48px}select{min-width:120px}button{cursor:pointer;text-align:start}button:hover:not(:disabled){background:#edf3ff}button:focus-visible,select:focus-visible,summary:focus-visible{outline:3px solid #274fd4;outline-offset:4px}article{background:white;border:1px solid #d4dceb;border-radius:20px;padding:24px;margin:0 0 22px;box-shadow:0 5px 20px #15233e08}.meta{font-size:.9rem;color:#445575}.options{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:20px 0}bdi[dir=ltr]{direction:ltr;unicode-bidi:isolate;display:inline}button[aria-pressed=true]{border-width:2px}button.correct{background:#e4f5eb;border-color:#247343;color:#154e2b}button.wrong{background:#fff0ec;border-color:#a4472e;color:#802f1a}button:disabled{cursor:default;opacity:1}details{margin-top:14px}summary{cursor:pointer;width:fit-content;padding:5px}.feedback{border-inline-start:4px solid #3861cc;padding-inline-start:14px;margin-top:16px}.feedback:empty{display:none}[hidden]{display:none!important}footer{margin:30px 0;color:#445575}@media(max-width:480px){header,main{padding:16px}article{padding:18px}.options{grid-template-columns:1fr}}
</style>
<header><p class="meta">לוֹמְדִים בְּקֶצֶב שֶׁלָּנוּ</p><h1>מַאֲגַר שְׁאֵלוֹת בְּאַנְגְּלִית</h1>
<p>עֶשֶׂר שְׁאֵלוֹת לְכָל גִּיל. בַּחֲרוּ תְּשׁוּבָה וּקְרְאוּ אֶת הַהֶסְבֵּר.</p>
<p class="note">הַתְּצוּגָה פּוֹעֶלֶת לְלֹא חִבּוּר לָרֶשֶׁת. הַשֶּׁמַע לֹא נִבְדַּק.</p>
<div class="toolbar"><label for="age">גִּיל</label><select id="age">${Array.from({length:7},(_,i)=>`<option value="${i+6}">${i+6}</option>`).join('')}</select><span id="age-status" role="status"></span></div></header>
<main>${Array.from({length:7},(_,band)=>{
    const age=band+6;
    return `<section data-age="${age}" aria-label="גִּיל ${age}"${band?' hidden':''}><h2>גִּיל ${age}</h2>`+
      selected.filter(q=>q.age===age).map((q,i)=>`<article data-id="${q.id}" data-answer="${q.answer}">
<p class="meta">שְׁאֵלָה ${i+1} · ${LABELS[q.topic]} · רָמַת קֹשִׁי ${q.difficulty}</p><h2>${mixed(q.prompt)}</h2>
<div class="options" role="group" aria-label="אֶפְשָׁרוּיוֹת תְּשׁוּבָה">${q.options.map((o,n)=>`<button type="button" data-choice="${n}" aria-pressed="false">${mixed(o)}</button>`).join('')}</div>
<details><summary>רֶמֶז</summary><p>${mixed(q.hint)}</p></details>
<div class="feedback" role="status" aria-live="polite"></div><template class="explanation">${mixed(q.explanation)}</template>
</article>`).join('')+'</section>';
  }).join('')}<footer>מִלִּים וּמִשְׁפָּטִים מְקוֹרִיִּים. לֹא נֶאֱסָף מֵידָע אִישִׁי.</footer></main>
<script>
const age=document.querySelector('#age');
age.addEventListener('change',()=>{
  document.querySelectorAll('section[data-age]').forEach(s=>s.hidden=s.dataset.age!==age.value);
  document.querySelector('#age-status').textContent='מוּצָגוֹת עֶשֶׂר שְׁאֵלוֹת לַגִּיל שֶׁנִּבְחַר.';
});
document.addEventListener('click',event=>{
  const button=event.target.closest('button[data-choice]');if(!button||button.disabled)return;
  const card=button.closest('article'),correct=Number(button.dataset.choice)===Number(card.dataset.answer);
  card.querySelectorAll('button').forEach(b=>{b.disabled=true;if(b.dataset.choice===card.dataset.answer)b.classList.add('correct')});
  button.setAttribute('aria-pressed','true');if(!correct)button.classList.add('wrong');
  const feedback=card.querySelector('.feedback');
  const verdict=document.createElement('p');verdict.textContent=correct?'תְּשׁוּבָה נְכוֹנָה.':'נְנַסֶּה לִלְמֹד מֵהַהֶסְבֵּר. הַתְּשׁוּבָה הַנְּכוֹנָה מְסֻמֶּנֶת בְּיָרֹק.';
  feedback.append(verdict,card.querySelector('template').content.cloneNode(true));
});
</script>
</html>\n`;
}
export async function generate() {
  const {bank,proofs}=buildBank();
  await mkdir(new URL('data/',ROOT),{recursive:true});
  await writeFile(new URL('data/english.json',ROOT),JSON.stringify(bank,null,2)+'\n');
  await writeFile(new URL('sample.html',ROOT),sampleHTML(bank,proofs));
  console.log(`Generated ${bank.length} questions and ${samples(bank,proofs).length} sample cards.`);
}
if (process.argv[1]===fileURLToPath(import.meta.url)) await generate();
