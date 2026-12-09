// Local deterministic opening sequence. Counts submitted triangles, not FPS.
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const dir=path.dirname(fileURLToPath(import.meta.url)),out=path.resolve(dir,'..'),repo=path.resolve(out,'../../../..');
const viewport={width:844,height:390},origin='http://boar-diet.invalid',prefix='/workout/island/design/boar-diet-v1/';
const tracked=['tools/qem.mjs','tools/project-attributes.mjs','tools/runtime-policy.mjs','runtime-adapter.mjs','models/runtime-pack.json.gz'];
async function hashes(){return Object.fromEntries(await Promise.all(tracked.map(async name=>[name,crypto.createHash('sha256').update(await fs.readFile(path.join(out,name))).digest('hex')])));}
const sourceHashes=await hashes(),errors=[],external=[],missing=[];
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking','--mute-audio']});
try{
  const context=await browser.newContext({viewport,deviceScaleFactor:1,hasTouch:true,isMobile:true,serviceWorkers:'block'});
  const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.css':'text/css','.ttf':'font/ttf','.png':'image/png','.gz':'application/octet-stream'};
  await context.route('**/*',async route=>{const url=route.request().url();
    if(!url.startsWith(origin+'/')){external.push(url);await route.abort();return;}
    const pathname=decodeURIComponent(new URL(url).pathname),file=path.resolve(repo,'.'+pathname+(pathname.endsWith('/')?'index.html':''));
    if(!file.startsWith(repo+path.sep)){external.push(url);await route.abort();return;}
    try{await route.fulfill({status:200,contentType:types[path.extname(file)]||'application/octet-stream',body:await fs.readFile(file)});}catch{missing.push(pathname);await route.fulfill({status:404,body:''});}
  });
  await context.addInitScript(()=>{
    let seed=4242;Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
    Object.defineProperty(globalThis,'WebAssembly',{value:undefined,configurable:false});
    localStorage.setItem('boar-island-quality','normal');localStorage.setItem('island.sound','off');
    window.__nativeRAF=requestAnimationFrame;requestAnimationFrame=()=>0;cancelAnimationFrame=()=>{};
  });
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(90000);
  await page.goto(origin+'/workout/island/minigames/boar-island/index.html?qa&island=1&touch=1&quietUi=1',{waitUntil:'load'});
  await page.waitForFunction(()=>window.__boar&&window.__three,null,{polling:100});
  await page.evaluate(async prefix=>{
    __boar.hold(true);requestAnimationFrame=window.__nativeRAF;__boar.start(1);
    const THREE=await import('/workout/island/minigames/boar-island/vendor/three.module.js');
    const {createGeometryAdapter,loadGeometryPack}=await import(prefix+'runtime-adapter.mjs');
    window.__sequenceAdapter=createGeometryAdapter(THREE,await loadGeometryPack(prefix+'models/runtime-pack.json.gz'),{liveFallback:false});
    const {renderer}=__three;renderer.setPixelRatio(1);renderer.setSize(844,390);renderer.shadowMap.autoUpdate=true;
    window.__sequenceProbe=()=>{
      const {renderer,scene,camera}=__three,gl=renderer.getContext(),draws={main:{triangles:0,calls:0},shadow:{triangles:0,calls:0}},saved=[];
      let framebuffer=gl.getParameter(gl.FRAMEBUFFER_BINDING);const bind=gl.bindFramebuffer;
      gl.bindFramebuffer=function(target,fb){if(target===gl.FRAMEBUFFER||target===gl.DRAW_FRAMEBUFFER)framebuffer=fb;return bind.call(this,target,fb);};
      for(const name of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){const fn=gl[name];if(!fn)continue;saved.push([name,fn]);gl[name]=function(...args){if(args[0]===gl.TRIANGLES){const count=args[name.startsWith('drawElements')?1:2],instances=name.endsWith('Instanced')?args[name.startsWith('drawElements')?4:3]||1:1,b=framebuffer?draws.shadow:draws.main;b.triangles+=count/3*instances;b.calls++;}return fn.apply(this,args);};}
      try{renderer.shadowMap.needsUpdate=true;renderer.render(scene,camera);}finally{for(const [name,fn]of saved)gl[name]=fn;gl.bindFramebuffer=bind;}
      return {all:{triangles:draws.main.triangles+draws.shadow.triangles,calls:draws.main.calls+draws.shadow.calls},main:draws.main,shadow:draws.shadow};
    };
  },prefix);
  const frames=[];
  for(let i=0;i<24;i++){
    const frame=await page.evaluate(index=>{
      const q=__boar,a=window.__sequenceAdapter,{scene,camera,sea}=__three;
      q.step(15,1/30);const state=q.state,time=q.clock().t;
      sea.material.uniforms.time.value=time;
      const camBefore={position:camera.position.toArray(),quaternion:camera.quaternion.toArray(),fov:camera.fov,aspect:camera.aspect};
      const before=window.__sequenceProbe(),start=performance.now(),matched=a.apply(scene),applyMs=performance.now()-start,after=window.__sequenceProbe();
      const camAfter={position:camera.position.toArray(),quaternion:camera.quaternion.toArray(),fov:camera.fov,aspect:camera.aspect};
      a.restore(scene);
      return {index,time,mode:state.mode,alive:state.enemies.length,kinds:state.enemies.map(e=>e.kind),before,after,applyMs,matched,cameraUnchanged:JSON.stringify(camBefore)===JSON.stringify(camAfter),wasmUnavailable:typeof WebAssembly==='undefined'};
    },i);
    frames.push(frame);console.log(JSON.stringify({sample:i+1,time:frame.time,alive:frame.alive,before:frame.before.all.triangles,after:frame.after.all.triangles}));
  }
  const summary={};for(const side of ['before','after']){summary[side]={};for(const pass of ['all','main','shadow']){const values=frames.map(f=>f[side][pass].triangles).sort((a,b)=>a-b);summary[side][pass]={mean:values.reduce((a,b)=>a+b,0)/values.length,p95:values[Math.ceil(values.length*.95)-1],max:values.at(-1)};}}
  const stable=JSON.stringify(sourceHashes)===JSON.stringify(await hashes());
  const result={base:'54a94b1c17751b88581f8c91a0cc8697e1498e49',release:'island-v2-20261107-34',seed:4242,viewport,browser:browser.version(),seconds:12,sampleInterval:.5,samples:24,quality:'normal',note:'Fixed game-time steps; every capture forces all shadow passes. This is not an FPS benchmark. Water shader time follows the simulated game clock.',sourceHashes,sourcesUnchanged:stable,summary,errors,external,missing,frames};
  await fs.writeFile(path.join(out,'verification','runtime-sequence.json'),JSON.stringify(result,null,2));
  if(errors.length||external.length||missing.length||!stable||frames.some(f=>!f.cameraUnchanged||!f.wasmUnavailable||f.mode!=='battle'))throw Error('Sequence verification failed; inspect runtime-sequence.json');
  console.log(JSON.stringify(summary));await context.close();
}finally{await browser.close();}
