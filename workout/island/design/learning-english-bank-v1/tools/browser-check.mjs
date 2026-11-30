import {readFile,mkdtemp,writeFile,rm} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {ROOT,buildBank,samples} from './generate.mjs';

const html=await readFile(new URL('sample.html',ROOT),'utf8');
if (/<(?:img|audio|video|iframe|link)\b|\bsrc\s*=|\bfetch\s*\(|speechSynthesis|AudioContext|@import|url\s*\(/i.test(html)) throw new Error('Sample must use no media, fonts, network or playback APIs');
const {bank,proofs}=buildBank();
const expected=samples(bank,proofs).map(q=>({id:q.id,prompt:q.prompt,options:q.options,answer:q.answer}));
const harness=`<script>
try {
 const expected=${JSON.stringify(expected)};
 const assert=(ok,message)=>{if(!ok)throw new Error(message)};
 const cards=[...document.querySelectorAll('article')];
 assert(document.documentElement.dir==='rtl','Root RTL');assert(cards.length===70,'Seventy sample cards');
 let correct=0,incorrect=0,ltrNodes=0;
 for(let n=6;n<=12;n++){
  const age=document.querySelector('#age');age.value=String(n);age.dispatchEvent(new Event('change'));
  const sections=[...document.querySelectorAll('section[data-age]')];
  const visible=sections.filter(s=>!s.hidden);assert(visible.length===1&&visible[0].dataset.age===String(n),'Age switching');
  const own=[...visible[0].querySelectorAll('article')];assert(own.length===10,'Ten per age');
  for(const [i,card] of own.entries()){
   const source=expected.find(q=>q.id===card.dataset.id);assert(source,'Known sample');
   assert(card.querySelector('h2').textContent===source.prompt,'Prompt fidelity');
   const options=[...card.querySelectorAll('button')];assert(options.length===4,'Four choices');
   assert(options.every((b,k)=>b.textContent===source.options[k]),'Option fidelity');
   const walker=document.createTreeWalker(card,NodeFilter.SHOW_TEXT);let node;
   while(node=walker.nextNode())if(/[A-Za-z]/.test(node.textContent)){
    assert(node.parentElement.closest('bdi[dir=ltr][lang="en-US"]'),'Every English text node isolated LTR');ltrNodes++;
   }
   const detail=card.querySelector('details');detail.open=true;assert(detail.open,'Hint opens');
   const index=i===0?(source.answer+1)%4:source.answer;
   options[index].focus();assert(document.activeElement===options[index],'Choice focusable');options[index].click();
   assert(options.every(b=>b.disabled),'Choice freezes after answer');
   assert(options[source.answer].classList.contains('correct'),'Correct choice highlighted');
   assert(card.querySelector('.feedback').textContent.trim().length>15,'Feedback and explanation shown');
   if(i===0){assert(options[index].classList.contains('wrong'),'Wrong choice highlighted');incorrect++}else correct++;
   assert(card.scrollWidth<=card.clientWidth+1,'No card overflow');
  }
  assert(document.documentElement.scrollWidth<=innerWidth+1,'No page overflow');
 }
 const result={width:innerWidth,height:innerHeight,cards:cards.length,correct,incorrect,ltrNodes,errors:[]};
 const output=document.createElement('pre');output.id='browser-check';output.textContent=JSON.stringify(result);document.body.append(output);
} catch(error){const output=document.createElement('pre');output.id='browser-check';output.textContent=JSON.stringify({errors:[error.message]});document.body.append(output)}
</script>`;
const scratch=await mkdtemp(join(tmpdir(),'english-bank-browser-'));
try {
  const page=join(scratch,'sample-check.html');
  await writeFile(page,html.replace('</html>',harness+'</html>'));
  for(const [width,height] of [[320,780],[390,844],[1280,900]]) {
    const result=spawnSync(process.env.ENGLISH_BANK_CHROMIUM??'chromium',[
      '--headless','--no-sandbox','--disable-gpu','--disable-background-networking','--disable-component-update',
      '--no-first-run','--disable-sync','--no-default-browser-check','--force-device-scale-factor=1',
      '--host-resolver-rules=MAP * ~NOTFOUND','--proxy-server=127.0.0.1:9',
      '--user-data-dir='+join(scratch,'profile-'+width),`--window-size=${width},${height}`,
      '--dump-dom','file://'+page,
    ],{encoding:'utf8',timeout:30000,maxBuffer:8*1024*1024});
    if(result.status!==0) throw new Error('Installed Chromium failed: '+(result.error?.message??result.stderr.slice(-500)));
    const json=result.stdout.match(/<pre id="browser-check">([^<]+)<\/pre>/)?.[1];
    if(!json) throw new Error('Browser harness did not complete');
    const report=JSON.parse(json.replaceAll('&quot;','"').replaceAll('&amp;','&'));
    console.log(JSON.stringify(report));
    if(report.errors.length) process.exitCode=1;
  }
} finally {await rm(scratch,{recursive:true,force:true})}
