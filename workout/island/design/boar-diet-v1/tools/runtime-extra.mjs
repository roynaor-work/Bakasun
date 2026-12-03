// Additional unseeded-pack coverage: pure local route fulfilment, no server,
// sockets, external requests or WASM. Run after the runtime policy is finalized.
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
const require=createRequire(import.meta.url);
const {chromium}=require('playwright');
const here=path.dirname(fileURLToPath(import.meta.url));
const out=path.resolve(here,'..'),repo=path.resolve(out,'../../../..');
const prefix='/workout/island/design/boar-diet-v1/';
const origin='http://boar-diet.invalid',viewport={width:844,height:390};
const seed=5678,errors=[],denied=[];
const sourceFiles=['runtime-adapter.mjs','tools/runtime-policy.mjs','tools/qem.mjs','tools/project-attributes.mjs'];
async function sourceHashesNow(){const hashes={};for(const relative of sourceFiles)hashes[relative]=createHash('sha256').update(await fs.readFile(path.join(out,relative))).digest('hex');return hashes;}
const sourceHashes=await sourceHashesNow();
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.css':'text/css','.ttf':'font/ttf','.png':'image/png','.glb':'model/gltf-binary','.bin':'application/octet-stream'};
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking','--mute-audio']});
try{
  const context=await browser.newContext({viewport,deviceScaleFactor:1,hasTouch:true,isMobile:true,serviceWorkers:'block'});
  await context.route('**/*',async route=>{
    const url=route.request().url();
    if(!url.startsWith(origin+'/')){denied.push(url);await route.abort();return;}
    const pathname=decodeURIComponent(new URL(url).pathname);
    const file=path.resolve(repo,'.'+pathname+(pathname.endsWith('/')?'index.html':''));
    if(!file.startsWith(repo+path.sep)){denied.push(url);await route.abort();return;}
    try{await route.fulfill({status:200,contentType:types[path.extname(file)]||'application/octet-stream',body:await fs.readFile(file)});}
    catch{errors.push('missing '+pathname);await route.fulfill({status:404,body:''});}
  });
  await context.addInitScript(({seed})=>{
    let state=seed;
    Math.random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
    Object.defineProperty(globalThis,'WebAssembly',{value:undefined,configurable:false});
    localStorage.setItem('boar-island-quality','normal');
    localStorage.setItem('island.sound','off');
    let next=0;const pending=new Map();
    window.__nativeRAF=requestAnimationFrame;
    requestAnimationFrame=cb=>{pending.set(++next,cb);return next;};
    cancelAnimationFrame=id=>pending.delete(id);
  },{seed});
  const page=await context.newPage();
  page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(180000);
  await page.goto(origin+'/workout/island/minigames/boar-island/index.html?qa&island=1&touch=1&quietUi=1',{waitUntil:'load'});
  await page.waitForFunction(()=>window.__boar&&window.__three,null,{polling:100});
  const measured=await page.evaluate(async({prefix,viewport})=>{
    const q=window.__boar;q.hold(true);requestAnimationFrame=window.__nativeRAF;
    q.start(1);q.step(120,1/30);
    const {scene,renderer,camera,sea}=window.__three;
    renderer.setPixelRatio(1);renderer.setSize(viewport.width,viewport.height);
    renderer.shadowMap.autoUpdate=true;
    const THREE=await import('/workout/island/minigames/boar-island/vendor/three.module.js');
    const {createGeometryAdapter}=await import(prefix+'runtime-adapter.mjs');
    const adapter=createGeometryAdapter(THREE,undefined,{liveFallback:true});
    const gl=renderer.getContext();
    const cameraValue=()=>({position:camera.position.toArray(),quaternion:camera.quaternion.toArray(),fov:camera.fov,aspect:camera.aspect});
    function render({pixels=false,draws=false}={}){
      const buckets={main:{triangles:0,calls:0},shadow:{triangles:0,calls:0}};
      const saved=[];let framebuffer=gl.getParameter(gl.FRAMEBUFFER_BINDING);
      const bind=gl.bindFramebuffer;
      if(draws){
        gl.bindFramebuffer=function(target,fb){if(target===gl.FRAMEBUFFER||target===gl.DRAW_FRAMEBUFFER)framebuffer=fb;return bind.call(this,target,fb);};
        for(const name of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){
          const fn=gl[name];if(!fn)continue;saved.push([name,fn]);
          gl[name]=function(...args){
            if(args[0]===gl.TRIANGLES){
              const elements=name.startsWith('drawElements'),count=args[elements?1:2];
              const instances=name.endsWith('Instanced')?args[elements?4:3]||1:1;
              const bucket=framebuffer?buckets.shadow:buckets.main;
              bucket.triangles+=count/3*instances;bucket.calls++;
            }
            return fn.apply(this,args);
          };
        }
      }
      let rgba=null;
      try{
        renderer.setRenderTarget(null);renderer.shadowMap.needsUpdate=true;
        renderer.render(scene,camera);
        if(pixels){rgba=new Uint8Array(viewport.width*viewport.height*4);gl.readPixels(0,0,viewport.width,viewport.height,gl.RGBA,gl.UNSIGNED_BYTE,rgba);}
      }finally{
        for(const [name,fn] of saved)gl[name]=fn;
        if(draws)gl.bindFramebuffer=bind;
      }
      return {rgba,...(draws?{main:buckets.main,shadow:buckets.shadow,all:{triangles:buckets.main.triangles+buckets.shadow.triangles,calls:buckets.main.calls+buckets.shadow.calls}}:{})};
    }
    function textureState(){
      const textures=new Map();
      scene.traverse(o=>{for(const m of Array.isArray(o.material)?o.material:[o.material]){
        if(!m)continue;
        for(const t of Object.values(m))if(t?.isTexture)textures.set(t.uuid,t);
        for(const u of Object.values(m.uniforms||{}))if(u.value?.isTexture)textures.set(u.value.uuid,u.value);
      }});
      return [...textures].map(([id,t])=>{
        const image=t.image,width=image?.width||0,height=image?.height||0;
        let pixelBytes=null,hashError=null;
        try{
          if(image?.data&&ArrayBuffer.isView(image.data))pixelBytes=new Uint8Array(image.data.buffer,image.data.byteOffset,image.data.byteLength);
          else if(width&&height){let canvas=image;if(!image.getContext){canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;canvas.getContext('2d').drawImage(image,0,0);}pixelBytes=canvas.getContext('2d').getImageData(0,0,width,height).data;}
        }catch(error){hashError=error.message;}
        let hash=2166136261;if(pixelBytes)for(const byte of pixelBytes){hash^=byte;hash=Math.imul(hash,16777619);}
        return {id,width,height,version:t.version,pixelBytes:pixelBytes?.length||0,contentFNV1a32:pixelBytes?(hash>>>0).toString(16).padStart(8,'0'):null,hashError};
      }).sort((a,b)=>a.id.localeCompare(b.id));
    }
    function difference(before,after){
      let sum=0,roiSum=0,count=0,roiCount=0,changed=0,beforeSum=0,afterSum=0;
      for(let y=0;y<viewport.height;y++)for(let x=0;x<viewport.width;x++){
        // readPixels uses bottom-up rows; ROI is stated in screenshot coordinates.
        const i=((viewport.height-1-y)*viewport.width+x)*4;
        let pixelChanged=false;
        for(let c=0;c<3;c++){
          const d=Math.abs(before[i+c]-after[i+c]);sum+=d;count++;beforeSum+=before[i+c];afterSum+=after[i+c];
          if(y>=165&&y<270){roiSum+=d;roiCount++;}
          pixelChanged ||= d!==0;
        }
        if(pixelChanged)changed++;
      }
      return {beforeMeanRGB:beforeSum/count,afterMeanRGB:afterSum/count,mae:sum/count,maeNormalized:sum/count/255,waterMae:roiSum/roiCount,waterMaeNormalized:roiSum/roiCount/255,changedPixelFraction:changed/(viewport.width*viewport.height),waterRoiTopOrigin:{x:0,y:165,width:viewport.width,height:105}};
    }
    const texturesBeforeWarmup=textureState(),cameraBefore=cameraValue();
    sea.material.uniforms.time.value=0;
    render();
    const texturesAfterWarmup=textureState();
    // No adapter is applied in this control render. The fingerprint baseline
    // is taken after initial canvas upload/readback has completed.
    const before=render({draws:true});delete before.rgba;
    const texturesBefore=textureState();
    const textureWarmupControl={initial:texturesBeforeWarmup,afterFirstRender:texturesAfterWarmup,afterSecondRender:texturesBefore,stableAfterFirstRender:JSON.stringify(texturesAfterWarmup)===JSON.stringify(texturesBefore)};
    let t=performance.now();const firstCounts=adapter.apply(scene),firstApplyMs=performance.now()-t;
    const after=render({draws:true});delete after.rgba;
    adapter.restore(scene);
    t=performance.now();const secondCounts=adapter.apply(scene),cachedApplyMs=performance.now()-t;
    const afterCached=render({draws:true});delete afterCached.rgba;
    const waveFrames=[];
    for(const time of [0,1,3]){
      adapter.restore(scene);sea.material.uniforms.time.value=time;
      const original=render({pixels:true}).rgba;
      adapter.apply(scene);sea.material.uniforms.time.value=time;
      const simplified=render({pixels:true}).rgba;
      waveFrames.push({time,metrics:difference(original,simplified)});
    }
    const texturesAfter=textureState(),cameraAfter=cameraValue();
    const result={wasmUnavailable:typeof WebAssembly==='undefined',scenario:{id:'stage1',stage:1,seconds:4},state:q.state,before,after,afterCached,firstApplyMs,cachedApplyMs,firstCounts,secondCounts,waveFrames,camera:{before:cameraBefore,after:cameraAfter},cameraUnchanged:JSON.stringify(cameraBefore)===JSON.stringify(cameraAfter),sourceTexturesUnchanged:JSON.stringify(texturesBefore)===JSON.stringify(texturesAfter),textureHashesComplete:texturesBefore.every(t=>t.contentFNV1a32!==null)&&texturesAfter.every(t=>t.contentFNV1a32!==null),textureWarmupControl,textureFingerprints:{before:texturesBefore,after:texturesAfter},sourceTextureRgbaBytes:texturesBefore.reduce((n,t)=>n+t.width*t.height*4,0),textureCount:texturesBefore.length};
    adapter.restore(scene);adapter.dispose();
    return result;
  },{prefix,viewport});
  const sourcesUnchangedDuringRun=JSON.stringify(sourceHashes)===JSON.stringify(await sourceHashesNow());
  const result={sourceHashes,sourcesUnchangedDuringRun,base:'54a94b1c17751b88581f8c91a0cc8697e1498e49',release:'island-v2-20261107-34',viewport,seed,browser:browser.version(),notes:['one secondary-seed stage sample, not a gameplay mean','CPU timings from headless software-rendered Chromium; no phone performance claim','all draw counts include main framebuffer and shadow framebuffer triangle submissions','wave metrics compare identical fixed times and camera; RGB MAE range is 0 to 255'],...measured,errors,denied};
  result.checks={sourcesUnchangedDuringRun,wasmUnavailable:result.wasmUnavailable,drawsPresent:result.before.all.triangles>0&&result.after.all.triangles>0,cachedDrawsMatch:JSON.stringify(result.after)===JSON.stringify(result.afterCached),cameraUnchanged:result.cameraUnchanged,sourceTexturesUnchanged:result.sourceTexturesUnchanged,textureReadbackControlStable:result.textureWarmupControl.stableAfterFirstRender,textureHashesComplete:result.textureHashesComplete,pixelReadsPresent:result.waveFrames.every(f=>f.metrics.beforeMeanRGB>0&&f.metrics.afterMeanRGB>0),noPageErrors:errors.length===0,noExternalRequests:denied.length===0};
  if(Object.values(result.checks).some(ok=>!ok))process.exitCode=1;
  await fs.mkdir(path.join(out,'verification'),{recursive:true});
  await fs.writeFile(path.join(out,'verification','runtime-extra.json'),JSON.stringify(result,null,2));
  console.log(JSON.stringify({before:result.before.all,after:result.after.all,firstApplyMs:result.firstApplyMs,cachedApplyMs:result.cachedApplyMs,waveFrames:result.waveFrames,sourceTexturesUnchanged:result.sourceTexturesUnchanged,cameraUnchanged:result.cameraUnchanged,errors,denied},null,2));
}finally{await browser.close();}
