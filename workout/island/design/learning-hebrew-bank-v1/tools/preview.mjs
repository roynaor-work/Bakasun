export const SAMPLE_TOPICS=['reading','spelling','verbs','agreement','sentence-synonym','niqqud','proverbs','rhyme','connectives','editing'];
export function sampleQuestions(bank){return Array.from({length:7},(_,i)=>i+6).flatMap(age=>SAMPLE_TOPICS.map((topic,j)=>bank.filter(q=>q.age===age&&q.topic===topic)[[0,3,6,1,4,7,2,5,6,7][j]]));}
export function renderSample(bank){
 const payload=JSON.stringify(sampleQuestions(bank)).replace(/</g,'\\u003c');
 return `<!doctype html>
<html lang="he" dir="rtl">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; connect-src 'none'; media-src 'none'; font-src 'none'; img-src 'none'">
<title>מְתַרְגְּלִים עִבְרִית</title>
<style>
:root{color-scheme:light;background:#f2f6f3;color:#193a32;font-family:serif;font-size:20px;line-height:1.8}*{box-sizing:border-box}body{margin:0}header,main,footer{max-width:960px;margin:auto;padding:24px}header{padding-bottom:0}h1{font-size:clamp(1.8rem,5vw,2.6rem);margin:0}p{margin:.4em 0 1em}label{cursor:pointer}select,button{font:inherit;border:2px solid #426c5d;border-radius:9px;padding:8px 16px;background:#fff;color:#193a32;min-height:48px;cursor:pointer}button:disabled{opacity:.55;cursor:default}button:hover:not(:disabled){background:#e1efe9}button:focus-visible,select:focus-visible,input:focus-visible,summary:focus-visible{outline:3px solid #ad5100;outline-offset:4px}.card{margin:0 0 24px;padding:24px;background:#fff;border:1px solid #bccfc7;border-radius:16px;box-shadow:0 4px 16px #193a3208}fieldset{padding:0;margin:0;border:0;min-width:0}legend{font-size:1.2rem;font-weight:bold;white-space:pre-wrap;padding:0;margin:0 0 16px}.options{display:grid;grid-template-columns:1fr 1fr;gap:10px}.choice{display:flex;align-items:center;gap:10px;border:1px solid #b7ccc1;padding:12px;border-radius:8px;overflow-wrap:anywhere;min-height:54px}.choice:has(input:checked){background:#e6f2ed;border-color:#426c5d}input{width:20px;height:20px;flex:none}.meta{font-size:.8rem;color:#426054;margin-bottom:10px}.actions{margin-top:16px;display:flex;flex-wrap:wrap;gap:14px;align-items:center}summary{cursor:pointer}details p{margin:.4em 0}.feedback{padding:12px 0;margin:0;white-space:pre-wrap}.feedback:empty{padding:0}footer{font-size:.8rem;border-top:1px solid #bccfc7}.status{font-size:.85rem}section[hidden]{display:none}@media(max-width:540px){header,main,footer{padding:16px}.card{padding:18px}.options{grid-template-columns:1fr}}
</style>
<header><h1>מְתַרְגְּלִים עִבְרִית</h1><p>עֶשֶׂר שְׁאֵלוֹת לְכָל גִּיל. בּוֹחֲרִים תְּשׁוּבָה וּבוֹדְקִים.</p><label for="age">הַגִּיל שֶׁלִּי </label><select id="age" aria-controls="questions"><option value="6">שֵׁשׁ</option><option value="7">שֶׁבַע</option><option value="8">שְׁמוֹנֶה</option><option value="9">תֵּשַׁע</option><option value="10">עֶשֶׂר</option><option value="11">אַחַת עֶשְׂרֵה</option><option value="12">שְׁתֵּים עֶשְׂרֵה</option></select><p class="status" id="status" aria-live="polite"></p></header>
<main id="questions"></main>
<footer>תְּצוּגַת דֻּגְמָה לִבְדִיקָה. הַשֶּׁמַע לֹא נִבְדַּק. אֵין בַּדַּף הַזֶּה הַקְלָטָה אוֹ נִגּוּן.</footer>
<script type="application/json" id="sample-data">${payload}</script>
<script>
'use strict';
const bank=JSON.parse(document.getElementById('sample-data').textContent);
const root=document.getElementById('questions'),ageSelect=document.getElementById('age');
const difficultyNames=['','קַלָּה','בֵּינוֹנִית','מְאַתְגֶּרֶת'];
function element(tag,text,cls){const el=document.createElement(tag);if(text)el.textContent=text;if(cls)el.className=cls;return el;}
for(let age=6;age<=12;age++){
 const section=element('section');section.dataset.age=String(age);section.hidden=age!==6;
 for(const q of bank.filter(q=>q.age===age)){
  const article=element('article',null,'card');article.dataset.id=q.id;
  article.append(element('p','רָמָה '+difficultyNames[q.difficulty],'meta'));
  const fieldset=element('fieldset'),legend=element('legend',q.prompt),options=element('div',null,'options');fieldset.append(legend,options);
  q.options.forEach((option,index)=>{const label=element('label',null,'choice'),input=element('input');input.type='radio';input.name=q.id;input.value=String(index);label.append(input,element('span',option));options.append(label);});
  const actions=element('div',null,'actions'),check=element('button','בְּדִיקַת תְּשׁוּבָה'),details=element('details'),summary=element('summary','רֶמֶז'),feedback=element('p',null,'feedback');feedback.setAttribute('aria-live','polite');check.type='button';check.disabled=true;
  details.append(summary,element('p',q.hint));actions.append(check,details);article.append(fieldset,actions,feedback);
  fieldset.addEventListener('change',()=>{check.disabled=false;feedback.textContent='';});
  check.addEventListener('click',()=>{const selected=fieldset.querySelector('input:checked');if(!selected)return;const good=Number(selected.value)===q.answer;feedback.textContent=(good?'נָכוֹן. ':'הַתְּשׁוּבָה הַנְּכוֹנָה הִיא: '+q.options[q.answer]+'. ')+q.explanation;feedback.dataset.result=good?'correct':'incorrect';});
  section.append(article);
 }root.append(section);
}
function showAge(){for(const section of root.children)section.hidden=section.dataset.age!==ageSelect.value;document.getElementById('status').textContent='מֻצָּגוֹת עֶשֶׂר שְׁאֵלוֹת לַגִּיל שֶׁנִּבְחַר.';}
ageSelect.addEventListener('change',showAge);showAge();
</script>
</html>
`;
}
