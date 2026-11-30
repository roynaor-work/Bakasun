// node alien-look-browser.mjs <worktree> <outDir> [perfSeconds=8] [rounds=2]
// For look on/off x stages 1,5,10: load the aliens game in the island shell (844x390, touch, SwiftShader),
// collect console errors and page errors, measure rAF frame intervals over real time, then take one
// screenshot at a fixed model time with seeded Math.random (same frame before/after).
import {writeFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const [wt,out,secArg,roundArg,onlyArg]=process.argv.slice(2);const LOOKS=onlyArg==='base'?[false]:[false,true];
const H=await import(pathToFileURL(path.join(wt,'tests/helpers/island-browser.mjs')).href);
const SECONDS=Number(secArg||8),ROUNDS=Number(roundArg||2);await mkdir(out,{recursive:true});
const chromium=await H.islandChromium();
const browser=await chromium.launch({args:['--no-sandbox','--mute-audio','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const server=await H.serveIsland();
const SEED=`{let seed=1864231;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);}`;
async function run(look,stage,{shot=false}={}){
 const context=await browser.newContext({viewport:{width:844,height:390},hasTouch:true,isMobile:true,deviceScaleFactor:1,serviceWorkers:'block'});
 await context.addInitScript(`localStorage.setItem('island.sound','off');${shot?SEED:''}`);
 const external=[],errors=[],requests=[];
 await context.route('**/*',r=>{const u=r.request().url();if(!u.startsWith(server.url.replace(/\/Bakasun.*$/,''))){external.push(u);return r.abort();}requests.push(u);return r.continue();});
 const page=await context.newPage();page.setDefaultTimeout(120000);
 page.on('pageerror',e=>errors.push('pageerror '+e.message));page.on('console',m=>{if(m.type()==='error')errors.push('console '+m.text().slice(0,300));});
 if(shot)await page.clock.install({time:1796036400000});
 await page.goto(server.url+'index.html?dev=1'+(look?'':'&alienLook=0'),{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.__island?.view?.metrics().avatarLoaded);
 if(await page.locator('[data-action=avatar-start]').count())await page.locator('[data-action=avatar-start]').tap();
 await page.evaluate(stage=>{const {engine:e,data,games}=window.__island;e.skipTutorial();e.tick=()=>({ok:true});data.featureFlags.events=false;e.state.money=100000;
  outer:for(let z=0;z<e.state.world.size;z++)for(let x=0;x<e.state.world.size;x++)if(e.place('airbase',x,z).ok)break outer;
  const render=data.config.minigames.alienDefense?.render;if(render)render.fallbackFrameMs=10000;
  games.start('alienDefense',undefined,stage);},stage);
 const b=page.locator('[data-action=game-understood]');if(await b.count()&&await b.isVisible())await b.evaluate(n=>n.click());
 await page.waitForFunction(()=>document.querySelector('.game-screen')?.dataset.starting==='false',null,{polling:200,timeout:90000});
 await page.waitForFunction(()=>window.__island.games.current.session.snapshot.renderMetrics?.playerLoaded,null,{polling:200,timeout:120000});
 const res={look,stage};
 if(shot){
  await page.clock.pauseAt(await page.evaluate(()=>Date.now()+1500));
  await page.clock.runFor(3000);
  res.info=await page.evaluate(()=>{const s=window.__island.games.current.session.snapshot;return {mode:s.renderMode,time:s.time,stage:s.stage??s.level,aliens:s.aliens?.length};});
  await page.screenshot({path:path.join(out,`stage${stage}-${look?'look':'base'}.png`)});
 }else{
  await page.waitForTimeout(1500);
  res.frames=await page.evaluate(sec=>new Promise(done=>{const t=[];let start;const f=now=>{if(start===undefined)start=now;t.push(now);if(now-start<sec*1000)requestAnimationFrame(f);else{const d=t.slice(1).map((v,i)=>v-t[i]).sort((a,b)=>a-b);const q=p=>d[Math.min(d.length-1,Math.floor(p*d.length))];done({fps:+(d.length/((t.at(-1)-t[0])/1000)).toFixed(2),median:+q(.5).toFixed(2),p95:+q(.95).toFixed(2),max:+d.at(-1).toFixed(2),n:d.length});}};requestAnimationFrame(f);}),SECONDS);
  res.state=await page.evaluate(()=>{const s=window.__island.games.current.session.snapshot,v=window.__island.games.current.session;return {mode:s.renderMode,time:+s.time.toFixed(2),aliens:s.aliens?.length,drawCalls:s.renderMetrics?.drawCalls,triangles:s.renderMetrics?.triangles,low:s.renderMetrics?.low};});
 }
 res.lookFiles=requests.filter(u=>u.includes('alien-look')).map(u=>u.replace(/^.*\/island\//,''));
 res.errors=errors;res.external=external;
 await context.close();return res;
}
const results=[];
for(const stage of [1,5,10])for(const look of LOOKS){const r=await run(look,stage,{shot:true});console.log(JSON.stringify(r));results.push(r);}
for(let round=0;round<ROUNDS;round++)for(const stage of [1,5,10])for(const look of (round%2?[...LOOKS].reverse():LOOKS)){const r=await run(look,stage);console.log(JSON.stringify(r));results.push(r);}
await writeFile(path.join(out,'results.json'),JSON.stringify(results,null,1));
await server.close();await browser.close();
