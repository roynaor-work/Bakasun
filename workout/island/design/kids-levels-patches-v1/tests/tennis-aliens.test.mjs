import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
const repo=process.env.PATCHED_REPO;
if(!repo)throw Error('PATCHED_REPO must point to a clean copy with the patches applied');
const {applyKidsLevel}=await import(pathToFileURL(path.join(repo,'workout/island/minigames/kids-level.mjs')));
const {tuneRacketsSpace}=await import(pathToFileURL(path.join(repo,'workout/island/minigames/kids-rackets-space.mjs')));
const original=()=>JSON.parse(readFileSync(path.join(repo,'workout/island/data/config.json'),'utf8'));
test('both rollback URLs preserve the previous arm',()=>{
 const legacy=original();assert.deepEqual(applyKidsLevel(original(),'?kidsLevel=0'),legacy);
 const previous=applyKidsLevel(original(),'?kidsPatches=0');
 assert.equal(previous.minigames.tennis.levels[29].power,1.02);
 assert.equal(previous.minigames.alienDefense.levels[29].lives,6);
 const tuned=applyKidsLevel(original(),'');
 assert.ok(tuned.minigames.tennis.levels[29].power<previous.minigames.tennis.levels[29].power);
 assert.ok(tuned.minigames.alienDefense.levels[29].boltSpeed<previous.minigames.alienDefense.levels[29].boltSpeed);
});
test('tuning preserves stages 1 through 20 and keeps late-stage hazards',()=>{
 const games=applyKidsLevel(original(),'?kidsPatches=0').minigames,before=structuredClone(games);
 tuneRacketsSpace(games);
 assert.deepEqual(games.tennis.levels.slice(0,20),before.tennis.levels.slice(0,20));
 assert.deepEqual(games.alienDefense.levels.slice(0,27),before.alienDefense.levels.slice(0,27));
 assert.ok(games.tennis.levels[29].cornerChance>0);
 assert.ok(games.tennis.levels[29].dropChance>0);
 assert.ok(games.alienDefense.stageBehaviors[29].bulletCap>=8);
 assert.ok(games.alienDefense.levels[29].bossLives>=80);
});
test('applying kids tuning twice never adds another life',()=>{
 const c=applyKidsLevel(original(),''),once=structuredClone(c);applyKidsLevel(c,'');assert.deepEqual(c,once);
});
test('current tennis adapter reaches a deterministic real match result',async()=>{
 const {makeCurrentTennis}=await import('../sim/tennis-current.mjs'),play=await makeCurrentTennis(repo);
 const profile={id:'k9',age:9,reaction:.4,noise:.6,miss:.15};
 const args={config:applyKidsLevel(original(),''),stage:1,seed:11,profile};
 const first=play(args),again=play(args);
 assert.deepEqual(first,again);
 assert.doesNotMatch(first.note,/timeout/);
 assert.ok(first.seconds>0);
 assert.ok(first.hazards>=16);
});
