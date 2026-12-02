import {createRequire} from 'node:module';
import {readFile,writeFile,mkdir,stat} from 'node:fs/promises';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
const exec=promisify(execFile), conversions=new Map();
import {fileURLToPath} from 'node:url';
const require=createRequire(import.meta.url);
const sharp=require('/opt/codex/cua_node/lib/node_modules/sharp');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'/opt/codex/cua_node/lib/node_modules/playwright');
const HERE=path.dirname(fileURLToPath(import.meta.url)), OUT=path.resolve(process.env.HUD_CAPTURE_OUTPUT||path.resolve(HERE,'../verification')), ROOT=path.resolve(HERE,'../../../../..');
const BASE='54a94b1c17751b88581f8c91a0cc8697e1498e49', ORIGIN='http://hud-audit.test';
const ALL=['soccer','streetSlam','alpineRush','tennis','islandRacing','navalDuel','fireRescue','alienDefense','boarDefense','catchCriminal'];
const games=process.argv.slice(2).filter(a=>!a.startsWith('--'));if(!games.length)games.push(...ALL);
const dom=await readFile(path.join(HERE,'inspect-dom.js'),'utf8');
await mkdir(OUT,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--js-flags=--no-expose-wasm','--mute-audio','--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND','--proxy-server=http://127.0.0.1:9','--proxy-bypass-list=<-loopback>']});
process.on('SIGTERM',()=>process.exit(143));
let results={base:BASE,version:'island-v2-20261107-34',browser:browser.version(),viewport:[844,390],dpr:1,hasTouch:true,physicalDevice:false,games:{}};
try{results.games=JSON.parse(await readFile(path.join(OUT,'measurements.json'),'utf8')).games;}catch{}
const types={'.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.glb':'model/gltf-binary','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2','.mp3':'audio/mpeg','.ogg':'audio/ogg','.wav':'audio/wav'};
const tick=async(page,ms)=>new Promise(r=>setTimeout(r,ms));
async function shot(page,id,name,row,method){
 console.log(id,name,'measuring');const frames=page.frames().filter(f=>f.url().startsWith(ORIGIN)), data=[];
 for(const f of frames){const e=f===page.mainFrame()?null:await f.frameElement(),r=e?await e.boundingBox():null;data.push({offset:r?[r.x,r.y]:[0,0],...await f.evaluate(`(${dom})()`)});}
 const file=`${id}-${name}.webp`;
 // CDP captures the current compositor frame; simulation time is recorded in the snapshot.
 await sharp(Buffer.from((await (await page.context().newCDPSession(page)).send('Page.captureScreenshot',{format:'png'})).data,'base64')).webp({quality:88}).toFile(path.join(OUT,file));
 const snapshot=await page.evaluate(()=>{const s=window.__island.games.current?.session?.snapshot;return s?JSON.parse(JSON.stringify(s, (k,v)=>['players','cars','enemies','objects','projectiles','flames','rescueScreens','flameScreens'].includes(k)?undefined:v)):null;});
 row.states[name]={file,method,frames:data,snapshot};console.log(id,name,method);
}
for(const id of games){
 console.log('BEGIN',id);
 const row={states:{},blocked:[],missing:[],errors:[],warnings:[],fixture:'fresh isolated save, placed required buildings, stage 1, how-to gate bypassed',query:'?dev=1',nativeDecoded:[]};
 results.games[id]=row;
 const context=await browser.newContext({viewport:{width:844,height:390},deviceScaleFactor:1,hasTouch:true,isMobile:true,locale:'he-IL',timezoneId:'Asia/Jerusalem',serviceWorkers:'block'});context.setDefaultTimeout(15000);
 await context.route('**/*',async route=>{
  const u=new URL(route.request().url());if(u.origin!==ORIGIN||u.pathname.endsWith('.wasm')){row.blocked.push(u.href);return route.abort();}
  let file=path.resolve(ROOT,decodeURIComponent(u.pathname).slice(1));if(!file.startsWith(ROOT+path.sep)||file.includes('/.git/'))return route.abort();
  try{if((await stat(file)).isDirectory())file=path.join(file,'index.html');if(process.env.HUD_NATIVE_GLTF==='1'&&file.endsWith('.glb')){const bytes=await readFile(file);const length=bytes.readUInt32LE(12),j=JSON.parse(bytes.subarray(20,20+length));if([...(j.extensionsRequired||[]),...(j.extensionsUsed||[])].includes('KHR_draco_mesh_compression')){const sha=createHash('sha256').update(bytes).digest('hex'),out='/tmp/hud-'+sha+'.glb';if(!conversions.has(sha))conversions.set(sha,exec('python3',[path.join(HERE,'native-gltf.py'),file,out]));await conversions.get(sha);row.nativeDecoded.push({source:u.pathname,sha256:sha});file=out;}}await route.fulfill({path:file,contentType:types[path.extname(file)]||'application/octet-stream',headers:{'Cache-Control':'no-store'}});}catch{row.missing.push(u.pathname);await route.fulfill({status:404,body:'Missing local file'});}
 });
 await context.routeWebSocket('**/*',async route=>{row.blocked.push(route.url());await route.close();});
 await context.addInitScript(()=>{
  Object.defineProperty(globalThis,'WebAssembly',{value:undefined,writable:false,configurable:false});
  HTMLElement.prototype.requestFullscreen=undefined;
  localStorage.setItem('island.sound','off');
  // Audit observes canvas HUD labels and boxes without changing drawing calls.
  const p=CanvasRenderingContext2D.prototype;
  for(const k of ['fillText','fillRect','strokeRect','roundRect','arc']){const original=p[k];p[k]=function(...args){const c=this.canvas;if(c.classList?.contains('minigame-canvas')){c.__hudTrace??=[];c.__hudTrace.push({op:k,args:args.slice(0,6),fill:this.fillStyle,stroke:this.strokeStyle,font:this.font,matrix:[this.getTransform().a,this.getTransform().d,this.getTransform().e,this.getTransform().f]});if(c.__hudTrace.length>1500)c.__hudTrace.splice(0,500);}return original.apply(this,args);};}
 });
 const page=await context.newPage();page.on('pageerror',e=>row.errors.push(e.message));page.on('console',m=>{if(['warning','error'].includes(m.type()))row.warnings.push(m.text().slice(0,350));});
 try{
  console.log(id,'navigation');
  await page.goto(ORIGIN+'/workout/island/'+row.query,{waitUntil:'load'});
  await page.waitForFunction(()=>window.__island,undefined,{timeout:60000});
  console.log(id,'app ready');await page.evaluate(()=>{window.__island.view.paused=true;cancelAnimationFrame(window.__island.view.frame);});
  await page.evaluate(()=>{window.__island.engine.state.avatar.created=true;window.__island.ui.closeModal();});await tick(page,32);
  await page.evaluate(()=>{
   const {engine:e,data,games:g}=window.__island;window.__island.view.syncCity=()=>{};e.skipTutorial();window.__island.view.paused=true;e.tick=()=>({ok:true});data.featureFlags.events=false;e.learningStatus=()=>({locked:false});e.state.money=100000;
   for(const type of ['soccer','tennis','fireStation','airbase','basketball','harbor'])if(!e.state.buildings.some(b=>b.typeId===type))e.state.buildings.push({id:'audit-'+type,typeId:type,level:1,x:0,z:0});
   g.howToBefore=()=>false;
  });
  console.log(id,'fixtures ready');await page.evaluate(id=>{const g=window.__island.games;g.activity.instructions(id);g.launch(id,undefined,1);},id);
  for(let i=0;i<10;i++){await tick(page,1000);if(await page.locator('.game-screen').getAttribute('data-starting')==='false')break;}
  await page.waitForFunction(()=>{const s=window.__island.games.current?.session;return s?.ready||s?.snapshot?.ready||s?.snapshot?.loaded||s?.loadFailed||s?.snapshot?.error||(s?.snapshot?.renderMetrics&&!('ready' in s));},undefined,{timeout:20000}).catch(e=>{row.readinessTimeout=e.message;});
  await tick(page,100);
  row.readiness=await page.evaluate(()=>{const s=window.__island.games.current?.session;return {ready:s?.ready,failed:s?.loadFailed,keys:Object.keys(s||{}),debug:Object.keys(s?.debug||{})};});
  if(id==='boarDefense'){
   const f=page.frames().find(f=>f.url().includes('/boar-island/index.html'));await f.waitForFunction(()=>window.__boarIsland?.ready,undefined,{timeout:60000});await shot(page,id,'start',row,'production campaign opening');await f.locator('#start').evaluate(e=>e.click());await tick(page,100);const level=f.locator('.levels-choice').first();if(await level.isVisible())await level.evaluate(e=>e.click());await f.waitForFunction(()=>window.__boarIsland.snapshot.mode==='battle');await tick(page,1200);
  }else{
   await shot(page,id,'start',row,'production initial game frame or pre-start overlay');
   for(const sel of ['[data-action=alpine-start]','[data-action=alpine-runner-start]','[data-action=tennis-start]','[data-action=racing-start]','[data-action=racing-intro-go]','[data-action=soccer-start]','[data-action=hoops-start]','.catch-kid-skip']){const target=page.locator(sel);if(await target.count()&&await target.isVisible()&&await target.isEnabled()){if(sel==='[data-action=racing-intro-go]'){const r=await target.boundingBox();await page.touchscreen.tap(r.x+r.width/2,r.y+r.height/2);row.trustedTouch='racing intro closed by touchscreen tap';}else await target.evaluate(e=>e.click());await tick(page,100);}}
   // Some adapters expose start directly while their icon button has a game-specific selector.
   await page.evaluate(()=>window.__island.games.current?.session?.start?.());await tick(page,1600);
   if(id==='catchCriminal'){
    await page.evaluate(()=>{const s=window.__island.games.current.session;for(let i=0;i<420;i++)s.debug.stepChase(1/60);});
    row.advanceFixture='production chase advanced 7 seconds in 1/60s steps after closing practice';await tick(page,900);
   }
   if(id==='islandRacing'){
    await page.evaluate(()=>{const s=window.__island.games.current.session;for(let i=0;i<480;i++)s.debug.model.step(1/60,{autoAccelerate:true});s.debug.render();});
    row.advanceFixture='production race advanced 8 seconds in 1/60s steps after trusted touch on intro';await tick(page,500);
   }
  }
  const failed=await page.evaluate(()=>{const s=window.__island.games.current?.session;return s?.loadFailed||s?.snapshot?.error||(s&&'ready' in s&&!s.ready?'adapter not ready':null);});
  if(failed)row.playBlocked=failed;
  await shot(page,id,'play',row,failed?'production load failure, gameplay unmeasured':'production running frame, approximately 1.6 wall seconds after start');
  row.canvasTrace=await page.evaluate(()=>document.querySelector('.minigame-canvas')?.__hudTrace?.filter(x=>x.op==='fillText').slice(-65)||[]);
  if(await page.locator('[data-action=game-pause]').isVisible()){
   await page.locator('[data-action=game-pause]').evaluate(e=>e.click());await tick(page,32);
   row.pauseFrames=[await page.evaluate(`(${dom})()`)];await page.locator('[data-action=game-resume]').evaluate(e=>e.click());await tick(page,32);
  }
  // Deliberate terminal fixture: renders the real result screen, not a claim of a completed match.
  if(id==='boarDefense'){
   const f=page.frames().find(f=>f.url().includes('/boar-island/index.html'));
   row.endHook=await f.evaluate(()=>{if(window.__boar?.sim){window.__boar.sim(600);return {method:'accelerated campaign simulation 600s',state:window.__boar.state.mode};}return Object.keys(window.__boar||{});});
   await tick(page,100);await shot(page,id,'end',row,'campaign terminal fixture or last campaign frame; inspect endHook');
  }else{
   await page.evaluate(id=>{const g=window.__island.games,old=g.current;g.closing=true;old?.cancel();g.closing=false;g.current=null;g.showResult(id,undefined,{outcome:'lose',score:0,money:0,parts:0,stars:0,stage:1,...(id==='streetSlam'?{hoops:{outcome:'lose',score:[0,1],winner:1}}:{})});},id);
   await tick(page,100);await shot(page,id,'end',row,'production result renderer with explicit loss fixture; no full play-through');
  }
 }catch(e){row.errors.push(e.stack);console.log('FAILED',id,e.message);try{await sharp(Buffer.from((await (await page.context().newCDPSession(page)).send('Page.captureScreenshot',{format:'png'})).data,'base64')).webp({quality:85}).toFile(path.join(OUT,`${id}-diagnostic.webp`));}catch{}}
 finally{row.warnings=[...new Set(row.warnings)];row.missing=[...new Set(row.missing)];row.blocked=[...new Set(row.blocked)];row.nativeDecoded=[...new Map(row.nativeDecoded.map(x=>[x.source,x])).values()];await context.close();await writeFile(path.join(OUT,'measurements.json'),JSON.stringify(results,null,1)+'\n');}
}
await browser.close();
