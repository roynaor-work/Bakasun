/** Render quality v25.12 (02/12/2026): the Codex kits `render-quality-v1` (basketball, football) and
 * `render-quality-games-v1` (the other eight games), copied for runtime to assets/render-quality-v1 and
 * assets/render-quality-games-v1 (nothing is read from design/).
 * One URL flag for both: `?renderQ=` 0 (default: off) | 1 (= mid) | low | mid | high. `?renderQAA=fxaa` is
 * the basketball/football edge-filter experiment (render-quality-v1 only).
 * Off = this module only parses the URL: no kit loads, the renderer, lights, materials and pixel ratio are the
 * views' own (no three.js import here: the boar frame loads this beside its own copy). On = the kit loads lazily; the view keeps its own draw until the kit is in and its scene is ready. */

const LEVELS=['low','mid','high'];
/** Plain targets for renderer.getSize/getViewport, so this module needs no three.js of its own. */
export const sizeTarget=()=>({x:0,y:0,set(x,y){this.x=x;this.y=y;return this;},floor(){this.x=Math.floor(this.x);this.y=Math.floor(this.y);return this;}});
export const viewportTarget=()=>({x:0,y:0,z:0,w:0,copy(v){this.x=v.x;this.y=v.y;this.z=v.z;this.w=v.w;return this;}});
/** Re-applies a partial viewport (football's play area) after the kit changed the pixel ratio (setPixelRatio resets it to the full canvas). */
export function keepViewport(renderer,change){
 const viewport=renderer.getViewport(viewportTarget()),full=renderer.getSize(sizeTarget()),partial=viewport.x!==0||viewport.y!==0||viewport.z!==full.x||viewport.w!==full.y;
 change();if(partial)renderer.setViewport(viewport.x,viewport.y,viewport.z,viewport.w);
}
export function renderQualityFlag(search=globalThis.location?.search||''){
 const q=new URLSearchParams(search),value=(q.get('renderQ') ?? (q.getAll('gamesHome').at(-1)==='1'?'mid':'')).trim().toLowerCase();
 const level=value==='1'?'mid':LEVELS.includes(value)?value:null;
 return {enabled:level!==null,level,aa:q.get('renderQAA')==='fxaa'?'fxaa':'msaa'};
}
/** WebGL `antialias` is fixed at context creation: with the flag, MSAA unless the FXAA experiment is asked for. */
export const sportsAntialias=(flag,legacy)=>flag?.enabled?flag.aa==='msaa':legacy;

/** Body surfaces as the kit's verification bound them (design/render-quality-v1/tools/probe.mjs). */
export function bodySurfaces(root){
 const list=[];
 root?.traverse(o=>{if(o.isMesh&&!o.userData.readableOutline){const name=o.material?.name||'';list.push({mesh:o,kind:name==='athlete_body_v2'?'athlete-v2':/skin|body/i.test(name)?'skin':'cloth'});}});
 return list;
}

/** Basketball hall surfaces bound by name, never by guessing: the floor is parquet, the painted keys are paint
 * (INTEGRATION.md: lines and the hall floor are other materials), the procedural ball is leather. */
export function hoopsSurfaces(scene,ball){
 const list=[];
 scene.traverse(o=>{if(!o.isMesh)return;
  if(o.name==='court'||o.name==='court_surface')list.push({mesh:o,kind:'parquet'});
  else if(o.geometry?.type==='PlaneGeometry'&&o.material?.isMeshPhysicalMaterial&&o.material.transparent&&o.material.opacity===.92)list.push({mesh:o,kind:'paint'});});
 if(ball?.isMesh&&ball.geometry?.type==='SphereGeometry')list.push({mesh:ball,kind:'leather'});
 return list;
}
/** Football: only the v24 turf (grass and lines in one atlas) is bound. */
export function soccerSurfaces(scene){const list=[];scene.traverse(o=>{if(o.isMesh&&o.name==='soccer-v24-turf')list.push({mesh:o,kind:'grass'});});return list;}

/** Basketball and football. Hooks: `resize(w,h,dpr)` after the view's resize, `draw(scene,camera,focusRoots)`
 * in place of the main renderer.render (returns false = draw as before), `addPlayer(root)` for a late avatar, `dispose()` first. */
export function wireSportsRenderQuality({flag,sport,renderer,roots,sceneSurfaces=()=>[],contacts=()=>[],shadowObjects=()=>[],ready=()=>true}){
 if(!flag?.enabled)return null;
 let kit=null,rq=null,failed=false,disposed=false,size=null,applied=0,last=0,focus=[];
 const want=flag.level==='high';
 import('../assets/render-quality-v1/render-quality.mjs').then(m=>{kit=m;},error=>{failed=true;console.warn('render quality kit unavailable: '+(error?.message||error));});
 function apply(){
  if(!rq||!size)return;
  keepViewport(renderer,()=>{rq.resize(size[0],size[1],size[2]);applied=renderer.getPixelRatio();});
 }
 function build(scene){
  const players=roots(),surfaces=[...players.flatMap(bodySurfaces),...sceneSurfaces()];
  rq=kit.createRenderQuality({renderer,scene,sport,level:flag.level,aa:flag.aa,surfaces,players,focusPlayers:()=>focus,contactMeshes:contacts().filter(Boolean),shadowObjects:shadowObjects().filter(o=>o?.root)});
  apply();
 }
 let lastScene=null,lastCamera=null;
 const handle={
  flag,sport,
  get active(){return !!rq;},
  get focusRoots(){return focus;},
  get kit(){return rq;},
  resize(w,h,dpr=globalThis.devicePixelRatio||1){size=[w,h,dpr];apply();},
  addPlayer(root){if(rq&&root)rq.registerPlayer(root,bodySurfaces(root));},
  draw(scene,camera,focusRoots=[]){
   if(disposed||failed)return false;
   if(!rq){if(!kit||!ready())return false;try{build(scene);}catch(error){failed=true;rq=null;console.warn('render quality off: '+(error?.message||error));return false;}}
   focus=focusRoots.filter(Boolean);
   // the views' own tiers may write these; with the flag the kit owns them
   if(size&&renderer.getPixelRatio()!==applied)apply();
   if(renderer.shadowMap.enabled!==want)renderer.shadowMap.enabled=want;
   rq.update();rq.render(scene,camera);lastScene=scene;lastCamera=camera;
   const now=performance.now();if(last)rq.sample(now-last,{active:!globalThis.document?.hidden});last=now;
   return true;
  },
  /** Measurement (flag on only): the same frozen frame drawn n times as the view draws it without the kit and with it,
   * each draw closed by a one-pixel readPixels (SwiftShader does not finish on gl.finish alone). Milliseconds. */
  bench(n=4){
   if(!rq||!lastScene)return null;const gl=renderer.getContext(),px=new Uint8Array(4),sync=()=>gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px),out={before:[],after:[]};
   const one=(key,fn)=>{fn();sync();const t=performance.now();fn();sync();out[key].push(+(performance.now()-t).toFixed(2));};
   for(let i=0;i<n;i++){rq.setEnabled(false);one('before',()=>renderer.render(lastScene,lastCamera));rq.setEnabled(true);one('after',()=>{rq.update();rq.render(lastScene,lastCamera);});}
   return out;
  },
  /** Measurement: the view's own state (`off`) and back with a fresh kit frame (`on`), for same-frame pairs. */
  off(){rq?.setEnabled(false);},
  on(){if(!rq||!lastScene)return;rq.setEnabled(true);rq.update();rq.render(lastScene,lastCamera);},
  dispose(){if(disposed)return;disposed=true;rq?.dispose();rq=null;const list=globalThis.__renderQuality;if(list)list.splice(list.indexOf(handle)>>>0,1);},
 };
 (globalThis.__renderQuality||=[]).push(handle);
 return handle;
}
