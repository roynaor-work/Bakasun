import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {access} from 'node:fs/promises';
import {extname,resolve,sep} from 'node:path';
import {createRequire} from 'node:module';

const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_MODULE??'playwright');
const root=execFileSync('git',['rev-parse','--show-toplevel'],{encoding:'utf8'}).trim();
const origin='https://island-audit.invalid';
const type={
  '.mjs':'text/javascript','.js':'text/javascript','.json':'application/json',
  '.webmanifest':'application/manifest+json','.css':'text/css','.html':'text/html',
  '.svg':'image/svg+xml','.glb':'model/gltf-binary',
};
const browser=await chromium.launch({
  executablePath:process.env.CHROMIUM_PATH??'/usr/bin/chromium',
  args:['--no-sandbox','--disable-background-networking','--disable-component-update','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
});
const output={browser:browser.version(),viewport:[844,390],runs:[]};
try {
  for(const [mode,flags] of [['default',''],['legacy-learning','&learningV2=0'],['optional-learning','&learningV3=1'],['legacy-hud','&quietUi=0']]) {
    const context=await browser.newContext({viewport:{width:844,height:390},isMobile:true,hasTouch:true,serviceWorkers:'block'});
    const report={mode,screens:{},external:[],blockedWasm:[],pageErrors:[],missingTranslations:[],unserved:[]};
    output.runs.push(report);
    await context.route('**/*',async route=>{
      const url=new URL(route.request().url());
      if(url.origin!==origin){report.external.push(url.origin+url.pathname);return route.abort();}
      const path=resolve(root,'.'+decodeURIComponent(url.pathname)+(url.pathname.endsWith('/')?'index.html':''));
      if(!path.startsWith(root+sep))return route.abort();
      const extension=extname(path);
      if(extension==='.wasm'){report.blockedWasm.push(url.pathname);return route.abort();}
      try {
        await access(path);
        await route.fulfill({path,...(type[extension]?{contentType:type[extension]}:{})});
      } catch {
        report.unserved.push(url.pathname);
        await route.fulfill({status:404,body:''});
      }
    });
    await context.addInitScript(()=>{
      globalThis.auditCsp=[];
      addEventListener('securitypolicyviolation',event=>globalThis.auditCsp.push(event.violatedDirective));
    });
    const page=await context.newPage();
    page.on('pageerror',error=>report.pageErrors.push(error.message));
    page.on('console',message=>{
      if(message.text().includes('Missing translation:'))report.missingTranslations.push(message.text());
    });
    const collect=async (label,selector='body')=>{
      report.screens[label]=await page.evaluate(selector=>{
        const scope=document.querySelector(selector);
        const walker=document.createTreeWalker(scope,NodeFilter.SHOW_TEXT);
        const visible=(e,readable=true)=>{
          if(!e?.getClientRects().length||e.closest('[hidden],script,style'))return false;
          for(let p=e;p;p=p.parentElement) {
            const style=getComputedStyle(p);
            if(style.display==='none'||style.visibility==='hidden'||style.opacity==='0'||readable&&(style.fontSize==='0px'||style.clipPath==='inset(50%)'))return false;
          }
          return true;
        };
        const text=[];
        while(walker.nextNode()){
          const node=walker.currentNode,value=node.textContent.replace(/\s+/g,' ').trim();
          if(value&&visible(node.parentElement))text.push(value);
        }
        const accessible=[...scope.querySelectorAll('[aria-label],[alt],[title],[placeholder]')].filter(node=>visible(node,false))
          .flatMap(node=>['aria-label','alt','title','placeholder'].map(key=>node.getAttribute(key)).filter(Boolean));
        return {text:[...new Set(text)].sort(),accessible:[...new Set(accessible)].sort()};
      },selector);
    };
    await page.goto(origin+'/workout/island/?dev=1'+flags);
    await page.waitForFunction(()=>Boolean(window.__island),null,{timeout:30_000});
    const start=page.locator('[data-action="avatar-start"]');
    await start.waitFor({state:'visible',timeout:12_000});
    await collect('onboarding');
    await start.click();
    await page.evaluate(()=>window.__island.engine.skipTutorial());
    await collect('city');
    await page.evaluate(()=>window.__island.ui.showParent());
    await collect('parent');
    await page.evaluate(()=>{const {ui,games}=window.__island;ui.closeModal();games.menu();});
    await collect('games');
    if(mode==='default'||mode==='legacy-hud'){
      await page.evaluate(()=>{const {ui,games}=window.__island;ui.closeModal();games.intro('soccer',undefined,1);});
      await collect('soccer-intro');
      await page.evaluate(()=>{
        const {ui,games}=window.__island;ui.closeModal();
        games.launch('soccer',undefined,1,undefined,{howToDone:true,lite:true});
      });
      const game=page.locator('.game-screen[data-game="soccer"]');
      await game.waitFor({state:'visible',timeout:10_000});
      await page.waitForFunction(()=>Boolean(document.querySelector('.soccer-action-label')));
      report.quietHud=await game.getAttribute('data-quiet-a');
      assert.equal(report.quietHud,mode==='default'?'soccer':null);
      await collect('soccer-hud','.game-screen[data-game=soccer]');
      const sample=report.screens['soccer-hud'];
      if(mode==='default')assert.equal(sample.text.filter(text=>/\p{L}/u.test(text)).length,0);
      else assert.ok(sample.text.some(text=>text.includes('כבשו 1 שערים')));
      report.soccerSession=await page.evaluate(()=>{
        const session=window.__island.games.current?.session;
        return {ready:session?.ready??null,phase:session?.snapshot.phase??null};
      });
      await page.evaluate(()=>window.__island.ui.closeModal());
    }
    await page.evaluate(mode=>{
      const {ui,learning,engine}=window.__island;ui.closeModal();
      if(engine.learningV2)engine.learningV2.setAge(7);
      learning.start(mode==='legacy-learning'?'language':'general');
    },mode);
    if(mode==='optional-learning') {
      await page.locator('[data-action="learning-v3-domain"][data-domain="english"]').waitFor({state:'visible'});
      await collect('learning-subjects','.learning-screen');
      await page.locator('[data-action="learning-v3-domain"][data-domain="english"]').click();
    }
    await page.locator('.learning-screen').waitFor({state:'visible',timeout:15_000});
    await page.locator('.learning-prompt').waitFor({state:'attached',timeout:15_000});
    await collect('learning-question');
    report.learning=await page.evaluate(()=>window.__island.learning.constructor.name);
    assert.equal(report.learning,mode==='legacy-learning'?'LearningInterface':mode==='optional-learning'?'LearningV3Interface':'LearningV2Interface');
    report.csp=await page.evaluate(()=>globalThis.auditCsp);
    await context.close();
    assert.deepEqual(report.csp,[]);
    assert.deepEqual(report.unserved,[]);
    assert.deepEqual(report.pageErrors,[]);
    assert.deepEqual(report.external,[]);
    assert.deepEqual(report.missingTranslations,[]);
    for(const screen of ['onboarding','city','parent','games','learning-question'])assert.ok(report.screens[screen].text.length,screen);
  }
} finally {
  console.log(JSON.stringify(output,null,2));
  await browser.close();
}
