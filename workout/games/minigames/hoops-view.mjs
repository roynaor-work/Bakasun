import {gaitEnabled} from './gait-v2.mjs?v=island-v2-20261107-43';
/** Island Pro Basketball — 3D presentation. Reads interpolated engine snapshots and events;
 * it never decides points, possession or time. Broadcast side camera in landscape, a closer
 * half-court camera in portrait. Instant replay plays back recorded snapshots only. */
import * as THREE from '../vendor/three.module.js';
import {readHoopsPolish} from './hoops-polish-flags.mjs';
import {LEAK_FIX,loseContext} from './leak-fix.mjs';
import {createHoopsBasketMotion,createHoopsBallHandoff,updateHoopsBallShadow} from './hoops-polish-view.mjs';
import {buildArena,drawDisplays} from './hoops-arena.mjs?v=island-v2-20261107-43';
import {loadPlayerAssets,createAvatar} from './hoops-players.mjs?v=island-v2-20261107-43';
import {hoopsNumbersTexture} from './hoops-athlete.mjs';
import {dribbleHeight} from './hoops-players-v1.mjs';
import {replaceArenaAssets} from './hoops-models.mjs';
import {createHoopsVfx,smootherstep} from './hoops-vfx.mjs';
import {loadHoopsFeel,createHoopsFeel,sampleHoopsReplayScale} from './hoops-feel.mjs';
import {createInterpPool,approach,smoothstep} from './hoops-perf.mjs?v=island-v2-20261107-43';
import {createFloorReflection,REFLECTION_LAYER} from './hoops-reflection.mjs';
import {v4ArenaEnabled} from './hoops-v4.mjs';
import {v5Enabled} from './hoops-v5.mjs';
import {v8ArenaEnabled,passFlightSpeed} from './hoops-v8-motion.mjs';
import {stopClipsEnabled,stopClipsMode,STOP} from './hoops-stop-clips.mjs';
import {broadcastReplayCamera,hoopsV250Flags,FEET} from './hoops-v250.mjs';
import {readablePlayersEnabled,readableOutlinePlan,createPlayerOutlines} from './readable-players.mjs';
import {showEnabled,SHOW,replayTriggers,contactFrame,cutTimeline,segmentAt,skipWall,baselineCamera,chaseCamera,backBlend,crowdReaction,castCelebration} from './hoops-show.mjs';
import {hoopsCrowd3dMode,hoopsV241Flags,hoopsRefereeEnabled} from './hoops-v241.mjs?v=island-v2-20261107-43';
import {hoopsLookEnabled,HOOPS_LOOK_CROWD_TINT} from './hoops-look-v249.mjs?v=island-v2-20261107-43';
import {kitsV1Enabled,kitsV1Outfit} from './kits-v1.mjs';
import {kitsV2Enabled,kitsRoute as kitsRouteFor,matchKits} from './kits-v2.mjs?v=island-v2-20261107-43';
import {smoothFramesEnabled,createCameraPacer,hoopsCameraState,pacingCutKey} from './frame-pacing-wire.mjs';
import {cameraDirectorEnabled,createDirectorCamera} from './camera-director-wire.mjs';
import {renderQualityFlag,sportsAntialias,wireSportsRenderQuality,hoopsSurfaces} from './render-quality-wire.mjs';
import {motionBlendEnabled} from './motion-blend-runtime.mjs';

function releaseScene(scene){
 const geometries=new Set(),materials=new Set(),textures=new Set(),skeletons=new Set();
 scene?.traverse(o=>{if(o.geometry)geometries.add(o.geometry);if(o.skeleton)skeletons.add(o.skeleton);for(const m of (o.material?Array.isArray(o.material)?o.material:[o.material]:[])){materials.add(m);for(const x of Object.values(m))if(x?.isTexture)textures.add(x);}});
 for(const x of skeletons)x.dispose();for(const x of geometries)x.dispose();for(const x of materials)x.dispose();for(const x of textures)x.dispose();
}
const lerp=(a,b,t)=>a+(b-a)*t;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

export async function createHoopsView(canvas,config,{court,teams,game=null,quality=2,assetBase,insets,onProgress,onFeelAudio,polish=readHoopsPolish(),isAborted=()=>false}){
 // v25.11: a match closed while loading stops at the next stage instead of loading the whole hall in the background (`?leakFix=0` = as before)
 const stopIfAborted=()=>{if(LEAK_FIX&&isAborted())throw new Error('aborted');};
 const V=config.view,mobile=/Android|iPhone|iPad|Mobile/i.test(globalThis.navigator?.userAgent||'');
 // load-time breakdown (ms) for the perf page and the phone: where a slow start actually goes
 const loadTimes={},tStart=performance.now();let tMark=tStart;const mark=name=>{const now=performance.now();loadTimes[name]=Math.round(now-tMark);tMark=now;};
 const RQ=renderQualityFlag(),renderer=new THREE.WebGLRenderer({canvas,antialias:sportsAntialias(RQ,quality>=2),powerPreference:'high-performance',preserveDrawingBuffer:!!V.preserve});
 let loadingScene,loadingModels,loadingAssets,loadingVfx,loadingPm,loadingEnv,loadingFeel;
 try{
 // v25.12 render quality (`?renderQ=1|low|mid|high`, off by default = null): render-quality-wire.mjs
 const rqw=wireSportsRenderQuality({flag:RQ,sport:'hoops',renderer,roots:()=>[...avatars.values()].map(a=>a.root),sceneSurfaces:()=>hoopsSurfaces(scene,ball),contacts:()=>[blobs,ballShadow],shadowObjects:()=>[{root:ball,shadowScale:[court.ballR*3,court.ballR*3]}]});
 renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=polish.lighting?V.exposure*.98:V.exposure;
 renderer.shadowMap.enabled=quality>=1;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
 const scene=new THREE.Scene();loadingScene=scene;scene.background=new THREE.Color(0x05060a);scene.fog=new THREE.Fog(0x05060a,38,80);
 const camera=new THREE.PerspectiveCamera(V.fov,1,0.1,200);
 // kits v2 (`?kitsV2=1`, kits-v2.mjs): home and away kits by club, decided once before the looks and the cards are made; the host is the league
 // game's home side (team 0 = the child's side, also away). A match that cannot be resolved falls back for the whole pair (kits v1 or the base looks).
 const kitsRouteNow=kitsV2Enabled()?kitsRouteFor():(kitsV1Enabled()?'v1':'base');
 const kitsV2=kitsRouteNow==='v2'?matchKits('hoops',teams.map(t=>t.id),{hostIndex:game&&teams[1]&&game.home===teams[1].id?1:0}):null;
 const lookV2=(t,i)=>{const k=kitsV2.kits[i];return {...t.look,primary:k.shirt,trim:k.numberColor,secondary:k.numberColor,shortsBase:k.shorts,kitsV2:k};};
 const looks=teams.map((t,i)=>kitsV2?lookV2(t,i):t.look);
 const {root:arena,dyn}=buildArena(court,{home:looks[0],away:looks[1],quality,anisotropy:Math.min(8,renderer.capabilities.getMaxAnisotropy()),rimMotion:polish.rim,softLighting:polish.lighting});
 scene.add(arena);mark('arena');
 // v4 assets (02/11) are an upgrade, never a requirement: any load failure falls back to the v3 venue and bodies
 const params=new URLSearchParams(globalThis.location?.search||''),fallbacks=[];
 // M4 presentation (11/11): automatic two-angle replay, teammate and defender reactions, crowd moods, live cuts; `?hoopsShow=0` restores the old presentation
 const show=showEnabled(params),userTeam=0,showCounts={autoReplays:0,autoReplaysDone:0,skipped:0,liveCuts:0,casts:0};
 const onFallback=(what,error)=>{fallbacks.push(what);console.warn('Basketball v4 '+what+' unavailable, using the v3 assets: '+(error?.message||error));};
 const arenaOptions={assetBase,quality,anisotropy:Math.min(4,renderer.capabilities.getMaxAnisotropy()),rimMotion:polish.rim,softLighting:polish.lighting};
 let models=null;
 // v8 (06/11): the new hall with the broadcast surfaces (15K triangles with the whole crowd); first choice, v5 stays as the fallback
 if(v8ArenaEnabled(config.assets,quality,params)){
  try{const {replaceArenaAssetsV8}=await import('./hoops-v8-venue.mjs');models=await replaceArenaAssetsV8(arena,dyn,court,{...arenaOptions,v8:config.assets.v8,params});}catch(error){models=null;onFallback('v8 arena',error);}
 }
 // v5 (04/11): the new arena with the animated crowd, the lacquered maple and the leather ball; the quality tier picks the
 // crowd density and the frame-time governor thins it further on a slow device (hoops-v5.mjs)
 if(!models&&v5Enabled(config.assets,quality,params)){
  try{const {replaceArenaAssetsV5}=await import('./hoops-v5-venue.mjs');models=await replaceArenaAssetsV5(arena,dyn,court,{...arenaOptions,v5:config.assets.v5,params,looks});}catch(error){models=null;onFallback('v5 arena',error);}
 }
 if(!models&&v4ArenaEnabled(config.assets,quality,params)){
  try{models=await replaceArenaAssets(arena,dyn,court,{...arenaOptions,venue:config.assets.v4.arena});}catch(error){onFallback('arena',error);}
 }
 if(!models)models=await replaceArenaAssets(arena,dyn,court,arenaOptions);
 loadingModels=models;mark('models');stopIfAborted();
 // lacquered floor: the players, the ball and the baskets mirrored into a small target that the
 // parquet mixes in (quality 2 only; one extra pass over the reflection layer, shadow map reused)
 const reflectable=o=>o.traverse(c=>c.layers.enable(REFLECTION_LAYER));
 let reflection=null;
 const floorMesh=arena.getObjectByName('court_surface');
 if(quality>=2&&floorMesh&&!models.v8){reflection=createFloorReflection(renderer,scene,floorMesh,{planeY:0.008,scale:V.reflScale??0.4,maxWidth:V.reflMaxWidth??640,strength:V.reflStrength??0.42});renderer.shadowMap.autoUpdate=false;}
 // environment reflections from a dim copy of the arena lights
 const pm=new THREE.PMREMGenerator(renderer);loadingPm=pm;
 const envScene=new THREE.Scene();envScene.background=new THREE.Color(0x0b0d14);
 const lamp=new THREE.Mesh(new THREE.BoxGeometry(30,0.5,18),new THREE.MeshBasicMaterial({color:0xfff2dd}));lamp.position.y=12;envScene.add(lamp);
 // the overhead rig: a ring of bright fixtures that reads as specular pools on the lacquered floor
 for(let i=0;i<8;i++){const a=i/8*Math.PI*2,fx=new THREE.Mesh(new THREE.BoxGeometry(3,0.4,1.6),new THREE.MeshBasicMaterial({color:0xffffff}));fx.position.set(Math.cos(a)*14,10.5,Math.sin(a)*9);fx.rotation.y=-a;envScene.add(fx);}
 for(const s of [1,-1]){const strip=new THREE.Mesh(new THREE.BoxGeometry(40,3,0.5),new THREE.MeshBasicMaterial({color:new THREE.Color(looks[0].primary).multiplyScalar(0.6)}));strip.position.set(0,3,s*16);envScene.add(strip);}
 const envTarget=pm.fromScene(envScene,0.02);loadingEnv=envTarget;releaseScene(envScene);scene.environment=envTarget.texture;scene.environmentIntensity=V.envIntensity;mark('environment');

 // crowd: instanced sprites from the spectator atlas (or plain silhouettes if it fails)
 let crowd=null;
 if(!models.crowd3d)try{crowd=await buildCrowd(dyn.crowdSpots,new URL(config.assets.crowd,assetBase).href,config.assets.crowdGrid,quality);scene.add(crowd.mesh);}catch(e){crowd=null;}
 mark('crowd');
 // v24.1 (Roy: "the crowd is cardboard"): 3D fans on the v8 hall's lower tier in place of its cards (hoops-crowd3d.mjs, Codex hoops-crowd-3d-v1).
 // Loaded beside the match (the first frames show the cards), within a triangle budget per quality tier and the hall's frame-time governor;
 // `?hoopsCrowd3d=0` keeps the cards, `?hoopsCrowd3d=full` is Codex's own 70K budget for a comparison. Any failure keeps the cards.
 const search=globalThis.location?.search||'',crowdMode=hoopsCrowd3dMode(search),crowd3dState={mode:crowdMode,status:crowdMode==='off'?'off':models.arenaV8?'loading':'no-v8-hall',error:null};
 let crowd3d=null,crowd3dApi=null,crowdCards=null,viewDisposed=false;
 if(crowdMode!=='off'&&models.arenaV8){
  Promise.all([import('./hoops-crowd3d.mjs?v=island-v2-20261107-43'),import('./hoops-v8-venue.mjs'),import('../vendor/GLTFLoader.js'),import('./hoops-gltf.mjs')]).then(async([C,V,G,H])=>{
   const seats=C.hoopsCrowdSeats(V.seatingLayout(0)),loader=new G.GLTFLoader();
   const loaded=await C.createHoopsCrowd3d({T:THREE,GLTFLoader:G.GLTFLoader,load:url=>H.loadHoopsGLTF(loader,url),seats,mode:crowdMode,teamColors:[looks[0].primary,looks[1].primary],...(hoopsLookEnabled(search)?{tint:HOOPS_LOOK_CROWD_TINT}:{})});
   if(viewDisposed){loaded.dispose();return;}
   crowd3d=loaded;crowd3dApi=C;scene.add(loaded.root);crowd3dState.status='ready';
  }).catch(error=>{crowd3dState.status='fallback';crowd3dState.error=String(error?.message||error);});
 }
 // v24.1 referee on the far sideline who makes the calls the whistles sound (hoops-referee.mjs); `?hoopsReferee=0` = none. Loaded beside the match.
 let referee=null;const refereeState={status:'off',error:null};
 if(quality>=1&&hoopsRefereeEnabled(search)){
  refereeState.status='loading';
  Promise.all([import('./hoops-referee.mjs?v=island-v2-20261107-43'),import('../vendor/GLTFLoader.js'),import('./hoops-gltf.mjs')]).then(async([R,G,H])=>{
   const loader=new G.GLTFLoader(),loaded=await R.createHoopsReferee({T:THREE,load:url=>H.loadHoopsGLTF(loader,url),court});
   if(viewDisposed){loaded.dispose();return;}
   loaded.group.traverse(o=>{if(o.isSkinnedMesh&&reflection)o.layers.enable(REFLECTION_LAYER);});
   referee=loaded;scene.add(loaded.group);refereeState.status='ready';
  }).catch(error=>{refereeState.status='fallback';refereeState.error=String(error?.message||error);});
 }
 const assets=await loadPlayerAssets(config.assets,assetBase,onProgress,{params,onFallback,quality});assets.engineAnim=config.anim;if(hoopsV250Flags(new URLSearchParams(globalThis.location?.search||'')).feet)assets.feet250=(['1','3'].includes(stopClipsMode(new URLSearchParams(globalThis.location?.search||''))))?{...FEET,heading:{...FEET.heading,slideMax:STOP.slide.to}}:FEET;loadingAssets=assets;stopIfAborted();mark('playerAssets');
 // foot contact v1 (Codex, design/foot-contact-v1): planted soles stay put on the floor (two-bone IK) and the gait clip follows the body speed.
 // Off by default; ?hoopsFootContact=1 turns it on for the canonical athlete bodies (hoops-tall.mjs). Without the flag nothing below changes.
 if(params.get('hoopsFootContact')==='1')assets.footContact=true;
 // motion blend v1 (Codex, design/motion-blend-v1): ?motionBlend=1 turns the inertial clip blends on (hoops-tall.mjs, motion-blend-runtime.mjs). Off by default.
 if(motionBlendEnabled(search))assets.motionBlend=true;
 if(gaitEnabled(search))assets.gaitV2=true;
 // avatars: the ten on the floor are built before the first frame; the bench is built one per
 // half second during stoppages (or on the spot when a substitute appears), not all 25 at load
 const avatars=new Map(),cards=new Map(),pending=[],kits=new Map();
 // kits v1 (`?kitsV1=1`): team 0 the light outfit of the pair, the other team the dark one; the body factory puts the atlas on (kits-v1.mjs)
 const kitsV1=!kitsV2&&(kitsRouteNow==='v1'||(kitsRouteNow==='v2'&&kitsV1Enabled())),lookOf=(t,i)=>{if(kitsV2)return looks[i];if(!kitsV1)return t.look;const o=kitsV1Outfit('hoops',i);return {...t.look,primary:o.base,trim:o.pattern,secondary:o.pattern,shortsBase:o.base,kitsV1:o};};
 teams.forEach((t,i)=>{const look=lookOf(t,i);for(const card of t.players){cards.set(card.id,{card,look});pending.push(card.id);}});
 // the athlete body prints the player's number on the back: one texture cell per card (built once, on the first avatar)
 let numbersTex=null;const numbers=()=>numbersTex||(numbersTex=assets.athlete?hoopsNumbersTexture([...cards.values()].map(c=>c.card)):null);
 function ensureAvatar(id){
  let av=avatars.get(id);if(av||!cards.has(id))return av;
  const {card,look}=cards.get(id);av=createAvatar(assets,card,look,{baseHeights:config.assets.baseHeights,numbers:numbers(),cell:[...cards.keys()].indexOf(id)});av.root.visible=false;scene.add(av.root);avatars.set(id,av);rqw?.addPlayer(av.root);if(reflection)reflectable(av.root);for(let i=0;i<teams.length;i++)if(kits.has(i)&&teams[i].players.some(p=>p.id===id))av.applyKit(kits.get(i));
  const i=pending.indexOf(id);if(i>=0)pending.splice(i,1);
  return av;
 }
 for(const t of teams)for(const id of (t.lineup||t.players.slice(0,5).map(c=>c.id)))ensureAvatar(id);mark('avatars');
 const interp=createInterpPool();

 // the ball
 let ball=models.ball;scene.add(ball);if(reflection)reflectable(ball);
 // soft contact shadows: one radial-gradient disc under the ball and an instanced set under the
 // players (the key light's shadow map gives the long shadow; this grounds the feet on every
 // device, including quality 0 without shadow maps). The venue floor top is at y = 0.008.
 const FLOOR_Y=0.014,blobTex=blobTexture();
 const ballShadow=new THREE.Mesh(new THREE.CircleGeometry(court.ballR*1.6,24),new THREE.MeshBasicMaterial({map:blobTex,color:0x000000,transparent:true,opacity:0.5,depthWrite:false}));ballShadow.rotation.x=-Math.PI/2;ballShadow.renderOrder=-1;scene.add(ballShadow);
 const blobs=new THREE.InstancedMesh(new THREE.PlaneGeometry(1.15,1.15).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({map:blobTex,color:0x000000,transparent:true,opacity:0.36,depthWrite:false}),32);blobs.renderOrder=-1;blobs.frustumCulled=false;blobs.count=0;scene.add(blobs);
 const blobM=new THREE.Matrix4();
 // readable players (28/11): a thin outline around the child's player and around another ball holder; `?readablePlayers=0` = none
 const outlines=readablePlayersEnabled()?createPlayerOutlines(THREE):null,outlinePlan=[];
 // controlled-player ring and pass target marker
 const ringMat=new THREE.MeshBasicMaterial({color:0xffd23f,transparent:true,opacity:0.9,depthWrite:false});
 const ring=new THREE.Mesh(new THREE.RingGeometry(0.5,0.68,48),ringMat);ring.rotation.x=-Math.PI/2;ring.position.y=0.018;scene.add(ring);
 const glow=new THREE.Mesh(new THREE.CircleGeometry(0.5,40),new THREE.MeshBasicMaterial({color:0xffd23f,transparent:true,opacity:0.22,depthWrite:false}));glow.rotation.x=-Math.PI/2;glow.position.y=0.017;scene.add(glow);
 const arrow=new THREE.Mesh(new THREE.ConeGeometry(0.16,0.34,3),ringMat);arrow.rotation.x=Math.PI;scene.add(arrow);

 let courtLights=null;
 if(canvas.ownerDocument?.documentElement?.dataset?.ballPlay==='1'){
  const {dressArena}=await import('../design/games-home-v1/arena.mjs?v=island-v2-20261107-43');
  stopIfAborted();
  courtLights=dressArena(THREE,{scene,arena,ball,court,ring,arrow,glow,renderer});
 }
 const state={camX:0,camZ:0,shake:0,replay:null,lastFrameMs:16,frames:0,slow:0,landscape:true,w:1,h:1,portraitT:1,ballVis:null,casts:[]};
 const v=new THREE.Vector3(),v2=new THREE.Vector3();
 // frame pacing v1 (`?smoothFrames=1`, frame-pacing-wire.mjs): null when off, so nothing below changes
 const pacer=smoothFramesEnabled(globalThis.location?.search||'')?createCameraPacer({foh:true,dir:new THREE.Vector3()}):null;
 stopIfAborted();const vfx=await createHoopsVfx(scene,assetBase,{quality,court});loadingVfx=vfx;mark('vfx');stopIfAborted();
 // ball feel v1 (Codex, design/ball-feel-v1): ?ballFeel=1 loads hoops-ball-feel.mjs (spin, squash, one shadow, trail, new nets). Off by default;
 // with it the old ball shadow, the old spin and the old net swing are skipped, and the rim motion carries the new nets (its net flex off).
 let ballFeel=null;
 if(params.get('ballFeel')==='1'){try{const {createHoopsBallFeel}=await import('./hoops-ball-feel.mjs');stopIfAborted();ballFeel=createHoopsBallFeel({scene,ball:models.ball,court,nets:dyn.nets,floorY:FLOOR_Y,reducedMotion:vfx.reducedMotion});ball=ballFeel.root;if(reflection)reflectable(ball);ballShadow.visible=false;}catch(error){ballFeel=null;onFallback('ball feel',error);}}
 const basketMotion=polish.rim||polish.net?createHoopsBasketMotion(arena,ballFeel?ballFeel.nets:dyn.nets,court,ballFeel?{...polish,net:false}:polish,vfx.reducedMotion):null;
 const handoff=polish.transitions?createHoopsBallHandoff(court.ballR):null;
 const feel=createHoopsFeel(await loadHoopsFeel(),{reducedMotion:vfx.reducedMotion,onCue(cue,event,snapshot){if(cue.kind==='audio')onFeelAudio?.(cue.asset,{volume:Math.pow(10,cue.gain_db/20)});else vfx.trigger?.(cue,event,snapshot);}});loadingFeel=feel;
 const replayCam=new THREE.PerspectiveCamera(),replayTarget=new THREE.Vector3();mark('feel');
 // camera director v1 (`?cameraDirector=1`, camera-director-wire.mjs): owns the live camera; null when off, so nothing below changes
 const director=cameraDirectorEnabled(search)?createDirectorCamera({sport:'hoops',aspect:16/9,reducedMotion:vfx.reducedMotion,court}):null;loadTimes.total=Math.round(performance.now()-tStart);

 function resize(w,h,dpr){
  state.w=w;state.h=h;state.landscape=w>=h*1.05;
  // Portrait's close camera is inside the hanging board: use a broadcast cutaway.
  for(const name of ['hanging_scoreboard','live-hanging-scoreboard']){const board=arena.getObjectByName(name);if(board)board.visible=state.landscape;}
  models.arenaV8?.setHangingBoard(state.landscape);
  const cap=mobile?V.mobileDprCap:V.dprCap;
  renderer.setPixelRatio(Math.min(dpr||1,cap));renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();outlines?.resize(w,h);rqw?.resize(w,h,dpr);
  reflection?.resize(canvas.width,canvas.height);pacer?.reset();director?.setAspect(w/h);
 }

 function cameraFor(s,dt){
  // follow the ball, leaning towards the basket the team with the ball attacks (broadcast framing)
 const b=s.ball,attack=s.possession===0||s.possession===1?s.dir[s.possession]:0;
 const lead=attack?clamp((attack*court.rimX-b.x)*(V.leadToRim??0.3),-(V.leadMax??4),V.leadMax??4):0;
 const focusX=clamp(b.x*V.followX+lead,-court.hx+V.edgeX,court.hx-V.edgeX);
  const k=state.snap?1:1-Math.exp(-dt*V.followRate);
  state.camX=lerp(state.camX,focusX,k);state.camZ=lerp(state.camZ,clamp(b.z*(V.followZ??0.2),-(V.maxZ??2),V.maxZ??2),k);
  if(state.landscape&&(V.mode||'broadcast')==='broadcast'){
   // TV sideline camera that never turns: right on the screen is always the same way on the
   // court, so running back on defence feels the same as attacking. Closer than a wide shot,
   // following the ball with a lead towards the basket being attacked.
   const h=s.players.find(p=>p.hasBall),fx=h?h.x:b.x,fz=h?h.z:b.z,side=attack||0;
   const lead2=side?clamp((side*court.rimX-fx)*(V.bLead??0.35),-(V.bLeadMax??4),V.bLeadMax??4):0;
   // show: the camera leads the handler's own speed on a fast break (less lag, no catch-up jerk), and pans gently for
   // SHOW.possessionPan seconds after the ball changes side instead of swinging at the full follow rate
   const leadV=show&&h?clamp(h.vx*SHOW.leadVelocity,-3,3):0;
   const poss=s.possession===0||s.possession===1?s.possession:null;
   if(show&&poss!=null&&state.lastPoss!=null&&poss!==state.lastPoss&&s.phase==='live')state.trans=SHOW.possessionPan;
   if(poss!=null)state.lastPoss=poss;
   state.trans=Math.max(0,(state.trans||0)-dt);
   const rateK=state.trans>0?lerp(0.45,1,smoothstep(1-state.trans/SHOW.possessionPan)):1;
   const tx=clamp(fx+lead2+leadV,-court.hx+(V.bEdge??5),court.hx-(V.bEdge??5));
   const kb=state.snap||state.bcX==null?1:1-Math.exp(-dt*(V.bRate??2.4)*rateK);
   state.bcX=state.bcX==null?tx:lerp(state.bcX,tx,kb);state.bcZ=lerp(state.bcZ??0,clamp(fz,-court.hz,court.hz),kb);
   state.punch=Math.max(0,(state.punch||0)-dt/1.6);const pb=state.punch;
   // fixed spot above the near sideline; the lens zooms so the players keep the same size
   // wherever the ball is (near or far side), like a TV camera operator
   const cz=-(court.hz+(V.bDist??7)),cy=V.bHeight??7,lz=clamp(state.bcZ*(V.bFollowZ??0.75)+(V.bLookZ??0),-court.hz+(V.bNearZ??3),court.hz-1);
   const dist=Math.hypot(lz-cz,cy-(V.bLookY??1)),span=(V.bSpan??8)*(1-0.25*pb);
   camera.fov=clamp(2*Math.atan(span/2/dist)*180/Math.PI,V.bFovMin??16,V.bFovMax??40);
   camera.position.set(state.bcX,cy,cz);
   camera.lookAt(state.bcX,V.bLookY??1,lz);
   // show: a made basket cuts to the low baseline angle for SHOW.liveCut.hold seconds, then blends back (no snap)
   if(state.cut){
    const c=state.cut;c.t+=dt;const hold=SHOW.liveCut.hold,blend=SHOW.liveCut.blend;
    if(c.t>=hold+blend)state.cut=null;
    else{
     const entry=polish.transitions?smootherstep(c.t/.19):1;
     const w=c.t<hold?entry:1-smootherstep((c.t-hold)/blend);
     camera.updateMatrixWorld();camera.position.lerp(c.pos,w);camera.quaternion.slerp(c.quat,w);camera.fov=lerp(camera.fov,c.fov,w);
    }
   }
  } else if(state.landscape&&V.mode==='behind'){
   // behind the play (2K / NBA Live mobile style): low behind the ball, facing the basket the
   // team with the ball attacks; it swings round smoothly when the ball changes hands
   const h=s.players.find(p=>p.hasBall),fx=h?h.x:b.x,fz=h?h.z:b.z;
   const side=attack||Math.sign(fx||1)||1,rimX=side*court.rimX;
   const kk=state.snap?1:1-Math.exp(-dt*(V.behindRate??2.2));
   // swing angle: 0 looks at the +x basket, PI at the -x one; halfway is the TV sideline view
   // far from the basket (bringing the ball up, transition) the camera eases round to the
   // sideline; in the half court it sits behind the play
   const far=clamp((Math.abs(rimX-fx)-(V.behindNear??12))/((V.behindFar??19)-(V.behindNear??12)),0,1),wf=far*far*(3-2*far);
   const goalA=side>0?wf*Math.PI/2:Math.PI-wf*Math.PI/2;
   state.bW=state.snap||state.bW==null?wf:lerp(state.bW,wf,1-Math.exp(-dt*(V.behindSwing??1.6)));
   state.bA=state.snap||state.bA==null?goalA:lerp(state.bA,goalA,1-Math.exp(-dt*(V.behindSwing??1.6)));
   // the ball holder stays in the lower third; never back beyond the far baseline wall
   const tx=clamp(fx,-court.hx+1,court.hx-1),tz=clamp(fz,-court.hz,court.hz);
   state.bX=state.snap||state.bX==null?tx:lerp(state.bX,tx,kk);state.bZ=state.snap||state.bZ==null?tz:lerp(state.bZ,tz,kk);
   // the camera stays in front of the backboard behind it; near that wall it rises instead
   state.punch=Math.max(0,(state.punch||0)-dt/1.6);const punch=state.punch*(1-state.bW);
   const ca=Math.cos(state.bA),sa=Math.sin(state.bA),back=((V.behindBack??8.5)+state.bW*(V.sideExtraBack??3.5))*(1-0.38*punch),lim=court.hx-(V.behindWall??2)-state.bW*2.5;
   const rawX=state.bX-ca*back,over=Math.max(0,Math.abs(rawX)-lim);
   const cx=clamp(rawX,-lim,lim),cz=clamp(state.bZ*(V.behindZ??0.55)-sa*back,-(court.hz+3),court.hz+3);
   const ahead=clamp(Math.abs(rimX-state.bX)*lerp(V.behindLook??0.45,0.55,state.bW),1.5,lerp(6,10,state.bW));
   const lx=state.bX+side*ahead,lz=state.bZ*(V.behindLookZ??0.25);
   camera.fov=lerp(V.behindFov??50,V.sideFov??36,state.bW)-8*punch;camera.position.set(cx,(V.behindHeight??3.8)+state.bW*(V.sideExtraHeight??1.6)+Math.min(3,over*0.55),cz);camera.lookAt(lx,lerp(V.behindLookY??1.4,1.1,state.bW),lz);
  } else if(state.landscape){
   camera.fov=V.fov;camera.position.set(state.camX,V.height,-(court.hz+V.distance)+state.camZ*(V.dollyZ??0));camera.lookAt(state.camX*0.98,V.lookY,state.camZ+V.lookZ);
  } else if(courtLights){
   courtLights.portrait(camera,s,state,V,court,attack,dt);
  } else {
   // portrait: look along the court towards the active basket, from behind mid-court. The side
   // swings over in V.portraitSwing seconds when the ball crosses half court (no cut).
   const want=Math.sign(b.x||1)||1;
   state.pS=state.snap||state.pS==null?want:approach(state.pS,want,dt,V.portraitSwing??0.65);
   const s0=state.pS,w=smoothstep((s0+1)/2),ex=court.hx-6.2;
   const cx=lerp(-ex,ex,w);
   state.pX=state.snap?cx:lerp(state.pX??cx,cx,k*0.6);
   camera.fov=V.portraitFov;camera.position.set(state.pX-s0*V.portraitBack,V.portraitHeight+Math.abs(1-Math.abs(s0))*(V.portraitSwingRise??1.5),-court.hz*0.35+state.camZ*0.3);
   camera.lookAt(state.pX+s0*2.4,V.lookY,state.camZ*0.5);
  }
  state.snap=false;
  camera.updateProjectionMatrix();
 }

 const seen=new Set();
 function render(prev,cur,alpha,dt){
  const now=performance.now(),presentationDt=dt>0?Math.max(0,(now-(state.presentationNow??now-dt*1000))/1000):0;state.presentationNow=now;
  const s=state.replay?replayFrame(presentationDt):cur,p0=state.replay?s:prev;state.lastSnapshot=cur;
  // the clips advance with the replay's own time scale (slow motion slows the bodies too), never with the wall clock
  const poseDt=Math.min(0.2,state.replay?presentationDt*(state.replay.scale??1):dt);
  // delayed reactions fire when due; one that waited through a whole replay (more than 2.5 s late) is dropped, not played at the inbound
  if(state.casts.length&&!state.replay)state.casts=state.casts.filter(c=>{if(c.due>now)return true;if(now-c.due<2500)avatars.get(c.playerId)?.event({type:'celebrate',clip:c.clip});return false;});
  const t0=performance.now();
  interp.index(p0?.players);
  seen.clear();
  let handler=null,me=null;for(const p of s.players){if(p.hasBall)handler=p;if(p.controlled)me=p;}
  // stoppages build the bench one avatar per half second, so a substitute is usually ready
  // before he appears and no live frame pays for it
  if(pending.length){if(s.phase!=='live'&&(state.warm=(state.warm||0)+1)>=30){state.warm=0;ensureAvatar(pending[0]);}}
  for(const pp of s.players){
   const p=state.replay?pp:interp.get(pp,alpha);
   const av=avatars.get(p.id)||ensureAvatar(p.id);if(!av)continue;seen.add(p.id);
   if(av.footContact&&!av.root.visible)av.footContact.reset();
   if(av.motionBlend&&!av.root.visible)av.motionBlend.reset();
   if(av.gaitV2&&!av.root.visible)av.gaitV2.reset();
   if(av.groundFix&&!av.root.visible)av.groundFix.reset();
   if(!av.root.visible)av.gaitV3?.reset();
   av.root.visible=true;av.root.position.set(p.x,p.y*0.85,p.z);av.root.rotation.y=p.face;
   const defending=s.possession!==p.team&&s.ball.state==='held';
   const contest=handler&&handler.team!==p.team&&handler.act==='shoot'&&Math.hypot(handler.x-p.x,handler.z-p.z)<1.8?1:0;
   const catching=s.ball.state==='pass'&&s.ball.passTo===p.id;
   // v8 motion needs: how far the pass goes (short chest passes are hand-offs), the engine's wind-up and reach times, and how long the ball
   // still has to fly to this receiver (the reception clip meets it)
   let passDist,eta;
   const attackSide=s.dir?.[p.team]||1,rimDx=attackSide*court.rimX-p.x,rimDz=-p.z,rimDist=Math.hypot(rimDx,rimDz),nearHandler=!!handler&&handler.team!==p.team&&Math.hypot(handler.x-p.x,handler.z-p.z)<3.5;
   if(p.act==='pass'&&p.passTo){const q=s.players.find(o=>o.id===p.passTo);if(q)passDist=Math.hypot(q.x-p.x,q.z-p.z);}
   if(catching)eta=Math.hypot(s.ball.x-p.x,s.ball.z-p.z)/passFlightSpeed(s.ball.passKind,config.pass?.speed);
   av.pose(p,{defending,dribbling:s.phase==='live'&&p.dribbling!==false,airU:p.air?clamp((p.y)/(0.7),0,1):0,contest,catching,passKind:p.passKind||s.ball.passKind,screen:p.role==='screen',layupSide:p.z<0?'left':'right',ball:state.ballVis||s.ball,steal:config.steal,dribble:p.hasBall?av.dribbleCtx:null,passDist,eta,passWindup:config.pass?.windup,stealReach:config.steal?.reachAt,...(av.footContact?{footLive:s.phase==='live'&&!state.replay}:null),...(av.motionBlend?{motionLive:s.phase==='live'&&!state.replay}:null),...(av.gaitV2?{gaitLive:s.phase==='live'&&!state.replay}:null)},poseDt);
  }
  for(const [id,av] of avatars)if(!seen.has(id))av.root.visible=false;
  // the athlete body has an economy mesh: the four players nearest the camera (and the ball handler and the child) keep the full one
  if(assets.athlete){const list=[];for(const av of avatars.values()){if(!av.root.visible||!av.setLod)continue;const d=camera.position.distanceTo(av.root.position)-(av.card.id===handler?.id||av.card.id===me?.id?8:0);list.push([d,av]);}list.sort((a,b)=>a[0]-b[0]);list.forEach(([,av],i)=>av.setLod(i<(quality>=2?4:2)?0:1));}
  // contact shadow blobs follow every visible player, shrinking and fading as he leaves the floor
  let bi=0;
  for(const av of avatars.values()){if(!av.root.visible||bi>=32)continue;const h=av.root.position.y,k=Math.max(0.35,1-h*0.9);blobM.makeScale(k,1,k);blobM.setPosition(av.root.position.x,FLOOR_Y,av.root.position.z);blobs.setMatrixAt(bi++,blobM);}
  blobs.count=bi;blobs.instanceMatrix.needsUpdate=true;
  // ball: the engine position, but held/dribbled balls follow the hands of the clip
  const b=s.ball,pb=p0?.ball;
  let bx=pb&&!state.replay?lerp(pb.x,b.x,alpha):b.x,by=pb&&!state.replay?lerp(pb.y,b.y,alpha):b.y,bz=pb&&!state.replay?lerp(pb.z,b.z,alpha):b.z;
  if(b.state==='held'&&handler){
   const av=avatars.get(handler.id);av.root.updateMatrixWorld(true);
   const r=av.hands.r,l=av.hands.l;
   if((handler.act==='shoot'||handler.act==='fake')||handler.dribbling===false||!s.phase||s.phase!=='live'||Math.hypot(handler.vx,handler.vz)<0.05&&!handler.act&&false){
    r.getWorldPosition(v);l.getWorldPosition(v2);v.add(v2).multiplyScalar(0.5);
    const hf=av.visualFace??handler.face,fx=Math.sin(hf),fz=Math.cos(hf);bx=v.x+fx*0.1;by=v.y+0.02;bz=v.z+fz*0.1;
   } else if(handler.act==='pass'){
    r.getWorldPosition(v);l.getWorldPosition(v2);v.add(v2).multiplyScalar(0.5);bx=v.x;by=v.y;bz=v.z;
   } else {
    // dribble (v4): a real bounce from the hand to the floor and back (quick push down, slower
    // rise), the hand pumping with it, a faster and lower dribble at speed, and a crossover
    // that bounces the ball low across the body to the other hand and back
    r.getWorldPosition(v);const speed=Math.hypot(handler.vx,handler.vz),fast=clamp((speed-0.6)/4.5,0,1);
    const period=V.dribblePeriod/Math.max(0.6,Math.min(1.6,speed/2.2+0.7)),pump=av.dribblePump||0;
    const hf=av.visualFace??handler.face,fx=Math.sin(hf),fz=Math.cos(hf);
    let u=(Number.isFinite(av.motionPhase)&&/dribble|sprint_ball/.test(av.motionState)?av.motionPhase:((b.dribbleT/period)%1)),top=Math.max(court.ballR+0.1,v.y+pump-0.05-0.14*fast);
    if(handler.act==='cross'){
     const c=clamp(handler.actT/.55,0,1),swing=c<.5?c/.5:1-(c-.5)/.5;l.getWorldPosition(v2);v.lerp(v2,swing*swing*(3-2*swing));
     u=(c*2)%1;top=Math.max(court.ballR+0.1,v.y-0.05)*0.7;
    }
    const drop=top-court.ballR;av.dribbleCtx={u,drop:Math.min(0.28,drop*0.3)};
    bx=v.x+fx*0.18;bz=v.z+fz*0.18;by=court.ballR+drop*dribbleHeight(u);
    // tall bodies (08/11): the dribble clip carries its own ball track (floor contact and hand in step)
    if(av.dribbleBallWorld?.(v)){bx=v.x;bz=v.z;by=Math.max(court.ballR,v.y);}
   }
  }
  if(handoff){
   ball.position.set(bx,by,bz);
   handoff(ball.position,b,s.tick,state.replay,poseDt);
   bx=ball.position.x;by=ball.position.y;bz=ball.position.z;
  }else{
   // The legacy offsets cover release and pass catches.
   if(state.ballVis&&b.state!=='held'&&state.ballVis.state==='held'){state.ballOffset={x:state.ballVis.x-bx,y:state.ballVis.y-by,z:state.ballVis.z-bz,t:0.18};}
   if(state.ballVis&&b.state==='held'&&state.ballVis.state==='pass'){state.ballOffset={x:state.ballVis.x-bx,y:state.ballVis.y-by,z:state.ballVis.z-bz,t:0.14,span:0.14};}
   if(state.ballOffset&&state.ballOffset.t>0){const k=state.ballOffset.t/(state.ballOffset.span||0.18);bx+=state.ballOffset.x*k;by+=state.ballOffset.y*k;bz+=state.ballOffset.z*k;state.ballOffset.t-=dt;}
   ball.position.set(bx,by,bz);
  }
  if(!ballFeel)ball.rotation.x+=dt*(b.state==='shot'?-12:b.state==='pass'?-9:0);
  state.ballVis={x:bx,y:by,z:bz,state:b.state};
  ball.visible=b.state!=='dead'||!!handler||s.phase==='inbound'||s.phase==='freethrow';
  if(ballFeel)ballFeel.update(poseDt,{displayTick:state.replay?s.tick:lerp(p0?.tick??s.tick,s.tick,alpha),replay:!!state.replay,held:b.state==='held',hard:b.state==='shot'||b.state==='pass',camera,visible:ball.visible});
  else if(polish.shadow)updateHoopsBallShadow(ballShadow,ball,court,dyn.key,FLOOR_Y);
  else {ballShadow.position.set(bx,FLOOR_Y,bz);ballShadow.material.opacity=clamp(0.55-by*0.1,0.1,0.55);const bs=1+by*0.25;ballShadow.scale.set(bs,bs,1);ballShadow.visible=ball.visible;}
  // controlled player marker
  if(outlines){outlinePlan.length=0;for(const o of readableOutlinePlan({controlled:me?.id,holder:handler?.id,replay:!!state.replay})){const av=avatars.get(o.id);if(av?.root.visible){o.root=av.root;outlinePlan.push(o);}}outlines.update(outlinePlan);}
  if(me&&!state.replay){const mi=interp.get(me,alpha);ring.visible=true;ring.position.x=mi.x;ring.position.z=mi.z;glow.visible=true;glow.position.x=mi.x;glow.position.z=mi.z;const pulse=1+Math.sin(performance.now()*0.008)*0.06;ring.scale.setScalar(pulse);arrow.visible=true;arrow.position.set(mi.x,me.hasBall?2.75:2.6,mi.z);arrow.rotation.y+=dt*2;}
  else {ring.visible=false;glow.visible=false;arrow.visible=false;}
  courtLights?.lights(s.dir?.[0],Boolean(state.replay));
  // nets, LED, displays
  if(!polish.net&&!ballFeel)for(const n of dyn.nets){if(n.swing>0){n.swing=Math.max(0,n.swing-dt*1.6);const a=n.mesh.geometry.attributes.position,base=n.base,k=n.swing;for(let i=0;i<a.count;i++){const y=base[i*3+1];const d=-y/0.42;a.setXYZ(i,base[i*3]*(1-0.25*k*d),y*(1+0.35*k*Math.sin(performance.now()*0.03+i)),base[i*3+2]*(1-0.25*k*d));}a.needsUpdate=true;}}
  dyn.led.offset.x=(dyn.led.offset.x+dt*0.03)%1;
  drawDisplays(dyn,s,looks.map(l=>l.primary));
  // crowd moods (show): stand/arms up decays over SHOW.crowd.standSeconds, the groan over groanSeconds, the cheer wave sweeps the stands once
  state.stand=Math.max(0,(state.stand||0)-dt/SHOW.crowd.standSeconds);state.groan=Math.max(0,(state.groan||0)-dt/SHOW.crowd.groanSeconds);
  if(state.waveT!=null){state.waveT+=dt/SHOW.crowd.waveSeconds;if(state.waveT>=1)state.waveT=null;}
  const mood=show?{stand:state.stand,groan:state.groan,waveOn:state.waveT==null?0:1,waveX:state.waveT==null?-999:lerp(-SHOW.crowd.waveSpan/2,SHOW.crowd.waveSpan/2,state.waveT)*(state.waveDir||1)}:null;
  if(crowd)crowd.update(dt,state.cheer||0,mood);else models.crowdV5?.update(dt,state.cheer||0);state.cheer=Math.max(0,(state.cheer||0)-dt*0.5);
  // the automatic replay computes the live camera itself (showCamera): one follow step per frame, on the live snapshot only
  const snapped=state.snap;
  let directed=false;
  if(state.override){camera.position.copy(state.override.pos);camera.fov=state.override.fov||camera.fov;camera.updateProjectionMatrix();camera.lookAt(state.override.look);}
  else if(director&&!state.replay){if(state.snap){director.reset();state.snap=false;}director.apply(camera,s,dt,ball.position);directed=true;} // the visible ball (after the hands, the dribble and the handoff)
  else if(!state.replay?.show)cameraFor(pacer&&!state.replay?hoopsCameraState(prev,cur,alpha):s,dt);
  if(state.replay?.show&&!state.override)showCamera(state.replay,s,cur,presentationDt);
  else if(state.replay?.dunk&&!vfx.reducedMotion&&!state.override)replayCamera(state.replay,cur,dt);
  const feedback=feel.update(presentationDt,s);
  if(!state.override&&!directed){if(!state.replay)camera.fov+=feedback.fov;camera.updateMatrixWorld();const e=camera.matrixWorld.elements,depth=Math.max(1,camera.position.distanceTo(ball.position)),span=2*depth*Math.tan(camera.fov*Math.PI/360);camera.position.x+=(e[0]*feedback.x+e[4]*feedback.y)*span;camera.position.y+=(e[1]*feedback.x+e[5]*feedback.y)*span;camera.position.z+=(e[2]*feedback.x+e[6]*feedback.y)*span;camera.updateProjectionMatrix();}
  // frame pacing: the final live camera, before culling/LOD and the draw; a replay, an override, a snap or the planned score cut own the camera unfiltered
  if(pacer){if(state.override||state.replay||state.cut||snapped)pacer.reset();else pacer.apply(camera,dt,pacingCutKey(cur));}
  if(courtLights&&!state.override&&!state.replay&&!directed&&!state.cut)courtLights.frame(camera);
  models.arenaV8?.update(camera,now/1000,presentationDt||dt||1/60,state.cheer||0,mood);
  if(basketMotion)basketMotion.update(state.replay?s.tick:lerp(p0?.tick??s.tick,s.tick,alpha));
  // v24.1 3D fans: the budget follows the quality tier and the hall's level (its governor steps down on slow frames); no budget = the cards again
  if(crowd3d){
   const budget=state.crowdCards?null:crowd3dApi.hoopsCrowdBudget({mode:crowdMode,quality,arenaLod:models.arenaV8?.lod??0});
   if(budget&&!crowdCards)crowdCards=crowd3dApi.hideCardsUnder(THREE,models.arenaV8.spectators,crowd3d.seats);
   else if(!budget&&crowdCards){crowdCards.restore();crowdCards=null;}
   crowd3d.update({seconds:now/1000,celebration:show?(mood?.stand||0):(state.cheer||0)*.85,ballPosition:ball.position,camera,budget,reducedMotion:vfx.reducedMotion});
  }
  // the referee follows the live ball (hidden during a replay: he is not in the recording)
  referee?.update(presentationDt||dt,{ball:ball.position,visible:!state.replay});
  vfx.update(dt,{ball,camera,snapshot:s,replaying:!!state.replay});
  // metrics: `calls`/`triangles` stay the main pass (comparable with earlier measurements; three.js
  // resets its counters after the shadow pass); the reflection pass is counted separately
  // the mirrored pass runs every V.reflEvery-th frame (default 2): the picture is soft anyway, and
  // the skinned players are the whole cost of the pass; the shadow map refreshes with it
  if(reflection){renderer.shadowMap.needsUpdate=true;if(state.frames%(V.reflEvery??2)===0){renderer.info.reset();reflection.update(camera);state.reflCalls=renderer.info.render.calls;state.reflTris=renderer.info.render.triangles;}}
  if(!rqw?.draw(scene,camera,outlinePlan.map(o=>o.root)))renderer.render(scene,camera);
  if(state.replay?.complete){const r=state.replay,done=r.done;state.replay=null;if(r.show)showCounts.autoReplaysDone++;done?.();}
  state.lastFrameMs=performance.now()-t0;if(!state.frames)loadTimes.firstFrame=Math.round(state.lastFrameMs);state.frames++;
 }

 function replayFrame(dt){
  const r=state.replay;r.wallElapsed=(r.wallElapsed||0)+dt;
  if(r.show){
   // the automatic replay: the two-angle cut over the recording; a tap jumps to the blend back (skipWall), never to live
   if(r.skip){r.wallElapsed=skipWall(r.timeline,r.wallElapsed);r.skip=false;}
   const seg=segmentAt(r.timeline,r.wallElapsed);r.seg=seg;r.scale=seg.scale;r.complete=seg.done;
   return r.frames[clamp(Math.round(seg.t*config.replay.hz),0,r.frames.length-1)];
  }
  const contactTime=vfx.cameraTrack.entry.durationSeconds+vfx.cameraTrack.replayContactPathTime;
  if(r.dunk&&r.elapsed>=contactTime&&r.contactWall==null)r.contactWall=r.wallElapsed;
  r.scale=r.dunk?(r.contactWall==null?1:sampleHoopsReplayScale(feel.profile.events.dunk,(r.wallElapsed-r.contactWall)*1000)):r.speed;
  r.elapsed+=dt*(r.dunk?r.scale:1);
  let i;
  if(r.dunk){
   const contact=vfx.cameraTrack.entry.durationSeconds+vfx.cameraTrack.replayContactPathTime;
   const end=vfx.cameraTrack.durationSeconds;
   i=r.elapsed<=contact?lerp(r.first,r.contact,clamp(r.elapsed/contact,0,1)):lerp(r.contact,r.frames.length-1,clamp((r.elapsed-contact)/(end-contact),0,1));
   r.complete=r.elapsed>=end;
  }else{r.t+=dt*r.speed;i=r.t*config.replay.hz;r.complete=i>=r.frames.length-1;}
  return r.frames[clamp(Math.floor(i),0,r.frames.length-1)];
 }
 function replayCamera(r,live,dt){
  cameraFor(live,dt);
  const track=vfx.cameraTrack,entry=track.entry.durationSeconds,exit=track.exit.durationSeconds;
  const pose=vfx.sampleDunkCamera(clamp(r.elapsed-entry,0,track.pathDurationSeconds),r.side);
  replayCam.position.fromArray(pose.position);replayTarget.fromArray(pose.target);replayCam.lookAt(replayTarget);
  const fov=state.landscape?pose.fov:Math.max(62,pose.fov);
  if(r.elapsed<entry){const w=smootherstep(r.elapsed/entry);camera.position.copy(r.entry.position).lerp(replayCam.position,w);camera.quaternion.copy(r.entry.quaternion).slerp(replayCam.quaternion,w);camera.fov=lerp(r.entry.fov,fov,w);}
  else if(r.elapsed>track.durationSeconds-exit){const w=smootherstep((r.elapsed-track.durationSeconds+exit)/exit);camera.position.lerp(replayCam.position,1-w);camera.quaternion.slerp(replayCam.quaternion,1-w);camera.fov=lerp(fov,camera.fov,w);}
  else{camera.position.copy(replayCam.position);camera.quaternion.copy(replayCam.quaternion);camera.fov=fov;}
  camera.updateProjectionMatrix();
 }

 /** The automatic replay's camera: a hard cut into the low baseline angle, a hard cut to the slow-motion chase on the scorer,
  * then a blend into the live camera over the last segment. The angles track the recorded scorer with a soft follow. */
 const showPose={pos:new THREE.Vector3(),look:new THREE.Vector3()};
 function showCamera(r,frame,live,dt){
  const seg=r.seg||segmentAt(r.timeline,0),scorer=frame.players.find(p=>p.id===r.trigger.playerId)||null;
  cameraFor(live,dt);
  if(seg.cam==='back'){
   const w=backBlend(seg.u);camera.position.lerp(r.last.pos,1-w);camera.quaternion.slerp(r.last.quat,1-w);camera.fov=lerp(r.last.fov,camera.fov,w);
   camera.updateProjectionMatrix();return;
  }
  const want=r.trigger.cam==='broadcast'?broadcastReplayCamera(scorer,r.side,court,{landscape:state.landscape}):seg.cam==='chase'?chaseCamera(scorer,r.side,court,{landscape:state.landscape}):baselineCamera(scorer,r.side,court,{landscape:state.landscape});
  // cut: the first frame of a segment jumps, the following frames follow the scorer softly (a camera operator, not a tripod)
  const k=r.segCam!==seg.cam?1:1-Math.exp(-dt*(seg.cam==='chase'?6:4));r.segCam=seg.cam;
  showPose.pos.set(want.pos[0],want.pos[1],want.pos[2]);showPose.look.set(want.look[0],want.look[1],want.look[2]);
  if(k>=1){replayCam.position.copy(showPose.pos);replayTarget.copy(showPose.look);replayCam.fov=want.fov;}
  else{replayCam.position.lerp(showPose.pos,k);replayTarget.lerp(showPose.look,k);replayCam.fov=lerp(replayCam.fov,want.fov,k);}
  replayCam.lookAt(replayTarget);
  camera.position.copy(replayCam.position);camera.quaternion.copy(replayCam.quaternion);camera.fov=replayCam.fov;camera.updateProjectionMatrix();
  r.last.pos.copy(camera.position);r.last.quat.copy(camera.quaternion);r.last.fov=camera.fov;
 }

 function effects(events,snapshot){
  vfx.effects(events,snapshot||state.lastSnapshot);
  feel.effects(events,snapshot||state.lastSnapshot);
  const snap=snapshot||state.lastSnapshot,triggers=show?replayTriggers(events,snap,{userTeam}):[];
  basketMotion?.effects(events,snap);
  ballFeel?.effects(events,snap);
  for(const e of events){
   referee?.event(e);
   if(e.playerId&&(e.type!=='control'||(snapshot||state.lastSnapshot)?.players.find(p=>p.id===e.playerId)?.team!==(snapshot||state.lastSnapshot)?.possession))avatars.get(e.playerId)?.event(e);
   if(e.type==='final'&&snapshot){const winner=e.won?0:1;for(const p of snapshot.players)if(p.team===winner)avatars.get(p.id)?.event('result_success');}
   if(!vfx.reducedMotion&&e.type==='shotStart'&&(e.shotType==='dunk'||e.shotType==='layup'))state.punch=e.shotType==='dunk'?1:0.6;
   if(e.type==='score'){if(!polish.net&&!ballFeel)for(const n of dyn.nets)n.swing=1;state.cheer=1;if(e.shotType==='dunk'&&!vfx.reducedMotion)state.shake=1;crowd3d?.onBasket({seconds:performance.now()/1000,team:e.team});}
   if(!vfx.reducedMotion&&(e.type==='block'||e.type==='contact'&&e.what==='rim'&&e.speed>3))state.shake=Math.max(state.shake,0.4);
   if(!show||!snap)continue;
   // show: the nearest teammate and the dunked-on defender react, the losers at the final (2.2 s clips, view only, the engine clock runs on)
   // the dunked-on defender is usually still landing his block (an act clears a reaction): his 'disappointed' waits 0.7 s
   for(const c of castCelebration(e,snap,{userTeam})){if(c.clip==='disappointed')state.casts.push({due:performance.now()+700,...c});else avatars.get(c.playerId)?.event({type:'celebrate',clip:c.clip});showCounts.casts++;}
   const mood=crowdReaction(e,{userTeam,triggers});
   if(mood){state.stand=Math.max(state.stand||0,mood.stand);state.groan=Math.max(state.groan||0,mood.groan);if(mood.wave&&state.waveT==null){state.waveT=0;state.waveDir=(snap.dir?.[e.team]??1);}}
   if(e.type==='score'&&e.shotType!=='ft'){
    // the slam itself gets a second, shorter lens punch; every made basket cuts to the baseline angle for 0.4 s (landscape broadcast only)
    if(e.shotType==='dunk'&&!vfx.reducedMotion)state.punch=Math.max(state.punch||0,0.7);
    if(!director&&!vfx.reducedMotion&&state.landscape&&(V.mode||'broadcast')==='broadcast'&&!state.replay){
     const scorer=snap.players.find(p=>p.id===e.playerId),side=snap.dir?.[e.team]??1,pose=baselineCamera(scorer,side,court,{landscape:true});
     replayCam.position.set(pose.pos[0],pose.pos[1],pose.pos[2]);replayTarget.set(pose.look[0],pose.look[1],pose.look[2]);replayCam.lookAt(replayTarget);
     state.cut={t:0,pos:replayCam.position.clone(),quat:replayCam.quaternion.clone(),fov:pose.fov};showCounts.liveCuts++;
    }
   }
  }
 }

 function screenBasis(){
  // court directions for the joystick: screen right / screen up projected on the floor
  camera.updateMatrixWorld();const e=camera.matrixWorld.elements;
  let rx=e[0],rz=e[2],ux=-e[8],uz=-e[10];
  const rl=Math.hypot(rx,rz)||1,ul=Math.hypot(ux,uz)||1;
  return {rx:rx/rl,rz:rz/rl,ux:ux/ul,uz:uz/ul};
 }
 function project(x,y,z,out={}){v.set(x,y,z).project(camera);out.x=(v.x+1)/2*state.w;out.y=(1-v.y)/2*state.h;out.visible=v.z<1&&v.z>-1;return out;}
 function metrics(){const i=renderer.info.render;let vis=0;for(const a of avatars.values())if(a.root.visible)vis++;return {calls:i.calls,triangles:i.triangles,frameMs:+state.lastFrameMs.toFixed(2),players:vis,avatars:avatars.size,pending:pending.length,crowd:crowd?.count||models.crowdV5?.count||models.arenaV8?.crowdCount||0,crowdLevel:models.crowdV5?.level??models.arenaV8?.lod??null,v5:!!models.v5,v8:!!models.v8,v8Motion:!!assets.v8,tall:!!assets.tall,quality,textures:renderer.info.memory.textures,geometries:renderer.info.memory.geometries,landscape:state.landscape,dpr:renderer.getPixelRatio(),bufferWidth:canvas.width,bufferHeight:canvas.height,style:'v2-broadcast',polish,characterVersion:assets.athlete?10:assets.tall?9:assets.v7?7:assets.v2?2:assets.v4?4:1,athleteBody:!!assets.athlete,motionSource:assets.motionSource||null,dunks:assets.dunks||null,retargetMs:assets.retargetMs??null,lods:[...avatars.values()].filter(a=>a.root.visible).map(a=>a.lod??0),arenaSource:models.venue,crowd3d:!!models.crowd3d,v4Fallbacks:fallbacks.slice(),clipCount:assets.clips.size,loadTimes,arenaVersion:models.version,baked:models.baked,reflection:reflection?{...reflection.size,calls:state.reflCalls||0,triangles:state.reflTris||0}:null,feel:feel.metrics(),vfx:vfx.metrics(),...(ballFeel?{ballFeel:ballFeel.metrics()}:null),show:show?{...showCounts,stand:+(state.stand||0).toFixed(2),groan:+(state.groan||0).toFixed(2),wave:state.waveT!=null,cut:!!state.cut}:null,motion:[...avatars.values()].filter(a=>a.root.visible).map(a=>a.motionState),
  v241:{flags:hoopsV241Flags(search),crowd3d:{...crowd3dState,...(crowd3d?crowd3d.metrics:{}),visible:!!crowd3d?.visible,cardsHidden:crowdCards?.hidden||0},bodyV2:!!assets.bodyV2,motionV13:assets.motionV13||null,referee:{...refereeState,...(referee?{...referee.metrics,x:+referee.x.toFixed(2),gesture:referee.gesture}:{})}}};}
 function startReplay(frames,done,speed=0.6){
  if(!frames?.length)return false;
  let shooter=null,side=1,start=0,contact=0,best=Infinity;
  for(let i=0;i<frames.length;i++)for(const p of frames[i].players)if(p.act==='shoot'&&p.shotType==='dunk'){if(shooter!==p.id){shooter=p.id;start=i;best=Infinity;}side=frames[i].dir[p.team];const b=frames[i].ball,d=Math.hypot(b.x-side*court.rimX,b.y-court.rimY,b.z);if(d<best){best=d;contact=i;}}
  state.replay={frames,t:0,elapsed:0,speed,done,dunk:!!shooter&&!vfx.reducedMotion,contact,first:Math.max(start,contact-90),side,entry:{position:camera.position.clone(),quaternion:camera.quaternion.clone(),fov:camera.fov}};return true;
 }
 /** The automatic replay (show): the recorded frames with the two-angle cut around the contact frame of `trigger`'s shot. */
 function startShowReplay(frames,trigger,done){
  if(!show||!frames?.length||!trigger)return false;
  const hz=config.replay.hz,contact=contactFrame(frames,trigger,hz),timeline=cutTimeline(contact/hz,(frames.length-1)/hz,trigger.cut||SHOW.cut);
  if(timeline.wall<0.5)return false;
  const side=frames[contact].dir?.[trigger.team]??1;
  state.cut=null;
  state.replay={show:true,frames,trigger,timeline,side,wallElapsed:0,elapsed:0,t:0,speed:1,scale:1,done,seg:null,segCam:null,last:{pos:camera.position.clone(),quat:camera.quaternion.clone(),fov:camera.fov}};
  showCounts.autoReplays++;return true;
 }
 function skipReplay(){const r=state.replay;if(!r?.show||r.seg?.cam==='back')return false;r.skip=true;showCounts.skipped++;return true;}
 function dispose(){
  viewDisposed=true;rqw?.dispose();outlines?.dispose();crowd3d?.dispose();crowd3d=null;referee?.dispose();referee=null;
  ballFeel?.dispose();ballFeel=null;
  for(const av of avatars.values())av.dispose();assets.dispose();models.dispose();vfx.dispose();feel.dispose();reflection?.dispose();
  releaseScene(scene);envTarget.dispose();
  // v25.10: PMREM before the renderer, then hand the game's context back (the canvas outlived the match with its context open).
  // Only on a normal end: the load-failure path keeps the canvas for "retry". `?leakFix=0` = as before.
  if(LEAK_FIX){pm.dispose();renderer.dispose();if(!renderer.getContext().isContextLost())renderer.forceContextLoss();}
  else{renderer.dispose();pm.dispose();}
 }
 function setCameraOverride(pos,look,fov){state.override=pos?{pos:new THREE.Vector3(pos.x,pos.y,pos.z),look:new THREE.Vector3(look.x,look.y,look.z),fov}:null;}
 /** Measurement only (tools/hoops-v241-perf.mjs): true shows the v24 cards in place of the 3D fans on the next frame, false gives them back. */
 function showCrowdCards(value){state.crowdCards=!!value;}
 return {setPaused(value){if(value)feel.pause();pacer?.reset();},get pacing(){return pacer?pacer.metrics():{enabled:false};},get director(){return director?director.metrics():{enabled:false};},setKit(team,kit){if(kitsV2)return;kits.set(team,kit);for(const p of teams[team].players)avatars.get(p.id)?.applyKit(kit);},snapCamera(){state.snap=true;},setCameraOverride,showCrowdCards,render,resize,effects,screenBasis,project,metrics,startReplay,startShowReplay,skipReplay,dispose,get replaying(){return !!state.replay;},get replayInfo(){const r=state.replay;return r?{show:!!r.show,reason:r.trigger?.reason||null,cam:r.seg?.cam||null,scale:r.scale??1,wall:r.wallElapsed||0,frames:r.frames.length,contact:r.timeline?.contactT??null,total:r.timeline?.wall??null}:null;},get show(){return show;},renderer,scene,camera,avatars,reflection,get celebrationSeconds(){return vfx.reducedMotion?0:vfx.celebrationSeconds;}};
 }catch(error){
  loadingFeel?.dispose();loadingVfx?.dispose();loadingAssets?.dispose();loadingModels?.dispose();releaseScene(loadingScene);loadingEnv?.dispose();loadingPm?.dispose();renderer.dispose();if(LEAK_FIX&&isAborted())loseContext(renderer);throw error;
 }
}

async function buildCrowd(spots,url,grid,quality){
 const tex=await new THREE.TextureLoader().loadAsync(url);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4;
 const [cols,rows]=grid,people=cols*rows/2;
 const pick=quality>=2?spots:spots.filter((_,i)=>i%2===0);
 const geo=new THREE.PlaneGeometry(0.62,0.93);geo.translate(0,0.43,0);
 // spectators sit in the dark beyond the court light: a cooler, dimmer tint than the players,
 // and each row further back is darker again (stadium falloff), with a little per-seat variation
 const mat=new THREE.MeshBasicMaterial({map:tex,color:'#7c86a0',transparent:false,alphaTest:0.5,side:THREE.DoubleSide});
 const cell=new Float32Array(pick.length*2),shade=new Float32Array(pick.length);
 geo.setAttribute('cell',new THREE.InstancedBufferAttribute(cell,2));geo.setAttribute('shade',new THREE.InstancedBufferAttribute(shade,1));
 mat.onBeforeCompile=sh=>{
  sh.uniforms.uGrid={value:new THREE.Vector2(cols,rows)};sh.uniforms.uCheer={value:0};sh.uniforms.uStand={value:0};sh.uniforms.uGroan={value:0};mat.userData.sh=sh;
  // show moods: standing lifts and stretches the upper body (everyone switches to the arms-up cell), a groan slumps it
  sh.vertexShader=sh.vertexShader.replace('#include <uv_pars_vertex>','#include <uv_pars_vertex>\nattribute vec2 cell;attribute float shade;uniform vec2 uGrid;uniform float uCheer;uniform float uStand;uniform float uGroan;varying vec2 vCellUv;varying float vShade;')
   .replace('#include <uv_vertex>','#include <uv_vertex>\nfloat cheering=step(fract(cell.y*7.31),uCheer+uStand);float idx=cell.x*2.0+cheering;float col=mod(idx,uGrid.x);float row=floor(idx/uGrid.x);vCellUv=vec2((col+uv.x)/uGrid.x,1.0-(row+1.0-uv.y)/uGrid.y);vShade=shade;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nfloat crowdUp=smoothstep(0.1,0.9,uv.y);transformed.y+=(uStand*0.14-uGroan*0.06)*crowdUp;');
  sh.fragmentShader=sh.fragmentShader.replace('#include <map_pars_fragment>','#include <map_pars_fragment>\nvarying vec2 vCellUv;varying float vShade;').replace('#include <map_fragment>','vec4 sampledDiffuseColor=texture2D(map,vCellUv);diffuseColor*=sampledDiffuseColor;diffuseColor.rgb*=vShade;');
 };
 const mesh=new THREE.InstancedMesh(geo,mat,pick.length);
 const m=new THREE.Matrix4(),q=new THREE.Quaternion(),e=new THREE.Euler(),sc=new THREE.Vector3();
 let a=12345;const r=()=>{a=(a*1103515245+12345)>>>0;return a/4294967296;};
 pick.forEach((s,i)=>{
  e.set(0,s.face,0);q.setFromEuler(e);const k=0.92+r()*0.16;sc.set(k,k,k);
  m.compose(new THREE.Vector3(s.x+(r()-0.5)*0.08,s.y,s.z),q,sc);mesh.setMatrixAt(i,m);
  cell[i*2]=Math.floor(r()*people);cell[i*2+1]=r();shade[i]=(1-Math.min(0.45,(s.row||0)*0.07))*(0.82+r()*0.18);
 });
 mesh.receiveShadow=false;mesh.castShadow=false;
 return {mesh,count:pick.length,update(dt,cheer,mood){const sh=mat.userData.sh;if(!sh)return;sh.uniforms.uCheer.value=cheer*0.85;sh.uniforms.uStand.value=mood?.stand||0;sh.uniforms.uGroan.value=mood?.groan||0;}};
}

function blobTexture(size=128){
 const c=typeof OffscreenCanvas!=='undefined'?new OffscreenCanvas(size,size):Object.assign(document.createElement('canvas'),{width:size,height:size}),g=c.getContext('2d');
 const gr=g.createRadialGradient(size/2,size/2,0,size/2,size/2,size/2);gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(0.45,'rgba(255,255,255,0.75)');gr.addColorStop(1,'rgba(255,255,255,0)');
 g.fillStyle=gr;g.fillRect(0,0,size,size);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;
}
