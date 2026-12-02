/** Final scope, evidence and delivery-budget gate. Does not modify existing source. */
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFile,readdir,stat,writeFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const BASE='54a94b1c17751b88581f8c91a0cc8697e1498e49',prefix='workout/island/design/frame-pacing-v1/';
const root=fileURLToPath(new URL('../',import.meta.url)),repository=path.resolve(root,'../../../..');
const git=args=>execFileSync('git',args,{cwd:repository,encoding:'utf8'}).trim();
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const json=async file=>JSON.parse(await readFile(path.join(root,file),'utf8'));
assert.equal(git(['branch','--show-current']),'codex/frame-pacing-v1');
assert.equal(JSON.parse(await readFile(path.join(repository,'workout/island/release.json'),'utf8')).version,'island-v2-20261107-34');
assert.equal(git(['diff','--name-only',BASE,'--','.',':(exclude)'+prefix.slice(0,-1)]),'','Existing source changed outside the package');
for(const file of git(['ls-files','--others','--exclude-standard']).split('\n').filter(Boolean))assert.ok(file.startsWith(prefix),'Untracked outside package: '+file);
const files=[];
async function walk(directory){for(const entry of await readdir(directory,{withFileTypes:true})){const file=path.join(directory,entry.name);if(entry.isDirectory())await walk(file);else files.push(file);}}
await walk(root);
for(const file of files){
  const relative=path.relative(repository,file).split(path.sep).join('/');
  let atBase=false;try{execFileSync('git',['cat-file','-e',`${BASE}:${relative}`],{cwd:repository,stdio:'ignore'});atBase=true;}catch{}
  assert.equal(atBase,false,'A pre-existing base file is inside the delivery: '+relative);
  if(file.endsWith('.mjs'))execFileSync(process.execPath,['--check',file],{stdio:'pipe'});
  if(/\.(mjs|md|html|txt|json)$/.test(file))assert.equal(/[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff\ufb50-\ufdff\ufe70-\ufeff]/u.test(await readFile(file,'utf8')),false,'Disallowed script characters: '+relative);
}
const moduleBytes=await readFile(path.join(root,'frame-pacing.mjs')),physics=await json('verification/physics.json');
assert.equal(physics.passed,true);assert.equal(physics.moduleSha256,sha(moduleBytes),'Physics proof belongs to a different module');
const browser=await json('verification/browser.json');assert.equal(browser.primaryPass,true);assert.equal(browser.scanoutPass,true);assert.equal(browser.cases.length,64);
for(const game of ['hoops','soccer']){
  const shard=JSON.parse(gunzipSync(await readFile(path.join(root,`verification/browser-${game}.json.gz`))).toString());
  for(const field of ['errors','blocked','wasm','failures'])assert.equal(shard[field].length,0);
}
const sources=await json('verification/sources.json');
for(const source of sources.files){
  assert.equal(sha(await readFile(path.join(root,source.copyPath))),source.copySha256);
  const original=execFileSync('git',['show',`${BASE}:${source.originalPath}`],{cwd:repository,maxBuffer:8*1024*1024});
  assert.equal(sha(original),source.sourceSha256);
}
const unit=await readFile(path.join(root,'verification/module-tests.txt'),'utf8'),regression=await readFile(path.join(root,'verification/repository-tests.txt'),'utf8');
assert.match(unit,/# pass 26\b/);assert.match(unit,/# fail 0\b/);assert.match(regression,/# pass 4919\b/);assert.match(regression,/# fail 0\b/);
const output=path.join(root,'verification/package.json'),records=[];
for(const file of files.filter(file=>file!==output).sort()){const bytes=await readFile(file);records.push({path:path.relative(root,file).split(path.sep).join('/'),bytes:bytes.length,sha256:sha(bytes)});}
const totalWithoutManifest=records.reduce((sum,row)=>sum+row.bytes,0),manifest={baseCommit:BASE,branch:'codex/frame-pacing-v1',newFilesOnly:true,physicsModuleSha256:sha(moduleBytes),primaryPass:true,scanoutPass:true,fileCount:records.length+1,totalBytes:0,byteLimit:10_000_000,fileLimit:50,manifestSelfHashExcluded:true,files:records};
let serialized='';for(let i=0;i<5;i++){serialized=JSON.stringify(manifest,null,2)+'\n';const total=totalWithoutManifest+Buffer.byteLength(serialized);if(total===manifest.totalBytes)break;manifest.totalBytes=total;}
serialized=JSON.stringify(manifest,null,2)+'\n';assert.ok(manifest.fileCount<=50);assert.ok(manifest.totalBytes<=10_000_000,`Budget exceeded: ${manifest.totalBytes}`);
await writeFile(output,serialized);
console.log(`Verified ${manifest.fileCount} new files, ${manifest.totalBytes} bytes; callbacks + scanout + physics passed`);
