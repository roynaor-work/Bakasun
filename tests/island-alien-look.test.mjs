// Aliens v25.7 (30/11/2026): Roy picked "copper eclipse" (ליקוי נחושת) from the Codex pack codex/game-looks-v1 for the aliens.
// Only the backdrop changes: the pack's background.svg and texture.svg are rasterised once per canvas size and drawn first in every frame;
// with the 3D view the earlier shader sky is hidden while the look paints. ?alienLook=0 restores the earlier sky exactly.
// Here: the flag, the cover fit, the paint/fallback contract on recording canvases, the wiring, the files, CSP and the offline pack.
// The phone path (844x390 touch, SwiftShader, stages 1/5/10, frame times before/after) is a Playwright run reported in the commit.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
import {alienLookEnabled,alienLook,coverRect,ALIEN_LOOK_FILES,ALIEN_LOOK_SIZE} from '../workout/island/minigames/alien-look.mjs';
import {drawAliens} from '../workout/island/minigames/aliens.mjs';

const island=new URL('../workout/island/',import.meta.url);
const read=p=>readFile(new URL(p,island),'utf8');
const manifest=JSON.parse(await read('offline-manifest.json'));
const FILES=Object.values(ALIEN_LOOK_FILES).map(f=>f.replace(/^\.\.\//,''));

function recorder(width=844,height=390){
 const calls=[];const g={canvas:{width,height},calls,
  save(){calls.push(['save']);},restore(){calls.push(['restore']);},setTransform(...a){calls.push(['setTransform',...a]);},
  drawImage(img,...a){calls.push(['drawImage',img?.name||img?.tag||'canvas',...a]);},clearRect(){},fillRect(...a){calls.push(['fillRect',...a]);},translate(){},scale(){},
  createRadialGradient(){return {stops:[],addColorStop(o,c){this.stops.push([o,c]);}};},
  set globalAlpha(v){calls.push(['alpha',v]);},get globalAlpha(){return 1;},set globalCompositeOperation(v){calls.push(['op',v]);},fillStyle:null};
 return g;
}
function fakeCanvas(){const c={width:0,height:0,tag:'cache'};c.getContext=()=>Object.assign(recorder(),{canvas:c});return c;}
const settle=()=>new Promise(r=>setTimeout(r,0));

test('alien look: on by default, ?alienLook=0 turns it off, other values keep it on',()=>{
 assert.equal(alienLookEnabled(''),true);assert.equal(alienLookEnabled('?dev=1'),true);
 assert.equal(alienLookEnabled('?alienLook=0'),false);assert.equal(alienLookEnabled('?dev=1&alienLook=0'),false);
 assert.equal(alienLookEnabled('?alienLook=1'),true);
 assert.equal(alienLook({search:'?alienLook=0',fresh:true,createCanvas:fakeCanvas,loadImage:async u=>({name:u})}),null,'off = no loader, no file requested');
});

test('alien look: no DOM (node, workers) = no loader and the earlier backdrop',()=>{
 assert.equal(globalThis.document,undefined);assert.equal(alienLook({search:'',fresh:true}),null);
});

test('alien look: cover fit keeps the 844x390 art undistorted and centred',()=>{
 const phone=coverRect(844,390);assert.deepEqual([phone.s,phone.x,phone.y],[1,0,0]);
 for(const [w,h] of [[1266,585],[740,390],[1440,900],[390,844]]){const f=coverRect(w,h);
  assert.ok(f.w>=w-1e-6&&f.h>=h-1e-6,'covers '+w+'x'+h);assert.ok(Math.abs(f.w/f.h-844/390)<1e-9,'no stretch');
  assert.ok(Math.abs(f.x+f.w/2-w/2)<1e-6&&Math.abs(f.y+f.h/2-h/2)<1e-6,'centred');}
});

test('alien look: paint answers false until both files decode, then one cached bitmap per canvas size, drawn in device pixels',async()=>{
 const asked=[];const look=alienLook({search:'',fresh:true,createCanvas:fakeCanvas,base:'https://x.test/workout/island/minigames/alien-look.mjs',loadImage:async u=>{asked.push(u);return {name:u.split('/').pop()};}});
 const p=recorder(1266,585);assert.equal(look.paint(p),false,'not decoded yet');
 assert.equal(await look.ready,true);await settle();
 assert.deepEqual(asked,['https://x.test/workout/island/assets/alien-look-v1/copper-eclipse-background.svg','https://x.test/workout/island/assets/alien-look-v1/copper-eclipse-texture.svg']);
 assert.equal(look.paint(p),true);assert.equal(look.paint(p),true);assert.equal(look.metrics().builds,1,'built once for one size');
 const blit=p.calls.filter(c=>c[0]==='drawImage');assert.equal(blit.length,2);assert.deepEqual(blit[0],['drawImage','cache',0,0]);
 assert.deepEqual(p.calls.slice(0,2),[['save'],['setTransform',1,0,0,1,0,0]],'identity transform: the bitmap covers the canvas whatever the game scale');
 assert.ok(look.paint(recorder(844,390)));assert.equal(look.metrics().builds,2,'rebuilt when the canvas size changes');
 assert.equal(look.paint({canvas:{width:0,height:0}}),false,'a disposed canvas is skipped');
 look.release();assert.equal(look.metrics().size,null);assert.ok(look.paint(recorder()));assert.equal(look.metrics().builds,3);
});

test('alien look: the texture is the pack preview layer (34%, clear centre 18% -> 95%) over the background',async()=>{
 const made=[];const make=()=>{const c={width:0,height:0,tag:'canvas'+made.length};const ctx=Object.assign(recorder(),{canvas:c});const grads=[];ctx.createRadialGradient=()=>{const g={stops:[],addColorStop(o,col){this.stops.push([o,col]);}};grads.push(g);return g;};ctx.grads=grads;c.getContext=()=>ctx;made.push(c);return c;};
 const look=alienLook({search:'',fresh:true,createCanvas:make,loadImage:async u=>({name:u.split('/').pop()})});await look.ready;
 assert.ok(look.paint(recorder()));
 const [cache,dust]=made.map(c=>c.getContext());
 const draws=cache.calls.filter(c=>c[0]==='drawImage');
 assert.deepEqual(draws[0],['drawImage','copper-eclipse-background.svg',0,0,844,390],'background first, full frame');
 assert.equal(draws[1][1],'canvas1','then the dust layer');
 assert.deepEqual(cache.calls.filter(c=>c[0]==='alpha').map(c=>c[1]),[1,ALIEN_LOOK_SIZE.textureOpacity,1]);
 const tiles=dust.calls.filter(c=>c[0]==='drawImage');assert.equal(tiles.length,Math.ceil(844/160)*Math.ceil(390/96),'tiled at the art scale');
 assert.ok(tiles.every(t=>t[1]==='copper-eclipse-texture.svg'&&t[4]===160&&t[5]===96));
 assert.ok(dust.calls.some(c=>c[0]==='op'&&c[1]==='destination-in'),'masked');
 assert.deepEqual(dust.grads[0].stops.map(s=>s[0]),[ALIEN_LOOK_SIZE.maskFrom,ALIEN_LOOK_SIZE.maskTo,1]);
 assert.equal(dust.canvas.width,0,'the temporary dust canvas is freed');
 assert.equal(ALIEN_LOOK_SIZE.textureOpacity,.34);assert.deepEqual([ALIEN_LOOK_SIZE.maskFrom,ALIEN_LOOK_SIZE.maskTo],[.18,.95]);
});

test('alien look: a file that fails keeps the earlier sky (paint false), never throws',async()=>{
 const look=alienLook({search:'',fresh:true,createCanvas:fakeCanvas,loadImage:async u=>{if(u.includes('texture'))throw Error('404');return {};}});
 assert.equal(await look.ready,false);assert.equal(look.state,'failed');assert.equal(look.paint(recorder()),false);
});

test('alien look: drawing without the 3D view and without a DOM is unchanged (earlier backdrop first)',async()=>{
 const src=await read('minigames/aliens.mjs');
 assert.match(src,/if\(!alienLook\(\)\?\.paint\(p\)\)p\.drawImage\(art\.backdrop,0,0\);/);
 assert.equal(typeof drawAliens,'function');
});

test('alien look: wiring in the 3D view: the sky hides only while the look paints, the bitmap is freed on dispose, test renderers stay untouched',async()=>{
 const view=await read('minigames/alien-view.mjs'),env=await read('minigames/ultra-alien-environment.mjs');
 assert.match(view,/import \{alienLook\} from '\.\/alien-look\.mjs\?v=island-v2-20261107-34';/);
 assert.match(view,/const look=adapters\.createRenderer\?null:alienLook\(\);/);
 assert.match(view,/environment\.update\(model\.time,currentWidth\/currentHeight\);environment\.setSky\(!look\?\.paint\(p\)\);/);
 assert.match(view,/environment\.dispose\(\);look\?\.release\(\);/);
 assert.match(env,/setSky\(visible\)\{sky\.visible=visible!==false;\}/);
 const aliens=await read('minigames/aliens.mjs');assert.match(aliens,/from '\.\/alien-look\.mjs\?v=island-v2-20261107-34'/,'same module URL as the view: one loader per page');
});

test('alien look: files are local SVG, small, no script or external reference, in the alien offline pack and hashed',async()=>{
 let total=0;
 for(const f of FILES){const text=await read(f);total+=(await stat(new URL(f,island))).size;
  assert.match(text,/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.ok(!/<script|on\w+=|href=|xlink|@import|url\((?!#)/i.test(text),f+' has no script or external reference');
  assert.ok(manifest.games.alien.includes(f),f+' is in the alien pack');assert.ok(manifest.files[f],f+' is hashed');
  assert.equal(manifest.files[f][1],(await stat(new URL(f,island))).size);}
 assert.ok(total<1.5*1048576,'under the 1.5 MB per-game cap: '+total);
 assert.ok(!(await read('assets/alien-look-v1/copper-eclipse-background.svg')).includes('<image'),'vector only');
 assert.ok(manifest.shell.includes('minigames/alien-look.mjs'));
 const src=await read('minigames/alien-look.mjs');for(const banned of ['http://','https://','WebAssembly','fetch(','import('])assert.ok(!src.includes(banned),banned);
});

test('alien look: the index CSP already allows same-origin images (no CSP change needed)',async()=>{
 const html=await read('index.html');assert.match(html,/img-src 'self'/);
});
