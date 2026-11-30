import {mkdtempSync, mkdirSync, rmSync} from 'node:fs';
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
  const paths=['package.json','workout/island/minigames','workout/island/engine','workout/island/extensions','workout/island/data','workout/island/tools','workout/island/tests','workout/island/design/tactics','tests'];
  const archive=spawnSync('git',['archive',BASE,...paths],{cwd:repository,maxBuffer:256*1024*1024});
  if(archive.status!==0)throw Error(String(archive.stderr));
  const unpack=spawnSync('tar',['-xf','-','-C',target],{input:archive.stdout,maxBuffer:1024*1024});
  if(unpack.status!==0)throw Error(String(unpack.stderr));
  execFileSync('git',['init','-q'],{cwd:target});
  execFileSync('git',['add','.'],{cwd:target});
  execFileSync('git',['-c','user.name=Patch verifier','-c','user.email=patch-verifier@example.invalid','commit','-qm','Pinned source copy'],{cwd:target});
  execFileSync('bash',[resolve(bundle,'apply.sh'),target,'--source-copy'],{stdio:'inherit'});
  return target;
 }catch(error){rmSync(target,{recursive:true,force:true});throw error;}
}
if(process.argv[1]===fileURLToPath(import.meta.url))console.log(prepare());
