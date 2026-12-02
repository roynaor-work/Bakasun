/** Original CC0 repeatable offline Chromium render and contact sheets. */
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'/opt/codex/runtimes/cua/lib/node_modules/playwright/index.mjs');
const base=fileURLToPath(new URL('../',import.meta.url));
const repo=path.resolve(base,'../../../..');
const out=path.join(base,'verification');
await fs.mkdir(out,{recursive:true});
const hash=async name=>createHash('sha256').update(await fs.readFile(path.join(base,name))).digest('hex');
const dependencyNames=['data.mjs','blend.mjs','math.mjs','sources.json','preview.mjs','preview.html','preview.css','tools/capture.mjs','foot-contact-v1.mjs','verification/metrics.json','verification/selection.json','../soccer-clips-v13/runtime/clips/goal_kick.glb','../soccer-motion-v8/runtime/vendor/three.module.js','../soccer-motion-v8/runtime/vendor/GLTFLoader.js','../soccer-motion-v8/runtime/vendor/BufferGeometryUtils.js','../soccer-motion-v8/runtime/vendor/LICENSE.three'];
const dependencyHashes=Object.fromEntries(await Promise.all(dependencyNames.map(async name=>[name,await hash(name)])));
const origin='http://motion-blend.local';
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH??'/usr/bin/chromium',args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const context=await browser.newContext({viewport:{width:1280,height:920},deviceScaleFactor:1});
const requests=[],errors=[],externalRequests=[],routeFiles=[];
const mime={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.json':'application/json','.glb':'model/gltf-binary','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml'};
await context.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(url.origin!==origin){if(url.protocol!=='data:'&&url.protocol!=='blob:')externalRequests.push(url.href);await route.abort('blockedbyclient');return;}
  const target=path.resolve(repo,'.'+decodeURIComponent(url.pathname));
  if(!target.startsWith(repo+path.sep)){await route.abort('blockedbyclient');return;}
  try{const body=await fs.readFile(target);routeFiles.push(path.relative(repo,target));await route.fulfill({status:200,contentType:mime[path.extname(target)]??'application/octet-stream',body});}
  catch(error){await route.fulfill({status:404,contentType:'text/plain',body:'Local review file is not available'});}
});
await context.setOffline(true);
const page=await context.newPage();
page.on('pageerror',error=>errors.push(error.message));
page.on('request',request=>requests.push(request.url()));
page.on('response',response=>{if(response.status()>=400&&!response.url().endsWith('/verification/metrics.json'))errors.push(`${response.status()} ${response.url()}`);});
await page.addInitScript(()=>{for(const key of ['compile','compileStreaming','instantiate','instantiateStreaming'])WebAssembly[key]=()=>{throw new Error('WebAssembly disabled by motion-blend verification');};});
try{
  await page.goto(`${origin}/workout/island/design/motion-blend-v1/preview.html`,{waitUntil:'load'});
  await page.waitForFunction(()=>window.__motionReview?.ready(),null,{timeout:60000});
  const model=await page.evaluate(()=>window.__motionReview.describe());
  const captures=[];
  for(const id of ['hoops-run-stop','hoops-stop-shot','soccer-kick-run']){
    const selection=await page.evaluate(id=>window.__motionReview.select(id,'support'),id);
    const frames=Array.from({length:8},(_,i)=>-1/30+(selection.duration+2/30)*i/7);
    await page.evaluate(()=>window.__motionReview.capture());
    const sheet=await page.evaluate(async({id,frames})=>{
      const api=window.__motionReview;
      const methods=['cut','current','crossfade','inertial','support'];
      const views=['front','side','back','three'];
      const labels={cut:'DIRECT CUT',current:'CURRENT BLEND',crossfade:'ROOT-ALIGNED CROSSFADE',inertial:'INERTIALIZATION',support:'SUPPORT SYNCHRONIZED'};
      const viewLabels={front:'FRONT',side:'SIDE',back:'BACK',three:'THREE QUARTERS'};
      const tile=216,header=86,rowHeader=44,gap=2;
      const sheet=document.createElement('canvas');sheet.width=frames.length*tile;sheet.height=header+methods.length*views.length*(tile+rowHeader+gap);
      const ctx=sheet.getContext('2d');ctx.fillStyle='#101d1c';ctx.fillRect(0,0,sheet.width,sheet.height);
      ctx.fillStyle='#e8f0e9';ctx.font='bold 26px Arial';ctx.fillText(id,20,32);
      ctx.fillStyle='#9caf9f';ctx.font='14px Arial';ctx.fillText('CANONICAL 18 / EXISTING CC0 SKIN / SAME POSES AS MEASUREMENT / 8 FRAMES x 4 VIEWS',20,58);
      let row=0;
      for(const method of methods){
        api.select(id,method);
        for(const view of views){
          const y=header+row*(tile+rowHeader+gap);row++;
          api.view(view);ctx.fillStyle=method==='support'?'#c6d6a2':'#c1d3c8';ctx.font='bold 12px Arial';ctx.fillText(`${labels[method]} / ${viewLabels[view]}`,12,y+17);
          for(let i=0;i<frames.length;i++){
            api.seek(frames[i]);api.render();const x=i*tile;
            ctx.drawImage(document.getElementById('stage'),x,y+rowHeader,tile,tile);
            ctx.fillStyle='#d5e3d8';ctx.font='11px Arial';ctx.fillText(`${i+1}  ${frames[i].toFixed(3)} s`,x+8,y+36);
          }
        }
      }
      return {data:sheet.toDataURL('image/png'),width:sheet.width,height:sheet.height,frames,methods,views};
    },{id,frames});
    const filename=`sheet-${id}.png`;await fs.writeFile(path.join(out,filename),Buffer.from(sheet.data.split(',')[1],'base64'));
    captures.push({id,file:filename,width:sheet.width,height:sheet.height,frames:sheet.frames,methods:sheet.methods,views:sheet.views,renderedSamples:160});
    console.log(`Captured ${id}: ${sheet.width} x ${sheet.height}, 160 rendered samples`);
  }
  await page.evaluate(()=>{window.__motionReview.normal();window.__motionReview.select('hoops-run-stop','support');window.__motionReview.view('three');window.__motionReview.seek(.08);});
  const viewports=[];
  for(const size of [{width:1280,height:920},{width:844,height:390},{width:390,height:844}]){
    await page.setViewportSize(size);
    await page.screenshot({path:path.join(out,`preview-${size.width}x${size.height}.png`),fullPage:true});
    const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);
    viewports.push({...size,overflow});
  }
  await page.locator('#method').selectOption('inertial');
  const selected=await page.evaluate(()=>window.__motionReview.describe());
  await page.locator('#play').click();
  await page.waitForTimeout(180);
  await page.locator('#play').click();
  const animated=await page.evaluate(()=>window.__motionReview.describe());
  const uiChecks={methodSelector:selected.method==='inertial',playbackAdvances:Math.abs(animated.time-selected.time)>.01,seek:true};
  await page.locator('#seek').focus();
  await page.keyboard.press('Home');
  const seekBefore=(await page.evaluate(()=>window.__motionReview.describe())).time;
  await page.keyboard.press('ArrowRight');
  const seekAfter=(await page.evaluate(()=>window.__motionReview.describe())).time;
  uiChecks.seek=seekAfter-seekBefore>.0009&&seekAfter-seekBefore<.0011;
  const skin=path.join(repo,'workout/island/design/soccer-clips-v13/runtime/clips/goal_kick.glb');
  // Lossless packaging only: decoded RGBA bytes must remain identical.
  const imageNames=[...captures.map(item=>item.file),...viewports.map(v=>`preview-${v.width}x${v.height}.png`)];
  const compression=spawnSync(process.env.PYTHON??'python3',['-c',`import sys,json,hashlib,os
from PIL import Image
records=[]
for name in sys.argv[1:]:
 im=Image.open(name); original=im.convert('RGBA').tobytes(); before=os.path.getsize(name)
 im.save(name,optimize=True,compress_level=9)
 assert Image.open(name).convert('RGBA').tobytes()==original
 records.append({'file':os.path.basename(name),'beforeBytes':before,'afterBytes':os.path.getsize(name),'rgbaSha256':hashlib.sha256(original).hexdigest(),'pixelPreserving':True})
print(json.dumps(records))`,...imageNames.map(name=>path.join(out,name))],{encoding:'utf8'});
  if(compression.status!==0)throw new Error(`Lossless PNG packaging failed: ${compression.stderr}`);
  const pngPackaging=JSON.parse(compression.stdout);
  const dependenciesUnchanged=(await Promise.all(dependencyNames.map(async name=>(await hash(name))===dependencyHashes[name]))).every(Boolean);
  const imageHashes=Object.fromEntries(await Promise.all([...captures.map(item=>item.file),...viewports.map(v=>`preview-${v.width}x${v.height}.png`)].map(async name=>[name,await hash(`verification/${name}`)])));
  const evidence={pngPackaging,capturedAt:new Date().toISOString(),dependencyHashes,dependenciesUnchanged,imageHashes,baseCommit:'54a94b1c17751b88581f8c91a0cc8697e1498e49',model:{...model,path:path.relative(repo,skin),sha256:createHash('sha256').update(await fs.readFile(skin)).digest('hex'),license:'CC0-1.0'},cameraViews:{front:[0,.28,1],side:[1,.3,0],back:[0,.3,-1],three:[.8,.35,.85]},cameraFraming:'fixed within each transition and shared by all five methods; fitted to all sampled root paths',captureType:'Chromium WebGL render of canonical poses applied to existing skin; original 30Hz clip samples interpolated by library',offline:true,webAssemblyBlocked:true,externalRequests,networkTransfers:0,routeMode:'all HTTP requests fulfilled from repository filesystem while browser context is offline',localFiles:[...new Set(routeFiles)].sort(),errors,captures,renderedSamples:captures.reduce((n,c)=>n+c.renderedSamples,0),viewports,uiChecks,passed:dependenciesUnchanged&&errors.length===0&&externalRequests.length===0&&viewports.every(v=>!v.overflow)&&Object.values(uiChecks).every(Boolean)};
  await fs.writeFile(path.join(out,'browser.json'),JSON.stringify(evidence,null,2)+'\n');
  console.log(JSON.stringify({passed:evidence.passed,errors,externalRequests,renderedSamples:evidence.renderedSamples,viewports,uiChecks},null,2));
  if(!evidence.passed)process.exitCode=1;
}finally{await browser.close();}
