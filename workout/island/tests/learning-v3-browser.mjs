// Learning v3 in a real browser (Chromium, SwiftShader WebGL, 844x390, hasTouch, isMobile). With ISLAND_QUERY='&learningV3=1':
// a library is built, the building is opened the way a tap on the map opens it (ui.showInfo), the subject icons appear, and one
// question from each of the five subjects is answered by touch. The banks are requested only after the first subject is picked.
// Without the flag (ISLAND_QUERY unset): the same tap opens the v2 round directly and nothing of learning-v3 is requested.
// The harness (night-browser.mjs) fails on any console error, CSP report or request outside the island.
// Run: PLAYWRIGHT_MODULE=/opt/node22/lib/node_modules/playwright/index.js CHROMIUM_PATH=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome \
//      ISLAND_QUERY='&learningV3=1' node workout/island/tests/learning-v3-browser.mjs
import {verify} from './night-browser.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const flag=/learningV3=1/.test(process.env.ISLAND_QUERY||'');
const frames=new URL(`../verification/learning-v3/${flag?'flag-on':'flag-off'}/`,import.meta.url);await mkdir(frames,{recursive:true});
const failures=[],report={flag};
await verify(flag?'learning-v3-on':'learning-v3-off',[{width:844,height:390,isMobile:true}],async({page,tick})=>{
 const check=(ok,text)=>{if(!ok)failures.push(text);console.log((ok?'PASS ':'FAIL ')+text);};
 const capture=name=>page.screenshot({path:new URL(`${name}.jpg`,frames).pathname,type:'jpeg',quality:70});
 const settle=async(ms=400)=>{for(let i=0;i<ms;i+=50){await tick(50);await new Promise(r=>setTimeout(r,25));}};
 const requests=[];page.on('request',r=>{const p=new URL(r.url()).pathname;if(/learning-v3/.test(p))requests.push(p.replace(/^.*\/workout\/island\//,''));});
 const closeAll=async()=>{for(let i=0;i<4&&await page.locator('[data-action=close-modal]:visible').count();i++){await page.locator('[data-action=close-modal]:visible').first().tap();await settle(200);}};
 report.setup=await page.evaluate(()=>{const {engine:e}=window.__island;e.learningV2.setAge(9);let id=null;
  for(let z=0;z<e.state.world.size&&!id;z++)for(let x=0;x<e.state.world.size&&!id;x++){const r=e.place('library',x,z);if(r.ok)id=e.state.buildings.find(b=>b.typeId==='library').id;}
  return {age:e.learningV2.age(),library:id};});
 check(report.setup.age===9&&report.setup.library,'age 9 and a library in the city');
 await closeAll();
 const open=()=>page.evaluate(id=>window.__island.ui.showInfo(id),report.setup.library);
 // The v3 module marks the page when it is imported (its stylesheet link) and replaces the learning screen class.
 // The request listener starts after the load, so the bank requests are counted from here: none before a subject is picked.
 const marks=()=>page.evaluate(()=>({css:Boolean(document.querySelector('link[data-learning-v3]')),screen:window.__island.learning.constructor.name}));
 report.atStart={...await marks(),requests:[...requests]};
 check(flag?report.atStart.css&&report.atStart.screen==='LearningV3Interface':!report.atStart.css&&report.atStart.screen==='LearningV2Interface','at start: '+JSON.stringify(report.atStart));
 check(!requests.some(p=>/data\//.test(p)),'no bank requested before a subject is picked');
 if(!flag){
  await open();await page.waitForFunction(()=>window.__island.engine.learningV2.current()?.question,null,{timeout:30000});await settle();
  const q=await page.evaluate(()=>({domain:window.__island.engine.learningV2.current().question.domain,pick:document.querySelectorAll('.learning-v3-domains').length}));
  report.off={...q,requests:[...requests]};
  check(q.domain==='hebrew'&&q.pick===0,'without the flag the library opens the v2 hebrew round directly, no subject icons');
  const after=await marks();check(!after.css&&after.screen==='LearningV2Interface'&&requests.length===0,'without the flag the v3 module is not loaded and nothing of learning-v3 is requested '+JSON.stringify(after));
  await capture('library-v2');await closeAll();
  return {report,failures};
 }
 report.questions=[];
 for(const [i,domain] of ['hebrew','math','english','science','geo'].entries()){
  await open();await page.waitForSelector('.learning-v3-domains');await settle(200);
  const pick=await page.evaluate(()=>[...document.querySelectorAll('.learning-v3-domain')].map(b=>{const r=b.getBoundingClientRect();return {domain:b.dataset.domain,text:b.textContent,w:Math.round(r.width),h:Math.round(r.height),inside:r.left>=-1&&r.top>=-1&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1};}));
  if(i===0){report.pick=pick;check(pick.length===5&&pick[0].domain==='hebrew'&&pick.every(p=>p.inside&&p.h>=44&&p.w>=44),'five subject icons on screen, the library subject first: '+pick.map(p=>p.text).join(' | '));await capture('subjects');}
  await page.locator(`.learning-v3-domain[data-domain="${domain}"]`).tap();
  await page.waitForFunction(()=>window.__island.engine.learningV2.current()?.question,null,{timeout:60000});await settle();
  const q=await page.evaluate(()=>{const c=window.__island.engine.learningV2.current(),d=document.querySelector('.learning-screen');return {id:c.question.id,domain:c.question.domain,age:c.question.age,source:c.question.source,answer:c.question.answer,title:d.querySelector('h2')?.textContent,prompt:d.querySelector('.learning-prompt')?.textContent,answers:[...d.querySelectorAll('.learning-answers button')].map(b=>b.textContent),counter:d.querySelector('.learning-counter')?.textContent};});
  check(q.domain===domain&&q.age>=8&&q.age<=10&&q.answers.length===4&&new Set(q.answers).size===4&&q.source,`${domain}: ${q.id}, age ${q.age}, four different answers, source "${q.source}"`);
  await capture('question-'+domain);
  await page.locator(`.learning-answers button[data-index="${q.answer}"]`).tap();await settle();
  const fb=await page.evaluate(()=>({state:document.querySelector('.learning-feedback').dataset.state,next:document.querySelector('[data-action=learning-next]')?.textContent}));
  check(fb.state==='correct'&&fb.next==='ממשיכים',domain+': the right tap is accepted');
  await capture('answer-'+domain);
  report.questions.push({...q,feedback:fb});
  await closeAll();
 }
 report.requests=[...new Set(requests)];
 check(['math','hebrew','english','science','geo'].every(d=>report.requests.includes(`assets/learning-v3/data/${d}.json`)),'the five banks were loaded after the first pick');
 return {report,failures};
});
await writeFile(new URL('report.json',frames),JSON.stringify({report,failures},null,1)+'\n');
if(failures.length){console.error('FAILURES',failures);process.exit(1);}
