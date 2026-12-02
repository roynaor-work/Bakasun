// Completed GPU drawing costs for low/high in a separate, symmetric tier run.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile,writeFile} from 'node:fs/promises';
import {startServer} from './server.mjs';
const {chromium}=createRequire(import.meta.url)('playwright'),file=new URL('../verification/repeated-frames.json',import.meta.url);
const result=JSON.parse(await readFile(file,'utf8')),primary=JSON.parse(await readFile(new URL('../verification/measurements.json',import.meta.url),'utf8'));
assert.equal(result.scenes.length,12);
result.tierMethod='Symmetric before/low/high/high/low/before, 4 samples per block, 8 per tier per scene; one completed warm drawing plus setQuality drawing per block. Synchronous 1x1 RGBA readPixels for every warm/sample drawing. Separate run from mid.';
const server=await startServer(),browser=await chromium.launch({headless:true,executablePath:'/usr/bin/chromium',args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 for(const sport of ['hoops','soccer']){
  const context=await browser.newContext({viewport:{width:844,height:390},deviceScaleFactor:1});
  await context.addInitScript(()=>Object.defineProperty(globalThis,'WebAssembly',{value:undefined}));
  await context.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin!==server.url||/\.wasm|draco.*worker|draco_decoder/.test(u.pathname)){result.blocked.push(u.pathname);return route.abort();}return route.continue();});
  const page=await context.newPage();page.on('pageerror',e=>result.errors.push({sport,error:e.message}));page.on('console',m=>{if(m.type()==='error')result.errors.push({sport,error:m.text()});});
  await page.goto(`${server.url}/workout/island/design/render-quality-v1/tools/probe.html?sport=${sport}&${primary.flags}`);await page.waitForFunction(()=>window.ready===true,{},{timeout:300000});
  for(let index=0;index<6;index++){
   const row=result.scenes.find(s=>s.sport===sport&&s.index===index),meta=await page.evaluate(i=>probe.stepScene(i),index);assert.deepEqual(meta.pose,row.pose);assert.deepEqual(meta.camera,row.camera);row.tiers={};
   for(const level of ['before','low','high','high','low','before']){
    const v=await page.evaluate(async level=>{probe.setQuality(level);return probe.bench(4,1,false,true);},level);assert.deepEqual(v.pose,row.pose);assert.equal(v.timingMode,'readPixelsCompletion');
    if(row.tiers[level])row.tiers[level].samples.push(...v.samples);else row.tiers[level]=v;
   }
   console.log(sport,index+1,JSON.stringify(Object.fromEntries(Object.entries(row.tiers).map(([k,v])=>[k,v.samples.reduce((a,b)=>a+b,0)/v.samples.length]))));
  }
  await context.close();
 }
 assert.equal(result.errors.length,0);assert.equal(result.blocked.length,0);await writeFile(file,JSON.stringify(result,null,2)+'\n');
}finally{await browser.close();await server.close();}
