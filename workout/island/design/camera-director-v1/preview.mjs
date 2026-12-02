import {soccerProfile} from './profiles.mjs';
import * as T from '../../vendor/three.module.js';
import {createReviewScene} from './scene.mjs';
import {decodeGame,frameAt} from './recordings.mjs';
import {createCameraDirector} from './director.mjs';
import {createExistingCamera} from './existing-camera.mjs';
import {createDirectorReplay} from './replay.mjs';
import {project} from './geometry.mjs';
const $=s=>document.querySelector(s),reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const json=async p=>{const r=await fetch(new URL(p,import.meta.url));if(!r.ok)throw Error(`Local file ${r.status}`);return p.endsWith('.gz')?JSON.parse(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).text()):r.json();};
try{
 const [index,response,config,feel,measurements,review]=await Promise.all([json('verification/recordings.json.gz'),fetch(new URL('verification/recordings.bin.gz',import.meta.url)),json('../../data/config.json'),json('../feel/hoops.json'),json('verification/measurements.json'),createReviewScene()]);
 if(!response.ok)throw Error('Recording file');
 const bytes=new Uint8Array(await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
 const canvas=$('#view'),renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,preserveDrawingBuffer:true});renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;
 const cameras=[new T.PerspectiveCamera(),new T.PerspectiveCamera()];
 let sport='hoops',layout='landscape',aspect=844/390,gameIndex=0,game,tick=12,ei=0,director,existing,replay,frame,poses,playing=!reduced,pendingScore=null,lastReplayAngle='live',accumulator=0,last=0;
 function controls(){
  document.querySelectorAll('[data-sport]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.sport===sport)));
  document.querySelectorAll('[data-layout]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.layout===layout)));
  $('#play').textContent=playing?'Ⅱ':'▷';$('#play').setAttribute('aria-label',playing?'השהיה':'ניגון');
 }
 function loadGame(){
  game=decodeGame(index,bytes,gameIndex);$('#time').max=String(game.ticks/60);$('#seed').textContent=String(game.seed);
  const group=measurements.groups.find(g=>g.sport===sport&&g.layout===layout);
  $('#framing').textContent=group?`${group.before.offBallPct.toFixed(2)}% / ${group.after.offBallPct.toFixed(2)}%`:'—';
  director=createCameraDirector({sport,aspect,reducedMotion:reduced});existing=createExistingCamera(sport,sport==='hoops'?config.minigames.streetSlam:soccerProfile(config.minigames.soccer),aspect,feel);replay=createDirectorReplay({aspect,reducedMotion:reduced});tick=12;ei=0;poses=null;pendingScore=null;
 }
 function advance(){
  const live=frameAt(game,tick/60);
  if(replay.active){const out=replay.update(1/60,live,director.current);frame=out.frame;lastReplayAngle=out.angle;poses=[existing.update(frame),out.camera];$('#mode').textContent=out.angle==='A'?'חזרה · זווית א':out.angle==='B'?'חזרה · זווית ב':'מעבר רך';return;}
  const events=[];while(ei<game.events.length&&game.events[ei].tick<=tick)events.push(game.events[ei++]);
  const cam=director.update(live);poses=[existing.update(live,1/60,events),cam];frame=live;replay.record(live);
  const score=events.find(e=>e.type==='score'||e.type==='goal');if(score)pendingScore=score;if(pendingScore&&live.dead){replay.start(live,cam,{id:`${game.seed}:${pendingScore.tick}`,kind:sport==='hoops'?'score':'goal',playerId:pendingScore.playerId??pendingScore.player});pendingScore=null;}if(pendingScore&&tick-pendingScore.tick>60)pendingScore=null;
  lastReplayAngle='live';$('#mode').textContent='תנועה חיה';tick=Math.min(tick+1,game.ticks);
  if(tick>=game.ticks)playing=false;
 }
 function seek(seconds){loadGame();const end=Math.min(game.ticks,Math.max(12,Math.round(seconds*60)));for(;tick<end;){if(replay.active)replay.reset();advance();}if(replay.active)replay.reset();advance();draw();}
 function updateCamera(camera,p){camera.aspect=aspect;camera.fov=p.fov;camera.near=p.near||.1;camera.far=p.far||500;camera.position.set(p.position.x,p.position.y,p.position.z);camera.lookAt(p.target.x,p.target.y,p.target.z);camera.updateProjectionMatrix();camera.updateMatrixWorld();}
 function draw(){
  if(!poses)return;review.update(frame);const rect=canvas.getBoundingClientRect(),w=Math.round(rect.width),h=Math.round(rect.height);if(canvas.width!==Math.round(w*renderer.getPixelRatio())||canvas.height!==Math.round(h*renderer.getPixelRatio()))renderer.setSize(w,h,false);
  renderer.setScissorTest(true);
  for(let i=0;i<2;i++){updateCamera(cameras[i],poses[i]);const x=Math.round(i*w/2),width=Math.round((i+1)*w/2)-x;renderer.setViewport(x,0,width,h);renderer.setScissor(x,0,width,h);renderer.render(review.scene,cameras[i]);}
  renderer.setScissorTest(false);$('#time').value=String(frame.time);$('#clock').textContent=`${String(Math.floor(frame.time/60)).padStart(2,'0')}:${String(Math.floor(frame.time%60)).padStart(2,'0')}`;controls();
 }
 function populate(){const select=$('#match');select.replaceChildren();index.games.forEach((g,i)=>{if(g.sport!==sport)return;const option=document.createElement('option');option.value=String(i);option.textContent=String(i%50+1).padStart(2,'0');select.append(option);});select.value=String(gameIndex);}
 function setSport(value){sport=value;gameIndex=index.games.findIndex(g=>g.sport===sport);populate();loadGame();seek(5);controls();}
 function setLayout(value){layout=value;aspect=layout==='portrait'?390/844:844/390;$('.stage').dataset.layout=layout;const t=frame?.time||5;loadGame();seek(t);}
 document.querySelectorAll('[data-sport]').forEach(b=>b.addEventListener('click',()=>setSport(b.dataset.sport)));
 document.querySelectorAll('[data-layout]').forEach(b=>b.addEventListener('click',()=>setLayout(b.dataset.layout)));
 $('#match').addEventListener('change',()=>{gameIndex=Number($('#match').value);loadGame();seek(5);});
 $('#play').addEventListener('click',()=>{playing=!playing;controls();});$('#restart').addEventListener('click',()=>seek(.2));$('#time').addEventListener('input',()=>{playing=false;seek(Number($('#time').value));});
 $('#replay').addEventListener('click',()=>{const list=game.events.filter(e=>['score','goal'].includes(e.type)&&e.tick>180),score=list.find(e=>e.tick>tick+30)||list[0];if(score){seek(Math.max(.2,score.tick/60-2));playing=true;controls();}});
 window.addEventListener('resize',draw);document.addEventListener('visibilitychange',()=>{last=0;accumulator=0;});
 populate();loadGame();seek(5);controls();$('#status').textContent='100 משחקים מקומיים נטענו · ללא חיבור למשחק המפורסם';
 window.__cameraLab={setSport,setLayout,seek,pause(){playing=false;controls();},advanceToReplay(seconds){playing=false;for(let n=0;n<480;n++){if(replay.active&&replay.seconds>=seconds){draw();return true;}advance();}draw();return false;},step(n=1){playing=false;for(let i=0;i<n;i++)advance();draw();},state(){return {sport,layout,tick,gameIndex,replaying:replay.active,replayAngle:lastReplayAngle,replaySeconds:replay.seconds,frame:structuredClone(frame),poses:structuredClone(poses),projections:poses.map(p=>({ball:project(frame.ball,p),active:project({...frame.active,y:1.25},p)})),sameFrame:true,canvas:{width:canvas.width,height:canvas.height},playing};},ready:true};
 function animate(now){if(last&&playing&&!document.hidden){accumulator+=Math.min(.1,(now-last)/1000);while(accumulator>=1/60){advance();accumulator-=1/60;}}last=now;draw();requestAnimationFrame(animate);}requestAnimationFrame(animate);
}catch(error){$('#status').textContent=`לא ניתן לטעון תצוגה מקומית: ${error.message}`;console.error(error);}
