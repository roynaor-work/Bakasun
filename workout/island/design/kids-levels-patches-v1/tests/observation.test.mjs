import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=process.env.PATCHED_REPO;
const u=p=>pathToFileURL(resolve(root,p));
const {createAlienModel}=await import(u('workout/island/minigames/alien-flight-model.mjs'));
const {seededRandom}=await import(u('workout/island/minigames/context.mjs'));
const {applyKidsLevel}=await import(u('workout/island/minigames/kids-level.mjs'));
const config=applyKidsLevel(JSON.parse(readFileSync(u('workout/island/data/config.json'),'utf8')),'?kidsPatches=0').minigames;
test('cheap read-only hit counter matches the full snapshot without changing seeded combat',()=>{
 const a=createAlienModel({config,balance:config.alienDefense,level:30,random:seededRandom(7),completion:'waves',roundChoices:false});
 const b=createAlienModel({config,balance:config.alienDefense,level:30,random:seededRandom(7),completion:'waves',roundChoices:false});
 for(let frame=0;frame<30*12;frame++){
  const input={firing:true,vulcan:true,moveX:Math.sin(frame/30)};
  a.update(1/30,input);b.update(1/30,input);
  assert.equal(a.playerHits,b.snapshot().playerHits);
 }
 assert.deepEqual(a.snapshot(),b.snapshot());
 assert.throws(()=>{a.playerHits=99;},TypeError);
});
