// node bump.mjs <repo> <baseCommit> <newVersion>  -> prints a commit (not on any branch) whose workout/island
// text files name <newVersion> instead of the base release, with the manifest hashes of the changed files updated.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import os from 'node:os';import path from 'node:path';
const [repo,base,next]=process.argv.slice(2);
const git=(args,opt={})=>execFileSync('git',args,{cwd:repo,maxBuffer:256*1024*1024,...opt});
const old=JSON.parse(git(['show',base+':workout/island/release.json']).toString()).version;
const tmp=mkdtempSync(path.join(os.tmpdir(),'bump-'));const env={...process.env,GIT_INDEX_FILE:path.join(tmp,'index')};
git(['read-tree',base],{env});
const list=git(['ls-tree','-r',base,'--','workout/island']).toString().trim().split('\n');
const sha=b=>createHash('sha256').update(b).digest('hex').slice(0,16);
const changed=new Map();
for(const line of list){const [meta,name]=line.split('\t');const [mode,type,oid]=meta.split(' ');
 if(type!=='blob'||!/\.(?:mjs|js|html|css|json|webmanifest)$/.test(name)||/\/(?:verification|tests|notes)\//.test(name)||name.endsWith('offline-manifest.json'))continue;
 const body=git(['cat-file','blob',oid]);if(body.length>4e6||!body.includes(old))continue;
 const out=Buffer.from(body.toString('utf8').replaceAll(old,next),'utf8');
 const blob=git(['hash-object','-w','--stdin'],{input:out}).toString().trim();
 git(['update-index','--cacheinfo',mode+','+blob+','+name],{env});changed.set(name.slice('workout/island/'.length),out);}
const mpath='workout/island/offline-manifest.json',manifest=JSON.parse(git(['show',base+':'+mpath]).toString());
for(const [p,body] of changed){const key=p==='index.html'?['','index.html']:[p];for(const k of key)if(manifest.files[k])manifest.files[k]=[sha(body),body.length];}
const mblob=git(['hash-object','-w','--stdin'],{input:JSON.stringify(manifest,null,1)+'\n'}).toString().trim();
git(['update-index','--cacheinfo','100644,'+mblob+','+mpath],{env});
const tree=git(['write-tree'],{env}).toString().trim();
const commit=git(['commit-tree',tree,'-p',base,'-m','test fixture: '+next],{env}).toString().trim();
rmSync(tmp,{recursive:true,force:true});
console.error('changed files',changed.size);console.log(commit);
