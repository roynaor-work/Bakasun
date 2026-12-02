/** Wire check for frame pacing v1 and camera director v1 (02/12/2026). The REAL runtime views (minigames/hoops-view.mjs,
 * minigames/soccer-view.mjs) and engines, driven on a controlled timestamp schedule (the method of design/frame-pacing-v1/tools/
 * browser-harness.mjs): same seed, same input, same callback schedule in every arm. The flags come from this page's URL, so an arm
 * is one page load (`?smoothFrames=1`, `?cameraDirector=1`, both or none). The final camera is read where three.js draws it
 * (renderer.render of the game scene); nothing here changes it. Physics: a FNV-1a digest of the full engine state after every engine
 * step (basketball) or every update call (soccer), plus the score and ball trajectory. Run by wire-camera.py. */
import {createHoopsEngine,NO_INPUT} from '../../minigames/hoops-engine.mjs';
import {createSoccer} from '../../minigames/soccer.mjs';
import {createHoopsView} from '../../minigames/hoops-view.mjs';
import {createSoccerView} from '../../minigames/soccer-view.mjs';
import {createFixedLoop} from '../../minigames/hoops-loop.mjs';
import {createCourt} from '../../minigames/hoops-court.mjs';
import {initialHoops,matchTeams} from '../../minigames/hoops-franchise.mjs';
import {applySoccerFull} from '../../minigames/soccer-full.mjs';
import {expandSoccerConfig} from '../../minigames/soccer-squad.mjs';
import {applySoccerPitchV23,applySoccerControlV23} from '../../minigames/soccer-v23.mjs';
import {applySoccerV249View} from '../../minigames/soccer-r249.mjs';
import {applySoccerV250View} from '../../minigames/soccer-r250.mjs';
import {applyReadablePlayersSoccer} from '../../minigames/readable-players.mjs';
import {withSoccerV7Kits} from '../../minigames/soccer-v7.mjs';

const SEED=4242;
const config=await (await fetch(new URL('../../data/config.json',import.meta.url))).json();
const realNow=performance.now.bind(performance);let virtualNow=null;
Object.defineProperty(performance,'now',{value:()=>virtualNow??realNow(),configurable:true});
const clone=v=>JSON.parse(JSON.stringify(v));
function fnv(h,text){for(let i=0;i<text.length;i++){h^=text.charCodeAt(i);h=Math.imul(h,16777619)>>>0;}return h;}
const hex=h=>h.toString(16).padStart(8,'0');
function soccerInput(t){const turn=Math.floor(t/1.2)%4;return {moveX:turn===2?-.65:1,moveZ:[.2,.65,-.4,-.6][turn],sprintHeld:t%4<1.7,kickHeld:t%3.2<.4,passPressed:t%2.3<.08};}
function schedule(hz,drop,seconds,burstAt){return Array.from({length:Math.round(seconds*hz)},(_,i)=>({slot:i+1,t:(i+1)/hz,presented:!(i>=Math.round(burstAt*hz)&&i<Math.round(burstAt*hz)+drop)}));}
function soccerBalance(){
  const b=applyReadablePlayersSoccer(applySoccerV250View(applySoccerV249View(applySoccerControlV23(applySoccerPitchV23(expandSoccerConfig(applySoccerFull(config.minigames.soccer)))))));
  const rivals=b.opponents.teams||b.opponents;return withSoccerV7Kits({...b,opponent:rivals[0]});
}

let view=null,game=null,canvas=null,balance=null,court=null,hoopsSetup=null;
async function open(which){
  game=which;canvas=document.querySelector('canvas');
  if(which==='hoops'){
    balance=config.minigames.streetSlam;hoopsSetup=matchTeams(balance,initialHoops(balance),{stage:1});court=createCourt(balance.court);
    view=await createHoopsView(canvas,{...balance,view:{...balance.view,preserve:true}},{court,teams:hoopsSetup.teams,quality:1,assetBase:new URL('../../',import.meta.url)});
    view.resize(844,390,1);
  }else{
    const b=soccerBalance();balance={...b,view:{...b.view,designScene:false,preserveDrawingBuffer:true}};
    view=createSoccerView({canvas,config:balance});await view.ready;
  }
  return {pacing:view.pacing||null,director:view.director||null};
}

/** One scripted run on the open view. shots = slots whose frame is really drawn and returned as a JPEG. */
async function run({hz=60,drop=0,seconds=8,warm=2,shots=[],keepFrames=false}){
  virtualNow=null;
  let rs=SEED;Math.random=()=>{rs=(Math.imul(rs,1664525)+1013904223)>>>0;return rs/4294967296;};
  let model,prev,cur,loop,stepHash=0x811c9dc5,steps=0;const physics=[],events=[];
  if(game==='hoops'){
    model=createHoopsEngine({config:balance,seed:SEED,teams:hoopsSetup.teams,userTeam:0,profile:'quick',autopilot:true});
    for(let i=0;i<900&&model.snapshot().phase!=='live';i++)model.step(NO_INPUT);
    model.drainEvents();prev=cur=model.snapshot();
    loop=createFixedLoop({dt:1/60,maxFrame:balance.simulation.maxFrameSeconds,maxSteps:balance.simulation.maxStepsPerFrame});
    view.snapCamera?.();
  }else{
    model=createSoccer({config:balance,seed:SEED,stage:1,difficulty:'normal',league:true});cur=model.getState();
  }
  view.resize?.(844,390,1); // also resets the pacing filter: every run starts from the same camera state in every arm
  const renderer=view.renderer,original=renderer.render.bind(renderer),scene=view.scene;
  const frames=[],images=[];let latest=null,draw=false,camHash=0x811c9dc5;
  renderer.render=(sc,camera)=>{
    if(sc!==scene)return original(sc,camera);
    camera.updateMatrixWorld();const e=camera.matrixWorld.elements;
    latest={x:camera.position.x,y:camera.position.y,z:camera.position.z,tx:camera.position.x-e[8]*20,ty:camera.position.y-e[9]*20,tz:camera.position.z-e[10]*20,fov:camera.fov,qx:camera.quaternion.x,qy:camera.quaternion.y,qz:camera.quaternion.z,qw:camera.quaternion.w};
    if(draw)original(sc,camera);
  };
  const plan=schedule(hz,drop,seconds,Math.min(2.5,seconds/2));let lastT=0,missing=0;
  virtualNow=0;
  try{
    for(const slot of plan){
      virtualNow=slot.t*1000;
      if(!slot.presented){missing++;continue;}
      const elapsed=slot.t-lastT;lastT=slot.t;let n=0;
      if(game==='hoops'){
        n=loop.advance(elapsed,()=>{prev=cur;model.step(NO_INPUT);cur=model.snapshot();steps++;stepHash=fnv(stepHash,JSON.stringify(model.debug.state));const s=model.debug.state;physics.push([cur.tick,s.score?.join?.(',')??String(cur.score),s.ball.x,s.ball.y,s.ball.z,s.ball.owner??null,s.ball.state]);events.push(...model.drainEvents());});
      }else{
        const dt=Math.min(elapsed,balance.rules.maxUpdateSeconds);
        model.update(dt,soccerInput(slot.t));const s=model.getState();steps++;stepHash=fnv(stepHash,JSON.stringify(s));physics.push([slot.slot,s.teams?s.teams.map(x=>x.score).join(','):String(s.score),s.ball.x,s.ball.y,s.ball.z,s.ball.owner??null,s.ball.state??null]);events.push(...model.drainEvents());
      }
      draw=shots.includes(slot.slot);latest=null;
      if(game==='hoops')view.render(prev,cur,loop.alpha,elapsed);
      else view.render(model.renderState(),Math.min(elapsed,balance.rules.maxUpdateSeconds),elapsed*1000);
      if(!latest)throw Error('no camera sample at slot '+slot.slot);
      if(draw){images.push({slot:slot.slot,t:slot.t,jpeg:canvas.toDataURL('image/jpeg',.82)});draw=false;}
      // the drawn player roots (bodies are camera independent; recorded to prove the flags never move them)
      const bodies=game==='hoops'?[...view.avatars.values()].filter(a=>a.root.visible).map(a=>[a.card.id,a.root.position.x,a.root.position.y,a.root.position.z]):view.characters.map((c,i)=>c?.pivot?[i,c.pivot.position.x,c.pivot.position.z]:null);
      const st=game==='hoops'?cur:model.getState(),controlled=game==='hoops'?st.players.find(p=>p.controlled||p.id===st.controlled):st.players[st.controlled];
      camHash=fnv(camHash,JSON.stringify(latest));
      frames.push({slot:slot.slot,t:slot.t,dt:elapsed,steps:game==='hoops'?n:1,droppedBefore:missing,physicsLostSeconds:0,cut:false,camera:latest,ball:{x:st.ball.x,y:st.ball.y,z:st.ball.z},player:controlled?{x:controlled.x,y:controlled.y||0,z:controlled.z}:{x:0,y:0,z:0},bodies:JSON.stringify(bodies),phase:st.phase});
      missing=0;
      if(slot.slot%120===0)await new Promise(r=>setTimeout(r,0));
    }
  }finally{renderer.render=original;virtualNow=null;}
  const bodyHash=hex(frames.reduce((h,f)=>fnv(h,f.bodies),0x811c9dc5));
  const physicsHash=hex(fnv(0x811c9dc5,JSON.stringify(physics))),eventsHash=hex(fnv(0x811c9dc5,JSON.stringify(events)));
  const score=physics.at(-1)?.[1]??null;
  const out={game,hz,drop,seconds,warm,callbacks:frames.length,steps,stepHash:hex(stepHash),physicsHash,eventsHash,eventCount:events.length,score,cameraHash:hex(camHash),bodyHash,
    frames:frames.map(({bodies,...f})=>f),images,pacing:view.pacing||null,director:view.director||null};
  if(!keepFrames)out.frames=out.frames.filter(f=>f.t>=warm);
  return out;
}
window.wire={open,run,ready:true};
