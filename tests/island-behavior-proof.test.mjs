// Behaviour proof v25.5 (29/11/2026). Roy on the phone, 22/11/2026: aliens "the regular fire goes through the ships ... I saw no laser fire at all";
// racing "a permanent caption about changing tyres ... a caption in the middle of the race about an overtake ... hides and disturbs"; ships "why does he
// talk during the game?". Fixed in v24.9, v25.2 and v25.4; a QA scan could not reproduce or cover them. This file measures them headlessly; the
// real-browser half (Chromium as a phone, real touch) runs with ISLAND_BEHAVIOR_BROWSER=1 (or =aliens,speech,racing) and needs PLAYWRIGHT_MODULE and
// CHROMIUM_PATH (workout/island/tests/behavior-proof-v25-5-browser.mjs; reports in workout/island/verification/behavior-proof-v25-5/).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {simulateAliens} from './helpers/alien-proof-sim.mjs';
import {chipFor,chipForPit,chipForCard,racingV249Flags} from '../workout/island/minigames/racing-v24-9.mjs';
import {toolVoiceEnabled} from '../workout/island/minigames/tool-voice-v255.mjs';
import {navalVoiceEnabled} from '../workout/island/minigames/naval-hud.mjs';
const island=new URL('../workout/island/',import.meta.url);
const src=p=>readFile(new URL(p,island),'utf8');

// ------------------------------------------------------------------ aliens
test('aliens: a regular round (cannon, wing, Vulcan) stops on its first ship and never comes out above a drawn ship, stages 1, 3, 5, 10',()=>{
 for(const level of [1,3,5,10])for(const gear of [{},{equipment:{weapon:2},permanentUpgrades:{laser:2}}]){
  const r=simulateAliens({level,seed:1,vulcanEvery:3,...gear}),tag=`stage ${level} ${JSON.stringify(gear)}`;
  assert.ok(r.plain.hitRounds>300,`${tag}: the autopilot hit ships (${r.plain.hitRounds})`);assert.ok(r.plain.vulcan>100,`${tag}: Vulcan rounds were fired too`);
  assert.equal(r.plain.multi,0,`${tag}: no regular round hit two ships`);assert.equal(r.plain.max,1);
  assert.equal(r.throughDrawn,0,`${tag}: no regular round came out above a drawn ship it went into: ${JSON.stringify(r.throughSample)}`);
  assert.ok(r.bonus.max<=4,`${tag}: a round fired under the laser bonus pierces at most 4 ships (${r.bonus.max})`);
 }
});
test('aliens: the drawn pass-through detector sees the v24.8 bug (?alienPierceFix=0 with the permanent laser)',()=>{
 const r=simulateAliens({level:1,seed:1,vulcanEvery:3,equipment:{weapon:2},search:'?alienPierceFix=0'});
 assert.ok(r.plain.multi>30,`v24.8: ${r.plain.multi} regular rounds hit two ships`);assert.ok(r.throughDrawn>30,`v24.8: ${r.throughDrawn} regular rounds came out above a drawn ship`);
});
test('aliens: where the laser runs today (not extended): wave 1 of every stage gets its token; waves 3 and 5 of stages 1-5 get no laser',()=>{
 for(const level of [1,2,3,4,5])for(const seed of [1,2]){
  const r=simulateAliens({level,seed,vulcanEvery:3}),w=n=>r.waves.find(x=>x.wave===n)||{laserSeconds:0,beamSeconds:0,laserTokens:0,from:[]};
  assert.equal(r.result?.outcome,'win',`stage ${level}: the autopilot finished the stage`);
  assert.equal(w(1).laserTokens,1,`stage ${level}: one laser token of its own in wave 1`);assert.deepEqual(w(1).from,['gift']);
  assert.ok(w(1).laserSeconds>=5&&w(1).beamSeconds>=5,`stage ${level}: wave 1 laser ${w(1).laserSeconds} s, beam ${w(1).beamSeconds} s`);
  for(const n of [3,5])assert.equal(w(n).laserSeconds+w(n).beamSeconds,0,`stage ${level}: wave ${n} has no laser today (${JSON.stringify(w(n))}); update this test if the laser is extended`);
 }
 const ten=simulateAliens({level:10,seed:1,vulcanEvery:3});assert.ok(ten.waves.some(w=>w.from.includes('rotation')),'stage 10: the bonus rotation reaches the laser too');
});

// ------------------------------------------------------------------ speech
test('speech: switches. Ships and the tool pickers are silent during play by default; ?navalVoice=1 and ?toolVoice=1 bring the sentences back',()=>{
 assert.equal(navalVoiceEnabled(''),false);assert.equal(navalVoiceEnabled('?navalVoice=1'),true);
 assert.equal(toolVoiceEnabled(''),false);assert.equal(toolVoiceEnabled('?toolVoice=1'),true);assert.equal(toolVoiceEnabled('?toolVoice=0'),false);
});
test('speech: every speech call in the game code is behind a voice switch or on a card (no speech during play by default)',async()=>{
 const dir=new URL('minigames/',island),found=[];
 for(const f of (await readdir(dir)).filter(f=>f.endsWith('.mjs'))){const text=await readFile(new URL(f,dir),'utf8');
  text.split('\n').forEach((line,i)=>{if(/(kidSpeak|speechSynthesis\.speak|\bspeak)\(/.test(line)&&!/^\s*(import|\/\/|\*|\/\*\*)/.test(line)&&!/export function/.test(line))found.push({f,i:i+1,line:line.trim().slice(0,160),guard:text.split('\n').slice(Math.max(0,i-2),i+1).join(' ')});});}
 const allowed=({f,line,guard})=>(f==='naval-hud.mjs'&&/voice&&/.test(guard))||/toolVoiceEnabled\(\)/.test(guard)||(f==='catch-kid-practice.mjs'/* the practice card before the chase, a "listen" button */)||(f==='catch-session6.mjs'&&/mountCatchPractice/.test(line));
 const bad=found.filter(x=>!allowed(x)).map(({f,i,line})=>({f,i,line}));assert.deepEqual(bad,[],'speech calls outside a switch or a card');
 assert.ok(found.length>=4,'the scan found the known call sites: '+found.map(x=>x.f).join(', '));
});

// ------------------------------------------------------------------ racing
test('racing: nothing about tyres before the pit lane, and the quiet chips are an icon and a number, no words',async()=>{
 const flags=racingV249Flags('');assert.equal(flags.tyreHud,'pit');assert.equal(flags.text,'corner');
 assert.equal(chipForPit({car:'player',type:'pitAnnounce'}),null,'the stop armed a lap ahead shows nothing');assert.equal(chipForPit({car:'rival-3',type:'pitIn'}),null);
 const session=await src('minigames/racing-session.mjs');
 const rule=/chipLine=c=>quiet\?\(c\.icon\+' '\+String\(c\.text\)\.replace\(\/\[\^\\d:\.\+\\\/-\]\+\/g,' '\)\.trim\(\)\)\.trim\(\)/;assert.match(session,rule,'the session writes a chip as its icon and its digits when the screen is quiet');
 const quiet=c=>(c.icon+' '+String(c.text).replace(/[^\d:.+\/-]+/g,' ').trim()).trim();
 const chips=['up','down','lap','fastest','ers','pickup','boostPad','offroad','recover','pitIn','pitChange','pitDone','pitCancel','drift','draft'].map(k=>chipFor(k,k==='up'?'3':''));
 chips.push(chipForCard({kind:'up',title:'עלית למקום 4'}),chipForCard({kind:'lap',title:'הקפה אחרונה'}),chipForCard({kind:'fastest',sub:'1:02.4'}));
 for(const c of chips.filter(Boolean))assert.doesNotMatch(quiet(c),/[\u0590-\u05FFa-zA-Z]/,'a quiet chip has no letters: '+quiet(c));
});

// ------------------------------------------------------------------ the real browser (opt-in: slow, SwiftShader)
const browser=process.env.ISLAND_BEHAVIOR_BROWSER;
const parts=browser?(browser==='1'?['aliens','speech','racing']:browser.split(',')):[];
for(const proof of parts)test(`real browser: PROOF=${proof} (workout/island/tests/behavior-proof-v25-5-browser.mjs)`,{timeout:4*3600*1000},()=>{
 const script=fileURLToPath(new URL('tests/behavior-proof-v25-5-browser.mjs',island));
 const run=spawnSync(process.execPath,[script],{env:{...process.env,PROOF:proof},encoding:'utf8',maxBuffer:64*1024*1024,timeout:4*3600*1000});
 assert.equal(run.status,0,`PROOF=${proof} failed:\n${(run.stdout||'').slice(-3000)}\n${(run.stderr||'').slice(-3000)}`);
});
