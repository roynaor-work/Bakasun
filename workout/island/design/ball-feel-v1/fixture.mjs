/** Controlled presentation fixture, NOT a game replay or a replacement physics solver.
 * Identical scripted ball positions in A/B. Existing production ball assets/materials.
 * Baseline basket: procedural 12x7 diamond topology + the current polish response.
 * Baseline goal: current v24 kit alpha-mask mesh (static). No crowd, bodies or reflections. */
import * as T from '../../vendor/three.module.js';
import {GLTFLoader} from '../../vendor/GLTFLoader.js';
import {ballTexture} from '../../minigames/hoops-textures.mjs';
import {createHoopsBasketMotion,updateHoopsBallShadow} from '../../minigames/hoops-polish-view.mjs';
import {normalizeSoccerBallGeometry} from '../../minigames/soccer-scale.mjs';
import {createBallFeel} from './ball-feel.mjs';
import {createBasketNet,createGoalNet} from './nets.mjs';

export const sequences=Object.freeze({
  swish:{sport:'hoops',times:[0,.12,.30,.52,.70,.77,1.05,1.16]},
  rim:{sport:'hoops',times:[0,.12,.30,.52,.70,.77,.94,1.35]},
  goal:{sport:'soccer',times:[0,.13,.28,.44,.62,.70,.92,1.35]},
  wide:{sport:'soccer',times:[0,.13,.28,.44,.62,.70,.92,1.06]},
});
const assets=new URL('../../assets/soccer-v24/pitch/',import.meta.url);
const lerp=(a,b,u)=>a+(b-a)*u;
export function samplePath(name,t) {
  const sport=sequences[name].sport,r=sport==='hoops'?.12:.11;
  if(sport==='hoops') {
    const end=name==='rim'?1.955:2.3;
    if(t<=.7){const u=Math.max(0,t/.7);return {x:lerp(-3.6,end,u),y:lerp(1.8,3.05,u)+4*1.2*u*(1-u),z:0};}
    const d=t-.7;
    if(name==='rim')return {x:end-2.5*d,y:Math.max(r,3.05+2*d-4.9*d*d),z:d*.6};
    const ground=1.116;
    if(t>=ground){const u=Math.min(1,(t-ground)/.55);return {x:2.3+(t-ground)*.5,y:r+.62*Math.sin(Math.PI*u),z:0};}
    return {x:2.3,y:Math.max(r,3.05-(3.55/.7)*d-4.9*d*d),z:0};
  }
  const u=Math.max(0,Math.min(1,(t-.12)/.5)),endZ=name==='wide'?4.3:0;
  if(t<=.62)return {x:lerp(-3.8,3.7,u),y:r+4*.65*u*(1-u)+(name==='goal'?.8*u:0),z:lerp(-.6,endZ,u)};
  const d=t-.62;
  if(name==='goal')return {x:3.7+.10*Math.sin(Math.PI*Math.min(1,d/.25)),y:Math.max(r,.91-2*d),z:.3*d};
  return {x:3.7+2*d,y:r,z:endZ+.7*d};
}
function baselineBasket(radius) {
  // Topology from hoops-arena.mjs:193. Kept here only to make the fallback comparison reproducible.
  const vertices=[],index=[];
  for(let row=0;row<7;row++)for(let col=0;col<12;col++) {
    const u=row/6,a=(col+(row%2)*.5)/12*Math.PI*2;
    vertices.push(Math.cos(a)*radius*(1-.45*u),-.42*u,Math.sin(a)*radius*(1-.45*u));
    if(row<6){const j=row*12+col;index.push(j,j+12,j,(row+1)*12+(col+(row%2?1:11))%12);}
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));g.setIndex(index);
  return new T.LineSegments(g,new T.LineBasicMaterial({color:0xf4f4f4,transparent:true,opacity:.9,depthWrite:false}));
}
function baselineShadow(radius) {
  const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),gradient=g.createRadialGradient(32,32,0,32,32,32);
  gradient.addColorStop(0,'rgba(255,255,255,1)');gradient.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gradient;g.fillRect(0,0,64,64);
  const texture=new T.CanvasTexture(c),m=new T.Mesh(new T.CircleGeometry(radius*1.6,24),new T.MeshBasicMaterial({map:texture,color:0,transparent:true,depthWrite:false}));
  m.rotation.x=-Math.PI/2;return m;
}
export async function createFixture(canvas,{sport='hoops',enabled=true,reducedMotion=false,diameter=12}={}) {
  const radius=sport==='hoops'?.12:.11,scene=new T.Scene(),camera=new T.OrthographicCamera();
  const renderer=new T.WebGLRenderer({canvas,antialias:false,preserveDrawingBuffer:true});
  renderer.setPixelRatio(1);renderer.setSize(844,390,false);renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.1;
  scene.background=new T.Color(sport==='hoops'?0x182a35:0x4d7564);
  scene.add(new T.HemisphereLight(0xf9f4df,0x394f59,2.6));
  const key=new T.DirectionalLight(0xffedd2,2);key.position.set(-4,9,-5);scene.add(key);
  const floor=new T.Mesh(new T.PlaneGeometry(40,40),new T.MeshStandardMaterial({color:sport==='hoops'?0xb99565:0x426b42,roughness:.96}));
  floor.rotation.x=-Math.PI/2;scene.add(floor);
  const markings=new T.Group();scene.add(markings);
  function strip(x,z,w,d,color=0xe7e4ce) {
    const o=new T.Mesh(new T.PlaneGeometry(w,d),new T.MeshBasicMaterial({color}));o.rotation.x=-Math.PI/2;o.position.set(x,.003,z);markings.add(o);
  }
  if(sport==='hoops') {
    strip(1.3,0,4,4.2,0x416467);for(const z of [-2.1,2.1])strip(1.3,z,4,.035);
    strip(-.7,0,.035,4.2);strip(3.3,0,.035,12);
    for(let i=-9;i<9;i++)strip(i,0,.008,18,0x9d7a52);
  }else {strip(2.1,0,.04,12);for(const z of [-4.5,4.5])strip(-.4,z,5,.04);strip(-2.9,0,.04,9);}
  let visual,originalGoal=null,net,baselineMotion=null;
  const loader=new GLTFLoader();
  if(sport==='hoops') {
    visual=new T.Mesh(new T.SphereGeometry(radius,28,20),new T.MeshStandardMaterial({map:ballTexture(512),roughness:.58,metalness:0}));
    const rim=new T.Mesh(new T.TorusGeometry(.225,.014,8,48),new T.MeshStandardMaterial({color:0xf28242,roughness:.4}));
    rim.rotation.x=Math.PI/2;rim.position.set(2.3,3.05,0);scene.add(rim);
    const board=new T.Mesh(new T.BoxGeometry(.035,1.05,1.65),new T.MeshStandardMaterial({color:0xc4d3ce,roughness:.35}));
    board.position.set(2.78,3.55,0);scene.add(board);
    const pole=new T.Mesh(new T.BoxGeometry(.11,3.1,.11),new T.MeshStandardMaterial({color:0x24353d}));pole.position.set(3.1,1.55,0);scene.add(pole);
    if(enabled){net=createBasketNet({reducedMotion});net.mesh.position.set(2.3,3.05,0);scene.add(net.mesh);}
    else {
      const mesh=baselineBasket(.225);mesh.position.set(2.3,3.05,0);scene.add(mesh);
      const baselineBasketRest=mesh.geometry.attributes.position.array.slice();
      const makeMotion=()=>createHoopsBasketMotion(scene,[{mesh,side:1}],{rimR:.225,rimX:2.3,rimY:3.05},{rim:false,net:true},reducedMotion);
      baselineMotion=makeMotion();
      net={mesh,reset(){mesh.geometry.attributes.position.array.set(baselineBasketRest);baselineMotion=makeMotion();},update(t){baselineMotion.update(t*60);},metrics:()=>({nodes:84})};
    }
  } else {
    const [ball,goal]=await Promise.all(['ball','goal'].map(name=>loader.loadAsync(new URL(name+'.glb',assets).href)));
    visual=ball.scene;visual.updateMatrixWorld(true);
    // The kit contains one ball mesh. Same recentering and authoritative radius as soccer-v24-pitch.
    const source=visual.getObjectByProperty('isMesh',true),geometry=source.geometry.clone();
    geometry.applyMatrix4(source.matrixWorld);normalizeSoccerBallGeometry(geometry,radius);
    visual=new T.Mesh(geometry,source.material.clone());
    originalGoal=goal.scene;originalGoal.scale.set(1.6/2,2.3/2.44,5.4/7.32);originalGoal.position.x=2.1;scene.add(originalGoal);
    if(enabled){originalGoal.getObjectByName('net').visible=false;net=createGoalNet({reducedMotion});net.mesh.position.x=2.1;scene.add(net.mesh);}
    else net={mesh:originalGoal.getObjectByName('net'),reset(){},update(){},metrics:()=>({static:true})};
  }
  const feel=enabled?createBallFeel({visual,radius,sport,reducedMotion}):null;
  const ballRoot=feel?.root||new T.Group();if(!feel)ballRoot.add(visual);scene.add(ballRoot);if(feel)scene.add(feel.overlay);
  const shadow=enabled?null:baselineShadow(radius);if(shadow)scene.add(shadow);
  let elapsed=0,lastName=null,tick=0;
  function resizeBall(px) {
    const span=radius*2*390/px;
    camera.left=-span*844/390/2;camera.right=-camera.left;camera.top=span/2;camera.bottom=-span/2;camera.near=.1;camera.far=80;
    if(sport==='hoops'){camera.position.set(-3.8,5.3,10);camera.lookAt(.2,1.5,0);}
    else {camera.position.set(-7,4.6,8);camera.lookAt(.2,1,0);}
    camera.updateProjectionMatrix();camera.updateMatrixWorld();
  }
  resizeBall(diameter);
  function reset(name) {elapsed=0;tick=0;lastName=name;feel?.reset();net.reset();if(!enabled)visual.quaternion.identity();}
  function event(name,t,previous) {
    const crossing=time=>previous<time&&t>=time;
    if(sport==='hoops'&&crossing(.7)) {
      if(enabled)net.hit({kind:name==='swish'?'swish':'rim',speed:6,x:-1,z:.2});
      else baselineMotion.effects([{type:name==='swish'?'score':'contact',what:'rim',speed:6,team:0,side:1,tick:42,x:1.955,z:0}],{dir:[1,-1],tick:42});
      if(name==='rim')feel?.impact({speed:6,normal:{x:-1,y:0,z:0}});
    }
    if(sport==='hoops'&&name==='swish'&&crossing(1.116))feel?.impact({speed:7,ground:true,point:ballRoot.position});
    if(sport==='soccer'&&crossing(.12))feel?.impact({speed:12,normal:{x:1,y:0,z:0},ground:true,point:ballRoot.position});
    if(name==='goal'&&crossing(.62)) {net.hit?.({y:.91,z:0,speed:15});feel?.impact({speed:7,normal:{x:-1,y:0,z:0}});}
    if(name==='wide'&&crossing(.62))feel?.impact({speed:5,ground:true,point:ballRoot.position});
  }
  function update(name,t,dt) {
    const p=samplePath(name,t),h=.0001,a=samplePath(name,Math.max(0,t-h)),b=samplePath(name,t+h),den=t>h?2*h:h;
    const velocity={x:(b.x-a.x)/den,y:(b.y-a.y)/den,z:(b.z-a.z)/den};
    ballRoot.position.set(p.x,p.y,p.z);event(name,t,elapsed);elapsed=t;tick++;
    if(enabled) {feel.update(dt,{velocity,camera,grounded:p.y<=radius+.01,hard:sport==='hoops'?t<.7:t>.12&&t<.62});net.update(dt);}
    else {
      if(sport==='hoops')visual.rotation.x-=12*dt;
      else {visual.rotation.z-=velocity.x*dt/radius;visual.rotation.x+=velocity.z*dt/radius;}
      net.update(t);shadow.position.set(p.x,.014,p.z);
      if(sport==='hoops')updateHoopsBallShadow(shadow,ballRoot,{ballR:radius,hx:14,hz:7.5},key,.014);
      else {const size=1+p.y*.25;shadow.scale.setScalar(size);shadow.material.opacity=.4;}
    }
  }
  function seek(name,t) {
    reset(name);const step=1/120;let previous=0;
    while(previous+step<t-1e-10){previous+=step;update(name,previous,step);}
    update(name,t,t-previous);draw();return inspect();
  }
  function draw(){renderer.render(scene,camera);}
  function inspect() {
    const p=ballRoot.position.clone().project(camera),info=renderer.info.render;
    return {sport,enabled,elapsed,tick,ball:{x:(p.x+1)*422,y:(1-p.y)*195,diameter:radius*2*390/(camera.top-camera.bottom),world:ballRoot.position.toArray()},
      feel:feel?.metrics()||null,net:net.metrics(),calls:info.calls,triangles:info.triangles,lines:info.lines};
  }
  function dispose() {
    feel?.dispose();net.dispose?.();const geometries=new Set(),materials=new Set(),textures=new Set();
    scene.traverse(o=>{if(o.geometry)geometries.add(o.geometry);for(const m of [o.material].flat().filter(Boolean)){materials.add(m);for(const v of Object.values(m))if(v?.isTexture)textures.add(v);}});
    // feel detaches the borrowed visual, whose resources still belong to this fixture.
    visual.traverse(o=>{if(o.geometry)geometries.add(o.geometry);for(const m of [o.material].flat().filter(Boolean)){materials.add(m);if(m.map)textures.add(m.map);}});
    geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());renderer.dispose();
  }
  return {renderer,scene,camera,ballRoot,feel,net,seek,update,draw,reset,inspect,resizeBall,dispose};
}
