import {rosterCards} from '../activity/soccer-roster.mjs?v=island-v2-20261107-39';
import {sprintMeterStep} from './soccer-sprint.mjs';
import {inPenaltyArea,keeperSaveChance,rollBall,stealApproach} from './soccer-physics.mjs?v=island-v2-20261107-39';
import {cardEffects} from '../activity/soccer-card.mjs?v=island-v2-20261107-39';
import {pitchCrossing,goalFrameContact} from './soccer-boundary.mjs?v=island-v2-20261107-39';
import {fieldTarget,separatePlayers,selectTeamPass,keeperTarget,hasShootingLane,teamPassPoint,passLaneClearance,meetPoint} from './soccer-tactics.mjs?v=island-v2-20261107-39';
import {aiPassLaneOpen,rivalPassBudget} from './soccer-teamplay.mjs?v=island-v2-20261107-39';
import {shotLift,safeShotAim} from './soccer-shot.mjs?v=island-v2-20261107-39';
import {campaignConfig,createCampaignStats,recordCampaignEvent,leagueMatch} from './soccer-campaign.mjs?v=island-v2-20261107-39';
import {autoSwitchDwell,assistedPassDestination,groundPassSeconds,passExecutionError,selectControlledPlayer,canContactBall,receiveBallMotion,followDribbleBall} from './soccer-assistance.mjs?v=island-v2-20261107-39';
import {loftDestination,safeLoftPoint,createLoftFlight,stepLoftBall,loftReceptionTarget} from './soccer-loft.mjs';
import {expandSoccerConfig,soccerMatchCards,SOCCER_EXTRAS} from './soccer-squad.mjs';
import {compileSoccerTactics} from './soccer-design-tactics.mjs';
import {SOCCER_TACTICS_DATA} from './soccer-tactics-data.mjs';
import {createRestartLayout,restartTarget,restartActionProfile,sampleRestartAction,restartBallPose,restartThrowTarget,createKeeperThrowFlight,puntDestination,createKeeperPuntFlight,restartClipKind} from './soccer-restarts.mjs';
import {resolveSoccerAI} from './soccer-ai-flag.mjs';
import {resolveSoccerRules,slideFoul,foulRestart,penaltySpot,throughBallPoint,throughBallSpeed,throughMeetPoint,aiSlideAim} from './soccer-rules.mjs';
import {resolveSoccerFeel,soccerFeelConfig,feelSwitchDwell} from './soccer-feel.mjs';
import {chooseSlideKind,slideVariant,slideVelocityScale,sweptSlideContact,slideRecoverySeconds} from './soccer-control-depth.mjs';
import {soccerSwitchVersion,switchSnapMotion,goalKickSpot,soccerAirVersion,aerialMeet,headerAim,SOCCER_LOB} from './soccer-v23.mjs?v=island-v2-20261107-39';
import {soccerAdvantage} from './soccer-full.mjs?v=island-v2-20261107-39';
// v24.1 (soccer-r241.mjs): fouls on standing tackles and the carrier's fall or stumble, volley / header / scissor on a high ball, the shorter slide get-up.
import {SOCCER_V249,soccerV249Rules,soccerLungeAllowed,soccerLungeTarget,soccerMagnetSteer,soccerParry,soccerGoTarget} from './soccer-r249.mjs';
// v25.0 (soccer-r250.mjs): team defence, the wall, aimed set pieces, the curled shot, taps on the pitch.
import {SOCCER_V250,soccerV250Rules,soccerDefenceLevel,soccerDefencePlan,soccerWall,soccerWallBlock,soccerCurvedLaunch,soccerCurveIntent,soccerFreeKickAimed,soccerAimStart,soccerAimMove,soccerFreeKickLaunch,soccerTapPass,soccerTapSpace} from './soccer-r250.mjs';
import {soccerLevelV241,SOCCER_LEVEL_V241,soccerV241Rules,soccerAirOptions,soccerAirSteady,soccerAirContact,soccerAirMeet,soccerAirAim,SOCCER_AIR_V241,soccerStandingFoul,soccerFoulRoll,soccerFouledSeconds,SOCCER_FOULS_V241} from './soccer-r241.mjs?v=island-v2-20261107-39';
// ?kidsControls=1 (Codex kids-controls-v1): touch assistance by age, off by default.
import {soccerBuffer, soccerShot} from './kids-controls.mjs?v=island-v2-20261107-39';
// Pure simulation. No browser, Three.js, storage, wall clock or Math.random.
const clamp = (n,a,b) => Math.max(a,Math.min(b,n));
const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
const finite = n => Number.isFinite(n) ? n : 0;
export function seededRandom(seed) {
  let n = Number(seed) >>> 0;
  return () => { n += 0x6D2B79F5; let t=n; t=Math.imul(t^t>>>15,t|1); t^=t+Math.imul(t^t>>>7,t|61); return ((t^t>>>14)>>>0)/4294967296; };
}
export function matchResult({score,stage,seed,elapsed,difficulty}) {
  const [goalsFor,goalsAgainst]=score, won=goalsFor>goalsAgainst;
  return {won,goalsFor,goalsAgainst,stage,stars:won && goalsAgainst===0 ? 3 : won && goalsFor-goalsAgainst>=2 ? 2 : 1,seed,difficulty,durationSeconds:Math.round(elapsed*1000)/1000};
}
export function opponentSettings(config,stage,difficulty) {
  // A league match may sit between two tuned stages: interpolate their rows.
  const at=Math.min(config.stages.length,Math.max(1,finite(stage)||1)),lo=Math.floor(at),hi=Math.min(config.stages.length,lo+1),f=at-lo,A=config.stages[lo-1],B=config.stages[hi-1];
  const original=f?Object.fromEntries(Object.entries(A).map(([k,v])=>[k,typeof v==='number'&&typeof B[k]==='number'?v+(B[k]-v)*f:v])):A,factors=config.difficulties[difficulty];
  if(typeof difficulty!=='string'||!Object.hasOwn(config.difficulties,difficulty))throw Error('Invalid soccer difficulty');
  const scaled={...original};
  for(const key of ['speed','stealRate','accuracy','keeper','tackleReach'])scaled[key]*=factors[key];
  scaled.thinkSeconds/=factors.thinkSeconds;
  return scaled;
}
/** A quick pass leads a teammate; a held pass is a manually aimed cross. */
export function passDestination(state,config,power=0,{snap=false}={}){
 return power*config.passing.chargeSeconds>=config.passing.loftThresholdSeconds?loftDestination(state,config,power,{snap}):assistedPassDestination(state,config,power);
}
export function soccerPassAim(state){return state.passAim?.manual?state.passAim:state.moving?state.aim:state.passAim||state.aim;}
export function canHead(player,ball,config){return canContactBall(player,ball,config,{kind:'head'});}
export function createSoccer({config,seed=1,stage=1,team=config.team,random,difficulty='normal',card,role='field',league=false,aiVersion,rulesVersion,feelVersion,switchVersion,airVersion,v241:v241Option,v249:v249Option,v250:v250Option,kids=null}={}) {
  if (!config?.stages?.length || !Number.isFinite(config.match?.fixedStep) || config.match.fixedStep<=0) throw Error('Invalid soccer config');
  config=expandSoccerConfig(config);
  seed=Number(seed)>>>0; stage=clamp(Math.round(finite(stage))||1,1,30);const leagueStage=stage,ladder=league?leagueMatch(config,stage):null;if(ladder?.leagues)stage=clamp(finite(ladder.tuning)||1,1,30);
  config=campaignConfig(config,stage,ladder);
  const aiV2=resolveSoccerAI(aiVersion)==='v2';
  // Rules v1 (M3): fouls on slide tackles, free kicks, penalties, through balls, rival slides. `?soccerRules=0` = the old match.
  const rulesV1=resolveSoccerRules(rulesVersion)==='v1';
  // Feel v2 (M3, soccer-feel.mjs): receivers and defenders move at a pass release, fast switch after a turnover, lane cover, rival runs.
  // `?soccerFeel=0` = the match as it was. The tactics controller reads the same flag from config.feel.v2.
  const feelV2=resolveSoccerFeel(feelVersion)==='v2',feelCfg=soccerFeelConfig(config);config={...config,feel:{...feelCfg,v2:feelV2}};let turnoverAt=-Infinity;
  // Switch v23 (soccer-v23.mjs): the newly selected player answers a held stick at once. `?soccerSwitch=v22` = as before.
  const switchV23=soccerSwitchVersion(switchVersion)==='v23';let selectedAt=-Infinity;
  // Air v23 (soccer-v23.mjs): a lob button with the ball, a header press kept until a high ball arrives. `?soccerAir=v22` = as before.
  const airV23=soccerAirVersion(airVersion)==='v23';
  // v24.1 (soccer-r241.mjs): in a page on unless `?soccerV241=0` / its own flag; in node off unless asked (every v24 contract stays v24).
  const v241=soccerV241Rules(v241Option),airChoice=v241.air&&airV23,fouls241=v241.fouls&&rulesV1;
  // v24.9 (soccer-r249.mjs, `?soccerV249=0` = v24.8): the tackle lunge, the pull to a loose ball, parried saves, the passer's run, the keeper balance.
  const v249=soccerV249Rules(v249Option),V249=SOCCER_V249;
  // v25.0 (soccer-r250.mjs, `?soccerV250=0` = v24.9), full match only: the second presser, marking and shadowing, the free-kick wall, the aimed
  // free kick and corner, the curled shot, taps on the pitch, the rival keeper's balance.
  const v250=config.full?soccerV250Rules(v250Option):soccerV250Rules(false),V250=SOCCER_V250;
  let order250=null,shot250=null,curveFrom=null,pendingTap=null,lastTap=null,wallIds=null,wallUntil=-Infinity;const planTick=[-1,-1],plans=[null,null];
  // v24.1 level (full match only; the small match `?soccerFull=0` stays v24): a rival that builds and escapes the press (soccerLevelV241).
  const level241=v241.level&&Boolean(config.full)?soccerLevelV241(stage):null;
  if(v241.level&&config.full)config={...config,ai:{...config.ai,rivalBuildPasses:SOCCER_LEVEL_V241.buildPasses,shotCorridor:SOCCER_LEVEL_V241.shotCorridor}};
  if(config.squad&&!config.tactics.designController)config={...config,tactics:{...config.tactics,designController:compileSoccerTactics(SOCCER_TACTICS_DATA,config)}};
  // v24.9 (full match): the rival shoots a little sooner and from a little further; the child's keeper saves more (see ball()).
  const attack=v249.keeper&&config.full?{...config.ai.attack[difficulty],shotIntervalSeconds:config.ai.attack[difficulty].shotIntervalSeconds*V249.rival.shotIntervalScale,shootDistance:config.ai.attack[difficulty].shootDistance+V249.rival.shootRangeBonus}:config.ai.attack[difficulty];
  // Rival build-up and pass-lane safety were measured from stage 2 up; the tutorial stage keeps the original rival.
  const rivalV2=aiV2&&stage>=(config.ai.rivalV2FromStage??2);
  const rng=random || seededRandom(seed), opponent=opponentSettings(config,stage,difficulty), ph=config.physics,effects=cardEffects(card,config);
  // League keepers rise match by match, even when a new league restarts the field tuning lower.
  if(Number.isFinite(ladder?.keeper))opponent.keeper=ladder.keeper;
  const hx=config.pitch.length/2,hz=config.pitch.width/2,step=config.match.fixedStep,aiConfig=config.ai,rules=config.rules;
  const keeperThrowLead=Math.ceil(restartActionProfile('keeperThrow').contact/step-1e-8)*step;
  // Preserve the original six IDs; the two wings extend the roster at IDs 6/7.
  const cards=soccerMatchCards(config,team,rosterCards,card,stage,difficulty);
  const players=config.players.roster.map((entry,i)=>{
    const template=entry.team===0?(team.players?.[entry.template]||config.team.players[entry.template]):config.opponentDefaults;
    const rank=key=>clamp(Math.round(finite(template[key]))||1,1,5);
    return {card:cards[i],hands:false,diveTime:0,diveCooldown:0,throwTime:0,catchTime:0,id:i,templateId:entry.team===0?template.id:`opponent${entry.template}`,team:entry.team,role:entry.role,tacticalRole:entry.tacticalRole,soccerExtra:!!entry.soccerExtra,x:0,z:0,vx:0,vz:0,fx:entry.team===0?1:-1,fz:0,speed:rank('speed'),kick:rank('kick'),guard:rank('guard'),cooldown:0,kickTime:0,request:false,think:0,hold:0,slideTime:0,recover:0,slideCooldown:0,stealCooldown:0,stealTime:0,headerTime:0,autoHeadTime:0,turnLean:0,slideAttempted:false,slideWon:false,slideX:0,slideZ:0,slideKind:null,slideBehind:false,slideLate:false,slideFromX:0,slideFromZ:0,slideTick:-1,slideAge:0,sprinting:false,sprintTime:0,sprintRest:0};
  });
  const s={role,league:ladder?.leagues?ladder:null,campaign:config.campaign,campaignStats:createCampaignStats(),bufferedAction:null,selectionTime:0,switchCooldown:0,actionAim:null,phase:'playing',half:1,halfElapsed:0,elapsed:0,phaseTime:0,score:[0,0],stage:leagueStage,seed,difficulty,rules:rulesV1?'v1':'off',feel:feelV2?'v2':'off',turnoverAt:-Infinity,mode:'attack',aim:{x:1,z:0},sprint:{value:config.sprint.capacity*effects.capacity,capacity:config.sprint.capacity*effects.capacity,active:false,locked:false,regenDelay:0},attackDir:1,controlled:0,players,ball:{x:0,z:0,y:ph.ballRadius,vx:0,vz:0,vy:0,curve:0,owner:0,lastTeam:0,lastPlayer:0,grace:0},charge:0,charging:false,chargeKind:null,idle:0,defenseIdle:0,autoSwitchCandidate:null,passTarget:null,restart:null,event:null,eventId:0,result:null};
  Object.defineProperty(s,'aiV2',{value:aiV2,enumerable:false});
  Object.defineProperty(s,'headerArm',{value:null,writable:true,enumerable:false});Object.defineProperty(s,'air',{value:airV23?'v23':'v22',enumerable:false});Object.defineProperty(s,'v241',{value:v241,enumerable:false});Object.defineProperty(s,'airOptions',{value:null,writable:true,enumerable:false});// v24.1: the two ways to meet the high ball the buttons show (not part of any snapshot)// read by the lob preview so it lands where the ball will (not part of any snapshot)
  let events=[],rivalPasses=0,nextRivalShot=0,nextHomeShot=0,pendingAdvantage=null;
  const before={valid:false,players:[],ball:[0,0,0]};
  const shown={players:[],ball:{},state:{}};
  function remember(){const P=before.players;for(let i=0;i<s.players.length;i++){const p=s.players[i],b=P[i]||(P[i]=[0,0,0,0]);b[0]=p.x;b[1]=p.z;b[2]=p.fx;b[3]=p.fz;}P.length=s.players.length;before.ball[0]=s.ball.x;before.ball[1]=s.ball.y;before.ball[2]=s.ball.z;before.valid=true;}
  let liveControl=false,tickCount=0,accumulator=0,held=false,previousSwitch=false,pendingSwitch=false,previousKick=false,pendingRelease=false,previousPass=false,pendingPass=false,pendingSlide=false,pendingKick=false,previousPassHeld=false,pendingPassStart=false,pendingPassRelease=false;
  let rawKickHeld=false,rawPassHeld=false,consumedKick=false,consumedPass=false,pendingLob=false,previousLob=false,pendingAirAlt=false,previousAirAlt=false;
  function consumeHeldActions(){consumedKick=consumedKick||rawKickHeld;consumedPass=consumedPass||rawPassHeld;}
  function event(type,extra={}) { s.event={id:++s.eventId,type,...extra};recordCampaignEvent(s.campaignStats,s.event,s);events.push(s.event);if(events.length>256)events.shift();
    // v24.9: the child's player keeps running forward for a moment after his own ground pass (a one-two).
    if(v249.go&&type==='pass'&&extra.team===0&&role!=='keeper'&&extra.player===s.controlled&&players[extra.player].role!=='keeper')players[extra.player].goUntil=s.elapsed+V249.go.seconds;
  }
  function direction(teamId) { return s.attackDir*(teamId===0?1:-1); }
  // Card effects never change inside a match: one object per card instead of two allocations per call per tick.
  const personalCache=new Map();
  function personal(p){let e=personalCache.get(p.card);if(!e){e=cardEffects({attributes:{power:p.card.shot,pace:p.card.pace,accuracy:p.card.pass,defense:p.card.defense}},config);personalCache.set(p.card,e);}return e;}
  function positionKickoff(teamId=0) {
    rivalPasses=0;pendingAdvantage=null;
    for (const p of players) {
      const d=direction(p.team),role=config.players.roles.indexOf(p.role);
      p.x=d*aiConfig.kickoffX[role];p.z=role===1?(p.team===0?-1:1)*aiConfig.kickoffZ:role===3?(p.team===0?1:-1)*aiConfig.kickoffZ:0;p.vx=p.vz=0;p.fx=d;p.fz=0;p.hold=0;p.think=aiConfig.initialThink;p.cooldown=aiConfig.initialCooldown;p.sprinting=false;p.sprintTime=p.sprintRest=0;
      if(p.soccerExtra){const spot=(config.squad?.extras||SOCCER_EXTRAS).find(e=>e.tacticalRole===p.tacticalRole)?.kickoff||[-.55,.32];p.x=d*hx*spot[0];p.z=hz*spot[1];}
      // Soccer full (soccer-full.mjs): the four card slots also start on the formation's spots (the small match keeps its kickoffX lanes).
      else if(config.squad?.kickoff?.[p.tacticalRole]){const spot=config.squad.kickoff[p.tacticalRole];p.x=d*hx*spot[0];p.z=hz*spot[1];}
      if(p.role==='keeper')p.x=-d*(hx-aiConfig.keeperInset);
      p.restartMotion=p.distribution=null;
      p.hands=false;p.autoHeadTime=0;p.diveTime=p.diveCooldown=p.throwTime=p.catchTime=0;p.slideTime=p.recover=p.headerTime=p.kickTime=p.stealTime=p.turnLean=0;p.slideAttempted=p.slideWon=false;
      if('fouledTime' in p)p.fouledTime=p.stumbleTime=0;if('aerialKind' in p)p.aerialKind=null;
    }
    // Pitch v23 (Law 8): the kicker stands at the ball (the dribble offset; from 0.8 m behind it the ball slid 0.31 m back into his half as
    // play started) and the other team waits outside the centre circle (its striker stood 2.8 m from the ball, inside the real circle).
    const owner=players.find(p=>p.team===teamId&&p.role==='striker');owner.x=-direction(teamId)*(config.pitch.v23?Math.min(aiConfig.kickoffOwnerX,ph.dribbleOffset):aiConfig.kickoffOwnerX);owner.z=0;
    if(config.pitch.v23&&config.pitch.centreRadius)for(const p of players){if(p.team===teamId)continue;const r=Math.hypot(p.x,p.z),need=config.pitch.centreRadius+.3;if(r<need){if(r<1e-6){p.x=direction(p.team)*-need;}else{p.x*=need/r;p.z*=need/r;}}}
    Object.assign(s.ball,{thrower:null,shot:null,flight:null,x:0,z:0,y:ph.ballRadius,vx:0,vz:0,vy:0,curve:0,owner:owner.id,lastTeam:teamId,lastPlayer:owner.id,grace:aiConfig.kickoffGrace});
    clearInput();s.idle=0;s.defenseIdle=0;s.autoSwitchCandidate=null;s.passTarget=null;if(teamId===0&&role!=='keeper')s.controlled=owner.id;if(role==='keeper')s.controlled=2;
  }
  positionKickoff();
  function nearest(teamId,point,exclude=-1,fieldOnly=false) {
    let best=null,bestDistance=Infinity;
    for(const p of players) if(p.team===teamId && p.id!==exclude && (!fieldOnly||p.role!=='keeper')) {const d=distance(p,point);if(d<bestDistance){best=p;bestDistance=d;}}
    return best;
  }
  function passTarget(p) {
    return selectTeamPass(p,s,config)||nearest(p.team,p,p.id);
  }
  /** v24.1 level: the free team-mate a pressed rival carrier lays the ball off to (clear of markers, an open lane, forward preferred). */
  function escapeMate(p,L){
    const d=direction(p.team),laneConfig={...config,ai:{...config.ai,passLaneClearance:L.laneClearance}},max=config.passing.maxDistance,presser=nearest(1-p.team,p);let best=null,score=-Infinity;
    const px=presser.x-p.x,pz=presser.z-p.z,pl=Math.hypot(px,pz)||1;
    for(const q of players){
      if(q.team!==p.team||q.id===p.id||q.role==='keeper'||q.recover>0)continue;
      const range=distance(q,p),clear=distance(nearest(1-p.team,q),q);
      // never through the presser: the lay-off goes at least 60 degrees away from him
      const ahead=(q.x-p.x)*d,away=((q.x-p.x)*px+(q.z-p.z)*pz)/(Math.max(1e-6,range)*pl);if(range<4||range>max||ahead<-L.maxBack||away>.5||clear<L.mateClearance||!aiPassLaneOpen(p,q,players,s.ball,laneConfig))continue;
      const value=clear*.5-range*.03+ahead*L.forwardWeight;if(value>score){score=value;best=q;}
    }
    return best;
  }
  const bufferFor=(kind,p)=>soccerBuffer(config.assistance?.contact?.inputBufferSeconds??.18,kids,kind,s,p);
  function kick(p,power=0,pass=false,forceLoft=false,release=false,toward=null) {
    if(s.ball.owner!==p.id)return;
    // A tap that lands in the last moments of kick cooldown (a one-two return) is kept for the
    // input-buffer window instead of being dropped; it fires with the power it was released at.
    if(p.cooldown>0){
      if(p.id===s.controlled&&!p.hands&&!p.distribution&&!release&&!s.bufferedAction&&p.cooldown<=bufferFor(pass?'pass':'shot',p)){rememberAction(pass?'pass':'shot',p,pass?s.passAim:s.kickAim);s.bufferedAction.released=true;s.bufferedAction.power=power;}
      return;
    }
    if(p.distribution)return;
    if(p.hands&&!release){
      const kind=pass?'keeperThrow':'keeperPunt';
      p.distribution={power,pass,forceLoft,toward,aim:{...s.aim},passAim:s.passAim?{...s.passAim}:null,kickAim:s.kickAim?{...s.kickAim}:null,moving:s.moving};
      const manual=p.id===s.controlled,active=manual?(pass?s.passAim:s.kickAim):null,mate=!manual&&pass?toward||passTarget(p):null;
      const aim=active?.manual?active:mate?{x:mate.x-p.x,z:mate.z-p.z}:manual?s.aim:{x:p.fx,z:p.fz},length=Math.hypot(aim.x,aim.z)||1;
      p.fx=aim.x/length;p.fz=aim.z/length;p.restartMotion=sampleRestartAction(kind,0);p.vx=p.vz=0;
      if(p.id===s.controlled){consumeHeldActions();s.charging=false;s.charge=0;s.chargeKind=null;}
      event('distribution-windup',{player:p.id,team:p.team,kind});return;
    }
    const d=direction(p.team),manual=p.id===s.controlled||s.restart?.player===p.id&&p.team===0,skill=personal(p);let tx,tz,target=null,assisted=false,destination=null;
    const action=manual?(pass?s.passAim:s.kickAim):null;
    const inward={x:d*(hx-config.pitch.penaltyDepth/2)-s.ball.x,z:-s.ball.z},length=Math.hypot(inward.x,inward.z)||1;
    const rawAim=pass&&manual&&!forceLoft?soccerPassAim(s):forceLoft?{x:inward.x/length,z:inward.z/length}:action&&(action.manual||pass)?action:manual?s.aim:{x:p.fx,z:p.fz};
    let aim=pass||!manual?rawAim:safeShotAim(rawAim,action,d,power,config);
    if(kids?.strength&&!pass&&manual&&action?.manual&&action.kidsTouch&&s.phase==='playing'&&role!=='keeper'&&!p.hands&&!forceLoft&&!shot250){
      aim=soccerShot(aim,{x:d*hx-s.ball.x,z:-s.ball.z},config.pitch.goalWidth/2,kids);
    }
    if(pass) {
      if(p.team===1)rivalPasses++;

      // v25.0: a tap on a team-mate or on open grass, or the aimed corner: the pass goes exactly there.
      if(order250){target=players[order250.mate];tx=order250.x;tz=order250.z;destination={x:tx,z:tz,target:target.id,distance:Math.hypot(tx-s.ball.x,tz-s.ball.z),kind:order250.loft?'loft':'ground',through:!!order250.through&&!order250.loft};}
      else if(manual||forceLoft){const context={...s,controlled:p.id,aim,laneAware:!helping()};destination=forceLoft?loftDestination(context,config,power,{aim,snap:aiV2}):passDestination(context,config,power,{snap:aiV2});target=players[destination.target];tx=destination.x;tz=destination.z;
        // Rules v1 through ball: an assisted ground pass to a team-mate already running at goal goes ahead of him.
        const through=rulesV1&&!forceLoft&&destination.kind==='ground'&&target&&!s.passAim?.manual?throughBallPoint(s.ball,target,players,config,d):null;
        if(through){tx=through.x;tz=through.z;destination={...destination,x:tx,z:tz,distance:Math.hypot(tx-s.ball.x,tz-s.ball.z),through:true};}
      }
      else{
        target=toward||passTarget(p);const through=rulesV1?throughBallPoint(s.ball,target,players,config,d):null,point=through||(target?teamPassPoint(target,config):{x:s.ball.x+aim.x,z:s.ball.z+aim.z});tx=point.x;tz=point.z;
        destination={distance:Math.hypot(tx-s.ball.x,tz-s.ball.z),kind:'ground',through:!!through};
        s.passTarget=target?{player:target.id,x:tx,z:tz,startX:s.ball.x,startZ:s.ball.z,distance:destination.distance,time:config.passing.runSeconds+(through?2*config.passing.throughLeadSeconds:0),kind:'ground',through:!!through}:null;
      }
      // The receiver of a through ball keeps chasing it for two more lead times: it is caught after the lead point, not at it.
      if(manual||forceLoft)s.passTarget=target?{player:target.id,x:tx,z:tz,startX:s.ball.x,startZ:s.ball.z,distance:destination.distance,time:config.passing.runSeconds+(destination.through?2*config.passing.throughLeadSeconds:0),kind:destination.kind,through:!!destination.through,stick:s.moving?{x:s.aim.x,z:s.aim.z}:null}:null;
      event(destination?.kind==='loft'?'loft':'pass',{team:p.team,player:p.id,target:target?.id??null,x:tx,z:tz,distance:destination?.distance??null,power,...(destination?.kind==='loft'?null:{kind:destination?.through?'through':'ground'})});
    } else if(p.hands){
      // Punt: a long high ball toward a forward team-mate, never a flat shot from the hands.
      destination=puntDestination(p,s,config,power);target=destination.target===null?null:players[destination.target];tx=destination.x;tz=destination.z;
      s.passTarget=target?{player:target.id,x:tx,z:tz,startX:s.ball.x,startZ:s.ball.z,distance:destination.distance,time:config.passing.runSeconds,kind:'loft'}:null;
      event('shot',{team:p.team,player:p.id,power,assisted:false,punt:true,target:target?.id??null,x:tx,z:tz});
    } else {
      const goalX=d*hx,gx=goalX-s.ball.x,gz=-s.ball.z;
      const angle=Math.acos(clamp((gx*aim.x+gz*aim.z)/(Math.hypot(gx,gz)||1),-1,1));
      assisted=manual&&!action?.manual&&p.x*d>0&&angle<=(config.aimAssistDegrees+skill.assistDegrees)*Math.PI/180;
      if(!manual||assisted||manual&&!action?.manual&&s.kickAim){
        tx=manual?goalX:d*(hx+rules.goalTargetExtra);const accuracy=p.team===0?aiConfig.playerAccuracy:Math.max(opponent.accuracy,attack.accuracy);
        tz=(rng()-.5)*config.pitch.goalWidth*Math.max(0,aiConfig.shotSpread-accuracy)*(manual?skill.spread:1);
        if(manual)tz=clamp(tz,-config.pitch.goalWidth/2+ph.ballRadius,config.pitch.goalWidth/2-ph.ballRadius);
      }else {tx=s.ball.x+aim.x;tz=s.ball.z+aim.z;}
      if(shot250?.free){tx=shot250.aim.x;tz=shot250.aim.z;}
      event('shot',{team:p.team,player:p.id,power,assisted,...(shot250?{curl:shot250.free?'free':'curl'}:null)});
    }
    let dx=tx-s.ball.x,dz=tz-s.ball.z;const len=Math.hypot(dx,dz)||1;
    const handRelease=p.hands;
    // Execution error grows with defender pressure and running speed. The seed and tick
    // make it repeatable without touching the shared RNG sequence.
    if(pass&&manual&&!handRelease&&!forceLoft&&!order250&&destination?.kind==='ground'&&!s.passAim?.manual){
      const noise=((Math.imul(tickCount^seed,2654435761)>>>0)%2001)/1000-1,angle=passExecutionError({...s,controlled:p.id},config,noise);
      if(angle){const cos=Math.cos(angle),sin=Math.sin(angle);[dx,dz]=[dx*cos-dz*sin,dx*sin+dz*cos];}
    }
    p.fx=dx/len;p.fz=dz/len;p.hands=false;p.hold=0;s.actionAim={x:p.fx,z:p.fz};
    const humanGround=pass&&manual&&!handRelease&&!forceLoft&&destination?.kind==='ground',groundSeconds=humanGround?groundPassSeconds(Math.hypot(tx-s.ball.x,tz-s.ball.z),config):config.passing.groundTravelSeconds;
    const passSpeed=pass?Math.hypot(tx-s.ball.x,tz-s.ball.z)*ph.friction/(1-Math.exp(-ph.friction*(destination?.kind==='ground'?groundSeconds:config.passing.travelSeconds))):ph.passSpeed;
    // A keeper's throw is an underarm roll to a team-mate, not a shot: bounded by
    // goalkeeping.throwMin/MaxSpeed (measured 29/10/2026 at 22 m/s for a 10 m pass).
    const gk=config.goalkeeping,throwSpeed=handRelease&&pass&&Number.isFinite(gk.throwMaxSpeed)?clamp(Math.hypot(tx-s.ball.x,tz-s.ball.z)*ph.friction/(1-Math.exp(-ph.friction*(gk.throwTravelSeconds||config.passing.travelSeconds))),gk.throwMinSpeed||0,gk.throwMaxSpeed):null;
    // A through ball is weighted to the runner (soccer-rules.mjs), not to a fixed travel time or the kicker's rank.
    const speed=destination?.through?throughBallSpeed(Math.hypot(tx-s.ball.x,tz-s.ball.z),target,config):throwSpeed??(pass?passSpeed:ph.shotSpeed+power*ph.shotBoost)*(1+(p.kick-1)*config.players.kickPerRank)*(pass?1:skill.power)*(pass?1:1+(p.card.shot-config.card.initial)/config.card.max*config.roster.attributeShotWeight);
    Object.assign(s.ball,{flight:null,owner:null,vx:dx/len*speed,vz:dz/len*speed,vy:pass?aiConfig.passLift:aiConfig.shotLift+power*aiConfig.shotLiftPower,curve:pass||manual&&!assisted?0:(rng()-.5)*power*aiConfig.curveStrength*(manual?skill.spread:1),lastTeam:p.team,lastPlayer:p.id,grace:ph.possessionGrace});
    if(!pass&&manual)s.ball.vy=shotLift(power,action?.height,config);
    if(handRelease){p.throwTime=config.restarts.throwSeconds;if(pass)s.ball.vy=config.restarts.throwLift;}
    s.ball.shot={speed,aim:Math.min(1,Math.abs(s.ball.z+(d*hx-s.ball.x)*dz/(Math.abs(dx)>1e-6?dx:1e-6))/(config.pitch.goalWidth/2)),distance:Math.abs(d*hx-p.x),shooter:p.id};
    // v25.0: the aimed free kick goes over the wall to the target; a curled shot bends on its way to where the straight one would have gone.
    if(shot250&&!pass&&!handRelease){
      if(shot250.free){const L=soccerFreeKickLaunch(shot250.r,shot250.aim,power,speed,config);Object.assign(s.ball,{vx:L.vx,vz:L.vz,vy:L.vy,curve:L.curve});s.ball.shot.aim=Math.min(1,Math.abs(shot250.aim.z)/(config.pitch.goalWidth/2));s.ball.shot.free=true;}
      else{const ux=dx/len,uz=dz/len,toLine=ux*d>.05?(d*hx-s.ball.x)/ux:40,reach=clamp(toLine,6,40),L=soccerCurvedLaunch(s.ball,{x:s.ball.x+ux*reach,z:s.ball.z+uz*reach},speed,shot250.curve,config,{vy:s.ball.vy});Object.assign(s.ball,{vx:L.vx,vz:L.vz,curve:L.curve});}
      s.ball.shot.curved=true;
    }
    if(handRelease&&pass){
      const flight=createKeeperThrowFlight(s.ball,{x:tx,z:tz},config,power);Object.assign(s.ball,flight);
      if(target&&Math.hypot(target.x-flight.flight.x,target.z-flight.flight.z)>2.2){target=null;s.passTarget=null;s.event.target=null;}
      else if(s.passTarget){s.passTarget.x=flight.flight.x;s.passTarget.z=flight.flight.z;}
    }
    else if(handRelease&&!pass){
      const flight=createKeeperPuntFlight(s.ball,{x:tx,z:tz},config,power);Object.assign(s.ball,flight);
      if(s.passTarget){s.passTarget.x=flight.flight.x;s.passTarget.z=flight.flight.z;}
    }
    else if((manual||forceLoft)&&pass&&destination.kind==='loft'&&!handRelease){
      Object.assign(s.ball,createLoftFlight(s.ball,destination,config,power));
    }else if(pass&&!handRelease){s.ball.vy=0;s.ball.y=ph.ballRadius;}
    // Ground passes retain their card spread. The old scripted loft ignored
    // this velocity error; its replacement must likewise hit the shown target.
    if(pass&&p.card.pass<config.card.initial){const error=(rng()-.5)*(config.card.initial-p.card.pass)*config.roster.passSpread;if(!s.ball.flight)s.ball.vz+=error;}
    if(pass&&target&&target.role!=='keeper'&&p.team===0&&role!=='keeper')selectPlayer(target.id);
    p.cooldown=aiConfig.kickCooldown;p.kickTime=aiConfig.kickAnimationSeconds;p.hold=0;
  }
  function updateDistribution(p){
    const action=p.distribution,motion=p.restartMotion;if(!action||!motion)return;
    if(s.ball.owner!==p.id||!p.hands){p.distribution=p.restartMotion=null;return;}
    sampleRestartAction(motion.kind,motion.elapsed+step,motion);
    if(!motion.released)return;
    const pose=restartBallPose(motion.kind,motion.contact);
    s.ball.x=p.x+p.fx*pose.forward-p.fz*pose.side;s.ball.z=p.z+p.fz*pose.forward+p.fx*pose.side;s.ball.y=pose.height;
    p.distribution=null;
    if(p.id===s.controlled)consumeHeldActions();
    const previous={aim:s.aim,passAim:s.passAim,kickAim:s.kickAim,moving:s.moving};
    Object.assign(s,{aim:action.aim,passAim:action.passAim,kickAim:action.kickAim,moving:action.moving});
    p.cooldown=0;kick(p,action.power,action.pass,action.forceLoft,true,action.toward||null);
    Object.assign(s,previous);
  }
  /** A wide AI carrier crosses to a team-mate attacking the box; the receiver's
   * automatic header (aerial.autoHeaderDelaySeconds) finishes it. */
  function crossTarget(p){
    const d=direction(p.team),a=aiConfig;if(p.role==='keeper'||p.id===s.controlled||p.cooldown>0)return null;
    if(p.team===1&&stage<(a.crossFromStage??Infinity))return null;
    if(hx-p.x*d>(a.crossRange??0)||Math.abs(p.z)<(a.crossWidth??Infinity))return null;
    return players.filter(q=>q.team===p.team&&q.id!==p.id&&q.role!=='keeper'&&q.x*d>hx-(config.pitch.play||config.pitch).penaltyDepth-1.5&&Math.abs(q.z)<(config.pitch.play||config.pitch).penaltyWidth/2+.5).sort((u,v)=>distance(u,p)-distance(v,p)||u.id-v.id)[0]||null;
  }
  function cross(p,mate){
    const power=aiConfig.crossPower??.55,flight=config.passing.loftMinSeconds+power*config.passing.loftExtraSeconds;
    const d=direction(p.team),boxLanding=hx-(config.pitch.play||config.pitch).penaltyDepth+Math.min(.75,(config.pitch.play||config.pitch).penaltyDepth*.2),x=d*clamp((mate.x+(mate.vx||0)*flight*.5)*d,boxLanding,hx-1.2);
    const point=safeLoftPoint({x,z:clamp(mate.z+(mate.vz||0)*flight*.5,-(config.pitch.play||config.pitch).penaltyWidth/2+.5,(config.pitch.play||config.pitch).penaltyWidth/2-.5)},config),tx=point.x,z=point.z,dx=tx-s.ball.x,dz=z-s.ball.z,len=Math.hypot(dx,dz)||1;
    if(p.team===1)rivalPasses++;
    p.fx=dx/len;p.fz=dz/len;p.hold=0;p.cooldown=aiConfig.kickCooldown;p.kickTime=aiConfig.kickAnimationSeconds;s.actionAim={x:p.fx,z:p.fz};
    Object.assign(s.ball,{owner:null,thrower:null,shot:null,curve:0,lastTeam:p.team,lastPlayer:p.id,grace:ph.possessionGrace},createLoftFlight(s.ball,point,config,power));
    s.passTarget={player:mate.id,x:tx,z,startX:s.ball.x,startZ:s.ball.z,distance:len,time:config.passing.runSeconds,kind:'loft'};
    event('loft',{team:p.team,player:p.id,target:mate.id,x:tx,z,distance:len,power});
  }
  const keeperMotion=config.players.keeperMotion?{...config.players,...config.players.keeperMotion}:config.players;
  // The selected team-0 player answers the stick faster than the AI (config.players.controlled); AI movement is unchanged.
  const humanMotion=config.players.controlled?{...config.players,...config.players.controlled}:config.players;
  let referenceTick=-1,referenceSpeed=0;
  function teamReference(){
    if(referenceTick===tickCount)return referenceSpeed;referenceTick=tickCount;let best=-Infinity;
    for(const q of players)if(q.team===0){const v=(config.players.speed+(q.speed-1)*config.players.speedPerRank)*personal(q).pace;if(v>best)best=v;}
    return referenceSpeed=best;
  }
  function move(p,dx,dz,dt,multiplier=1) {let pm=p.role==='keeper'?keeperMotion:p.team===0&&p.id===s.controlled?humanMotion:config.players;
    // Switch v23: for a moment after a selection the stick turns and drives him at once (only while the stick is pushed: an idle child's match is unchanged).
    if(switchV23&&pm===humanMotion&&(dx||dz)){const snap=switchSnapMotion(humanMotion,s.elapsed-selectedAt);if(snap)pm=snap;}
    // Feel v2: the intended receiver reads the pass at release and sets off with the controlled player's acceleration and turn rate
    // (a mate running the other way needed 0.35 s to reverse at the AI's 12 m/s^2; measured p90 of the first move).
    if(feelV2&&pm===config.players&&s.passTarget?.player===p.id&&s.passTarget.time>0&&s.ball.owner===null)pm=humanMotion;
    const length=Math.hypot(dx,dz),reference=teamReference(),speed=p.team===0?(config.players.speed+(p.speed-1)*config.players.speedPerRank)*multiplier*personal(p).pace:Math.max(opponent.speed*multiplier*personal(p).pace,reference*config.opponents.minSpeedRatio*attack.speed);
    const scale=length>1?1/length:1;
    // Turn the body toward intent before redirecting momentum. Reversals brake
    // first; low-speed changes remain responsive on the first fixed tick.
    let alignment=1;
    if(length>0&&p.kickTime<=0){
      const current=Math.atan2(p.fx,p.fz),wanted=Math.atan2(dx,dz),delta=Math.atan2(Math.sin(wanted-current),Math.cos(wanted-current));
      const turn=pm.turnRate*(1+pm.lowSpeedTurnBoost*(1-Math.min(1,Math.hypot(p.vx,p.vz)/speed)));
      const angle=current+delta*(1-Math.exp(-turn*dt));p.fx=Math.sin(angle);p.fz=Math.cos(angle);
      const drive=pm.turnDrive??config.players.turnDrive;alignment=drive+(1-drive)*Math.max(0,(p.fx*dx+p.fz*dz)/length);
      p.turnLean=clamp(delta*config.players.turnLean,-config.players.maxTurnLean,config.players.maxTurnLean);
    }
    const blend=1-Math.exp(-dt*(length>0?pm.acceleration:pm.deceleration));
    p.vx+=(dx*scale*speed*alignment-p.vx)*blend;p.vz+=(dz*scale*speed*alignment-p.vz)*blend;
    p.x=clamp(p.x+p.vx*dt,-hx+rules.playerBoundary,hx-rules.playerBoundary);p.z=clamp(p.z+p.vz*dt,-hz+rules.playerBoundary,hz-rules.playerBoundary);
    if(length===0)p.turnLean*=Math.exp(-pm.turnRate*dt);
  }
  function moveControlledKeeper(p,mx,mz,dt){
    const k=config.goalkeeping,d=direction(p.team),home=-d*(hx-aiConfig.keeperInset),diving=p.diveTime>0;
    const x=p.hands?mx:Math.abs(mx)>aiConfig.idleThreshold?mx:clamp((home-p.x)*1.6,-1,1);
    move(p,x,diving?p.diveZ:mz,dt,p.hands?k.carrySpeedMultiplier:diving?k.diveSpeed/config.players.speed:1);
    p.x=d*clamp(p.x*d,-hx+k.areaInset,-hx+config.pitch.penaltyDepth-k.areaInset);
    p.z=clamp(p.z,-config.pitch.penaltyWidth/2+k.areaInset,config.pitch.penaltyWidth/2-k.areaInset);
  }
  function ai(p,dt) {
    const b=s.ball,d=direction(p.team),owner=b.owner===null?null:players[b.owner];
    const possession=owner?.team===p.team;
    let tx=p.x,tz=p.z;p.request=false;
    if(owner===p&&p.hands){
      p.hold+=dt;
      const gk=config.goalkeeping,deadline=p.hold+1e-8>=gk.maxHoldSeconds-keeperThrowLead;
      if(p.team===0&&role!=='keeper'&&s.idle<1){
        // The child's keeper plays like a modern keeper: a few steps toward the
        // edge of the area, an underarm throw to an open team-mate in reach, or a
        // punt down the pitch when nobody near is free. The rival keeper, and the
        // child's keeper while the child is idle, keep the tuned distribution.
        if(p.hold<gk.catchSeconds+(gk.carryForwardSeconds??.5)){tx=p.x+d*(gk.carryForward??2.5);tz=p.z*.6;}
        if(deadline||p.hold>=gk.catchSeconds&&p.think<=0){
          const reach=(config.restarts.throwReach||7)*(gk.throwReachScale??1.5);let mate=null,best=-Infinity;
          for(const q of players)if(q.team===p.team&&q.id!==p.id&&q.role!=='keeper'&&!(q.recover>0)){const range=distance(q,p),clear=distance(nearest(1-p.team,q),q),value=clear*1.2+(q.x-p.x)*d*.15-range*.05;if(range<=reach&&clear>aiConfig.requestClearance&&value>best){best=value;mate=q;}}
          p.cooldown=0;if(mate)kick(p,0,true,false,false,mate);else kick(p,gk.puntPower??.6,false);
        }
      }
      else if(deadline||p.hold>=gk.catchSeconds&&p.think<=0){p.cooldown=0;kick(p,0,true);}
    }else if(owner===p) {
      if(p.team===0&&role==='keeper'&&p.hold<=0)p.carryStartX=p.x;
      p.hold+=dt;tx=d*(hx-aiConfig.targetGoalInset);tz=p.z*aiConfig.dribbleCentering;
      // A wing keeps the width so a cross is possible (from crossFromStage for the rival).
      if(Number.isFinite(aiConfig.wingWidth)&&p.role==='wing'&&p.id!==s.controlled&&(p.team===0||stage>=(aiConfig.crossFromStage??Infinity))){const side=Math.sign(p.z)||(p.id%2?1:-1);tz=side*Math.min(hz-config.tactics.sideInset,aiConfig.wingWidth);}
      const blocker=nearest(1-p.team,p);
      if(p.team===0&&distance(blocker,p)<aiConfig.passPressure)tz=clamp(p.z+(p.id%2?1:-1)*config.tactics.evadeWidth,-hz+config.tactics.sideInset,hz-config.tactics.sideInset);
      // v24.1 level: the rival carrier swerves away from the presser and, pressed, lays the ball off to a free team-mate before the tackle lands
      // (deterministic per-tick roll at escapeRate; the shared RNG sequence is untouched).
      if(level241&&p.team===1&&p.role!=='keeper'){
        const gap=distance(blocker,p);
        if(gap<level241.evadeRange){const side=Math.sign(p.z-blocker.z)||(p.id%2?1:-1);tz=clamp(p.z+side*config.tactics.evadeWidth*level241.evade,-hz+config.tactics.sideInset,hz-config.tactics.sideInset);tx=clamp(p.x+d*level241.evadeForward,-hx+1,hx-1);}
        if(gap<level241.escapeRange&&p.hold>level241.escapeHold&&p.cooldown<=0&&soccerFoulRoll(tickCount,p.id,seed,3)<1-Math.exp(-level241.escapeRate*dt)){const mate=escapeMate(p,level241);if(mate){kick(p,0,true,false,false,mate);p.think=Math.min(opponent.thinkSeconds,attack.thinkSeconds);return;}}
      }
      if(p.team===0&&role==='keeper'&&distance(blocker,p)<aiConfig.passPressure*1.3){
        const side=Math.sign(p.z-blocker.z)||(p.z?-Math.sign(p.z):p.id%2?1:-1);
        tx=p.x+d*3.5;tz=clamp(p.z+side*config.tactics.evadeWidth,-hz+config.tactics.sideInset,hz-config.tactics.sideInset);
      }
      // A newly opened goal lane must not wait for the next passing decision.
      if(p.team===1&&p.role!=='keeper'&&p.cooldown<=0&&s.elapsed>=nextRivalShot&&hx-p.x*d<attack.shootDistance&&Math.abs(p.z)<(config.pitch.play||config.pitch).goalWidth*(aiConfig.shotCorridor??1)&&p.hold>(rivalPasses?attack.shotHold:Math.max(attack.shotHold,attack.passHold)))p.think=0;
      const crossMate=p.think<=0&&p.hold>Math.min(attack.passHold,.5)?crossTarget(p):null;
      if(crossMate){cross(p,crossMate);p.think=p.team===0?aiConfig.teamThinkSeconds:Math.min(opponent.thinkSeconds,attack.thinkSeconds);}
      else if(p.think<=0) {
        const defender=nearest(1-p.team,p),pressure=distance(defender,p);
        const teammate=passTarget(p);
        const canPass=distance(teammate,p)>aiConfig.requestDistance && distance(nearest(1-p.team,teammate),teammate)>aiConfig.requestClearance && (!rivalV2||p.team===0||p.role==='keeper'||aiPassLaneOpen(p,teammate,players,s.ball,config));
        if(p.team===1){
          // A shooting lane wins over recycling possession under pressure.
          // Outside that lane, pass only after a real dribble or to escape a press.
          const range=hx-p.x*d;
          // v24.1 level: inside the shooting zone with a lane to goal the rival shoots before he recycles the ball (with the longer pass budget
          // he otherwise kept passing from 14-24 m and stopped shooting at all: 0 shots a match in the simulation).
          if(level241&&p.role!=='keeper'&&p.cooldown<=0&&s.elapsed>=nextRivalShot&&range<level241.shootRange&&Math.abs(p.z)<(config.pitch.play||config.pitch).goalWidth*(aiConfig.shotCorridor??1)&&p.hold>attack.shotHold){kick(p,aiConfig.opponentShotPower+stage*aiConfig.opponentPowerPerStage);nextRivalShot=s.elapsed+attack.shotIntervalSeconds;}
          else if(p.role==='keeper'||(canPass&&rivalPasses<rivalPassBudget(aiConfig,rivalV2)&&range>config.ai.attackCombinationDistance&&p.hold>attack.passHold))kick(p,0,true);
          else if(p.cooldown<=0&&s.elapsed>=nextRivalShot&&range<attack.shootDistance&&Math.abs(p.z)<(config.pitch.play||config.pitch).goalWidth*(aiConfig.shotCorridor??1)&&p.hold>(rivalPasses?attack.shotHold:Math.max(attack.shotHold,attack.passHold))){kick(p,aiConfig.opponentShotPower+stage*aiConfig.opponentPowerPerStage);nextRivalShot=s.elapsed+attack.shotIntervalSeconds;}
          else if(canPass&&p.hold>attack.passHold&&((teammate.x-p.x)*d>aiConfig.passAheadMargin&&pressure<aiConfig.passPressure||p.hold>attack.buildSeconds))kick(p,0,true);
        }else if(role==='keeper'){
          // The child can defend only; teammates must turn a good attack into
          // a shot before a nearby presser forces another recycling pass.
          // Keep the same card/accuracy and a visible, deterministic cadence.
          const opening=clamp((stage-1)/9,0,1),range=hx-p.x*d,shootDistance=Math.max(aiConfig.teamShootDistance,Math.min(14.5,attack.shootDistance)+(attack.shootDistance-Math.min(14.5,attack.shootDistance))*opening);
          const canShoot=p.role!=='keeper'&&p.cooldown<=0&&range<shootDistance&&Math.abs(p.z)<(config.pitch.play||config.pitch).goalWidth*1.15&&p.hold>Math.max(aiConfig.minShotHold,attack.shotHold)&&s.elapsed>=nextHomeShot&&hasShootingLane(p,s,config);
          const carried=(p.x-(p.carryStartX??p.x))*d,forward=(teammate.x-p.x)*d>aiConfig.passAheadMargin;
          const buildPass=canPass&&p.hold>=attack.passHold&&(forward||carried>=config.tactics.evadeWidth);
          if(canShoot){kick(p,aiConfig.teamShotPower);nextHomeShot=s.elapsed+Math.max(2.2,attack.shotIntervalSeconds)*(2+.2*(1-opening));}
          else if(p.role==='keeper'||buildPass&&(pressure<aiConfig.passPressure||p.hold>attack.buildSeconds))kick(p,0,true);
        }else if(p.role==='keeper' || (canPass && pressure<aiConfig.passPressure))kick(p,0,true);
        else if(p.x*d>hx-aiConfig.teamShootDistance && p.hold>aiConfig.minShotHold)kick(p,aiConfig.teamShotPower);
        p.think=p.team===0?aiConfig.teamThinkSeconds:Math.min(opponent.thinkSeconds,attack.thinkSeconds);
      }
    } else if(p.role==='keeper') {
      const target=keeperTarget(p,s,config);tx=target.x;tz=target.z;p.duty=target.duty;
    } else {
      // While our keeper holds the ball the team takes goal-kick outlets (short on
      // either side, one runner beyond the press) instead of its open-play shape.
      const outlet=owner&&owner.team===p.team&&owner.role==='keeper'&&owner.hands?distributionOutlet(owner,p):null;
      const target=outlet||fieldTarget(p,s,config);tx=target.x;tz=target.z;p.duty=target.duty;
      // v25.0: the second man, the markers in the box and the shadows of the runners (the presser keeps his press).
      if(v250.defence&&owner&&!possession&&!owner.hands){p.base250=target.duty;const job=target.duty==='press'?null:defencePlan(p.team)?.[p.id];if(job){const w=job.blend??1;tx+=(job.x-tx)*w;tz+=(job.z-tz)*w;p.duty=job.duty;p.mark250=job.mark;}else if(p.mark250!==undefined)p.mark250=null;}
      if(v249.go&&p.goUntil>s.elapsed&&!outlet&&(possession||owner===null&&b.lastTeam===p.team)){const run=soccerGoTarget(p,d,hx,hz);tx=run.x;tz=run.z;p.duty=run.duty;}
      p.request=possession&&distance(p,owner)>aiConfig.requestDistance&&distance(nearest(1-p.team,p),p)>aiConfig.requestClearance;
      // Rules v1: a rival defender chasing the child's carrier may slide (ai.slide). The roll hashes the
      // tick, player and seed so the shared RNG sequence is untouched; next tick the slide branch moves him.
      if(rulesV1&&p.team===1&&owner&&owner.team===0&&aiConfig.slide){
        const aim=aiSlideAim(p,owner,b,config,stage);
        if(aim&&((Math.imul((tickCount*131+p.id)^seed,2654435761)>>>0)%10000)/10000<1-Math.exp(-aiConfig.slide.rate*dt)){
          const variant=slideVariant(config,chooseSlideKind(p,aim,config));
          p.slideKind=variant.kind;p.slideTime=variant.seconds;p.slideCooldown=aiConfig.slide.cooldownSeconds??variant.cooldownSeconds;p.slideX=aim.x;p.slideZ=aim.z;p.slideAttempted=false;p.slideWon=false;p.slideBehind=p.slideLate=false;
          event('slide',{player:p.id,team:p.team,kind:variant.kind});return;
        }
      }
    }
    if(s.passTarget?.player===p.id&&s.passTarget.time>0&&b.owner===null){
      const speed=p.team===0?(config.players.speed+(p.speed-1)*config.players.speedPerRank)*personal(p).pace:Math.max(opponent.speed*personal(p).pace,teamReference()*config.opponents.minSpeedRatio*attack.speed);
      // A through ball (rules v1) is met on its path by either team's runner, like the child's ground passes.
      const reception=s.passTarget.kind==='loft'?loftReceptionTarget(p,b,config,{speed,direction:d}):b.flight?null:s.passTarget.through?throughMeetPoint(p,b,config,speed):p.team!==0?null:meetPoint(p,b,config,speed,s.passTarget);
      tx=reception?.x??s.passTarget.x;tz=reception?.z??s.passTarget.z;
    }
    // Off the ball in possession, a team-mate far from its tactical spot joins the
    // attack at a visible sprint instead of arriving after the move has ended.
    // Defensive closing speed is unchanged, so the rival's threat stays as tuned.
    const gap=distance(p,{x:tx,z:tz}),joining=owner?owner.team===p.team:b.lastTeam===p.team,catchUp=joining&&owner!==p&&p.role!=='keeper'&&gap>aiConfig.catchUpDistance&&(p.team===0||stage>=aiConfig.sprintFromStage)?1+clamp((gap-aiConfig.catchUpDistance)/aiConfig.catchUpDistance,0,1)*aiConfig.catchUpBoost:1;
    // A deterministic duty cycle uses elapsed simulation time, never extra RNG.
    // Sprint never consumes RNG, including below the stage gate.
    p.sprintRest=Math.max(0,p.sprintRest-dt);p.sprintTime=Math.max(0,p.sprintTime-dt);
    if(owner===p&&p.team===1&&stage>=aiConfig.sprintFromStage&&p.role!=='keeper'&&p.sprintRest<=0&&distance(p,{x:tx,z:tz})>=aiConfig.sprintDistance){p.sprintTime=aiConfig.sprintSeconds;p.sprintRest=aiConfig.sprintRestSeconds;}
    p.sprinting=p.sprintTime>0||catchUp>1+aiConfig.catchUpBoost*.4;
    // v25.0: the second man closes at a run (the rival from the stage its defence level says).
    const closing=v250.defence&&p.duty==='double'&&gap>V250.defence.closeFrom?(soccerDefenceLevel(p.team,stage)?.close??1):1;if(closing>1)p.sprinting=true;
    move(p,tx-p.x,tz-p.z,dt,p.role==='keeper'?aiConfig.keeperSpeedScale:p.sprintTime>0?Math.max(aiConfig.sprintMultiplier,catchUp,closing):Math.max(catchUp,closing));
  }
  function defencePlan(team){if(planTick[team]!==tickCount){planTick[team]=tickCount;plans[team]=soccerDefencePlan(team,s,config,{dir:direction(team),level:soccerDefenceLevel(team,stage),exclude:team===0&&role!=='keeper'?s.controlled:-1});}return plans[team];}
  const shot250Penalty=b=>b.shot.free?V250.aim.keeperPenalty:V250.curve.keeperPenalty;
  function mode(){return role==='keeper'&&s.ball.owner!==s.controlled||s.ball.owner!==null&&players[s.ball.owner].team===1?'defense':'attack';}
  /** The easy-level beginner helper drives the selected player after idleHelpSeconds; its
   * passes and touches keep the original behaviour so unattended play stays as tuned. */
  function helping(){return !!(opponent.help&&difficulty==='easy'&&s.idle>aiConfig.idleHelpSeconds&&!s.charging);}
  function takeBall(p){
    const b=s.ball;if(b.owner!==null&&players[b.owner].hands)return;
    if(p.team!==(b.owner!==null?players[b.owner].team:b.lastTeam)){turnoverAt=s.elapsed;s.turnoverAt=turnoverAt;}
    if(p.team===1&&b.lastTeam===0)rivalPasses=0;if(b.owner!==null){players[b.owner].cooldown=rules.tackleCooldown;players[b.owner].hands=false;}
    // v24.1: a clean tackle makes the carrier stumble and run on (stumble_light); he never falls without a foul.
    if(fouls241&&b.owner!==null&&players[b.owner].team!==p.team&&players[b.owner].role!=='keeper'){const loser=players[b.owner];loser.stumbleTime=SOCCER_FOULS_V241.stumbleSeconds;loser.fouledTime??=0;}
    const mayHandle=p.role==='keeper'&&inPenaltyArea(p,p,s,config)&&inPenaltyArea(p,b,s,config)&&b.lastTeam!==p.team;
    const received=s.passTarget?.player===p.id&&b.lastTeam===p.team;
    const reception=received?receiveBallMotion(p,b,config):null;
    // v2 presentation hint (never read by the simulation): a pass has just reached him; the view plays the short first touch for the ball's height.
    if(aiV2&&received&&p.role!=='keeper'){p.receiveTime=.5;p.receiveHeight=b.y;p.receiveSpeed=Math.hypot(p.vx,p.vz);}
    b.thrower=null;Object.assign(b,{flight:null,owner:p.id,lastTeam:p.team,lastPlayer:p.id,grace:ph.possessionGrace,vx:0,vz:0,vy:0,curve:0});
    if(reception)Object.assign(p,reception);
    p.hands=mayHandle;p.hold=0;
    if(p.hands)p.catchTime=config.goalkeeping.catchSeconds;
    if(p.team===0&&role!=='keeper'&&p.role!=='keeper')selectPlayer(p.id);s.passTarget=null;s.charging=false;s.charge=0;s.chargeKind=null;
  }
  // A lob aimed at a team-mate in the box can be headed from a little further and a little lower (v2): the receiver's run decides the exact point.
  const crossConfig=aiV2?{...config,aerial:{...config.aerial,reach:config.aerial.crossReach??1.9,minHeight:config.aerial.crossMinHeight??.8},assistance:{...config.assistance,contact:{...config.assistance?.contact,headReach:config.aerial.crossReach??1.9}}}:config;
  // Deterministic in [-1,1] from the seed, the header taker and the clock; it must not draw from the match RNG (other streams would shift).
  const headNoise=p=>{const v=Math.sin(seed*12.9898+p.id*78.233+s.elapsed*37.719)*43758.5453;return ((v-Math.floor(v))*2-1);};
  function aerialStrike(p,clear=false,aim=null,cfg=config,auto=false){
    if(!canHead(p,s.ball,cfg))return false;
    const b=s.ball,d=direction(p.team),intent=aim||{x:d*hx-b.x,z:-b.z},len=Math.hypot(intent.x,intent.z)||1;
    // v2: a header off a cross is not a laser. The automatic header (the child did not press anything) is aimed at a point on the goal line that wobbles by up to +-aerial.headSpreadGoals goal widths
    // (default 1: about half of them are on target), and the power is aerial.headPower (cross bench: 70-80% of headers went in without this).
    const wobble=aiV2&&auto&&!clear?(config.aerial.headSpreadGoals??1)*config.pitch.goalWidth*headNoise(p):0;
    if(aiV2&&auto&&!clear&&!aim)intent.z=wobble-b.z;
    const power=clear?config.aerial.clearPower:(aiV2&&auto?config.aerial.headPower??.4:config.aerial.power),speed=ph.shotSpeed+power*ph.shotBoost,ang=Math.atan2(intent.z,intent.x);
    p.fx=Math.cos(ang);p.fz=Math.sin(ang);p.headerTime=config.aerial.seconds;p.kickTime=0;p.cooldown=aiConfig.kickCooldown;
    Object.assign(b,{owner:null,flight:null,thrower:null,vx:p.fx*speed,vz:p.fz*speed,vy:config.aerial.lift,curve:0,lastTeam:p.team,lastPlayer:p.id,grace:ph.possessionGrace});
    b.shot={speed,aim:Math.min(1,Math.abs(b.z)/(config.pitch.goalWidth/2)),distance:Math.abs(d*hx-p.x),shooter:p.id};
    s.passTarget=null;s.charging=false;s.charge=0;s.chargeKind=null;
    event(clear?'clearance':'header',{player:p.id,team:p.team});return true;
  }
  let leftId=null,leftAt=-Infinity;
  function selectPlayer(id){
    if(s.controlled!==id){leftId=s.controlled;leftAt=s.elapsed;s.controlled=id;s.selectionTime=.35;s.switchCooldown=config.tactics.switchCooldownSeconds;selectedAt=s.elapsed;}
    s.defenseIdle=0;s.autoSwitchCandidate=null;s.charging=false;s.charge=0;s.chargeKind=null;
  }
  /** Air v23: where the controlled player can meet the high ball coming down (null when none inside the header time). */
  function airMeet(p){
    const b=s.ball;if(!airV23||!p||p.role==='keeper'||b.owner!==null||!(b.flight||b.y>.6||b.vy>2))return null;
    return aerialMeet(p,b,config,{horizon:SOCCER_LOB.headerWindow,speed:(config.players.speed+(p.speed-1)*config.players.speedPerRank)*personal(p).pace});
  }
  /** Air v23: the header goes at goal from the child's side of play, away from goal (a clearance) when it is the rival's ball in the own half. */
  function armedAim(p){
    const b=s.ball,d=direction(p.team),defending=b.lastTeam!==p.team&&b.x*d<0;
    return headerAim(p,b,s.attackDir,p.team,config.pitch,{defending,stick:s.moving?s.aim:null});
  }
  /** v24.1: the controlled player's running speed (the same the header prompt uses). */
  function airSpeed(p){return (config.players.speed+(p.speed-1)*config.players.speedPerRank)*personal(p).pace;}
  /** v24.1: the header contact the armed header of the child's player uses (canHead with the team-mate cross values). */
  function airHeader(){const a=crossConfig.aerial;return {min:a.minHeight,max:a.maxHeight,reach:Math.min(a.reach,Math.max(0,crossConfig.assistance?.contact?.headReach??1.2))};}
  /** v24.1: arm a volley, a header or a scissor kick for the high ball on its way (kept until it arrives, like the v23 header press). */
  function armAir(kind,options){const meet=options.meets?.[kind]||options.arrival;s.headerArm={player:s.controlled,until:s.elapsed+Math.min(SOCCER_AIR_V241.armSeconds,meet.t+.35),at:s.elapsed,kind};event('header-armed',{player:s.controlled,team:0,t:meet.t,kind});}
  // An explicit v24.1 foot contact owns both the receiver's run and the contact;
  // ordinary cross assistance must not turn that selected action into a header.
  const armedAirChoice=p=>airChoice&&s.headerArm?.player===p.id&&(s.headerArm.kind==='volley'||s.headerArm.kind==='scissor');
  /** v24.1: the volley / backward scissor strike: a shot at goal from the air (the scissor kicker has his back to goal and lies on it for
   * SOCCER_AIR_V241.scissor.recover afterwards). The ball is aimed to cross the goal line at a catchable height, like a header. */
  function airKick(p,kind){
    const w=SOCCER_AIR_V241[kind],b=s.ball,d=direction(p.team),keeper=players.find(q=>q.team!==p.team&&q.role==='keeper')||null;
    const aim=soccerAirAim(p,b,s.attackDir,p.team,config.pitch,{stick:s.moving?s.aim:null,keeper});
    const speed=(ph.shotSpeed+w.power*ph.shotBoost)*(1+(p.kick-1)*config.players.kickPerRank)*personal(p).power;
    const range=Math.max(1,Math.abs((d*hx-b.x)/(Math.abs(aim.x)>1e-3?aim.x:1e-3))),T=range/Math.max(1,speed),g=config.ball?.gravity??12,goalY=(config.pitch.goalHeight||2.44)*(kind==='scissor'?.42:.38);
    const vy=clamp((goalY-b.y+.5*g*T*T)/T,-2.5,w.lift+5);
    p.fx=kind==='scissor'?-aim.x:aim.x;p.fz=kind==='scissor'?-aim.z:aim.z;p.headerTime=w.seconds;p.aerialKind=kind;p.kickTime=0;p.cooldown=aiConfig.kickCooldown;p.fouledTime??=0;
    if(kind==='scissor')p.recover=w.seconds+w.recover;
    Object.assign(b,{owner:null,flight:null,thrower:null,vx:aim.x*speed,vz:aim.z*speed,vy,curve:0,lastTeam:p.team,lastPlayer:p.id,grace:ph.possessionGrace});
    b.shot={speed,aim:Math.min(1,Math.abs(b.z+(d*hx-b.x)*aim.z/(Math.abs(aim.x)>1e-6?aim.x:1e-6))/(config.pitch.goalWidth/2)),distance:Math.abs(d*hx-p.x),shooter:p.id};
    s.passTarget=null;s.charging=false;s.charge=0;s.chargeKind=null;
    event('shot',{team:p.team,player:p.id,power:w.power,assisted:false,aerial:kind});return true;
  }
  /** Air v23 lob button: a high pass whose range reaches the team-mate the stick points at (loftDestination snaps to him), at least a loft. */
  function lobPower(p){
    const aim=s.moving?s.aim:{x:p.fx,z:p.fz},cos=Math.cos((config.assistance?.passing?.coneDegrees??38)*Math.PI/180);let best=null,score=-Infinity;
    for(const q of players){if(q.team!==p.team||q.id===p.id||q.role==='keeper'||q.recover>0)continue;const dx=q.x-p.x,dz=q.z-p.z,l=Math.hypot(dx,dz);if(l<config.passing.minDistance*.8||l>config.passing.maxDistance+2)continue;const c=(dx*aim.x+dz*aim.z)/l;if(c<cos)continue;const v=c*2-l*.02+(q.x-p.x)*direction(p.team)*.03;if(v>score){score=v;best=l;}}
    const range=best??(config.passing.minDistance+config.passing.maxDistance)/2,min=config.passing.minDistance,max=config.passing.maxDistance;
    return clamp(Math.max(SOCCER_LOB.minPower,(range-min)/Math.max(1,max-min)),0,1);
  }
  /** The kicker's stick is still pushed the way it was at release: it is a leftover, not a new order
   * to the receiver, so he keeps running onto the ball. Any clear change of direction is his. */
  function staleStick(target,mx,mz,length){
    if(!target.stick||length<=aiConfig.idleThreshold)return false;
    const cosine=(mx*target.stick.x+mz*target.stick.z)/length;
    return cosine>Math.cos((config.assistance?.contact?.staleStickDegrees??30)*Math.PI/180);
  }
  function rememberAction(kind,p,aim){
    s.bufferedAction={kind,player:p.id,remaining:bufferFor(kind,p),released:false,aim:aim?{...aim}:null};
  }
  function resolveAction(input,p){
    const action=s.bufferedAction;if(!action)return;
    if(action.player!==p.id||(action.remaining-=step)<0){if(action.lunge&&action.player===p.id)p.stealCooldown=Math.max(p.stealCooldown,V249.lunge.missCooldown);s.bufferedAction=null;return;}
    if(p.cooldown>0||p.recover>0||p.slideTime>0)return;
    if(action.kind==='shot'&&canHead(p,s.ball,config)){
      if(aerialStrike(p,false,action.aim?.manual?action.aim:s.headerAim)){s.bufferedAction=null;held=false;pendingRelease=false;}return;
    }
    if(action.kind==='steal'){
      if(distance(p,s.ball)<=config.steal.reach&&p.stealCooldown<=0){p.stealCooldown=config.steal.cooldownSeconds;standingAttempt(p);s.bufferedAction=null;}return;
    }
    if(s.ball.owner!==p.id)return;
    const pass=action.kind==='pass',stillHeld=pass?!!input.passHeld:held;
    if(pass&&action.aim)s.passAim=action.aim;if(!pass&&action.aim)s.kickAim=action.aim;
    s.bufferedAction=null;
    if(stillHeld&&!action.released){s.charging=true;s.chargeKind=pass?'pass':'shot';s.charge=0;}
    else {kick(p,action.power??(pass?0:.12),pass);s.charging=false;s.charge=0;s.chargeKind=null;}
  }
  /** A tackle pressed out of reach: kept for a moment when the ball is a step away; v24.9: from further out the player lunges at the carrier. */
  function stealWait(p){
    const b=s.ball,m=distance(p,b);if(m<=config.steal.reach)return false;
    if(v249.lunge&&soccerLungeAllowed(p,b,b.owner===null?null:players[b.owner],config.steal.reach,rules.pickupHeight)){rememberAction('steal',p);s.bufferedAction.remaining=V249.lunge.seconds;s.bufferedAction.lunge=true;event('lunge',{player:p.id,team:p.team});return true;}
    if(m<config.steal.reach+.75){rememberAction('steal',p);return true;}
    return false;
  }
  function standingAttempt(p){p.stealTime=config.steal.animationSeconds;const dx=s.ball.x-p.x,dz=s.ball.z-p.z,len=Math.hypot(dx,dz)||1;p.fx=dx/len;p.fz=dz/len;return attempt(p,config.steal,'steal');}
  function attempt(p,settings,type,contact=null){
    const b=s.ball,owner=b.owner===null?null:players[b.owner];
    if(owner?.hands||owner?.team===p.team||!contact&&(distance(p,b)>settings.reach||b.y>rules.pickupHeight))return false;
    const base=typeof settings.baseChance==='number'?settings.baseChance:settings.baseChance[difficulty];
    // A late or rear slide is riskier: the same duel, slightly less likely to win.
    const chance=clamp((base*(1+(p.guard-1)*config.players.defensePerRank)+personal(p).defense+(p.card.defense-(owner?.card.defense??config.card.initial))*config.roster.duelWeight)*stealApproach(p,owner,config)*(1-(contact?.risk??0)*.35),0,1),won=rng()<chance;
    // v24.1: a standing tackle from behind may go through the man (deterministic roll; the shared RNG sequence is untouched).
    if(fouls241&&type==='steal'&&!contact&&owner&&s.phase==='playing'){
      const foul=soccerStandingFoul({behind:stealApproach(p,owner,config)<1,won,owner,roll:soccerFoulRoll(tickCount,p.id,seed,1)});
      if(foul){event(type,{player:p.id,won:false,foul:true});callFoul(p,owner,'steal',foul);return false;}
    }
    if(won){
      if(contact){b.x=contact.ballX;b.z=contact.ballZ;b.y=contact.ballY;}
      if(!contact||distance(p,b)<=settings.reach)takeBall(p);
      else{
        // The swept foot blocked a fast ball past the tackler's body: deflect it
        // at the real contact instead of granting remote possession.
        if(owner){owner.cooldown=rules.tackleCooldown;owner.hands=false;}
        Object.assign(b,{owner:null,flight:null,thrower:null,shot:null,vx:p.slideX*4,vz:p.slideZ*4,vy:0,curve:0,lastTeam:p.team,lastPlayer:p.id,grace:ph.possessionGrace});s.passTarget=null;
      }
    }
    event(type,{player:p.id,won,...(contact?{late:contact.late,behind:contact.behind,kind:p.slideKind}:null)});return won;
  }
  /** A foul is called: the free kick or the penalty, or (full match) play on with the advantage. `stop` ends the tackler's own action on the
   * whistle (a slide). v24.1: the fouled carrier goes down and gets up during the stoppage (fall_foul + getup_foul) and a team-mate takes the
   * free kick; with v24.1 off the event, the order and the restart are exactly v24's. */
  function callFoul(tackler,owner,kind,{late=false,behind=false}={},stop=null){
    const at=foulRestart(tackler,s.ball,s,config);
    if(config.rules.advantage&&at.type!=='penalty'&&soccerAdvantage(at,owner,s,config)){
      pendingAdvantage={team:at.team,x:at.x,z:at.z,until:s.elapsed+(config.rules.advantage.seconds??2.5),tackler:tackler.id,victim:owner.id,late,behind,...(kind==='slide'?null:{kind})};
      event('advantage',{player:tackler.id,team:tackler.team,victim:owner.id,x:at.x,z:at.z});return false;
    }
    stop?.();
    if(fouls241&&owner.role!=='keeper'){const down=soccerFouledSeconds();owner.fouledTime=down;owner.stumbleTime=0;owner.recover=Math.max(owner.recover||0,down);owner.vx=owner.vz=0;}
    event('foul',{player:tackler.id,team:tackler.team,victim:owner.id,kind,late,behind,x:s.ball.x,z:s.ball.z,penalty:at.type==='penalty'});
    restart(at.type,at.team,at.x,at.z,fouls241?owner.id:-1);return true;
  }
  /** The sliding foot sweeps the ball's path inside this fixed tick: the first
   * real contact is resolved before any later post or line crossing. */
  function slidingContact(from,to){
    if(!players.some(p=>p.slideTick===tickCount&&!p.slideAttempted))return false;
    let first=null,tackler=null;
    const crossing=pitchCrossing(from,to,config),frame=goalFrameContact(from,to,config),owner=to.owner===null?null:players[to.owner];
    for(const p of players){
      if(p.slideTick!==tickCount||p.slideAttempted)continue;
      const hit=sweptSlideContact({x:p.slideFromX,z:p.slideFromZ},p,from,to,config,slideVariant(config,p.slideKind),{elapsed:p.slideAge,dt:step,owner});
      if(!hit||crossing&&hit.time>crossing.time||frame&&hit.time>frame.time||first&&hit.time>=first.time)continue;
      first=hit;tackler=p;
    }
    if(!first)return false;
    tackler.slideAttempted=true;tackler.slideBehind=first.behind;tackler.slideLate=first.late;
    first.ballX=from.x+(to.x-from.x)*first.time;first.ballZ=from.z+(to.z-from.z)*first.time;first.ballY=from.y+(to.y-from.y)*first.time;
    tackler.slideWon=attempt(tackler,slideVariant(config,tackler.slideKind),'slide-contact',first);
    if(rulesV1&&!tackler.slideWon){
      // Deterministic roll from tick, tackler and seed (as the rival slide): the shared RNG sequence is untouched.
      const foul=slideFoul(first,false,tackler,owner,config,((Math.imul((tickCount*197+tackler.id)^seed,2654435761)>>>0)%10000)/10000);
      if(foul){
        // The tackler's slide ends on the whistle; he gets up during the stoppage instead of sliding on frozen.
        // Full match (rules.advantage, soccer-full.mjs): the carrier kept the ball in the rivals' half, so play on; the free kick is given
        // where the foul was only if his team loses the ball within advantage.seconds (tick). The slide goes on as a lost duel.
        return callFoul(tackler,owner,'slide',foul,()=>{const variant=slideVariant(config,tackler.slideKind);tackler.slideTime=0;tackler.recover=slideRecoverySeconds(variant,{won:false,behind:first.behind,late:first.late});});
      }
    }
    return false;
  }
  let distributionLayout=null;
  /** Outlets for a keeper holding the ball: two short options inside the throw reach
   * on either side, one runner far enough for a punt. Slots stick to IDs for 1.2 s
   * so crossing runners do not swap jobs; other team-mates keep the open-play shape. */
  function distributionOutlet(keeper,p){
    if(!distributionLayout||distributionLayout.owner!==keeper.id||distributionLayout.at+1.2<s.elapsed||Math.hypot(distributionLayout.x-keeper.x,distributionLayout.z-keeper.z)>2.5){
      const d=direction(keeper.team),reach=(config.restarts.throwReach||9)*.8,inset=Math.max(rules.playerBoundary,.5),side=Math.min(hz-inset,Math.sqrt(Math.max(1,reach*reach-16))),far=Math.min(config.goalkeeping.puntMinDistance??14,hx*.7);
      const mates=players.filter(q=>q.team===keeper.team&&q.id!==keeper.id&&q.role!=='keeper').sort((a,b)=>distance(a,keeper)-distance(b,keeper)||a.id-b.id),targets=[];
      const slots=[[4,side,'goal-kick-outlet'],[4,-side,'goal-kick-outlet'],[far,keeper.z*.3,'goal-kick-run']];
      mates.slice(0,slots.length).forEach((q,i)=>{const [ahead,z,duty]=slots[i];targets[q.id]={x:clamp(keeper.x+d*ahead,-hx+inset,hx-inset),z:clamp(i<2?keeper.z+z:z,-hz+inset,hz-inset),duty};});
      distributionLayout={owner:keeper.id,at:s.elapsed,x:keeper.x,z:keeper.z,targets};
    }
    return distributionLayout.targets[p.id]||null;
  }
  function sprint(dt,moving,requested,available){sprintMeterStep(s.sprint,config.sprint,dt,{requested,moving,available,regen:effects.regen});}
  function restart(type,teamId,x,z,exclude=-1) {
    pendingAdvantage=null;
    // Pitch v23 (config.pitch.v23, soccer-v23.mjs): the goal kick inside the goal area the view draws, the corner inside its arc.
    if(type==='goalKick'){if(config.pitch.v23)({x,z}=goalKickSpot(Math.sign(x),Math.sign(z||s.ball.z||1),config.pitch));else{x=Math.sign(x)*(hx-config.pitch.goalAreaDepth);z=Math.sign(z||s.ball.z||1)*config.pitch.goalAreaWidth/2;}}
    if(type==='corner'&&config.pitch.v23){const inset=Math.min(rules.cornerInset,config.pitch.cornerRadius*.55);x=Math.sign(x)*(hx-inset);z=Math.sign(z)*(hz-inset);}
    if(type==='penalty'){const spot=penaltySpot(teamId,s,config);x=spot.x;z=spot.z;}
    s.phase='restart';s.phaseTime=config.match.restartSeconds;s.restart={type,team:teamId,x,z,age:0,elapsed:0};
    const owner=type==='goalKick'?players.find(p=>p.team===teamId&&p.role==='keeper'):nearest(teamId,{x,z},exclude,true),r=s.restart;
    const facing=type==='corner'?{x:direction(teamId)*(hx-config.pitch.penaltyDepth/2)-r.x,z:-r.z}:type==='freeKick'||type==='penalty'?{x:direction(teamId)*hx-r.x,z:-r.z}:{x:direction(teamId),z:0},faceLength=Math.hypot(facing.x,facing.z)||1;
    r.facing={x:facing.x/faceLength,z:facing.z/faceLength};
    r.stance=type==='throwIn'?{x:r.x,z:r.z}:{x:clamp(r.x-r.facing.x*.55,-hx+rules.playerBoundary,hx-rules.playerBoundary),z:clamp(r.z-r.facing.z*.55,-hz+rules.playerBoundary,hz-rules.playerBoundary)};
    r.player=owner.id;r.from={x:owner.x,z:owner.z};r.walkSeconds=Math.max(config.restarts.walkSeconds,1.5*distance(owner,r.stance)/(config.players.speed*1.05));
    for(const p of players)p.restartMotion=p.distribution=null;
    owner.hands=false;owner.vx=owner.vz=0;owner.fx=direction(teamId);owner.fz=0;owner.slideTime=owner.recover=owner.headerTime=owner.kickTime=owner.stealTime=0;
    r.targets=createRestartLayout(r,s,config);
    // v25.0: the wall at a free kick in shooting range; the child's free kick and corner get a target the stick moves.
    if(v250.wall){const wall=soccerWall(r,{...s,players:players.filter(p=>!(teamId===1&&role!=='keeper'&&p.id===s.controlled))},config,direction(teamId));if(wall){r.wall=wall.map(w=>w.id);for(const w of wall)r.targets[w.id]={x:w.x,z:w.z,duty:'wall'};}}
    if(v250.aim&&teamId===0&&role!=='keeper'&&(type==='corner'||soccerFreeKickAimed(r,config,direction(teamId))))r.aim250=soccerAimStart(r,config,direction(teamId));
    // Everyone gets time to form a receiving/marking shape, without jumping
    // to assigned spots or advancing the live match clock.
    r.organizeSeconds=config.restarts.walkSeconds;
    for(const p of players)if(p!==owner&&p.id!==s.controlled&&r.targets[p.id])r.organizeSeconds=Math.max(r.organizeSeconds,Math.min(aiV2?(config.restarts.organizeMaxSeconds??2):3,distance(p,r.targets[p.id])/config.players.speed+.2));
    Object.assign(s.ball,{thrower:null,shot:null,flight:null,x,z,y:ph.ballRadius,vx:0,vz:0,vy:0,curve:0,owner:owner.id,grace:rules.restartGrace,lastTeam:teamId,lastPlayer:owner.id});
    if(role!=='keeper'&&s.controlled===owner.id)selectPlayer(nearest(0,s.ball,owner.id,true).id);if(role==='keeper')s.controlled=2;s.passTarget=null;s.chargeKind=null;s.actionAim=s.kickAim=s.passAim=null;
    s.charging=false;s.charge=0;event('restart',{restart:type,team:teamId});
  }
  /** A throw reaches about restarts.throwReach metres: pick the most open team-mate
   * inside it, never a distant runner the ball cannot reach. */
  function throwInTarget(p,r,long=false){
    return restartThrowTarget(p,r,s,config,long);
  }
  function restartClearance(p,r){
    if(r.type==='penalty'){
      // Rules v1: the taker and both keepers stay; everyone else waits outside the attacked area.
      if(p.id===r.player||p.role==='keeper')return null;
      const d=direction(r.team),line=hx-config.pitch.penaltyDepth;
      return p.x*d>line-.2&&Math.abs(p.z)<config.pitch.penaltyWidth/2+.3?{x:d*(line-.6),z:p.z}:null;
    }
    if(p.team===r.team||p.role==='keeper')return null;
    if(r.type==='goalKick'){
      const d=direction(r.team),line=-hx+config.pitch.penaltyDepth;
      if(p.x*d<line&&Math.abs(p.z)<config.pitch.penaltyWidth/2)return {x:d*(line+.35),z:p.z};
    }
    const space=r.type==='throwIn'?config.restarts.opponentSpace||0:r.type==='corner'?3:r.type==='freeKick'?rules.freeKickSpace||9.15:0;
    if(!space)return null;const dx=p.x-r.x,dz=p.z-r.z,l=Math.hypot(dx,dz);if(l>=space-1e-7)return null;
    const limitX=hx-rules.playerBoundary,limitZ=hz-rules.playerBoundary,radius=space+.3;
    const radial={x:clamp(r.x+(l?dx/l:-direction(r.team))*radius,-limitX,limitX),z:clamp(r.z+(l?dz/l:-Math.sign(r.z)||1)*radius,-limitZ,limitZ)};
    if(distance(radial,r)>=space+.05)return radial;
    // At a corner the outward ray can hit both pitch limits. Choose the nearest
    // legal point on the in-field arc, rather than walking forever into a wall.
    const ix=-Math.sign(r.x)||-direction(r.team),iz=-Math.sign(r.z)||1,n=Math.hypot(ix,iz),ux=ix/n,uz=iz/n;
    let best=null,cost=Infinity;
    for(let k=0;k<16;k++){const a=k*Math.PI/8,cos=Math.cos(a),sin=Math.sin(a),x=r.x+(ux*cos-uz*sin)*radius,z=r.z+(ux*sin+uz*cos)*radius;
      if(Math.abs(x)>limitX||Math.abs(z)>limitZ)continue;const range=Math.hypot(x-p.x,z-p.z);if(range<cost){best={x,z};cost=range;}}
    return best||{x:clamp(r.x-direction(r.team)*radius,-limitX,limitX),z:clamp(r.z-Math.sign(r.z)*radius,-limitZ,limitZ)};
  }
  function moveRestartMember(p,dx,dz,pace=1){
    const r=s.restart,oldX=p.x,oldZ=p.z,wasLegal=!restartClearance(p,r);
    if(p.id===s.controlled&&role==='keeper')moveControlledKeeper(p,dx,dz,step);else move(p,dx,dz,step,pace);
    if(!wasLegal||!restartClearance(p,r))return;
    const travelX=p.x-oldX,travelZ=p.z-oldZ;let low=0,high=1;
    for(let i=0;i<16;i++){const u=(low+high)/2;p.x=oldX+travelX*u;p.z=oldZ+travelZ*u;if(restartClearance(p,r))high=u;else low=u;}
    p.x=oldX+travelX*low;p.z=oldZ+travelZ*low;
    const nx=p.x-r.x,nz=p.z-r.z,length=Math.hypot(nx,nz)||1,inward=(p.vx*nx+p.vz*nz)/length;
    if(inward<0){p.vx-=nx/length*inward;p.vz-=nz/length*inward;}
  }
  function moveRestart(input){
    const r=s.restart,taker=players[r.player];
    for(const p of players){
      if(p===taker)continue;
      if(p.fouledTime>0){p.vx=p.vz=0;continue;}
      const clearance=restartClearance(p,r);
      if(clearance){const dx=clearance.x-p.x,dz=clearance.z-p.z,l=Math.hypot(dx,dz)||1;moveRestartMember(p,dx/l,dz/l);continue;}
      if(p.id===s.controlled){moveRestartMember(p,clamp(finite(input.moveX),-1,1),clamp(finite(input.moveZ),-1,1));continue;}
      const target=restartTarget(p,r,s,config)||fieldTarget(p,s,config);
      p.duty=target.duty;
      // v25.0: a man of the wall walks round the 9.15 m circle to his place (the straight way would stop him at the circle), then faces the ball.
      if(target.duty==='wall'){
        const ring=(rules.freeKickSpace||9.15)+.4,a0=Math.atan2(p.z-r.z,p.x-r.x),a1=Math.atan2(target.z-r.z,target.x-r.x),turn=Math.atan2(Math.sin(a1-a0),Math.cos(a1-a0));
        if(distance(p,r)<ring+3&&Math.abs(turn)>.06){const a=a0+Math.sign(turn)*Math.min(Math.abs(turn),.16);moveRestartMember(p,r.x+Math.cos(a)*ring-p.x,r.z+Math.sin(a)*ring-p.z,V250.wall.hurry);}
        else moveRestartMember(p,target.x-p.x,target.z-p.z,distance(p,target)>2?V250.wall.hurry:1);
        if(distance(p,target)<.4){const fx=r.x-p.x,fz=r.z-p.z,fl=Math.hypot(fx,fz)||1;p.fx=fx/fl;p.fz=fz/fl;p.vx=p.vz=0;}
        continue;
      }
      moveRestartMember(p,target.x-p.x,target.z-p.z);
    }
    // The taker is reserved for the restart. Everyone else can find space.
    const walking=r.walkSeconds??config.restarts.walkSeconds,u=clamp(r.elapsed/walking,0,1),smooth=u*u*(3-2*u),oldX=taker.x,oldZ=taker.z,stance=r.stance||r;
    taker.x=r.from.x+(stance.x-r.from.x)*smooth;taker.z=r.from.z+(stance.z-r.from.z)*smooth;
    taker.vx=(taker.x-oldX)/step;taker.vz=(taker.z-oldZ)/step;
    if(u<1){const l=Math.hypot(stance.x-r.from.x,stance.z-r.from.z)||1;taker.fx=(stance.x-r.from.x)/l;taker.fz=(stance.z-r.from.z)/l;}
    else{s.ball.owner=taker.id;s.ball.x=r.x;s.ball.z=r.z;s.ball.y=ph.ballRadius;if(!r.action){taker.fx=r.facing?.x??direction(r.team);taker.fz=r.facing?.z??0;}}
    // Prepare while the receiver chooses a pass. The overhead pose is held at
    // the authored end of preparation; accepting a button resumes at release.
    // Waiting for the button, the thrower holds the ball at the chest (the authored
    // gather), not loaded overhead: the full throw plays once a button is accepted.
    if(!r.action&&r.type==='throwIn'&&u===1)taker.restartMotion=sampleRestartAction('throwIn',Math.min(config.restarts.throwHoldSeconds??.35,Math.max(0,r.elapsed-walking)),taker.restartMotion||{});
    if(!r.action&&r.type==='corner'&&r.elapsed>=Math.max(0,walking-1.2))taker.restartMotion=sampleRestartAction('corner',Math.min(1.2,Math.max(0,r.elapsed-Math.max(0,walking-1.2))),taker.restartMotion||{});
    if(taker.restartMotion&&r.type==='throwIn'){const pose=restartBallPose(taker.restartMotion.kind,taker.restartMotion.elapsed);s.ball.x=taker.x+taker.fx*pose.forward-taker.fz*pose.side;s.ball.z=taker.z+taker.fz*pose.forward+taker.fx*pose.side;s.ball.y=pose.height;}
  }
  function readyRestart(input){
    const r=s.restart,p=players[r.player],human=r.team===0&&(role!=='keeper'||p.role==='keeper');r.age+=step;
    if(r.action){
      const motion=p.restartMotion;
      if(motion.released)releaseRestart(r,p,r.action.input,r.action.power,r.action.button);
      return;
    }
    const moving=Math.hypot(input.moveX||0,input.moveZ||0)>aiConfig.idleThreshold;
    const aim=moving?{x:input.moveX,z:input.moveZ}:r.type==='corner'?{x:direction(r.team)*(hx-config.pitch.penaltyDepth/2)-r.x,z:-r.z}:r.type==='freeKick'||r.type==='penalty'?{x:direction(r.team)*hx-r.x,z:-r.z}:{x:direction(r.team),z:r.type==='throwIn'?-Math.sign(r.z):0},length=Math.hypot(aim.x,aim.z)||1;
    s.aim={x:aim.x/length,z:aim.z/length};
    if(r.aim250&&human)soccerAimMove(r.aim250,r,clamp(finite(input.moveX),-1,1),clamp(finite(input.moveZ),-1,1),step,config,direction(r.team));
    // v25.0: a tap on a team-mate at the child's set piece is the pass to him.
    const tapMate=v250.tap&&human&&pendingTap&&pendingTap.mate!=null&&players[pendingTap.mate]?.team===0&&pendingTap.mate!==p.id?pendingTap.mate:null;if(pendingTap){pendingTap=null;if(tapMate!==null)r.button='pass';}
    // Automatic button aim belongs to the freely moving controlled teammate.
    // The reserved taker aims from the restart spot; a drag still wins.
    if(held)r.button='shot';else if(input.passHeld)r.button='pass';
    // An AI taker shoots a penalty, and a free kick inside its shooting range in front of goal.
    if(!human&&(r.type==='penalty'||r.type==='freeKick'&&hx-r.x*direction(r.team)<attack.shootDistance&&Math.abs(r.z)<config.pitch.goalWidth))r.button='shot';
    const shot=held||pendingRelease||r.button==='shot',activeAim=shot?input.kickAim:input.passAim;
    s.kickAim=shot&&activeAim?.manual?activeAim:null;s.passAim=!shot&&activeAim?.manual?activeAim:null;s.actionAim=activeAim?.manual?activeAim:null;s.moving=moving;
    s.chargeKind=shot?'shot':'pass';s.charging=!!(input.passHeld||held);const cap=shot?ph.chargeSeconds:config.passing.chargeSeconds;
    if(s.charging)s.charge=Math.min(cap,s.charge+step);
    const requested=human&&(pendingPass||pendingPassRelease||pendingRelease||tapMate!==null);
    if(r.age<config.restarts.readySeconds&&!requested||r.elapsed+1e-8<(r.walkSeconds??config.restarts.walkSeconds))return;
    if(human?!(pendingPass||pendingPassRelease||pendingRelease||tapMate!==null)&&r.age<config.restarts.idleReleaseSeconds:r.age<config.restarts.aiReleaseSeconds)return;
    const power=clamp(s.charge/cap,0,1),button=tapMate!==null?'pass':shot?'shot':'pass';
    r.action={input:{moveX:finite(input.moveX),moveZ:finite(input.moveZ),passAim:input.passAim?{...input.passAim}:null,kickAim:input.kickAim?{...input.kickAim}:null},power,button,automatic:!(pendingPass||pendingPassRelease||pendingRelease||tapMate!==null),...(tapMate!==null?{tapMate}:null)};
    const manual=activeAim?.manual?activeAim:null;
    if(manual)s.aim=manual;
    else if(r.type==='throwIn'&&!moving){const target=throwInTarget(p,r,button==='shot');if(target){const point=teamPassPoint(target,config),dx=point.x-r.x,dz=point.z-r.z,length=Math.hypot(dx,dz)||1;s.aim={x:dx/length,z:dz/length};}}
    if(r.type==='throwIn'){const z=-Math.sign(r.z)*Math.max(config.restarts.inwardMinimum,Math.abs(s.aim.z)),length=Math.hypot(s.aim.x,z)||1;s.aim={x:s.aim.x/length,z:z/length};}
    p.restartMotion=sampleRestartAction(r.type,p.restartMotion?.kind===restartClipKind(r.type)?p.restartMotion.elapsed:0);p.fx=s.aim.x;p.fz=s.aim.z;
    if(r.type==='throwIn'){const pose=restartBallPose(r.type,p.restartMotion.elapsed);s.ball.x=p.x+p.fx*pose.forward-p.fz*pose.side;s.ball.z=p.z+p.fz*pose.forward+p.fx*pose.side;s.ball.y=pose.height;}
    // An accepted release cannot be replaced by a second edge while winding up.
    consumeHeldActions();clearInput();event('restart-windup',{player:p.id,team:p.team,restart:r.type});
  }
  function releaseRestart(r,p,input,power,button){
    const human=r.team===0&&(role!=='keeper'||p.role==='keeper'),moving=Math.hypot(input.moveX||0,input.moveZ||0)>aiConfig.idleThreshold;
    const activeAim=button==='shot'?input.kickAim:input.passAim,aimed=activeAim?.manual?activeAim:moving?{x:input.moveX,z:input.moveZ}:null;
    s.aim=aimed||{x:p.fx,z:p.fz};s.passAim=aimed?.manual?aimed:null;s.moving=moving;
    p.cooldown=0;s.ball.owner=p.id;s.phase='playing';
    if(r.wall){wallIds=r.wall;wallUntil=s.elapsed+V250.wall.seconds;}
    const tapped=r.action?.tapMate!=null?players[r.action.tapMate]:null;
    if(r.type!=='throwIn'){s.ball.x=r.x;s.ball.z=r.z;s.ball.y=ph.ballRadius;}
    if(r.type==='throwIn'){
      // No drag and no stick: throw to the best open team-mate, at a strength that
      // reaches them (measured 29/10/2026: a fixed 10 m/s crossed the whole pitch).
      const manualThrow=(aimed?.manual||moving)&&!tapped,mate=tapped&&distance(tapped,r)<=(config.restarts.throwReach||9)*1.25?tapped:manualThrow||!config.restarts.throwReach?null:throwInTarget(p,r,button==='shot'),matePoint=mate?teamPassPoint(mate,config):null;
      const aim=(tapped&&matePoint?null:aimed)||(matePoint?{x:matePoint.x-s.ball.x,z:matePoint.z-s.ball.z}:s.aim),dx=aim.x,dz=-Math.sign(r.z)*Math.max(config.restarts.inwardMinimum,Math.abs(aim.z)),len=Math.hypot(dx,dz)||1;
      p.fx=dx/len;p.fz=dz/len;
      const pose=restartBallPose('throwIn',restartActionProfile('throwIn').contact);
      s.ball.x=p.x+p.fx*pose.forward-p.fz*pose.side;s.ball.z=p.z+p.fz*pose.forward+p.fx*pose.side;s.ball.y=pose.height;
      const reach=(config.restarts.throwReach||9)*(.6+.4*power),target=matePoint||{x:s.ball.x+p.fx*reach,z:s.ball.z+p.fz*reach};
      const flight=createLoftFlight(s.ball,target,config,power);
      Object.assign(s.ball,flight,{owner:null,lastTeam:r.team,lastPlayer:p.id,grace:rules.restartGrace,thrower:p.id,shot:null});p.throwTime=config.restarts.throwSeconds;
      // The chosen team-mate comes to meet the throw instead of waiting to be beaten to it.
      if(mate){s.passTarget={player:mate.id,x:flight.flight.x,z:flight.flight.z,startX:s.ball.x,startZ:s.ball.z,distance:Math.hypot(flight.flight.x-s.ball.x,flight.flight.z-s.ball.z),time:config.passing.runSeconds,kind:'ground'};if(r.team===0&&role!=='keeper'&&mate.role!=='keeper')selectPlayer(mate.id);}
      event('throw',{player:p.id,target:mate?.id??null});
    }else if(r.type==='freeKick'||r.type==='penalty'){
      // Rules v1: the shot button (always, at a penalty) is a real shot at goal; the pass button plays a ground pass.
      if(button==='shot'||r.type==='penalty'){s.kickAim=activeAim?.manual?activeAim:null;
        // v25.0: the child's free kick in range goes at the target he moved (a drag on the button still aims by hand).
        if(human&&r.aim250&&r.type==='freeKick'&&!s.kickAim)shot250={free:true,r,aim:{...r.aim250}};
        kick(p,human?power:r.team===1?aiConfig.opponentShotPower+stage*aiConfig.opponentPowerPerStage:aiConfig.teamShotPower,false);shot250=null;}
      else{order250=tapped?soccerTapPass(p,tapped,s,config,direction(r.team)):null;kick(p,order250?order250.power:power,true);order250=null;}
    }else {
      const long=button==='shot'||r.type==='corner'&&(!human||r.action.automatic),strength=long?Math.max(config.restarts.defaultCornerPower,power):power;
      // v25.0: the child's corner is a cross to the target he moved; a tap on a team-mate is the pass to him.
      order250=tapped?soccerTapPass(p,tapped,s,config,direction(r.team)):human&&long&&r.type==='corner'&&r.aim250&&!aimed?.manual?soccerTapSpace(p,r.aim250,s,config,direction(r.team),{force:true,speed:airSpeed(p)}):null;
      kick(p,order250?order250.power:strength,true,!order250&&r.type==='corner'&&!human);order250=null;
    }
    consumeHeldActions();s.restart=null;s.charge=0;s.charging=false;s.chargeKind=null;clearInput();
  }
  function goal(teamId) {
    s.ball.flight=null;s.passTarget=null;s.score[teamId]++;s.phase='goal';s.phaseTime=config.match.goalSeconds;s.charging=false;s.charge=0;
    s.scorer=s.ball.lastPlayer;s.goalTeam=teamId;event('goal',{team:teamId,player:s.scorer});
  }
  function ball(dt) {
    const b=s.ball;let from={x:b.x,y:b.y,z:b.z};b.grace=Math.max(0,b.grace-dt);
    // An authored wind-up may swing the held ball a little past the area line while the feet stay inside: that is not carrying.
    if(b.owner!==null){const p=players[b.owner];if(p.hands){const pose=p.restartMotion&&!p.restartMotion.released?restartBallPose(p.restartMotion.kind,p.restartMotion.elapsed):null;b.x=p.x+p.fx*(pose?.forward??config.goalkeeping.holdForward)-p.fz*(pose?.side??0);b.z=p.z+p.fz*(pose?.forward??config.goalkeeping.holdForward)+p.fx*(pose?.side??0);b.y=pose?.height??config.goalkeeping.holdHeight;b.vx=p.vx;b.vz=p.vz;b.vy=0;const puntDrop=p.distribution&&p.restartMotion.kind==='keeperPunt'&&p.restartMotion.elapsed>=restartActionProfile('keeperPunt').drop;if(!inPenaltyArea(p,p,s,config)||!puntDrop&&!p.distribution&&!inPenaltyArea(p,b,s,config)){p.hands=false;b.y=ph.ballRadius;}}
      else {Object.assign(b,followDribbleBall(p,b,dt,config,{sprintLead:p.id===s.controlled&&liveControl}));if(b.owner===null){b.lastTeam=p.team;b.lastPlayer=p.id;b.grace=.12;event('heavy-touch',{player:p.id,team:p.team});}}
    }
    else if(b.flight?.kind==='physical-loft')stepLoftBall(b,dt,config);
    else if(b.flight){const f=b.flight;f.age=Math.min(f.duration,f.age+dt);const u=f.age/f.duration;b.x=f.fromX+(f.x-f.fromX)*u;b.z=f.fromZ+(f.z-f.fromZ)*u;b.y=ph.ballRadius+4*f.height*u*(1-u);b.vy=4*f.height/f.duration*(1-2*u);if(u>=1){b.flight=null;b.vx*=config.ball.landingCarry;b.vz*=config.ball.landingCarry;b.vy=Math.abs(b.vy)*config.ball.bounce;}}
    else {
      rollBall(b,dt,config);
    }
    if(slidingContact(from,b))return;
    let crossing=pitchCrossing(from,b,config);
    const contact=goalFrameContact(from,b,config);
    if(contact&&(!crossing||contact.time<crossing.time)){
      if(b.owner!==null){players[b.owner].cooldown=rules.tackleCooldown;players[b.owner].hands=false;}
      b.owner=null;b.flight=null;s.passTarget=null;
      const n=contact.normal,normalSpeed=b.vx*n.x+b.vy*n.y+b.vz*n.z;
      for(const axis of ['x','y','z'])b['v'+axis]-=(1+ph.postBounce)*normalSpeed*n[axis];
      from={...contact.point};
      for(const axis of ['x','y','z']){from[axis]+=n[axis]*1e-5;b[axis]=from[axis]+b['v'+axis]*dt*(1-contact.time);}
      b.y=Math.max(ph.ballRadius,b.y);b.curve=0;event('post',{kind:contact.kind});
      crossing=pitchCrossing(from,b,config);
    }
    if(crossing){
      const end=crossing.axis==='x';
      if(end&&Math.abs(from.x)<=hx+ph.ballRadius&&Math.abs(crossing.z)<config.pitch.goalWidth/2-ph.ballRadius-config.pitch.postRadius&&crossing.y<config.pitch.goalHeight-ph.ballRadius-config.pitch.postRadius){
        const scoring=crossing.side*s.attackDir>0?0:1;
        if(b.thrower!=null){const opponentGoal=scoring===b.lastTeam;restart(opponentGoal?'goalKick':'corner',opponentGoal?1-scoring:scoring,crossing.side*(hx-(opponentGoal?rules.goalKickInset:rules.cornerInset)),opponentGoal?crossing.z:Math.sign(crossing.z||1)*(hz-rules.cornerInset));}
        else goal(scoring);
        return;
      }
      const defender=crossing.x*s.attackDir>0?1:0;
      const corner=end && b.lastTeam===defender;
      const teamId=end?(corner?1-defender:defender):1-b.lastTeam;
      restart(!end?'throwIn':corner?'corner':'goalKick',teamId,end?(corner?crossing.side*(hx-rules.cornerInset):crossing.side*(hx-rules.goalKickInset)):clamp(crossing.x,-hx+rules.sideGoalInset,hx-rules.sideGoalInset),corner?Math.sign(crossing.z||1)*(hz-rules.cornerInset):end?crossing.z:crossing.side*(hz-rules.sideInset));return;
    }
    // v25.0: a ball driven into the wall just after the free kick is knocked away (deterministic roll; the shared RNG is untouched).
    if(wallIds&&b.owner===null){if(s.elapsed>wallUntil)wallIds=null;else for(const id of wallIds){const p=players[id];if(b.lastTeam===p.team)continue;const out=soccerWallBlock(p,b,soccerFoulRoll(tickCount,p.id,seed,7));
      if(out){Object.assign(b,{flight:null,shot:null,thrower:null,vx:out.vx,vz:out.vz,vy:out.vy,curve:0,lastTeam:p.team,lastPlayer:p.id,grace:ph.possessionGrace});s.passTarget=null;p.cooldown=.5;event('wall-block',{player:p.id,team:p.team});wallIds=null;break;}}}
    for(const p of players) {
      if(p.id===b.thrower||p.id===b.owner || p.cooldown>0 || p.recover>0 || p.slideTime>0)continue;
      const handsAllowed=b.lastTeam!==p.team&&p.role==='keeper'&&inPenaltyArea(p,p,s,config)&&inPenaltyArea(p,b,s,config);
      const receivingCross=b.flight&&b.vy<0&&s.passTarget?.kind==='loft'&&s.passTarget.player===p.id&&p.team===b.lastTeam&&p.role!=='keeper'&&b.x*direction(p.team)>hx-config.pitch.penaltyDepth&&Math.abs(b.z)<config.pitch.penaltyWidth/2;
      if(receivingCross&&!armedAirChoice(p)){const hc=p.team===0?crossConfig:config;if(canHead(p,b,hc)){p.autoHeadTime+=dt;if(p.autoHeadTime+1e-8>=config.aerial.autoHeaderDelaySeconds&&aerialStrike(p,false,null,hc,true))break;continue;}else p.autoHeadTime=0;}else p.autoHeadTime=0;
      if(b.y>rules.pickupHeight){if(p.team===1&&p.role!=='keeper'&&b.x*direction(p.team)<-hx+config.aerial.clearanceZone&&aerialStrike(p,true))break;if(!handsAllowed||b.y>config.aerial.keeperHeight)continue;}
      const dist=distance(p,b),owner=b.owner===null?null:players[b.owner];
      if(owner) {
        if(owner.hands)continue;
        if(p.id===s.controlled)continue;
        const reach=handsAllowed?aiConfig.keeperBaseReach+(p.team===0?aiConfig.teamKeeper:opponent.keeper)*aiConfig.keeperReachScale:p.team===0?rules.stealRadius:Math.max(opponent.tackleReach,attack.tackleReach);
        if(p.team===owner.team || b.grace>0 || dist>reach)continue;
        const duel=Math.max(0,1+(p.card.defense-owner.card.defense)*config.roster.duelWeight);
        const rate=duel*(p.team===0?aiConfig.teamStealRate*(1+(p.guard-1)*config.players.defensePerRank):Math.max(opponent.stealRate,attack.stealRate))+(handsAllowed?(p.team===0?aiConfig.teamKeeper:opponent.keeper)*aiConfig.keeperStealRate:0);
        if(rng()>1-Math.exp(-rate*stealApproach(p,owner,config)*dt))continue;
        // v24.1: a rival who wins the ball from behind the child's carrier may have gone through the man: the referee calls it.
        if(fouls241&&p.team===1&&owner.team===0&&s.phase==='playing'){const foul=soccerStandingFoul({behind:stealApproach(p,owner,config)<1,won:true,ai:true,owner,roll:soccerFoulRoll(tickCount,p.id,seed,2)});if(foul){callFoul(p,owner,'steal',foul);break;}}
        owner.cooldown=rules.tackleCooldown;
      } else {
        const keeper=handsAllowed && b.lastTeam!==p.team && Math.hypot(b.vx,b.vz)>aiConfig.keeperFastBall;
        const radius=keeper?aiConfig.keeperBaseReach+(p.team===0?aiConfig.teamKeeper:opponent.keeper)*aiConfig.keeperReachScale+(v250.keeper&&p.team===1?V250.keeper.reach[Math.round(stage)-1]||0:0):ph.pickupRadius+(v249.magnet&&p.id===s.controlled&&p.team===0&&role!=='keeper'?V249.magnet.pickupBonus:0);
        const controlledFoot=p.id===s.controlled&&!keeper&&canContactBall(p,b,config);
        // v24.1: the child asked for a volley or a scissor kick: the ball is met with that, not trapped on the way
        if(airChoice&&s.headerArm?.kind&&s.headerArm.kind!=='header'&&s.headerArm.player===p.id&&b.y>ph.ballRadius+.25)continue;
        if(dist>radius&&!controlledFoot || (b.grace>0 && p.id===b.lastPlayer))continue;
        if(keeper){p.diveTime=config.goalkeeping.diveSeconds;p.diveZ=Math.sign(b.z-p.z)||1;}
        if(keeper && rng()>Math.min(.99,keeperSaveChance(p.card,players[b.shot?.shooter??b.lastPlayer]?.card??cards[0],b.shot||{speed:Math.hypot(b.vx,b.vz),aim:Math.abs(b.z)/(config.pitch.goalWidth/2),distance:0},config)*(p.team===1?config.difficulties[difficulty].keeper:1)+(p.id===s.controlled&&role==='keeper'&&p.diveCooldown>0?.12:0)+(v249.keeper&&config.full?(p.team===0?(role!=='keeper'?V249.rival.keeperSave:0):v250.keeper?V250.keeper.rivalKeeperSave+(V250.keeper.early[Math.round(stage)-1]||0):V249.rival.rivalKeeperSave):0)-(b.shot?.curved&&p.team===1?shot250Penalty(b):0))) {p.cooldown=aiConfig.keeperAttemptCooldown;continue;}
        // v24.9: a hard or wide shot is pushed away, round the post for a corner or back into play (deterministic rolls; the shared RNG is untouched).
        if(keeper&&v249.parry&&s.phase==='playing'){
          const d=direction(p.team),side=Math.sign(b.z-p.z)||Math.sign(b.z)||(p.id%2?1:-1),out=soccerParry({speed:Math.hypot(b.vx,b.vz),stretch:dist/Math.max(.01,radius),roll:soccerFoulRoll(tickCount,p.id,seed,5),roll2:soccerFoulRoll(tickCount,p.id,seed,6),ball:b,dir:d,goalX:-d*hx,side,goalWidth:config.pitch.goalWidth});
          if(out){Object.assign(b,{owner:null,flight:null,thrower:null,shot:null,vx:out.vx,vz:out.vz,vy:out.vy,curve:0,lastTeam:p.team,lastPlayer:p.id,grace:ph.possessionGrace});b.y=Math.max(b.y,.45);s.passTarget=null;p.cooldown=V249.parry.cooldown;event('parry',{player:p.id,team:p.team,kind:out.kind});break;}
        }
      }
      if(!owner&&s.passTarget&&b.lastTeam!==p.team&&p.role!=='keeper'){const sender=players[b.lastPlayer],chance=clamp(config.roster.interceptionBase+(p.card.defense-sender.card.pass)*config.roster.duelWeight,0,1);if(rng()>chance){p.cooldown=config.roster.interceptionCooldown;continue;}}
      takeBall(p);p.hold=0;event('possession',{team:p.team,player:p.id});break;
    }
  }
  function tick(input) {
    if(s.result)return;tickCount++;
    if(consumedKick){held=false;pendingKick=pendingSlide=pendingRelease=false;}
    if(consumedPass)pendingPass=pendingPassStart=pendingPassRelease=false;
    if(consumedKick&&input.kickHeld||consumedPass&&input.passHeld)input={...input,kickHeld:consumedKick?false:input.kickHeld,passHeld:consumedPass?false:input.passHeld};
    for(const p of players){p.cooldown=Math.max(0,p.cooldown-step);if(p.receiveTime>0)p.receiveTime=Math.max(0,p.receiveTime-step);p.kickTime=Math.max(0,p.kickTime-step);p.stealTime=Math.max(0,p.stealTime-step);p.headerTime=Math.max(0,p.headerTime-step);p.diveTime=Math.max(0,p.diveTime-step);p.diveCooldown=Math.max(0,(p.diveCooldown||0)-step);p.throwTime=Math.max(0,p.throwTime-step);p.catchTime=Math.max(0,p.catchTime-step);p.think-=step;p.slideCooldown=Math.max(0,p.slideCooldown-step);p.stealCooldown=Math.max(0,p.stealCooldown-step);p.recover=Math.max(0,p.recover-step);if(p.fouledTime>0)p.fouledTime=Math.max(0,p.fouledTime-step);if(p.stumbleTime>0)p.stumbleTime=Math.max(0,p.stumbleTime-step);if(p.aerialKind&&p.headerTime<=0&&p.recover<=0)p.aerialKind=null;}
    for(const p of players)if(p.restartMotion&&!p.distribution&&!(s.restart?.player===p.id)){
      sampleRestartAction(p.restartMotion.kind,p.restartMotion.elapsed+step,p.restartMotion);
      if(p.restartMotion.stage==='complete')p.restartMotion=null;
    }
    if(s.restart&&s.phase.startsWith('restart')){s.restart.elapsed+=step;if(s.phase==='restartReady'&&s.restart.action){const p=players[s.restart.player];sampleRestartAction(s.restart.type,p.restartMotion.elapsed+step,p.restartMotion);}moveRestart(input);if(s.phase==='restartReady'){readyRestart(input);return;}}
    if(s.phase!=='playing') {
      s.phaseTime-=step;
      if(s.phase==='restart'){
        const r=s.restart;
        // A penalty also waits (up to 6 s) for the defending keeper to be back on his line: he may have been sweeping at the foul.
        const keeperReady=r.type!=='penalty'||r.elapsed>6||players.every(p=>p.role!=='keeper'||p.team===r.team||!r.targets[p.id]||distance(p,r.targets[p.id])<.8);
        if(s.phaseTime<=0&&r.elapsed+1e-8>=Math.max(r.walkSeconds,r.organizeSeconds)&&keeperReady&&(!r.wall||r.elapsed>V250.wall.waitSeconds||r.wall.every(id=>distance(players[id],r.targets[id])<.6))&&!players.some(p=>restartClearance(p,r))){s.phase='restartReady';s.phaseTime=0;r.age=0;}return;
      }
      if(s.phase==='goal'){s.ball.x=clamp(s.ball.x+s.ball.vx*step*rules.goalSlowMotion,-hx-rules.netBallInset,hx+rules.netBallInset);s.ball.z=clamp(s.ball.z+s.ball.vz*step*rules.goalSlowMotion,-rules.netBallWidth,rules.netBallWidth);s.ball.y=Math.max(ph.ballRadius,s.ball.y-step);}
      if(s.phaseTime<=0){
        if(s.phase==='goal')positionKickoff(1-(s.goalTeam??s.event?.team??0));
        if(s.phase==='halftime'){s.half=2;s.halfElapsed=0;s.attackDir=-1;positionKickoff(1);}
        s.phase='playing';s.restart=null;event('play');
      }
      return;
    }
    s.selectionTime=Math.max(0,s.selectionTime-step);
    if(s.passTarget){s.passTarget.time=Math.max(0,s.passTarget.time-step);if(!s.passTarget.time)s.passTarget=null;}
    // While the child is actively playing, automatic selection follows the ball's
    // path and the stick's intent, in defence and on a loose ball, never while
    // charging, sliding or waiting on a buffered action. An idle child keeps the
    // original defence-only rule, so unattended matches play out exactly as tuned.
    const active=Math.hypot(finite(input.moveX),finite(input.moveZ))>aiConfig.idleThreshold||held||!!input.passHeld||!!input.sprintHeld;liveControl=active&&!helping();
    const candidate=players[selectControlledPlayer(s,config,active?{moveX:finite(input.moveX),moveZ:finite(input.moveZ),path:true}:{})],current=players[s.controlled];
    const advantage=distance(current,s.ball)-distance(candidate,s.ball);
    s.switchCooldown=Math.max(0,s.switchCooldown-step);
    // Feel v2: a turnover may switch inside the 0.45 s switch cooldown (the child is looking at the ball, not at who was selected a moment ago).
    const switchFree=!s.switchCooldown||feelV2&&s.elapsed-turnoverAt<=feelCfg.turnoverWindow&&candidate.id!==leftId;
    if(role!=='keeper'&&switchFree&&candidate.id!==current.id&&(active?!s.bufferedAction&&!s.charging&&current.slideTime<=0&&(mode()==='defense'&&advantage>=config.autoSwitchAdvantage||s.ball.owner===null&&advantage>=config.autoSwitchAdvantage*.5):mode()==='defense'&&advantage>=config.autoSwitchAdvantage)){
      s.defenseIdle=s.autoSwitchCandidate===candidate.id?s.defenseIdle+step:step;s.autoSwitchCandidate=candidate.id;
      const dwell=aiV2?autoSwitchDwell(config,advantage,candidate.id===leftId&&s.elapsed-leftAt<(aiConfig.switchBackSeconds??1.5)):config.autoSwitchSeconds;
      // Feel v2: right after the ball changed team the child is watching it; the selection follows within switchTurnoverSeconds.
      if(s.defenseIdle+1e-8>=(feelV2?feelSwitchDwell(feelCfg,dwell,s.elapsed,turnoverAt):dwell))selectPlayer(candidate.id);
    }else{s.defenseIdle=0;s.autoSwitchCandidate=null;}
    if(role==='keeper')pendingSwitch=false;
    // v25.0: a tap on a team-mate without the ball at the child's feet selects him.
    if(pendingTap&&v250.tap&&role!=='keeper'&&pendingTap.mate!=null&&s.ball.owner!==s.controlled){const mate=players[pendingTap.mate];pendingTap=null;if(mate&&mate.team===0&&mate.role!=='keeper'&&mate.id!==s.controlled&&players[s.controlled].slideTime<=0){s.bufferedAction=null;selectPlayer(mate.id);event('switch',{player:mate.id,tap:true});}}
    if(pendingSwitch){const id=selectControlledPlayer(s,config,{manual:true,directional:aiV2,moveX:finite(input.moveX),moveZ:finite(input.moveZ)});if(id!==null){s.bufferedAction=null;selectPlayer(id);event('switch',{player:id});}pendingSwitch=false;}
    const p=players[s.controlled],mx=clamp(finite(input.moveX),-1,1),mz=clamp(finite(input.moveZ),-1,1),length=Math.hypot(mx,mz);
    s.aim=length>aiConfig.idleThreshold?{x:mx/length,z:mz/length}:{x:p.fx,z:p.fz};
    s.moving=length>aiConfig.idleThreshold;s.headerAim=s.moving?s.aim:null;
    s.kickAim=input.kickAim;s.passAim=input.passAim;
    s.actionAim=input.kickAim?.manual?input.kickAim:input.passAim?.manual?input.passAim:null;
    s.mode=mode();
    // v24.1: what the kick and fourth buttons offer for a high ball on its way to the controlled player (the session draws them from this).
    // The way shown first stays first while he can still meet the ball that way (soccerAirSteady: no flicker between "עף" and "נגיחה").
    if(airChoice){const fresh=s.mode==='attack'&&role!=='keeper'&&s.ball.owner===null&&p.recover<=0&&p.slideTime<=0&&(s.ball.flight||s.ball.y>.6||s.ball.vy>2)?soccerAirOptions(p,s.ball,config,{speed:airSpeed(p),header:airHeader()}):null;
      s.airOptions=fresh?{...soccerAirSteady(s.airOptions?.player===p.id?s.airOptions:null,fresh,{now:s.elapsed}),player:p.id}:null;}
    resolveAction(input,p);
    // v25.0: a tap with the ball: the pass to that team-mate, or into the tapped space for the nearest runner.
    if(pendingTap){const tap=pendingTap;pendingTap=null;
      if(v250.tap&&role!=='keeper'&&s.ball.owner===p.id&&!p.hands&&p.recover<=0&&p.slideTime<=0){
        if(p.cooldown>0){if((tap.wait=(tap.wait||0)+1)<16)pendingTap=tap;}
        else{const order=tap.mate!=null?soccerTapPass(p,players[tap.mate],s,config,direction(0)):Number.isFinite(tap.x)&&Number.isFinite(tap.z)?soccerTapSpace(p,tap,s,config,direction(0),{speed:airSpeed(p)}):null;
          if(order){s.bufferedAction=null;s.charging=false;s.charge=0;s.chargeKind=null;order250=order;kick(p,order.power,true);order250=null;event('tap-pass',{player:p.id,team:0,target:order.mate,space:!!order.space,loft:order.loft});}}
      }}
    if(pendingAirAlt){pendingAirAlt=false;const o=s.airOptions;if(o?.alt)armAir(o.alt,o);}
    if(airV23&&pendingLob){pendingLob=false;if(s.mode==='attack'&&s.ball.owner===p.id&&!p.hands&&p.recover<=0&&p.slideTime<=0&&p.cooldown<=0){s.charging=false;s.charge=0;s.chargeKind=null;kick(p,lobPower(p),true);}}
    if(airV23&&s.headerArm){
      const arm=s.headerArm;
      if(arm.player!==p.id||s.elapsed>arm.until||s.ball.owner!==null)s.headerArm=null;
      else if(arm.kind&&arm.kind!=='header'){if(p.cooldown<=0&&p.recover<=0&&p.slideTime<=0&&soccerAirContact(arm.kind,p,s.ball)&&airKick(p,arm.kind)){s.headerArm=null;held=false;pendingRelease=false;pendingKick=false;}}
      else if(p.cooldown<=0&&p.recover<=0&&p.slideTime<=0&&canHead(p,s.ball,p.team===0?crossConfig:config)){const aim=armedAim(p);if(aerialStrike(p,aim.clear,aim,p.team===0?crossConfig:config)){s.headerArm=null;held=false;pendingRelease=false;pendingKick=false;}}
    }
    if(role==='keeper'&&pendingSlide){if(p.diveCooldown<=0&&!p.hands){p.diveTime=config.goalkeeping.diveSeconds;p.diveCooldown=config.goalkeeping.diveSeconds+.15;p.diveZ=input.kickAim?.manual?input.kickAim.z:mz||Math.sign(s.ball.z-p.z)||1;event('dive',{player:p.id,team:p.team});}pendingSlide=false;}
    s.idle=length>aiConfig.idleThreshold||held||input.passHeld?0:s.idle+step;
    if(s.mode==='defense'){s.charging=false;s.charge=0;s.chargeKind=null;}
    if(pendingSlide&&s.mode==='defense'&&p.slideCooldown<=0&&p.recover<=0&&p.slideTime<=0){
      const kind=chooseSlideKind(p,s.aim,config),variant=slideVariant(config,kind);
      p.slideKind=variant.kind;p.slideTime=variant.seconds;p.slideCooldown=variant.cooldownSeconds;p.slideX=s.aim.x;p.slideZ=s.aim.z;p.slideAttempted=false;p.slideWon=false;p.slideBehind=p.slideLate=false;
      event('slide',{player:p.id,kind:variant.kind});
    }
    pendingSlide=false;
    if(pendingPass){
      if(s.mode==='defense'&&p.stealCooldown<=0&&p.recover<=0&&p.slideTime<=0){if(stealWait(p));else {p.stealCooldown=config.steal.cooldownSeconds;standingAttempt(p);}}
      else if(s.mode==='attack'&&p.recover<=0&&p.slideTime<=0)kick(p,0,true);
      pendingPass=false;
    }
    if(pendingPassStart){
      if(s.mode==='defense'&&p.stealCooldown<=0&&p.recover<=0&&p.slideTime<=0){if(stealWait(p));else {p.stealCooldown=config.steal.cooldownSeconds;standingAttempt(p);}}
      else if(!s.charging&&s.ball.owner===p.id&&p.slideTime<=0&&p.recover<=0){s.charging=true;s.chargeKind='pass';s.charge=0;}
      else if(s.ball.owner===null&&p.recover<=0&&p.slideTime<=0)rememberAction('pass',p,s.passAim);
    }
    if(pendingKick&&aerialStrike(p,false,s.headerAim)){pendingKick=false;held=false;pendingRelease=false;}
    if(pendingKick&&s.ball.owner===null&&p.recover<=0&&p.slideTime<=0)rememberAction('shot',p,s.kickAim);
    if((held||pendingKick)&&s.mode==='attack'&&s.ball.owner===p.id&&p.slideTime<=0&&p.recover<=0&&s.chargeKind!=='pass'){s.charging=true;s.chargeKind='shot';}
    if(v250.curve){if(s.charging&&s.chargeKind==='shot')curveFrom=curveFrom||{x:s.aim.x,z:s.aim.z};else curveFrom=null;}
    if(s.charging&&(s.chargeKind==='pass'?(input.passHeld||pendingPassStart):(held||pendingKick))){const cap=s.chargeKind==='pass'?config.passing.chargeSeconds:ph.chargeSeconds;s.charge=Math.min(cap,s.charge+step);}
    pendingKick=pendingPassStart=false;
    if(pendingRelease){if(s.bufferedAction?.kind==='shot')s.bufferedAction.released=true;if(s.charging&&s.chargeKind==='shot'){const curl=v250.curve&&curveFrom&&s.moving&&role!=='keeper'&&!p.hands&&!s.kickAim?.manual?soccerCurveIntent(curveFrom,s.aim,s.charge/ph.chargeSeconds):0;shot250=curl?{curve:curl}:null;kick(p,s.charge/ph.chargeSeconds);shot250=null;curveFrom=null;s.charging=false;s.charge=0;s.chargeKind=null;}pendingRelease=false;}
    if(pendingPassRelease){if(s.bufferedAction?.kind==='pass')s.bufferedAction.released=true;if(s.charging&&s.chargeKind==='pass'){kick(p,s.charge/config.passing.chargeSeconds,true);s.charging=false;s.charge=0;s.chargeKind=null;}pendingPassRelease=false;}
    sprint(step,length>aiConfig.idleThreshold,!!input.sprintHeld,p.recover<=0&&p.slideTime<=0);
    // Team-mates time their runs from how long the child has carried the ball.
    if(s.ball.owner===p.id&&!p.hands)p.hold+=step;
    for(const member of players)if(member.distribution)updateDistribution(member);
    for(const member of players) {
      if(member.distribution){member.vx=member.vz=0;continue;}
      if(member.recover>0){member.vx=member.vz=0;continue;}
      if(member.slideTime>0){
        const variant=slideVariant(config,member.slideKind),duration=Math.min(step,member.slideTime),speed=variant.distance/variant.seconds*slideVelocityScale(member.slideTime-duration*.5,variant.seconds);
        member.slideFromX=member.x;member.slideFromZ=member.z;member.slideTick=tickCount;member.slideAge=variant.seconds-member.slideTime;
        member.vx=member.slideX*speed;member.vz=member.slideZ*speed;member.x=clamp(member.x+member.vx*duration,-hx+rules.playerBoundary,hx-rules.playerBoundary);member.z=clamp(member.z+member.vz*duration,-hz+rules.playerBoundary,hz-rules.playerBoundary);member.slideTime=Math.max(0,member.slideTime-step);
        if(member.slideTime<=1e-8){member.slideTime=0;member.recover=slideRecoverySeconds(aiV2?variant:{...variant,maxTotalSeconds:undefined},{won:member.slideWon,behind:member.slideBehind,late:member.slideLate});}
      }else if(member.id===s.controlled&&member.hands){
        const k=config.goalkeeping,d=direction(member.team);member.hold+=step;
        moveControlledKeeper(member,mx,mz,step);
        if(member.hold+1e-8>=k.maxHoldSeconds-keeperThrowLead){member.cooldown=0;kick(member,0,true);}
      }else if(member.id===s.controlled&&role==='keeper')moveControlledKeeper(member,mx,mz,step);
      // A through ball (rules v1) is aimed a run ahead of the receiver: his automatic run reaches further and meets the rolling ball on its path.
      else if(member.id===s.controlled&&s.ball.owner===null&&s.passTarget?.player===member.id&&!armedAirChoice(member)&&s.passTarget.through&&(length<=aiConfig.idleThreshold||staleStick(s.passTarget,mx,mz,length))&&distance(member,s.passTarget)<Math.max(feelV2?feelCfg.receiveRunDistance:0,(config.assistance?.contact?.receiveRunDistance??3.2)*2.5)){const to=throughMeetPoint(member,s.ball,config,(config.players.speed+(member.speed-1)*config.players.speedPerRank)*personal(member).pace);move(member,to.x-member.x,to.z-member.z,step,1);}
      // Feel v2: the controlled receiver sets off toward the pass by himself from further out (receiveRunDistance 9 m, was 3.2) while the stick is idle.
      else if(member.id===s.controlled&&s.ball.owner===null&&s.passTarget?.player===member.id&&!armedAirChoice(member)&&(length<=aiConfig.idleThreshold||staleStick(s.passTarget,mx,mz,length))&&distance(member,s.passTarget)<(feelV2?feelCfg.receiveRunDistance:(config.assistance?.contact?.receiveRunDistance??3.2)))move(member,s.passTarget.x-member.x,s.passTarget.z-member.z,step,feelV2?1:.82);
      // Air v23: the armed header runs to where the ball comes down at head height while the stick is idle; a pushed stick steers.
      else if(airV23&&member.id===s.controlled&&s.headerArm&&length<=aiConfig.idleThreshold){const meet=s.headerArm.kind&&s.headerArm.kind!=='header'?soccerAirMeet(s.headerArm.kind,member,s.ball,config,{speed:airSpeed(member)}):airMeet(member);if(meet)move(member,meet.x-member.x,meet.z-member.z,step,1);else move(member,0,0,step,1);}
      else if(member.id===s.controlled && !helping()){
        const pace=(s.sprint.active?config.sprint.multiplier:1)*(s.charging?config.chargeSpeedMultiplier:1);
        // v24.9: a lunging tackler runs at the carrier; a stick pushed roughly at a loose ball bends to where the ball will be.
        if(v249.lunge&&s.bufferedAction?.lunge&&s.bufferedAction.player===member.id&&s.ball.owner!==null&&players[s.ball.owner].team!==member.team){const to=soccerLungeTarget(s.ball,players[s.ball.owner]);move(member,to.x-member.x,to.z-member.z,step,Math.max(pace,V249.lunge.boost));}
        else{const bend=v249.magnet&&role!=='keeper'&&!s.charging?soccerMagnetSteer(member,s.ball,mx,mz):null;move(member,bend?bend.x:mx,bend?bend.z:mz,step,pace);}
      }
      else ai(member,step);
    }
    separatePlayers(s,config);
    for(const keeper of players)if(keeper.hands){const k=config.goalkeeping,d=direction(keeper.team);keeper.x=d*clamp(keeper.x*d,-hx+k.areaInset,-hx+config.pitch.penaltyDepth-k.areaInset);keeper.z=clamp(keeper.z,-config.pitch.penaltyWidth/2+k.areaInset,config.pitch.penaltyWidth/2-k.areaInset);}
    ball(step);s.mode=mode();
    // Full match advantage (see slidingContact): over when the ball leaves play or the time runs out; a turnover first brings the free kick back.
    if(pendingAdvantage){const a=pendingAdvantage,holder=s.ball.owner===null?null:players[s.ball.owner];
      if(s.phase!=='playing'){pendingAdvantage=null;}
      else if(holder&&holder.team!==a.team){pendingAdvantage=null;event('foul',{player:a.tackler,team:1-a.team,victim:a.victim,kind:a.kind||'slide',late:a.late,behind:a.behind,x:a.x,z:a.z,penalty:false,advantage:true});restart('freeKick',a.team,a.x,a.z);}
      else if(s.elapsed>=a.until){pendingAdvantage=null;event('advantage-over',{team:a.team});}}
    s.elapsed+=step;s.halfElapsed+=step;
    if(s.halfElapsed+1e-8>=config.match.halfSeconds) {
      s.halfElapsed=config.match.halfSeconds;
      if(s.half===1){s.phase='halftime';s.phaseTime=config.match.halftimeSeconds;s.charging=false;s.charge=0;event('halftime');}
      else {s.elapsed=config.match.halfSeconds*2;s.phase='finished';s.result=matchResult(s);event('fulltime');}
    }
  }
  function clearInput(){held=previousKick=previousPass=previousSwitch=pendingSwitch=pendingRelease=pendingPass=pendingSlide=pendingKick=previousPassHeld=pendingPassStart=pendingPassRelease=pendingLob=previousLob=pendingAirAlt=previousAirAlt=false;pendingTap=null;curveFrom=null;if(s.headerArm)s.headerArm=null;s.bufferedAction=null;s.sprint.active=false;s.charging=false;s.charge=0;s.chargeKind=null;}
  return {
    update(dt,input={}) {
      if(!Number.isFinite(dt)||dt<=0 || s.result)return s;
      rawKickHeld=!!input.kickHeld;rawPassHeld=!!input.passHeld;
      if(!rawKickHeld)consumedKick=false;if(!rawPassHeld)consumedPass=false;
      if(s.restart?.action||players[s.controlled].distribution)consumeHeldActions();
      if(consumedKick||consumedPass)input={...input,kickHeld:consumedKick?false:input.kickHeld,passHeld:consumedPass?false:input.passHeld};
      // Stoppages must not queue a tap for the next kickoff or restart.
      if(s.phase!=='playing'&&s.phase!=='restartReady')clearInput();
      else {
      // Retain edges until a fixed tick, even on a 120 Hz display.
      if(input.switchPlayer&&!previousSwitch)pendingSwitch=true;previousSwitch=!!input.switchPlayer;
      if(input.passHeld&&!previousPassHeld)pendingPassStart=true;if(previousPassHeld&&!input.passHeld)pendingPassRelease=true;previousPassHeld=!!input.passHeld;
      held=!!input.kickHeld;
      // Air v23: a press while a high ball is on its way to the controlled player is a header kept until the ball arrives (not a slide, not a missed kick).
      // v24.1: in attack the press meets the high ball the way the kick button shows (a volley for a low ball, otherwise the header below).
      const air241=airChoice&&held&&!previousKick&&role!=='keeper'&&mode()==='attack'?s.airOptions:null;
      const meet=air241&&air241.primary!=='header'?null:airV23&&held&&!previousKick&&role!=='keeper'&&!canHead(players[s.controlled],s.ball,config)?airMeet(players[s.controlled]):null;
      if(air241&&air241.primary!=='header')armAir(air241.primary,air241);
      else if(meet){s.headerArm={player:s.controlled,until:s.elapsed+Math.min(SOCCER_LOB.headerWindow,meet.t+.3),at:s.elapsed};event('header-armed',{player:s.controlled,team:0,t:meet.t});}
      else if(held&&!previousKick){if(role==='keeper'&&s.ball.owner!==s.controlled)pendingSlide=true;else if(canHead(players[s.controlled],s.ball,config))pendingKick=true;else if(mode()==='defense')pendingSlide=true;else pendingKick=true;}
      if(airV23&&input.lobPressed&&!previousLob)pendingLob=true;previousLob=!!input.lobPressed;
      if(airChoice&&input.airAlt&&!previousAirAlt)pendingAirAlt=true;previousAirAlt=!!input.airAlt;
      if(previousKick&&!held)pendingRelease=true;previousKick=held;
      if(input.passPressed&&!previousPass)pendingPass=true;previousPass=!!input.passPressed;
      // v25.0: one tap object = one order (the session hands the same object until the next tap).
      if(v250.tap&&input.tap&&input.tap!==lastTap){lastTap=input.tap;pendingTap={mate:input.tap.mate??null,x:input.tap.x,z:input.tap.z};}
      }
      accumulator+=Math.min(dt,rules.maxUpdateSeconds);
      while(accumulator+1e-10>=step){remember();tick(input);accumulator-=step;}
      return s;
    },
    /** Presentation copy of the state between the last two fixed steps (render interpolation),
     * so motion stays even when the display does not run at exactly 60 Hz. Never fed back. */
    renderState(){
      if(!before.valid)return s;
      const a=Math.min(1,Math.max(0,accumulator/step)),lerp=(x,y)=>x+(y-x)*a;
      // The copy is reused between frames (no per-frame garbage); it is overwritten in full on every call.
      const players=shown.players;players.length=s.players.length;
      for(let i=0;i<s.players.length;i++){const p=s.players[i],b=before.players[i],copy=Object.assign(players[i]||(players[i]={}),p);if(!b||Math.hypot(p.x-b[0],p.z-b[1])>1.5)continue;const fx=lerp(b[2],p.fx),fz=lerp(b[3],p.fz),l=Math.hypot(fx,fz)||1;copy.x=lerp(b[0],p.x);copy.z=lerp(b[1],p.z);copy.fx=fx/l;copy.fz=fz/l;}
      const B=before.ball,ball=Object.assign(shown.ball,s.ball);if(!(Math.hypot(s.ball.x-B[0],s.ball.z-B[2])>3)){ball.x=lerp(B[0],s.ball.x);ball.y=lerp(B[1],s.ball.y);ball.z=lerp(B[2],s.ball.z);}
      const out=Object.assign(shown.state,s);out.players=players;out.ball=ball;return out;
    },
    drainEvents(){const pending=events;events=[];return pending;},
    getState:()=>s,
    setDesignTactics(data){
      const designController=compileSoccerTactics(data,config);
      config={...config,tactics:{...config.tactics,designController}};
      return designController.diagnostics(s);
    },
    tacticalMetrics:()=>config.tactics.designController?.diagnostics(s)||null,
    /** Pure tactical target for one player, for tools and tests (same controller the AI uses). */
    tacticalTarget:p=>p.role==='keeper'?keeperTarget(p,s,config):fieldTarget(p,s,config),
    /** For tools and tests: stop play with this set piece (the same call a foul or a ball out of play makes). */
    restartAt:(type,teamId,x,z)=>{if(s.phase==='playing')restart(type,teamId,x,z);},
    /** For tools and tests: the defending jobs of v25.0 for one side this tick (null when it does not defend or the rule is off). */
    defencePlan:teamId=>v250.defence?defencePlan(teamId):null,
    clearInput,
    cancelTouchAction(channel){
      const kind=channel==='kick'?'shot':channel==='pass'?'pass':null;
      if(!kind)return;
      if(channel==='kick'){held=previousKick=pendingKick=pendingRelease=pendingSlide=false;rawKickHeld=consumedKick=false;curveFrom=null;s.headerArm=null;}
      else {previousPassHeld=pendingPassStart=pendingPassRelease=false;rawPassHeld=consumedPass=false;}
      if(s.bufferedAction?.kind===kind)s.bufferedAction=null;
      if(s.chargeKind===kind){s.charging=false;s.charge=0;s.chargeKind=null;}
    },
    snapshot:()=>JSON.parse(JSON.stringify(s)),
    get result(){return s.result;}
  };
}
