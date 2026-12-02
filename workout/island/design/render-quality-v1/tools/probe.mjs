import * as T from '../../../vendor/three.module.js';
import {createRenderQuality} from '../render-quality.mjs';
const q=new URLSearchParams(location.search),sport=q.get('sport')||'hoops',canvas=document.querySelector('canvas');
let view,engine,snapshot,camera,rq=null,tick=0;
const qualityCache=new Map();
const config=(await(await fetch('../../../data/config.json')).json()).minigames;
if(sport==='hoops'){
 const [{createHoopsView},{createHoopsEngine},{initialHoops,matchTeams},{createCourt}]=await Promise.all([
  import('../../../minigames/hoops-view.mjs'),import('../../../minigames/hoops-engine.mjs'),import('../../../minigames/hoops-franchise.mjs'),import('../../../minigames/hoops-court.mjs')]);
 const cfg=config.streetSlam,setup=matchTeams(cfg,initialHoops(cfg));
 engine=createHoopsEngine({config:cfg,seed:4242,teams:setup.teams,autopilot:true,profile:'quick'});
 view=await createHoopsView(canvas,cfg,{court:createCourt(cfg.court),teams:setup.teams,quality:2,assetBase:new URL('../../../',import.meta.url)});
 view.resize(innerWidth,innerHeight,1);snapshot=engine.snapshot();view.render(snapshot,snapshot,1,0);camera=view.camera;
}else{
 const [{createSoccerView},{createSoccer},{applySoccerFull},{expandSoccerConfig},{applySoccerPitchV23,applySoccerControlV23},{applySoccerV249View},{applySoccerV250View},{applyReadablePlayersSoccer}]=await Promise.all([
  import('../../../minigames/soccer-view.mjs'),import('../../../minigames/soccer.mjs'),import('../../../minigames/soccer-full.mjs'),import('../../../minigames/soccer-squad.mjs'),import('../../../minigames/soccer-v23.mjs'),import('../../../minigames/soccer-r249.mjs'),import('../../../minigames/soccer-r250.mjs'),import('../../../minigames/readable-players.mjs')]);
 let cfg=applyReadablePlayersSoccer(applySoccerV250View(applySoccerV249View(applySoccerControlV23(applySoccerPitchV23(expandSoccerConfig(applySoccerFull(config.soccer)))))));
 cfg={...cfg,opponent:(cfg.opponents.teams||cfg.opponents)[0],view:{...cfg.view,designScene:false}};
 engine=createSoccer({config:cfg,seed:4242,team:cfg.team});
 view=createSoccerView({canvas,config:cfg});
 const capture=view.renderer.render.bind(view.renderer);view.renderer.render=(s,c)=>{if(s===view.scene)camera=c;return capture(s,c);};
 await view.ready;snapshot=engine.getState();view.render(snapshot,0);
 // The no-WASM fixture has the kit turf plus the fallback pitch at y=0. Keep only
 // the existing kit turf in BOTH variants, as the normal stadium replacement does.
 for(const o of view.scene.children)if(o.isMesh&&o.geometry.type==='PlaneGeometry'&&o.geometry.parameters.width===cfg.pitch.length&&o.geometry.parameters.height===cfg.pitch.width)o.visible=false;
}
const renderer=view.renderer,scene=view.scene,originalRender=renderer.render.bind(renderer);
// Keep segmentation programs alive across captures; compilation is outside the measurement.
const maskMaterial=new T.MeshBasicMaterial({color:0xffffff,toneMapped:false,fog:false});
const completionPixel=new Uint8Array(4);
const baseFov=camera.fov;
const ball=sport==='soccer'?scene.getObjectByName('soccer-ball-root'):scene.children.find(o=>o.isMesh&&o.geometry?.type==='SphereGeometry');
const roots=()=>sport==='hoops'?[...view.avatars.values()].map(a=>a.root):view.characters.map(a=>a.pivot);
const focus=()=>sport==='soccer'?[view.characters[snapshot.controlled]?.pivot,view.characters[snapshot.ball.owner]?.pivot].filter(Boolean):[view.avatars.get(snapshot.players.find(p=>p.controlled)?.id??snapshot.controlled)?.root,view.avatars.get(snapshot.players.find(p=>p.hasBall)?.id)?.root].filter(Boolean);
function surfaces(){
 const list=[];for(const root of roots())root.traverse(o=>{if(o.isMesh&&!o.userData.readableOutline)list.push({mesh:o,kind:o.material?.name==='athlete_body_v2'?'athlete-v2':/skin|body/i.test(o.material?.name||'')?'skin':'cloth'});});
 scene.traverse(o=>{if(o.isMesh&&['court','court_surface'].includes(o.name))list.push({mesh:o,kind:'parquet'});if(sport==='hoops'&&o.isMesh&&o.geometry.type==='PlaneGeometry'&&o.material?.isMeshPhysicalMaterial&&o.material.transparent&&o.material.opacity===.92)list.push({mesh:o,kind:'paint'});if(o.name==='soccer-v24-turf')list.push({mesh:o,kind:'grass'});if(sport==='hoops'&&o===scene.children.find(c=>c.isMesh&&c.geometry.type==='SphereGeometry'))list.push({mesh:o,kind:'leather'});});return list;
}
function contacts(){const list=[];scene.traverse(o=>{if(o.isInstancedMesh&&o.material?.transparent&&o.geometry?.attributes?.position?.count===4)list.push(o);});return list;}
function draw(){if(rq){rq.update();rq.render(scene,camera);}else originalRender(scene,camera);}
function setQuality(level,aa='msaa'){
 rq?.setEnabled(false);rq=null;
 if(renderer.getPixelRatio()!==1)renderer.setPixelRatio(1);
 const currentSize=renderer.getSize(new T.Vector2());if(currentSize.x!==innerWidth||currentSize.y!==innerHeight)renderer.setSize(innerWidth,innerHeight,false);
 if(level!=='before'){
  const key=level+'|'+aa;
  rq=qualityCache.get(key);
  if(rq)rq.setEnabled(true);else{rq=createRenderQuality({renderer,scene,sport,level,aa,surfaces:surfaces(),players:roots(),focusPlayers:focus,shadowObjects:ball?[{root:ball,shadowScale:[.4,.4]}]:[],contactMeshes:contacts(),render:originalRender});qualityCache.set(key,rq);}
  rq.resize(innerWidth,innerHeight,devicePixelRatio);
 }
 draw();
}
function fingerprint(){
 // Hash raw geometry/skin/bind bytes and current bone transforms independently of material changes.
 let h=2166136261,geometries=0,bones=0;const seen=new Set();
 const add=a=>{const b=new Uint8Array(a.buffer,a.byteOffset,a.byteLength);for(const v of b)h=Math.imul(h^v,16777619)>>>0;};
 for(const r of roots())r.traverse(o=>{if(o.isBone){bones++;add(new Float32Array([...o.position.toArray(),...o.quaternion.toArray(),...o.scale.toArray()]));}if(o.geometry&&!seen.has(o.geometry)){seen.add(o.geometry);geometries++;for(const a of Object.values(o.geometry.attributes))add(a.array);if(o.geometry.index)add(o.geometry.index.array);if(o.bindMatrix)add(new Float32Array(o.bindMatrix.elements));}});
 return {hash:h.toString(16),geometries,bones};
}
function stepScene(index){
 setQuality('before');const target=120+index*120;
 while(tick<target){if(sport==='hoops')engine.step();else engine.update(1/60,{move:{x:.55,z:.2}});tick++;}
 snapshot=sport==='hoops'?engine.snapshot():engine.getState();
 camera.fov=baseFov;camera.updateProjectionMatrix();
 if(sport==='hoops'){view.snapCamera();view.setCameraOverride(null,null,0);view.render(snapshot,snapshot,1,1/60);camera=view.camera;}
 else view.render(snapshot,1/60);
 // All six use shipped game poses; views 1/6 use broadcast, 2-5 inspect the same actor.
 const actor=sport==='hoops'?snapshot.players.find(p=>p.hasBall)||snapshot.players[0]:snapshot.players[snapshot.controlled];
 if(index>0&&index<5){
  const a=[0,.4,Math.PI-.4,1.45,.8][index],face=actor.face??Math.atan2(actor.fx,actor.fz),d=index===4?3.5:5.4;
  camera.position.set(actor.x+Math.sin(face+a)*d,index===4?.75:2.35,actor.z+Math.cos(face+a)*d);camera.fov=index===4?34:36;camera.lookAt(actor.x,index===4?.35:1.02,actor.z);camera.updateProjectionMatrix();camera.updateMatrixWorld();
 }
 draw();return {tick,index,pose:fingerprint(),camera:{position:camera.position.toArray(),quaternion:camera.quaternion.toArray(),fov:camera.fov},players:roots().filter(r=>r.visible).length};
}
async function bench(n=20,warm=16,pace=true,complete=false){
 const gl=renderer.getContext();
 const finish=()=>{gl.finish();if(complete)gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,completionPixel);};
 for(let i=0;i<warm;i++){draw();finish();}
 const samples=[];
 for(let i=0;i<n;i++){const start=performance.now();draw();finish();samples.push(performance.now()-start);if(pace)await new Promise(r=>requestAnimationFrame(r));}
 const info=renderer.info.render;return {samples,timingMode:complete?'readPixelsCompletion':'submissionGlFinish',calls:info.calls,triangles:info.triangles,...rq?.metrics(),buffer:[canvas.width,canvas.height],pose:fingerprint()};
}
function mask({scale=1,background=false,selected=false}={}){
 const saved=[],visibility=[],all=new Set();for(const r of selected?focus():roots())r.traverse(o=>all.add(o));
 const bg=scene.background,fog=scene.fog,shadow=renderer.shadowMap.enabled,ratio=renderer.getPixelRatio();
 const flat=maskMaterial;
 scene.traverse(o=>{if(!o.isMesh&&!o.isPoints&&!o.isLine)return;
  visibility.push([o,o.visible]);
  if(background){if(all.has(o)||o===rq?.blobs)o.visible=false;return;}
  if(all.has(o)&&!o.userData.readableOutline){saved.push([o,o.material]);o.material=flat;}else o.visible=false;
 });
 if(!background){scene.background=new T.Color(0);scene.fog=null;renderer.shadowMap.enabled=false;}
 renderer.setPixelRatio(scale);renderer.setSize(innerWidth,innerHeight,false);
 // For reference masks always bypass the optional filter at 4x.
 // Do not update contour visibility during a segmentation pass.
 if(scale===4||background||!rq)originalRender(scene,camera);else rq.render(scene,camera);
 renderer.getContext().finish();const url=canvas.toDataURL('image/png');
 for(const [o,m] of saved)o.material=m;for(const [o,v] of visibility)o.visible=v;
 scene.background=bg;scene.fog=fog;renderer.shadowMap.enabled=shadow;renderer.setPixelRatio(ratio);renderer.setSize(innerWidth,innerHeight,false);draw();return url;
}
function gpu(){const gl=renderer.getContext(),e=gl.getExtension('WEBGL_debug_renderer_info');return {renderer:e?gl.getParameter(e.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),version:gl.getParameter(gl.VERSION),samples:gl.getParameter(gl.SAMPLES),antialias:gl.getContextAttributes().antialias};}
window.probe={stepScene,setQuality,draw,bench,mask,gpu,fingerprint,get view(){return view;},get rq(){return rq;},get scene(){return scene;},get camera(){return camera;}};
window.ready=true;
