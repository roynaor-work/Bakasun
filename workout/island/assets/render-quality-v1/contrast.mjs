import * as T from '../../vendor/three.module.js';
import {createPlayerOutlines} from '../../minigames/readable-players.mjs';
/** Reuses the shipped inverse-hull implementation. Two adjacent neutral contours
 * preserve kit colours and avoid a readback or a fullscreen edge-detection pass.
 * Colour contrast of the opaque strokes is >19:1; raster coverage must still be measured.
 */
export function createContrastContours(players,{select=null,headMask=false}={}){
 const outer=createPlayerOutlines(T,{pixels:2.0,colors:{selected:0x05070a}}),inner=createPlayerOutlines(T,{pixels:.85,colors:{selected:0xffffff}});
 const old=[],oldSet=new Set(),owned=new Set(),plan=[],parents=new Map(),built=new Set();
 function sourceParents(root){if(!parents.has(root)){const set=new Set();root.traverse(o=>{if(o.isMesh&&!o.userData.readableOutline&&o.parent)set.add(o.parent);});parents.set(root,set);}return parents.get(root);}
 function mark(order,roots){
  for(const root of roots)for(const parent of sourceParents(root))for(const o of parent.children)if(o.userData.readableOutline&&!o.userData.rqContour&&!owned.has(o)&&!oldSet.has(o)){
   owned.add(o);o.userData.rqContour=true;o.renderOrder=order;
   if(order===1){o.material.polygonOffset=true;o.material.polygonOffsetFactor=1;o.material.polygonOffsetUnits=2;}
   if(order===2&&headMask&&!o.material.userData.rqHeadMask){
    const m=o.material,previous=m.onBeforeCompile,cache=m.customProgramCacheKey.bind(m);m.userData.rqHeadMask=true;
    m.onBeforeCompile=function(s,r){previous.call(this,s,r);s.vertexShader=s.vertexShader.replace('gl_Position.xy += rpN.xy * uReadablePx * gl_Position.w;','gl_Position.xy += rpN.xy * uReadablePx * gl_Position.w * (1. - smoothstep(1.45,1.52,position.y));');};
    m.customProgramCacheKey=()=>cache()+'|rq-white-body-below-head-1';m.needsUpdate=true;
   }
  }
 }
 return {resize(w,h){outer.resize(w,h);inner.resize(w,h);},update(){
  const chosen=select?new Set(select().filter(Boolean).map(p=>p.root||p)):null;
  plan.length=0;players.forEach((p,id)=>{const root=p.root||p;if(root.visible&&(!chosen||chosen.has(root)))plan.push({id,kind:'selected',root});});
  for(const {root} of plan)for(const parent of sourceParents(root))for(const o of parent.children)if(o.userData.readableOutline&&!o.userData.rqContour&&!oldSet.has(o)){oldSet.add(o);old.push([o,o.visible]);}
  for(const [o] of old)o.visible=false;
  const fresh=plan.filter(p=>!built.has(p.root)).map(p=>p.root);
  outer.update(plan);if(fresh.length)mark(1,fresh);inner.update(plan);if(fresh.length)mark(2,fresh);for(const root of fresh)built.add(root);
  // A bright hull around every separate hair clump produces dots at phone size.
  // Only region-tagged meshes retain the bright stroke; untagged props do not.
  for(const o of owned)if(o.renderOrder===2&&!o.geometry.attributes._region&&!o.geometry.attributes._REGION)o.visible=false;
 },suspend(){for(const o of owned)o.visible=false;for(const [o,v] of old)o.visible=v;},dispose(){outer.dispose();inner.dispose();for(const [o,v] of old)o.visible=v;},get count(){return outer.count+inner.count;}};
}
