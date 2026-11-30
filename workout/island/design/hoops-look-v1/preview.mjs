/** CC0-1.0. Game-distance appearance proof on the current v2 basketball body. */
import * as T from '../../vendor/three.module.js';
import {clone} from '../../vendor/SkeletonUtils.js';
import {createAthleteV22Instance} from '../../minigames/athlete-body-v22.mjs';
import {cullBodyGeometry} from '../../minigames/hoops-look-v249.mjs';
import {hoopsV11Clip} from '../athlete-body-v2/runtime/motion.mjs';
import {loadLookTextures,applyLook,HAIRSTYLES,TEAMS} from './tools/appearance.mjs';
import {loadPreviewBody} from './tools/load-base.mjs';
import {loadVenueTextures,createCourt,createCrowd,createBasket,createScoreboard,createLiveScoreboard} from './tools/venue.mjs';

const params=new URLSearchParams(location.search),format=params.get('format')==='png'?'png':'webp';
const canvas=document.getElementById('stage'),status=document.getElementById('status');
document.getElementById('format').textContent=format==='png'?'PNG':'WebP';
document.getElementById('format').onclick=()=>{params.set('format',format==='png'?'webp':'png');location.search=params.toString();};
const renderer=new T.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true,powerPreference:'low-power'});
renderer.setPixelRatio(1);renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.NoToneMapping;
const scene=new T.Scene();scene.background=new T.Color('#152033');
const camera=new T.OrthographicCamera();camera.near=.1;camera.far=100;
scene.add(new T.HemisphereLight(0xf5f8ff,0x727c8b,2.1));
const key=new T.DirectionalLight(0xfff4e4,2);key.position.set(-2,12,10);scene.add(key);
const fill=new T.DirectionalLight(0xcfe6ff,.8);fill.position.set(6,6,-8);scene.add(fill);

const players=[],resources=[];let court,scoreboard,view='light-front';
const vector=new T.Vector3();

function projectedBox(inst) {
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
  inst.root.updateMatrixWorld(true);
  for(const mesh of inst.meshes.full) {
    if(mesh.visible===false)continue;
    const p=mesh.geometry.attributes.position;
    for(let i=0;i<p.count;i++) {
      mesh.getVertexPosition(i,vector);vector.applyMatrix4(mesh.matrixWorld).project(camera);
      const x=(vector.x+1)*innerWidth/2,y=(1-vector.y)*innerHeight/2;
      left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
    }
  }
  return {x:+left.toFixed(2),y:+top.toFixed(2),width:+(right-left).toFixed(2),height:+(bottom-top).toFixed(2)};
}

function render() { renderer.render(scene,camera); }
function resize() {
  renderer.setSize(innerWidth,innerHeight,false);
  const span=9.65,aspect=innerWidth/innerHeight;
  camera.left=-span*aspect/2;camera.right=span*aspect/2;camera.top=span/2;camera.bottom=-span/2;
  camera.position.set(6.1,14.8,25);camera.lookAt(6.1,1.8,0);camera.updateProjectionMatrix();camera.updateMatrixWorld(true);render();
}
function setView(id) {
  if(['light-front','light-back','dark-front','dark-back'].includes(id)===false)throw Error('Unknown view');
  view=id;const [style,facing]=id.split('-');court.setStyle(style);
  for(const p of players)p.instance.root.rotation.y=facing==='back'?Math.PI:0;
  document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===id)));
  params.set('view',id);history.replaceState(null,'','?'+params);render();
}

try {
  const [body,lookTextures,venueTextures,motion]=await Promise.all([
    loadPreviewBody(),loadLookTextures(T,{format}),loadVenueTextures(T,{format}),
    fetch(new URL('./tools/idle-pose.json',import.meta.url)).then(r=>{if(r.ok===false)throw Error('Motion '+r.status);return r.json();}),
  ]);
  resources.push(lookTextures,venueTextures);
  const culls={};
  for(const [id,b] of Object.entries(body.bodies))b.scene.traverse(o=>{if(o.isSkinnedMesh)culls[id]=cullBodyGeometry(T,o);});
  const maps=venueTextures.maps;
  court=createCourt(T,maps);scene.add(court.group);
  const apron=new T.Mesh(new T.PlaneGeometry(44,30).rotateX(-Math.PI/2),new T.MeshStandardMaterial({color:0x1f3049,roughness:1}));
  apron.position.y=-.012;scene.add(apron);
  for(let row=0;row<5;row++) {
    const tier=new T.Mesh(new T.BoxGeometry(39,.22,.72),new T.MeshStandardMaterial({color:row%2?0x26364d:0x2f4058,roughness:1}));
    tier.position.set(0,row*.36-.1,-8.75-row*.72);scene.add(tier);
  }
  const crowd=createCrowd(T,maps);scene.add(crowd);
  const basket=createBasket(T,maps);scene.add(basket.group);resources.push(basket);
  scoreboard=createScoreboard(T,maps);scene.add(scoreboard);
  const numbers=[7,12,23,41,5,18,32,60];
  for(let i=0;i<9;i++) {
    const official=i===8,team=official?'referee':i%2===0?'home':'away';
    const bodyId=['guard','wing','center'][i%3],hair=i%8,skin=i%8;
    const instance=createAthleteV22Instance(T,body,{bodyId,cloneRig:clone,style:'basketball',
      height:official?1.86:[1.88,1.98,2.08][i%3],appearance:{skin:skin%6,hairStyle:HAIRSTYLES[hair]},kit:TEAMS[team]});
    const ctl=applyLook(T,instance,lookTextures,{team,number:official?-1:numbers[i],skin,hair,shoe:i%3,
      shape:{guard:[.97,.98],wing:[1.045,1.035],center:[1.12,1.09]}[bodyId]});
    // Existing CC0 defensive stance, frozen at a repeatable time. No new motion or skeleton.
    const clip=hoopsV11Clip(T,motion.clip),mixer=new T.AnimationMixer(instance.root);
    const action=mixer.clipAction(clip);action.play();action.time=.17+i*.045;mixer.update(0);
    instance.root.position.x=official?-1.2:1.2+(i%4)*3.4;
    instance.root.position.z=official?2.8:i<4?-.9:2.7;
    scene.add(instance.root);players.push({instance,ctl,mixer,action,bodyId,team,skin,hair,shoe:i%3,number:numbers[i]??null});
  }
  const live=createLiveScoreboard(T,maps.scoreboard);resources.push(live);
  // Show the texture as authored. The live controller is exercised by browser verification.
  resize();setView(params.get('view')||'light-front');
  await renderer.compileAsync(scene,camera);render();
  status.textContent='';
  window.hoopsLook={ready:true,renderer,scene,camera,players,court,scoreboard,live,culls,format,setView,render,
    metrics(){return {view,viewport:[innerWidth,innerHeight],format,
      players:players.map(p=>({team:p.team,number:p.number,skin:p.skin,hair:HAIRSTYLES[p.hair],shoe:p.shoe,body:p.bodyId,...projectedBox(p.instance)})),
      renderer:renderer.info.render,programs:renderer.info.programs.length,crowdCount:crowd.count};},
    setNumber(index,value){players[index].ctl.set({number:value});render();},
    dispose(){players.forEach(p=>{p.ctl.dispose();p.instance.dispose();});resources.forEach(r=>r.dispose());renderer.dispose();},
  };
  document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>setView(b.dataset.view));
  addEventListener('resize',resize);
} catch(error) {status.textContent='טעינת התצוגה נכשלה\n'+error.message;console.error(error);window.hoopsLookError=error.message;}
