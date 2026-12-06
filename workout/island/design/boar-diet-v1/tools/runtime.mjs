// Reproducible local-only browser capture and Node geometry build.
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {gzipSync,gunzipSync} from 'node:zlib';
import {simplifyCaptured} from './runtime-policy.mjs';
const require=createRequire(import.meta.url);
const {chromium}=require('playwright');
const sharp=require('sharp');
const here=path.dirname(fileURLToPath(import.meta.url));
const out=path.resolve(here,'..');
const repo=path.resolve(out,'../../../..');
const prefix='/workout/island/design/boar-diet-v1/';
const viewport={width:844,height:390};
const scenarios=[
  {id:'stage1',stage:1,seconds:4},
  {id:'boars',lineup:true},
  {id:'king',kind:'king',z:-16},
  {id:'hive',kind:'hive',z:-38},
  {id:'turtle',kind:'turtle',z:-20},
  {id:'leviathan',kind:'leviathan',z:-40}
];
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.css':'text/css','.ttf':'font/ttf','.png':'image/png','.glb':'model/gltf-binary','.bin':'application/octet-stream'};
await fs.mkdir(path.join(out,'verification'),{recursive:true});
await fs.mkdir(path.join(out,'models'),{recursive:true});
const origin='http://boar-diet.invalid';
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking','--mute-audio']});
const rows=[];
const geometries=new Map();
let pack={version:1,base:'54a94b1c17751b88581f8c91a0cc8697e1498e49',seedOnly:true,geometries:{}};
if(process.argv.includes('--reuse'))pack=JSON.parse(gunzipSync(await fs.readFile(path.join(out,'models','runtime-pack.json.gz'))).toString('utf8'));
const assetRows=[];
try{
  for(const s of scenarios){
    console.log('begin',s.id);
    const context=await browser.newContext({viewport,deviceScaleFactor:1,hasTouch:true,isMobile:true,serviceWorkers:'block'});
    const denied=[];const errors=[];
    await context.route('**/*',async route=>{const url=route.request().url();if(!url.startsWith(origin+'/')){denied.push(url);await route.abort();return;}
      const pathname=decodeURIComponent(new URL(url).pathname),file=path.resolve(repo,'.'+pathname+(pathname.endsWith('/')?'index.html':''));
      if(!file.startsWith(repo+path.sep)){denied.push(url);await route.abort();return;}
      try{await route.fulfill({status:200,contentType:types[path.extname(file)]||'application/octet-stream',body:await fs.readFile(file)});}catch{errors.push('missing '+pathname);await route.fulfill({status:404,body:''});}
    });
    await context.addInitScript(()=>{
      let seed=4242;Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
      Object.defineProperty(globalThis,'WebAssembly',{value:undefined,configurable:false});
      localStorage.setItem('boar-island-quality','normal');
      localStorage.setItem('island.sound','off');
      // Hold the autonomous loop; test steps remain explicit.
      let next=0;const pending=new Map();
      window.__nativeRAF=requestAnimationFrame;
      requestAnimationFrame=cb=>{pending.set(++next,cb);return next;};
      cancelAnimationFrame=id=>pending.delete(id);
    });
    const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(90000);
    await page.goto(origin+'/workout/island/minigames/boar-island/index.html?qa&island=1&touch=1&quietUi=1',{waitUntil:'load'});
    await page.waitForFunction(()=>window.__boar&&window.__three,null,{polling:100});
    console.log('ready',s.id);
    await page.evaluate(s=>{
      const q=window.__boar;q.hold(true);
      requestAnimationFrame=window.__nativeRAF;
      if(s.stage)q.start(s.stage);else q.sandbox(1);
      if(s.lineup)q.lineup();
      if(s.kind)q.spawn(s.kind,s.z);
      if(s.seconds)q.step(Math.round(s.seconds*30),1/30);
      const {scene,renderer,camera}=window.__three;
      renderer.setPixelRatio(1);renderer.setSize(844,390);renderer.shadowMap.autoUpdate=true;
      for(const el of document.body.children)if(el.id!=='scene')el.style.setProperty('visibility','hidden','important');
      document.querySelector('#scene').style.setProperty('visibility','visible','important');
      document.documentElement.style.overflow='hidden';document.body.style.margin='0';
      renderer.shadowMap.needsUpdate=true;renderer.render(scene,camera);
    },s);
    const capture=await page.evaluate(async known=>{
      const {scene,renderer,camera}=window.__three;
      const adapter=await import('/workout/island/design/boar-diet-v1/runtime-adapter.mjs');
      const rows=[];const seen=new Map();
      scene.traverse(o=>{if(!o.isMesh||!o.geometry?.attributes.position)return;const g=o.geometry;
        const id=adapter.geometryKey(g);if(seen.has(id)){seen.get(id).instances++;return;}
        const b64=a=>{const bytes=new Uint8Array(a.buffer,a.byteOffset,a.byteLength);let s='';for(let i=0;i<bytes.length;i+=16384)s+=String.fromCharCode(...bytes.subarray(i,i+16384));return btoa(s);};
        const attributes={};for(const [k,a]of Object.entries(g.attributes))attributes[k]={itemSize:a.itemSize,data:b64(a.array),normalized:a.normalized};
        const m=Array.isArray(o.material)?o.material[0]:o.material;
        const row={id,staticWorld:!!o.parent?.isScene,instances:1,attributes,indices:g.index?Array.from(g.index.array):null,parameters:g.parameters||null,groups:g.groups||[],material:{type:m.type,shader:!!m.isShaderMaterial,vertexShader:m.vertexShader||'',alphaTest:m.alphaTest,transparent:m.transparent,emissive:m.emissive?.getHex(),program:m.customProgramCacheKey?.()},sample:{name:o.name,position:o.position.toArray()},triangles:(g.index?.count||g.attributes.position.count)/3};
        if(!known.includes(id))rows.push(row);seen.set(id,row);
      });
      const gl=renderer.getContext(),draws={main:{triangles:0,calls:0},shadow:{triangles:0,calls:0}},saved=[];let framebuffer=gl.getParameter(gl.FRAMEBUFFER_BINDING);const bind=gl.bindFramebuffer;gl.bindFramebuffer=function(target,fb){if(target===gl.FRAMEBUFFER||target===gl.DRAW_FRAMEBUFFER)framebuffer=fb;return bind.call(this,target,fb);};
      for(const name of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){const fn=gl[name];if(!fn)continue;saved.push([name,fn]);gl[name]=function(...args){if(args[0]===gl.TRIANGLES){const count=args[name.startsWith('drawElements')?1:2],instances=name.endsWith('Instanced')?args[name.startsWith('drawElements')?4:3]||1:1;const bucket=framebuffer?draws.shadow:draws.main;bucket.triangles+=count/3*instances;bucket.calls++;}return fn.apply(this,args);};}
      renderer.shadowMap.needsUpdate=true;renderer.render(scene,camera);
      for(const [name,fn] of saved)gl[name]=fn;
      gl.bindFramebuffer=bind;
      const main=draws.main,all={triangles:main.triangles+draws.shadow.triangles,calls:main.calls+draws.shadow.calls};
      const textures=new Map();scene.traverse(o=>{const mats=Array.isArray(o.material)?o.material:[o.material];for(const m of mats){if(!m)continue;for(const v of Object.values(m)){if(v?.isTexture)textures.set(v.uuid,v);}for(const u of Object.values(m.uniforms||{}))if(u.value?.isTexture)textures.set(u.value.uuid,u.value);}});
      const sourceTextureRgbaBytes=[...textures.values()].reduce((n,t)=>n+(t.image?.width||0)*(t.image?.height||0)*4,0);
      return {geometries:rows,wasmUnavailable:typeof WebAssembly==='undefined',render:{all,main,shadowTriangles:all.triangles-main.triangles,sourceTextureRgbaBytes,textureCount:textures.size},camera:{position:camera.position.toArray(),quaternion:camera.quaternion.toArray(),fov:camera.fov,aspect:camera.aspect},state:window.__boar.state};
    },[...geometries.keys()]);
    for(const g of capture.geometries){for(const a of Object.values(g.attributes)){const b=Buffer.from(a.data,'base64');a.array=Array.from(new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)));delete a.data;}if(!geometries.has(g.id))geometries.set(g.id,g);}
    console.log(s.id,JSON.stringify(capture.render),capture.geometries.length);
    await page.screenshot({path:path.join(out,'verification',`runtime-${s.id}-before.png`)});
    for(const g of capture.geometries){const t=performance.now(),reused=!!pack.geometries[g.id],result=pack.geometries[g.id]||simplifyCaptured(g);assetRows.push({id:g.id,staticWorld:g.staticWorld,instances:g.instances,...result.stats,reused,nodeMs:+(performance.now()-t).toFixed(2)});if(result.stats.afterTriangles<result.stats.beforeTriangles)pack.geometries[g.id]=result;}
    await fs.writeFile(path.join(out,'models','runtime-pack.json.gz'),gzipSync(JSON.stringify(pack),{level:9}));
    const after=await page.evaluate(async prefix=>{const {scene,renderer,camera}=window.__three;const THREE=await import('/workout/island/minigames/boar-island/vendor/three.module.js');const {createGeometryAdapter,loadGeometryPack}=await import(prefix+'runtime-adapter.mjs');const pack=await loadGeometryPack(prefix+'models/runtime-pack.json.gz');const t=performance.now();window.__diet=createGeometryAdapter(THREE,pack,{liveFallback:false});const matches=window.__diet.apply(scene);const ms=performance.now()-t;
      const gl=renderer.getContext(),draws={main:{triangles:0,calls:0},shadow:{triangles:0,calls:0}},saved=[];let framebuffer=gl.getParameter(gl.FRAMEBUFFER_BINDING);const bind=gl.bindFramebuffer;gl.bindFramebuffer=function(target,fb){if(target===gl.FRAMEBUFFER||target===gl.DRAW_FRAMEBUFFER)framebuffer=fb;return bind.call(this,target,fb);};
      for(const name of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){const fn=gl[name];if(!fn)continue;saved.push([name,fn]);gl[name]=function(...args){if(args[0]===gl.TRIANGLES){const count=args[name.startsWith('drawElements')?1:2],instances=name.endsWith('Instanced')?args[name.startsWith('drawElements')?4:3]||1:1;const bucket=framebuffer?draws.shadow:draws.main;bucket.triangles+=count/3*instances;bucket.calls++;}return fn.apply(this,args);};}
      renderer.shadowMap.needsUpdate=true;renderer.render(scene,camera);for(const [name,fn]of saved)gl[name]=fn;gl.bindFramebuffer=bind;
      const frustum=new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)),bySource={};scene.traverse(o=>{if(!o.isMesh||!o.geometry?.attributes.position)return;let visible=true;for(let p=o;p;p=p.parent)visible=visible&&p.visible;if(!visible||!frustum.intersectsObject(o))return;const id=o.userData.boarDietSource||'original';bySource[id]=(bySource[id]||0)+(o.geometry.index?.count||o.geometry.attributes.position.count)/3;});
      return {render:{all:{triangles:draws.main.triangles+draws.shadow.triangles,calls:draws.main.calls+draws.shadow.calls},main:draws.main,shadowTriangles:draws.shadow.triangles},rankedSources:Object.entries(bySource).sort((a,b)=>b[1]-a[1]).slice(0,20),adapterMs:ms,matches,camera:{position:camera.position.toArray(),quaternion:camera.quaternion.toArray(),fov:camera.fov,aspect:camera.aspect}};
    },prefix);
    await page.screenshot({path:path.join(out,'verification',`runtime-${s.id}-after.png`)});
    const beforePixels=await sharp(path.join(out,'verification',`runtime-${s.id}-before.png`)).removeAlpha().raw().toBuffer(),afterPixels=await sharp(path.join(out,'verification',`runtime-${s.id}-after.png`)).removeAlpha().raw().toBuffer();
    let sum=0,waterSum=0,waterN=0;for(let i=0;i<beforePixels.length;i++){const d=Math.abs(beforePixels[i]-afterPixels[i]);sum+=d;const y=Math.floor(i/3/844);if(y>=165&&y<270){waterSum+=d;waterN++;}}
    const metrics={mae:sum/beforePixels.length,maeNormalized:sum/beforePixels.length/255,waterMae:waterSum/waterN};
    console.log('after',s.id,JSON.stringify(after.render),JSON.stringify(metrics));
    console.log('sources',s.id,JSON.stringify(after.rankedSources));
    rows.push({scenario:s,state:capture.state,wasmUnavailable:capture.wasmUnavailable,before:capture.render,after:after.render,rankedSources:after.rankedSources,adapterMs:after.adapterMs,matches:after.matches,camera:{before:capture.camera,after:after.camera},metrics,screenshots:{before:`runtime-${s.id}-before.png`,after:`runtime-${s.id}-after.png`},errors,denied});
    await context.close();
  }
  await fs.writeFile(path.join(out,'verification','runtime-assets.json'),JSON.stringify(assetRows,null,2));
  await fs.writeFile(path.join(out,'verification','runtime.json'),JSON.stringify({base:'54a94b1c17751b88581f8c91a0cc8697e1498e49',release:'island-v2-20261107-34',viewport,seed:4242,browser:browser.version(),rows,summary:{meanBeforeTriangles:rows.reduce((n,r)=>n+r.before.all.triangles,0)/rows.length,meanAfterTriangles:rows.reduce((n,r)=>n+r.after.all.triangles,0)/rows.length}},null,2));
}finally{await browser.close();}
