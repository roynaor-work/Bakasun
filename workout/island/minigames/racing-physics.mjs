import { createTrack, getRacingStage, racingAngle, wrapRacingDistance, RACING_LOOK } from './racing-tracks.mjs?v=island-v2-20261107-38';
import { OFF_TRACK } from './racing-offtrack.mjs?v=island-v2-20261107-38';
import { OFF_SLOW } from './racing-v24.mjs?v=island-v2-20261107-38';
import { TYRE, tyreWear, CARRY, shoulderOf, GEARS as LIFT } from './racing-v24-5.mjs?v=island-v2-20261107-38';
import { BRAKE_DOWN, TIGHT } from './racing-v24-7.mjs?v=island-v2-20261107-38';
import { DRIFT, driftGrip, driftReward } from './racing-v24-9.mjs?v=island-v2-20261107-38';
import { createRecovery } from './racing-recover.mjs?v=island-v2-20261107-38';
import { createPitCrew } from './racing-pit.mjs?v=island-v2-20261107-38';

const clamp = (v,a,b) => Math.max(a,Math.min(b,v));
const moveToward = (v,target,amount) => v < target ? Math.min(target,v+amount) : Math.max(target,v-amount);
const FIXED_STEP = 1/60;
const LAT_CAP = 44;
// Crash: impact is speed x how directly the wall is hit (m/s); a restart speed of 9 m/s is an ordinary slow start.
const CRASH_TIME = 0.55, CRASH_IMPACT = 24, CRASH_RESTART = 9, STUCK_TIME = 1.4;
// racing-deep-m2: grinding along the fence (pressed against it while still moving) for GRIND_TIME seconds counts as "stuck at the side for too long" (Roy) and flips the car too.
const GRIND_TIME = 2.2;
// racing-deep-m2: car numbers (no real teams, no brands); slot 0 is the player. Shared with the view and the leaderboard.
export const RACING_NUMBERS = Object.freeze([1, 16, 44, 63, 11, 4, 27, 55, 81, 14, 22, 31]);
// Energy recovery rates, meter units per second (the meter is 0-100, boosting spends 29 per second).
const ERS = { brake: 14, corner: 0.75, cornerMax: 8, drift: 3, line: 0.8 };
// Gearbox (racing-v11). Shift points as fractions of the car's top speed; ENGINE_TAU is the time constant of the pull towards it.
const GEARS = 7, GEAR_BOUNDS = [0, .15, .31, .47, .62, .76, .89], SHIFT_CUT = .16, ENGINE_TAU = 5.0;
// racing-deep-m3: on the throttle alone gear 7 pulls to TOP_CAP of the car's maximum and keeps creeping towards it; the last few percent (the note that sat
// "stuck" at the limiter) come only with the slipstream, a boost pad or the ERS push (config.topCap=false / ?racingTopCap=0 restores 100% on throttle).
// REV_PULL: at the top of a gear (last 20% of its band) the pull grows up to +35% so the box reaches the shift point a little sooner at high revs
// (Roy: "with more revs, shift up a bit faster"; config.revShift=false / ?racingRevShift=0 keeps the flat pull).
const TOP_CAP = .965, REV_PULL = .35;
function randomSource(seed) {
  let value=Number(seed)>>>0;
  return () => { value=(Math.imul(value,1664525)+1013904223)>>>0; return value/4294967296; };
}
function finite(value,fallback=0) { return Number.isFinite(Number(value)) ? Number(value) : fallback; }

/** Deterministic race simulation, independent of DOM/WebGL and persistent game state.
 * input: {steer:-1..1, throttle:0..1, autoAccelerate:true, brake, drift, nitro}.
 * Session owns visibility. pause()/resume() preserve both race and countdown clocks.
 */
export function createRacing({stage: stageValue=1,seed=1,difficulty='easy',config={}}={}) {
  const stage={...getRacingStage(stageValue),...(config.stage||{})};
  const playerLateralAccel=finite(stage.playerLateralAccel,LAT_CAP);
  const seedUint=Number(seed)>>>0;
  const track=createTrack(stage), random=randomSource(seedUint), sector=track.length/track.checkpoints.length;
  const equipment=config.equipment||{};
  const engine=clamp(finite(equipment.engine,1),1,1.16), grip=clamp(finite(equipment.grip,1),1,1.16), nitroUpgrade=clamp(finite(equipment.nitro,1),1,1.16);
  // racing-v9 league upgrades (default 1 = no change): brakes, steering and aero (downforce raises the high-speed cornering cap and the slipstream).
  const brakeUp=clamp(finite(equipment.brakes,1),1,1.3), steerUp=clamp(finite(equipment.steer,1),1,1.12), aeroUp=clamp(finite(equipment.aero,1),1,1.25);
  const drivers=Array.isArray(config.drivers)?config.drivers:null;
  // config.walls=false: no fences (the pure model keeps them by default; racing-v23: the game session has none unless ?racingWalls=1). With config.offTrack too,
  // the open run-off ends in the off-track flip; without it, the old open shoulders (back to the last gate after 3.5 s on the grass).
  const shiftMapOn=config.shiftMap!==false,engineModel=config.engine!==false,ersOn=config.ers!==false,topCapOn=config.topCap!==false,revShiftOn=config.revShift!==false,engineUp=clamp(finite(equipment.engine,1),1,1.16),walls=config.walls!==false,wallLimit=track.width*.5+.2;
  // racing-v23 off-track rule (opt-in here: config.offTrack=true or {soft,dwell,hard,long}; the session sends it unless ?racingOffTrack=0). Without walls a car that goes
  // too far beyond the asphalt edge (soft metres for dwell seconds, hard metres at once, or long seconds off the asphalt) flips in the big crash show and lands on the
  // centre line at the nearest point, along the race direction, at speed 0 (startOffTrack/flyOffTrack). With walls the car can never get there, so it changes nothing.
  const offCfg=config.offTrack===true?{}:config.offTrack&&typeof config.offTrack==='object'?config.offTrack:null;
  const OFF=offCfg?{soft:finite(offCfg.soft,OFF_TRACK.soft),dwell:finite(offCfg.dwell,OFF_TRACK.dwell),hard:finite(offCfg.hard,OFF_TRACK.hard),long:finite(offCfg.long,OFF_TRACK.long),gate:finite(offCfg.gate,OFF_TRACK.gate),minStrength:finite(offCfg.minStrength,OFF_TRACK.minStrength)}:null;
  // trackside posts the view really drew (arch pillars, gantry legs): solid, set by the session through setObstacles(); none in the pure model
  let obstacles=[];
  const skill=difficulty==='hard'?1.06:difficulty==='normal'?1.025:1;
  const names=['אתם','אלמוג','טורקיז','שמש','ברקת'];
  // racing-grid-v1: extraRivals more cars share the grid with the player and the four scoring drivers (league standings, rank contract and result stay on those five).
  const extra=Math.max(0,Math.min(11,Math.floor(finite(config.extraRivals,0)))),crashOn=config.crash!==false;
  const offTrackOn=!!OFF&&!walls&&crashOn;
  // racing-v24 (racing-v24.mjs; each one off unless the config asks, the session asks unless the address says v23 or 0): recover = one roll where the car left,
  // then a vanish and a soft drop on the centre line; offSlow = a slow car can always drive back (and is set back softly when lost); shiftInput=false = the shift
  // points no longer move with the steering and the brake; cornerSlow=false = no speed bled by the turn itself; bump = a knock that bounces the cars apart; pit = tyres and stops
  const recoverV24=config.recover==='v24'&&offTrackOn,offSlowOn=!!config.offSlow&&!walls,shiftInputOn=config.shiftInput!==false,cornerSlowOn=config.cornerSlow!==false,bumpV24=config.bump==='v24',noseTail=config.noseTail===true,NOSE_TAIL={length:4.2,width:1.8};   // racing-v25.2 noseTail: see the contact loop
  // racing-v24.5 (racing-v24-5.mjs; each one off unless the config asks, the session asks unless the address says v244): tyreFeel = the player's control fades with the
  // tyre wear; carry = the inertia slide in a long corner; shoulder = the run-off beside the asphalt keeps the speed (off-road starts SHOULDER m out); gears = the lift and
  // downshifts before a tight corner (the player's car on the gas)
  // racing-v24.7 (racing-v24-7.mjs): brakeDown = the box comes down a gear every BRAKE_DOWN s while the player brakes; tight = understeer above the tyre's grip
  const brakeDownOn=!!config.brakeDown,tightA=config.tight===true?TIGHT.aLat:finite(config.tight,0),tightOn=tightA>0;
  // racing-v24.9 (racing-v24-9.mjs): drift249 = the drift of the drift button: a slide that turns tighter than the grip limit, costs DRIFT.decel, fades when held too
  // long and charges the ERS on a clean release (no drift boost). Off = the v23 drift (uncapped turn, 2.2 m/s^2, the boost on release).
  const drift249=!!config.drift249;
  const tyreFeelOn=!!config.tyreFeel,carryOn=!!config.carry,gearsOn=!!config.gears&&config.engine!==false,offEdge=track.width*.5+(config.shoulder?shoulderOf(track):.4);
  const EXTRA_NAMES=['נועה','רום','דור','ים','אור','שקד','גל','טל','לב','עמית','פז'];
  // racing-deep-m2: a staggered two-by-N grid on the main straight (track.gridSlots); the player's slot is stage.grid (3rd or 5th). config.grid=false (?racingGrid=0) keeps the old line-up.
  const gridOn=config.grid!==false,count=1+stage.opponents+extra,slots=gridOn?track.gridSlots(count):null,playerSlot=Math.min(count-1,stage.grid-1);
  const aiOn=config.ai!==false;
  const cars=Array.from({length:count},(_,index)=>{
    const slot=gridOn?(index===0?playerSlot:index<=playerSlot?index-1:index):0;
    const start=gridOn?slots[slot].s:index===0 ? -(stage.grid-1)*4 : -(index<stage.grid?index-1:index)*4-(index>stage.opponents?(index-stage.opponents)*3:0);
    const lane=gridOn?slots[slot].lane:index===0?0:index%2?2.8:-2.8;
    const p=track.sample(start);
    return {id:index===0?'player':`ai-${index}`,name:index>stage.opponents?EXTRA_NAMES[(index-stage.opponents-1)%EXTRA_NAMES.length]:drivers&&index>0&&drivers[index-1]?drivers[index-1].name:names[index]||`רוכב ${index}`,isPlayer:index===0,scoring:index<=stage.opponents,crashT:0,stuckT:0,crashes:0,crashAir:0,crashDur:0,crashSpin:0,
      x:p.x+p.normal.x*lane,y:p.y,z:p.z+p.normal.z*lane,heading:p.heading,speed:0,steer:0,
      s:p.s,routeS:start,previousS:start,progress:start,checkpoints:0,nextCheckpoint:1,lap:1,rank:1,
      nitro:65*nitroUpgrade,boostTime:0,boosting:false,driftCharge:0,driftT:0,drifting:false,slipAngle:0,offroad:false,
      lateral:lane,offroadTime:0,recoveryTime:0,recoveries:0,finished:false,finishTime:null,
      distanceDriven:0,wallHits:0,wallCooldown:0,draft:0,lapTimes:[],gear:1,gearT:1,gearInit:false,rpm:.2,shiftT:0,charging:0,ersRate:0,ersUsed:0,ersHarvested:0,pickups:0,padCooldown:0,lane,targetLane:lane,laneHold:0,aiBias:(random()-.5)*1.4,
      number:RACING_NUMBERS[index%RACING_NUMBERS.length],gridSlot:slot,grindT:0,passing:null,passes:0,braking:false,aiStyle:random(),farT:0,offTracks:0,offFlight:null,postHits:0,kx:0,kz:0,slowOffT:0,hidden:false,dropY:0,carryT:0,lifting:false,liftTo:0,wide:0,
      maxSpeed:stage.aiSpeed*skill*(index>stage.opponents?.93+random()*.07:drivers&&index>0&&drivers[index-1]?drivers[index-1].rating:.96+random()*.075),collisionCooldown:0};
  });
  const player=cars[0];
  const state={phase:config.countdown===0?'racing':'countdown',countdown:config.countdown===0?0:3,time:0,elapsed:0,
    seed:seedUint,stage:stage.id,laps:stage.laps,player,cars,rank:stage.grid,result:null,events:[],
    collectibles:track.pickups.map(p=>({...p,active:true,respawnAt:0})),disposed:false};
  let accumulator=0,pausedPhase='racing',serial=0;
  function event(type,car=player,details={}) { state.events.push({type,car:car.id,time:state.time,id:++serial,...details}); }
  function recoverCar(car,manual=false) {
    // Return immediately after the last VERIFIED gate. Recovery never grants a gate.
    const safeS=car.checkpoints*sector+Math.min(4,sector*.08);
    const p=track.sample(safeS), lane=car.isPlayer?0:car.targetLane;
    car.x=p.x+p.normal.x*lane; car.y=p.y; car.z=p.z+p.normal.z*lane; car.heading=p.heading;
    car.s=p.s;car.routeS=safeS;car.previousS=safeS;car.progress=safeS;car.speed=Math.max(8,Math.min(car.speed*.45,15));
    car.steer=0;car.offroadTime=0;car.offroad=false;car.lateral=lane;car.recoveryTime=1.8;car.driftCharge=0;car.drifting=false;car.slipAngle=0;car.recoveries++;
    event('recovery',car,{manual});
  }
  // racing-grid-v1 crash: a severe wall hit, or being stuck for too long (wall, rivals), flips the car for 0.5 s and then puts it back on the centre line,
  // pointing along the track, at a low restart speed. Same rule for the player and the computer drivers. config.crash=false (or ?racingCrash=0) removes it.
  // racing-deep-m7 crash show (Roy, after v21: "the car flips, but it should look more impressive, not just a flip on the spot"): with config.crashFx (default on,
  // ?racingCrashFx=0 keeps the 0.55 s roll on the spot) the car flies on in an arc along the road towards its restart lane, rolls once or twice (crashSpin) by the
  // strength of the hit, rises up to CRASH_FX_PEAK metres (crashAir, a parabola) and lands on its wheels exactly where endCrash() restarts it: centre line, along the
  // track, 9 m/s. The flight lasts CRASH_FX_MIN..CRASH_FX_MAX seconds (crashDur) and never crosses the next gate, so a crash still never grants one.
  const crashFx=config.crashFx!==false,CRASH_FX_MIN=.6,CRASH_FX_MAX=1.1,CRASH_FX_PEAK=1.6,CRASH_FX_DECAY=3;
  const restartLane=car=>clamp(car.isPlayer?0:car.lane*.5,-track.width*.2,track.width*.2);
  // racing-v24: the recovery after leaving the track (racing-recover.mjs) and the pit crew (racing-pit.mjs: tyre wear and stops in races of 3+ laps)
  const recovery=createRecovery({track,sector,event,restartLane,crashFx,minStrength:OFF?.minStrength??.5,fx:{min:CRASH_FX_MIN,max:CRASH_FX_MAX,peak:CRASH_FX_PEAK,time:CRASH_TIME}});
  const pitAutoOn=!!config.pitAuto;let stepSerial=0;
  const pitCrew=createPitCrew({track,stage,cars,random,event,passGates,sector,enabled:!!config.pit,auto:pitAutoOn});   // racing-v24.1: config.pitAuto (the session's default)
  if(config.pitSeq)pitCrew.useSequence(true);   // racing-v24.4: config.pitSeq (the session's default), the player's stop without a tap
  function startCrash(car,reason) {
    if(!crashOn||car.crashT>0||car.finished)return;
    car.crashT=CRASH_TIME;car.crashes++;car.drifting=false;car.driftCharge=0;car.boosting=false;car.boostTime=0;car.stuckT=0;car.grindT=0;car.passing=null;car.laneHold=0;
    if(crashFx){
      // strength from the speed left after the hit (a wall hit has already scrubbed 25-45%): stuck ~0, grind ~0.3-0.6, a hard wall hit ~0.6-1
      const k=clamp((car.speed-4)/26,0,1);
      car.crashDur=car.crashT=CRASH_FX_MIN+(CRASH_FX_MAX-CRASH_FX_MIN)*k;car.crashSpin=k>.45?2:1;car.crashPeak=.5+(CRASH_FX_PEAK-.5)*k;car.crashAir=0;
      car.crashV=Math.max(car.speed,4);car.crashLat0=car.lateral;car.crashLane=restartLane(car);car.crashHead0=car.heading;
    }
    event('crash',car,{reason,speed:car.speed,strength:crashFx?+(clamp((car.speed-4)/26,0,1)).toFixed(2):1});
  }
  function flyCrash(car,dt) {
    // the arc: horizontal speed eases from the launch speed to the restart speed, height is a parabola, lateral and heading ease towards the restart lane and the road
    const t=car.crashDur-car.crashT,u=clamp(t/car.crashDur,0,1),ease=u*u*(3-2*u);
    car.speed=CRASH_RESTART+(car.crashV-CRASH_RESTART)*Math.exp(-CRASH_FX_DECAY*t);car.crashAir=4*car.crashPeak*u*(1-u);
    const gate=car.nextCheckpoint*sector-.5;if(car.routeS<gate)car.routeS=Math.min(gate,car.routeS+car.speed*dt);
    const lat=car.crashLat0+(car.crashLane-car.crashLat0)*ease,p=track.sample(car.routeS);
    car.x=p.x+p.normal.x*lat;car.y=p.y;car.z=p.z+p.normal.z*lat;car.s=p.s;car.lateral=lat;car.heading=racingAngle(car.crashHead0+racingAngle(p.heading-car.crashHead0)*ease);
  }
  function endCrash(car) {
    const p=track.sample(car.routeS),lane=crashFx&&car.crashDur>0?car.crashLane:restartLane(car);
    car.x=p.x+p.normal.x*lane;car.y=p.y;car.z=p.z+p.normal.z*lane;car.heading=p.heading;car.s=p.s;car.previousS=car.routeS;car.lateral=lane;
    car.speed=CRASH_RESTART;car.steer=0;car.slipAngle=0;car.gearInit=false;car.gearT=1;car.rpm=.3;car.offroad=false;car.offroadTime=0;car.recoveryTime=1.2;car.wallCooldown=.5;car.crashT=0;car.crashAir=0;car.crashDur=0;
    event('crashRecover',car);
  }
  /* racing-v23 off-track flip (Roy after v22: "if you go out too far, flip over and come back to the middle from speed 0"). The landing point is the nearest centre-line
   * point when the car leaves (a few metres on along the race direction, never past the next gate, so a reset never grants a gate), the landing heading is the road
   * direction, the landing speed is 0. The flight is the m7 crash show (crashT/crashDur/crashSpin/crashAir, the view rolls it, the effects throw debris and the tyre)
   * moving the car in a straight eased line from where it is to the landing point, so the chase camera follows without a cut; the revs settle to idle on the way, so
   * the engine has no jump at the landing. Same rule for the computer drivers (they land on their own restart lane). */
  function startOffTrack(car,why) {
    if(!offTrackOn||car.crashT>0||car.finished||car.offFlight||car.pit)return;
    if(recoverV24){recovery.startTumble(car,why);return;}   // racing-v24: the roll where the car is, then a vanish and a soft drop (racing-recover.mjs)
    // the nearest centre-line point, as a race distance in routeS's own lap (routeS can lag the projection by a few metres after a bumpy excursion)
    const k=Math.max(OFF.minStrength,clamp((car.speed-4)/26,0,1)),q=track.project(car.x,car.z,car.s),near=racingAngle((q.s-car.routeS)/track.length*Math.PI*2)/(Math.PI*2)*track.length;
    const gate=car.nextCheckpoint*sector-.5,r1=Math.min(gate,car.routeS+near+Math.min(4,car.speed*.2)),lane=car.isPlayer?0:restartLane(car),p=track.sample(r1);
    car.crashes++;car.offTracks++;car.drifting=false;car.driftCharge=0;car.boosting=false;car.boostTime=0;car.stuckT=0;car.grindT=0;car.farT=0;car.passing=null;car.laneHold=0;car.offroad=false;
    const dur=crashFx?CRASH_FX_MIN+(CRASH_FX_MAX-CRASH_FX_MIN)*k:CRASH_TIME;
    car.crashT=dur;car.crashDur=crashFx?dur:0;car.crashSpin=k>.45?2:1;car.crashPeak=crashFx?.5+(CRASH_FX_PEAK-.5)*k:0;car.crashAir=0;
    car.offFlight={dur,x0:car.x,z0:car.z,h0:car.heading,v0:Math.max(car.speed,6),r0:car.routeS,r1,lane,x1:p.x+p.normal.x*lane,z1:p.z+p.normal.z*lane,h1:p.heading};
    car.gear=1;car.gearT=1;
    event('crash',car,{reason:'offtrack',why,speed:car.speed,strength:+k.toFixed(2),lateral:+car.lateral.toFixed(2)});
  }
  function flyOffTrack(car,dt) {
    const f=car.offFlight,u=clamp(1-car.crashT/f.dur,0,1),e=u*u*(3-2*u);
    car.x=f.x0+(f.x1-f.x0)*e;car.z=f.z0+(f.z1-f.z0)*e;car.heading=racingAngle(f.h0+racingAngle(f.h1-f.h0)*e);
    car.speed=f.v0*Math.pow(1-u,1.6);car.crashAir=crashFx?4*car.crashPeak*u*(1-u):0;car.routeS=f.r0+(f.r1-f.r0)*e;
    const q=track.project(car.x,car.z,car.s);car.s=q.s;car.y=q.y;car.lateral=q.lateral;
    car.rpm+=(.2-car.rpm)*(1-Math.exp(-dt*6));car.steer*=Math.exp(-dt*8);car.slipAngle*=Math.exp(-dt*8);
  }
  function endOffTrack(car) {
    const f=car.offFlight,p=track.sample(f.r1);
    car.x=f.x1;car.z=f.z1;car.y=p.y;car.heading=f.h1;car.s=p.s;car.routeS=f.r1;car.previousS=f.r1;car.lateral=f.lane;
    car.speed=0;car.steer=0;car.slipAngle=0;car.gear=1;car.gearT=1;car.gearInit=true;car.rpm=Math.min(car.rpm,.22);car.shiftT=0;
    car.offroad=false;car.offroadTime=0;car.farT=0;car.stuckT=0;car.recoveryTime=1.2;car.wallCooldown=.5;car.crashT=0;car.crashAir=0;car.crashDur=0;car.offFlight=null;
    event('crashRecover',car,{reason:'offtrack'});
  }
  function aiInput(car){return aiOn?aiInput2(car):aiInputV1(car);}
  /* racing-deep-m2 computer drivers (config.ai=false or ?racingAi=0 restores aiInputV1).
   * Reference, one line each (good phone racers: Real Racing 3, Asphalt 9, F1 Mobile): overtaking = pick the side with more free road, commit for 1.5-2.5 s, only with a
   * speed advantage or a tow, otherwise follow at a gap; braking = brake point from the corner speed and the braking distance, earlier behind traffic; line = wide on entry,
   * inside at the apex; defending = the leader covers the inside when a rival is within a second; contact = both cars move apart at once, the car behind loses more. */
  function aiInput2(car) {
    const p=track.project(car.x,car.z,car.s), look=10+car.speed*.5, W=track.width, edge=W*.5-2.3, dt=FIXED_STEP;
    car.laneHold=Math.max(0,car.laneHold-dt);
    // corner geometry ahead (rad per metre; positive = the road bends toward +lateral, so the inside is +lateral)
    const turnAt=(a,b)=>(track.headingAt(p.s+b)-track.headingAt(p.s+a))/(b-a);
    const here=turnAt(0,14),near=turnAt(10,42),inCorner=Math.min(1,Math.abs(here)*170),entering=Math.min(1,Math.abs(near)*140)*(1-inCorner);
    const k=W*.26,insideNear=Math.sign(near)||1;
    // racing line: apex inside, wide before the corner, the driver's own lane on straights
    const line=clamp(Math.sign(here)*inCorner*k-insideNear*entering*k*.85+car.aiBias*W*.18*(1-inCorner)*(1-entering),-edge,edge);
    // traffic: nearest car ahead in my corridor, a close rival behind, anyone alongside
    let ahead=null,behind=null,alongside=0;
    for(const o of cars){
      if(o===car||o.finished)continue;
      const g=wrapRacingDistance(o.s-car.s,track.length),gap=g>track.length/2?g-track.length:g,dl=o.lateral-car.lateral;
      if(gap>0&&gap<40&&Math.abs(o.lateral-car.targetLane)<4&&(!ahead||gap<ahead.gap))ahead={o,gap,dl};
      if(gap<0&&gap>-14&&Math.abs(dl)<4.5&&o.speed>car.speed-1&&(!behind||gap>behind.gap))behind={o,gap,dl};
      if(Math.abs(gap)<5&&Math.abs(dl)<3.4&&Math.abs(dl)>.2)alongside+=Math.sign(dl);
    }
    if(car.passing&&!cars.some(o=>o.id===car.passing&&!o.finished&&wrapRacingDistance(o.s-car.s,track.length)<track.length/2))car.passing=null;
    // overtaking: with a speed advantage, a tow or a crawling car ahead, pick the side with more free room (the inside of the next corner counts extra)
    if(ahead&&ahead.gap<26&&car.laneHold<=0&&(car.maxSpeed>ahead.o.speed*1.01||car.draft>.3||ahead.o.speed<6||ahead.o.crashT>0)){
      const room=side=>{const lat=ahead.o.lateral+side*3.8;if(Math.abs(lat)>edge)return -1;
        for(const o of cars){if(o===car||o===ahead.o||o.finished)continue;const g=wrapRacingDistance(o.s-car.s,track.length),gap=g>track.length/2?g-track.length:g;if(Math.abs(gap)<16&&Math.abs(o.lateral-lat)<3.2)return -1;}
        return edge-Math.abs(lat)+(Math.sign(lat)===insideNear&&entering>.3?3:0)+(side===Math.sign(car.aiStyle-.5)?.5:0);};
      const L=room(-1),R=room(1);
      if(L>=0||R>=0){car.targetLane=clamp(ahead.o.lateral+(R>L?1:-1)*3.8,-edge,edge);car.laneHold=1.5+random();car.passing=ahead.o.id;event('overtake',car,{target:ahead.o.id});}
    }
    if(car.laneHold<=0){
      car.targetLane=moveToward(car.targetLane,line,dt*3);
      // defending: a rival close behind and a corner coming: cover the inside
      if(behind&&entering>.25)car.targetLane=moveToward(car.targetLane,insideNear*k,dt*4);
    }
    // never lean into a car alongside
    if(alongside)car.targetLane=clamp(car.targetLane-Math.sign(alongside)*dt*5,-edge,edge);
    car.targetLane=clamp(car.targetLane,-edge,edge);
    const target=track.sample(p.s+look);
    const tx=target.x+target.normal.x*car.targetLane,tz=target.z+target.normal.z*car.targetLane;
    const error=racingAngle(Math.atan2(tx-car.x,tz-car.z)-car.heading);
    const turnRate=2*Math.sin(error)*Math.max(10,car.speed)/Math.max(8,look);
    // corner speed with a braking distance: the sharpest corner within 100 m limits the speed now (brake point), the closest one the speed in it
    const aLat=(stage.aiCorner||13.5)*pitCrew.aiCornerOf(car),aBrake=15+2*car.aiStyle;   // racing-v24: worn tyres corner slower (1 without pits)
    let targetSpeed=car.maxSpeed*pitCrew.topOf(car);
    for(let d=4;d<=104;d+=10){const c=Math.abs(track.headingAt(p.s+d+9)-track.headingAt(p.s+d-3))/12;if(c<.0025)continue;const vc=Math.sqrt(aLat/c),allowed=Math.sqrt(vc*vc+2*aBrake*Math.max(0,d-6));targetSpeed=Math.min(targetSpeed,allowed);}
    // following: no running into the car ahead unless this is the pass; keep about 0.4 s of gap
    if(ahead&&car.passing!==ahead.o.id&&Math.abs(ahead.dl)<3){const g=ahead.gap-4.2;if(g<car.speed*.45)targetSpeed=Math.min(targetSpeed,Math.max(6,ahead.o.speed-(g<2.5?4:0)));}
    const brake=car.speed>targetSpeed+2.5;car.braking=brake;
    const steer=clamp(turnRate/steeringRate(car.speed,false),-1,1);
    return {steer,throttle:car.speed<targetSpeed?1:0,autoAccelerate:false,brake,
      drift:false,nitro:car.nitro>60&&Math.abs(near)<.006&&car.speed>22&&car.recoveryTime<=0&&(!ahead||ahead.gap>12||car.passing===ahead.o.id),targetSpeed};
  }
  function aiInputV1(car) {
    const p=track.project(car.x,car.z,car.s), look=10+car.speed*.5;
    car.laneHold=Math.max(0,car.laneHold-FIXED_STEP);
    let blocked=null;
    for(const other of cars) {
      if(other===car||other.finished)continue;
      const ahead=wrapRacingDistance(other.s-car.s,track.length);
      if(ahead>0&&ahead<18&&Math.abs(other.lateral-car.targetLane)<3.4&&(!blocked||ahead<blocked.ahead))blocked={other,ahead};
    }
    if(blocked&&car.laneHold<=0) {
      const choices=[-track.width*.25,0,track.width*.25];
      choices.sort((a,b)=>Math.abs(b-blocked.other.lateral)-Math.abs(a-blocked.other.lateral));
      car.targetLane=choices[0];car.laneHold=1.2+random()*.9;
      event('overtake',car);
    }
    if(!blocked&&car.laneHold<=0)car.targetLane=moveToward(car.targetLane,car.aiBias,FIXED_STEP*1.6);
    const target=track.sample(p.s+look);
    const tx=target.x+target.normal.x*car.targetLane,tz=target.z+target.normal.z*car.targetLane;
    const error=racingAngle(Math.atan2(tx-car.x,tz-car.z)-car.heading);
    const turnRate=2*Math.sin(error)*Math.max(10,car.speed)/Math.max(8,look);
    const curvature=Math.abs(racingAngle(track.sample(p.s+22).heading-track.sample(p.s+4).heading))/18;
    let targetSpeed=Math.min(car.maxSpeed,Math.sqrt((stage.aiCorner||13.5)/Math.max(.003,curvature)));
    if(blocked&&blocked.ahead<7&&Math.abs(car.lateral-blocked.other.lateral)<2.8)targetSpeed=Math.min(targetSpeed,blocked.other.speed*.94);
    const steer=clamp(turnRate/steeringRate(car.speed,false),-1,1);
    return {steer,throttle:car.speed<targetSpeed?1:0,autoAccelerate:false,brake:car.speed>targetSpeed+2,
      drift:false,nitro:car.nitro>60&&curvature<.009&&car.speed>22&&car.recoveryTime<=0,targetSpeed};
  }
  function steeringRate(speed,drifting) {
    return 1.72*(.2+.8*Math.min(speed/12,1))/(1+Math.max(0,speed-25)*.016)*(drifting?1.22:1);
  }
  function integrate(car,input,dt) {
    if(car.finished) {car.speed=moveToward(car.speed,0,dt*12);return;}
    if(!Number.isFinite(car.x+car.z+car.heading+car.speed))recoverCar(car);
    if(car.pit&&pitCrew.drive(car,dt))return;   // racing-v24: a car in the pits is driven by the stop
    if(recovery.step(car,dt))return;            // racing-v24: tumble, rest, vanish, drop (or the soft return of a slow car)
    if(car.crashT>0){
      // flipping: the car slides on and stops (no wall or gate logic), then endCrash() restarts it on the track
      car.crashT=Math.max(0,car.crashT-dt);
      if(car.offFlight){flyOffTrack(car,dt);if(car.crashT<=0)endOffTrack(car);return;}   // racing-v23: back to the centre line, landing at speed 0
      if(crashFx&&car.crashDur>0)flyCrash(car,dt);   // racing-deep-m7: the arc (see flyCrash); it lands where endCrash() restarts it
      else{car.speed*=Math.exp(-dt*4.5);car.x+=Math.sin(car.heading)*car.speed*dt;car.z+=Math.cos(car.heading)*car.speed*dt;
      const slide=track.project(car.x,car.z,car.s);car.lateral=slide.lateral;car.s=slide.s;car.y=slide.y;
      if(walls&&Math.abs(slide.lateral)>wallLimit){const side=Math.sign(slide.lateral),inside=wallLimit-.12;car.x=slide.x+slide.normal.x*side*inside;car.z=slide.z+slide.normal.z*side*inside;car.lateral=side*inside;car.speed*=.3;}}
      if(car.crashT<=0)endCrash(car);return;
    }
    const before=track.project(car.x,car.z,car.s);
    // Collision separation happens after driving. Include that small physical displacement
    // in the next gate sweep so a bumper nudge cannot silently invalidate a full lap.
    const separationDelta=racingAngle((before.s-car.s)/track.length*Math.PI*2)/(Math.PI*2)*track.length;
    if(Math.abs(separationDelta)<2.6)car.routeS+=separationDelta;
    const steer=clamp(finite(input.steer),-1,1);let throttle=input.autoAccelerate!==false?1:clamp(finite(input.throttle),0,1);
    // racing-v9 feel (player only; AI tuning untouched, ?racingFeel=0 via config.feel=false): faster response, gentler small inputs at speed.
    const feel=car.isPlayer&&config.feel!==false,speedF=clamp((car.speed-28)/17,0,1);
    const steerIn=feel?steer*(1-.3*speedF*(1-Math.abs(steer))):steer;
    // racing-v24.5 tyreFeel: a worn tyre answers the wheel slower and turns the car less (w 0 new .. 1 at TYRE.full of wear; no pits = new tyres)
    const tw=tyreFeelOn&&car.isPlayer?tyreWear(car.tyre):0;
    car.steer+= (steerIn-car.steer)*(1-Math.exp(-dt*(feel?16:11)*(1-TYRE.response*tw)));
    car.recoveryTime=Math.max(0,car.recoveryTime-dt);car.collisionCooldown=Math.max(0,car.collisionCooldown-dt);if(car.ghostT>0)car.ghostT=Math.max(0,car.ghostT-dt);
    car.padCooldown=Math.max(0,car.padCooldown-dt);car.boostTime=Math.max(0,car.boostTime-dt);
    const drifting=!!input.drift&&car.speed>12&&!car.offroad&&Math.abs(car.steer)>.16;
    if(drifting){car.driftCharge=clamp(car.driftCharge+dt*(.55+Math.abs(car.steer)*.55),0,2.7);if(drift249)car.driftT+=dt;}
    else if(car.drifting&&drift249) {
      // racing-v24.9: a long drift released on the asphalt charges the ERS (no boost by itself); one that ended on the gravel or in a contact gives nothing
      // (reward = what the rule gives, gain = what fitted into the meter)
      const reward=driftReward(car.driftT,!car.offroad&&car.crashT<=0),gain=ersOn&&car.isPlayer?Math.max(0,Math.min(100*nitroUpgrade-car.nitro,reward)):0;
      if(gain>0){car.nitro+=gain;car.ersHarvested+=gain;}
      event('driftEnd',car,{charge:+car.driftCharge.toFixed(2),seconds:+car.driftT.toFixed(2),reward,gain:+gain.toFixed(1),clean:!car.offroad});
      car.driftCharge=0;
    }
    else if(car.drifting) {
      if(car.driftCharge>.32){car.boostTime=Math.max(car.boostTime,Math.min(1.9,car.driftCharge*.8));event('driftBoost',car,{charge:car.driftCharge});}
      car.driftCharge=0;
    }
    car.drifting=drifting;if(!drifting)car.driftT=0;
    const nitro=!!input.nitro&&car.nitro>.1&&car.speed>3&&!car.offroad;
    if(nitro){const use=Math.min(car.nitro,dt*29/nitroUpgrade);car.nitro-=use;car.ersUsed+=use;}
    car.boosting=nitro||car.boostTime>0;
    // racing-v9 slipstream: 5-22 m behind another car, nearly in its line, gives up to +7% top speed and stronger pull (config.draft=false disables).
    let draft=0;
    if(config.draft!==false&&!car.finished)for(const other of cars){
      if(other===car||other.finished)continue;
      const gap=wrapRacingDistance(other.s-car.s,track.length);
      if(gap>3&&gap<22&&Math.abs(other.lateral-car.lateral)<2.4&&other.speed>car.speed*.7)draft=Math.max(draft,(1-(gap-3)/19)*(1-Math.abs(other.lateral-car.lateral)/2.4));
    }
    car.draft+=(draft-car.draft)*(1-Math.exp(-dt*(draft>car.draft?2.2:4)));
    // racing-v24.5 gears: the player's car on the gas lifts before a corner it cannot take at this speed (the corner speed sqrt(aLat R) with the braking distance at
    // LIFT.decel, aLat lower on worn tyres) and engine-brakes down to it; the box comes down to the corner's gear on the way and shifts up again out of the corner
    let liftGear=0,liftR=-1;
    if(gearsOn&&car.isPlayer&&throttle>0&&!input.brake&&!car.offroad&&car.speed>LIFT.minCorner){
      const aLat=LIFT.aLat*pitCrew.gripOf(car)*(1-TYRE.grip*tw);let limit=Infinity;
      for(let d=4;d<=LIFT.look;d+=8){const c=Math.abs(track.headingAt(before.s+d+6)-track.headingAt(before.s+d-6))/12;if(c<.004)continue;limit=Math.min(limit,Math.sqrt(Math.max(LIFT.minCorner**2,aLat/c)+2*LIFT.decel*Math.max(0,d-6)));}
      if(!car.lifting&&car.speed>limit+LIFT.margin){car.lifting=true;event('lift',car,{to:+limit.toFixed(1),from:+car.speed.toFixed(1)});}
      else if(car.lifting&&car.speed<limit+.3)car.lifting=false;
      car.liftTo=Number.isFinite(limit)?limit:0;
      if(car.lifting){throttle=0;const cornerTop=Math.max(8,stage.playerSpeed*engine*pitCrew.topOf(car));liftR=clamp(Math.max(LIFT.minCorner,Math.min(limit,car.speed))/cornerTop,0,.999);}
    }else if(car.lifting)car.lifting=false;
    const tyreTop=pitCrew.topOf(car),maxSpeed=(car.isPlayer?stage.playerSpeed*engine:car.maxSpeed)*tyreTop*(1+.07*car.draft*aeroUp)+(car.boosting?12:0);
    const offLimit=car.offroad?19:Infinity;
    const target= Math.min(offLimit,maxSpeed)*(throttle?1:0);
    const acceleration=(car.boosting?17:12.5)*(1+.4*car.draft);
    if(engineModel){
      // racing-v11 gearbox: seven gears share the speed range. Thrust is highest at the start of each gear and fades towards the next shift,
      // every shift cuts the drive for a moment, and the pull weakens as the speed nears the top: reaching the top takes about 20-25 s.
      const top=Math.max(8,(car.isPlayer?stage.playerSpeed*engine:car.maxSpeed)*tyreTop),ratio=clamp(car.speed/top,0,.999);
      // racing-ers-v1: shifts have hysteresis and a dwell time. Without them a speed hovering at a shift point flipped gears several times a second
      // (6>7>6 within 0.1 s in the player run), every flip played a shift sound and cut the drive: the "unclear noise" at shifts.
      // racing-grid-v1: more corners = earlier upshifts (up to 12% lower shift points on a twisty circuit, a little more while steering or braking); the sound is unchanged,
      // only the speed at which each gear is left moves. config.shiftMap=false (or ?racingShiftMap=0) keeps the fixed points.
      const scale=shiftMapOn?1-.12*clamp(track.cornerFraction/.5,0,1)-(car.isPlayer&&shiftInputOn?.04*Math.min(1,Math.abs(car.steer))+(input.brake?.03:0):0):1,B=GEAR_BOUNDS;   // racing-v24 shiftInput=false: the steering and the brake no longer move the shift points (a forced gear change after every corner)
      let up=1;while(up<GEARS&&ratio>=B[up]*scale)up++;
      if(liftR>=0){liftGear=1;while(liftGear<GEARS&&liftR>=B[liftGear]*scale)liftGear++;}   // racing-v24.5 gears: the gear the corner speed asks for
      let down=1;while(down<GEARS&&ratio+.035>=B[down]*scale)down++;
      car.gearT+=dt;let g=car.gear;
      if(!car.gearInit){g=up;car.gearInit=true;}
      else if(up>g&&car.gearT>=.35){g++;car.gearT=0;}
      else if(brakeDownOn&&car.isPlayer&&input.brake&&down<g&&car.gearT>=BRAKE_DOWN){g--;car.gearT=0;}   // racing-v24.7: the player's own brake brings the gears down
      else if(down<g&&car.gearT>=.6){g--;car.gearT=0;}
      else if(liftGear&&g>liftGear&&car.gearT>=LIFT.downDwell){g--;car.gearT=0;}   // racing-v24.5 gears: down to the corner's gear while lifting
      // gear 7 ends at the natural top (TOP_CAP) so the revs read near the limiter there; beyond it (slipstream, boost) the rpm stays at the limiter
      const lo=B[g-1]*scale,hi=g<GEARS?B[g]*scale:(topCapOn?TOP_CAP:1),frac=clamp((ratio-lo)/(hi-lo),0,1);
      if(g>car.gear&&throttle&&car.speed>1)car.shiftT=SHIFT_CUT;
      car.gear=g;car.shiftT=Math.max(0,car.shiftT-dt);
      const shape=(1.4-.75*frac)*(revShiftOn&&g<GEARS&&frac>.8?1+REV_PULL*(frac-.8)/.2:1),cut=car.shiftT>0?.06:1;
      const goal=topCapOn?Math.min(target,(top*TOP_CAP*(1+.07*car.draft*aeroUp)+(car.boosting?12:0))*(throttle?1:0)):target;
      if(drift249&&drifting){}   // racing-v24.9: a sliding car is neither pulled by the engine nor engine-braked: the slide costs DRIFT.decel, whatever the gas does
      else if(throttle&&car.speed<goal){
        // gears 1-6 pull towards the full top as before (the rise is unchanged); gear 7 pulls towards the natural top, so the car keeps creeping up to it
        const pull=((g>=GEARS?goal:target)-car.speed)/ENGINE_TAU*shape*cut*(1+.4*car.draft)*(car.boosting?2.1:1)*(car.isPlayer?engineUp:1);
        car.speed=Math.min(goal,car.speed+pull*dt);
      } else car.speed=moveToward(car.speed,goal,dt*(liftGear?LIFT.decel:5));
      const rpmTarget=throttle?.2+.8*frac:liftGear?.22+.72*frac:Math.max(.12,.14+.5*frac);   // racing-v24.5: engine braking holds the revs up after each downshift
      car.rpm+=(rpmTarget-car.rpm)*(1-Math.exp(-dt*(car.shiftT>0?30:12)));
    } else car.speed=moveToward(car.speed,target,dt*(throttle?acceleration:5));
    if(input.brake&&!drifting)car.speed=Math.max(0,car.speed-dt*27*(car.isPlayer?brakeUp:1));
    if(drifting)car.speed=Math.max(0,car.speed-dt*(drift249?DRIFT.decel:2.2));
    // racing-v24 offSlow: the grass drag fades out at walking pace (8 m/s^2 at 20 m/s and more), so the engine can always move a slow car (v23: it held a standing car)
    if(car.offroad)car.speed=Math.max(0,car.speed-dt*8*(offSlowOn?Math.min(1,car.speed/OFF_SLOW.dragFull):1));
    let yaw=car.steer*steeringRate(car.speed,drifting)*(car.isPlayer?grip*steerUp:1)*(1-TYRE.steer*tw);
    // Soft cap on cornering force at speed (about 4 g): full lock stops snapping the car around at 40+ m/s but keeps its authority.
    if(feel&&car.speed>10&&!drifting){const limit=playerLateralAccel*aeroUp*pitCrew.gripOf(car)*(1-TYRE.grip*tw)/car.speed;yaw=limit*Math.tanh(yaw/limit);}
    // racing-v24.7 tight (Roy: "I want it to be necessary to lower the speed in some of the corners"): above the tyre's grip the front pushes wide: the yaw rate is
    // capped at TIGHT.aLat / speed, so a corner tighter than v^2 / aLat cannot be held at speed v and the car runs out of it. No speed is taken away here.
    car.wide=0;
    // racing-v24.9 drift: the slide holds DRIFT.aLat (more than the grip limit below), less once it is held past DRIFT.fade seconds
    if(drift249&&drifting&&car.speed>10){const limit=driftGrip(car.driftT)*aeroUp*pitCrew.gripOf(car)*(1-TYRE.grip*tw)/car.speed;if(Math.abs(yaw)>limit){if(car.driftT>DRIFT.fade)car.wide=clamp((Math.abs(yaw)-limit)*car.speed/TIGHT.full,0,1);yaw=Math.sign(yaw)*limit;}}
    if(tightOn&&car.isPlayer&&car.speed>10&&!drifting&&!car.offroad){const limit=tightA*aeroUp*pitCrew.gripOf(car)*(1-TYRE.grip*tw)/car.speed,ask=Math.abs(yaw);if(ask>limit){car.wide=clamp((ask-limit)*car.speed/TIGHT.full,0,1);yaw=Math.sign(yaw)*limit;}}
    // racing-look-v1 cornering scrub (player only; ?racingLook=0 or config.scrub=false removes it): lateral acceleration above 20 m/s^2 bleeds speed (a drift bleeds at half the rate),
    // so a corner of radius R settles near sqrt(20 R). Without it the car held top speed round every bend (Roy: the engine sound stuck at the top).
    let scrubbed=0;
    if(RACING_LOOK&&config.scrub!==false&&car.isPlayer&&!car.offroad){const over=Math.abs(yaw)*car.speed-20*pitCrew.gripOf(car);if(over>0){if(cornerSlowOn)car.speed=Math.max(8,car.speed-over*(drifting?.35:.4)*dt);scrubbed=over;}}
    // racing-v24 cornerSlow=false (Roy: "slow down only when the brake is pressed, not automatically when the car turns"): the turn bleeds no speed; the corner still charges the ERS
    pitCrew.wear(car,{yaw,brake:!!input.brake},dt);
    // racing-ers-v1 energy recovery (the player only; config.ers=false or ?racingErs=0 removes it): braking, the energy a corner scrubs, drifting and a clean centred
    // line charge the same meter nitro spends. Like an F1 ERS the car recharges while it drives and spends the charge on demand.
    if(ersOn&&car.isPlayer){
      let rate=0;
      if(input.brake&&!drifting&&car.speed>12)rate+=ERS.brake;
      rate+=Math.min(ERS.cornerMax,scrubbed*ERS.corner);
      if(drifting)rate+=ERS.drift;
      if(car.speed>22&&!car.offroad&&car.recoveryTime<=0&&Math.abs(before.lateral)<track.width*.2&&Math.abs(car.steer)<.15)rate+=ERS.line;
      if(car.boosting&&input.nitro)rate=0;
      const cap=100*nitroUpgrade,wasFull=car.nitro>=cap-.5,gain=Math.max(0,Math.min(cap-car.nitro,rate*dt));car.nitro+=gain;car.ersHarvested+=gain;
      car.ersRate+=(rate-car.ersRate)*(1-Math.exp(-dt*8));car.charging=car.ersRate>1.2&&car.nitro<cap-.5?1:0;
      // racing-deep-m3: one 'ersFull' event per fill (HUD: "ERS מלא" once, a short buzz); the next one needs a spend first
      if(!wasFull&&gain>0&&car.nitro>=cap-.5)event('ersFull',car);
    }
    if(car.isPlayer&&Math.abs(steer)<.065&&config.steeringAssist!==false&&!car.offroad) {
      // Small guidance softens a released steering pad. It cannot negotiate a lap by itself.
      const look=track.sample(before.s+12), error=racingAngle(look.heading-car.heading);
      yaw+=clamp(error*.65,-.26,.26);
    }
    // racing-v24 offSlow: off the asphalt at low speed the car turns gently back towards the road (the wheel can overrule it)
    if(offSlowOn&&car.offroad&&car.speed>.3&&car.speed<OFF_SLOW.slow*1.5){const side=Math.sign(before.lateral)||1,edge=side*(track.width/2-1.2),tg=track.sample(before.s+6+car.speed*.6),err=racingAngle(Math.atan2(tg.x+tg.normal.x*edge-car.x,tg.z+tg.normal.z*edge-car.z)-car.heading),w=(1-car.speed/(OFF_SLOW.slow*1.5))*(car.isPlayer?1-.6*Math.abs(steer):1);yaw+=clamp(err*OFF_SLOW.pull,-.6,.6)*w;}
    car.heading=racingAngle(car.heading+yaw*dt);
    // Heading is the physical body orientation; slip is its angle to the velocity.
    // Tyre grip builds and returns progressively instead of snapping on button release.
    let targetSlip=drifting?car.steer*(drift249?DRIFT.slip:.29):0,slipRate=drifting?5.5:3.8;
    // racing-v24.5 carry (Roy: "in a big long corner the car drifts a little, not on purpose, only from the inertia of the turn"): a sustained cornering load builds a small
    // slip angle on the player's car (the path runs a little wide of where the nose points), more on worn tyres, gone soon after the corner; no speed is lost
    if(carryOn&&car.isPlayer&&!drifting){const load=Math.abs(yaw)*car.speed;
      if(load>CARRY.load&&!car.offroad&&car.speed>12)car.carryT=Math.min(CARRY.build*2,car.carryT+dt);else car.carryT=Math.max(0,car.carryT-dt*3);
      const amount=CARRY.max*(1+TYRE.carry*tw)*clamp((load-CARRY.load)/(CARRY.full-CARRY.load),0,1)*clamp(car.carryT/CARRY.build,0,1);
      targetSlip=Math.sign(yaw)*amount;slipRate=Math.abs(targetSlip)>Math.abs(car.slipAngle)?CARRY.rise:CARRY.relax;}
    car.slipAngle+=(targetSlip-car.slipAngle)*(1-Math.exp(-dt*slipRate));
    const motionHeading=car.heading-car.slipAngle;
    car.x+=Math.sin(motionHeading)*car.speed*dt;car.z+=Math.cos(motionHeading)*car.speed*dt;
    if(bumpV24&&(car.kx||car.kz)){car.x+=car.kx*dt;car.z+=car.kz*dt;const k=Math.exp(-dt*5);car.kx*=k;car.kz*=k;if(Math.hypot(car.kx,car.kz)<.05)car.kx=car.kz=0;}   // racing-v24: the knock of a contact
    if(offSlowOn&&car.offroad&&car.speed>.3&&car.speed<OFF_SLOW.slow){const side=Math.sign(before.lateral)||1,k=OFF_SLOW.nudge*(1-car.speed/OFF_SLOW.slow)*Math.min(1,car.speed/1.5)*dt;car.x-=before.normal.x*side*k;car.z-=before.normal.z*side*k;}   // racing-v24: a slight pull to the road at low speed
    car.distanceDriven+=car.speed*dt;
    const after=track.project(car.x,car.z,before.s);
    car.y=after.y;car.s=after.s;car.lateral=after.lateral;
    // racing-v9: fences along the whole road. A hit pushes the car back inside, scrubs 25-45% of its speed
    // (more for a straight hit and for more speed) and turns it toward the road direction; it never leaves the circuit.
    car.wallCooldown=Math.max(0,car.wallCooldown-dt);
    if(walls&&Math.abs(after.lateral)>wallLimit) {
      const side=Math.sign(after.lateral),inside=wallLimit-.12;
      car.x=after.x+after.normal.x*side*inside;car.z=after.z+after.normal.z*side*inside;car.lateral=side*inside;
      const dx=Math.sin(motionHeading),dz=Math.cos(motionHeading),into=clamp(side*(dx*after.normal.x+dz*after.normal.z),0,1);
      if(into>.02&&car.wallCooldown<=0) {
        const angleF=Math.min(1,into/.6),speedF=clamp((car.speed-8)/32,0,1),loss=.25+.2*(.7*angleF+.3*speedF);
        event('wall',car,{intensity:into,loss,speed:car.speed});
        const impact=car.speed*into;
        car.speed*=1-loss;car.wallHits++;car.wallCooldown=.3;car.drifting=false;car.driftCharge=0;
        if(crashOn&&impact>CRASH_IMPACT)startCrash(car,'wall');
      } else if(car.wallCooldown>0)car.speed=Math.max(0,car.speed-dt*3);
      const error=racingAngle(car.heading-after.heading);car.heading=racingAngle(after.heading+error*(into>.02?.4:.8));
      car.slipAngle=0;car.steer*=.5;
    }
    // racing-v23 posts (setObstacles: only what the view drew): the car is a capsule along its heading (1.9 m either way of the centre, 0.95 m radius); a touch pushes it
    // out and scrubs speed like a fence hit, a hard straight hit flips it like a hard fence hit (reason 'post').
    if(obstacles.length&&car.crashT<=0){let moved=false;for(const o of obstacles){
      const fx=Math.sin(car.heading),fz=Math.cos(car.heading),along=clamp((o.x-car.x)*fx+(o.z-car.z)*fz,-1.9,1.9),cx=car.x+fx*along,cz=car.z+fz*along,dx=cx-o.x,dz=cz-o.z,d=Math.hypot(dx,dz),min=o.r+.95;
      if(d>=min)continue;const nx=d>1e-6?dx/d:-fx,nz=d>1e-6?dz/d:-fz;car.x+=nx*(min-d);car.z+=nz*(min-d);moved=true;
      const into=clamp(-(Math.sin(motionHeading)*nx+Math.cos(motionHeading)*nz),0,1);
      if(into>.05&&car.wallCooldown<=0){const impact=car.speed*into;event('post',car,{intensity:into,speed:car.speed});car.speed*=1-(.25+.35*into);car.wallCooldown=.3;car.postHits++;car.drifting=false;car.driftCharge=0;if(crashOn&&impact>CRASH_IMPACT)startCrash(car,'post');}
    }if(moved){const q=track.project(car.x,car.z,after.s);after.s=q.s;after.y=q.y;after.lateral=q.lateral;car.s=q.s;car.y=q.y;car.lateral=q.lateral;}}
    // racing-deep-m2 grind: riding the fence (within 0.6 m of it, still moving) for GRIND_TIME seconds flips the car: "stuck at the side for too long" (config.grind=false or ?racingGrind=0 removes it)
    if(walls&&Math.abs(car.lateral)>wallLimit-.6&&car.speed>3){if(crashOn&&config.grind!==false&&state.phase==='racing'&&car.recoveryTime<=0&&car.crashT<=0){car.grindT+=dt;if(car.grindT>GRIND_TIME)startCrash(car,'grind');}}
    else car.grindT=Math.max(0,car.grindT-dt*1.5);
    const delta=racingAngle((after.s-before.s)/track.length*Math.PI*2)/ (Math.PI*2)*track.length;
    const maxDelta=Math.max(2,car.speed*dt*2.2);
    const plausible=Math.abs(delta)<=maxDelta;
    if(plausible)car.routeS+=delta;
    // racing-v23 (no walls): far off the line on the inside of a bend the projection runs faster than the car and the step was dropped as implausible, so routeS
    // fell 10-15 m behind the car and the next gate was "missed" (the sloppy kid bot was sent back to the last gate 0.8 times a race). Back on the asphalt routeS
    // catches up with the real position, a step at a time; the gate itself is counted by the physical crossing below.
    if(offTrackOn&&!plausible&&Math.abs(delta)<60)car.routeS+=clamp(delta,-maxDelta,maxDelta);
    if(offTrackOn&&Math.abs(after.lateral)<track.width/2){const lag=racingAngle((after.s-car.routeS)/track.length*Math.PI*2)/(Math.PI*2)*track.length;if(Math.abs(lag)>.01&&Math.abs(lag)<60)car.routeS+=clamp(lag,-maxDelta,maxDelta);}
    car.offroad=Math.abs(car.lateral)>offEdge;   // racing-v24.5 shoulder: the run-off keeps the speed (v24.4: 0.4 m off the asphalt)
    if(crashOn&&state.phase==='racing'&&state.time>4&&car.recoveryTime<=0&&car.crashT<=0){
      const trying=!car.isPlayer||input.autoAccelerate!==false||finite(input.throttle)>0||input.nitro;
      if(trying&&car.speed<2.5)car.stuckT+=dt;else car.stuckT=Math.max(0,car.stuckT-dt*2);
      if(car.stuckT>STUCK_TIME&&!(offSlowOn&&offTrackOn&&car.offroad))startCrash(car,'stuck');   // racing-v24 offSlow: stuck off the asphalt = the soft return below
    }
    car.offroadTime=car.offroad?car.offroadTime+dt:Math.max(0,car.offroadTime-dt*2);
    const physicalGateDistance=Math.abs(racingAngle((after.s-wrapRacingDistance(car.nextCheckpoint*sector,track.length))/track.length*Math.PI*2))*track.length/(Math.PI*2);
    // racing-v23: with the off-track rule a gate counts anywhere on the open run-off (up to OFF.gate beyond the edge; the old 0.64 road widths ended 2.2 m into it)
    const gateLat=offTrackOn?track.width/2+OFF.gate:track.width*.64,gate=car.nextCheckpoint*sector;
    // racing-v23 (no walls): or the car itself crossed the gate line this step (the projection passed the gate's s by a small forward step), whatever routeS says
    const toGate=racingAngle((wrapRacingDistance(gate,track.length)-before.s)/track.length*Math.PI*2)/(Math.PI*2)*track.length,pastGate=racingAngle((after.s-wrapRacingDistance(gate,track.length))/track.length*Math.PI*2)/(Math.PI*2)*track.length;
    const crossed=offTrackOn&&toGate>0&&pastGate>=0&&toGate+pastGate<20;
    if((plausible&&delta>0&&physicalGateDistance<maxDelta+1&&car.routeS>=gate&&car.previousS<gate||crossed)&&
      Math.abs(before.lateral)<gateLat&&Math.abs(after.lateral)<gateLat&&Math.abs(racingAngle(after.heading-car.heading))<1.3) {
      if(offTrackOn)car.routeS=Math.max(car.routeS,gate);
      gatePassed(car);
    }
    car.previousS=car.routeS;
    car.progress=car.checkpoints*sector+clamp(car.routeS-car.checkpoints*sector,-sector,sector-.01);
    // racing-v23: too far off the asphalt (soft for dwell s, hard at once) or too long on the grass = the off-track flip back to the centre line; it replaces the old
    // recovery to the last gate for those two cases (the missed-gate safety below stays)
    let lost=car.offroadTime>3.5||Math.abs(after.lateral)>track.width*2.8;
    if(offTrackOn){lost=false;
      const beyond=Math.abs(car.lateral)-track.width/2;
      if(state.phase==='racing'&&car.crashT<=0&&car.recoveryTime<=0&&!car.finished){
        car.farT=beyond>OFF.soft?car.farT+dt:Math.max(0,car.farT-dt*2);
        const why=beyond>OFF.hard?'hard':car.farT>OFF.dwell?'far':car.offroadTime>OFF.long?'long':null;
        // racing-v24 offSlow (Roy: "it goes off the track, but not fast, and there is no way to drive back"): a slow car never flips for being out. Past the gravel it is
        // set back at once; lost off the asphalt for OFF_SLOW.returnAfter seconds (twice as fast when stuck with the gas on) it is set back softly; a fast exit flips as before
        if(offSlowOn&&car.speed<OFF_SLOW.slow){
          const trying=!car.isPlayer||input.autoAccelerate!==false||finite(input.throttle)>0||input.nitro;
          car.slowOffT=car.offroad?car.slowOffT+dt*(trying&&car.speed<2.5?OFF_SLOW.stuckRate:1):Math.max(0,car.slowOffT-dt*2);
          if(why==='hard')recovery.startSoft(car,'edge');else if(car.slowOffT>OFF_SLOW.returnAfter)recovery.startSoft(car,'slow');
        }else{if(offSlowOn&&!car.offroad)car.slowOffT=Math.max(0,car.slowOffT-dt*2);if(why)startOffTrack(car,why);}
      }else if(car.crashT<=0)car.farT=0;
    }
    if((!offTrackOn||car.crashT<=0)&&(lost||car.routeS>car.nextCheckpoint*sector+sector*.8))recoverCar(car);
    pitCrew.watch(car,state.time);   // racing-v24: into the pit lane at the entry when this car stops on this lap (v24.1: the race time arms the player's automatic stop)
    if(car.padCooldown<=0&&!car.offroad&&car.recoveryTime<=0)for(const pad of track.boostPads) {
      const distance=Math.abs(racingAngle((after.s-pad.s)/track.length*Math.PI*2))*track.length/(Math.PI*2);
      if(distance<pad.length*.5&&Math.abs(car.lateral)<track.width*.36){car.boostTime=Math.max(car.boostTime,1.1);car.padCooldown=2;event('boostPad',car);break;}
    }
    if(!car.offroad&&car.recoveryTime<=0)for(const pickup of state.collectibles) {
      const px=pickup.x+pickup.normal.x*pickup.lane,pz=pickup.z+pickup.normal.z*pickup.lane;
      if(pickup.active&&Math.hypot(car.x-px,car.z-pz)<3.4){pickup.active=false;pickup.respawnAt=state.time+8;car.nitro=Math.min(100*nitroUpgrade,car.nitro+31);car.pickups++;event('pickup',car,{pickup:pickup.id});}
    }
  }
  /** one verified gate: the counters, the lap (with its time) and the finish */
  function gatePassed(car){
    car.checkpoints++;car.nextCheckpoint++;
    car.lap=Math.min(stage.laps,1+Math.floor(car.checkpoints/track.checkpoints.length));
    if(car.checkpoints%track.checkpoints.length===0){const lapTime=state.time-(car.lapStart||0);car.lapStart=state.time;car.lapTimes.push(lapTime);event('lap',car,{lap:car.lap,lapTime});}
    if(car.checkpoints>=track.checkpoints.length*stage.laps){car.finished=true;car.finishTime=state.time;event('finish',car);}
  }
  /** racing-v24 pits: every gate the car's race distance passed (the pit lane is a legal path: the line is crossed in it) */
  function passGates(car){let n=0;while(!car.finished&&car.routeS>=car.nextCheckpoint*sector&&n++<4)gatePassed(car);car.previousS=car.routeS;}
  /** racing-v24 contact (Roy: "when cars hit each other, more ricochet of a hit and a slow-down"): the closing speed along the contact line (restitution .45) throws both
   * cars apart with a knock (kx, kz) that dies in about 0.4 s, turns the noses away a little and costs speed: the car behind 12-32% on a rear-end hit (the one in front gets
   * a small push), both 5-15% side by side. The event reports the player as the car when the player is in it. ?racingBump=v23 keeps the old nudge. */
  function knock(a,b,nx,nz,along,rear,front){
    const va={x:Math.sin(a.heading)*a.speed+a.kx,z:Math.cos(a.heading)*a.speed+a.kz},vb={x:Math.sin(b.heading)*b.speed+b.kx,z:Math.cos(b.heading)*b.speed+b.kz};
    const closing=Math.max(0,-((vb.x-va.x)*nx+(vb.z-va.z)*nz)),intensity=clamp(closing/8,.15,1),J=clamp(1.45*closing/2,1.6,7),rearEnd=along>.7;
    a.kx-=nx*J;a.kz-=nz*J;b.kx+=nx*J;b.kz+=nz*J;
    const turn=(c,tx,tz)=>{const s=Math.cos(c.heading)*tx-Math.sin(c.heading)*tz;c.heading=racingAngle(c.heading-(Math.sign(s)||1)*(rearEnd?.02+.05*intensity:.04+.1*intensity));};
    turn(a,nx,nz);turn(b,-nx,-nz);
    if(rearEnd){rear.speed*=1-(.12+.2*intensity);front.speed=Math.min(front.speed+1.5*intensity,front.maxSpeed||front.speed+1.5);}
    else{a.speed*=1-(.05+.1*intensity);b.speed*=1-(.05+.1*intensity);}
    a.collisionCooldown=.35;b.collisionCooldown=.35;a.drifting=b.drifting=false;a.driftCharge=b.driftCharge=0;
    const who=b.isPlayer?b:a,other=who===a?b:a;event('bump',who,{with:other.id,along,intensity:+intensity.toFixed(2),side:!rearEnd});
  }
  function updateRanks() {
    const sorted=[...cars].sort((a,b)=>a.finished&&b.finished?a.finishTime-b.finishTime:a.finished?-1:b.finished?1:b.progress-a.progress);
    sorted.forEach((car,index)=>{if(state.phase==='racing'&&index+1<car.rank&&!car.finished){car.passes++;event('pass',car,{rank:index+1});}car.rank=index+1;});state.rank=player.rank;
  }
  function conclude() {
    updateRanks();
    // the result contract and the league see the five scoring cars only (extra rivals are traffic)
    const order=[...cars].filter(c=>c.scoring!==false).sort((a,b)=>a.finished&&b.finished?a.finishTime-b.finishTime:a.finished?-1:b.finished?1:b.progress-a.progress),
      finished=player.finished,rank=order.indexOf(player)+1,won=finished&&rank<=stage.targetRank;
    state.result={won,stars:won?Math.max(0,4-rank):0,rank,stage:stage.id,seed:state.seed,durationSeconds:state.time,
      laps:Math.floor(player.checkpoints/track.checkpoints.length),checkpoints:player.checkpoints,
      requiredCheckpoints:track.checkpoints.length*stage.laps,finished:true};
    state.phase='finished';event('result',player,{won});
  }
  function tick(input) {
    if(state.phase==='countdown') {state.countdown=Math.max(0,state.countdown-FIXED_STEP);state.elapsed+=FIXED_STEP;if(state.countdown<=.000001){state.countdown=0;state.phase='racing';event('start');}return;}
    state.time+=FIXED_STEP;state.elapsed+=FIXED_STEP;
    for(const pickup of state.collectibles)if(!pickup.active&&state.time>=pickup.respawnAt)pickup.active=true;
    integrate(player,input,FIXED_STEP);
    for(let index=1;index<cars.length;index++)integrate(cars[index],aiInput(cars[index]),FIXED_STEP);
    for(let a=0;a<cars.length;a++)for(let b=a+1;b<cars.length;b++) {
      const first=cars[a],second=cars[b],dx=second.x-first.x,dz=second.z-first.z,d=Math.hypot(dx,dz);
      if(d>0.01&&d<2.55&&!first.finished&&!second.finished&&!first.pit&&!second.pit&&!first.offFlight?.v24&&!second.offFlight?.v24&&!(first.ghostT>0)&&!(second.ghostT>0)) {   // racing-v24: a car in the pits, in its v24 recovery (rolling, hidden, settling) or just set back (ghostT) does not collide
        const nx=dx/d,nz=dz/d;
        if(aiOn){
          // racing-deep-m2 contact: the two cars move apart at once (the whole overlap, more of it on the car behind), a rear-end hit costs the car behind its speed and
          // nudges the leader on; two cars pressed together sideways slide apart along the road normal, so no pair can stay locked (both free within a second).
          const rear=wrapRacingDistance(second.s-first.s,track.length)<track.length/2?first:second,front=rear===first?second:first,sign=rear===first?-1:1;
          const overlap=2.55-d,pr=overlap*.7,pf=overlap*.35;
          rear.x+=sign*nx*pr;rear.z+=sign*nz*pr;front.x-=sign*nx*pf;front.z-=sign*nz*pf;
          const tan=track.sample(front.s),along=Math.abs(nx*tan.tangent.x+nz*tan.tangent.z);
          if(first.collisionCooldown<=0&&second.collisionCooldown<=0){
            if(bumpV24)knock(first,second,nx,nz,along,rear,front);   // racing-v24: the ricochet
            else{if(along>.7){rear.speed*=.88;front.speed=Math.min(front.speed+1.2,front.maxSpeed||front.speed+1.2);}else{first.speed*=.95;second.speed*=.95;}
            first.collisionCooldown=.5;second.collisionCooldown=.5;event('bump',first,{with:second.id,along});}
          }
          if(first.speed<4&&second.speed<4){const side=Math.sign((second.lateral-first.lateral)||(first.id<second.id?1:-1));
            first.x-=tan.normal.x*side*.05;first.z-=tan.normal.z*side*.05;second.x+=tan.normal.x*side*.05;second.z+=tan.normal.z*side*.05;}
        } else {
          const push=(2.55-d)*.48;
          first.x-=nx*push;first.z-=nz*push;second.x+=nx*push;second.z+=nz*push;
          if(first.collisionCooldown<=0&&second.collisionCooldown<=0){first.speed*=.92;second.speed*=.92;first.collisionCooldown=.6;second.collisionCooldown=.6;event('bump',first);}
        }
      } else if(noseTail&&aiOn&&(first.isPlayer||second.isPlayer)&&d>=2.55&&d<NOSE_TAIL.length&&!first.finished&&!second.finished&&!first.pit&&!second.pit&&!first.offFlight?.v24&&!second.offFlight?.v24&&!(first.ghostT>0)&&!(second.ghostT>0)) {
        // racing-v25.2 (QA of v25.1: at the start a rival's nose stood inside the player's car): the contact circle is 2.55 m and a car is 4.2 m long, so a car
        // right behind another one overlapped it by almost two metres. For the player's car only (the computer drivers' own races stay as they were): two cars in the
        // same lane keep a car's length nose to tail; the one behind is set back, and a real closing speed is the same knock as any rear-end hit.
        const tan=track.sample(first.s),along=dx*tan.tangent.x+dz*tan.tangent.z,lat=dx*tan.normal.x+dz*tan.normal.z;
        if(Math.abs(lat)<NOSE_TAIL.width&&Math.abs(along)<NOSE_TAIL.length){
          const dir=Math.sign(along)||1,rear=dir>0?first:second,front=rear===first?second:first,overlap=NOSE_TAIL.length-Math.abs(along);
          rear.x-=tan.tangent.x*overlap*.7;rear.z-=tan.tangent.z*overlap*.7;front.x+=tan.tangent.x*overlap*.3;front.z+=tan.tangent.z*overlap*.3;
          if(rear.speed>front.speed+.5&&first.collisionCooldown<=0&&second.collisionCooldown<=0){
            if(bumpV24)knock(first,second,tan.tangent.x*dir,tan.tangent.z*dir,1,rear,front);
            else{rear.speed*=.88;front.speed=Math.min(front.speed+1.2,front.maxSpeed||front.speed+1.2);first.collisionCooldown=.5;second.collisionCooldown=.5;event('bump',first,{with:second.id,along:1});}
          }
          if(rear.speed>front.speed+3)rear.speed=Math.max(front.speed+3,rear.speed-30*FIXED_STEP);
          // a computer driver behind a slow or parked player slides out of the lane (2.7 m/s) and goes round: nobody waits behind a child who has not started yet
          if(!rear.isPlayer&&front.speed<6){const rl=rear===second?lat:-lat,side=Math.sign(rl)||(rear.id<front.id?1:-1);rear.x+=tan.normal.x*side*.045;rear.z+=tan.normal.z*side*.045;}
        }
      }
    }
    updateRanks();if(player.finished||state.time>=stage.timeLimit)conclude();
  }
  updateRanks();
  return {state,track,stage,
    step(dt,input={}) {
      // racing-v24.1: a pit event pushed between two steps (the pit button's request or cancel, called from a tap) is kept for the frame that follows, once, so
      // the session can answer it ("הפיטס בוטל"); before, the next step cleared it unseen. Everything else is cleared as before (and all of it without pitAuto).
      state.events=pitAutoOn?state.events.filter(e=>e.id>stepSerial&&/^pit/.test(e.type)):[];
      if(state.disposed||state.phase==='paused'||state.phase==='finished'){stepSerial=serial;return state;}
      accumulator+=clamp(finite(dt),0,.25);
      while(accumulator+1e-10>=FIXED_STEP&&state.phase!=='finished'){accumulator-=FIXED_STEP;tick(input);}
      stepSerial=serial;return state;
    },
    pause(){if(state.phase==='racing'||state.phase==='countdown'){pausedPhase=state.phase;state.phase='paused';}return state;},
    resume(){if(state.phase==='paused')state.phase=pausedPhase;return state;},
    recover(){if(state.phase==='racing'&&player.recoveryTime<=0)recoverCar(player,true);return state;},
    /** racing-v23: solid posts [{x,z,r}] (the legs the view drew); anything else is ignored. Returns how many are active. */
    setObstacles(list){obstacles=Array.isArray(list)?list.filter(o=>o&&Number.isFinite(Number(o.x))&&Number.isFinite(Number(o.z))&&Number(o.r)>0).map(o=>({x:Number(o.x),z:Number(o.z),r:Math.min(3,Number(o.r))})):[];return obstacles.length;},
    get obstacles(){return obstacles.map(o=>({...o}));},
    get offTrack(){return OFF&&offTrackOn?{...OFF}:null;},
    /** racing-v24 pits: is the pit stop on in this race, the lane; the pit button (a stop at the next entry) and the tyre-change tap */
    get pit(){return pitCrew.info();},
    requestPit(){return state.phase==='racing'&&pitCrew.request(player);},
    pitTap(){return pitCrew.tap(player);},
    /** racing-v24.1: the pit button while a stop is asked for (automatic or tapped) cancels it, until the car is committed to its pit entry */
    cancelPit(){return state.phase==='racing'&&pitCrew.cancel(player);},
    dispose(){state.disposed=true;state.events=[];accumulator=0;}
  };
}
