import {readFile,mkdtemp,mkdir,rm} from 'node:fs/promises';
import {spawn} from 'node:child_process';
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
const browser=spawn(process.env.ENGLISH_BANK_CHROMIUM??'chromium',[
  '--headless','--no-sandbox','--disable-gpu','--disable-extensions','--disable-dev-shm-usage',
  '--disable-background-networking','--disable-component-update','--no-first-run','--disable-sync',
  '--no-default-browser-check','--host-resolver-rules=MAP * ~NOTFOUND','--proxy-server=127.0.0.1:9',
  '--user-data-dir='+join(scratch,'profile'),'--remote-debugging-pipe','about:blank',
],{stdio:['ignore','ignore','pipe','pipe','pipe'],env:{...process.env,
  XDG_CONFIG_HOME:join(scratch,'config'),XDG_CACHE_HOME:join(scratch,'cache')}});
let seq=0,buffer='',log='';const pending=new Map();
browser.stderr.on('data',chunk=>{log=(log+chunk).slice(-2000)});
browser.on('error',error=>{for(const p of pending.values()){clearTimeout(p.timer);p.reject(error)}pending.clear()});
browser.stdio[4].on('data',chunk=>{
  buffer+=chunk.toString();let end;
  while((end=buffer.indexOf('\0'))>=0){
    const raw=buffer.slice(0,end);buffer=buffer.slice(end+1);if(!raw)continue;
    const message=JSON.parse(raw),p=pending.get(message.id);if(!p)continue;
    clearTimeout(p.timer);pending.delete(message.id);
    if(message.error)p.reject(new Error(JSON.stringify(message.error)));else p.resolve(message.result);
  }
});
function command(method,params={},sessionId){
  const id=++seq;
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{pending.delete(id);reject(new Error(method+' timed out; '+log.slice(-500)))},10000);
    pending.set(id,{resolve,reject,timer});browser.stdio[3].write(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})})+'\0');
  });
}
try {
  await mkdir(join(scratch,'config'),{recursive:true});await mkdir(join(scratch,'cache'),{recursive:true});
  for(const [width,height] of [[320,780],[390,844],[1280,900]]){
    const {targetId}=await command('Target.createTarget',{url:'about:blank'});
    const {sessionId}=await command('Target.attachToTarget',{targetId,flatten:true});
    await command('Page.enable',{},sessionId);
    await command('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false},sessionId);
    // Load the exact local HTML directly; no server, URL navigation or network.
    const {frameTree}=await command('Page.getFrameTree',{},sessionId);
    await command('Page.setDocumentContent',{frameId:frameTree.frame.id,html},sessionId);
    let ready=false;
    for(let tries=0;tries<30;tries++){
      try {const r=await command('Runtime.evaluate',{expression:'document.readyState === "complete" && document.documentElement.dir === "rtl" && !!document.querySelector("article")',returnByValue:true},sessionId);ready=r.result.value===true}catch{}
      if(ready)break;await new Promise(resolve=>setTimeout(resolve,100));
    }
    if(!ready)throw new Error('Sample did not finish loading');
    const code=harness.slice('<script>'.length,-'</script>'.length);
    const r=await command('Runtime.evaluate',{expression:'(()=>{'+code+';return JSON.parse(document.querySelector("#browser-check").textContent)})()',returnByValue:true},sessionId);
    if(r.exceptionDetails)throw new Error(JSON.stringify(r.exceptionDetails));
    const report=r.result.value;console.log(JSON.stringify(report));if(report.errors.length)process.exitCode=1;
    await command('Target.closeTarget',{targetId});
  }
} finally {
  for(const p of pending.values()){clearTimeout(p.timer);p.reject(new Error('Browser stopped'))}pending.clear();
  if(browser.exitCode===null&&browser.signalCode===null){
    const stopped=new Promise(resolve=>browser.once('exit',resolve));browser.kill('SIGKILL');await stopped;
  }
  await rm(scratch,{recursive:true,force:true});
}
