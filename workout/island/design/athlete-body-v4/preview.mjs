/** CC0-1.0. Offline v3/v4 comparison. Capture at ?capture=1&version=v4&pixels=65. */
import * as T from '../../vendor/three.module.js';
import {GLTFLoader} from '../../vendor/GLTFLoader.js';
import {clone} from '../../vendor/SkeletonUtils.js';
import {loadAthleteV3, createAthleteV3Instance} from '../../minigames/athlete-body-v3.mjs';
import {loadMotionCatalog} from '../athlete-body-v2/runtime/motion.mjs';
import {loadAthleteV4, createAthleteV4Instance, V4_BODIES, V4_HAIR} from './runtime/athlete.mjs';

const $ = id => document.getElementById(id), query = new URLSearchParams(location.search);
const capturing = query.get('capture') === '1';
if (capturing) document.body.classList.add('capture');
const SKIN = ['#f2c6a0','#d9a17b','#bd8058','#9a6041','#70422d','#44291f'];
const HAIR_LABELS = ['מגולח','קצוץ','שביל צד','בלורית','תלתלים','אפרו','מסורק לאחור','אסוף'];
for (const [i,id] of V4_HAIR.entries()) { const option = document.createElement('option'); option.value=id; option.textContent=HAIR_LABELS[i] || id; $('hair').append(option); }
const loader=new GLTFLoader(), load=url=>loader.loadAsync(url);
const renderer=new T.WebGLRenderer({canvas:$('stage'),antialias:true,preserveDrawingBuffer:true});
renderer.setPixelRatio(1); renderer.outputColorSpace=T.SRGBColorSpace;
const detailRenderer=new T.WebGLRenderer({canvas:$('detail-stage'),antialias:true,preserveDrawingBuffer:true});
detailRenderer.setPixelRatio(1); detailRenderer.outputColorSpace=T.SRGBColorSpace;
const scene=new T.Scene(); scene.background=new T.Color('#415d4c');
scene.add(new T.HemisphereLight(0xfff9e3,0x526454,2.0));
const sun=new T.DirectionalLight(0xffedcc,2.5); sun.position.set(4,7,6); scene.add(sun);
const fill=new T.DirectionalLight(0xd5e5ff,1.0); fill.position.set(-3,3,-4);scene.add(fill);
const floor=new T.Mesh(new T.PlaneGeometry(50,50).rotateX(-Math.PI/2),new T.MeshStandardMaterial({color:0x426b4c,roughness:1}));floor.position.y=-0.004;scene.add(floor);
const court=new T.Group(); scene.add(court);
const lineMaterial=new T.LineBasicMaterial({color:0xd8dec0});
function line(points){const g=new T.BufferGeometry().setFromPoints(points.map(p=>new T.Vector3(p[0],0.002,p[1])));court.add(new T.Line(g,lineMaterial));}
line([[-7.5,-5],[-7.5,5],[7.5,5],[7.5,-5],[-7.5,-5]]);line([[-7.5,0],[7.5,0]]);
const ring=[];for(let i=0;i<=64;i++){const a=i/64*Math.PI*2;ring.push([Math.cos(a)*1.6,Math.sin(a)*1.6]);}line(ring);
const shadow=new T.Mesh(new T.CircleGeometry(.32,32).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:0x142c1e,transparent:true,opacity:.35,depthWrite:false}));shadow.position.y=.004;scene.add(shadow);
const directions=[[.02,.17,1],[.74,.17,1],[1,.17,.015],[-.02,.17,-1]];
let source,oldSource,clips,body='soccer',version=query.get('version')||'compare',angle=0,pixels=Number(query.get('pixels')||65),view='game',detailHeadAngle=0,time=0,clip,playing=false,last=performance.now(),dirty=true;
const players={},mixers={},actions={};
const camera=new T.OrthographicCamera(-1,1,1,-1,.01,100),detailCamera=new T.PerspectiveCamera(27,1,.01,100);
let building=Promise.resolve();
function kitOf(){return {primary:$('primary').value,secondary:$('trim').value,shorts:$('shorts').value,shortsTrim:$('trim').value,socks:$('primary').value,socksTrim:$('trim').value,boots:(body==='soccer'||body==='goalkeeper')?'#202a25':$('primary').value,bootAccent:$('trim').value};}
function appearanceOf(){return {skin:$('skin').value,hair:$('hairColor').value,hairStyle:$('hair').value};}
function currentHeight(){return $('height').value==='role'?V4_BODIES[body].height:Number($('height').value);}
function morphsOf(){const build=$('build').value;return build==='role'?{}:{slim:build==='slim'?1:0,broad:build==='broad'?1:0,athletic:0};}
function disposePlayers(){for(const key of Object.keys(players)){mixers[key]?.stopAllAction();players[key].dispose();delete players[key];delete mixers[key];delete actions[key];}}
async function build(id){
  if(!V4_BODIES[id])throw Error('Unknown role '+id);body=id;$('body').value=id;
  disposePlayers();
  const style=(id==='soccer'||id==='goalkeeper')?'soccer':'basketball',height=currentHeight();
  const opts={bodyId:id,height,cloneRig:clone,appearance:appearanceOf(),kit:kitOf(),style,number:Number($('number').value),gloves:$('keeper').checked,...morphsOf()};
  players.v4=createAthleteV4Instance(T,source,opts);
  const oldId=id==='goalkeeper'?'soccer':id;
  players.v3=createAthleteV3Instance(T,oldSource,{...opts,bodyId:oldId});
  for(const key of ['v3','v4']){scene.add(players[key].root);mixers[key]=new T.AnimationMixer(players[key].root);}
  players.v4.setLod?.(Number($('lod').value));
  const defaultClip=style==='soccer'?'soccer-v9/run':'hoops-tall-v12/'+id+'/idle_ready';
  let selected=clip?.name;
  if(style==='soccer'&&!selected?.startsWith('soccer'))selected=defaultClip;
  if(style==='basketball'&&!selected?.startsWith('hoops'))selected=defaultClip;
  if(selected?.startsWith('hoops-tall-v12/'))selected=selected.replace(/^hoops-tall-v12\/[^/]+\//,'hoops-tall-v12/'+id+'/');
  setClip(clips.has(selected)?selected:defaultClip);
  $('status').textContent=`מוכן · ${clips.size} קליפים מקומיים · ${height.toFixed(2)} מ׳ · ארבע זוויות צילום`;
  dirty=true;render();return players.v4;
}
function setBody(id){return building=building.then(()=>{if(id==='goalkeeper')$('keeper').checked=true;else $('keeper').checked=false;return build(id);});}
function setClip(id){
  clip=clips.get(id)||clips.get(body==='soccer'||body==='goalkeeper'?'soccer-v9/idle':'hoops-tall-v12/'+body+'/idle_ready')||clips.values().next().value;
  $('clip').value=clip.name;
  for(const key of ['v3','v4']){mixers[key].stopAllAction();const a=mixers[key].clipAction(clip);a.setLoop(T.LoopOnce,1);a.clampWhenFinished=true;a.play();actions[key]=a;}
  time=0;dirty=true;return clip;
}
function updatePose(){for(const key of ['v3','v4']){const a=actions[key];if(!a)continue;a.time=Math.min(time,clip.duration);mixers[key].update(0);players[key].root.updateMatrixWorld(true);for(const mesh of players[key].meshes?.full||[])mesh.skeleton?.update();}}
function showOnly(key){for(const [k,p]of Object.entries(players))p.root.visible=k===key;}
function target(kind='body'){
  const p=players.v4,s=p.scale||currentHeight()/1.8,b=p.bones,t=new T.Vector3();
  if(kind==='body'){b.Hips.getWorldPosition(t);t.y=currentHeight()*.49;}
  else if(kind==='head'){b.Head.getWorldPosition(t);t.y+=.13*s;}
  else if(kind==='hand'){b.LeftHand.getWorldPosition(t);t.y-=.055*s;}
  else if(kind==='leg'){b.LeftLeg.getWorldPosition(t);t.y-=.16*s;}
  else{b.Chest.getWorldPosition(t);t.y-=.02*s;}
  return t;
}
function cameraFor(width,height,kind=view){
  const nominalHeight=currentHeight(),span=kind==='game'?nominalHeight*height/pixels:nominalHeight*1.23;
  const center=target(),aspect=width/height;
  camera.left=-span*aspect/2;camera.right=span*aspect/2;camera.top=span/2;camera.bottom=-span/2;
  camera.position.copy(center).addScaledVector(new T.Vector3(...directions[angle]).normalize(),22);camera.lookAt(center);camera.updateProjectionMatrix();return camera;
}
function render(at){
  if(!players.v4)return;
  if(Number.isFinite(at))time=at;updatePose();
  const width=capturing?innerWidth:844,height=capturing?innerHeight:390;
  if(renderer.domElement.width!==width||renderer.domElement.height!==height)renderer.setSize(width,height,false);
  renderer.setScissorTest(false);renderer.clear();renderer.setScissorTest(true);
  const keys=version==='compare'?['v3','v4']:[version],slotWidth=width/keys.length;
  floor.material.color.set((body==='soccer'||body==='goalkeeper')?'#426b4c':'#ad8157');
  scene.background.set((body==='soccer'||body==='goalkeeper')?'#415d4c':'#777a5a');
  keys.forEach((key,i)=>{showOnly(key);renderer.setViewport(i*slotWidth,0,slotWidth,height);renderer.setScissor(i*slotWidth,0,slotWidth,height);renderer.render(scene,cameraFor(slotWidth,height));});
  renderer.setScissorTest(false);showOnly('v4');
  $('time').value=clip?.duration?Math.min(1,time/clip.duration):0;
  if(!capturing)renderDetails();dirty=false;
}
function renderDetails(){
  const el=$('detail-stage'),r=el.parentElement.getBoundingClientRect(),width=Math.max(1,Math.round(r.width)),height=Math.max(1,Math.round(r.height));
  if(el.width!==width||el.height!==height)detailRenderer.setSize(width,height,false);
  detailRenderer.setScissorTest(false);detailRenderer.clear();detailRenderer.setScissorTest(true);
  const headDirections=[[.22,.02,1],[.75,.04,1],[1,.06,.1],[.65,.06,-1]];
  const specs=[['head',headDirections[detailHeadAngle],.44],['hand',[.5,.12,1],.30],['leg',[.55,.14,1],.72],['chest',[-.12,.05,-1],.70]];
  floor.visible=false;court.visible=false;shadow.visible=false;scene.background.set('#24352c');showOnly('v4');
  specs.forEach(([kind,dir,span],i)=>{
    const t=target(kind),w=width/4;detailCamera.aspect=w/height;
    const dist=span/(2*Math.tan(T.MathUtils.degToRad(detailCamera.fov/2)))*Math.max(1,1/detailCamera.aspect);
    detailCamera.position.copy(t).addScaledVector(new T.Vector3(...dir).normalize(),dist);detailCamera.lookAt(t);detailCamera.updateProjectionMatrix();
    detailRenderer.setViewport(i*w,0,w,height);detailRenderer.setScissor(i*w,0,w,height);detailRenderer.render(scene,detailCamera);
  });
  detailRenderer.setScissorTest(false);floor.visible=true;court.visible=true;shadow.visible=true;
}
function setDetailAngle(value){detailHeadAngle=((Number(value)%4)+4)%4;dirty=true;render();}
function setTime(seconds){playing=false;$('play').textContent='ניגון';time=seconds;render();return time;}
function setVersion(value){version=['v3','v4','compare'].includes(value)?value:'v4';$('labels').style.display=version==='compare'?'flex':'none';for(const b of document.querySelectorAll('[data-version]'))b.classList.toggle('active',b.dataset.version===version);dirty=true;render();}
function setAngle(value){angle=((Number(value)%4)+4)%4;for(const b of document.querySelectorAll('[data-angle]'))b.classList.toggle('active',Number(b.dataset.angle)===angle);dirty=true;render();}
function setPlayerPixels(value){pixels=Number(value);view='game';$('scale-label').textContent=`גובה דמות נומינלי ${pixels} פיקסלים`;for(const b of document.querySelectorAll('[data-pixels]'))b.classList.toggle('active',Number(b.dataset.pixels)===pixels);dirty=true;render();}
function setView(value){view=value==='closeup'?'closeup':'game';$('scale-label').textContent=view==='closeup'?'תקריב לבדיקת מבנה · אינו קנה מידה של משחק':`גובה דמות נומינלי ${pixels} פיקסלים`;for(const b of document.querySelectorAll('[data-pixels]'))b.classList.toggle('active',view==='game'&&Number(b.dataset.pixels)===pixels);for(const b of document.querySelectorAll('[data-view]'))b.classList.toggle('active',view===b.dataset.view);dirty=true;render();}
async function setAppearance(patch={}){
  const map={number:'number',primary:'primary',secondary:'trim',shorts:'shorts',skin:'skin',hair:'hairColor',hairStyle:'hair',height:'height',build:'build',lod:'lod'};
  for(const[k,id]of Object.entries(map))if(patch[k]!==undefined)$(id).value=String(patch[k]);
  if(typeof patch.skin==='number')$('skin').value=SKIN[patch.skin]||SKIN[2];
  if(patch.gloves!==undefined)$('keeper').checked=Boolean(patch.gloves);
  const rebuild=patch.hairStyle!==undefined||patch.height!==undefined||patch.build!==undefined||patch.gloves!==undefined;
  if(rebuild)await build(body);
  else{
    for(const p of Object.values(players)){p.paint({skin:$('skin').value,hair:$('hairColor').value,kit:kitOf(),style:body==='soccer'||body==='goalkeeper'?'soccer':'basketball'});const ctl=p.v4||p.v3;ctl?.setNumber(Number($('number').value));ctl?.setGloves($('keeper').checked);}
    players.v4.setLod?.(Number($('lod').value));
  }
  if(['slim','broad','athletic'].some(k=>patch[k]!==undefined))players.v4.setMorphs?.(patch);
  dirty=true;render();
}
function measure(){
  updatePose();const key=version==='v3'?'v3':'v4',p=players[key],width=renderer.domElement.width,height=renderer.domElement.height,cam=cameraFor(version==='compare'?width/2:width,height),v=new T.Vector3();
  const bbox={minX:Infinity,minY:Infinity,maxX:-Infinity,maxY:-Infinity};let vertices=0;
  p.root.traverse(o=>{if(!o.isMesh||!o.visible)return;const a=o.geometry.attributes.position;if(!a)return;for(let i=0;i<a.count;i++){if(o.isSkinnedMesh)o.getVertexPosition(i,v);else v.fromBufferAttribute(a,i);v.applyMatrix4(o.matrixWorld).project(cam);const x=(v.x*.5+.5)*(version==='compare'?width/2:width),y=(.5-v.y*.5)*height;bbox.minX=Math.min(bbox.minX,x);bbox.maxX=Math.max(bbox.maxX,x);bbox.minY=Math.min(bbox.minY,y);bbox.maxY=Math.max(bbox.maxY,y);vertices++;}});
  return {body,version,angle,time,clip:clip.name,pixels,nominalHeight:currentHeight(),projectedHeight:bbox.maxY-bbox.minY,bbox,vertices,viewport:{width,height}};
}
try{
  [source,oldSource,clips]=await Promise.all([loadAthleteV4(load,{T,bodies:Object.keys(V4_BODIES)}),loadAthleteV3(load,{T,bodies:['soccer','guard','wing','center']}),loadMotionCatalog(T)]);
  $('clip').replaceChildren();const groups=new Map();for(const id of clips.keys()){const lib=id.split('/')[0];let g=groups.get(lib);if(!g){g=document.createElement('optgroup');g.label=lib;$('clip').append(g);groups.set(lib,g);}const o=document.createElement('option');o.value=id;o.textContent=id.slice(lib.length+1);g.append(o);}
  for(const key of ['number','primary','trim','shorts','hair','hairColor'])if(query.has(key))$(key).value=query.get(key);
  if(query.has('skin'))$('skin').value=SKIN[Number(query.get('skin'))]||query.get('skin');
  $('keeper').checked=query.get('body')==='goalkeeper';await build(query.get('body')||'soccer');
  if(query.has('clip'))setClip(query.get('clip'));if(query.has('angle'))angle=Number(query.get('angle'));
  setVersion(version);setTime(Number(query.get('time')||0));
  window.v4Preview={THREE:T,source,clips,renderer,detailRenderer,scene,players,mixers,get player(){return players.v4;},get clip(){return clip;},get time(){return time;},get body(){return body;},get version(){return version;},setBody,build:setBody,setClip,setTime,setAngle,setPlayerPixels,setView,setVersion,setDetailAngle,setAppearance,render,measure,ready:Promise.resolve()};
  window.previewReady=true;
}catch(error){$('status').textContent='התצוגה לא נטענה: '+error.message;window.previewError=error.stack;console.error(error);}
$('body').addEventListener('change',()=>setBody($('body').value));$('clip').addEventListener('change',()=>{setClip($('clip').value);render();});
$('time').addEventListener('input',()=>setTime(Number($('time').value)*clip.duration));$('play').addEventListener('click',()=>{playing=!playing;$('play').textContent=playing?'עצירה':'ניגון';});
for(const id of ['primary','trim','shorts','skin','hairColor','number','lod'])$(id).addEventListener('input',()=>setAppearance());
for(const id of ['hair','build','height','keeper'])$(id).addEventListener('change',()=>{building=building.then(()=>build(body));});
for(const b of document.querySelectorAll('[data-angle]'))b.addEventListener('click',()=>setAngle(b.dataset.angle));
for(const b of document.querySelectorAll('[data-pixels]'))b.addEventListener('click',()=>setPlayerPixels(b.dataset.pixels));
for(const b of document.querySelectorAll('[data-version]'))b.addEventListener('click',()=>setVersion(b.dataset.version));
for(const b of document.querySelectorAll('[data-view]'))b.addEventListener('click',()=>setView(b.dataset.view));
addEventListener('resize',()=>{dirty=true;});
function tick(now){const dt=Math.min(.05,(now-last)/1000);last=now;if(players.v4&&clip){if(playing)time=(time+dt)%clip.duration;if(playing||dirty)render();}requestAnimationFrame(tick);}requestAnimationFrame(tick);
