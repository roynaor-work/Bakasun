import {createRequire} from 'node:module';
import {writeFile} from 'node:fs/promises';
import {startServer} from './server.mjs';
const {chromium}=createRequire(import.meta.url)('playwright'),server=await startServer();
const browser=await chromium.launch({headless:true,executablePath:'/usr/bin/chromium',args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const context=await browser.newContext({viewport:{width:64,height:64}});
 await context.addInitScript(()=>Object.defineProperty(globalThis,'WebAssembly',{value:undefined}));
 await context.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin!==server.url)return route.abort();if(u.pathname==='/color-check.html')return route.fulfill({contentType:'text/html',body:'<!doctype html><title>AA color check</title><link rel="icon" href="data:,">'});return route.continue();});
 const page=await context.newPage();await page.goto(server.url+'/color-check.html');
 const result=await page.evaluate(async base=>{
  const T=await import(base+'/workout/island/vendor/three.module.js'),{createFastAA}=await import(base+'/workout/island/design/render-quality-v1/aa.mjs');
  const canvas=document.createElement('canvas');document.body.append(canvas);
  const renderer=new T.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true});renderer.setSize(32,32);renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,0,2);camera.position.z=1;
  const material=new T.MeshBasicMaterial({toneMapped:false}),geometry=new T.PlaneGeometry(2,2);scene.add(new T.Mesh(geometry,material));
  const native=renderer.render.bind(renderer),raw=createFastAA(renderer,native,{filter:false}),fxaa=createFastAA(renderer,native);
  const gl=renderer.getContext(),pixel=()=>{const bytes=new Uint8Array(4);gl.finish();gl.readPixels(16,16,1,1,gl.RGBA,gl.UNSIGNED_BYTE,bytes);return [...bytes];};
  const samples=[];
  for(const toneMapped of [false,true])for(const color of [0x111111,0x808080,0xf0e0c0,0x2868ee]){
   material.toneMapped=toneMapped;material.needsUpdate=true;
   material.color.setHex(color);native(scene,camera);const reference=pixel();raw.render(scene,camera);const copied=pixel();fxaa.render(scene,camera);const filtered=pixel();
   samples.push({toneMapped,color:color.toString(16),reference,copied,filtered,maxByteError:Math.max(...copied.slice(0,3).map((x,i)=>Math.abs(x-reference[i])),...filtered.slice(0,3).map((x,i)=>Math.abs(x-reference[i])))});
  }
  raw.dispose();fxaa.dispose();geometry.dispose();material.dispose();renderer.dispose();renderer.forceContextLoss();
  return {samples,pass:samples.every(s=>s.maxByteError<=1)};
 },server.url);
 await writeFile(new URL('../verification/aa-color.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
 if(!result.pass)throw Error('AA changed flat interior colour by more than one byte');console.log(JSON.stringify(result));
}finally{await browser.close();await server.close();}
