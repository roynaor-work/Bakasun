/** Original CC0 motion transition review, using only existing local CC0 skin and MIT Three. */
import * as THREE from '../soccer-motion-v8/runtime/vendor/three.module.js';
import {GLTFLoader} from '../soccer-motion-v8/runtime/vendor/GLTFLoader.js';
import {loadData, transitions, makeScenario} from './data.mjs';

const $=id=>document.getElementById(id);
const canvas=$('stage');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true});
renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.18;
const scene=new THREE.Scene();scene.background=new THREE.Color('#172b25');
const camera=new THREE.PerspectiveCamera(34,1,.01,45);
scene.add(new THREE.HemisphereLight('#e7f2d9','#45574c',2.3));
const key=new THREE.DirectionalLight('#fff2d9',3);key.position.set(3,5,4);scene.add(key);
const rim=new THREE.DirectionalLight('#b9e2dc',1.6);rim.position.set(-3,3,-2);scene.add(rim);
const ground=new THREE.Mesh(new THREE.PlaneGeometry(40,40),new THREE.MeshStandardMaterial({color:'#1c352c',roughness:1}));ground.rotation.x=-Math.PI/2;ground.position.y=-.012;scene.add(ground);
const grid=new THREE.GridHelper(30,120,'#6d8c69','#375043');grid.position.y=-.008;grid.material.transparent=true;grid.material.opacity=.45;scene.add(grid);
const actor=new THREE.Group();scene.add(actor);
const markers=['LeftFoot','RightFoot'].flatMap((bone,i)=>[[0,-.08,-.08],[0,-.08,.16]].map(local=>{const mesh=new THREE.Mesh(new THREE.SphereGeometry(.018,10,8),new THREE.MeshBasicMaterial({color:i?'#91d4de':'#e5ce80',depthTest:false}));mesh.renderOrder=10;scene.add(mesh);return {bone,local,mesh};}));
let model,bones={},helper,scenario,transition,currentMethod='support',time=0,playing=false,view='three',ready=false;
let center=new THREE.Vector3(0,.82,0),distance=4.7,metricsData;
const views={front:[0,.28,1],side:[1,.3,0],back:[0,.3,-1],three:[.8,.35,.85]};
function updateCamera(){const direction=new THREE.Vector3(...views[view]).normalize();camera.position.copy(center).addScaledVector(direction,distance);camera.lookAt(center);camera.updateProjectionMatrix();}
function setView(value){if(!views[value])throw new Error('Unknown review view');view=value;for(const button of document.querySelectorAll('[data-view]'))button.setAttribute('aria-pressed',String(button.dataset.view===view));updateCamera();render();}
function resize(){const rect=canvas.getBoundingClientRect();renderer.setSize(Math.max(1,rect.width),Math.max(1,rect.height),false);camera.aspect=rect.width/rect.height;updateCamera();render();}
function applyPose(pose){
  actor.position.fromArray(pose.root?.position??[0,0,0]);actor.rotation.set(0,pose.root?.yaw??0,0);
  for(const [name,q]of Object.entries(pose.rotations)){if(bones[name])bones[name].quaternion.fromArray(q);}
  if(bones.Hips)bones.Hips.position.fromArray(pose.hips);
  actor.updateMatrixWorld(true);
  for(const marker of markers){marker.mesh.visible=$('soles').checked;const bone=bones[marker.bone];if(bone){marker.mesh.position.fromArray(marker.local);bone.localToWorld(marker.mesh.position);}}
  helper.visible=$('skeleton').checked;
}
function render(){if(model&&scenario){applyPose(scenario.sample(time));helper.updateMatrixWorld(true);renderer.render(scene,camera);}}
function setTime(value){time=Number(value);$('seek').value=String(time);$('time').value=`${time.toFixed(3)} s`;render();}
function setPlaying(value){playing=Boolean(value);$('play').textContent=playing?'השהיה':'ניגון';}
function fitTransition(){
  const bounds=new THREE.Box3();
  for(const method of ['cut','current','crossfade','inertial','support']){const candidate=makeScenario(transition,method);for(let i=0;i<9;i++){const pose=candidate.sample(-1/30+(candidate.duration+2/30)*i/8);const root=pose.root?.position??[0,0,0];bounds.expandByPoint(new THREE.Vector3(root[0]+pose.hips[0],0,root[2]+pose.hips[2]));}}
  center.copy(bounds.getCenter(new THREE.Vector3()));center.y=.86;
  const size=bounds.getSize(new THREE.Vector3());distance=Math.max(4.6,3.5+Math.hypot(size.x,size.z)*1.4);updateCamera();
}
function select(id,method=currentMethod){
  transition=typeof id==='string'?transitions.find(item=>item.id===id):id;
  if(!transition)throw new Error(`Unknown transition ${id}`);
  currentMethod=method;scenario=makeScenario(transition,method);$('transition').value=transition.id;$('method').value=method;
  $('seek').min=String(-1/30);$('seek').max=String(scenario.duration+.15);$('detail').textContent=`${transition.from??scenario.from?.id??''} → ${transition.to??scenario.to?.id??''}`;
  fitTransition();setPlaying(false);setTime(0);updateMetricTable();$('status').textContent=`${transitions.length} מעברים מקומיים · ללא חיבור למשחק`;return {duration:scenario.duration,id:transition.id,method};
}
function updateMetricTable(){
  if(!metricsData||!transition)return;
  const record=metricsData.rows?.find(row=>row.id===transition.id);if(!record)return;
  $('table-wrap').replaceChildren();
  $('selection-status').textContent=record.selected==='none'?'לא נבחרה שיטה שעוברת את תנאי הרציפות הפנימית. נדרש תיקון לפני חיבור.':`בחירה מדודה: ${record.selected} · ${record.selectionPassedAllLimits?'כל ארבעת גבולות המדידה עברו':'נותרו חריגות מדודות; המעבר אינו אישור לחיבור'}`;
  const table=document.createElement('table');const caption=document.createElement('caption');caption.textContent=transition.id;table.append(caption);
  const head=document.createElement('tr');for(const title of ['שיטה','פוזה, מעלות','מהירות, מעלות לשנייה','החלקה, ס״מ','חדירה, ס״מ']){const th=document.createElement('th');th.textContent=title;head.append(th);}table.append(head);
  for(const method of ['cut','current','crossfade','inertial','support']){const m=record.methods[method],row=document.createElement('tr');if(method===currentMethod)row.style.background='#294033';for(const value of [method,m.poseJumpDeg,m.angularVelocityJumpDegPerSec,m.lockedFootSlideCm,m.floorPenetrationCm]){const cell=document.createElement('td');cell.textContent=value===null?'ללא תמיכה מוצהרת':typeof value==='number'?value.toFixed(3):String(value);row.append(cell);}table.append(row);}
  $('table-wrap').append(table);$('metric-note').textContent='נתונים מדודים ב־120 הרץ על אותו שלד קנוני. המדד של קפיצת הפוזה בודק את תפרי הכניסה והיציאה; ההחלקה נמדדת רק בחלונות תמיכה מוצהרים. פרטי הנוסחאות והמגבלות בדוח.';
}
async function showMetrics(){
  try{const response=await fetch(new URL('./verification/metrics.json',import.meta.url));if(!response.ok)return;metricsData=await response.json();updateMetricTable();}catch{/* Measurements may not yet have been generated. */}
}
$('play').addEventListener('click',()=>setPlaying(!playing));$('seek').addEventListener('input',event=>{setPlaying(false);setTime(event.target.value);});$('transition').addEventListener('change',event=>select(event.target.value));$('method').addEventListener('change',event=>select(transition.id,event.target.value));for(const button of document.querySelectorAll('[data-view]'))button.addEventListener('click',()=>setView(button.dataset.view));for(const id of ['soles','skeleton'])$(id).addEventListener('change',render);
new ResizeObserver(resize).observe(canvas);
let last=performance.now();renderer.setAnimationLoop(now=>{const dt=Math.min(.05,(now-last)/1000);last=now;if(playing&&scenario){time+=dt;if(time>scenario.duration+.25)time=-1/30;setTime(time);}else render();});
window.__motionReview={ready:()=>ready,select,seek:t=>{setPlaying(false);setTime(t);},view:setView,render,play:setPlaying,describe:()=>({id:transition?.id,method:currentMethod,time,duration:scenario?.duration,view,modelLoaded:Boolean(model),boneCount:Object.keys(bones).length}),capture:()=>{document.body.classList.add('capture');renderer.setPixelRatio(1);resize();},normal:()=>{document.body.classList.remove('capture');resize();}};
try{
  await loadData();
  const gltf=await new GLTFLoader().loadAsync(new URL('../soccer-clips-v13/runtime/clips/goal_kick.glb',import.meta.url).href);
  model=gltf.scene;actor.add(model);model.traverse(node=>{if(node.isBone)bones[node.name]=node;});
  if(Object.keys(bones).length!==18)throw new Error('The review skin must have 18 canonical bones');
  helper=new THREE.SkeletonHelper(model);helper.material.depthTest=false;helper.material.transparent=true;helper.material.opacity=.7;helper.renderOrder=5;scene.add(helper);
  for(const item of transitions){const option=document.createElement('option');option.value=item.id;option.textContent=item.label??item.id;$('transition').append(option);}
  select('hoops-run-stop');resize();ready=true;await showMetrics();
}catch(error){$('error').hidden=false;$('error').textContent=`טעינת הביקורת נכשלה. ${error.message}`;console.error(error);}
