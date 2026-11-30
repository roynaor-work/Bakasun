// Installed Playwright + Chromium only. Screenshots are evidence, not package assets.
import assert from 'node:assert/strict';
import {readFile, mkdir, writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {createServer} from 'node:http';

const root=fileURLToPath(new URL('../',import.meta.url));
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || '/opt/codex/cua_node/lib/node_modules/playwright/index.mjs');
const output=process.env.GAME_ICONS_EVIDENCE || '/tmp/bakasun-game-icons-v1';
await mkdir(output,{recursive:true});
const icons=JSON.parse(await readFile(join(root,'icons.json'),'utf8'));
// Managed Chromium blocks file: navigation. Serve the one self-contained
// document over loopback, then put the browser offline before all checks.
const html=await readFile(join(root,'preview.html'));
const server=createServer((req,res)=>{
  if(req.url!=='/preview.html'){res.writeHead(404);res.end();return;}
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(html);
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const previewUrl=`http://127.0.0.1:${server.address().port}/preview.html`;
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH || '/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage']});
const errors=[], requests=[];
const summary={icons:icons.length,browser:browser.version(),offline:true,captures:[],rasterChecks:0};
try {
  const context=await browser.newContext({viewport:{width:1440,height:1000},deviceScaleFactor:1,serviceWorkers:'block'});
  context.on('request',r=>requests.push(r.url()));
  await context.route(/^https?:/,route=>route.request().url()===previewUrl?route.continue():route.abort());
  const page=await context.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.goto(previewUrl);
  await context.setOffline(true);
  assert.equal(await page.locator('.card').count(),80);
  assert.equal(await page.locator('symbol').count(),80);
  assert.equal(await page.locator('.icon').count(),640);
  const geometry=await page.locator('.icon').evaluateAll(nodes=>nodes.map(n=>{
    const box=n.getBoundingClientRect(), shape=n.querySelector('use').getBBox();
    return {width:box.width,height:box.height,shape:shape.width>0&&shape.height>0};
  }));
  for(const g of geometry) {assert.ok([24,48].includes(g.width));assert.equal(g.width,g.height);assert.ok(g.shape);}
  for(const theme of ['light','dark'])for(const state of ['normal','emphasized']){
    const values=await page.locator(`.sample.${theme}.${state}`).first().evaluate(n=>{
      const css=getComputedStyle(n);return {ink:css.getPropertyValue('--gi-ink'),emphasis:css.getPropertyValue('--gi-emphasis').trim()};
    });
    assert.equal(values.ink.trim(),theme==='dark'?'#f4f8ff':'#14243b');
    assert.equal(values.emphasis,state==='emphasized'?'1':'');
  }
  // Rasterize both individual SVGs and the actual symbol artwork in all four
  // states and sizes. Compare pixels, ensure nonempty output and distinct states.
  const sources=await Promise.all(icons.map(async i=>({id:i.id,svg:await readFile(join(root,'icons',i.id+'.svg'),'utf8')})));
  const rasterPage=await context.newPage();
  const symbols=await page.locator('.sprite').evaluate(n=>n.outerHTML);
  await rasterPage.setContent(symbols);
  const raster=await rasterPage.evaluate(async sources=>{
    const decode=async (svg,size)=>{
      const image=new Image();
      const url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));
      try {image.src=url;await image.decode();const canvas=document.createElement('canvas');canvas.width=canvas.height=size;
        const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0,size,size);return [...ctx.getImageData(0,0,size,size).data];
      } finally {URL.revokeObjectURL(url);}
    };
    let count=0;const failures=[];
    for(const {id,svg} of sources){
      const symbol=document.getElementById(id);
      for(const size of [24,48]){
        const variants=[];
        for(const dark of [false,true])for(const emphasized of [false,true]){
          const style=`--gi-ink:${dark?'#f4f8ff':'#14243b'};--gi-accent:${dark?'#65d7ff':'#006bba'};--gi-fill:${dark?'#214865':'#d8efff'};--gi-tile:${dark?'#18344e':'#e6f4ff'};--gi-emphasis:${emphasized?1:0};--gi-stroke:${emphasized?2.3:2}`;
          const single=svg.replace('<svg ',`<svg style="${style}" `);
          const sprite=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" style="${style}"><defs>${new XMLSerializer().serializeToString(symbol)}</defs><use href="#${id}"/></svg>`;
          const a=await decode(single,size),b=await decode(sprite,size);
          if(!a.some((v,i)=>i%4===3&&v>0))failures.push(id+': blank');
          if(a.some((v,i)=>v!==b[i]))failures.push(id+': sprite differs');
          variants.push(a);count++;
        }
        if(JSON.stringify(variants[0])===JSON.stringify(variants[1]))failures.push(id+': no emphasized difference');
        if(JSON.stringify(variants[0])===JSON.stringify(variants[2]))failures.push(id+': no dark difference');
      }
    }
    return {count,failures};
  },sources);
  summary.rasterChecks=raster.count;
  assert.deepEqual(raster.failures,[]);
  await rasterPage.close();
  await page.screenshot({path:join(output,'preview-desktop-light.png'),fullPage:true});
  summary.captures.push('preview-desktop-light.png');
  await page.locator('#names').uncheck();
  assert.equal(await page.locator('code').first().evaluate(n=>getComputedStyle(n).visibility),'hidden');
  await page.locator('#names').check();
  await page.emulateMedia({colorScheme:'dark'});
  await page.screenshot({path:join(output,'preview-desktop-dark.png'),fullPage:true});
  summary.captures.push('preview-desktop-dark.png');
  for(const group of ['sports','racing','space-ships','rescue-pursuit','general']){
    await page.locator(`section[data-group="${group}"]`).screenshot({path:join(output,group+'.png')});
    summary.captures.push(group+'.png');
  }
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(()=>scrollTo(0,0));
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.screenshot({path:join(output,'preview-mobile-dark.png'),fullPage:true});
  summary.captures.push('preview-mobile-dark.png');
  await page.screenshot({path:join(output,'preview-mobile-viewport.png')});
  summary.captures.push('preview-mobile-viewport.png');
  assert.deepEqual(requests.filter(u=>/^https?:/.test(u)),[previewUrl]);
  assert.deepEqual(errors,[]);
  summary.externalRequests=0;summary.errors=errors;
  await writeFile(join(output,'verification.json'),JSON.stringify(summary,null,2)+'\n');
  console.log(JSON.stringify(summary,null,2));
} finally {await browser.close();await new Promise(resolve=>server.close(resolve));}
