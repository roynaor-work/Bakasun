import {kidUx,kidUxStyle} from '../kid-ux.mjs?v=island-v2-20261107-43';
import {quietMark,quietUiOn} from './quiet-ui-a.mjs?v=island-v2-20261107-43';
import {createSoccerDesignAudio} from './soccer-design-audio.mjs';
import {actionIcon} from './soccer-icons.mjs?v=island-v2-20261107-43';
import {createSoccer} from './soccer.mjs?v=island-v2-20261107-43';
import {soccerShotIcon} from './soccer-presentation.mjs?v=island-v2-20261107-43';
import {aerialMeet,SOCCER_LOB} from './soccer-v23.mjs?v=island-v2-20261107-43';
/** Air v23 prompt: a high ball the controlled player can meet within the header window. */
const airPromptMeet=s=>{const p=s.players[s.controlled];return Boolean(p&&aerialMeet(p,s.ball,{aerial:{minHeight:.8,maxHeight:2.4,reach:1.9},physics:{ballRadius:.11},ball:{gravity:12}},{horizon:SOCCER_LOB.promptSeconds,speed:5.6}));};
import {stageObjective} from './soccer-campaign.mjs?v=island-v2-20261107-43';
import {sportsHudOn,mountSportsHud,sportsHudCss,soccerHudModel,sportsHudSoccerContract} from './sports-hud.mjs?v=island-v2-20261107-43';
import {createSoccerPenalties} from './soccer-penalties.mjs?v=island-v2-20261107-43';
import {createSoccerDrill} from './soccer-drill.mjs?v=island-v2-20261107-43';
import {createSoccerView} from './soccer-view.mjs?v=island-v2-20261107-43';
import {createControls} from './controls.mjs?v=island-v2-20261107-43';
import {withSoccerV7Kits} from './soccer-v7.mjs';
import {soccerViewConfig} from '../activity/soccer-team.mjs?v=island-v2-20261107-43';
import {gameContext} from './context.mjs?v=island-v2-20261107-43';
import {expandSoccerConfig} from './soccer-squad.mjs';
import {soccerMotionLoadReport} from './soccer-design-character.mjs';
import {applySoccerTeams,resolveSoccerTeams,SOCCER_PRODUCT_TEAMS} from './soccer-teams.mjs';
import {createSoccerTelemetry} from './soccer-telemetry.mjs';
import {manualReportLines} from '../ui/load-report.mjs?v=island-v2-20261107-43';
import {loadSoccerDesignContracts} from './soccer-design-contracts.mjs';
import {LEAK_FIX} from './leak-fix.mjs';
import {createSoccerDesignInput,soccerDesignControlPlan,soccerDesignControlState,applySoccerDesignLayout,soccerPadRect} from './soccer-design-controls.mjs';
import {soccerShowEnabled} from './soccer-show.mjs';
import {applySoccerPitchV23,applySoccerControlV23,soccerAirVersion} from './soccer-v23.mjs?v=island-v2-20261107-43';
// Soccer full (14/11): 11 against 11 on the 105 x 68 m pitch, the radar in the corner, the advantage call. `?soccerFull=0` = the v24 small match.
import {soccerFullEnabled,applySoccerFull,soccerRadarLayout,drawSoccerRadar} from './soccer-full.mjs?v=island-v2-20261107-43';
// v24.1 (14/11): no radar (Roy: "לא צריך אחד כזה", `?soccerRadar=1` brings it back); volley / header / scissor on the kick and fourth buttons.
import {soccerRadarEnabled,soccerAirChoiceEnabled,SOCCER_AIR_LABELS} from './soccer-r241.mjs?v=island-v2-20261107-43';
// v24.9 (soccer-r249.mjs, `?soccerV249=0` = v24.8): closer camera and brighter markers, no text pill for ordinary touches, the stage card steps aside.
import {applySoccerV249View,soccerHud249Enabled,soccerCueShown,SOCCER_V249} from './soccer-r249.mjs';
// v25.0 (soccer-r250.mjs, `?soccerV250=0` = v24.9): closer camera, taps on the pitch (pass to a team-mate, into space, select in defence), aimed set pieces.
import {applySoccerV250View,soccerTap250Enabled,soccerTapMate,soccerIsTap} from './soccer-r250.mjs';
import {applyReadablePlayersSoccer} from './readable-players.mjs';
import {adaptSoccer} from './adaptive-ease.mjs?v=island-v2-20261107-43';
// ?kidsControls=1 (Codex kids-controls-v1): touch assistance by age, off by default.
import {kidsControls, soccerControlContract, soccerStickConfig, mountTouchCue} from './kids-controls.mjs?v=island-v2-20261107-43';
const searchFor = ctx => ctx.kidsSearch ?? globalThis.location?.search;

/** Native focused buttons support the same hold/release contract as touch.
 * This adapter is soccer-only; the shared pointer/arrow controls stay separate. */
export function createSoccerButtonInput({buttons,enabled=()=>true,onGesture=()=>{},onCancel=()=>{},signal}){
  const states=Object.entries(buttons).map(([action,node])=>({action,node,key:null,pulse:false})),options={signal};
  function reset(){let changed=false;for(const state of states){changed=changed||state.key!==null||state.pulse;state.key=null;state.pulse=false;state.node.classList.remove('held');}if(changed)onCancel();}
  for(const state of states){
    const {node}=state;
    node.addEventListener('keydown',event=>{
      if(!['Space','Enter'].includes(event.code)||!enabled())return;
      event.preventDefault();
      if(event.repeat||state.key!==null)return;
      state.key=event.code;state.pulse=true;node.classList.add('held');onGesture();
    },options);
    node.addEventListener('keyup',event=>{
      if(event.code!==state.key)return;
      event.preventDefault();state.key=null;node.classList.remove('held');
    },options);
    node.addEventListener('click',event=>{
      // Pointer input already belongs to its recognizer. A detail-zero click is
      // native keyboard/assistive activation, without inventing pointer events.
      if(event.detail!==0||event.pointerType||!enabled()||state.key!==null)return;
      state.pulse=true;onGesture();
    },options);
    node.addEventListener('blur',()=>{if(state.key!==null||state.pulse)reset();},options);
  }
  const doc=states[0]?.node.ownerDocument;
  doc?.defaultView?.addEventListener('blur',reset,options);
  doc?.addEventListener('visibilitychange',reset,options);
  return {reset,sample(base={}){for(const state of states){if(state.key!==null||state.pulse)base[state.action]=true;state.pulse=false;}return base;}};
}

/** Visible names must follow actual model actions, including a keeper in possession. */
export function soccerActionLabels(state,config){
  const icon=soccerShotIcon(state,config),diving=state.role==='keeper'&&state.ball.owner!==state.controlled;
  return {icon,shot:diving?'soccer.keeperDive':icon==='header'?'soccer.header':state.mode==='defense'?'soccer.slide':'minigame.soccer.shoot',pass:state.mode==='defense'?'soccer.steal':'soccer.pass',switchable:state.role!=='keeper'};
}

/** Uses the island's modal/result lifecycle; owns only this round's renderer and input. */
export function startSoccer(ctx) {
  const kids=kidsControls(searchFor(ctx));
  const {balance:sourceBalance,canvas,controls,status,t}=ctx,fullOn=!ctx.drill&&soccerFullEnabled(),teamsKey=fullOn?'11':resolveSoccerTeams(undefined,SOCCER_PRODUCT_TEAMS);
  const balance=applyReadablePlayersSoccer(applySoccerV250View(applySoccerV249View(applySoccerControlV23(applySoccerPitchV23(expandSoccerConfig(fullOn?applySoccerFull(sourceBalance):applySoccerTeams(sourceBalance,teamsKey)))),ctx.drill?{enabled:false,look:false}:{}),ctx.drill?{enabled:false,saveReplay:false}:{}),ctx.drill?{enabled:false}:{}),hud249=!ctx.drill&&soccerHud249Enabled();
  balance.controls=soccerStickConfig(balance.controls,kids);
  const defaults=gameContext(ctx.engine,ctx.engine.data.config.minigames,ctx.seed??0,'soccer',ctx.level);
  const context={...defaults,...ctx},seed=context.seed>>>0,viewConfig=withSoccerV7Kits(soccerViewConfig(context,balance)),{team,opponent}=viewConfig;
  let model=(context.drill?createSoccerDrill:createSoccer)({config:context.drill?balance:adaptSoccer(balance,context.difficulty,ctx.adaptive),kind:context.drill,stage:context.level,seed,random:context.random,team,difficulty:context.difficulty,card:context.soccerCard,role:context.role,league:!context.drill,kids});
  let storage;try{storage=globalThis.localStorage;}catch{}
  const telemetry=context.drill||kids?null:createSoccerTelemetry({teams:teamsKey,stage:context.level,difficulty:context.difficulty,pitch:[balance.pitch.length,balance.pitch.width]});
  // soccerShow v1 (M4 broadcast): the view holds the model during the replay and the celebration, the audio gets the home/rival goal crowd and the swell.
  // ?sportsAudio=1 (v25.17, off by default): the synthesized kit (sports-audio-wire.mjs) takes the contacts, whistles and crowd; the old crowd loop is not built.
  const showOn=soccerShowEnabled(balance.show?.version),sportsAudio=new URLSearchParams(globalThis.location?.search||'').get('sportsAudio')==='1';
  let audio=sportsAudio?createSoccerDesignAudio({storage,pitchLength:balance.pitch.length,show:showOn,bedEnabled:false}):createSoccerDesignAudio({storage,pitchLength:balance.pitch.length,show:showOn});
  // Air v23 (soccer-v23.mjs): with the ball the switch slot is "הגבהה" (a high pass, like the lofted-kick button of mobile football games:
  // in attack you play the carrier, so a switch has nothing to do); a high ball on its way shows "נגיחה" on the kick button. `?soccerAir=v22`.
  const airOn=soccerAirVersion()==='v23';
  const lobMode=s=>airOn&&!context.drill&&s.role!=='keeper'&&s.phase==='playing'&&s.mode==='attack'&&s.ball.owner===s.controlled&&!s.players[s.controlled]?.hands;
  const airPrompt=s=>airOn&&!context.drill&&s.role!=='keeper'&&s.phase==='playing'&&s.ball.owner===null&&(Boolean(s.headerArm)||Boolean(s.ball.flight||s.ball.y>.6)&&soccerShotIcon(s,balance)!=='header'&&airPromptMeet(s));
  // v24.1 (`?soccerAirChoice=0` = v24): the engine's own choice for the high ball (state.airOptions): {primary, alt} by its height on arrival.
  const airChoiceOn=airOn&&!context.drill&&soccerAirChoiceEnabled();
  const airChoice=s=>airChoiceOn&&s.role!=='keeper'&&s.phase==='playing'&&s.ball.owner===null?s.airOptions||null:null;
  // A press on the fourth button that began as the second choice stays that until the finger lifts (it never turns into a switch).
  let trickAlt=false;
  // Bonus penalties follow every league match; the match result is kept untouched.
  let shootout=null,shootoutWait=0;const penaltiesOn=!context.drill&&!!balance.league?.penalties&&!!balance.league?.leagues?.length;
  let loadNote,loadNoteTimer;
  let view,input,frame,last=0,hud=0,paused=false,disposed=false,handed=true,hudSignature='',mode='',started=false,contracts=null,contractsReady=!canvas,contractsError=null,reported=false;
  /** A short plain-text report of what the match loaded (saved for the soccer menu's
   * "last load report", so a phone test can be pasted into the chat). */
  function saveLoadReport(){
    if(kids)return;
    try{
      const r=view?.report?.();if(!r)return;
      const lines=[`island ${new URL(import.meta.url).searchParams.get('v')||'dev'} · ${new Date().toISOString()}`,`assets ${r.assetStatus} · characters ${r.characters} · scene ${r.scene} · ${r.ms} ms · quality ${r.quality}`,`screen ${innerWidth}x${innerHeight} @${devicePixelRatio} · webgl2 ${r.webgl2} · gpu ${r.gpu||'?'}`,`ua ${navigator.userAgent}`];
      lines.push(soccerMotionLoadReport());if(r.characterError)lines.push('characters fell back: '+r.characterError);if(r.athleteError)lines.push('athlete fell back: '+r.athleteError);if(r.sceneError||r.sceneFailure)lines.push('scene fell back: '+(r.sceneFailure||r.sceneError));
      globalThis.localStorage?.setItem('island.soccer.lastLoadReport',[...lines,...manualReportLines('soccer')].join('\n'));
      if(r.assetStatus!=='ready'||r.characters!=='design-glb-v2'||r.scene!=='design'){const note=element('div','soccer-load-note','הגרפיקה המלאה לא נטענה; דוח הטעינה שמור בתפריט הכדורגל');note.setAttribute('role','status');canvas.after(note);const timer=setTimeout(()=>{note.remove();if(loadNote===note)loadNote=null;},7000);if(LEAK_FIX){loadNote=note;loadNoteTimer=timer;}}
    }catch{}
  }
  const events=new AbortController(),options={signal:events.signal};
  let touchCueTimer;
  events.signal.addEventListener('abort',()=>{clearTimeout(touchCueTimer);if(loadNoteTimer!==undefined){clearTimeout(loadNoteTimer);loadNote?.remove();loadNote=null;}},{once:true});
  function dispose(){if(disposed)return;disposed=true;if(frame!==undefined)cancelAnimationFrame(frame);events.abort();audio.dispose({finish:Boolean(model.result&&!context.drill)});input?.dispose();model.clearInput();view?.dispose();if(canvas)canvas.width=canvas.height=0;}
  function setPaused(value){paused=Boolean(value);audio.setPaused(paused);last=0;input?.setEnabled(!paused&&contractsReady&&!view?.loading()&&(typeof document==='undefined'||!document.hidden));model.clearInput();if(!paused)canvas?.focus();}
  const session={dispose,setPaused,get ready(){return Boolean(view)&&contractsReady&&!view.loading();},get loadFailed(){return contractsError;},get snapshot(){return {...model.snapshot(),team,opponent,paused,disposed,audio:audio.snapshot,contractsStatus:contractsError?'error':contractsReady?'ready':'loading',contractsError,controlsState:input?.snapshot,renderMetrics:view?.metrics()};}};
  if(sportsAudio)import('./sports-audio-wire.mjs').then(async wire=>{const create=await wire.loadSportsKit();if(disposed)return;audio=wire.wrapSoccerAudio(audio,create,{storage,blocked:()=>!view||view.loading()||Boolean(view.hold)||Boolean(view.replaying)});if(paused)audio.setPaused(true);}).catch(error=>console.warn(error));
  if(typeof location!=='undefined'&&new URLSearchParams(location.search).get('dev')==='1')session.debug={get model(){return model;},get view(){return view;},qualitySample:(...args)=>view?.qualitySample(...args),poseCamera:(...args)=>view?.poseCamera(...args)};
  // Engine tests can exercise a full model round without DOM/WebGL.
  if(!canvas)return session;
  const styleURL=new URL('./g3h-soccer.css?v=island-v2-20261107-43',import.meta.url).href;
  if(!document.querySelector('link[data-soccer-style]')){const link=document.createElement('link');link.rel='stylesheet';link.href=styleURL;link.dataset.soccerStyle='';document.head.append(link);}
  if(!document.querySelector('link[data-g3j-soccer-style]')){const link=document.createElement('link');link.rel='stylesheet';link.href=new URL('./g3j-soccer.css?v=island-v2-20261107-43',import.meta.url).href;link.dataset.g3jSoccerStyle='';document.head.append(link);}
  if(!document.querySelector('link[data-soccer-controls-assets]')){const link=document.createElement('link');link.rel='stylesheet';link.href=new URL('./soccer-controls-assets.css',import.meta.url).href;link.dataset.soccerControlsAssets='';document.head.append(link);}
  if(fullOn&&!document.querySelector('link[data-soccer-full]')){const link=document.createElement('link');link.rel='stylesheet';link.href=new URL('./soccer-full.css?v=island-v2-20261107-43',import.meta.url).href;link.dataset.soccerFull='';document.head.append(link);}
  const element=(tag,cls,text)=>{const node=document.createElement(tag);node.className=cls||'';if(text)node.textContent=text;return node;};
  // Quiet screen (?quietUi=0 restores the words): icons and numbers only while the match is played.
  const quiet=quietUiOn();events.signal.addEventListener('abort',quietMark(canvas.closest('.game-screen'),'soccer',quiet),{once:true});
  try {
    document.addEventListener('pointerdown',()=>void audio.unlock(),options);
    const stick=element('div','soccer-joystick');stick.id='joystick';stick.tabIndex=0;stick.setAttribute('aria-label',t('minigame.soccer.joystick'));stick.setAttribute('role','group');
    const zone=element('div','soccer-stick-zone');zone.setAttribute('aria-label',t('minigame.soccer.joystick'));zone.append(stick);const moveHint=element('span','soccer-move-hint',t('minigame.soccer.joystick'));moveHint.setAttribute('aria-hidden','true');zone.append(moveHint);
    const knob=element('span','soccer-knob');knob.id='knob';stick.append(knob);
    const actions=element('div','soccer-actions'),shoot=element('button','primary-button',t('minigame.soccer.shoot'));
    shoot.id='shoot';shoot.type='button';shoot.dataset.gameControl='shoot';
    const pass=element('button','secondary-button'),sprint=element('button','secondary-button soccer-sprint');
    const ring=element('span','soccer-stamina-ring');ring.setAttribute('aria-hidden','true');sprint.append(actionIcon('sprint'),ring);
    const staminaBar=element('span','soccer-stamina-bar'),staminaFill=element('i');staminaBar.setAttribute('aria-hidden','true');staminaBar.append(staminaFill);sprint.append(staminaBar);
    pass.id='pass';sprint.id='sprint';pass.type=sprint.type='button';pass.dataset.gameControl='pass';sprint.dataset.gameControl='sprint';sprint.setAttribute('aria-label',t('soccer.sprint'));
    const meter=element('span','soccer-energy-fill');meter.setAttribute('role','meter');meter.setAttribute('aria-label',t('soccer.energy'));meter.setAttribute('aria-valuemin','0');meter.setAttribute('aria-valuemax','100');const energy=element('div','soccer-energy');energy.append(meter);controls.append(energy);
    const swap=element('button','secondary-button soccer-swap');swap.id='soccer-switch';swap.type='button';swap.append(actionIcon('switch'));swap.setAttribute('aria-label',t('minigame.soccer.switch'));
    const keyName=code=>code==='Space'?'Space':code?.startsWith('Shift')?'Shift':code?.replace(/^Key/,'')||'';
    const labelNode=(node,label,key)=>{const name=element('span','soccer-action-label',label),hint=element('kbd','soccer-action-key',keyName(key));hint.setAttribute('aria-hidden','true');node.append(name,hint);node.setAttribute('aria-keyshortcuts',keyName(key));};
    labelNode(sprint,t('soccer.sprint'),balance.controls.sprintKeys[0]);labelNode(swap,t('minigame.soccer.switch'),balance.controls.switchKey);
    actions.append(shoot,pass,sprint,swap);controls.classList.add('soccer-controls');mountTouchCue(controls,kids);
    // Floating stick: the whole lower-left of the screen is the touch pad (the stick appears under the thumb).
    const pad=element('div','soccer-stick-pad');pad.setAttribute('aria-hidden','true');controls.append(pad,zone,actions);
    for(const node of [shoot,pass,sprint,swap])node.disabled=true;
    // The stick is always on the left half and the actions on the right (Roy, 04/11/2026). A saved
    // 'island.soccer.handed' value is ignored, not deleted.
    const roster=element('div','soccer-scoreboard'),home=element('span','soccer-kit'),away=element('span','soccer-kit'),score=element('span','soccer-score'),homeScore=element('bdi'),awayScore=element('bdi'),clock=element('bdi','soccer-clock');
    roster.setAttribute('aria-label',t('soccer.scoreboard'));roster.setAttribute('role','group');
    for(const [badge,identity]of [[home,team],[away,opponent]]){badge.style.backgroundColor=identity.colors[0];badge.style.borderColor=identity.colors[1];badge.setAttribute('aria-label',t(identity.nameId));}
    score.append(homeScore,awayScore);roster.append(home,score,away,clock);const half=element('bdi','soccer-half');if(showOn)roster.append(half);status.after(roster);status.classList.add('soccer-live-status');canvas.classList.add('soccer-canvas');
    const nodes={pad,stick:zone,primary:shoot,secondary:pass,sprint,trick:swap,pause:canvas.closest('.game-screen')?.querySelector('.game-pause')};
    const autoAim=action=>{const s=model.getState(),p=s.players[s.controlled],target=s.practiceTarget||(s.restart?.type==='corner'?{x:s.attackDir*balance.pitch.length/2-s.attackDir*balance.pitch.penaltyDepth/2,z:0}:null);if(action==='pass'&&!target)return s.moving?{...s.aim}:{x:p.fx,z:p.fz};return {x:(target?.x??s.attackDir*balance.pitch.length/2)-p.x,z:(target?.z??0)-p.z};};
    const layoutControls=()=>{if(!contracts)return;const rect=controls.getBoundingClientRect(),w=rect.width||window.innerWidth,h=rect.height||window.innerHeight,geometry=balance.controls.stick?.[h>w?'padPortrait':'padLandscape']||{widthPct:46,heightPct:60};const layout=applySoccerDesignLayout({root:controls,nodes,contract:contracts.controls,width:w,height:h,rightHanded:handed}),area=soccerPadRect(layout,w,h,geometry);pad.style.width=`${area.width}px`;pad.style.height=`${area.height}px`;ctx.ballPlay?.arrange(nodes,w,h,layoutControls);};
    document.addEventListener('visibilitychange',()=>{last=0;input?.setEnabled(!document.hidden&&!paused&&contractsReady&&!view?.loading());model.clearInput();},options);
    for(const type of ['resize','orientationchange'])window.addEventListener(type,()=>{input?.reset();model.clearInput();layoutControls();},options);
    window.addEventListener('pagehide',()=>ctx.cancel(),options);
    const banner=element('div','soccer-goal-banner','⚽');banner.hidden=true;banner.setAttribute('aria-label',t('soccer.goal'));banner.setAttribute('role','status');canvas.after(banner);
    const phaseBanner=element('div','soccer-phase-banner');phaseBanner.hidden=true;phaseBanner.setAttribute('role','status');canvas.after(phaseBanner);
    const edge=element('span','soccer-edge-arrow','➤');edge.hidden=true;edge.setAttribute('aria-hidden','true');canvas.after(edge);
    if(kidUx('016')){
      kidUxStyle('016',`
        .game-screen[data-game=soccer] .soccer-controls .soccer-actions button:is([data-game-control],#soccer-switch) > .soccer-action-label{
          max-width:100%;font-size:14px!important;line-height:1.15;white-space:normal;text-align:center;
          border-radius:5px;padding:1px 3px;color:#fff;background:#152b33
        }
        .game-screen[data-game=soccer] .soccer-fixture{font-size:14px;white-space:normal;background:#10232c;color:#fff}
        @media(orientation:landscape){
          .game-screen[data-game=soccer] .soccer-fixture{left:auto;right:max(14px,env(safe-area-inset-right));transform:none}
        }
        .game-screen[data-game=soccer] .soccer-fixture .soccer-objective{font-size:14px;color:#f9efd2}
        .game-screen[data-game=soccer] .soccer-fixture .soccer-objective[data-complete=true]{color:#a5e9bd}
        .game-screen[data-game=soccer] .kid-soccer-touch-cue{
          position:absolute;right:max(14px,env(safe-area-inset-right));top:calc(82px + env(safe-area-inset-top));
          z-index:4;border-radius:10px;padding:6px 10px;background:#152b33;color:#fff;font-size:16px;font-weight:700;
          pointer-events:none
        }
        .game-screen[data-game=soccer]:is([data-paused=true],[data-starting=true],[data-orientation-blocked=true]) .kid-soccer-touch-cue{display:none}
      `);
      const cue=element('div','kid-soccer-touch-cue');
      cue.hidden=true;cue.setAttribute('aria-hidden','true');canvas.after(cue);
      let touchId=null;
      actions.addEventListener('pointerdown',event=>{
        if(event.pointerType!=='touch'||paused||touchId!==null)return;
        const target=event.target.closest('button');
        const label=target?.querySelector('.soccer-action-label');
        if(!label||target.disabled||target.getAttribute('aria-disabled')==='true')return;
        clearTimeout(touchCueTimer);touchId=event.pointerId;
        cue.textContent=label.textContent;cue.hidden=false;
      },{...options,capture:true});
      const releaseCue=event=>{
        if(event.pointerId!==touchId)return;
        touchId=null;
        if(event.type==='pointercancel')cue.hidden=true;
        else touchCueTimer=setTimeout(()=>{cue.hidden=true;},650);
      };
      window.addEventListener('pointerup',releaseCue,{...options,capture:true});
      window.addEventListener('pointercancel',releaseCue,{...options,capture:true});
    }
    const fixture=element('div','soccer-fixture'),stageLabel=element('span'),objectiveLabel=element('span','soccer-objective');fixture.append(stageLabel,objectiveLabel);canvas.after(fixture);fixture.hidden=Boolean(context.drill);
    // ?sportsHud=1: the arena board (sports-hud.mjs) over the stage; off = this HUD exactly as before.
    const sportsHud=sportsHudOn()&&canvas.parentElement&&canvas.closest('.game-screen')?mountSportsHud({stage:canvas.parentElement,screen:canvas.closest('.game-screen'),sport:'soccer',doc:document,signal:events.signal,cssHref:sportsHudCss}):null;
    const feedback=element('div','soccer-action-feedback');feedback.hidden=true;feedback.setAttribute('role','status');feedback.setAttribute('aria-live','polite');canvas.after(feedback);let feedbackTime=0;
    // Full match radar (top right): the whole pitch, both teams, the ball, the selected player ringed and what the camera shows; 10 Hz with the HUD.
    const radarSize=balance.full?.radar||{width:132,height:86},radarScale=Math.min(2,globalThis.devicePixelRatio||1),radar=fullOn&&soccerRadarEnabled()?element('canvas','soccer-radar'):null;
    if(radar){radar.width=Math.round(radarSize.width*radarScale);radar.height=Math.round(radarSize.height*radarScale);radar.setAttribute('role','img');radar.setAttribute('aria-label','מפת המגרש: איפה הכדור והשחקנים');canvas.after(radar);}
    const radarContext=radar?.getContext('2d')||null,radarLayout=radar?soccerRadarLayout(radarSize.width,radarSize.height,balance.pitch):null;
    function drawRadar(){
      if(!radarContext)return;const hide=Boolean(view?.replaying||shootout);if(radar.hidden!==hide)radar.hidden=hide;if(hide)return;
      radarContext.setTransform(radarScale,0,0,radarScale,0,0);drawSoccerRadar(radarContext,model.renderState?.()??model.getState(),radarLayout,{colors:[team.colors[0],opponent.colors[0]],frame:view?.groundFrame?.()||null,pitch:balance.pitch});
    }
    const number=id=>model.getState().players[id]?.card?.number??id+1;
    // A short tick on the player's own kick, pass or switch (phones that support it; never required).
    const vibrate=balance.controls.vibrate||{};
    function buzz(event){
      if(event.team===1||event.player!==undefined&&model.getState().players[event.player]?.team===1)return;
      const ms={shot:vibrate.kick,header:vibrate.kick,pass:vibrate.pass,loft:vibrate.pass,switch:vibrate.switch}[event.type];
      if(ms&&!paused)try{navigator.vibrate?.(ms);}catch{}
    }
    function actionFeedback(event){
      // Rules v1: the referee's call shows for both teams (the whistle comes from the audio layer).
      if(event.type==='foul'){feedback.textContent=event.penalty?'עבירה · פנדל':event.advantage?'עבירה · בעיטה חופשית':'עבירה';feedback.dataset.action='foul';feedback.hidden=false;feedbackTime=1.6;return;}
      // Full match: the referee lets play go on after a foul (Law 5); the free kick comes back only if the ball is lost within a few seconds.
      if(event.type==='advantage'){feedback.textContent='יתרון · ממשיכים';feedback.dataset.action='advantage';feedback.hidden=false;feedbackTime=1.6;return;}
      // v25.0: the wall's block shows for both teams; the child's curled shot and his ball into space get a short word.
      if(event.type==='wall-block'){feedback.textContent='החומה חסמה';feedback.dataset.action='blocked';feedback.hidden=false;feedbackTime=1.2;return;}
      if(event.team===1||event.player!==undefined&&model.getState().players[event.player]?.team===1)return;
      if(event.type==='shot'&&event.curl){feedback.textContent='בעיטה מסובבת';feedback.dataset.action='shot';feedback.hidden=false;feedbackTime=1.1;return;}
      if(event.type==='tap-pass'&&event.space){feedback.textContent='כדור לעומק';feedback.dataset.action='pass';feedback.hidden=false;feedbackTime=1;return;}
      if(event.type==='shot'&&event.aerial&&SOCCER_AIR_LABELS[event.aerial]){feedback.textContent=SOCCER_AIR_LABELS[event.aerial];feedback.dataset.action='shot';feedback.hidden=false;feedbackTime=1.1;return;}
      const key={pass:'pass',loft:'loft',shot:'shot',header:'header',clearance:'header',steal:event.won?'steal':'blocked','slide-contact':event.won?'steal':'blocked',possession:'received',switch:'switch','heavy-touch':'heavyTouch',dive:'dive'}[event.type];
      if(!key||!soccerCueShown(key,{enabled:hud249}))return;
      // Ordinary AI touches stay quiet; the selected player's actions get a cue.
      if(event.type==='possession'&&event.player!==model.getState().controlled)return;
      feedback.textContent=t(key==='pass'&&event.target==null?'soccer.pass':`soccer.feedback.${key}`,{number:number(event.target??event.player)});feedback.dataset.action=key;feedback.hidden=false;feedbackTime=1.1;
    }
    // v25.0 taps on the pitch (`?soccerTap250=0`): a short, still touch on the grass or on the stick's pad. On a team-mate: the pass to him (in
    // defence he is selected); on open grass ahead, with the ball: the ball into that space. A drag is the stick as before.
    const tapOn=fullOn&&soccerTap250Enabled(),tapDown=new Map();let tapOrder=null;
    if(tapOn){
      const hx=balance.pitch.length/2,hz=balance.pitch.width/2;
      const onDown=event=>{if(paused||!view||!contractsReady||view.loading()||view.replaying||shootout)return;const node=event.target;if(node!==canvas&&node!==pad&&node!==zone)return;tapDown.set(event.pointerId,{x:event.clientX,y:event.clientY,at:performance.now(),grass:node===canvas});};
      const onUp=event=>{
        const down=tapDown.get(event.pointerId);tapDown.delete(event.pointerId);
        if(!down||event.type==='pointercancel'||paused||!soccerIsTap(performance.now()-down.at,Math.hypot(event.clientX-down.x,event.clientY-down.y)))return;
        const s=model.getState(),playing=s.phase==='playing';if(s.role==='keeper'||!playing&&!(s.phase==='restartReady'&&s.restart?.team===0))return;
        const rect=canvas.getBoundingClientRect(),at={x:down.x-rect.left,y:down.y-rect.top},shown=[],skip=playing?s.controlled:s.restart.player;
        for(const p of s.players){if(p.team!==0||p.role==='keeper'||p.id===skip)continue;const q=view.screenPoint(p.x,.9,p.z);if(q.front)shown.push({id:p.id,x:q.x,y:q.y});}
        const mate=soccerTapMate(shown,at);
        if(mate!==null)tapOrder={mate};
        else if(down.grass&&playing&&s.mode==='attack'&&s.ball.owner===s.controlled){const grass=view.groundPoint(at.x,at.y);if(!grass||Math.abs(grass.x)>hx||Math.abs(grass.z)>hz)return;tapOrder={x:grass.x,z:grass.z};}
        else return;
        const ring=element('span','soccer-tap-ring');ring.setAttribute('aria-hidden','true');ring.style.left=`${down.x}px`;ring.style.top=`${down.y}px`;document.body.append(ring);setTimeout(()=>ring.remove(),420);events.signal.addEventListener('abort',()=>ring.remove(),{once:true});
      };
      window.addEventListener('pointerdown',onDown,{...options,capture:true});window.addEventListener('pointerup',onUp,{...options,capture:true});window.addEventListener('pointercancel',onUp,{...options,capture:true});
    }
    view=createSoccerView({canvas,config:viewConfig,lite:Boolean(ctx.lite),onEdge:point=>{edge.hidden=!point;if(point){edge.style.left=`${point.x}px`;edge.style.top=`${point.y}px`;edge.style.transform=`translate(-50%,-50%) rotate(${point.angle}rad)`;}},onContextLost:()=>{if(!disposed){ctx.onError?.('minigame.soccer.webglError');ctx.cancel();}}});
    const plans=new Map(),icons={shot:'shoot',pass:'pass',sprint:'sprint',slide:'slide',switch:'switch',tackle:'steal',throw:'pass',corner:'pass',short:'pass',goal_kick:'shoot',free_kick:'shoot',dive:'slide',rush:'sprint',roll:'pass',punt:'shoot'};
    function syncControls(s){
      if(!contractsReady||!input)return;
      const key=soccerDesignControlState(s),lob=lobMode(s),prompt=key==='attack'&&!lob&&airPrompt(s),air=key==='attack'&&!lob?airChoice(s):null;
      const cacheKey=key+':'+(s.role==='keeper'?'keeper':'field'),header=key==='attack'&&(air?air.primary==='header':soccerShotIcon(s,balance)==='header'||prompt),signature=cacheKey+':'+header+':'+lob+':'+(air?air.primary+'/'+(air.alt||''):'');
      if(mode===signature)return;mode=signature;
      let plan=plans.get(cacheKey);if(!plan){plan=soccerDesignControlPlan(s,contracts.controls);plans.set(cacheKey,plan);}
      input.setPlan(plan);controls.dataset.mode=s.mode;controls.dataset.controlState=key;controls.setAttribute('aria-label',plan.label);
      for(const slot of ['primary','secondary','sprint','trick']){
        const node=nodes[slot],entry=plan.slots[slot];node.hidden=!entry;node.disabled=!entry||Boolean(entry.disabled);node.setAttribute('aria-disabled',String(node.disabled));
        if(!entry){if(document.activeElement===node)canvas.focus();continue;}
        // v24.1: the kick button shows the first way to meet the high ball (עף / נגיחה), the fourth button the second (נגיחה / עף / מספרת).
        const airKind=air?(slot==='primary'?air.primary:slot==='trick'?air.alt:null):null;
        const isHeader=header&&slot==='primary'&&!airKind,isLob=lob&&slot==='trick',label=airKind?SOCCER_AIR_LABELS[airKind]:isHeader?t('soccer.header'):isLob?'הגבהה':entry.label,icon=airKind||(isHeader?'header':isLob?'lob':icons[entry.id]);
        node.dataset.air=airKind?(slot==='trick'?'alt-'+airKind:airKind):isHeader&&airOn?'header':isLob?'lob':'';
        node.dataset.designAction=entry.id;node.replaceChildren(actionIcon(icon));if(node===sprint)node.append(ring,staminaBar);
        labelNode(node,label,slot==='primary'?balance.controls.kickKey:slot==='secondary'?balance.controls.passKey:slot==='sprint'?balance.controls.sprintKeys[0]:balance.controls.switchKey);
        node.setAttribute('aria-label',airKind||isHeader?label:isLob?'מסירה גבוהה':entry.aria_label||label);
      }
      stick.setAttribute('aria-label',plan.slots.stick?.aria_label||'תנועה');
      if(nodes.pause)nodes.pause.setAttribute('aria-label',contracts.controls.controls.pause.aria_label);
    }
    function updateHud(){
      const s=model.getState(),score=shootout?[shootout.match.goalsFor,shootout.match.goalsAgainst]:s.score,signature=JSON.stringify([score,s.half,!!shootout]);
      if(signature!==hudSignature){hudSignature=signature;status.textContent=t('soccer.liveScore',{team:t(team.nameId),opponent:t(opponent.nameId),goalsFor:score[0],goalsAgainst:score[1],half:s.half});}
      homeScore.textContent=String(score[0]);awayScore.textContent=String(score[1]);
      fixture.hidden=Boolean(context.drill||shootout);
      if(s.campaign&&!context.drill&&!shootout){const objective=stageObjective(s);stageLabel.textContent=s.league?.leagues?t('soccer.league.matchLabel',{league:t(s.league.nameId),match:s.league.match,count:s.league.per}):t('soccer.campaign.stageLabel',{stage:s.stage,name:t(s.campaign.nameId)});objectiveLabel.textContent=quiet?`${Math.min(objective.current,objective.target)}/${objective.target}`:`${t(objective.nameId,{target:objective.target})} · ${Math.min(objective.current,objective.target)}/${objective.target}`;objectiveLabel.dataset.complete=String(objective.complete);}
      const seconds=Math.max(0,Math.floor(s.elapsed));clock.textContent=`${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`;
      if(showOn){const text=quiet?(shootout?'🎯':s.phase==='finished'?'🏁':s.phase==='halftime'?'↔':`${s.half===2?'2':'1'}/2`):shootout?'פנדלים':s.phase==='finished'?'סיום':s.phase==='halftime'?'הפסקה':`מחצית ${s.half===2?'2':'1'}`;if(half.textContent!==text)half.textContent=text;}
      const percent=Math.round(s.sprint.value/s.sprint.capacity*100);meter.setAttribute('aria-valuenow',String(percent));ring.style.setProperty('--stamina',`${percent}%`);sprint.dataset.exhausted=String(s.sprint.locked);sprint.dataset.sprinting=String(s.sprint.active);staminaFill.style.width=`${percent}%`;
      shoot.style.setProperty('--charge',`${s.charging&&s.chargeKind==='shot'?Math.round(s.charge/balance.physics.chargeSeconds*100):0}%`);
      pass.style.setProperty('--charge',`${s.charging&&s.chargeKind==='pass'?Math.round(s.charge/balance.passing.chargeSeconds*100):0}%`);
      syncControls(s);drawRadar();
      if(sportsHud){const o=s.campaign&&!context.drill&&!shootout?stageObjective(s):null;sportsHud.update(soccerHudModel(s,{score,clock:clock.textContent,objective:o&&{current:o.current,target:o.target,complete:o.complete},balance,screenPoint:view.screenPoint&&((x,y,z)=>view.screenPoint(x,y,z)),pitch:balance.pitch}));}


    }
    function tick(at){
      if(disposed)return;
      const dt=last?Math.min((at-last)/1000*(ctx.ballPlay?.pace??1),balance.rules.maxUpdateSeconds):0,frameMs=last?at-last:0;last=at;
      const loading=!contractsReady||view.loading();loader.hidden=!loading; // Never forge asset readiness when contracts or GLB loading fail.
      if(!loading&&!reported){reported=true;saveLoadReport();}
      input?.setEnabled(!paused&&!document.hidden&&!loading);syncControls(model.getState());
      // While the loading panel is up nothing is drawn: rendering the dimmed fallback
      // stadium every frame compiled its shaders for nothing and starved the main
      // thread that decodes the real assets (measured 01/11/2026: 6.7 s to 3.4 s).
      // soccerShow v1: while the view holds (replay, celebration) the model is not stepped and the frame's input is dropped (a tap skips the replay).
      if(!paused&&!document.hidden&&!loading){if(!started){started=true;void audio.unlock();audio.whistle('kickoff',{force:true});}if(dt>0){const sampled=input.sample(model.getState().attackDir);if(lobMode(model.getState())&&sampled.switchPlayer){sampled.lobPressed=true;sampled.switchPlayer=false;}else if(sampled.switchPlayer&&(trickAlt||airChoice(model.getState())?.alt)){trickAlt=true;sampled.airAlt=true;sampled.switchPlayer=false;}if(!sampled.switchPlayer&&!sampled.airAlt)trickAlt=false;if(tapOrder)sampled.tap=tapOrder;if(!view.hold){
        if(ctx.ballPlay&&!shootout)ctx.ballPlay.soccer(sampled,model.getState(),balance);
        model.update(dt,sampled);
      }}view.render(model.renderState?.()??model.getState(),dt,frameMs);hud+=dt;}else if(!loading)view.render(model.renderState?.()??model.getState(),0);
      pad.style.pointerEvents=view.replaying?'none':'';banner.hidden=model.getState().phase!=='goal';
      const s=model.getState();
      const phaseText=s.drill?`${s.drill.attempts+1}/${balance.training.drillAttempts} · ${s.drill.hits}`:view.replaying?(quiet?'⏭':'שידור חוזר · נגיעה במגרש לדילוג'):s.phase.startsWith('restart')?quiet?{throwIn:'🙌',corner:'🚩',goalKick:'🥅',freeKick:'⚽',penalty:'🎯'}[s.restart.type]:(s.restart.aim250?{corner:'🚩 המקל מכוון את ההגבהה',freeKick:'בעיטה חופשית · המקל מכוון'}[s.restart.type]:null)||{throwIn:'🙌',corner:'🚩',goalKick:'🥅',freeKick:'בעיטה חופשית',penalty:'פנדל'}[s.restart.type]:s.phase==='halftime'?'↔':'';
      phaseBanner.hidden=!phaseText;if(phaseBanner.textContent!==phaseText)phaseBanner.textContent=phaseText;const showTag=view.replaying?'replay':'';if(phaseBanner.dataset.show!==showTag)phaseBanner.dataset.show=showTag;
      audio.update(s,view.crowdMood);
      for(const event of model.drainEvents?.()||[]){audio.event(event);actionFeedback(event);buzz(event);telemetry?.event(event);view.noteEvent?.(event);}
      if(!paused&&dt>0)telemetry?.frame(s,dt,frameMs);
      if(!paused){feedbackTime=Math.max(0,feedbackTime-dt);feedback.hidden=feedbackTime<=0;}
      // v24.9: the stage card steps aside once play is on (it is back at every stoppage and on pause).
      if(hud249){const away=!paused&&s.phase==='playing'&&s.halfElapsed>SOCCER_V249.hud.fixtureSeconds&&!view.replaying;if(fixture.classList.contains('soccer-fixture-away')!==away)fixture.classList.toggle('soccer-fixture-away',away);}
      if(hud>=.1){hud=0;updateHud();}
      if(model.result&&!shootout){
        // A short beat after the final whistle before the kicks start; soccerShow v1 lets the winners' finale play first (view.finaleSeconds, 0 when off).
        shootoutWait+=dt;if(shootoutWait<Math.max(penaltiesOn?(balance.league.penalties.delaySeconds??1.2):0,view.finaleSeconds||0)){frame=requestAnimationFrame(tick);return;}
      }
      if(model.result&&penaltiesOn&&!shootout){
        // Full time: three bonus kicks from the spot, same rival keeper and difficulty.
        shootout={match:model.result};model=createSoccerPenalties({config:balance,stage:context.level,seed:(seed^0x5bd1e995)>>>0,team,difficulty:context.difficulty,card:context.soccerCard,league:true});
        if(contracts)model.setDesignTactics?.(contracts.tactics);
        input?.reset();model.clearInput();model.drainEvents();hudSignature='';mode='';audio.whistle('shootout',{force:true});updateHud();frame=requestAnimationFrame(tick);return;
      }
      if(model.result){const m=shootout?shootout.match:model.result;if(!context.drill)ctx.adaptive?.margin(m.goalsFor-m.goalsAgainst);if(telemetry)telemetry.save(storage,telemetry.summary(m));ctx.finish(context.drill?{drill:model.result}:{outcome:m.won?'win':'lose',score:m.goalsFor,performance:m.won?1:0,soccer:m,...(shootout?{penalties:{attempts:model.result.attempts,hits:model.result.hits}}:{})});return;}
      frame=requestAnimationFrame(tick);
    }
    // Kickoff waits for the approved athletes; no old figure is shown meanwhile.
    const loader=element('div','soccer-loading');loader.setAttribute('role','status');loader.setAttribute('aria-label',t('soccer.loading'));canvas.after(loader);
    void loadSoccerDesignContracts().then(data=>{
      if(disposed)return;data=soccerControlContract(data,kids);contracts=sportsHud?sportsHudSoccerContract(data):data;model.setDesignTactics?.(data.tactics);
      input=createSoccerDesignInput({root:controls,nodes,config:balance.controls,interaction:data.interaction,onGesture:()=>void audio.unlock(),onCancel:kind=>kind?model.cancelTouchAction?.(kind):model.clearInput(),autoAim,kids});
      input.setHanded(handed);contractsReady=true;layoutControls();mode='';updateHud();
    }).catch(error=>{
      if(disposed)return;contractsError=String(error?.message||error);contractsReady=false;input?.setEnabled(false);
      loader.dataset.error='true';loader.textContent='טעינת השליטה נכשלה. אפשר לצאת ולפתוח את המשחק מחדש.';loader.setAttribute('role','alert');
      ctx.onError?.('minigame.soccer.webglError');
    });
    updateHud();frame=requestAnimationFrame(tick);queueMicrotask(()=>{if(!disposed)canvas.focus();});
    return session;
  } catch(error){dispose();throw error;}
}
