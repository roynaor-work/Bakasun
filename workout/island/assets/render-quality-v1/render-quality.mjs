import * as T from '../../vendor/three.module.js';
import {PROFILES,createResolutionGovernor} from './profiles.mjs';
import {createFastAA} from './aa.mjs';
import {createContrastContours} from './contrast.mjs';
export {readRenderQuality,rendererOptions,PROFILES} from './profiles.mjs';

function blobTexture(){
 const size=64,data=new Uint8Array(size*size*4);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const r=Math.hypot((x+.5-size/2)/(size/2),(y+.5-size/2)/(size/2)),i=(y*size+x)*4;
  const a=r<1?Math.exp(-5*r*r)*(1-r*r)**2:0;
  data[i]=data[i+1]=data[i+2]=255;data[i+3]=Math.round(a*255);
 }
 const t=new T.DataTexture(data,size,size);t.needsUpdate=true;return t;
}
function leatherNormal(){
 const size=64,bytes=new Uint8Array(size*size*4),height=(x,y)=>Math.sin(x*Math.PI/4)*Math.sin(y*Math.PI/4);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const n=new T.Vector3((height(x-1,y)-height(x+1,y))*.23,(height(x,y-1)-height(x,y+1))*.23,1).normalize(),i=(y*size+x)*4;
  bytes[i]=Math.round((n.x*.5+.5)*255);bytes[i+1]=Math.round((n.y*.5+.5)*255);bytes[i+2]=Math.round((n.z*.5+.5)*255);bytes[i+3]=255;
 }
 const t=new T.DataTexture(bytes,size,size);t.wrapS=t.wrapT=T.RepeatWrapping;t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.repeat.set(4,2);t.needsUpdate=true;return t;
}
function athleteFinish(material){
 const previous=material.onBeforeCompile,cache=material.customProgramCacheKey.bind(material);
 material.onBeforeCompile=function(s,r){
  previous.call(this,s,r);
  // The shipped v2 body already exports this region varying. Keep its kit/number shader.
  if(!s.fragmentShader.includes('varying float vAthleteRegion;'))throw Error('Expected v2 athlete region shader');
  s.fragmentShader=s.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
   float rqSkin=1.-step(.25,abs(vAthleteRegion));
   float rqCloth=max(1.-step(.25,abs(vAthleteRegion-1.)),1.-step(.25,abs(vAthleteRegion-2.)));
   roughnessFactor=mix(roughnessFactor,.64,rqSkin);
   roughnessFactor=mix(roughnessFactor,.92,rqCloth);`);
 };
 material.customProgramCacheKey=()=>cache()+'|rq-athlete-finish-1';
}
/** Explicit bindings avoid guessing which atlas contains skin, fabric or field lines.
 * Surface bindings: [{mesh,kind:'skin'|'leather'|'cloth'|'athlete-v2'|'parquet'|'paint'|'grass'}].
 * All source geometry, attributes, skin weights, skeletons and texture transforms are borrowed unchanged.
 * The host owns animation, camera, input, LOD and contact coordinates.
 */
export function createRenderQuality({renderer,scene,sport,level='mid',aa='msaa',surfaces=[],players=[],shadowObjects=[],contactMeshes=[],contours=true,focusPlayers=null,supersample=1,render=renderer.render.bind(renderer)}={}){
 if(!PROFILES[level]||!['hoops','soccer'].includes(sport))throw Error('Invalid render quality configuration');
 if(contours&&typeof focusPlayers!=='function')throw Error('Contrast requires controlled/holder roots through focusPlayers');
 const p=PROFILES[level],saved={exposure:renderer.toneMappingExposure,shadow:renderer.shadowMap.enabled,type:renderer.shadowMap.type,dpr:renderer.getPixelRatio(),size:renderer.getSize(new T.Vector2())},lights=[],bindings=[],textures=new Set(),hidden=contactMeshes.map(o=>[o,o.visible]);
 const actorList=[...players],bound=new Set(),capacity=Math.max(32,players.length+shadowObjects.length),strokes=contours?createContrastContours(actorList,{select:focusPlayers,headMask:sport==='hoops'}):null;
 scene.traverse(o=>{if(o.isLight){lights.push([o,o.visible]);o.visible=false;}});
 const rig=new T.Group();rig.name='render-quality-light-rig';
 const indoor=sport==='hoops';
 const hemi=new T.HemisphereLight(indoor?0xe4efff:0xdbeaff,indoor?0x302a25:0x253b27,indoor?.85:1.1);
 const key=new T.DirectionalLight(indoor?0xffefd9:0xfff0d8,indoor?2.55:2.65);
 key.position.set(...(indoor?[5,24,7]:[-20,26,-15]));
 const fill=new T.DirectionalLight(0xd5e3ff,indoor?.65:.65);fill.position.set(-12,9,16);
 const back=new T.DirectionalLight(0xffffff,indoor?.85:.75);back.position.set(12,12,-16);
 rig.add(hemi,key,key.target,back);if(indoor)rig.add(fill);scene.add(rig);
 renderer.toneMappingExposure=indoor?1.05:1.04;
 renderer.shadowMap.enabled=p.shadow>0;renderer.shadowMap.type=T.PCFSoftShadowMap;
 key.castShadow=p.shadow>0;key.shadow.mapSize.set(p.shadow||1,p.shadow||1);
 Object.assign(key.shadow.camera,{left:-20,right:20,top:15,bottom:-15,near:1,far:90});key.shadow.camera.updateProjectionMatrix();
 key.shadow.bias=-.00025;key.shadow.normalBias=.025;
 // high uses a moving 40x30 m shadow footprint, one 512² PCF map; blobs cover outside it.
 const materials=new Map();
 function bindSurfaces(list){for(const {mesh,kind} of list){
  if(bound.has(mesh))continue;
  if(!mesh?.isMesh||!['skin','leather','cloth','athlete-v2','parquet','paint','grass'].includes(kind))continue;
  const source=Array.isArray(mesh.material)?mesh.material:[mesh.material];
  const mapped=source.map(m=>{
   const id=m.uuid+'|'+kind;if(materials.has(id))return materials.get(id);
   const n=m.clone();
   if('roughness' in n){n.roughness={skin:.64,leather:.72,cloth:.92,'athlete-v2':.88,parquet:.38,paint:.72,grass:.96}[kind];n.metalness=0;n.envMapIntensity=kind==='parquet'?.55:.32;}
   if(n.isMeshPhysicalMaterial){n.clearcoat=kind==='parquet'?.24:kind==='paint'?.05:0;n.clearcoatRoughness=.4;}
   // Preserve custom skin/kit hooks on cloned materials (Material.clone does not copy callbacks).
   n.onBeforeCompile=m.onBeforeCompile;n.customProgramCacheKey=m.customProgramCacheKey.bind(m);
   if(kind==='athlete-v2')athleteFinish(n);
   if(kind==='leather'&&!n.normalMap&&mesh.geometry.attributes.uv){n.normalMap=leatherNormal();n.normalScale=new T.Vector2(.16,.16);textures.add(n.normalMap);}
   for(const tex of [n.map,n.roughnessMap,n.normalMap])if(tex){
    // Clone sampler state so another scene sharing the source texture is unaffected.
    if(!textures.has(tex)){const copy=tex.clone();copy.anisotropy=Math.min(p.anisotropy,renderer.capabilities.getMaxAnisotropy());copy.needsUpdate=true;textures.add(copy);
     if(n.map===tex)n.map=copy;if(n.roughnessMap===tex)n.roughnessMap=copy;if(n.normalMap===tex)n.normalMap=copy;}
   }
   n.needsUpdate=true;materials.set(id,n);return n;
  });
  bound.add(mesh);const next=Array.isArray(mesh.material)?mapped:mapped[0];bindings.push([mesh,mesh.material,next]);mesh.material=next;
 }}
 bindSurfaces(surfaces);
 const tex=blobTexture(),blobMaterial=new T.MeshBasicMaterial({map:tex,color:0x10141b,transparent:true,opacity:.48,depthWrite:false,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
 const blobGeometry=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),blobs=new T.InstancedMesh(blobGeometry,blobMaterial,capacity);
 const fades=new T.InstancedBufferAttribute(new Float32Array(capacity),1);blobGeometry.setAttribute('rqFade',fades);
 blobMaterial.onBeforeCompile=s=>{s.vertexShader='attribute float rqFade;varying float rqAlpha;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nrqAlpha=rqFade;');s.fragmentShader='varying float rqAlpha;\n'+s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.a*=rqAlpha;');};
 blobMaterial.customProgramCacheKey=()=>'rq-blob-fade-1';
 blobs.name='render-quality-contact';blobs.count=0;blobs.frustumCulled=false;blobs.renderOrder=1;scene.add(blobs);
 const dummy=new T.Object3D(),position=new T.Vector3(),size=new T.Vector2();
 const fxaa=aa==='msaa'?null:createFastAA(renderer,render,{filter:aa!=='raw'});
 let width=1,height=1,dpr=1,disposed=false,enabled=true;
 const governor=createResolutionGovernor({level,onChange:()=>resize(width,height,dpr)});
 function resize(w,h,deviceDpr=1){
  width=Math.max(1,w);height=Math.max(1,h);dpr=deviceDpr;
  const base=Math.min(Math.max(1,dpr)*Math.max(1,Math.min(1.15,supersample)),p.maxDpr),ratio=base*governor.state.scale;
  if(renderer.getPixelRatio()!==ratio)renderer.setPixelRatio(ratio);
  renderer.getSize(size);if(size.x!==width||size.y!==height)renderer.setSize(width,height,false);return ratio;
 }
 function update(){
  if(!enabled)return;
  let i=0,cx=0,cz=0;
  for(let j=0;j<actorList.length+shadowObjects.length;j++){const player=j<actorList.length?actorList[j]:shadowObjects[j-actorList.length],root=player.root||player;if(!root.visible)continue;root.getWorldPosition(position);
   const lift=Math.max(0,player.groundHeight?.()??position.y),scale=1+Math.min(1,lift)*.35;
   dummy.position.set(position.x,.024,position.z);dummy.scale.set((player.shadowScale?.[0]??1.10)*scale,1,(player.shadowScale?.[1]??.76)*scale);dummy.updateMatrix();fades.setX(i,Math.max(.12,1-lift*.55));blobs.setMatrixAt(i++,dummy.matrix);cx+=position.x;cz+=position.z;
  }
  blobs.count=i;if(i){blobs.instanceMatrix.needsUpdate=true;fades.needsUpdate=true;}
  for(const [o] of hidden)o.visible=false;
  strokes?.resize(width,height);strokes?.update();
  if(p.shadow&&i){cx/=i;cz/=i;key.position.set(cx+(indoor?5:-20),indoor?24:26,cz+(indoor?7:-15));key.target.position.set(cx,0,cz);key.target.updateMatrixWorld();}
 }
 function setEnabled(value){
  value=!!value;if(value===enabled)return;enabled=value;rig.visible=blobs.visible=value;
  for(const [mesh,source,next] of bindings)mesh.material=value?next:source;
  for(const [o,visible] of lights)o.visible=value?false:visible;
  for(const [o,visible] of hidden)o.visible=value?false:visible;
  renderer.toneMappingExposure=value?(indoor?1.05:1.04):saved.exposure;
  renderer.shadowMap.enabled=value?p.shadow>0:saved.shadow;renderer.shadowMap.type=value?T.PCFSoftShadowMap:saved.type;
  if(value){resize(width,height,dpr);update();}else{strokes?.suspend();if(renderer.getPixelRatio()!==saved.dpr)renderer.setPixelRatio(saved.dpr);renderer.getSize(size);if(size.x!==saved.size.x||size.y!==saved.size.y)renderer.setSize(saved.size.x,saved.size.y,false);}
 }
 update();
 return {rig,blobs,key,governor,resize,update,setEnabled,
  registerPlayer(player,list=[]){const root=player.root||player;if(!actorList.some(p=>(p.root||p)===root)){if(actorList.length+shadowObjects.length>=capacity)throw Error('Render quality player capacity exceeded');actorList.push(player);}bindSurfaces(list);},
  render(s,c){if(disposed)throw Error('Render quality disposed');if(fxaa&&enabled)fxaa.render(s,c);else render(s,c);},
  sample:governor.sample,
  metrics(){renderer.getDrawingBufferSize(size);return {sport,level,aa,buffer:[size.x,size.y],dpr:renderer.getPixelRatio(),shadowSize:p.shadow,lights:indoor?4:3,materialBindings:bindings.length,blobs:blobs.count,contourCalls:strokes?.count||0,resolution:governor.state};},
  dispose(){if(disposed)return;disposed=true;strokes?.dispose();fxaa?.dispose();rig.removeFromParent();blobs.removeFromParent();tex.dispose();blobMaterial.dispose();blobGeometry.dispose();key.shadow.map?.dispose();key.shadow.mapPass?.dispose();
   for(const [mesh,m] of bindings)mesh.material=m;for(const m of materials.values())m.dispose();for(const t of textures)t.dispose();
   for(const [o,visible] of lights)o.visible=visible;for(const [o,visible] of hidden)o.visible=visible;
   renderer.toneMappingExposure=saved.exposure;renderer.shadowMap.enabled=saved.shadow;renderer.shadowMap.type=saved.type;
   renderer.setPixelRatio(saved.dpr);renderer.setSize(saved.size.x,saved.size.y,false);
  },
 };
}
