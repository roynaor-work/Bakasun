// Deterministic local-only paired rendering of native-decoded defense assets.
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import fs from 'node:fs/promises';
const require=createRequire(import.meta.url),{chromium}=require('playwright');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const repo=path.resolve(root,'../../../..');
const baseline=process.env.BOAR_DIET_BASELINE||'/tmp/boar-diet-defense';
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.png':'image/png','.glb':'model/gltf-binary'};
const output=path.join(root,'verification');
const baselineOnly=process.argv.includes('--baseline-only');
const selectedScenario=process.argv.find(a=>a.startsWith('--scenario='))?.slice('--scenario='.length);
const blocked=[],missing=[],errors=[];
async function diskResponse(url){
  const u=new URL(url),p=decodeURIComponent(u.pathname);
  const base=p.startsWith('/baseline/')?baseline:repo;
  const relative=p.startsWith('/baseline/')?p.slice(10):p;
  const file=path.resolve(base,'.'+(relative.startsWith('/')?relative:'/'+relative));
  if(file!==base&&!file.startsWith(base+path.sep))throw Error('Path outside permitted disk root');
  return {body:await fs.readFile(file),contentType:types[path.extname(file)]||'application/octet-stream'};
}
// Every browser request is fulfilled from disk. No DNS, HTTP server or sockets.
const origin='http://boar-diet.local';
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--mute-audio']});
function metrics(before,after,slots){
 let sum=0,max=0,n=0,fgSum=0,fgN=0,intersection=0,union=0;
 const roi=slots.map(x=>({id:x.id,rect:x.rect,sum:0,n:0,fgSum:0,fgN:0}));
 for(let i=0;i<before.length;i+=4){
  const x=(i/4)%844,y=389-Math.floor(i/4/844),b=before[i+3]>127,a=after[i+3]>127,fg=b||a;
  if(b&&a)intersection++;if(fg)union++;
  const d=[0,1,2].reduce((s,c)=>s+Math.abs(before[i+c]-after[i+c]),0);
  sum+=d;n+=3;max=Math.max(max,...[0,1,2].map(c=>Math.abs(before[i+c]-after[i+c])));
  if(fg){fgSum+=d;fgN+=3;}
  for(const r of roi){const [rx,ry,rw,rh]=r.rect;if(x>=rx&&x<rx+rw&&y>=ry&&y<ry+rh){r.sum+=d;r.n+=3;if(fg){r.fgSum+=d;r.fgN+=3;}}}
 }
 return {rgbMae255:sum/n,rgbMaeNormalized:sum/n/255,foregroundRgbMae255:fgSum/Math.max(1,fgN),foregroundPixels:union,silhouetteIoU:intersection/Math.max(1,union),maxChannelDifference:max,roi:roi.map(r=>({id:r.id,rect:r.rect,rgbMae255:r.sum/r.n,foregroundRgbMae255:r.fgSum/Math.max(1,r.fgN)}))};
}
const boars=['boar-amber','boar-ash','boar-striped'],guards=['guard-ranger','guard-lookout','guard-keeper'];
const scenarios=[
 {id:'defense-boars-detail',ids:boars,clip:'trot',camera:{position:[0,2.25,8.2],target:[0,.7,0],fov:36},xs:[-2.6,0,2.6],scale:1.5},
 {id:'defense-guards-detail',ids:guards,clip:'alert',camera:{position:[0,1.9,5.4],target:[0,.72,0],fov:36},xs:[-1.65,0,1.65],scale:1.25},
 {id:'defense-boss-detail',ids:['alien-boss'],camera:{position:[0,3.6,7],target:[0,.6,0],fov:36},xs:[0],scale:1},
 {id:'defense-scene-props',ids:['farm-island','crop-patch','farm-shelter','guard-station','island-palm'],camera:{position:[0,5.7,16],target:[0,.8,0],fov:36},xs:[-5.6,-2.8,0,2.8,5.6],scale:1,normalizeMaxDimension:2.55},
 {id:'defense-boars-distance',ids:boars,clip:'trot',camera:{position:[0,5.2,21],target:[0,.65,0],fov:36},xs:[-4.2,0,4.2],scale:1},
 {id:'defense-guards-distance',ids:guards,clip:'patrol',camera:{position:[0,4.4,16],target:[0,.65,0],fov:36},xs:[-3.4,0,3.4],scale:1}
];
// Rejected experiments stay outside the shipped model set. Include one only when
// the builder supplied it; rendering the experiment does not approve it.
try{
 await fs.access(path.join(baseline,'rejected-boar-amber.glb'));
 scenarios.push({id:'defense-boar-rejected',ids:['boar-amber'],afterPaths:['/baseline/rejected-boar-amber.glb'],clip:'trot',camera:{position:[0,1.9,3.7],target:[0,.8,0],fov:36},xs:[0],scale:1});
}catch{}
const rows=[];
try{
 const context=await browser.newContext({viewport:{width:844,height:390},deviceScaleFactor:1,serviceWorkers:'block'});
 await context.addInitScript(()=>{Object.defineProperty(globalThis,'WebAssembly',{value:undefined,configurable:false});});
 await context.route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.origin!==origin){blocked.push(u.href);return route.abort();}
  try{const response=await diskResponse(u.href);return route.fulfill({status:200,...response,headers:{'cache-control':'no-store'}});}
  catch(e){missing.push({url:u.href,error:String(e)});return route.fulfill({status:404,body:String(e)});}
 });
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.stack||String(e)));
 await page.goto(origin+'/workout/island/design/boar-diet-v1/verification/viewer.html');
 await page.waitForFunction(()=>window.captureReady,{timeout:20000});
 for(const s of scenarios.filter(s=>!selectedScenario||s.id===selectedScenario)){
  console.log('Capturing',s.id,baselineOnly?'baseline':'pair');
  const pair={};
  const scales=await Promise.all(s.ids.map(async id=>{
   if(!s.normalizeMaxDimension)return s.scale;
   const source=await page.evaluate(p=>window.defenseCapture.inspect(p),`/baseline/${id}.glb`);
   return s.normalizeMaxDimension/Math.max(...source.bounds[0].map((v,k)=>source.bounds[1][k]-v));
  }));
  for(const mode of (baselineOnly?['before']:['before','after'])){
   const assets=s.ids.map((id,i)=>({id,path:mode==='before'?`/baseline/${id}.glb`:(s.afterPaths?.[i]||`../models/${id}-diet.glb`),x:s.xs[i],yaw:.35,scale:scales[i],offset:mode==='after'?pair.before.result.placements[i].offset:undefined}));
   const spec={assets,camera:s.camera,time:.37,clip:s.clip};
   const result=await page.evaluate(spec=>window.defenseCapture.render(spec),spec);
   const name=`${s.id}-${mode}.png`;await page.locator('canvas').screenshot({path:path.join(output,name),omitBackground:false});
   pair[mode]={file:name,result};
  }
  if(baselineOnly){rows.push({id:s.id,assets:s.ids,camera:s.camera,placements:pair.before.result.placements,screenshots:{before:pair.before.file},before:pair.before.result.render,wasmUnavailable:pair.before.result.wasmUnavailable});continue;}
  const slots=pair.before.result.rois;
  rows.push({id:s.id,assets:s.ids,experimentOnly:!!s.afterPaths,clip:s.clip||null,time:.37,camera:s.camera,placements:pair.before.result.placements,scale:s.scale,screenshots:{before:pair.before.file,after:pair.after.file},before:pair.before.result.render,after:pair.after.result.render,wasmUnavailable:pair.before.result.wasmUnavailable&&pair.after.result.wasmUnavailable,metrics:metrics(Buffer.from(pair.before.result.pixelsBase64,'base64'),Buffer.from(pair.after.result.pixelsBase64,'base64'),slots)});
  if(s.id==='defense-scene-props'){
   // The projected crop rectangle overlaps a small part of its neighbour. An
   // isolated render at the same world transform verifies the retained crop
   // without counting changed pixels from the island inside that rectangle.
   const i=s.ids.indexOf('crop-patch'),placement=pair.before.result.placements[i],isolated={};
   for(const mode of ['before','after']){
    const spec={assets:[{id:'crop-patch',path:mode==='before'?'/baseline/crop-patch.glb':'../models/crop-patch-diet.glb',yaw:.35,scale:scales[i],offset:placement.offset}],camera:s.camera,time:.37};
    isolated[mode]=await page.evaluate(spec=>window.defenseCapture.render(spec),spec);
   }
   rows.at(-1).isolatedCropMetrics={note:'Only crop-patch rendered; same camera, lighting and world transform as the group. Group ROI also includes neighbouring island pixels.',...metrics(Buffer.from(isolated.before.pixelsBase64,'base64'),Buffer.from(isolated.after.pixelsBase64,'base64'),isolated.before.rois)};
  }
  console.log(s.id,JSON.stringify(rows.at(-1).metrics));
 }
 if(selectedScenario&&!rows.length)throw Error('Unknown scenario '+selectedScenario);
 const report={baseCommit:'54a94b1c17751b88581f8c91a0cc8697e1498e49',baselineOnly,capturedAt:new Date().toISOString(),viewport:[844,390],dpr:1,browser:await browser.version(),renderer:'ANGLE SwiftShader',purpose:'Asset inspection studio. These draw counts are separate from actual game frame budgets.',renderSetup:{toneMapping:'ACESFilmic',exposure:.96,shadows:false,antialias:true,background:'#d9e3db',hemiIntensity:2.2,sunIntensity:3,rimIntensity:1.3},method:'RGB mean absolute difference over identical camera/frame/object transforms; foreground union alpha>127 excludes empty background; per-asset ROI from baseline projected world bounds plus2pixels; silhouette IoU uses alpha masks',blockedExternalRequests:blocked,missingLocalRequests:missing,errors,scenarios:rows};
 if(selectedScenario){
  const previous=JSON.parse(await fs.readFile(path.join(output,'images.json'),'utf8'));
  report.scenarios=previous.scenarios.map(s=>rows.find(r=>r.id===s.id)||s);
  for(const row of rows)if(!report.scenarios.some(r=>r.id===row.id))report.scenarios.push(row);
  report.capturedAt=previous.capturedAt;report.updatedAt=new Date().toISOString();
  report.recaptureHistory=[...(previous.recaptureHistory||[]),{capturedAt:report.updatedAt,scenarios:rows.map(r=>r.id)}];
 }
 await fs.writeFile(path.join(output,'images.json'),JSON.stringify(report,null,2)+'\n');
 if(blocked.length||missing.length||errors.length||rows.some(r=>!r.wasmUnavailable))throw Error('Capture checks failed; inspect verification/images.json');
}finally{await browser.close();}
