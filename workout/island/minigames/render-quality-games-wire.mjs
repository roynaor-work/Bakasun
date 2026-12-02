/** Render quality v25.12 for the eight other games (Codex `render-quality-games-v1`, runtime copy in
 * assets/render-quality-games-v1). Same flag as basketball/football: `?renderQ=` 0 (default: off) | 1 (= mid) | low | mid | high.
 * Off = `wireGameRenderQuality` returns null and the views draw exactly as before.
 * On = per game tier: a buffer scale on the view's own pixel ratio, a smaller shadow map, a key/fill balance and a
 * thin outline around the child's car/hero. The kit keeps each context's own AA (no extra pass). The view's own
 * quality steps stay: when the view writes a new pixel ratio, the tier scale is applied on top of the new one.
 * Each view: `const rqg=wireGameRenderQuality(id,THREE)`, the main draw `if(!rqg?.draw(renderer,scene,camera,focusRoot))renderer.render(scene,camera)`,
 * `rqg?.dispose()` first in dispose. */
import {renderQualityFlag,keepViewport,sizeTarget} from './render-quality-wire.mjs';

/** The lights the kit's verification used (tools/probe.mjs): the shadow-casting sun (or the first sun) and the hemisphere fill, top level only. */
function lightsOf(scene){
 const suns=scene.children.filter(o=>o.isDirectionalLight&&o.intensity>0);
 return {sun:suns.find(o=>o.castShadow)||suns[0]||null,fill:scene.children.find(o=>o.isHemisphereLight)||null};
}

export function wireGameRenderQuality(game,three,flag=renderQualityFlag()){
 if(!flag?.enabled)return null;
 let kit=null,rq=null,failed=false,disposed=false,renderer=null,builtScene=null,legacy=1,applied=0,w=0,h=0,lastCamera=null,lastRoot=null;
 import('../assets/render-quality-games-v1/render-quality.mjs').then(m=>{kit=m;},error=>{failed=true;console.warn('render quality kit unavailable: '+(error?.message||error));});
 /** The kit scales the view's own ratio: a ratio the view wrote since (resize, its quality step) becomes the new base. */
 function fit(force=false){
  const ratio=renderer.getPixelRatio(),size=renderer.getSize(sizeTarget());
  if(ratio!==applied)legacy=ratio;else if(!force&&size.x===w&&size.y===h)return;
  w=size.x;h=size.y;keepViewport(renderer,()=>{rq.resize(w,h,legacy);applied=renderer.getPixelRatio();});
 }
 /** setLevel puts the size and ratio the kit saw at creation back; the view's current ones are re-applied right after. */
 function level(value){
  const size=renderer.getSize(sizeTarget());w=size.x;h=size.y;
  keepViewport(renderer,()=>{rq.setLevel(value);rq.resize(w,h,legacy);applied=renderer.getPixelRatio();});
 }
 function build(scene){
  rq?.dispose();
  const {sun,fill}=lightsOf(scene);legacy=renderer.getPixelRatio();
  rq=kit.createRenderQuality({three,renderer,scene,game,sun,fill});builtScene=scene;
  level(flag.level);
 }
 const handle={
  flag,game,
  get active(){return !!rq;},
  get focusRoots(){return lastRoot?[lastRoot]:[];},
  get kit(){return rq;},
  draw(r,scene,camera,root){
   if(disposed||failed)return false;
   renderer=r;
   if(!rq||builtScene!==scene){if(!kit)return false;try{build(scene);}catch(error){failed=true;rq=null;console.warn('render quality off: '+(error?.message||error));return false;}}
   fit();
   rq.update(root?.visible===false?null:root||null);rq.render(camera);
   lastCamera=camera;lastRoot=root;
   return true;
  },
  /** Measurement (flag on only): the same frozen frame without the kit and with it, each draw closed by a one-pixel readPixels. ms. */
  bench(n=4){
   if(!rq||!lastCamera)return null;const gl=renderer.getContext(),px=new Uint8Array(4),sync=()=>gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px),out={before:[],after:[]};
   const one=(key,fn)=>{fn();sync();const t=performance.now();fn();sync();out[key].push(+(performance.now()-t).toFixed(2));};
   for(let i=0;i<n;i++){handle.off();one('before',()=>renderer.render(builtScene,lastCamera));handle.on(false);one('after',()=>{rq.update(lastRoot||null);rq.render(lastCamera);});}
   return out;
  },
  off(){if(!rq)return;level(null);rq.update(null);},
  on(draw=true){if(!rq)return;level(flag.level);if(draw){rq.update(lastRoot||null);rq.render(lastCamera);}},
  metrics(){return rq?{game,level:flag.level,dpr:renderer.getPixelRatio(),base:legacy,buffer:[renderer.domElement.width,renderer.domElement.height],shadowMap:renderer.shadowMap.enabled}:null;},
  dispose(){if(disposed)return;disposed=true;if(rq)keepViewport(renderer,()=>rq.dispose());rq=null;const list=globalThis.__renderQuality;if(list)list.splice(list.indexOf(handle)>>>0,1);},
 };
 (globalThis.__renderQuality||=[]).push(handle);
 return handle;
}
