/** CC0-1.0. Actual offline runtime checks: independent players, authored LODs, morphs,
 * eight hairstyles and all 100 numbers rendered into both sides' framebuffers.
 * Run a repository-root HTTP server; set ISLAND_PLAYWRIGHT to an installed Playwright module.
 * PREVIEW_ORIGIN defaults to http://127.0.0.1:8792. No downloads or remote requests. */
const {chromium}=await import(process.env.ISLAND_PLAYWRIGHT || 'playwright');
import {writeFile} from 'node:fs/promises';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH || '/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
const origin=process.env.PREVIEW_ORIGIN || 'http://127.0.0.1:8792';
const allowedOrigin=new URL(origin).origin;
const page=await browser.newPage({viewport:{width:844,height:390}});const errors=[],external=[];page.on('pageerror',e=>errors.push(e.stack));
await page.route('**/*',route=>{const url=new URL(route.request().url());if(url.origin===allowedOrigin)return route.continue();external.push(url.href);return route.abort()});
await page.goto(origin+'/workout/island/design/athlete-body-v4/preview.html?capture=1&version=v4');
await page.waitForFunction(()=>window.previewReady||window.previewError,null,{timeout:120000});
const result=await page.evaluate(async()=>{
 const api=window.v4Preview,T=api.THREE;
 const {clone}=await import('../../vendor/SkeletonUtils.js');
 const runtime=await import('./runtime/athlete.mjs');
 const source=api.source, all=[];
 const geoHash=g=>Array.from(g.attributes.color.array).reduce((h,v,i)=>h+(i+1)*v,0);
 for(const id of Object.keys(runtime.V4_BODIES)){
   const srcMesh=source.bodies[id].scene.getObjectByName('AthleteFull');
   const sourceHash=geoHash(srcMesh.geometry);
   const indexHash=g=>Array.from(g.index.array).reduce((h,v,i)=>h+(i+1)*v,0);
   const sourceIndexHash=indexHash(srcMesh.geometry);
   const options={bodyId:id,cloneRig:clone,appearance:{hairStyle:'crop',skin:'#bd8058'},kit:{primary:'#167a85',secondary:'#f2e9cc'}};
   const a=runtime.createAthleteV4Instance(T,source,{...options,number:7});
   const b=runtime.createAthleteV4Instance(T,source,{...options,number:23});
   a.root.updateMatrixWorld(true);b.root.updateMatrixWorld(true);
   const secondHash=geoHash(b.meshes.full[0].geometry);
   const secondIndexHash=indexHash(b.meshes.full[0].geometry);
   a.setAppearance({skin:'#44291f',kit:{primary:'#e34732',secondary:'#e8d347'},number:88,hair:'#9f753e'});
   const isolated=sourceHash===geoHash(srcMesh.geometry)&&secondHash===geoHash(b.meshes.full[0].geometry)&&sourceIndexHash===indexHash(srcMesh.geometry)&&secondIndexHash===indexHash(b.meshes.full[0].geometry);
   const levels=[];for(const level of[0,1]){a.setLod(level);levels.push({level,triangles:runtime.v4Triangles(a),visible:a.meshes.full.filter(m=>m.visible).map(m=>m.name),visibleOtherLevel:a.meshes.full.filter(m=>m.visible&&m.userData.lod!==level).length});}
   const full=a.meshes.full.find(m=>m.isSkinnedMesh&&m.userData.lod===0),v=new T.Vector3(),widths={};
   for(const morph of['regular','slim','broad','athletic']){
     a.setMorphs({slim:morph==='slim'?1:0,broad:morph==='broad'?1:0,athletic:morph==='athletic'?1:0});
     full.skeleton.update();let min=Infinity,max=-Infinity;
     for(let i=0;i<full.geometry.attributes.position.count;i++){full.getVertexPosition(i,v);if(v.y>1.15&&v.y<1.35){min=Math.min(min,v.x);max=Math.max(max,v.x);}}
     widths[morph]=max-min;
   }
   const hairstyles=[];for(const hair of runtime.V4_HAIR){a.setHair(hair);a.setLod(0);const fullN=runtime.v4Triangles(a);a.setLod(1);hairstyles.push({hair,fullTriangles:fullN,lowTriangles:runtime.v4Triangles(a)});}
   all.push({id,height:a.height,defaultMorphs:runtime.V4_BODIES[id],isolated,levels,widths,hairstyles,boneCount:Object.keys(a.bones).length});
   a.dispose();a.dispose();b.dispose();
 }
 // Render all 100 numbers into the actual framebuffer on both faces at readable scale.
 await api.setBody('soccer');api.setClip('soccer-v9/idle');api.setTime(.25);api.setVersion('v4');
 const p=api.player;api.scene.traverse(o=>{if(o.isMesh&&!o.isSkinnedMesh&&!o.userData.v22Hair)o.visible=false;});
 const camera=new T.OrthographicCamera(-.24,.24,.22,-.22,.01,30),center=new T.Vector3();
 p.bones.Chest.getWorldPosition(center);center.y-=.10*p.scale;
 const renderer=api.renderer;renderer.setSize(420,360,false);renderer.setScissorTest(false);renderer.setViewport(0,0,420,360);
 const gl=renderer.getContext(),pixels=new Uint8Array(420*360*4),numberImages={};
 for(const [side,z]of[['front',3],['back',-3]]){
   camera.position.set(center.x,center.y,z);camera.lookAt(center);camera.updateProjectionMatrix();const hashes=[];
   for(let n=0;n<100;n++){
     p.v4.setNumber(n);renderer.render(api.scene,camera);gl.readPixels(0,0,420,360,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
     let hash=2166136261;for(const value of pixels)hash=Math.imul(hash^value,16777619);hashes.push((hash>>>0).toString(16));
   }
   numberImages[side]={distinct:new Set(hashes).size,hashes};
 }
 // Actual role selection uses authored gloves, while keeping the canonical rig.
 const keeper=runtime.createAthleteV4Instance(T,source,{bodyId:'soccer',gloves:true,cloneRig:clone,appearance:{hairStyle:'buzz'}});
 const keeperSelection={requested:'soccer',selected:keeper.bodyId,gloves:keeper.v4.gloves,bones:Object.keys(keeper.bones).length};keeper.dispose();
 const ctlPlayer=runtime.createAthleteV4Instance(T,source,{bodyId:'soccer',cloneRig:clone,number:null}),ctlMesh=ctlPlayer.meshes.full[0];
 const alive=()=>{let count=0;const ids=ctlMesh.geometry.index.array,seg=ctlMesh.geometry.attributes._seg;for(let t=0;t<ids.length;t+=3){const s=seg.getX(ids[t]);if(s>=1&&s<=42&&ids[t]!==ids[t+1])count++;}return count;};
 const controllerFinal={initialHidden:alive()===0};ctlPlayer.v4.setNumber(23);controllerFinal.numberAppears=alive()>0;
 const versions=[ctlMesh.geometry.index.version,ctlMesh.geometry.attributes.color.version];
 for(let i=0;i<30;i++){ctlPlayer.v4.setNumber(23);ctlPlayer.v4.setGloves(false);}
 controllerFinal.unchangedUpdatesSkipped=versions[0]===ctlMesh.geometry.index.version&&versions[1]===ctlMesh.geometry.attributes.color.version;
 ctlPlayer.v4.setNumber(null);controllerFinal.hiddenAgain=alive()===0;ctlPlayer.v4.setNumber(23);controllerFinal.restoredAgain=alive()>0;ctlPlayer.dispose();
 return {roles:all,numberImages,keeperSelection,controllerFinal};
});
const output={browser:await browser.version(),renderer:'ANGLE SwiftShader',viewport:{width:844,height:390},errors,externalRequests:external,...result};
await writeFile(new URL('../verification/runtime.json', import.meta.url),JSON.stringify(output,null,2)+'\n');
console.log(JSON.stringify({errors,externalRequests:external,roles:result.roles.map(r=>({id:r.id,isolated:r.isolated,widths:r.widths,fullMax:Math.max(...r.hairstyles.map(h=>h.fullTriangles)),lowMax:Math.max(...r.hairstyles.map(h=>h.lowTriangles))})),numberImages:Object.fromEntries(Object.entries(result.numberImages).map(([k,v])=>[k,v.distinct])),keeperSelection:result.keeperSelection},null,2));
await browser.close();
const failures=[];
if(errors.length || external.length)failures.push('browser errors or external requests');
for(const role of result.roles){
 if(!role.isolated || role.boneCount!==18 || role.levels.some(level=>level.visibleOtherLevel))failures.push(role.id+' isolation/rig/LOD');
 if(role.widths.slim>=role.widths.broad)failures.push(role.id+' morph width');
 if(role.hairstyles.some(h=>h.fullTriangles>6000 || h.lowTriangles>2500))failures.push(role.id+' triangle budget');
}
if(result.numberImages.front.distinct!==100 || result.numberImages.back.distinct!==100)failures.push('number framebuffer collisions');
if(result.keeperSelection.selected!=='goalkeeper' || !result.keeperSelection.gloves)failures.push('keeper role');
if(!Object.values(result.controllerFinal).every(Boolean))failures.push('number controller');
if(failures.length)throw Error(failures.join('; '));
