// Actual GPU completion: every scene, 5 counterbalanced pairs, 4 frames per
// variant per pair (20 per side). Keep the original submission-only measurements.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile,writeFile} from 'node:fs/promises';
import {cpus,availableParallelism,arch,platform} from 'node:os';
import {startServer} from './server.mjs';
const {chromium}=createRequire(import.meta.url)('playwright');
const primary=JSON.parse(await readFile(new URL('../verification/measurements.json',import.meta.url),'utf8'));
assert.equal(primary.scenes.length,12);
const result={method:'5 counterbalanced AB/BA pairs x 4 frames per side, after 4 completed warm drawings per side. Every warm/sample drawing ends in synchronous 1x1 RGBA readPixels, because gl.finish alone did not synchronize SwiftShader. No RAF pacing. Completed drawing plus readback latency, not live-game FPS.',timingMode:'readPixelsCompletion',samplesPerSide:20,scenes:[],errors:[],blocked:[]};
result.host={cpu:cpus()[0]?.model,logicalCPUs:cpus().length,availableParallelism:availableParallelism(),arch:arch(),platform:platform()};
const server=await startServer(),browser=await chromium.launch({headless:true,executablePath:'/usr/bin/chromium',args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 for(const sport of ['hoops','soccer']){
  const context=await browser.newContext({viewport:{width:844,height:390},deviceScaleFactor:1});
  await context.addInitScript(()=>Object.defineProperty(globalThis,'WebAssembly',{value:undefined}));
  await context.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin!==server.url||/\.wasm|draco.*worker|draco_decoder/.test(u.pathname)){result.blocked.push(u.pathname);return route.abort();}return route.continue();});
  const page=await context.newPage();page.on('pageerror',e=>result.errors.push({sport,error:e.message}));page.on('console',m=>{if(m.type()==='error')result.errors.push({sport,error:m.text()});});
  await page.goto(`${server.url}/workout/island/design/render-quality-v1/tools/probe.html?sport=${sport}&${primary.flags}`);
  await page.waitForFunction(()=>window.ready===true,{},{timeout:300000});
  result[sport]=await page.evaluate(()=>probe.gpu());
  result[sport].synchronizationControl=await page.evaluate(()=>{const gl=probe.view.renderer.getContext(),pixel=new Uint8Array(4),values=[];for(let i=0;i<3;i++){const start=performance.now();probe.draw();gl.finish();const submittedMs=performance.now()-start;gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);values.push({submittedMs,completedMs:performance.now()-start});}return values;});
  for(let index=0;index<6;index++){
   const original=primary.scenes.find(s=>s.sport===sport&&s.index===index),meta=await page.evaluate(i=>probe.stepScene(i),index);
   assert.deepEqual(meta.pose,original.pose);assert.deepEqual(meta.camera,original.camera);
   const row={sport,index,pose:meta.pose,camera:meta.camera,blocks:[],variants:{before:[],mid:[]}};
   for(const level of ['before','mid'])await page.evaluate(async level=>{probe.setQuality(level);await probe.bench(2,2,false,true);},level);
   for(let pair=0;pair<5;pair++){
    const block={pair,order:pair%2?['mid','before']:['before','mid']};
    for(const level of block.order){
     const v=await page.evaluate(async level=>{probe.setQuality(level);return probe.bench(4,0,false,true);},level);
     assert.equal(v.timingMode,'readPixelsCompletion');
     assert.deepEqual(v.pose,meta.pose);block[level]=v.samples;row.variants[level].push(...v.samples);
    }
    row.blocks.push(block);
    console.log(sport,index+1,'completed pairs',pair+1);
   }
   const means=Object.fromEntries(Object.entries(row.variants).map(([key,v])=>[key,v.reduce((a,b)=>a+b,0)/v.length]));
   await page.evaluate(()=>probe.setQuality('mid'));
   await page.screenshot({path:`/tmp/render-quality-v1/${sport}-${index+1}-repeat-mid.png`});
   console.log(sport,index+1,JSON.stringify(means),'delta%',((means.mid/means.before-1)*100).toFixed(1));
   result.scenes.push(row);
  }
  await context.close();
 }
 assert.equal(result.errors.length,0);assert.equal(result.blocked.length,0);
 await writeFile(new URL('../verification/repeated-frames.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
}finally{await browser.close();await server.close();}
