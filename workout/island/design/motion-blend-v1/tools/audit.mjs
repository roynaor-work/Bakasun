/** Offline artifact/scope/provenance checks. Run after measurement and capture. */
import {readFile,readdir,stat,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
const root=new URL('../',import.meta.url),repo=new URL('../../../../',root);
const prefix='workout/island/design/motion-blend-v1/';
const base='54a94b1c17751b88581f8c91a0cc8697e1498e49';
const hash=b=>createHash('sha256').update(b).digest('hex');
async function paths(url){const out=[];for(const d of await readdir(url,{withFileTypes:true})){const u=new URL(d.name+(d.isDirectory()?'/':''),url);if(d.isDirectory())out.push(...await paths(u));else out.push(u);}return out;}
const files=await paths(root);let bytes=0;
for(const file of files){bytes+=(await stat(file)).size;if(/\.(md|html)$/.test(file.pathname)){const s=await readFile(file,'utf8');assert(!/[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff]/u.test(s),`Forbidden script in ${file.pathname}`);assert(!s.split('\n').some(l=>/[\u0590-\u05ff]/u.test(l)&&l.includes('!')),`Hebrew exclamation in ${file.pathname}`);}}
assert(files.length<=60,'File cap');assert(bytes<=15_000_000,'Byte cap');
const diff=execFileSync('git',['diff','--name-status',base],{cwd:fileURLToPath(repo),encoding:'utf8'}).trim().split('\n').filter(Boolean);
assert(diff.every(l=>l.startsWith('A\t'+prefix)),'All changes must be new paths under the allowed prefix');
const status=execFileSync('git',['status','--short','--untracked-files=all'],{cwd:fileURLToPath(repo),encoding:'utf8'}).trimEnd().split('\n').filter(Boolean);
assert(status.every(l=>l.slice(3).startsWith(prefix)),'Working tree scope');
const metrics=JSON.parse(await readFile(new URL('verification/metrics.json',root),'utf8'));
assert.equal(metrics.baseCommit,base);assert.equal(metrics.rows.length,40);
assert.equal(metrics.dataSha256,hash(await readFile(new URL('sources.json',root))));
for(const [name,sha] of Object.entries(metrics.implementationSha256))assert.equal(hash(await readFile(new URL(name,root))),sha,`Stale metrics: ${name}`);
const browser=JSON.parse(await readFile(new URL('verification/browser.json',root),'utf8'));
assert(browser.passed,'Browser capture must pass');
assert(browser.dependenciesUnchanged,'Capture changed during rendering');
assert.equal(browser.baseCommit,base);
for(const [name,sha] of Object.entries(browser.dependencyHashes))assert.equal(hash(await readFile(new URL(name,root))),sha,`Stale capture dependency: ${name}`);
for(const [name,sha] of Object.entries(browser.imageHashes))assert.equal(hash(await readFile(new URL('verification/'+name,root))),sha,`Changed screenshot: ${name}`);
assert.equal(browser.renderedSamples,480);
assert.equal(browser.externalRequests.length,0);
const result={checkedAt:new Date().toISOString(),baseCommit:base,files:files.length,bytes,limits:{files:60,bytes:15_000_000},scope:'new files only under '+prefix,metricsCurrent:true,browserPassed:true,checks:['allowed path and addition-only diff','file and byte caps','document script and punctuation','measurement code/data hashes','browser code/data/dependency/image hashes','480 rendered samples without external requests'],passed:true};
await writeFile(new URL('verification/audit.json',root),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
