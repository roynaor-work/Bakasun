// Live boar battle through the real island (30/11/2026): phone landscape 844x390, touch only (CDP touch events), stage 1.
// MODE=on  -> index.html?dev=1&boarBalance=1&adaptiveEase=1   MODE=off -> index.html?dev=1 (the live default)
// Reads the stage data the frame itself loaded, the hit points of the enemies that spawned, holds the fire button, and takes screenshots.
// Run: ISLAND_PLAYWRIGHT=/opt/node22/lib/node_modules/playwright/index.mjs CHROMIUM_PATH=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome \
//      MODE=on node workout/island/verification/adaptive-wire-v25-7/boar-browser.mjs
import {serveIsland,islandChromium,installIslandCspMonitor} from '../../../../tests/helpers/island-browser.mjs';
import {writeFile} from 'node:fs/promises';
const MODE=process.env.MODE||'on',FLAGS={on:'&boarBalance=1&adaptiveEase=1',off:''}[MODE];
if(FLAGS===undefined)throw Error('MODE must be on|off');
const out=new URL('./',import.meta.url).pathname,W=844,H=390,t0=Date.now(),log=(...a)=>console.error(`[boar ${MODE} ${((Date.now()-t0)/1000).toFixed(0)}s]`,...a);
const server=await serveIsland('/workout/island/'),chromium=await islandChromium();
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader']});
const ctx=await browser.newContext({viewport:{width:W,height:H},hasTouch:true,isMobile:true,deviceScaleFactor:1});
const csp=await installIslandCspMonitor(ctx);
await ctx.addInitScript(()=>{try{localStorage.setItem('boar-island-quality','normal');localStorage.setItem('island.sound','off');}catch{}});
const page=await ctx.newPage();page.setDefaultTimeout(300000);
const errors=[],requests=new Set();page.on('pageerror',e=>errors.push('pageerror: '+e.message));page.on('console',m=>{if(m.type()==='error')errors.push('console: '+m.text());});
ctx.on('request',r=>{const u=new URL(r.url());if(!/^(blob|data):$/.test(u.protocol)&&u.hostname!=='127.0.0.1')requests.add(u.origin);});
const R={mode:MODE,query:'index.html?dev=1'+FLAGS,viewport:[W,H]};
const shot=name=>page.screenshot({path:out+`boar-${MODE}-${name}.jpg`,type:'jpeg',quality:80});
try{
  await page.goto(server.url+R.query,{waitUntil:'networkidle'});
  await page.waitForFunction(()=>window.__island?.view.metrics().avatarLoaded);
  await page.locator('[data-action=avatar-start]').tap();
  await page.evaluate(()=>{const {engine:e,data}=window.__island;e.skipTutorial();data.featureFlags.events=false;});
  await page.evaluate(()=>window.__island.games.start('boarDefense'));
  if(await page.locator('[data-action=game-understood]').count())await page.locator('[data-action=game-understood]').tap();
  const frameEl=page.locator('iframe.boar-game-frame');await frameEl.waitFor();
  const frame=await (await frameEl.elementHandle()).contentFrame();
  await frame.waitForFunction(()=>window.__boar&&window.__boarIsland?.ready);
  const box=await frameEl.boundingBox();
  R.frameUrl=frame.url().replace(/^http:\/\/127\.0\.0\.1:\d+/,'');
  R.bridge=await frame.evaluate(()=>({adaptiveStart:typeof window.__boarIsland.adaptiveStart}));
  R.stage1=await frame.evaluate(async()=>{const m=await import(new URL('levels.mjs',location.href).href);return {flag:m.BOAR_BALANCE,difficulty:m.LEVELS[0].difficulty,runner:m.levelEnemyStats('runner',1),scout:m.levelEnemyStats('scout',1),plan:m.levelPlan(1).length,firstSpawn:m.levelPlan(1)[0]};});
  log('stage 1',JSON.stringify(R.stage1));
  const cdp=await ctx.newCDPSession(page);await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
  const touch=(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map(p=>({x:p.x+box.x,y:p.y+box.y,id:p.id??1}))});
  const rect=id=>frame.evaluate(id=>{const e=document.getElementById(id);if(!e)return null;const b=e.getBoundingClientRect();return b.width?{cx:b.x+b.width/2,cy:b.y+b.height/2}:null;},id);
  const st=()=>frame.evaluate(()=>{const s=window.__boar.state;return {mode:s.mode,wave:s.wave,elapsed:s.elapsed,frames:s.frames,hp:s.hp,killed:s.killed,shots:s.shots,hits:s.hits,enemies:s.enemies,remaining:s.remaining};});
  await shot('menu');
  {const s=await rect('start');await touch('touchStart',[{x:s.cx,y:s.cy,id:9}]);await page.waitForTimeout(90);await touch('touchEnd',[{x:s.cx,y:s.cy,id:9}]);}
  // "start" opens the stage list: tap the stage 1 card (the card text is the level card the child sees)
  await frame.waitForFunction(()=>document.querySelector('button.levels-choice[data-level="1"]')||window.__boar.state.mode==='battle',null,{timeout:120000});
  if(await frame.evaluate(()=>window.__boar.state.mode!=='battle')){await shot('levels');R.stage1Card=await frame.evaluate(()=>document.querySelector('button.levels-choice[data-level="1"]').innerText);
    const c=await frame.evaluate(()=>{const b=document.querySelector('button.levels-choice[data-level="1"]').getBoundingClientRect();return {cx:b.x+b.width/2,cy:b.y+b.height/2};});
    await touch('touchStart',[{x:c.cx,y:c.cy,id:8}]);await page.waitForTimeout(90);await touch('touchEnd',[{x:c.cx,y:c.cy,id:8}]);}
  await frame.waitForFunction(()=>window.__boar.state.mode==='battle',null,{timeout:120000});
  await frame.waitForFunction(()=>window.__boar.state.enemies.length>0,null,{timeout:180000});
  R.firstEnemies=(await st()).enemies;log('first enemies',JSON.stringify(R.firstEnemies));
  // hold fire with the right thumb; the v24 aim help steers toward the nearest target
  const fire=await rect('fire-btn');R.fireButton=fire;
  if(fire)await touch('touchStart',[{x:fire.cx,y:fire.cy,id:2}]);
  const samples=[];let shotTaken=false;const wall=Date.now();
  while(Date.now()-wall<240000){
    await page.waitForTimeout(3000);const s=await st();samples.push({elapsed:s.elapsed,hp:s.hp,killed:s.killed,shots:s.shots,hits:s.hits,enemies:s.enemies.length,mode:s.mode});
    if(!shotTaken&&s.enemies.length>=2&&s.shots>0){await shot('battle');shotTaken=true;}
    if(s.mode!=='battle')break;
  }
  if(fire)await touch('touchEnd',[]);
  if(!shotTaken)await shot('battle');
  R.samples=samples;R.end=await st();delete R.end.enemies;
  await shot('end');
  R.adaptiveSaved=await page.evaluate(()=>localStorage.getItem('island.adaptiveDifficulty.v1'));
}catch(e){R.error=String(e.message||e).split('\n')[0];await shot('error').catch(()=>{});}
R.errors=errors;R.external=[...requests];R.csp=await csp.result?.().catch?.(()=>null)??null;
await writeFile(out+`boar-${MODE}.json`,JSON.stringify(R,null,1)+'\n');
log('done',JSON.stringify({end:R.end,error:R.error,errors:errors.length,external:R.external}));
await browser.close();await server.close();
