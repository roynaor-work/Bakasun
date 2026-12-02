import {createRequire} from 'node:module';
import {writeFile,mkdir,readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {startServer} from './server.mjs';
const require=createRequire(import.meta.url),{chromium}=require('playwright');
const out=fileURLToPath(new URL('../verification/',import.meta.url)),tmp='/tmp/render-quality-v1';await mkdir(tmp,{recursive:true});
const server=await startServer(),browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const flags='hoopsV8=0&hoopsV5=0&hoopsV4=0&hoopsShow=0&hoopsCrowd3d=0&hoopsReferee=0&soccerV8=0&soccerCrowd3d=0&soccerReferee=0&soccerShow=0&soccerTier=0';
const onlySport=process.argv.includes('--soccer-only')?'soccer':process.argv.includes('--hoops-only')?'hoops':null;
const result=onlySport?JSON.parse(await readFile(`${out}measurements.json`,'utf8')):{base:'54a94b1c17751b88581f8c91a0cc8697e1498e49',browser:browser.version(),viewport:[844,390],deviceScaleFactor:1,flags,scenes:[],errors:[],requests:[],blocked:[]};
if(onlySport)result.scenes=result.scenes.filter(s=>s.sport!==onlySport);
const smoke=process.argv.includes('--smoke');
result.timingMode='submissionGlFinish';
try{
 for(const sport of onlySport?[onlySport]:['hoops','soccer']){
  const context=await browser.newContext({viewport:{width:844,height:390},deviceScaleFactor:1});
  await context.addInitScript(()=>{Object.defineProperty(globalThis,'WebAssembly',{value:undefined,configurable:false});});
  await context.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin!==server.url||/\.wasm(?:\?|$)|draco.*worker|draco_decoder/.test(u.pathname)){result.blocked.push(u.pathname);return route.abort();}result.requests.push(u.pathname);return route.continue();});
  const page=await context.newPage();page.setDefaultTimeout(300000);
  const fatal=new Promise((_,reject)=>page.on('pageerror',e=>{result.errors.push({sport,error:e.message});console.error(sport,e.message);reject(e);}));
  page.on('console',m=>{if(m.type()==='error'){result.errors.push({sport,error:m.text()});console.error(sport,m.text());}});
  await page.goto(`${server.url}/workout/island/design/render-quality-v1/tools/probe.html?sport=${sport}&${flags}`);
  await Promise.race([page.waitForFunction(()=>window.ready===true),fatal]);console.log(sport,'ready');
  result[sport]={gpu:await page.evaluate(()=>probe.gpu()),load:await page.evaluate(()=>probe.view.report?.()||probe.view.metrics())};
  for(let i=0;i<(smoke?1:6);i++){
   const scene={sport,index:i,...await page.evaluate(i=>probe.stepScene(i),i),variants:{}};
   for(const level of ['before','mid','mid','before']){
    await page.evaluate(l=>probe.setQuality(l),level);
    const measured=await page.evaluate(n=>probe.bench(n),smoke?3:40);
    console.log(sport,i+1,level,'mean ms',Math.round(measured.samples.reduce((a,b)=>a+b,0)/measured.samples.length*100)/100);
    if(scene.variants[level]){scene.variants[level].samples.push(...measured.samples);continue;}
    scene.variants[level]=measured;
    await page.screenshot({path:`${tmp}/${sport}-${i+1}-${level}.png`});
    for(const kind of ['mask','background','reference']){
     if(level==='mid'&&kind==='reference')continue;
     const data=await page.evaluate(kind=>probe.mask({scale:kind==='reference'?4:probe.view.renderer.getPixelRatio(),background:kind==='background'}),kind);
     await writeFile(`${tmp}/${sport}-${i+1}-${level}-${kind}.png`,Buffer.from(data.split(',')[1],'base64'));
    }
    if(level==='mid'){
     const data=await page.evaluate(()=>probe.mask({scale:probe.view.renderer.getPixelRatio(),selected:true}));await writeFile(`${tmp}/${sport}-${i+1}-${level}-focus.png`,Buffer.from(data.split(',')[1],'base64'));
    }
   }
   scene.tiers={};for(const level of ['low','high']){await page.evaluate(l=>probe.setQuality(l),level);scene.tiers[level]=await page.evaluate(n=>probe.bench(n),smoke?2:12);}
   if(i===0){
    scene.aa={};for(const aa of ['raw','msaa','fxaa']){
     await page.evaluate(aa=>{probe.setQuality('mid',aa);probe.view.renderer.setPixelRatio(1);probe.view.renderer.setSize(844,390,false);},aa);
     scene.aa[aa]=await page.evaluate(n=>probe.bench(n),smoke?2:12);
     const data=await page.evaluate(()=>probe.mask());await writeFile(`${tmp}/${sport}-aa-${aa}.png`,Buffer.from(data.split(',')[1],'base64'));
    }
   }
   result.scenes.push(scene);console.log(sport,i+1,'captured');
  }
  await writeFile(`${out}measurements.json`,JSON.stringify(result,null,2));await context.close();
 }
}finally{await browser.close();await server.close();}
await writeFile(`${out}measurements.json`,JSON.stringify(result,null,2));console.log('complete',result.errors.length,'errors',result.blocked.length,'blocked');
