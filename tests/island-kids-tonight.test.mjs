// v25.5 kids session: every stage open by default (`?openStages=0` restores the locks) and no daily learning
// mission by default (`?morningLearning=1` restores it). Engine rules run always; the browser part needs
// ISLAND_CSP_BROWSER=1 (Playwright, SwiftShader, touch, 844x390, a fresh save).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {loadData} from '../workout/island/engine/load-data.mjs';
import {createEngine} from '../workout/island/engine/engine.mjs';
import {openStagesOn,morningLearningOn,readOpenStars,recordOpenStars,OPEN_STAGES_KEY} from '../workout/island/kids-tonight.mjs';
import {gameAvailability} from '../workout/island/activity/availability.mjs';
import {fireBonusUnlocked} from '../workout/island/minigames/fire-bonus.mjs';
import {browserCleanup,serveIsland,islandChromium,installIslandCspMonitor} from './helpers/island-browser.mjs';

const data=await loadData(new URL('../workout/island/',import.meta.url),async url=>({ok:true,json:async()=>JSON.parse(await readFile(url,'utf8'))}));
const DAY=86400000;
/** Runs fn as if the island page had this query string (undefined: not a page at all). */
function withPage(search,fn){
  const had=Object.getOwnPropertyDescriptor(globalThis,'location');
  if(search===undefined)delete globalThis.location;else Object.defineProperty(globalThis,'location',{value:{search},configurable:true,writable:true});
  try{return fn();}finally{if(had)Object.defineProperty(globalThis,'location',had);else delete globalThis.location;}
}
function fixture(){
  const values=new Map();let time=Date.UTC(2026,10,29,12);
  const storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};
  const make=()=>createEngine(data,{storage,now:()=>time});
  return {make,storage,values,advance:ms=>time+=ms};
}
/** The real game record with a stub session, so a stage can be started and finished without a canvas. */
function stub(engine,id){
  const original=engine.registry.minigames.get(id);
  engine.registry.minigames.set(id,{...original,availability:original.availability,start:ctx=>{engine.lastContext=ctx;return {dispose(){}};},onResult:raw=>raw});
}

test('flags: stages open and no daily mission in a page; outside a page the earlier rules stay',()=>{
  assert.equal(openStagesOn(''),true);assert.equal(openStagesOn('?dev=1'),true);assert.equal(openStagesOn('?openStages=0'),false);assert.equal(openStagesOn('?openStages=1'),true);
  assert.equal(morningLearningOn(''),false);assert.equal(morningLearningOn('?morningLearning=0'),false);assert.equal(morningLearningOn('?morningLearning=1'),true);
  withPage(undefined,()=>{assert.equal(openStagesOn(),false);assert.equal(morningLearningOn(),true);});
  withPage('',()=>{assert.equal(openStagesOn(),true);assert.equal(morningLearningOn(),false);});
  withPage('?openStages=0&morningLearning=1',()=>{assert.equal(openStagesOn(),false);assert.equal(morningLearningOn(),true);});
});

test('early stars live beside the save and reject anything that is not 1 to 3 stars of a stage',()=>{
  const {storage,values}=fixture();
  assert.deepEqual(readOpenStars(storage),{});
  assert.equal(recordOpenStars(storage,'tennis',7,2),2);assert.equal(recordOpenStars(storage,'tennis',7,1),0);assert.equal(recordOpenStars(storage,'tennis',7,3),1);
  assert.equal(recordOpenStars(storage,'tennis',0,3),0);assert.equal(recordOpenStars(storage,'tennis',2,4),0);
  assert.deepEqual(readOpenStars(storage),{tennis:{7:3}});
  values.set(OPEN_STAGES_KEY,'{"version":1,"stars":{"tennis":{"7":9,"x":1,"3":2}}}');assert.deepEqual(readOpenStars(storage),{tennis:{3:2}});
  values.set(OPEN_STAGES_KEY,'broken');assert.deepEqual(readOpenStars(storage),{});
});

test('open stages: any stage of any game starts on a fresh save, and an early win pays without touching the progress',()=>{
  const f=fixture();
  withPage('',()=>{
    const engine=f.make();engine.setAvatar({name:'בדיקה',created:true});engine.skipTutorial();
    for(const id of Object.keys(data.config.minigameLevels)){
      assert.equal(gameAvailability(engine.state,data.config,id).ok,true,id+' needs no building');
      stub(engine,id);
      const last=data.config.minigames[id].levels.length;
      const run=engine.startMinigame(id,{level:last});assert.equal(run.ok,true,id+' last stage starts: '+run.reason);run.cancel();
      assert.equal(engine.startMinigame(id,{level:last+1}).ok,false,id+' has no stage after the last');
    }
    assert.equal(fireBonusUnlocked('targets',5,1),true);assert.equal(fireBonusUnlocked('interior',1,1),true);
    const before=structuredClone(engine.state.minigameProgress),money=engine.state.money;
    assert.equal(engine.startMinigame('tennis',{level:7}).ok,true);
    const done=engine.lastContext.finish({outcome:'win',score:321,money:9,stars:3});
    assert.equal(done.ok,true);assert.equal(done.result.stars,3);assert.equal(done.result.stage,7);
    assert.equal(engine.state.money,money+9,'coins are saved as usual');assert.equal(engine.state.highScores.tennis,321,'the high score is saved as usual');
    assert.deepEqual(engine.state.minigameProgress,before,'the saved stage progress is untouched');
    assert.deepEqual(engine.openStages.stars('tennis'),{7:3},'the stars of the early stage are kept beside the save');
    // The frontier stage still advances the saved progress exactly as before.
    assert.equal(engine.startMinigame('tennis',{level:1}).ok,true);assert.equal(engine.lastContext.finish({outcome:'win',score:5,money:1,stars:2}).ok,true);
    assert.equal(engine.state.minigameProgress.tennis.stage,2);assert.equal(engine.state.minigameProgress.tennis.stars[0],2);
    assert.equal(engine.save().ok,true);
    const again=f.make();assert.equal(again.storageStatus.ok,true,'the save written after an early win loads');
    assert.equal(again.state.minigameProgress.tennis.stage,2);assert.equal(again.state.money,money+10);
  });
  // The same save with the locks back: nothing of the early run shows or opens.
  withPage('?openStages=0',()=>{
    const engine=f.make();stub(engine,'tennis');stub(engine,'catchCriminal');
    assert.equal(gameAvailability(engine.state,data.config,'tennis').ok,false);
    assert.equal(engine.startMinigame('tennis',{level:2}).reason,'minigame.tennis.locked');
    assert.equal(engine.startMinigame('catchCriminal',{level:3}).reason,'minigame.stageLockedReason');
    assert.deepEqual(engine.openStages.stars('tennis'),{});
    assert.equal(fireBonusUnlocked('targets',5,1),false);
  });
});

test('ski league: a stage past the frontier is an early run that leaves the league as saved',()=>{
  const f=fixture();
  withPage('',()=>{
    const engine=f.make(),league=engine.alpineLeague;if(!league.enabled())return;
    const frontier=league.state.stage,setup=league.setup(12);
    assert.ok(setup,'stage 12 can be set up');assert.equal(setup.early,true);assert.equal(setup.firstPass,false);assert.equal(league.state.stage,frontier);
    assert.equal(league.setup(frontier).early,undefined,'the frontier stage is a regular league run');
  });
  withPage('?openStages=0',()=>{const league=f.make().alpineLeague;if(league.enabled())assert.equal(league.setup(12),null);});
});

test('daily learning mission: no lock on the games by default, the lock returns with ?morningLearning=1',()=>{
  const f=fixture();
  const second=search=>withPage(search,()=>{const engine=f.make();return engine.learningStatus();});
  withPage('',()=>{const engine=f.make();assert.equal(engine.state.learning.required,true);engine.save();});
  f.advance(2*DAY);
  const off=second('');assert.equal(off.locked,false);assert.equal(off.complete,false,'rounds are still counted');assert.equal(off.firstDay,false);
  assert.equal(second('?morningLearning=1').locked,true);
  assert.equal(second(undefined).locked,true,'outside a page the earlier rule stays');
});

const enabled=process.env.ISLAND_CSP_BROWSER==='1';
const GAMES=Object.keys(data.config.minigameLevels);
async function open(t,query=''){
  const defer=browserCleanup(t);
  const chromium=await islandChromium(),server=await serveIsland('/workout/island/');
  defer(()=>server.close());
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,
    args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  defer(()=>browser.close());
  const context=await browser.newContext({viewport:{width:844,height:390},hasTouch:true,isMobile:true,deviceScaleFactor:1,serviceWorkers:'block'});
  defer(()=>context.close());
  const audit=await installIslandCspMonitor(context);
  defer(()=>audit.dispose());
  const page=await context.newPage(),errors=[];page.setDefaultTimeout(180000);page.on('pageerror',e=>errors.push(e.message));await audit.attachPage(page);
  await page.addInitScript(()=>{try{localStorage.setItem('island.sound','off');}catch{}});
  await page.goto(server.url+'?dev=1&quality=low&autodownload=0'+query,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__island?.view.metrics().avatarLoaded);
  // A fresh save, one day after the first day (the daily mission exempts the first day), a child of eight (questions before a new building start at six).
  await page.evaluate(()=>{
    const {engine:e,ui,data}=window.__island;e.setAvatar({name:'בדיקה',created:true});e.skipTutorial();data.featureFlags.events=false;
    e.state.learning.startDay='2020-01-01';e.learningV2?.setAge(8);for(const id of Object.keys(data.config.minigameLevels))if(!e.state.instructionsSeen.includes(id))e.state.instructionsSeen.push(id);
    ui.closeModal();
  });
  const stageMap=id=>page.evaluate(id=>{
    const {games,ui}=window.__island;games.stages(id);
    const modal=ui.modalRoot.querySelector('.modal'),buttons=[...ui.modalRoot.querySelectorAll('.stage-map:not(.soccer-league-matches) [data-action=stage-play]')];
    return {map:modal?.dataset.stageMap||null,daily:Boolean(ui.modalRoot.querySelector('[data-daily-mission]')),total:buttons.length,disabled:buttons.filter(b=>b.disabled).length};
  },id);
  return {page,stageMap,async clean(){assert.deepEqual(errors,[]);await audit.assertClean();}};
}

test('browser, fresh save: every stage of every game can be picked and no learning window stands in the way',{skip:!enabled,timeout:600000},async t=>{
  const f=await open(t),{page}=f;
  const city=await page.evaluate(()=>{
    const {engine:e,ui}=window.__island,visible=n=>Boolean(n&&n.getClientRects().length);
    return {locked:e.learningStatus().locked,panel:visible(ui.root.querySelector('.learning-daily-panel')),button:visible(ui.root.querySelector('[data-action=daily-mission]')),
      quick:visible(ui.root.querySelector('[data-action=quick-learning]')),games:visible(ui.root.querySelector('[data-action=quick-games]')),modals:ui.modalRoot.children.length,buildings:e.state.buildings.map(b=>b.typeId)};
  });
  assert.deepEqual({locked:city.locked,panel:city.panel,button:city.button,quick:city.quick,modals:city.modals},{locked:false,panel:false,button:false,quick:false,modals:0},'the city shows no daily mission');
  assert.equal(city.games,true,'the games button stays');
  // Entering a game from the games menu goes straight to its stages.
  await page.evaluate(()=>window.__island.games.gameHome('tennis'));
  await page.locator('[data-game-home=tennis] [data-action=game-play]').click();
  await page.locator('[data-stage-map=tennis]').waitFor();
  assert.equal(await page.locator('[data-daily-mission]').count(),0);
  for(const id of GAMES){
    const levels=id==='soccer'?0:data.config.minigames[id].levels.length,map=await f.stageMap(id);
    assert.equal(map.daily,false,id+': no daily mission window');
    if(id==='streetSlam'&&map.map!==id)continue;
    assert.equal(map.map,id,id+': the stage map opens without its building');
    if(id==='soccer')continue;
    assert.deepEqual({total:map.total,disabled:map.disabled},{total:levels,disabled:0},id+': all stages are buttons');
  }
  // Soccer: three leagues of five, every league chip and every match.
  await f.stageMap('soccer');
  const chips=page.locator('[data-action=soccer-league-chip]');assert.equal(await chips.count(),data.config.minigames.soccer.league.leagues.length);
  assert.equal(await page.locator('[data-action=soccer-league-chip]:disabled').count(),0);
  assert.equal(await page.locator('.soccer-league').getAttribute('data-league'),'1','the league the save reached is shown first');
  await chips.last().click();
  assert.equal(await page.locator('.soccer-league-matches [data-action=stage-play]:not(:disabled)').count(),data.config.minigames.soccer.league.matchesPerLeague);
  // Fire: the bonus missions after the campaign are open too.
  await f.stageMap('fireRescue');
  assert.ok(await page.locator('[data-action=fire-bonus-play]').count()>0);assert.equal(await page.locator('[data-action=fire-bonus-play]:disabled').count(),0);
  // Ski league: six themes, thirty stages.
  await f.stageMap('alpineRush');
  await page.locator('[data-alpine-league] [data-action=alpine-league-theme]').first().waitFor();
  assert.equal(await page.locator('[data-action=alpine-league-theme]:disabled').count(),0);
  await page.locator('[data-action=alpine-league-theme]').last().click();
  await page.locator('[data-action=alpine-league-stage][data-n="30"]').waitFor();
  assert.equal(await page.locator('[data-action=alpine-league-stage]:disabled').count(),0);
  // A new building asks no question.
  const built=await page.evaluate(()=>{
    const {engine:e,ui}=window.__island;ui.closeModal();e.state.money=5000;
    const plot=e.readyPlots().find(row=>row.ok&&row.typeId==='house')||e.readyPlots().find(row=>row.ok);
    const asked=ui.learningInterface.beforeBuild?.({typeId:plot.typeId,x:plot.x,z:plot.z,plotId:plot.id},()=>{})===true;
    return {asked,needs:e.learningV2?.needsBuildingQuestion(plot.typeId),result:e.buildReadyPlot(plot.id),window:Boolean(ui.modalRoot.querySelector('.learning-screen'))};
  });
  assert.equal(built.needs,true,'the earlier rule would have asked a question here');
  assert.deepEqual({asked:built.asked,ok:built.result.ok,window:built.window},{asked:false,ok:true,window:false});
  // A late stage of a game whose building was never built really starts, and leaving it keeps the save as it was.
  const before=await page.evaluate(()=>JSON.stringify(window.__island.engine.state.minigameProgress));
  await page.evaluate(()=>window.__island.games.stages('tennis'));
  await page.locator('[data-stage-map=tennis] [data-action=stage-play][data-stage="12"]').click();
  await page.waitForFunction(()=>window.__island.engine.isMinigameActive()&&window.__island.games.current?.session);
  assert.equal(await page.locator('.modal[data-stage="12"], .game-screen[data-stage="12"], [data-stage="12"].modal').count()>0||await page.evaluate(()=>window.__island.games.current!==null),true);
  await page.evaluate(()=>{window.__island.games.current.cancel();window.__island.ui.closeModal();});
  assert.equal(await page.evaluate(()=>JSON.stringify(window.__island.engine.state.minigameProgress)),before);
  await f.clean();
});

test('browser, boar island: every level card is a button',{skip:!enabled,timeout:600000},async t=>{
  const f=await open(t),{page}=f;
  await page.evaluate(()=>window.__island.games.launch('boarDefense',undefined,1));
  const frame=page.frameLocator('iframe.boar-game-frame');
  assert.match(await page.locator('iframe.boar-game-frame').getAttribute('src'),/[?&]openStages=1(&|$)/);
  await frame.locator('#start').click({timeout:240000});
  await frame.locator('.levels-choice').first().waitFor();
  assert.ok(await frame.locator('.levels-choice').count()>=10);assert.equal(await frame.locator('.levels-choice:disabled').count(),0);
  await f.clean();
});

test('browser, ?openStages=0&morningLearning=1: the locks and the daily mission are back',{skip:!enabled,timeout:600000},async t=>{
  const f=await open(t,'&openStages=0&morningLearning=1'),{page}=f;
  const city=await page.evaluate(()=>{
    const {engine:e,ui}=window.__island,visible=n=>Boolean(n&&n.getClientRects().length);
    return {locked:e.learningStatus().locked,button:Boolean(ui.root.querySelector('.learning-daily-panel:not([hidden]) [data-action=daily-mission]')),quick:visible(ui.root.querySelector('[data-action=quick-learning]'))};
  });
  assert.deepEqual(city,{locked:true,button:true,quick:true});
  // Entering a game first asks for the daily mission.
  assert.equal((await f.stageMap('catchCriminal')).daily,true);
  const asked=await page.evaluate(()=>{
    const {engine:e,ui}=window.__island;ui.closeModal();e.state.money=5000;
    const plot=e.readyPlots().find(row=>row.ok&&row.typeId==='house')||e.readyPlots().find(row=>row.ok);
    return e.buildReadyPlot(plot.id).reason;
  });
  assert.equal(asked,'learning.v2.cityQuestion','a new building asks its question again');
  // With the parent switch off the stage locks are the earlier ones: one open stage, and a game waits for its building.
  await page.evaluate(()=>window.__island.engine.setLearningRequired(false));
  const catchMap=await f.stageMap('catchCriminal');
  assert.deepEqual({map:catchMap.map,total:catchMap.total,disabled:catchMap.disabled},{map:'catchCriminal',total:data.config.minigames.catchCriminal.levels.length,disabled:data.config.minigames.catchCriminal.levels.length-1});
  assert.equal((await f.stageMap('tennis')).map,null,'tennis waits for its court');
  assert.equal(await page.evaluate(()=>window.__island.engine.startMinigame('catchCriminal',{level:3}).reason),'minigame.stageLockedReason');
  await f.stageMap('alpineRush');
  await page.locator('[data-alpine-league] [data-action=alpine-league-theme]').first().waitFor();
  assert.equal(await page.locator('[data-action=alpine-league-theme]:disabled').count(),5);
  await page.evaluate(()=>window.__island.games.launch('boarDefense',undefined,1));
  assert.doesNotMatch(await page.locator('iframe.boar-game-frame').getAttribute('src'),/openStages/);
  await f.clean();
});
