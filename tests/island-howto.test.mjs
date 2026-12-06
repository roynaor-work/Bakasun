// How-to demos without words (workout/island/ui/how-to.mjs, assets/how-to-v1, Codex package how-to-icons-v1).
// Unit part runs always. Browser part (Chromium, 844x390, touch, SwiftShader WebGL, shipped CSP):
// ISLAND_HOWTO_BROWSER=1 node --test tests/island-howto.test.mjs   (ISLAND_HOWTO_SHOTS=<dir> keeps screenshots)
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {HOWTO_GAMES,HOWTO_LABELS,HOWTO_STORAGE_KEY,howToOn,howToGate,howToDemos,howToAll,hasHowTo,howToKey,markHowToSeen,howToSeen,howToUrl} from '../workout/island/ui/how-to.mjs';
import {browserCleanup,serveIsland,islandChromium,installIslandCspMonitor} from './helpers/island-browser.mjs';

const island=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../workout/island');
const read=file=>readFile(path.join(island,file),'utf8');
const memory=()=>{const m=new Map();return {getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),m};};
const used=()=>{const ids=new Set();for(const g of Object.values(HOWTO_GAMES))for(const e of [g,g.variants?.league].filter(Boolean)){for(const list of Object.values(e.beforeStage||{}))list.forEach(id=>ids.add(id));Object.values(e.beforeMechanic||{}).forEach(id=>ids.add(id));}return ids;};

test('how-to: every demo in the map has a label and a shipped file, and nothing extra is shipped',async()=>{
 const files=(await readdir(path.join(island,'assets/how-to-v1'))).sort();
 const ids=[...used()].sort();
 assert.equal(ids.length,43);
 assert.deepEqual(files,ids.map(id=>id+'.svg'));
 for(const id of ids)assert.ok(HOWTO_LABELS[id],id+' has an accessible label');
 assert.deepEqual(Object.keys(HOWTO_LABELS).sort(),ids);
 assert.match(howToUrl('soccer-move','https://x.test/workout/island/ui/how-to.mjs'),/\/workout\/island\/assets\/how-to-v1\/soccer-move\.svg\?v=island-v2-20261107-40$/);
});

test('how-to: the SVG demos are static, local and small (no script, no external reference, one 4.5 s loop)',async()=>{
 let total=0;
 for(const name of await readdir(path.join(island,'assets/how-to-v1'))){
  const text=await read('assets/how-to-v1/'+name);total+=text.length;
  assert.ok(text.length<12000,name+' stays small');
  assert.match(text,/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  for(const banned of [/<script/i,/<foreignObject/i,/\bon[a-z]+=/i,/(?:href|src)=["']?(?:https?:|\/\/|data:)/i,/url\((?!#)/i,/@import/i])assert.ok(!banned.test(text),name+' '+banned);
  assert.ok(/dur="4\.5s"/.test(text),name+' loops in 4.5 s');
 }
 assert.ok(total<300000,'all demos together '+total);
});

test('how-to: games covered, stage 1 everywhere, catchCriminal has none',async()=>{
 const config=JSON.parse(await read('data/config.json'));
 for(const id of Object.keys(HOWTO_GAMES)){assert.ok(config.minigames[id],id+' is a real game');assert.ok(howToDemos(id,1).length>0,id+' stage 1');assert.ok(hasHowTo(id));}
 assert.equal(Object.keys(HOWTO_GAMES).length,9);
 assert.equal(hasHowTo('catchCriminal'),false);assert.deepEqual(howToDemos('catchCriminal',1),[]);
 assert.deepEqual(howToDemos('tennis',3),['tennis-lob']);assert.deepEqual(howToDemos('tennis',2),[]);
 assert.deepEqual(howToDemos('alpineRush',1,{league:true}),['ski-league-steer']);
 assert.deepEqual(howToAll('alpineRush'),['ski-lane','ski-jump','ski-duck','ski-league-steer','ski-league-boost','ski-league-trick']);
 assert.equal(new Set(howToAll('fireRescue')).size,howToAll('fireRescue').length,'replay lists each demo once');
});

test('how-to: flag and the once-per-stage memory in its own key',()=>{
 assert.equal(howToOn('?howTo=0'),false);assert.equal(howToOn('?howTo=1'),true);assert.equal(howToOn(''),true);assert.equal(howToOn('?kidUx=0'),true);
 const s=memory();
 assert.deepEqual(howToGate('soccer',1,{storage:s,search:'?howTo=0'}),{ids:[],key:null},'?howTo=0 shows nothing');
 const first=howToGate('soccer',1,{storage:s,search:''});assert.deepEqual(first.ids,['soccer-move','soccer-shoot']);assert.equal(first.key,'soccer:1');
 markHowToSeen(first.key,s);assert.ok(howToSeen('soccer:1',s));
 assert.deepEqual(howToGate('soccer',1,{storage:s,search:''}).ids,[],'shown once');
 assert.deepEqual(howToGate('fireRescue',3,{storage:s,search:''}).ids,['fire-ladder'],'each stage has its own memory');
 assert.equal(howToKey('alpineRush',1,{league:true}),'alpineRush:league:1');
 assert.deepEqual([...s.m.keys()],[HOWTO_STORAGE_KEY],'one separate key, not the island save');
 const broken=memory();broken.setItem(HOWTO_STORAGE_KEY,'{not json');assert.deepEqual(howToGate('soccer',1,{storage:broken,search:''}).ids.length,2);
 assert.doesNotThrow(()=>markHowToSeen('x:1',{getItem(){throw Error('denied');},setItem(){throw Error('denied');}}));
});

test('how-to: wired into the activity screens behind the flag, files in the offline download',async()=>{
 const activity=await read('ui/activity.mjs'),module=await read('ui/how-to.mjs');
 assert.match(activity,/from '\.\/how-to\.mjs\?v=island-v2-20261107-40'/);
 assert.match(activity,/if\(this\.requireBuilding\(id\)\)return;\n    if\(this\.howToBefore\(id,eventId,stageNumber,drill,rescue\)\)return;/,'launch asks the gate first');
 assert.match(activity,/howToBefore\(id,eventId,stageNumber,drill,rescue\)\{\n    if\(!howToOn\(\)/,'the flag is checked before anything else');
 assert.equal((activity.match(/if\(howToOn\(\)&&hasHowTo\(id\)\)/g)||[]).length,3,'replay button only with the flag on');
 assert.ok(!/innerHTML|eval\(|new Function/.test(module));
 const manifest=JSON.parse(await read('offline-manifest.json'));
 for(const id of used()){const p='assets/how-to-v1/'+id+'.svg';assert.ok(manifest.core.includes(p),p+' in core');assert.ok(manifest.files[p],p+' hashed');}
 assert.ok(manifest.shell.includes('ui/how-to.mjs'));
});

test('how-to in a real browser: gate, skip, auto-continue, once only, replay, and ?howTo=0',{skip:process.env.ISLAND_HOWTO_BROWSER!=='1',timeout:900000},async t=>{
 const defer=browserCleanup(t),shots=process.env.ISLAND_HOWTO_SHOTS;
 if(shots)await mkdir(shots,{recursive:true});
 const chromium=await islandChromium(),server=await serveIsland('/workout/island/');defer(()=>server.close());
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});defer(()=>browser.close());
 const open=async(t,query)=>{
  const close=browserCleanup(t);
  const context=await browser.newContext({viewport:{width:844,height:390},hasTouch:true,isMobile:true,deviceScaleFactor:1,serviceWorkers:'block'});close(()=>context.close());
  const audit=await installIslandCspMonitor(context);close(()=>audit.dispose());
  const page=await context.newPage(),errors=[],foreign=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push('console: '+m.text());});
  page.on('request',r=>{if(!r.url().startsWith(server.url)&&!/^(data|blob):/.test(r.url()))foreign.push(r.url());});
  await page.goto(server.url+'?dev=1'+query,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__island?.view.metrics().avatarLoaded,null,{timeout:120000});
  await page.evaluate(()=>{const {engine:e,ui,data}=window.__island;e.setAvatar({name:'בדיקה',created:true});e.skipTutorial();e.state.money=1000000;e.state.learning.required=false;
   for(const id of Object.keys(data.config.minigames)){const b=data.config.minigames[id]?.requiresBuilding;if(typeof b!=='string'||e.state.buildings.some(x=>x.typeId===b))continue;e.enableReadyBuilding();const lot=e.readyPlotForType(b);if(lot.ok)e.buildReadyPlot(lot.id);}
   e.save();ui.closeModal();});
  return {page,errors,foreign,audit};
 };
 const understood=async page=>{if(await page.locator('[data-action=game-understood]').count())await page.locator('[data-action=game-understood]').tap();};
 const leave=async page=>{await page.waitForFunction(()=>window.__island.games.current?.session,null,{timeout:60000});await page.waitForTimeout(1500);/* the game modal's own exit path (cleanup -> session.cancel) */await page.evaluate(()=>window.__island.ui.closeModal());await page.waitForFunction(()=>!window.__island.games.current);};
 const demoLoaded=page=>page.waitForFunction(()=>{const i=document.querySelector('.howto-overlay img');return i&&i.complete&&i.naturalWidth>0;},null,{timeout:15000});

 await t.test('default on: each of the nine games shows its demos before stage 1, skip launches the game, the second start goes straight in',async t=>{
  const {page,errors,foreign,audit}=await open(t,'');
  const games=await page.evaluate(()=>Object.keys(window.__island.data.config.minigames).filter(id=>window.__island.engine.registry.minigames.has(id)));
  const skipped=[];
  for(const id of ['soccer','streetSlam','tennis','islandRacing','alpineRush','fireRescue','alienDefense','navalDuel','boarDefense']){
   assert.ok(games.includes(id),id+' registered');
   await page.evaluate(id=>window.__island.games.start(id,undefined,1),id);await understood(page);
   await page.locator('.howto-overlay[data-howto=gate]').waitFor({timeout:15000});await demoLoaded(page);
   const state=await page.evaluate(()=>{const o=document.querySelector('.howto-overlay'),r=o.getBoundingClientRect(),f=o.querySelector('.howto-frame').getBoundingClientRect(),s=o.querySelector('.howto-skip').getBoundingClientRect();
    return {demo:o.dataset.demo,count:Number(o.dataset.howtoCount),cover:r.width===innerWidth&&r.height===innerHeight,frame:[f.width,f.height,f.top,f.bottom],skip:[s.width,s.height,s.bottom],text:o.innerText.trim(),game:Boolean(window.__island.games.current),top:document.elementFromPoint(s.x+s.width/2,s.y+s.height/2)?.closest('.howto-skip')!=null};},null);
   assert.equal(state.demo,howToDemos(id,1)[0]);assert.equal(state.count,howToDemos(id,1).length);
   assert.ok(state.cover,'covers the screen');assert.equal(state.text,'','no words on the demo screen');assert.equal(state.game,false,'the game waits');
   assert.ok(state.frame[0]>=380&&state.frame[2]>=0&&state.frame[3]<=390,'demo is large and on screen '+state.frame);
   assert.ok(state.skip[0]>=64&&state.skip[1]>=56&&state.skip[2]<=390&&state.top,'skip is big, on screen and on top');
   // A tap on the picture moves one demo on (SwiftShader is slow, so the two-loop timer may also have moved it meanwhile).
   if(state.count>1){
    const ids=howToDemos(id,1),before=ids.indexOf(await page.evaluate(()=>document.querySelector('.howto-overlay')?.dataset.demo));
    await page.locator('.howto-frame').tap();
    const after=await page.evaluate(()=>document.querySelector('.howto-overlay')?.dataset.demo??null);
    assert.ok(after===null?before===ids.length-1:ids.indexOf(after)>before,`tap moves on: ${ids[before]} -> ${after}`);
   }
   // force: the skip button pulses (CSS scale), so Playwright never sees it "stable"; a finger does not wait for that.
   // A screenshot in SwiftShader can outlast the 9 s timer, so it is taken after the skip proof, on the next start of a fresh stage.
   if(await page.locator('.howto-overlay').count()){
    const ok=await page.locator('[data-action=howto-skip]').tap({force:true,timeout:5000}).then(()=>true,()=>false);if(ok)skipped.push(id);
   }
   await page.waitForFunction(()=>!document.querySelector('.howto-overlay')&&document.querySelector('.game-screen'),null,{timeout:40000});
   await leave(page);
   const seen=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),HOWTO_STORAGE_KEY);assert.ok(seen.includes(id+':1'));
   await page.evaluate(id=>window.__island.games.start(id,undefined,1),id);await understood(page);
   await page.waitForFunction(()=>document.querySelector('.game-screen'),null,{timeout:15000});
   assert.equal(await page.locator('.howto-overlay').count(),0,id+' shows once');
   await leave(page);
  }
  assert.ok(skipped.length>=5,'the skip button launched the game: '+skipped);
  // A stage that brings a new mechanic, then the auto-continue (no touch at all).
  await page.evaluate(()=>window.__island.games.start('tennis',undefined,3));await understood(page);
  await page.locator('.howto-overlay[data-demo=tennis-lob]').waitFor({timeout:15000});await demoLoaded(page);
  const t0=Date.now();if(shots)await page.screenshot({path:path.join(shots,'gate-tennis-stage3.png')});
  await page.waitForFunction(()=>document.querySelector('.game-screen')&&!document.querySelector('.howto-overlay'),null,{timeout:40000});
  const waited=Date.now()-t0;assert.ok(waited>5000,'two loops (9 s) then the game starts by itself: '+waited);
  await leave(page);
  // Replay from the game home (icon button, no caption).
  await page.evaluate(()=>window.__island.games.gameHome('fireRescue'));
  const replay=page.locator('[data-action=howto-replay]');await replay.waitFor();
  assert.equal((await replay.innerText()).trim(),'','icon only');
  if(shots)await page.screenshot({path:path.join(shots,'home-fire-replay-button.png')});
  await replay.tap();await page.locator('.howto-overlay[data-howto=replay]').waitFor();await demoLoaded(page);
  assert.equal(await page.evaluate(()=>Number(document.querySelector('.howto-overlay').dataset.howtoCount)),howToAll('fireRescue').length);
  if(shots)await page.screenshot({path:path.join(shots,'replay-fire.png')});
  await page.locator('[data-action=howto-skip]').tap({force:true});
  await page.waitForFunction(()=>!document.querySelector('.howto-overlay'));
  assert.ok(await page.locator('[data-game-home=fireRescue]').count(),'replay closes back to the game home');
  assert.equal(await page.evaluate(()=>Boolean(window.__island.games.current)),false,'replay does not launch');
  assert.deepEqual(errors,[]);assert.deepEqual(foreign,[]);await audit.assertClean();
 });

 await t.test('?howTo=0: no demo, no button, the game launches at once as before',async t=>{
  const {page,errors,foreign,audit}=await open(t,'&howTo=0');
  for(const id of ['soccer','fireRescue','boarDefense']){
   await page.evaluate(id=>window.__island.games.start(id,undefined,1),id);await understood(page);
   await page.waitForFunction(()=>document.querySelector('.game-screen'),null,{timeout:15000});
   assert.equal(await page.locator('.howto-overlay').count(),0);await leave(page);
  }
  await page.evaluate(()=>window.__island.games.gameHome('soccer'));await page.locator('[data-game-home=soccer]').waitFor();
  assert.equal(await page.locator('[data-action=howto-replay]').count(),0);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),HOWTO_STORAGE_KEY),null);
  assert.equal(await page.locator('style[data-howto]').count(),0);
  assert.deepEqual(errors,[]);assert.deepEqual(foreign,[]);await audit.assertClean();
 });
});
