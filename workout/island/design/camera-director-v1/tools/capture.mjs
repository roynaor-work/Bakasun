import {readFile,writeFile} from 'node:fs/promises';import {resolve,extname,relative} from 'node:path';import {fileURLToPath,pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const modulePath=process.env.PLAYWRIGHT_MODULE||'/opt/codex/runtimes/cua/lib/node_modules/playwright-core/index.mjs';
const {chromium}=await import(pathToFileURL(modulePath)),root=fileURLToPath(new URL('../../../../../',import.meta.url)),output=fileURLToPath(new URL('../verification/',import.meta.url));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
const requests=[],external=[],errors=[],screens=[],checks=[];
const context=await browser.newContext({viewport:{width:1440,height:1000},deviceScaleFactor:1,offline:true});
await context.addInitScript(()=>{for(const key of ['compile','instantiate','compileStreaming','instantiateStreaming'])WebAssembly[key]=()=>{throw Error('WebAssembly disabled in camera review');};});
const mime={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.json':'application/json','.gz':'application/gzip','.glb':'model/gltf-binary','.png':'image/png'};
await context.route('**/*',async route=>{
 const url=new URL(route.request().url());if(url.origin!=='http://camera.local'){external.push(url.href);await route.abort();return;}
 const path=resolve(root,'.'+decodeURIComponent(url.pathname));if(relative(root,path).startsWith('..')){await route.abort();return;}
 try{const body=await readFile(path);requests.push({path:relative(root,path),bytes:body.length});await route.fulfill({status:200,body,contentType:mime[extname(path)]||'application/octet-stream'});}catch{errors.push('Missing '+path);await route.fulfill({status:404,body:'Missing local file'});}
});
const page=await context.newPage();page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
try{
 await page.goto('http://camera.local/workout/island/design/camera-director-v1/preview.html');await page.waitForFunction(()=>window.__cameraLab?.ready,{timeout:60000});await page.evaluate(()=>window.__cameraLab.pause());
 for(const sport of ['hoops','soccer'])for(const layout of ['landscape','portrait']){
  await page.evaluate(({sport,layout})=>{const lab=window.__cameraLab;lab.setSport(sport);lab.setLayout(layout);lab.seek(18);lab.pause();},{sport,layout});await page.waitForTimeout(100);
  const state=await page.evaluate(()=>window.__cameraLab.state());assert.equal(state.sameFrame,true);assert.equal(state.sport,sport);assert.equal(state.layout,layout);assert.ok(state.projections[1].ball.depth>0&&Math.abs(state.projections[1].ball.x)<1&&Math.abs(state.projections[1].ball.y)<1);
  const size=await page.locator('canvas').boundingBox();assert.ok(Math.abs(size.width/2/size.height-(layout==='landscape'?844/390:390/844))<.03);
  const file=`${sport}-${layout}.jpg`;await page.screenshot({path:resolve(output,file),type:'jpeg',quality:82,fullPage:true});screens.push(file);checks.push({sport,layout,sameFrame:true,newBallInFrame:true,canvasAspect:size.width/2/size.height});
 }
 await page.evaluate(()=>{window.__cameraLab.setSport('soccer');window.__cameraLab.setLayout('landscape');window.__cameraLab.pause();});
 await page.locator('#replay').click();await page.evaluate(()=>{window.__cameraLab.pause();window.__cameraLab.step(165);});
 assert.equal((await page.evaluate(()=>window.__cameraLab.state())).replaying,true);
 for(const [name,seconds,angle] of [['replay-a',.8,'A'],['replay-b',1.75,'B']]){assert.equal(await page.evaluate(t=>window.__cameraLab.advanceToReplay(t),seconds),true);const state=await page.evaluate(()=>window.__cameraLab.state());assert.equal(state.replayAngle,angle);await page.screenshot({path:resolve(output,name+'.jpg'),type:'jpeg',quality:82,fullPage:true});screens.push(name+'.jpg');checks.push({replayAngle:angle,wallSeconds:state.replaySeconds,cameraYaw:state.poses[1].yaw,sameFrame:true});}
 await page.setViewportSize({width:390,height:844});await page.evaluate(()=>{window.__cameraLab.setLayout('portrait');window.__cameraLab.pause();});
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:resolve(output,'mobile.jpg'),type:'jpeg',quality:82,fullPage:true});screens.push('mobile.jpg');
 await page.locator('#match').selectOption('99');assert.equal((await page.evaluate(()=>window.__cameraLab.state())).gameIndex,99);checks.push({matchSelection:true});
 const gl=await page.evaluate(()=>{const c=document.querySelector('canvas'),g=c.getContext('webgl2')||c.getContext('webgl'),e=g.getExtension('WEBGL_debug_renderer_info');return {version:g.getParameter(g.VERSION),renderer:e?g.getParameter(e.UNMASKED_RENDERER_WEBGL):null};});
 const reduced=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',offline:true});await reduced.route('**/*',async route=>{const path=resolve(root,'.'+new URL(route.request().url()).pathname);try{await route.fulfill({status:200,body:await readFile(path),contentType:mime[extname(path)]||'application/octet-stream'});}catch{await route.abort();}});const reducedPage=await reduced.newPage();await reducedPage.goto('http://camera.local/workout/island/design/camera-director-v1/preview.html');await reducedPage.waitForFunction(()=>window.__cameraLab?.ready,{timeout:60000});assert.equal(await reducedPage.evaluate(()=>window.__cameraLab.state().playing),false);checks.push({reducedMotionStartsPaused:true});await reduced.close();
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 await writeFile(resolve(output,'browser.json'),JSON.stringify({browser:browser.version(),gl,mode:'headless, all URLs fulfilled from repository files, browser offline; WebAssembly disabled in main context',requests,external,errors,screens,checks},null,2)+'\n');console.log(JSON.stringify({screens,checks,requests:requests.length,errors,external}));
}finally{await browser.close();}
