import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {bundle,repository,BASE} from '../sim/prepare.mjs';
test('offline manifest includes every added runtime module and updates only changed file hashes',()=>{
 const root=process.env.PATCHED_REPO;assert.ok(root);
 const path='workout/island/offline-manifest.json';
 const original=JSON.parse(execFileSync('git',['show',`${BASE}:${path}`],{cwd:repository,encoding:'utf8'}));
 const actual=JSON.parse(readFileSync(resolve(root,path),'utf8')),changed=new Set();
 for(const file of readdirSync(resolve(bundle,'patches')).filter(f=>f.endsWith('.patch')&&!f.startsWith('006-'))){
  for(const match of readFileSync(resolve(bundle,'patches',file),'utf8').matchAll(/^\+\+\+ b\/workout\/island\/(.+)$/gm))if(!match[1].startsWith('tools/'))changed.add(match[1]);
 }
 assert.deepEqual(actual.core,original.core);assert.deepEqual(actual.games,original.games);
 for(const p of changed){
  assert.ok(actual.shell.includes(p),p+' offline module');
  const bytes=readFileSync(resolve(root,'workout/island',p));
  assert.deepEqual(actual.files[p],[createHash('sha256').update(bytes).digest('hex').slice(0,16),bytes.length],p+' bytes');
 }
 for(const [p,entry] of Object.entries(original.files))if(!changed.has(p))assert.deepEqual(actual.files[p],entry,p+' unchanged baseline');
 assert.deepEqual(actual.shell,[...new Set([...original.shell,...changed])].sort());
});
