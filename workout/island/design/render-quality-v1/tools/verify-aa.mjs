// Run AFTER verify.mjs. This replaces the preliminary same-context AA timings
// with true non-MSAA contexts for the none/FXAA comparison, keeping all 24 photos.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile,writeFile} from 'node:fs/promises';
import {startServer} from './server.mjs';
const {chromium}=createRequire(import.meta.url)('playwright'),file=new URL('../verification/measurements.json',import.meta.url),data=JSON.parse(await readFile(file,'utf8'));
const completed=JSON.parse(await readFile(new URL('../verification/repeated-frames.json',import.meta.url),'utf8'));
assert.equal(data.scenes.length,12);
const server=await startServer({nativeAA:false}),browser=await chromium.launch({headless:true,executablePath:'/usr/bin/chromium',args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 for(const sport of ['hoops','soccer']){
  const context=await browser.newContext({viewport:{width:844,height:390},deviceScaleFactor:1});
  await context.addInitScript(()=>Object.defineProperty(globalThis,'WebAssembly',{value:undefined}));
  await context.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin!==server.url||/\.wasm|draco.*worker|draco_decoder/.test(u.pathname)){data.blocked.push(u.pathname);return route.abort();}data.requests.push(u.pathname);return route.continue();});
  const page=await context.newPage();page.on('pageerror',e=>{data.errors.push({sport,error:e.message});console.error(e.message);});page.on('console',m=>{if(m.type()==='error')data.errors.push({sport,error:m.text()});});
  await page.goto(`${server.url}/workout/island/design/render-quality-v1/tools/probe.html?sport=${sport}&${data.flags}`);await page.waitForFunction(()=>window.ready===true,{},{timeout:300000});
  const scene=data.scenes.find(s=>s.sport===sport&&s.index===0),meta=await page.evaluate(()=>probe.stepScene(0)),gpu=await page.evaluate(()=>probe.gpu());
  assert.equal(gpu.antialias,false);assert.equal(gpu.samples,0);assert.deepEqual(meta.pose,scene.pose,'AA control must keep the same pose');assert.deepEqual(meta.camera,scene.camera);
  const measuredMSAA=completed.scenes.find(s=>s.sport===sport&&s.index===0),msaa={samples:measuredMSAA.variants.mid,pose:measuredMSAA.pose,context:data[sport].gpu,timingMode:'readPixelsCompletion'};scene.aa={msaa};
  for(const mode of ['none','fxaa']){
   await page.evaluate(mode=>probe.setQuality('mid',mode==='none'?'msaa':'fxaa'),mode);
   const v=await page.evaluate(()=>probe.bench(20,4,false,true));assert.equal(v.timingMode,'readPixelsCompletion');v.context=gpu;scene.aa[mode]=v;
   const png=await page.evaluate(()=>probe.mask());await writeFile(`/tmp/render-quality-v1/${sport}-aa-${mode}.png`,Buffer.from(png.split(',')[1],'base64'));
   console.log(sport,mode,v.samples.reduce((a,b)=>a+b,0)/v.samples.length);
  }
  await context.close();
 }
 assert.equal(data.errors.length,0);assert.equal(data.blocked.length,0);await writeFile(file,JSON.stringify(data,null,2)+'\n');
}finally{await browser.close();await server.close();}
