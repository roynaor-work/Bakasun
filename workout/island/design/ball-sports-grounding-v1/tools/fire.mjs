import * as T from '../../../vendor/three.module.js';
import {GLTFLoader} from '../../../vendor/GLTFLoader.js';
import {createInteriorRescue, rescueAssetRoot} from '../../../minigames/fire-levels-rescue.mjs?v=island-v2-20261107-39';
import {createRescuePlayback} from '../../../minigames/fire-levels-rescue-scene.mjs?v=island-v2-20261107-39';
import {createPoseProbe} from './pose-probe.mjs?v=island-v2-20261107-39';
import {graphics, surface} from './games.mjs?v=island-v2-20261107-39';
import {groundingMetrics} from './metrics.mjs?v=island-v2-20261107-39';
import {createGroundLift} from './support.mjs?v=island-v2-20261107-39';
import {gaitEnabled} from '../../../minigames/gait-v2.mjs?v=island-v2-20261107-39';

const dt=1/60;
export async function startFire(){
  const canvas=surface(), renderer=new T.WebGLRenderer({canvas,antialias:true});
  renderer.setPixelRatio(1);renderer.setSize(innerWidth,innerHeight);
  const stage=new T.Scene();stage.background=new T.Color('#718086');
  stage.add(new T.HemisphereLight('#ffffff','#645347',2.8));
  const sun=new T.DirectionalLight('#ffffff',2);sun.position.set(-2,5,4);stage.add(sun);
  const camera=new T.PerspectiveCamera(44,innerWidth/innerHeight,.02,40);
  const box=(parent,w,h,d,color,x,y,z)=>{
    const m=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshStandardMaterial({color}));
    m.position.set(x,y,z);parent.add(m);return m;
  };
  box(stage,15,.1,15,'#aeb6ab',0,-.05,0);
  const url=p=>new URL('../../../'+p,import.meta.url).href;
  const loader=new GLTFLoader();
  const [firefighter,motion,girl,catalog]=await Promise.all([
    loader.loadAsync(url(rescueAssetRoot+'firefighter.glb')),
    loader.loadAsync(url(rescueAssetRoot+'fire-rescue-actions.glb')),
    loader.loadAsync(url('assets/fire-v24/friends/girl.glb')),
    fetch(url(rescueAssetRoot+'catalog.json')).then(r=>r.json()),
  ]);
  const crew=new T.Group(),kid=girl.scene;
  stage.add(crew,kid);crew.add(firefighter.scene);
  firefighter.scene.getObjectByName('Character').scale.setScalar(1);
  firefighter.scene.traverse(node=>{
    if(node.isSkinnedMesh&&['hose','extinguisher'].includes(node.userData.category))node.visible=false;
  });
  const probe=createPoseProbe(T,firefighter.scene,{actor:crew});
  if(!probe?.soles)throw Error('Unsupported rescue skeleton');
  const childProbe=createPoseProbe(T,kid);
  const playback=createRescuePlayback(crew,firefighter.scene,motion.animations,catalog,box);
  const walk=girl.animations.find(c=>c.name==='walk_out')?.clone();
  if(walk)walk.tracks=walk.tracks.filter(track=>!/^Root\.position/.test(track.name));
  const childMixer=new T.AnimationMixer(kid);
  const bind=[];
  kid.traverse(node=>{if(node.isBone)bind.push([node,node.position.clone(),node.quaternion.clone()]);});
  const resetChild=()=>{childMixer.stopAllAction();for(const [node,p,q] of bind){node.position.copy(p);node.quaternion.copy(q);}};
  const groundLift=childProbe?.soles&&gaitEnabled()?createGroundLift({floor:0,maxDrop:.34,maxLift:.15,
    responseRate:36,maxSpeed:3.5,preventDeepPenetration:false,pelvisStep:.082}):null;
  const friend={root:kid,mixer:childMixer,mode:'waiting'};
  let current;
  function reset(seed){
    playback.update(null);
    resetChild();groundLift?.reset();friend.mode='waiting';
    const yaw=Math.PI/2*(seed%4);
    const pos=[0,0,0],exit=[Math.sin(yaw)*3,0,Math.cos(yaw)*3];
    kid.position.fromArray(pos);kid.rotation.set(0,yaw,0);kid.visible=true;
    const room={friend:{id:'girl',state:'waiting'},spots:[]};
    current={room,state:{pos,exit},rescue:createInteriorRescue(),yaw,done:0};
  }
  function draw(actor){
    const p=(actor==='girl'?kid:crew).position;
    camera.position.set(p.x+2.8,p.y+1.5,p.z+2.8);
    camera.lookAt(p.x,.72,p.z);renderer.render(stage,camera);
  }
  function advance(frame,spatial){
    const {room,state,rescue}=current;
    if(!current.done){
      const next=rescue.available(room);
      const finished=rescue.update(room,dt,next?.id);
      const pose=rescue.pose(room);
      playback.update(pose,state,friend);
      if(finished){
        // The normal girl sequence goes straight to "out". Replay team
        // evacuation as a second, independent pose with reset bind bones.
        current.done=frame;
        resetChild();
        if(walk)childMixer.clipAction(walk).reset().setEffectiveTimeScale(1.6).play();
      }
      current.action=pose?.id || 'idle';
    }
    if(current.done&&walk) {
      childMixer.update(dt);
      const t=Math.min(1,(frame-current.done)*dt/1.1);
      kid.position.fromArray(state.pos).lerp(new T.Vector3().fromArray(state.exit),t*t*(3-2*t));
      kid.rotation.set(0,current.yaw,0);kid.visible=t<.98;
      if(groundLift){
        const sole=Math.min(...childProbe.soles());
        kid.position.y+=groundLift.solve(sole,dt,kid.visible,childProbe.pelvis.matrixWorld.elements[13]);
      }
    }
    if(spatial)draw(spatial);
    const s=probe.sample();
    const child=childProbe?.sample();
    const row={...s,id:'firefighter',role:'firefighter',state:current.action,frame,x:crew.position.x,z:crew.position.z,
      eligible:current.action==='carry-arms'&&!current.done};
    return [row,child && {...child,id:'girl',role:'girl',state:current.done?'walk_out':'carried',
      frame,x:kid.position.x,z:kid.position.z,eligible:Boolean(walk&&current.done&&kid.visible&&frame>current.done+6)}].filter(Boolean);
  }
  let replayFrame=0;
  return {
    metadata:()=>({...graphics(renderer),fixture:'authored carry, then separate team walk; simplified room',
      seedUse:'four facings of the original deterministic rescue',girlProbe:Boolean(childProbe?.soles)}),
    sweep(seed,seconds){
      reset(seed);
      const tracks=new Map(),trace=[];
      for(let frame=1;frame<=Math.round(seconds/dt);frame++){
        for(const row of advance(frame,false)){
          if(!tracks.has(row.id))tracks.set(row.id,[]);
          tracks.get(row.id).push(row);
        }
        if(frame%30===0)trace.push([current.action,current.done]);
      }
      return {grounding:groundingMetrics(tracks),signature:JSON.stringify(trace),live:seconds};
    },
    captureIncident(seed,actor,first,index){
      if(index===1){reset(seed);replayFrame=0;}
      let rows;
      while(replayFrame<first+index-1){const f=++replayFrame;rows=advance(f,f===first+index-1?actor:null);}
      return rows.find(row=>row.id===actor);
    },
  };
}
