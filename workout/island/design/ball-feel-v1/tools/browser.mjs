import {readFile,writeFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'/opt/codex/cua_node/lib/node_modules/playwright/index.mjs');
const root=path.resolve(fileURLToPath(new URL('../../../../../',import.meta.url)));
const pack=path.join(root,'workout/island/design/ball-feel-v1'),temporary='/tmp/ball-feel-captures';
await mkdir(temporary,{recursive:true});
const benchmark=process.argv.includes('--benchmark'),smoke=process.argv.includes('--smoke'),capture=!process.argv.includes('--benchmark-only')&&!smoke;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,
  args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-timer-throttling']});
const context=await browser.newContext({viewport:{width:844,height:390},deviceScaleFactor:1,offline:true});
const requests=[],errors=[],failures=[];
await context.addInitScript(()=>{globalThis.WebAssembly=undefined;});
await context.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(url.hostname!=='127.0.0.1'){failures.push(url.href);return route.abort();}
  const file=path.resolve(root,'.'+decodeURIComponent(url.pathname));
  if(!file.startsWith(root+path.sep))return route.abort();
  try {
    const body=await readFile(file),ext=path.extname(file),type={'.mjs':'text/javascript','.js':'text/javascript','.json':'application/json','.html':'text/html','.png':'image/png','.glb':'model/gltf-binary'}[ext]||'application/octet-stream';
    requests.push({path:url.pathname,bytes:body.length});
    return route.fulfill({status:200,body,contentType:type,headers:{'Cross-Origin-Opener-Policy':'same-origin','Cross-Origin-Embedder-Policy':'require-corp'}});
  }catch(error){errors.push({file,message:String(error)});return route.fulfill({status:404,body:'Missing local file'});}
});
const page=await context.newPage();page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
await page.goto('http://127.0.0.1:8765/workout/island/design/ball-feel-v1/preview.html?capture=1&ballFeel=1');
await page.waitForFunction(()=>window.ballFeelReady,{timeout:30000});
const environment=await page.evaluate(()=>{
  const gl=window.ballFeelReview.fixture.renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');
  return {userAgent:navigator.userAgent,webgl:gl.getParameter(gl.VERSION),vendor:ext&&gl.getParameter(ext.UNMASKED_VENDOR_WEBGL),renderer:ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),isolated:crossOriginIsolated,wasm:typeof WebAssembly};
});
const captures=[],readability=[];
async function shot(file){await page.locator('canvas').screenshot({path:file});return createHash('sha256').update(await readFile(file)).digest('hex');}
if(capture) {
  const sequences=await page.evaluate(()=>window.ballFeelReview.sequences);
  for(const [sequence,spec] of Object.entries(sequences)) {
    await page.evaluate(s=>window.ballFeelReview.configure({sequence:s,enabled:true,diameter:12}),sequence);
    for(let i=0;i<spec.times.length;i++) {
      const time=spec.times[i],metrics=await page.evaluate(t=>window.ballFeelReview.seek(t),time),file=path.join(temporary,`${sequence}-${i}.png`);
      const sha256=await shot(file);captures.push({sequence,index:i,time,sha256,...metrics});
    }
  }
  for(const sequence of ['swish','goal'])for(const enabled of [false,true])for(const diameter of [8,10,12,14]) {
    await page.evaluate(o=>window.ballFeelReview.configure(o),{sequence,enabled,diameter});
    const metrics=await page.evaluate(()=>window.ballFeelReview.seek(.44));
    const stem=`read-${sequence}-${enabled?'after':'before'}-${diameter}`,file=path.join(temporary,stem+'.png'),sha256=await shot(file);
    // A matched frame with just the ball hidden isolates the ball silhouette and contrast.
    await page.evaluate(()=>{const f=window.ballFeelReview.fixture;f.ballRoot.visible=false;f.draw();});
    await shot(path.join(temporary,stem+'-background.png'));
    readability.push({sequence,enabled,diameter,stem,sha256,...metrics});
  }
  // Net contact comparison at equal time and 12-pixel ball diameter.
  for(const sequence of ['swish','rim','goal','wide'])for(const enabled of [false,true]) {
    await page.evaluate(o=>window.ballFeelReview.configure(o),{sequence,enabled,diameter:12});
    const time=sequence==='swish'||sequence==='rim'?.80:.74;await page.evaluate(t=>window.ballFeelReview.seek(t),time);
    await shot(path.join(temporary,`contact-${sequence}-${enabled?'after':'before'}.png`));
  }
  await writeFile(path.join(temporary,'frames.json'),JSON.stringify({captures,readability},null,2)+'\n');
  execFileSync('python3',[path.join(pack,'tools/compose.py'),temporary,pack],{stdio:'inherit'});
  // Exercise actual review controls in the non-capture layout as well.
  await page.evaluate(()=>document.body.classList.remove('capture'));
  await page.selectOption('#sequence','wide');await page.waitForFunction(()=>window.ballFeelReview.fixture?.inspect().sport==='soccer');
  await page.click('#toggle');await page.selectOption('#size','8');await page.click('#reset');
  await page.click('#play');await page.waitForTimeout(120);await page.click('#play');
  await page.setViewportSize({width:390,height:844});
  const layout=await page.evaluate(()=>({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,bodyText:document.querySelector('canvas').textContent}));
  if(layout.scrollWidth>layout.width)errors.push('Mobile horizontal overflow');
  await writeFile(path.join(pack,'verification/browser.json'),JSON.stringify({environment,browser:browser.version(),viewport:[844,390],DPR:1,offline:true,
    requestMethod:'All local requests fulfilled from repository files, offline context; no HTTP server or sockets',errors,failures,requests,captures,readability,layout},null,2)+'\n');
  console.log(JSON.stringify({environment,frames:captures.length,errors,failures,layout}));
}
if(smoke) {
  await page.evaluate(()=>document.body.classList.remove('capture'));
  await page.selectOption('#sequence','goal');await page.click('#toggle');await page.selectOption('#size','8');
  await page.click('#reset');await page.click('#play');await page.waitForTimeout(150);await page.click('#play');
  const before=await page.evaluate(()=>window.ballFeelReview.fixture.inspect());
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.evaluate(()=>window.ballFeelReview.configure({enabled:true,sequence:'goal'}));
  const reduced=await page.evaluate(()=>window.ballFeelReview.seek(.14));
  await page.setViewportSize({width:390,height:844});
  const layout=await page.evaluate(()=>({width:innerWidth,scrollWidth:document.documentElement.scrollWidth}));
  if(layout.width!==layout.scrollWidth)errors.push('Mobile overflow');
  if(reduced.feel.trailLength!==0||reduced.feel.dustActive!==0)errors.push('Reduced motion did not suppress trail/dust');
  if(before.sport!=='soccer'||before.enabled!==false||before.ball.diameter!==8)errors.push('Review controls mismatch');
  await writeFile(path.join(pack,'verification/controls.json'),JSON.stringify({environment,before,reduced,layout,errors,failures},null,2)+'\n');
  console.log(JSON.stringify({smoke:true,errors,failures,layout}));
}
if(benchmark) {
  await page.setViewportSize({width:844,height:390});
  const rows=[];
  // ABBA, then BAAB: paired scene draws after texture/program warmup.
  for(const sport of ['hoops','soccer'])for(let round=0;round<8;round++) {
    const enabled=[false,true,true,false,true,false,false,true][round],sequence=sport==='hoops'?'swish':'goal';
    await page.evaluate(o=>window.ballFeelReview.configure(o),{sequence,enabled,diameter:12});
    const result=await page.evaluate(({sequence})=>{
      const f=window.ballFeelReview.fixture,gl=f.renderer.getContext(),frames=180,warmup=60,cpu=[],draw=[],total=[];
      for(let i=0;i<warmup;i++){f.update(sequence,(i%90)/60,1/60);f.draw();}gl.finish();f.reset(sequence);
      for(let i=0;i<frames;i++) {
        if(i%90===0)f.reset(sequence);
        const t=(i%90+1)/60,start=performance.now();f.update(sequence,t,1/60);const updated=performance.now();
        f.draw();gl.finish();const end=performance.now();cpu.push(updated-start);draw.push(end-updated);total.push(end-start);
      }
      // Tight repeated update loop increases timing resolution without counting draw submission.
      const begin=performance.now();for(let i=0;i<6000;i++){if(i%90===0)f.reset(sequence);f.update(sequence,(i%90+1)/60,1/60);}
      const updateBatchMs=(performance.now()-begin)/6000;
      return {cpu,draw,total,updateBatchMs,scene:f.inspect(),timerQuery:Boolean(gl.getExtension('EXT_disjoint_timer_query_webgl2'))};
    },{sequence});
    rows.push({sport,enabled,round,...result});console.log(JSON.stringify({sport,enabled,round,updateBatchMs:result.updateBatchMs}));
  }
  await writeFile(path.join(pack,'verification/performance.json'),JSON.stringify({environment,browser:browser.version(),method:'gl.finish wall time, 180 frames after 60 warmup, 8 alternating blocks per sport; no browser CPU throttling',rows,errors,failures},null,2)+'\n');
}
await browser.close();if(errors.length||failures.length)process.exitCode=1;
