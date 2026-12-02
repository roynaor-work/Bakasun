/** Local-only Playwright controlled-timestamp experiment. No npm install required. */
import {createServer} from 'node:http';
import {readFile,writeFile,mkdir,stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {fileURLToPath,pathToFileURL} from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';
import {summarizeFrames} from './metrics.mjs';
import {encodeTraceRun} from './trace-codec.mjs';

const packageRoot=fileURLToPath(new URL('../',import.meta.url));
const repo=path.resolve(packageRoot,'../../../..');
const verification=path.join(packageRoot,'verification');
await mkdir(verification,{recursive:true});
const candidates=[process.env.PLAYWRIGHT_MODULE,'playwright','/opt/codex/cua_node/lib/node_modules/playwright/index.mjs','/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs'].filter(Boolean);
let playwright;
for(const candidate of candidates){try{playwright=await import(candidate.startsWith('/')?pathToFileURL(candidate).href:candidate);break;}catch{}}
if(!playwright)throw Error('Use an already installed Playwright via PLAYWRIGHT_MODULE. This tool never downloads dependencies.');
const types={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.json':'application/json','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.glb':'model/gltf-binary','.bin':'application/octet-stream'};
const server=createServer(async(req,res)=>{
  try{
    const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=path.resolve(repo,'.'+pathname);
    if(!file.startsWith(repo+path.sep))throw Error('outside repository');
    const data=await readFile(file);res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(data);
  }catch{res.writeHead(404);res.end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin=`http://127.0.0.1:${server.address().port}`;
const flags=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'];
let browser;
try{
  browser=await playwright.chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:flags});
  const context=await browser.newContext({viewport:{width:844,height:390},deviceScaleFactor:1,serviceWorkers:'block'});
  const blocked=[],wasm=[],failures=[],errors=[],warnings=[];
  await context.addInitScript(()=>{
    // Any attempt to compile WASM or open an external connection is a failure.
    for(const name of ['compile','compileStreaming','instantiate','instantiateStreaming'])Object.defineProperty(WebAssembly,name,{value:()=>{throw Error('WASM is disabled in frame-pacing-v1');}});
  });
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.pathname.endsWith('.wasm')){wasm.push(url.pathname);return route.abort();}
    if(url.origin!==origin&&!['data:','blob:'].includes(url.protocol)){blocked.push(url.href);return route.abort();}
    if(/\.(ogg|mp3|wav|mp4|webm)$/.test(url.pathname)){blocked.push(url.pathname);return route.abort();}
    return route.continue();
  });
  const page=await context.newPage();
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{if(message.type()==='warning')warnings.push(message.text());if(message.type()==='error')errors.push(message.text());});
  page.on('response',r=>{if(r.status()>=400)failures.push({status:r.status(),path:new URL(r.url()).pathname});});
  // Replays, audio, decorative FX/referees and crowd3D stay off in BOTH arms.
  // Full field, current athlete body, current movement and current cameras remain.
  const params='hoopsShow=0&soccerShow=0&hoopsCrowd3d=0&soccerCrowd3d=0&hoopsReferee=0&soccerReferee=0&soccerTier=1&soccerV8=0&soccerFxV1=0';
  await page.goto(`${origin}/workout/island/design/frame-pacing-v1/index.html?${params}`);
  await page.waitForFunction(()=>window.pacing?.ready,{timeout:30000});
  const smoke=process.argv.includes('--smoke'),drawEveryFrame=process.argv.includes('--draw-every-frame');
  const cases=[],traces=[];
  const games=process.env.GAMES?.split(',')||['hoops','soccer'];
  const rates=process.env.RATES?.split(',').map(Number)||(smoke?[60]:[30,60,90,120]),drops=process.env.DROPS?.split(',').map(Number)||(smoke?[3]:[0,1,3,10]);
  for(const game of games)for(const hz of rates)for(const drop of drops){
    const pair=[];
    for(const smooth of [false,true]){
      const capture=drop===(smoke?3:10)&&hz===(smoke?60:90);
      const run=await page.evaluate(options=>window.pacing.run(options),{game,hz,drop,smooth,seconds:smoke?2:8,drawEveryFrame,capture,keepView:true});
      // Warmup stays in the trace, is excluded consistently from both arms' metrics.
      const measured=run.frames.filter(f=>f.t>=(smoke?1:2));
      const summary=summarizeFrames(measured);
      const scanout=[...run.frames.map(f=>({...f,dt:1/hz})),...run.skipped].sort((a,b)=>a.t-b.t).filter(f=>f.t>=(smoke?1:2));
      const scanoutSummary=summarizeFrames(scanout);
      const coverage=Object.fromEntries(['ball','player','controlled'].map(key=>[key,measured.filter(f=>{const p=f.projected[key];return p&&p.x>=0&&p.x<=844&&p.y>=0&&p.y<=390&&p.z>=-1&&p.z<=1;}).length/measured.length]));
      const physicsJson=JSON.stringify(run.physics),eventsJson=JSON.stringify(run.events);
      const digest=value=>createHash('sha256').update(value).digest('hex');
      pair.push({physicsJson,eventsJson});
      cases.push({game,hz,drop,smooth,cameraOptions:run.cameraOptions,summary,scanoutSummary,coverage,physicsSha256:digest(physicsJson),eventsSha256:digest(eventsJson),eventCount:run.events.length,loadMetrics:run.loadMetrics,finalMetrics:run.finalMetrics});
      const traceFrames=run.frames.map(({players,viewCpuMs,...frame})=>frame);
      traces.push(JSON.stringify(encodeTraceRun({game,hz,drop,smooth,cameraOptions:run.cameraOptions,frames:traceFrames,skipped:run.skipped,physics:run.physics,events:run.events})));
      console.log(`${game} ${hz}Hz drop=${drop} ${smooth?'after':'before'}: ${run.frames.length} callbacks, camera jerk=${summary.camera.jerkRms.toFixed(3)}`);
      if(capture)await page.screenshot({path:path.join(verification,`${game}-${smooth?'after':'before'}.png`)});
    }
    assert.equal(pair[0].physicsJson,pair[1].physicsJson,`${game}/${hz}/${drop}: full sampled ball trajectory/score must match`);
    assert.equal(pair[0].eventsJson,pair[1].eventsJson,`${game}/${hz}/${drop}: ordered event stream must match`);
  }
  const metadata={baseCommit:'54a94b1c17751b88581f8c91a0cc8697e1498e49',version:'island-v2-20261107-34',browser:await browser.version(),viewport:{width:844,height:390},flags,params,simulatedRefresh:true,hardwareRefreshMeasured:false,drawEveryFrame,drawPolicy:drawEveryFrame?'all callbacks':'actual GPU draw for four 90Hz/drop10 screenshots; every callback runs the real view and captures final transforms; soccer also performs its existing load warmup draws',warmupSeconds:smoke?1:2,scriptedSeconds:smoke?2:8,smoke,blocked,wasm,failures,errors,warnings,cases};
  const suffix=process.env.OUTPUT_SUFFIX||(smoke?'-smoke':'');
  await writeFile(path.join(verification,`browser${suffix}.json`),JSON.stringify(metadata,null,2)+'\n');
  await writeFile(path.join(verification,`traces${suffix}.jsonl.gz`),gzipSync(traces.join('\n')+'\n',{level:9}));
  assert.equal(blocked.length,0,'no external/media requests');assert.equal(wasm.length,0,'no WASM requests');assert.equal(errors.length,0,'no browser errors');assert.equal(failures.length,0,'all local resources load');
}finally{
  await browser?.close();await new Promise(resolve=>server.close(resolve));
}
