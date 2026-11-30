// SPDX-License-Identifier: CC0-1.0
import * as T from './vendor/three.module.js';
import {GLTFLoader} from './vendor/GLTFLoader.js';
import {sampleMotion} from './runtime/player.mjs';
const $=id=>document.getElementById(id),params=new URLSearchParams(location.search),angles=[0,Math.PI/2,Math.PI,3*Math.PI/2],names=['front','left','back','right'];
const renderer=new T.WebGLRenderer({canvas:$('canvas'),antialias:true,preserveDrawingBuffer:true});renderer.setPixelRatio(1);renderer.outputColorSpace=T.SRGBColorSpace;
const scene=new T.Scene();scene.background=new T.Color('#d0dcd3');scene.add(new T.HemisphereLight('#ffffff','#62715e',2));
const light=new T.DirectionalLight('#fff2df',2.6);light.position.set(-3,6,4);scene.add(light);
const floor=new T.Mesh(new T.PlaneGeometry(40,40),new T.MeshStandardMaterial({color:'#638a78',roughness:1}));floor.rotation.x=-Math.PI/2;floor.position.y=-.001;scene.add(floor);
const grid=new T.GridHelper(12,60,'#b6c8a4','#83a28e');grid.position.y=.001;scene.add(grid);
const axisMat=c=>new T.MeshBasicMaterial({color:c});
const loader=new GLTFLoader(),[data,ref,library]=await Promise.all([fetch('./runtime/motions.json').then(r=>r.json()),loader.loadAsync('./runtime/player.glb'),loader.loadAsync('./runtime/tennis-motion-v4.glb')]);
scene.add(ref.scene);const model=ref.scene,objects=Object.fromEntries(data.skeleton.map(b=>[b.name,model.getObjectByName(b.name)])),mixer=new T.AnimationMixer(model);
const mount=model.getObjectByName('racket_mount'),ball=model.getObjectByName('Ball'),actions=Object.fromEntries(library.animations.map(c=>[c.name,mixer.clipAction(c)]));
const markers={};for(const [bone,color] of [['LeftFoot','#31d4db'],['RightFoot','#ef995c']]){const m=new T.Mesh(new T.SphereGeometry(.022,8,8),axisMat(color));scene.add(m);markers[bone]=m;}
const camera=new T.OrthographicCamera(-1.45,1.45,1.45,-1.45,.01,50);
let current=data.clips[0],action,time=0,playing=false,last=performance.now(),sheet=params.has('sheet'),angle=0;
function sampleFrames(c){
 const n=c.frameCount-1,at=c.events.find(e=>e.type==='contact')?.frame,release=c.events.find(e=>e.type==='release')?.frame;
 const set=new Set(at===undefined?[0,Math.round(n*.14),Math.round(n*.28),Math.round(n*.42),Math.round(n*.56),Math.round(n*.7),Math.round(n*.84),n]:[0,Math.round(at*.4),release??Math.max(1,at-5),at-1,at,Math.round(at+(n-at)*.35),n-4,n]);
 for(let f=1;set.size<8;f++)set.add(f);return [...set].sort((a,b)=>a-b).slice(0,8);
}
function setClip(id){current=data.clips.find(c=>c.id===id);if(!current)throw Error('Unknown clip '+id);
 mixer.stopAllAction();action=actions[id];action.reset().setLoop(T.LoopOnce,1);action.clampWhenFinished=true;action.play();
 objects[current.hand+'Hand'].add(mount);time=0;$('clip').value=id;$('time').max=current.duration;
 $('info').textContent=current.label+' · '+current.duration.toFixed(2)+' s · '+current.frameCount+' frames';
 $('events').replaceChildren(...current.events.map(e=>{const b=document.createElement('button');b.textContent=e.type+' · '+e.time.toFixed(3)+' s';b.onclick=()=>{playing=false;time=e.time;render();};return b;}));
 render();
}
function applyAt(t){action.paused=false;action.time=Math.min(current.duration,t);mixer.update(0);model.updateMatrixWorld(true);
 for(const [bone,m] of Object.entries(markers)){m.position.set(0,-.08,0).applyMatrix4(objects[bone].matrixWorld);m.position.y+=.01;}
}
function cameraFor(view,w,h){const x=current.travel[0]/2,z=current.travel[2]/2,a=angles[view],extent=1.43;
 camera.left=-extent*w/h;camera.right=extent*w/h;camera.top=extent;camera.bottom=-extent;
 camera.position.set(x+Math.sin(a)*6,2,z+Math.cos(a)*6);camera.lookAt(x,1.08,z);camera.updateProjectionMatrix();camera.updateMatrixWorld();}
function tile(t,v,x,y,w,h){applyAt(t);cameraFor(v,w,h);renderer.setViewport(x,y,w,h);renderer.setScissor(x,y,w,h);renderer.render(scene,camera);}
function render(){document.body.classList.toggle('sheet',sheet);const w=sheet?2240:$('stage').clientWidth,h=sheet?1200:$('stage').clientHeight;
 renderer.setSize(w,h,false);renderer.setScissorTest(true);$('labels').replaceChildren();
 if(sheet){const frames=sampleFrames(current);for(let row=0;row<4;row++)for(let col=0;col<8;col++){
  tile(frames[col]/30,row,col*280,(3-row)*300,280,300);const el=document.createElement('div');el.className='cell';
  el.style.cssText=`left:${col*280}px;top:${row*300}px;width:280px;height:32px`;el.textContent=`${current.id} / ${names[row]} / f${frames[col]} / ${(frames[col]/30).toFixed(3)} s`;$('labels').append(el);
 }}else tile(time,angle,0,0,w,h);
 renderer.setScissorTest(false);$('time').value=time;$('stamp').textContent=time.toFixed(3)+' / '+current.duration.toFixed(3)+' s';
}
for(const c of data.clips){const o=document.createElement('option');o.value=c.id;o.textContent=c.label;$('clip').append(o);}
$('clip').onchange=e=>setClip(e.target.value);$('play').onclick=()=>{sheet=false;playing=!playing;last=performance.now();$('play').textContent=playing?'השהיה':'ניגון';render();};
$('view').onchange=e=>{angle=Number(e.target.value);sheet=false;render();};$('sheet').onclick=()=>{sheet=!sheet;playing=false;render();};
$('time').oninput=e=>{playing=false;time=Number(e.target.value);render();};$('contact').onclick=()=>{playing=false;time=current.events.find(e=>e.type==='contact')?.time??0;render();};
new ResizeObserver(()=>render()).observe($('stage'));
setClip(params.get('clip')??current.id);$('status').textContent='הנכסים נטענו · WebGL · ללא שירות חיצוני';
// Read-only test API uses the displayed GLB, not the authoring controls.
window.tennisV4={ready:true,data,select:setClip,frames:()=>sampleFrames(current),sheet:()=>{sheet=true;playing=false;render();},
 seek:(id,t,v=0)=>{if(current.id!==id)setClip(id);sheet=false;playing=false;time=t;angle=v;render();return window.tennisV4.measure();},
 measure:()=>{model.updateMatrixWorld(true);const w={};for(const [name,node] of Object.entries(objects))w[name]={p:node.getWorldPosition(new T.Vector3()).toArray(),q:node.getWorldQuaternion(new T.Quaternion()).toArray()};
  return {id:current.id,time,world:w,ball:ball.getWorldPosition(new T.Vector3()).toArray(),head:mount.getObjectByName('head').getWorldPosition(new T.Vector3()).toArray(),renderer:renderer.getContext().getParameter(renderer.getContext().VERSION)};},
 bounds:()=>{const result=[];for(let v=0;v<4;v++){cameraFor(v,280,300);for(let f=0;f<current.frameCount;f++){applyAt(f/30);for(const node of [...Object.values(objects),mount.getObjectByName('head')]){const p=node.getWorldPosition(new T.Vector3()).project(camera);result.push({view:v,frame:f,name:node.name,x:p.x,y:p.y});}}}applyAt(time);return result;},
 compareJSON:t=>sampleMotion(current,t),stats:()=>({triangles:renderer.info.render.triangles,drawCalls:renderer.info.render.calls})};
function tick(now){if(playing&&!sheet){time=(time+(now-last)/1000*Number($('speed').value))%current.duration;render();}last=now;requestAnimationFrame(tick);}requestAnimationFrame(tick);
