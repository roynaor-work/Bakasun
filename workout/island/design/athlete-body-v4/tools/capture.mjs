/** CC0-1.0. Offline Playwright evidence for the original athlete-body-v4.
 * Usage: ISLAND_PLAYWRIGHT=/absolute/playwright/index.mjs node tools/capture.mjs [all|preview|goalkeeper|readability|games|soccer|details|gloves]
 * Run a repository-root static server first (default http://127.0.0.1:8791).
 * Individual captures live in an OS temporary directory; only compact contact sheets and a JSON record enter verification/.
 * Game substitutions alter HTTP responses in this browser only. No existing repository file is edited.
 */
import {mkdtemp, mkdir, readFile, readdir, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
const here=path.dirname(fileURLToPath(import.meta.url)),folder=path.resolve(here,'..'),repo=path.resolve(folder,'../../../../');
const {chromium}=await import(process.env.ISLAND_PLAYWRIGHT||'/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs');
const mode=process.argv[2]||'all',origin=process.env.PREVIEW_ORIGIN||'http://127.0.0.1:8791';
const output=path.join(folder,'verification'),temporary=await mkdtemp(path.join(tmpdir(),'athlete-v4-capture-'));
await mkdir(output,{recursive:true});
const inputHashes={};for(const name of [...(await readdir(path.join(folder,'runtime'))).map(n=>'runtime/'+n),'preview.html','preview.mjs'])inputHashes[name]=createHash('sha256').update(await readFile(path.join(folder,name))).digest('hex');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const evidence={inputHashes,generated:new Date().toISOString(),browser:await browser.version(),viewport:{width:844,height:390},deviceScaleFactor:1,flags:['--use-gl=angle','--use-angle=swiftshader'],externalRequests:[],forbiddenDecoderRequests:[],preview:[],games:[],notes:['All HTTP requests are restricted to loopback.','Existing game decoder requests are blocked. Basketball uses the real view built-in procedural arena through an HTTP response adapter, because every final authored arena fallback requires Draco. Camera, HUD, engine and actors remain the real game.','Contact sheets contain the complete original 844x390 frames at 1:1 pixel scale.']};
function sheet(records,destination,{columns=8,caption=''}={}){
 const manifest=path.join(temporary,'sheet-'+path.basename(destination)+'.json');
 return writeFile(manifest,JSON.stringify({records,destination,columns,caption})).then(()=>execFileSync('python3',['-c',String.raw`import json,sys,math
from PIL import Image,ImageDraw,ImageFont
m=json.load(open(sys.argv[1])); records=m['records']; cols=m['columns']; gap=6; label=22; top=34
w,h=Image.open(records[0]['file']).size
canvas=Image.new('RGB',(cols*(w+gap)+gap,math.ceil(len(records)/cols)*(h+label+gap)+top),(21,30,33)); draw=ImageDraw.Draw(canvas)
font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',13)
draw.text((gap,8),m.get('caption',''),fill=(233,235,228),font=font)
for i,record in enumerate(records):
 x=gap+(i%cols)*(w+gap); y=top+(i//cols)*(h+label+gap)
 draw.text((x,y),record.get('label',''),fill=(233,235,228),font=font)
 canvas.paste(Image.open(record['file']).convert('RGB'),(x,y+label))
canvas.save(m['destination'],quality=88,optimize=True)
`,manifest]));
}
async function context(){
 const c=await browser.newContext({viewport:evidence.viewport,hasTouch:true,isMobile:true,deviceScaleFactor:1,serviceWorkers:'block'});
 await c.route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(!['127.0.0.1','localhost','[::1]'].includes(u.hostname)){evidence.externalRequests.push(u.origin+u.pathname);await route.abort('blockedbyclient');return;}
  if(/\.wasm(?:$|\?)|\/draco\/|meshopt|ktx2/i.test(u.pathname)){evidence.forbiddenDecoderRequests.push(u.pathname);await route.abort('blockedbyclient');return;}
  await route.continue();
 });
 await c.addInitScript(()=>{HTMLElement.prototype.requestFullscreen=undefined;let n=57;Math.random=()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296);});
 return c;
}
async function preview(){
 const c=await context(),p=await c.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.goto(origin+'/workout/island/design/athlete-body-v4/preview.html?capture=1&version=v4&pixels=65');
 await p.waitForFunction(()=>window.previewReady,null,{timeout:180000});
 for(const body of (mode==='readability'?[]:mode==='goalkeeper'?['goalkeeper']:['soccer','goalkeeper','guard','wing','center'])){
  await p.evaluate(async body=>{const a=window.v4Preview;await a.setBody(body);a.setVersion('v4');a.setView('game');a.setPlayerPixels(65);const preferred=body==='soccer'||body==='goalkeeper'?'soccer-v9/run':'hoops-tall-v12/'+body+'/run';const keys=[...a.clips.keys()];a.setClip(a.clips.has(preferred)?preferred:keys.find(k=>k.includes(body==='goalkeeper'?'keeper':'run'))||keys[0]);a.setTime(0);},body);
  const clip=await p.evaluate(()=>({name:window.v4Preview.clip?.name,duration:window.v4Preview.clip?.duration||1})),records=[],frames=[];
  for(let angle=0;angle<4;angle++)for(let frame=0;frame<8;frame++){
   const t=clip.duration*frame/8;
   const measure=await p.evaluate(({angle,t})=>{const a=window.v4Preview;a.setAngle(angle);a.setTime(t);a.render();return a.measure?.()||null;},{angle,t});
   const file=path.join(temporary,`${body}-${angle}-${frame}.png`);await p.screenshot({path:file});
   records.push({file,label:`${['front','three-quarter','side','back'][angle]} | ${frame+1}/8 | t=${t.toFixed(3)}s`});frames.push({angle,frame,time:t,measure});
  }
  const destination=path.join(output,body+'-frames.jpg');await sheet(records,destination,{columns:8,caption:`${body} | 8 times x 4 angles | full 844x390 frames | nominal player 65 px | original scale`});
  evidence.preview.push({body,clip,frames,file:path.basename(destination),errors:[...errors]});console.log('captured preview '+body);
 }
 if(mode==='goalkeeper'){await c.close();return;}
 // Native scale readability comparisons use the same camera and raster size.
 const records=[],measurements=[];
 await p.evaluate(async()=>{const a=window.v4Preview;await a.setBody('guard');a.setClip('hoops-tall-v12/guard/idle_ready');a.setAngle(0);a.setView('game');a.setTime(.2);});
 for(const pixels of [48,65,85]){
  const nominalPixels=await p.evaluate(target=>{const a=window.v4Preview;a.setVersion('v4');let nominal=target;for(let i=0;i<4;i++){a.setPlayerPixels(nominal);a.setTime(.2);nominal*=target/a.measure().projectedHeight;}a.setPlayerPixels(nominal);a.setTime(.2);return nominal;},pixels);
  for(const version of ['v3','v4']){
   const measure=await p.evaluate(({nominalPixels,version})=>{const a=window.v4Preview;a.setVersion(version);a.setPlayerPixels(nominalPixels);a.setTime(.2);a.render();return a.measure();},{nominalPixels,version});
   if(Math.abs(measure.projectedHeight-pixels)>.05)throw Error('Readability pixel calibration failed');
   const file=path.join(temporary,`readability-${version}-${pixels}.png`);await p.screenshot({path:file});records.push({file,label:`${version} | measured ${pixels}px`});measurements.push({version,pixels,nominalPixels,measure});
  }
 }
 await sheet(records,path.join(output,'readability.jpg'),{columns:2,caption:'Guard at game distance | v3 left, v4 right | complete 844x390 frames, 1:1 pixels'});
 evidence.readability={inputHashes,measurements,errors,file:'readability.jpg'};
 await c.close();
}
async function details(){
 const c=await context(),p=await c.newPage(),errors=[];await p.setViewportSize({width:1200,height:1100});p.on('pageerror',e=>errors.push(e.message));
 await p.goto(origin+'/workout/island/design/athlete-body-v4/preview.html?body=guard');await p.waitForFunction(()=>window.previewReady,null,{timeout:180000});
 await p.evaluate(()=>{const a=window.v4Preview;a.setView('closeup');a.setTime(.2);a.setDetailAngle(0);});
 await p.locator('.details').scrollIntoViewIfNeeded();await p.locator('.details').screenshot({path:path.join(output,'anatomy.jpg'),type:'jpeg',quality:94});
 const styles=await p.locator('#hair option').evaluateAll(options=>options.map(o=>o.value)),records=[];
 for(const style of styles){const pair=[];for(const angle of [0,3]){
  await p.evaluate(async({style,angle})=>{const a=window.v4Preview;await a.setAppearance({hairStyle:style});a.setTime(.2);a.setDetailAngle(angle);},{style,angle});
  const r=await p.locator('.details').boundingBox(),file=path.join(temporary,'hair-'+style+'-'+angle+'.png');await p.screenshot({path:file,clip:{x:r.x,y:r.y,width:r.width/4,height:r.height}});pair.push(file);
 }
 const combined=path.join(temporary,'hair-'+style+'.png');execFileSync('python3',['-c',"from PIL import Image;import sys;a=Image.open(sys.argv[1]).convert('RGB');b=Image.open(sys.argv[2]).convert('RGB');out=Image.new('RGB',(a.width+b.width,max(a.height,b.height)));out.paste(a,(0,0));out.paste(b,(a.width,0));out.save(sys.argv[3])",...pair,combined]);records.push({file:combined,label:style+' | front / rear'});
 }
 await sheet(records,path.join(output,'hairstyles.jpg'),{columns:4,caption:'Eight original hairstyles | real GLB front and rear renderings'});evidence.details={inputHashes,styles,errors,viewport:{width:1200,height:1100},files:['anatomy.jpg','hairstyles.jpg']};await c.close();
}
async function gloves(){
 const c=await context(),p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(origin+'/workout/island/design/athlete-body-v4/preview.html?capture=1&body=goalkeeper&version=v4');await p.waitForFunction(()=>window.previewReady,null,{timeout:180000});
 const pixels=await p.evaluate(async()=>{
  const api=window.v4Preview,T=api.THREE,{clone}=await import('../../vendor/SkeletonUtils.js'),{createAthleteV4Instance}=await import('./runtime/athlete.mjs');
  const glove=createAthleteV4Instance(T,api.source,{bodyId:'goalkeeper',cloneRig:clone,appearance:{hairStyle:'buzz'},kit:{primary:'#2164b8',secondary:'#f2d059'}});
  const scene=new T.Scene();scene.background=new T.Color('#263b42');scene.add(new T.HemisphereLight(0xffffff,0x34434a,2.2));const light=new T.DirectionalLight(0xfff4df,2.3);light.position.set(3,4,5);scene.add(light);scene.add(glove.root);
  glove.bones.LeftArm.rotation.z=.65;glove.root.updateMatrixWorld(true);const center=new T.Vector3();glove.bones.LeftHand.getWorldPosition(center);center.y-=.085;
  const camera=new T.OrthographicCamera(-.16,.16,.16,-.16,.01,20);camera.position.copy(center).add(new T.Vector3(.75,.03,.55));camera.lookAt(center);
  const renderer=api.renderer;renderer.setSize(500,500,false);renderer.setScissorTest(false);renderer.setViewport(0,0,500,500);renderer.render(scene,camera);const data=renderer.domElement.toDataURL('image/png').split(',')[1];glove.dispose();return data;
 });
 await writeFile(path.join(output,'gloves.png'),Buffer.from(pixels,'base64'));evidence.gloves={inputHashes,errors,file:'gloves.png',pose:'Custom inspection only: left upper arm z rotation 0.65 radians; canonical rest elsewhere',viewport:{width:500,height:500}};await c.close();
}
const facade=`import * as a from '../design/athlete-body-v4/runtime/athlete.mjs';
export const athleteV3Enabled=()=>true;
export const loadAthleteV3=async(...args)=>{const s=await a.loadAthleteV4(...args);s.v3=true;return s;};
export const createAthleteV3Instance=(...args)=>{const i=a.createAthleteV4Instance(...args);i.v3=i.v4||i.v3;globalThis.__v4CaptureInstances??=[];globalThis.__v4CaptureInstances.push(i);return i;};
export const decorateAthleteV3=(...args)=>a.decorateAthleteV4(...args);
export const V3_BODIES=a.V4_BODIES;
export const V3_HAIR=a.V4_HAIR;
`;
async function game(sport,version,server){
 const c=await context(),p=await c.newPage(),errors=[],responses=[];
 p.on('pageerror',e=>{errors.push(e.message);console.log(sport+' '+version+' pageerror '+e.message);});p.setDefaultTimeout(240000);
 p.on('response',r=>{if(/athlete-body-v[34].*(?:glb|mjs)/.test(r.url()))responses.push({url:new URL(r.url()).pathname,status:r.status()});});
 if(sport==='hoops')await c.route('**/minigames/hoops-view.mjs*',async route=>{
  let body=await readFile(path.join(repo,'workout/island/minigames/hoops-view.mjs'),'utf8');
  const begin=body.indexOf(' let models=null;'),end=body.indexOf(" loadingModels=models;mark('models');",begin);
  if(begin<0||end<0)throw Error('Cannot retain procedural arena');
  body=body.slice(0,begin)+" const models={ball:new THREE.Mesh(new THREE.SphereGeometry(court.ballR,20,12),new THREE.MeshStandardMaterial({color:0xbc6425,roughness:.8})),venue:'built-in-procedural-capture',version:0,dispose(){}};\n"+body.slice(end);
  await route.fulfill({contentType:'text/javascript',body});
 });
 if(version==='v4')await c.route('**/minigames/athlete-body-v3.mjs*',route=>route.fulfill({contentType:'text/javascript',body:facade}));
 const sessionFile=sport==='hoops'?'hoops-session.mjs':'soccer-session.mjs';
 await c.route('**/minigames/'+sessionFile+'*',async route=>{
  let body=await readFile(path.join(repo,'workout/island/minigames',sessionFile),'utf8');
  if(sport==='hoops'){
   if(!body.includes(' load();'))throw Error('Cannot hold original hoops startup');
   body=body.replace(' load();',' if(dev)session.debug.hold=true;\n load();');
  }else{
   if(!body.includes('paused=false'))throw Error('Cannot pause original soccer startup');
   body=body.replace('paused=false','paused=true');
   if(!body.includes('if(!paused&&!document.hidden&&!loading)'))throw Error('Cannot hold automatic soccer model steps');
   body=body.replace('if(!paused&&!document.hidden&&!loading)','if(false&&!paused&&!document.hidden&&!loading)');
  }
  await route.fulfill({contentType:'text/javascript',body});
 });
 await p.goto(server.url+'?dev=1&athleteV3=1&hoopsShow=0&soccerShow=0',{waitUntil:'domcontentloaded'});
 console.log('opened actual '+sport+' '+version);
 await p.waitForFunction(()=>window.__island?.engine&&window.__island?.games,null,{timeout:240000});
 await p.evaluate(sport=>{
  const {engine:e,ui,data,games}=window.__island;e.setAvatar({name:'בדיקה',created:true});e.skipTutorial();e.state.money=100000;e.state.learning.required=false;data.featureFlags.events=false;ui.closeModal();
  const type=sport==='hoops'?'basketball':'soccer';if(!e.state.buildings.some(b=>b.typeId===type)){let placed=false;for(let z=0;z<e.state.world.size&&!placed;z++)for(let x=0;x<e.state.world.size&&!placed;x++)placed=e.place(type,x,z).ok;if(!placed)throw Error('Cannot place '+type);}
  games.now=()=>57;const id=sport==='hoops'?'streetSlam':'soccer';if(!e.state.instructionsSeen.includes(id))e.state.instructionsSeen.push(id);games.start(id,undefined,1);
 },sport);
 console.log('launched actual '+sport+' '+version);
 await p.waitForFunction(sport=>{const q=window.__island?.games.current?.session,s=q?.snapshot;if(s?.error||q?.loadFailed)return true;return sport==='hoops'?q?.ready&&q.debug?.view&&s?.renderMetrics?.avatars===10:s?.contractsStatus==='ready'&&s.renderMetrics?.assetStatus==='ready'&&s.renderMetrics.modelCount>0;},sport,{timeout:240000});
 const measurement=await p.evaluate(async sport=>{
  const q=window.__island.games.current.session;if(q.loadFailed||q.snapshot.error)throw Error(String(q.loadFailed||q.snapshot.error));
  if(sport==='hoops'){q.debug.hold=true;q.debug.holdReplay=true;q.debug.step(180);q.debug.view.snapCamera();q.debug.render();}
  else{q.setPaused(true);for(let i=0;i<180;i++)q.debug.model.update(1/60,{});q.debug.view.render(q.debug.model.renderState?.()??q.debug.model.getState(),0);}
  const s=q.snapshot,view=q.debug.view,gl=view.renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');
  const instanceCount=globalThis.__v4CaptureInstances?.length||0;
  const T=await import(new URL('vendor/three.module.js',location.href).href),v=new T.Vector3(),actorHeights=[];
  const actors=sport==='hoops'?[...view.avatars.values()].filter(a=>a.root.visible).map(a=>({id:a.card.id,root:a.root})):view.characters.filter(a=>a.pivot.visible).map((a,id)=>({id,root:a.root}));
  for(const actor of actors){let low=Infinity,high=-Infinity;actor.root.updateMatrixWorld(true);actor.root.traverse(o=>{if(!o.isMesh||!o.visible)return;const a=o.geometry.attributes.position;for(let i=0;i<a.count;i++){if(o.isSkinnedMesh)o.getVertexPosition(i,v);else v.fromBufferAttribute(a,i);v.applyMatrix4(o.matrixWorld);const point=sport==='hoops'?view.project(v.x,v.y,v.z):view.screenPoint(v.x,v.y,v.z);if(Number.isFinite(point.y)){low=Math.min(low,point.y);high=Math.max(high,point.y);}}});if(Number.isFinite(low+high))actorHeights.push({id:actor.id,heightPixels:high-low,minY:low,maxY:high});}
  return {actorHeights,seed:sport==='hoops'?q.debug.engine.debug.state.seed:s.seed,tick:s.tick,elapsed:s.elapsed,phase:s.phase,players:s.players,renderMetrics:s.renderMetrics,instanceCount,gpu:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):null};
 },sport);
 if(sport==='soccer'&&Math.abs(measurement.elapsed-3)>1e-8)throw Error('Soccer automatic steps escaped capture hold');
 if(version==='v4'&&measurement.instanceCount===0)throw Error('True game did not instantiate v4 '+sport);
 const file=path.join(temporary,`game-${sport}-${version}.png`);await p.screenshot({path:file});
 evidence.games.push({sport,version,measurement,errors,responses});await c.close();console.log('captured actual game '+sport+' '+version);return {file,label:`${sport} | ${version} | seed 57 | 180 fixed simulation steps`};
}
try{
 if(['all','preview','goalkeeper','readability'].includes(mode))await preview();
 if(['all','details'].includes(mode))await details();
 if(['all','gloves'].includes(mode))await gloves();
 if(['all','games','soccer'].includes(mode)){
  const {serveIsland}=await import(path.join(repo,'tests/helpers/island-browser.mjs'));
  const server=await serveIsland('/workout/island/');
  try{for(const sport of (mode==='soccer'?['soccer']:['hoops','soccer'])){const records=[];for(const version of ['v3','v4'])records.push(await game(sport,version,server));await sheet(records,path.join(output,'game-'+sport+'.jpg'),{columns:2,caption:`Actual ${sport} game, 844x390 | v3 left / v4 right | same seed and fixed steps | real engine/camera/HUD | procedural arena if required`});}}
  finally{await server.close();}
 }
}finally{
 evidence.inputChanges=[];for(const [name,startHash] of Object.entries(inputHashes)){const endHash=createHash('sha256').update(await readFile(path.join(folder,name))).digest('hex');if(startHash!==endHash)evidence.inputChanges.push({path:name,startHash,endHash});}
 const evidenceFile=path.join(output,['games','soccer'].includes(mode)?'game-captures.json':'captures.json');
 let result=mode==='details'?{...JSON.parse(await readFile(evidenceFile,'utf8')),details:evidence.details}:evidence;
 if(mode==='gloves'){const prior=JSON.parse(await readFile(evidenceFile,'utf8'));result={...prior,gloves:evidence.gloves};}
 if(mode==='readability'){const prior=JSON.parse(await readFile(evidenceFile,'utf8'));result={...prior,readability:evidence.readability};}
 if(mode==='goalkeeper'){const prior=JSON.parse(await readFile(evidenceFile,'utf8'));const order=['soccer','goalkeeper','guard','wing','center'];result={...evidence,preview:[...prior.preview.filter(p=>p.body!=='goalkeeper'),...evidence.preview].sort((a,b)=>order.indexOf(a.body)-order.indexOf(b.body)),readability:prior.readability,details:prior.details,previousPreviewRun:{generated:prior.generated,inputHashes:prior.inputHashes,inputChanges:prior.inputChanges,notes:prior.notes}};}
 if(mode==='soccer'){const prior=JSON.parse(await readFile(evidenceFile,'utf8'));result={...evidence,games:[...prior.games.filter(g=>g.sport==='hoops'),...evidence.games],previousHoopsRun:{generated:prior.generated,inputHashes:prior.inputHashes,inputChanges:prior.inputChanges,notes:prior.notes}};}
 await writeFile(evidenceFile,JSON.stringify(result,null,2)+'\n');console.log('original frames: '+temporary);await browser.close();
}
