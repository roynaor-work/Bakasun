// SPDX-License-Identifier: CC0-1.0
// Starts its own loopback server. All non-loopback requests are denied and logged.
import fs from 'node:fs/promises';
import path from 'node:path';
import http from 'node:http';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const base=new URL('../',import.meta.url),dir=fileURLToPath(base),root=path.resolve(dir,'../../../..');
const modulePath=process.env.PLAYWRIGHT_MODULE??'/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs';
const {chromium}=await import(modulePath),errors=[],external=[],requests=[];
const sourceHashes=Object.fromEntries(await Promise.all(['runtime/motions.json','runtime/tennis-motion-v4.glb','runtime/player.glb'].map(async file=>[file,createHash('sha256').update(await fs.readFile(path.join(dir,file))).digest('hex')])));
const mime={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.json':'application/json','.glb':'model/gltf-binary','.png':'image/png'};
const server=http.createServer(async(req,res)=>{try{const url=new URL(req.url,'http://localhost'),file=path.resolve(root,'.'+decodeURIComponent(url.pathname));
 if(!file.startsWith(root+path.sep))throw Error('outside root');const b=await fs.readFile(file);res.setHeader('Content-Type',mime[path.extname(file)]??'application/octet-stream');res.end(b);
}catch{res.statusCode=404;res.end('missing');}});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port,flags=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--disable-background-networking','--disable-component-update'];
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH??'/usr/bin/chromium',headless:true,args:flags});
try{
 const context=await browser.newContext({viewport:{width:2240,height:1200},deviceScaleFactor:1,serviceWorkers:'block'});
 await context.route('**/*',route=>{const u=new URL(route.request().url());requests.push(u.pathname);if(['http:','https:'].includes(u.protocol)&&u.origin!==origin){external.push(u.href);return route.abort('blockedbyclient');}return route.continue();});
 const page=await context.newPage();page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.goto(origin+'/workout/island/design/tennis-motion-v4/preview.html?sheet=1');await page.waitForFunction(()=>window.tennisV4?.ready);
 const clips=await page.evaluate(()=>window.tennisV4.data.clips.map(c=>({id:c.id,duration:c.duration,events:c.events}))),shots=[];
 for(const c of clips){
  await page.evaluate(id=>window.tennisV4.select(id),c.id);
  const bounds=await page.evaluate(()=>window.tennisV4.bounds()),overflow=bounds.filter(p=>Math.abs(p.x)>.94||Math.abs(p.y)>.94);
  const frames=await page.evaluate(()=>window.tennisV4.frames()),file='verification/'+c.id+'.webp';
  const png=await page.locator('#stage').screenshot();
  const webp=execFileSync(process.env.PYTHON??'python3',['-c','import sys,io; from PIL import Image; Image.open(io.BytesIO(sys.stdin.buffer.read())).save(sys.stdout.buffer,format="WEBP",quality=92,method=6)'],{input:png,maxBuffer:20*1024*1024});
  await fs.writeFile(path.join(dir,file),webp);
  const bytes=await fs.readFile(path.join(dir,file));shots.push({id:c.id,file,frames,views:['front','left','back','right'],renderedViews:32,overflowCount:overflow.length,overflow:overflow.slice(0,8),sha256:createHash('sha256').update(bytes).digest('hex')});
 }
 // Verify the displayed GLB against native JSON at non-key times and contact.
 const comparisons=[];
 for(const c of clips){const t=c.events.find(e=>e.type==='contact')?.time??c.duration*.37;
  const m=await page.evaluate(({id,t})=>{const measured=window.tennisV4.seek(id,t);return {measured,json:window.tennisV4.compareJSON(t)};},{id:c.id,t});comparisons.push(m);
 }
 const gl=await page.evaluate(()=>{const gl=document.querySelector('canvas').getContext('webgl2'),ext=gl.getExtension('WEBGL_debug_renderer_info');return {version:gl.getParameter(gl.VERSION),renderer:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):null};});
 // Real engine module and its actual v3 selector, plus the proposed v4 selector.
 const fixtures=await page.evaluate(async()=>{
  const {createTennis}=await import('../../minigames/tennis.mjs');const {clipForV3}=await import('../../minigames/tennis-motion-v3.mjs');const {selectMotion}=await import('./runtime/integration.mjs');
  const config=(await (await fetch('../../data/config.json')).json()).minigames.tennis;
  const source=await (await fetch('../../assets/tennis-motion-v3/core.json')).json(),results=[];
  for(const [id,y,bounces] of [['smash',1.9,0],['volley_high',1.25,0],['half_volley',.38,1]]){
   for(const index of [0,1]){const game=createTennis({config,stage:1,seed:4107}),s=game.getState();s.phase='rally';s.rallyHits=4;s.shot={side:index,serving:false,drop:false};s.ball.bounces=bounces;
    const p=s.players[index];Object.assign(p,{x:0,z:index===0?2:-2,swing:.2,serving:false,stroke:'forehand',contactPoint:{x:index===0?-.4:.4,y,z:index===0?1.8:-1.8},lob:false});
    const args={index,player:p,phase:s.phase,server:s.server,shot:s.shot,ball:s.ball,rallyHits:s.rallyHits,halfLength:config.court.halfLength};
    results.push({fixture:id,index,kind:'forced state from createTennis.getState, not a naturally reached rally',v3:clipForV3(args,source.clips),v4:selectMotion(args),enginePhase:game.update(0).phase});
   }
  }return results;
 });
 const mirror=await page.evaluate(async()=>{
  const {GLTFLoader}=await import('./vendor/GLTFLoader.js');const T=await import('./vendor/three.module.js');
  const model=(await new GLTFLoader().loadAsync('../../assets/kid-full.glb')).scene;model.updateMatrixWorld(true);
  const roots=model.children[0],at=name=>roots.worldToLocal(model.getObjectByName(name).getWorldPosition(new T.Vector3())).toArray();
  return {leftHip:at('UpperLeg_L'),rightHip:at('UpperLeg_R'),axisSign:Math.sign(at('UpperLeg_L')[0]),source:'assets/kid-full.glb',canonicalLeftHipX:.1};
 });
 await page.setViewportSize({width:390,height:844});await page.goto(origin+'/workout/island/design/tennis-motion-v4/preview.html');await page.waitForFunction(()=>window.tennisV4?.ready);
 await page.selectOption('#clip','serve_first');await page.click('#contact');await page.screenshot({path:path.join(dir,'verification/preview-mobile.png')});
 const controls=await page.evaluate(()=>({selected:document.querySelector('#clip').value,time:Number(document.querySelector('#time').value),overflow:document.documentElement.scrollWidth>innerWidth}));
 const fixtureFailure=fixtures.some(f=>f.v4!==f.fixture||f.v3?.name!==(f.fixture==='smash'?'overhead_backward':f.fixture));
 const evidence={status:errors.length||external.length||shots.some(s=>s.overflowCount)||controls.overflow||fixtureFailure?'fail':'pass',browser:browser.version(),flags,gl,sourceHashes,encoding:'Browser PNG capture encoded as WebP quality 92 without compositing',shots,totalRenderedViews:shots.length*32,errors,external,requests:[...new Set(requests)],comparisons,fixtures,mirror,controls};
 await fs.writeFile(new URL('verification/browser.json',base),JSON.stringify(evidence,null,2)+'\n');
 console.log(JSON.stringify({status:evidence.status,shots:shots.length,views:evidence.totalRenderedViews,errors,external,overflow:shots.filter(s=>s.overflowCount),fixtures,controls}));
 if(evidence.status==='fail')process.exitCode=1;
}finally{await browser.close();server.close();}
