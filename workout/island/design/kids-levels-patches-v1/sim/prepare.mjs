import {mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync, execFileSync} from 'node:child_process';
export const BASE='6806a715a5507a62b6e07193e89c91b2519187be';
export const bundle=resolve(dirname(fileURLToPath(import.meta.url)),'..');
export const repository=resolve(bundle,'../../../..');
/** Extract tracked source at the pinned base into a temporary clean copy. Never patch the delivery checkout. */
export function prepare(){
 const target=mkdtempSync(resolve(tmpdir(),'kids-patches-v1-'));
 try{
  const tracked=execFileSync('git',['ls-tree','-r','--name-only',BASE],{cwd:repository,encoding:'utf8',maxBuffer:16*1024*1024}).trim().split('\n');
  const paths=tracked.filter(p=>p==='package.json'||
   (/\.(mjs|js|json|css|html)$/.test(p)&&
    (p.startsWith('tests/')||p.startsWith('workout/js/')||
     (p.startsWith('workout/island/')&&!p.includes('/verification/')&&
      (!p.includes('/design/')||/\.(mjs|js)$/.test(p)||p.includes('/design/tactics/')||p.includes('/design/racing-tracks-v2/'))))));
  const archive=spawnSync('git',['archive',BASE,...paths],{cwd:repository,maxBuffer:256*1024*1024});
  if(archive.status!==0)throw Error(String(archive.stderr));
  const unpack=spawnSync('tar',['-xf','-','-C',target],{input:archive.stdout,maxBuffer:1024*1024});
  if(unpack.status!==0)throw Error(String(unpack.stderr));
  execFileSync('git',['init','-q'],{cwd:target});
  execFileSync('git',['add','.'],{cwd:target});
  execFileSync('git',['-c','user.name=Patch verifier','-c','user.email=patch-verifier@example.invalid','commit','-qm','Pinned source copy'],{cwd:target});
  writeFileSync(resolve(target,'.git/kids-patch-base'),BASE+'\n');
  execFileSync('bash',[resolve(bundle,'apply.sh'),target,'--source-copy'],{stdio:'inherit'});
  return target;
 }catch(error){rmSync(target,{recursive:true,force:true});throw error;}
}
if(process.argv[1]===fileURLToPath(import.meta.url))console.log(prepare());
