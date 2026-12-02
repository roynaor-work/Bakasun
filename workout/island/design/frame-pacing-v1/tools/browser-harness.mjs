import * as THREE from '../../../vendor/three.module.js';
import {createHoopsEngine,NO_INPUT} from '../source/hoops-engine.mjs';
import {createSoccer} from '../source/soccer.mjs';
import {createHoopsView} from '../source/hoops-view.mjs';
import {createSoccerView} from '../source/soccer-view.mjs';
import {createFixedLoop} from '../../../minigames/hoops-loop.mjs';
import {createCourt} from '../../../minigames/hoops-court.mjs';
import {ballTexture} from '../../../minigames/hoops-textures.mjs';
import {interpolateRenderState,smoothCamera} from '../frame-pacing.mjs';
import {SEED,CAMERA_OPTIONS,HOOPS_CAMERA_OPTIONS,hoopsSetup,soccerSetup,soccerInput,displaySchedule} from './scenarios.mjs';

const config=await (await fetch(new URL('../../../data/config.json',import.meta.url))).json();
const realNow=performance.now.bind(performance);
let virtualNow=null,activeView=null;
Object.defineProperty(performance,'now',{value:()=>virtualNow??realNow(),configurable:true});
const clone=v=>JSON.parse(JSON.stringify(v));
const xyz=v=>({x:v.x,y:v.y,z:v.z});
function physicsRecord(s,tick){return {tick,score:s.score||s.teams.map(x=>x.score),phase:s.phase,ball:{...xyz(s.ball),vx:s.ball.vx,vy:s.ball.vy,vz:s.ball.vz,owner:s.ball.owner,state:s.ball.state},controlled:s.controlled};}

async function run({game,hz=60,drop=0,smooth=false,seconds=6,drawEveryFrame=false,capture=false,keepView=false}){
  activeView?.dispose();activeView=null;virtualNow=null;
  // Replace the canvas so a disposed WebGL context is never reused.
  const canvas=document.createElement('canvas');canvas.setAttribute('aria-label','סביבת בדיקה לתנועה במשחק');document.querySelector('canvas').replaceWith(canvas);
  let randomState=SEED;Math.random=()=>{randomState=(Math.imul(randomState,1664525)+1013904223)>>>0;return randomState/4294967296;};
  let model,view,balance,previous,current,loop,ticks=0;
  if(game==='hoops'){
    const prepared=hoopsSetup(config);balance=prepared.balance;
    model=createHoopsEngine({config:balance,seed:SEED,teams:prepared.setup.teams,userTeam:0,profile:'quick',autopilot:true});
    // Same deterministic live possession starts every case. No debug placement.
    for(let i=0;i<900&&model.snapshot().phase!=='live';i++)model.step(NO_INPUT);
    model.drainEvents();previous=current=model.snapshot();ticks=current.tick;
    loop=createFixedLoop({dt:1/60,maxFrame:balance.simulation.maxFrameSeconds,maxSteps:balance.simulation.maxStepsPerFrame});
    const court=createCourt(balance.court),map=ballTexture(256),geometry=new THREE.SphereGeometry(court.ballR,24,16),material=new THREE.MeshStandardMaterial({map,roughness:.85});
    const fixtureModels={ball:new THREE.Mesh(geometry,material),venue:'original buildArena; plain test ball; no compressed venue',version:'fixture-no-wasm',dispose(){geometry.dispose();material.dispose();map.dispose();}};
    view=await createHoopsView(canvas,{...balance,view:{...balance.view,preserve:true}},{court,teams:prepared.setup.teams,quality:1,assetBase:new URL('../../../',import.meta.url),fixtureModels});
    view.resize(844,390,1);
  }else{
    const sourceBalance=soccerSetup(config);
    balance={...sourceBalance,view:{...sourceBalance.view,designScene:false}};
    model=createSoccer({config:balance,seed:SEED,stage:1,difficulty:'normal',league:true});
    view=createSoccerView({canvas,config:balance});await view.ready;
    if(view.report().assetStatus!=='ready')throw Error('Soccer assets did not become ready: '+JSON.stringify(view.report()));
    current=clone(model.getState());previous=current;
  }
  activeView=view;
  const loadMetrics=game==='hoops'?view.metrics():view.report();
  const frames=[],physics=[],events=[],skipped=[];
  let lastT=0,missing=0,smoothState=null,previousTarget=null,latest=null,doDraw=false,lastCutKey=null;
  const cameraOptions=game==='hoops'?HOOPS_CAMERA_OPTIONS:CAMERA_OPTIONS;
  const trackedId=current.controlled;
  const originalRender=view.renderer.render.bind(view.renderer),direction=new THREE.Vector3();
  let callbackDt=0,cut=false;
  // Capture the final camera passed to WebGL. Restore the view-owned camera after
  // drawing so the experiment cannot feed its lag back into the original controller.
  view.renderer.render=(scene,camera)=>{
    if(scene!==view.scene)return originalRender(scene,camera);
    const pos=camera.position.clone(),quat=camera.quaternion.clone(),fov=camera.fov;
    camera.getWorldDirection(direction);
    const target={...xyz(camera.position),tx:camera.position.x+direction.x*20,ty:camera.position.y+direction.y*20,tz:camera.position.z+direction.z*20,fov};
    const shown=smooth?(smoothState=smoothCamera(smoothState,target,callbackDt,{...cameraOptions,...(game==='hoops'?{previousTarget}:{}),cut})):target;
    previousTarget=target;
    camera.position.set(shown.x,shown.y,shown.z);camera.fov=shown.fov;camera.lookAt(shown.tx,shown.ty,shown.tz);camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
    const probe=view.pacingProbe();
    latest={...probe,camera:clone(shown),projected:{}};
    for(const [key,point] of [['ball',probe.ball],['player',probe.players.find(p=>p.id===trackedId)],['controlled',probe.players.find(p=>p.id===current.controlled)]]){
      if(point){const v=new THREE.Vector3(point.x,point.y,point.z).project(camera);latest.projected[key]={x:(v.x+1)*422,y:(1-v.y)*195,z:v.z};}
    }
    if(doDraw||drawEveryFrame)originalRender(scene,camera);
    camera.position.copy(pos);camera.quaternion.copy(quat);camera.fov=fov;camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
  };
  virtualNow=0;
  const schedule=displaySchedule(hz,drop,{seconds,burstAt:Math.min(2.5,seconds/2)});
  for(const slot of schedule){
    virtualNow=slot.t*1000;
    if(!slot.presented){
      missing++;
      const heldPlayer=latest?.players.find(p=>p.id===trackedId);
      skipped.push({slot:slot.slot,t:slot.t,dt:1/hz,presented:false,steps:0,cut:false,droppedBefore:0,physicsLostSeconds:0,player:clone(heldPlayer),ball:clone(latest.ball),camera:clone(latest.camera),projected:clone(latest.projected)});
      continue;
    }
    const elapsed=slot.t-lastT;lastT=slot.t;callbackDt=elapsed;
    let steps=0,physicsSeconds=0,physicsLostSeconds=0;
    if(game==='hoops'){
      const debtBefore=loop.alpha/60,accepted=Math.min(elapsed,balance.simulation.maxFrameSeconds);
      steps=loop.advance(elapsed,()=>{previous=current;model.step(NO_INPUT);current=model.snapshot();physics.push(physicsRecord(model.debug.state,current.tick));events.push(...model.drainEvents());});
      physicsSeconds=steps/60;
      physicsLostSeconds=Math.max(0,elapsed-accepted)+Math.max(0,debtBefore+accepted-physicsSeconds-loop.alpha/60);
    }else{
      previous=current;
      // The session and model both cap dt, as in the production baseline.
      const dt=Math.min(elapsed,balance.rules.maxUpdateSeconds),before=model.pacingClock().tick;
      model.update(dt,soccerInput(slot.t));current=clone(model.getState());
      steps=model.pacingClock().tick-before;ticks+=steps;physicsSeconds=steps*balance.match.fixedStep;
      physics.push(physicsRecord(current,ticks));events.push(...model.drainEvents());
      physicsLostSeconds=Math.max(0,elapsed-dt);
    }
    const cutKey=[current.phase,current.half,current.quarter,current.attackDir].join('/');cut=lastCutKey!==null&&cutKey!==lastCutKey;lastCutKey=cutKey;
    doDraw=capture&&slot.slot===schedule.length;
    const cpuStart=realNow();
    if(game==='hoops'){
      const drawState=smooth?interpolateRenderState(previous,current,loop.alpha,{maxPlayerDistance:1.5,maxBallDistance:3}):null;
      // Body and held-ball presentation retain the original interpolation. Only
      // cameraFor receives the same interpolated positions instead of cur.
      view.render(previous,current,loop.alpha,elapsed,smooth?{state:drawState}:null);
    }else view.render(model.renderState(),Math.min(elapsed,balance.rules.maxUpdateSeconds),elapsed*1000);
    if(!latest)throw Error('No final camera sample');
    const player=latest.players.find(p=>p.id===trackedId);
    if(!player)throw Error('Tracked player missing: '+trackedId);
    frames.push({slot:slot.slot,t:slot.t,dt:elapsed,steps,alpha:game==='hoops'?loop.alpha:Math.max(0,Math.min(1,model.pacingClock().accumulator/balance.match.fixedStep)),cut,droppedBefore:missing,physicsLostSeconds,player:clone(player),players:latest.players,ball:latest.ball,camera:latest.camera,projected:latest.projected,physicsTick:game==='hoops'?current.tick:ticks,controlled:current.controlled,phase:current.phase,ballOwner:current.ball.owner,viewCpuMs:realNow()-cpuStart});
    missing=0;
    // Yield without letting real RAF determine the controlled timestamp sequence.
    if(slot.slot%120===0)await new Promise(resolve=>setTimeout(resolve,0));
  }
  virtualNow=null;
  const result={game,hz,drop,smooth,seconds,seed:SEED,cameraOptions,loadMetrics,finalMetrics:game==='hoops'?view.metrics():view.metrics(),frames,skipped,physics,events};
  if(!keepView){view.dispose();activeView=null;}
  return result;
}
window.pacing={run,config:{seed:SEED,cameraOptions:CAMERA_OPTIONS},ready:true};
