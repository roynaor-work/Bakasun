// Requires Playwright + Chromium. No network requests. Renders vectors directly.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import path from 'node:path';
const root = path.dirname(fileURLToPath(import.meta.url));
const executablePath = process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);
const browser = await chromium.launch({headless:true, executablePath, args:['--no-sandbox']});
const page = await browser.newPage({deviceScaleFactor:1});
const sizes = [20,29,40,58,60,76,80,87,120,152,167,180,1024];
async function render(src,dst,w,h,alpha=false) {
  let data=await readFile(path.join(root,src),'utf8');
  data=data.replace(/width="\d+" height="\d+"/,`width="${w}" height="${h}"`);
  await page.setViewportSize({width:w,height:h});
  await page.setContent(`<style>html,body{margin:0;background:transparent;width:100%;height:100%;overflow:hidden}svg{display:block}</style>${data}`);
  await page.evaluate(()=>document.fonts.ready);
  await page.screenshot({path:path.join(root,dst),omitBackground:alpha});
}
try {
  for(const name of ['a-city','b-play','c-gateway']) await render(`icons/${name}.svg`,`icons/${name}-1024.png`,1024,1024);
  for(const size of sizes) await render('icons/a-city.svg',`icons/ios/AppIcon.appiconset/icon-${size}.png`,size,size);
  await render('icons/a-city.svg','icons/google-play-512.png',512,512);
  for(const layer of ['background','foreground','monochrome']) await render(`icons/android/${layer}.svg`,`icons/android/${layer}.png`,1080,1080,layer!=='background');
  for(const lang of ['he','en']) {
    await render(`feature/feature-${lang}.svg`,`feature/feature-${lang}.png`,1024,500);
    await render(`screenshot-frames/frame-${lang}.svg`,`screenshot-frames/frame-${lang}.png`,2868,1320,true);
  }
  console.log('Rendered 24 PNG files from original SVG sources');
} finally { await browser.close(); }
