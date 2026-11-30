import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,statSync} from 'node:fs';
import {resolve,relative} from 'node:path';
import {execFileSync} from 'node:child_process';
import {bundle,repository,BASE} from '../sim/prepare.mjs';
const target=process.env.PATCHED_REPO;
function files(dir){return readdirSync(dir).flatMap(x=>{const p=resolve(dir,x);return statSync(p).isDirectory()?files(p):[p];});}
test('delivery adds only files in the authorized directory and stays within 40 files and 5 MB',()=>{
 const added=execFileSync('git',['diff','--name-status',BASE],{cwd:repository,encoding:'utf8'}).trim().split('\n').filter(Boolean);
 assert.ok(added.length);for(const row of added){assert.ok(row.startsWith('A\tworkout/island/design/kids-levels-patches-v1/'),row);}
 const all=files(bundle);assert.ok(all.length<=40,all.length);assert.ok(all.reduce((n,p)=>n+statSync(p).size,0)<=5_000_000);
 for(const p of all)assert.doesNotMatch(readFileSync(p,'utf8'),/[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff]/,relative(bundle,p));
});
test('both rollback paths reproduce pinned config values and profiles remain unchanged',async()=>{
 assert.ok(target,'PATCHED_REPO required');
 const {pathToFileURL}=await import('node:url');
 const {applyKidsLevel}=await import(pathToFileURL(resolve(target,'workout/island/minigames/kids-level.mjs')));
 const raw=JSON.parse(readFileSync(resolve(target,'workout/island/data/config.json'),'utf8'));
 const original=execFileSync('git',['show',`${BASE}:workout/island/minigames/kids-level.mjs`],{cwd:repository,encoding:'utf8'});
 const before=await import('data:text/javascript;base64,'+Buffer.from(original).toString('base64'));
 assert.deepEqual(applyKidsLevel(structuredClone(raw),'?kidsLevel=0'),raw);
 assert.deepEqual(applyKidsLevel(structuredClone(raw),'?kidsPatches=0'),before.applyKidsLevel(structuredClone(raw),''));
 const tuned=applyKidsLevel(structuredClone(raw),'');const snapshot=structuredClone(tuned);assert.equal(applyKidsLevel(tuned,''),tuned);assert.deepEqual(tuned,snapshot);
 const bots=readFileSync(resolve(target,'workout/island/tools/kids-level-bots.mjs'),'utf8');
 const oldBots=execFileSync('git',['show',`${BASE}:workout/island/tools/kids-level-bots.mjs`],{cwd:repository,encoding:'utf8'});
 assert.equal(bots.match(/export const PROFILES=([^;]+);/)[1],oldBots.match(/export const PROFILES=([^;]+);/)[1]);
});
