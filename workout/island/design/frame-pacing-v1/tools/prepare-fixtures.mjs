/** Rebuild isolated source copies from the exact review base. No dependency downloads. */
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

export const BASE_COMMIT='54a94b1c17751b88581f8c91a0cc8697e1498e49';
const toolDirectory=path.dirname(fileURLToPath(import.meta.url));
const packageDirectory=path.resolve(toolDirectory,'..');
const repository=path.resolve(packageDirectory,'../../../..');
const sourceDirectory=path.join(packageDirectory,'source');
const verificationDirectory=path.join(packageDirectory,'verification');
const sourceNames=['hoops-engine.mjs','soccer.mjs','hoops-view.mjs','soccer-view.mjs'];
const soccerObservationHook='    pacingClock:()=>({tick:tickCount,accumulator,step}),\n';
const sha256=value=>createHash('sha256').update(value).digest('hex');
const relativeUrl=(from,to)=>{
  const result=path.relative(from,to).split(path.sep).join('/');
  return result.startsWith('.')?result:`./${result}`;
};

function replaceExactly(source,needle,replacement,label){
  const occurrences=source.split(needle).length-1;
  if(occurrences!==1)throw Error(`${label}: expected one source anchor, found ${occurrences}`);
  return source.replace(needle,replacement);
}

function copySource(name){
  const originalPath=`workout/island/minigames/${name}`;
  const original=execFileSync('git',['show',`${BASE_COMMIT}:${originalPath}`],{cwd:repository,encoding:'utf8',maxBuffer:8*1024*1024});
  const originalDirectory=path.dirname(path.join(repository,originalPath));
  const imports=[];
  const rewriteSpecifier=specifier=>{
    const match=/^([^?#]*)([?#].*)?$/.exec(specifier);
    const replacement=relativeUrl(sourceDirectory,path.resolve(originalDirectory,match[1]))+(match[2]||'');
    imports.push({from:specifier,to:replacement});
    return replacement;
  };
  // These exact base files use static `from` imports and literal dynamic imports.
  // Rewrite only module-specifier syntax, never arbitrary strings or simulation code.
  let copied=original.replace(/(\bfrom\s*)(['"])(\.{1,2}\/[^'"\n]+)\2/g,(_all,prefix,quote,specifier)=>prefix+quote+rewriteSpecifier(specifier)+quote);
  copied=copied.replace(/(\bimport\s*\(\s*)(['"])(\.{1,2}\/[^'"\n]+)\2/g,(_all,prefix,quote,specifier)=>prefix+quote+rewriteSpecifier(specifier)+quote);
  const transforms=[{kind:'local-import-rebase',imports}];
  // Relative URLs embedded in the copied view must retain the original module base,
  // including URLs supplied by config rather than literals.
  if(copied.includes('import.meta.url')){
    const originalRelative=relativeUrl(sourceDirectory,path.join(repository,originalPath));
    const occurrences=copied.split('import.meta.url').length-1;
    copied=copied.replaceAll('import.meta.url','fixtureOriginalModuleUrl');
    copied=`const fixtureOriginalModuleUrl=new URL(${JSON.stringify(originalRelative)},import.meta.url).href;\n`+copied;
    transforms.push({kind:'preserve-original-url-base',originalRelative,occurrences});
  }
  if(name==='hoops-view.mjs'){
    copied=replaceExactly(copied,'behind the play (2K / NBA Live mobile style)','behind the play (mobile broadcast camera)','neutral camera comment');
    transforms.push({kind:'neutral-comment-wording',effect:'No runtime change; remove commercial game names from the copied comment.'});
    copied=replaceExactly(copied,'onFeelAudio,polish=readHoopsPolish()}){','onFeelAudio,polish=readHoopsPolish(),fixtureModels=null}){','hoops test-only venue option');
    copied=replaceExactly(copied,'let models=null;','let models=fixtureModels;','hoops test-only venue injection');
    copied=replaceExactly(copied,'if(v8ArenaEnabled(config.assets,quality,params)){','if(!models&&v8ArenaEnabled(config.assets,quality,params)){','hoops injected venue guard');
    copied=replaceExactly(copied,'function render(prev,cur,alpha,dt){','function render(prev,cur,alpha,dt,pacing=null){','hoops render hook');
    copied=replaceExactly(copied,'else if(!state.replay?.show)cameraFor(s,dt);','else if(!state.replay?.show)cameraFor(pacing?.state||s,dt);','hoops live camera source');
    copied=replaceExactly(copied,'return {setPaused(value){','return {pacingProbe(){return {players:[...avatars].map(([id,av])=>({id,visible:av.root.visible,x:av.root.position.x,y:av.root.position.y,z:av.root.position.z})),ball:{x:ball.position.x,y:ball.position.y,z:ball.position.z},camera:{x:camera.position.x,y:camera.position.y,z:camera.position.z,qx:camera.quaternion.x,qy:camera.quaternion.y,qz:camera.quaternion.z,qw:camera.quaternion.w,fov:camera.fov}};},setPaused(value){','hoops read-only probe');
    transforms.push({kind:'optional-live-camera-state',signature:'render(prev,cur,alpha,dt,pacing=null)',default:'original state',replay:'unchanged'});
    transforms.push({kind:'test-only-venue-injection',option:'fixtureModels=null',default:'original model loading',purpose:'Use a caller-supplied local uncompressed ball and the original buildArena without attempting DRACO/WASM venue loading. This option exists only in this isolated fixture copy.'});
    transforms.push({kind:'read-only-probe',fields:['players[].id/visible/x/y/z','ball.x/y/z','camera.x/y/z/qx/qy/qz/qw/fov']});
  }
  if(name==='soccer-view.mjs'){
    copied=replaceExactly(copied,'return {ready,render,qualitySample,report,','return {pacingProbe(){return {players:characters.flatMap((character,id)=>character?.pivot?[{id,visible:character.pivot.visible,x:character.pivot.position.x,y:character.pivot.position.y,z:character.pivot.position.z}]:[]),ball:{x:ballRoot.position.x,y:ballRoot.position.y,z:ballRoot.position.z},camera:{x:camera.position.x,y:camera.position.y,z:camera.position.z,qx:camera.quaternion.x,qy:camera.quaternion.y,qz:camera.quaternion.z,qw:camera.quaternion.w,fov:camera.fov}};},ready,render,qualitySample,report,','soccer read-only probe');
    transforms.push({kind:'read-only-probe',fields:['players[].id/visible/x/y/z','ball.x/y/z','camera.x/y/z/qx/qy/qz/qw/fov']});
  }
  if(name==='soccer.mjs'){
    copied=replaceExactly(copied,'    snapshot:()=>JSON.parse(JSON.stringify(s)),',soccerObservationHook+'    snapshot:()=>JSON.parse(JSON.stringify(s)),','soccer read-only clock observation');
    transforms.push({kind:'engine-observation-only-hook',signature:'pacingClock:()=>({tick:tickCount,accumulator,step})',purpose:'Read actual fixed-step count and interpolation remainder, including restarts where match elapsed time does not advance. No update, tick or remember changes.'});
  }
  // Compare engine bodies after removing imports and the exact observation hook.
  if(name==='hoops-engine.mjs'||name==='soccer.mjs'){
    const body=source=>source.replace(/^import[^\n]*\n/gm,'').replace(soccerObservationHook,'');
    if(body(original)!==body(copied))throw Error(`${name}: simulation body changed`);
  }
  writeFileSync(path.join(sourceDirectory,name),copied);
  return {originalPath,copyPath:`source/${name}`,baseCommit:BASE_COMMIT,sourceSha256:sha256(original),copySha256:sha256(copied),sourceBytes:Buffer.byteLength(original),copyBytes:Buffer.byteLength(copied),transforms};
}

mkdirSync(sourceDirectory,{recursive:true});
mkdirSync(verificationDirectory,{recursive:true});
const files=sourceNames.map(copySource);
const manifest={baseCommit:BASE_COMMIT,version:JSON.parse(execFileSync('git',['show',`${BASE_COMMIT}:workout/island/release.json`],{cwd:repository,encoding:'utf8'})).version,scope:'Isolated source copies; all dependencies are existing local repository files.',engines:'Simulation bodies byte-identical after removing static import lines and the exact read-only soccer pacingClock hook.',files};
writeFileSync(path.join(verificationDirectory,'sources.json'),JSON.stringify(manifest,null,2)+'\n');
for(const file of files){
  const current=readFileSync(path.join(packageDirectory,file.copyPath));
  if(sha256(current)!==file.copySha256)throw Error(`Copy verification failed: ${file.copyPath}`);
}
console.log(`Prepared ${files.length} isolated copies from ${BASE_COMMIT}`);
