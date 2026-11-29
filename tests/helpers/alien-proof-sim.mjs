// Behaviour proof v25.5 (29/11/2026): a headless autopilot for the aliens game, read-only around the real model (alien-flight-model.mjs) with the shipped
// config after the kids level (kids-level.mjs). It steers to a falling laser token, else under the fullest column, holds the cannon (and the Vulcan in
// turns when asked), and records per round (cannon, wing and Vulcan) the ships it hit and whether the laser bonus ran when it was fired, and per wave the
// laser seconds and the lit beam seconds.
// Drawn contact: a round whose centre sits inside the drawn disc of a ship (alien-view.mjs: pixels = min(cap, radius*2*H/480*1.65), screen 844x390)
// and is later still flying above that ship has gone through it on the screen ("throughDrawn").
import {readFile} from 'node:fs/promises';
import {createAlienModel} from '../../workout/island/minigames/alien-flight-model.mjs';
import {seededRandom} from '../../workout/island/minigames/context.mjs';
import {applyKidsLevel} from '../../workout/island/minigames/kids-level.mjs';
const raw=await readFile(new URL('../../workout/island/data/config.json',import.meta.url),'utf8');
export function aliensConfig(search=''){return applyKidsLevel(JSON.parse(raw),search).minigames;}
const W=844,H=390;
export function simulateAliens({level=1,seed=1,search='',equipment={},permanentUpgrades={},vulcanEvery=0,seconds=240,dt=1/60}={}){
 globalThis.location={search};
 const config=aliensConfig(search),balance=structuredClone(config.alienDefense);
 const model=createAlienModel({config,balance,level,random:seededRandom(seed*7919+level),equipment,permanentUpgrades,completion:'waves',roundChoices:false});
 model.hull={pxPerUnit:H/config.height};
 const live=new Map(),rounds={plain:[],bonus:[]},waves=new Map(),throughDrawn=[],tokens=new Set();let t=0;
 const wv=n=>{if(!waves.has(n))waves.set(n,{wave:n,seconds:0,laserSeconds:0,beamSeconds:0,laserTokens:0,laserTaken:0,from:[]});return waves.get(n);};
 const drawnR=a=>Math.min(a.boss?100:62,a.radius*2*H/config.height*1.65)/2;
 while(t<seconds&&!model.result){
  const tok=model.pickups.find(d=>d.kind===1)||model.pickups[0];let target;
  if(tok)target=tok.x;else{const cols=new Map();for(const a of model.aliens)if(a.y>0){const k=Math.round(a.x/20);cols.set(k,(cols.get(k)||[]).concat(a));}
   let best=null;for(const list of cols.values()){const x=list.reduce((s,a)=>s+a.x,0)/list.length,score=list.length*100-Math.abs(x-model.player.x);if(!best||score>best.score)best={x,score};}target=best?best.x:model.player.x;}
  const vulcan=vulcanEvery>0&&Math.floor(t/vulcanEvery)%2===1,before=model.laserTime>0;
  model.update(dt,{moveX:0,firing:!vulcan,vulcan,flight:true,x:target});t+=dt;
  const w=wv(model.wave);w.seconds+=dt;if(model.laserTime>0)w.laserSeconds+=dt;if(model.laserBurst?.left>0)w.beamSeconds+=dt;
  for(const d of model.pickups)if(d.kind===1&&!tokens.has(d)){tokens.add(d);w.laserTokens++;}
  if(!before&&model.laserTime>0){w.laserTaken++;w.from.push(Math.abs(model.laserMax-8)<.01?'gift':'rotation');}
  for(const s of model.shots){if(s.kind===2||live.has(s))continue;live.set(s,{bonus:model.laserTime>0,vulcan:Boolean(s.vulcan),wing:Boolean(s.wing),inside:new Map()});}
  for(const [s,rec] of live){
   if(!model.shots.includes(s)){(rec.bonus?rounds.bonus:rounds.plain).push({hit:s.hitIds?s.hitIds.size:0,vulcan:rec.vulcan,wing:rec.wing});live.delete(s);continue;}
   for(const a of model.aliens){const dx=(s.x-a.x)*W/config.width,dy=(s.y-a.y)*H/config.height;if(Math.hypot(dx,dy)<drawnR(a)*.8&&!rec.inside.has(a.id))rec.inside.set(a.id,a);}
   if(!rec.bonus)for(const [id,a] of rec.inside)if(model.aliens.includes(a)&&(a.y-s.y)*H/config.height>drawnR(a)+2){throughDrawn.push({t:+t.toFixed(2),wave:model.wave,vulcan:rec.vulcan,wing:rec.wing});rec.inside.delete(id);}
  }
 }
 const sum=a=>({rounds:a.length,hitRounds:a.filter(r=>r.hit>0).length,multi:a.filter(r=>r.hit>=2).length,max:Math.max(0,...a.map(r=>r.hit)),vulcan:a.filter(r=>r.vulcan).length,wing:a.filter(r=>r.wing).length});
 const r2=n=>+n.toFixed(2);
 return {level,seed,result:model.result,time:r2(t),plain:sum(rounds.plain),bonus:sum(rounds.bonus),throughDrawn:throughDrawn.length,throughSample:throughDrawn.slice(0,5),
  waves:[...waves.values()].map(w=>({...w,seconds:r2(w.seconds),laserSeconds:r2(w.laserSeconds),beamSeconds:r2(w.beamSeconds)})),laserSeen:model.snapshot().laserSeen};
}
