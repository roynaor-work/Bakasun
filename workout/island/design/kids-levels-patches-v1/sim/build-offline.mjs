/** Refresh only changed runtime entries against pinned main. Run after the other patches stabilize. */
import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {execFileSync,spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {bundle,repository,BASE} from './prepare.mjs';
const root=resolve(process.argv[2]||''),path='workout/island/offline-manifest.json';
if(!process.argv[2])throw Error('Pass the applied clean copy');
const original=execFileSync('git',['show',`${BASE}:${path}`],{cwd:repository,encoding:'utf8'}),m=JSON.parse(original);
const changes=new Set();
for(const file of readdirSync(resolve(bundle,'patches')).filter(p=>p.endsWith('.patch')&&!p.startsWith('006-'))){
 const text=readFileSync(resolve(bundle,'patches',file),'utf8');
 for(const match of text.matchAll(/^\+\+\+ b\/workout\/island\/(.+)$/gm))if(!match[1].startsWith('tools/'))changes.add(match[1]);
}
for(const p of changes){
 if(!m.shell.includes(p))m.shell.push(p);
 const bytes=readFileSync(resolve(root,'workout/island',p));m.files[p]=[createHash('sha256').update(bytes).digest('hex').slice(0,16),bytes.length];
}
m.shell.sort();m.files=Object.fromEntries(Object.entries(m.files).sort(([a],[b])=>a.localeCompare(b,'en',{sensitivity:'variant'})));
// Preserve the repository's bytewise ordering rather than locale collation.
m.files=Object.fromEntries(Object.keys(m.files).sort().map(k=>[k,m.files[k]]));
const updated=JSON.stringify(m,null,1)+'\n';
const script="import sys,difflib,json;a,b=json.load(sys.stdin);sys.stdout.write(''.join(difflib.unified_diff(a.splitlines(True),b.splitlines(True),fromfile='a/workout/island/offline-manifest.json',tofile='b/workout/island/offline-manifest.json')))";
const diff=spawnSync('python3',['-c',script],{input:JSON.stringify([original,updated]),encoding:'utf8',maxBuffer:2*1024*1024});
if(diff.status!==0)throw Error(diff.stderr);
writeFileSync(resolve(bundle,'patches/006-offline.patch'),diff.stdout);
console.log(`Manifest covers ${changes.size} changed runtime files`);
