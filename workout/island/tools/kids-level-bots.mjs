/** Child bots for the kids level measurement (tools/kids-level-sim.mjs). Each game adapter builds the game's own headless model on the
 * production defaults and drives it through the same inputs the touch layer sends. One skill profile feeds every bot:
 *  reaction  seconds between seeing and acting;  noise  0..1 aim / position error (1 = a seven-year-old);  miss  share of lost taps.
 * Nothing here plays perfectly, and no adapter reads state a child could not see on the screen. */
import {seededRandom} from '../minigames/context.mjs';
export const PROFILES={k7:{id:'k7',age:7,reaction:.6,noise:1,miss:.2},k9:{id:'k9',age:9,reaction:.4,noise:.6,miss:.15},k12:{id:'k12',age:12,reaction:.25,noise:.35,miss:.1}};
export const GAMES={};
const SAMPLE=[1,2,3,5,8,10,13,15,18,20,23,25,28,30];
/** Delay line: what the child does now is what it decided `reaction` seconds ago. */
export function lagged(reaction,dt,idle){const q=[],n=Math.max(0,Math.round(reaction/dt));return v=>{q.push(v);return q.length>n?q.shift():idle;};}

// ---- Ships -------------------------------------------------------------------------------------------------------------------------
import {createNavalModel} from '../minigames/naval.mjs';
import {navalHarderEnabled} from '../minigames/naval-harder.mjs';
import {playStage} from '../../../tests/helpers/naval-kid-bot.mjs';
GAMES.naval={stages:SAMPLE,play({config,stage,seed,profile:p,search}){
 const cfg=config.minigames,nb=cfg.navalDuel,phone={...cfg,width:844,height:390};let made=null;
 const make=(s,sd)=>{globalThis.location={search};try{return made=createNavalModel({config:phone,balance:nb,level:s,seed:sd,random:seededRandom(sd),navalBattle:true,navalHarder:navalHarderEnabled(search)});}finally{delete globalThis.location;}};
 const r=playStage(make,stage,seed,{balance:nb,style:'lockButton',notice:.85-.35*p.noise,forget:.05+.2*p.noise,vulcanErrorDeg:[4+6*p.noise,12+14*p.noise],react:[p.reaction,p.reaction*2],fireGap:[.3+p.reaction*.8,1+p.reaction*1.7],missTap:p.miss},900);
 return {win:r.outcome==='win',seconds:r.seconds,failAt:r.seconds,errors:Math.round((1-r.hpLeft)*made.maxLives),hazards:r.enemyFired,note:r.outcome};
}};

// ---- Aliens ------------------------------------------------------------------------------------------------------------------------
import {createAlienModel} from '../minigames/aliens.mjs';
const PHONE=(844/390)/(360/480);
GAMES.aliens={stages:SAMPLE,play({config,stage,seed,profile:p}){
 const cfg=config.minigames,m=createAlienModel({config:cfg,balance:cfg.alienDefense,level:stage,random:seededRandom(seed),completion:'waves',roundChoices:false});m.effectAspect=PHONE;
 const r=seededRandom(seed*7919+3),dt=1/30;let want=m.player.x,nextPlan=0,lastFire=-9,lastSwitch=-9,failAt=null,hits0=0;const seen=new Map();
 for(let f=0;f<30*600&&!m.result;f++){
  if(m.time>=nextPlan){nextPlan=m.time+p.reaction*(.8+.4*r());
   const live=m.aliens.filter(a=>a.entry<=0),t=live.sort((a,b)=>b.y-a.y)[0]||m.aliens[0],token=r()<.4?(m.ammoDrops?.[0]||m.refills?.[0]):null,py=m.player.y,cross=[];
   // A bullet is noticed (or not) once; a child watches the aliens, not every bullet.
   for(const b of m.bolts){if(!seen.has(b))seen.set(b,r()<.9-.45*p.noise);if(!seen.get(b))continue;const vy=b.vy||1,tt=(py-b.y)/vy;if(tt>0&&tt<1.1)cross.push(b.x+(b.vx||0)*tt);}
   let x=token?token.x:t?t.x:m.player.x;const safe=v=>cross.every(c=>Math.abs(c-v)>14);
   if(!safe(x)){out:for(let d=0;d<=360;d+=3)for(const sg of[1,-1]){const v=m.player.x+sg*d;if(v>18&&v<342&&safe(v)){x=v;break out;}}}
   want=x+(r()*2-1)*22*p.noise;
   if(seen.size>400)for(const k of seen.keys())if(!m.bolts.includes(k))seen.delete(k);
  }
  const input={moveX:Math.max(-1,Math.min(1,(want-m.player.x)/12)),firing:true,vulcan:true};
  if(m.arsenalOn){const ammo=m.specialAmmo;if(ammo[m.special]<=0&&ammo.some(n=>n>0)&&m.time-lastSwitch>1){lastSwitch=m.time;if(r()>p.miss)input.switchSpecial=true;}
   else if(ammo[m.special]>0&&m.time-lastFire>2.5+2*p.noise&&m.aliens.some(a=>a.entry<=0)){lastFire=m.time;if(r()>p.miss)input.nova=true;}}
  else if(m.novaCharges>0&&m.time-lastFire>2.5+2*p.noise&&m.aliens.some(a=>a.entry<=0)){lastFire=m.time;if(r()>p.miss)input.nova=true;}
  m.update(dt,input);const s=m.snapshot();if(failAt===null&&s.playerHits>hits0)failAt=m.time;
 }
 const s=m.snapshot();
 return {win:m.result?.outcome==='win',seconds:+m.time.toFixed(1),failAt:failAt??m.time,errors:s.playerHits,hazards:s.boltsFired,note:m.result?.outcome||'timeout'};
}};

/** A child layer over a pilot's inputs: the pilot's decision is taken every `reaction` seconds (held in between), one-shot taps can be
 * lost, the aim point wobbles, and now and then the child just looks at the screen. `taps` names the one-shot fields. */
export function childLayer(p,seed,{taps=[],aim=0,dawdle=.06}={}){
 const r=seededRandom(seed*3571+11);let held={},nextAt=-1,off=[0,0],last=0;
 return (input,time)=>{
  if(time<last-.5)nextAt=-1;last=time; // a second clock (street after a room) starts over
  if(time<nextAt){const out={...held};for(const k of taps)delete out[k];return out;}
  nextAt=time+p.reaction*(.8+.4*r());off=[(r()*2-1)*aim*p.noise,(r()*2-1)*aim*p.noise];
  if(r()<dawdle*(1+p.noise)){held={};return {};}
  const out={...input};for(const k of taps)if(k in out&&r()<p.miss)delete out[k];
  if(typeof out.x==='number'){out.x+=off[0];out.y+=off[1];}
  if(Array.isArray(out.aim))out.aim=[out.aim[0]+off[0]*.01,out.aim[1],out.aim[2]+off[1]*.01];
  held=out;return out;
 };
}

// ---- Fire --------------------------------------------------------------------------------------------------------------------------
import {loadRuntime,runBot} from '../../../tests/helpers/fire-levels-bot.mjs';
let fireRt=null;const fireGear=new Map();
/** The equipment a child owns on reaching a stage: what the coins and stars of the earlier stages buy at the configured prices (a clean
 * winner's campaign, one seed). A child that spends its coins in the city instead owns less; the report says so. */
async function gearFor(rt,config,stage,search,key){
 if(!fireGear.has(key)){const profile={ranks:{},equipment:{},coins:0,stars:0},byStage=[{}],tracks=config.minigames.fireRescue.equipment;
  for(let level=1;level<30;level++){const run=await runBot(rt,{level,seed:1,persona:'patient',search,equipment:{...profile.equipment}}).catch(()=>({outcome:'lose'}));
   if(run.outcome==='win'){profile.coins+=run.money;profile.stars+=run.stars;}else{profile.coins+=Math.round((config.minigames.fireRescue.levels[level-1].winMoney||0)*.8);profile.stars+=1;}
   for(const k of ['pressure','tank','range','hose']){const rank=profile.ranks[k]??0,offer=tracks[k]?.levels[rank];if(!offer||offer.cost>profile.coins||offer.stars>profile.stars)continue;profile.coins-=offer.cost;profile.ranks[k]=rank+1;profile.equipment[k]=offer.value;}
   byStage.push({...profile.equipment});}
  fireGear.set(key,byStage);}
 return fireGear.get(key)[stage-1];
}
GAMES.fire={stages:SAMPLE,async play({config,stage,seed,profile:p,search}){
 fireRt=fireRt||await loadRuntime();const rt={...fireRt,config:config.minigames};
 const kid=childLayer(p,seed,{taps:['navigate','cancelNavigation','finish','tool','tap','rescueAction','skip'],aim:config.minigames.fireRescue.aimRadius*.9});
 const equipment=process.env.KIDS_FIRE_NOGEAR?{}:await gearFor(rt,config,stage,search,search);   // KIDS_FIRE_NOGEAR=1: a child that bought nothing
 try{const r=await runBot(rt,{level:stage,seed,persona:'patient',search,kid,equipment});
  return {win:r.outcome==='win',seconds:r.streetSeconds+r.interiorSeconds,failAt:r.outcome==='win'?null:r.streetSeconds,errors:Math.max(0,r.requiredRescues-r.streetRescues),hazards:0,note:r.outcome+(r.reason?':'+r.reason:'')+' gear'+Object.keys(equipment).length};}
 catch(e){return {win:false,seconds:240,failAt:240,errors:1,note:'stuck:'+String(e.message).slice(0,40)};}
}};

// ---- Racing (a league: the "stage" is the season, one race of its calendar per seed, stock car) -----------------------------------------
import {createRacing} from '../minigames/racing-physics.mjs';
import {createLeague,raceSetup,SEASONS} from '../minigames/racing-league.mjs';
const wrapA=a=>Math.atan2(Math.sin(a),Math.cos(a)),clampV=(v,a,b)=>Math.max(a,Math.min(b,v));
GAMES.racing={stages:SEASONS.map(s=>s.id),play({stage,seed,profile:p,kids}){
 const L=createLeague();L.season=stage;L.race=(seed*5)%12;const setup=raceSetup(L,{kids:!!kids}),r=seededRandom(seed*611+5);
 const model=createRacing({stage:setup.stage,seed,config:{countdown:0,equipment:setup.equipment,drivers:setup.drivers,extraRivals:setup.extraRivals??5,stage:setup.stageOverride}}),tr=model.track,pl=model.state.player,q=[];
 // The thumb follows the road late (about half the reaction: a driver looks ahead) and wanders; a seven-year-old never brakes or boosts.
 const lag=Math.round(p.reaction*.45*60),brakes=p.age>=9,nitro=p.age>=9;let wob=0,wobTo=0,nextWob=0,walls0=0,failAt=null;
 for(let n=0;n<(model.stage.timeLimit+2)*60&&model.state.phase!=='finished';n++){
  const t=n/60;if(t>=nextWob){nextWob=t+.5+r();wobTo=(r()*2-1)*.3*p.noise;}wob+=(wobTo-wob)*.05;
  const pr=tr.project(pl.x,pl.z,pl.s),tg=tr.sample(pr.s+10+pl.speed*.5),err=wrapA(Math.atan2(tg.x-pl.x,tg.z-pl.z)-pl.heading);
  q.push(clampV(err*1.7+wob,-1,1));const steer=q.length>lag?q.shift():0,curv=Math.abs(wrapA(tr.sample(pr.s+26).heading-tr.sample(pr.s+6).heading));
  model.step(1/60,{steer,throttle:1,autoAccelerate:true,brake:brakes&&curv>.62-.12*(1-p.noise)&&pl.speed>24,drift:false,nitro:nitro&&pl.nitro>70&&Math.abs(err)<.08&&r()>p.miss});
  if(failAt===null&&pl.wallHits>walls0)failAt=t;
 }
 const cars=[...model.state.cars].filter(c=>c.scoring!==false).sort((a,b)=>a.rank-b.rank),place=cars.indexOf(pl)+1,gate=SEASONS[stage]?.minRank||10,time=model.state.time,walls=pl.wallHits,finished=pl.finished;model.dispose();
 return {win:finished&&place<=gate,seconds:+time.toFixed(1),failAt,errors:walls,hazards:0,note:`place ${place}/${cars.length}${finished?'':' cut'}`};
}};

// ---- Ski (the three-lane runner; three stages, a win = the first distance goal) ------------------------------------------------------
import {createAlpineRunner} from '../minigames/alpine-runner-engine.mjs';
import {alpineRunnerGoals} from '../minigames/alpine-runner-rules.mjs';
GAMES.ski={stages:[1,2,3],play({stage,seed,profile:p,search}){
 globalThis.location={search};let run;try{run=createAlpineRunner({seed:'kid'+seed,difficulty:stage,theme:'pine'});}finally{delete globalThis.location;}
 const goal=alpineRunnerGoals(stage)[0],r=seededRandom(seed*271+9),dt=1/60;
 const plans=new Map();let hazards=0,busyUntil=0,t=0;const counted=new Set();
 for(let f=0;f<60*240;f++){
  const s=run.snapshot();if(s.status!=='running')break;t=s.elapsed;
  // The child reads the nearest row of obstacles once it is about a second and a half away, and answers after its reaction time.
  const ahead=s.nextEvents.filter(e=>e.startDistance!==undefined&&e.endDistance>s.distance).sort((a,b)=>a.startDistance-b.startDistance);
  for(const e of ahead)if(!counted.has(e.id)){counted.add(e.id);}
  const first=ahead[0];
  if(first){const row=ahead.filter(e=>e.startDistance<first.startDistance+4),key=first.id,gap=first.startDistance-s.distance,see=s.speed*(1.5-.3*p.noise);
   if(!plans.has(key)&&gap<see)plans.set(key,{at:t+p.reaction*(.8+.4*r()),done:false,wrong:r()<.1*p.noise});
   // The row behind it is on the screen too: the child has already read it when its turn comes.
   const next=ahead.find(e=>e.startDistance>=first.startDistance+4);if(next&&!plans.has(next.id)&&next.startDistance-s.distance<see)plans.set(next.id,{at:t+p.reaction*(.8+.4*r()),done:false,wrong:r()<.1*p.noise});
   const plan=plans.get(key);
   if(plan&&!plan.done&&t>=plan.at&&t>=busyUntil){
    const mine=row.find(e=>e.lane===s.lane),act=a=>{busyUntil=t+.22;if(r()>p.miss)run.command(a);else plan.at=t+.25;};
    if(!mine)plan.done=true;
    else if(mine.kind==='block'||plan.wrong&&!plan.tried){plan.tried=true;const free=[0,1,2].filter(l=>!row.some(e=>e.lane===l)).sort((a,b)=>Math.abs(a-s.lane)-Math.abs(b-s.lane))[0];
     const to=free??[0,1,2].filter(l=>row.find(e=>e.lane===l)?.kind!=='block').sort((a,b)=>Math.abs(a-s.lane)-Math.abs(b-s.lane))[0]??s.lane;if(to!==s.lane)act(to<s.lane?'left':'right');else plan.wrong=false;}
    else{const lead=s.speed*(.3+.12*p.noise*(r()*2-1));if(gap<=Math.max(2,lead+1.5)){act(mine.kind);plan.done=true;}}
   }}
  run.step(dt);
 }
 const s=run.snapshot();hazards=counted.size;
 return {win:s.distance>=goal,seconds:+s.elapsed.toFixed(1),failAt:s.status==='crashed'?s.elapsed:null,errors:s.status==='crashed'?1:0,hazards,note:Math.round(s.distance)+'m of '+goal};
}};

// ---- Catch the criminal (ten stages: a chase, then the net) --------------------------------------------------------------------------
import {playKid,KID,KID_BLIND} from './catch-sim7.mjs';
GAMES.catch={stages:[1,2,3,4,5,6,7,8,9,10],play({config,stage,seed,profile:p}){
 const kid={...(p.age<=7?KID_BLIND:KID),sigma:[4+7*p.noise,7+8*p.noise],rt:[p.reaction*.75,p.reaction*1.25],think:[.25+.3*p.noise,.6+.5*p.noise],hazardMiss:.1+.2*p.noise};
 const {chase,thr}=playKid(stage,seed,'v8',config.minigames.catchCriminal,kid);
 return {win:!!thr.won,seconds:+(chase.seconds+thr.throws*4).toFixed(1),failAt:null,errors:(chase.kid.shots-chase.kid.hits)+(thr.throws-thr.hits),hazards:chase.nearMisses||0,note:`stop ${chase.byTyres?1:0} throws ${thr.hits}/${thr.throws}`};
}};

// ---- Basketball (a full quick game against the stage's rival; a win = more points) ---------------------------------------------------
import {simulate as hoopsGame} from './hoops-v250-sim.mjs';
GAMES.hoops={stages:[1,3,5,10,15,20,30],play({config,stage,seed,profile:p}){
 const r=seededRandom(seed*433+7),move=lagged(p.reaction*.4,1/60,{x:0,z:0});
 // The stick answers late, a press is lost now and then, and the release of the shot is off by the child's timing error.
 const layer=inp=>{const out={...inp,move:move(inp.move)};for(const k of ['shootDown','passPress','passTo'])if(out[k]&&r()<p.miss){if(k==='passTo')out.passTo=null;else out[k]=false;}return out;};
 const g=hoopsGame({games:1,seedBase:25000+seed*101,stage,base:config.minigames.streetSlam,timingSd:.05+.07*p.noise,layer});
 return {win:g.margins[0]>0,seconds:360,failAt:null,errors:g.stealsPerGame[1],hazards:0,note:`${g.avgScore[0]}-${g.avgScore[1]}`};
}};

// ---- Soccer (a full 11 v 11 match as the session builds it, the gameplay tools' child proxy with the profile's input latency) ---------
import {playMatch} from './soccer-gameplay-metrics.mjs';
import {leagueMatch} from '../minigames/soccer-campaign.mjs';
GAMES.soccer={stages:[1,3,5,6,8,10,11,13,15],play({config,stage,seed,profile:p,kids}){
 // The league ladder (15 matches): the match's tuning stage and the league's difficulty, as the session builds it (the ladder's keeper value is not passed here).
 const lm=leagueMatch(config.minigames.soccer,stage),m=playMatch({config:config.minigames.soccer,seed:1000+seed,stage:Math.round(lm.tuning),difficulty:lm.difficulty||'normal',latency:Math.round(p.reaction*30),bot:'human',profile:'child',pitch:'v23',control:'v23',airVersion:'v23',full:'442',v241:'all',v249:'all',v250:'all'});
 const a=m.team[0].goals,b=m.team[1].goals;
 return {win:a>b,seconds:m.seconds||240,failAt:null,errors:m.team[1].tackles||0,hazards:m.team[1].shots||0,note:`${a}-${b}`};
}};

// ---- Tennis (difficulty "easy"; the racket ranks a child can afford by that stage: 1, 2 from stage 2, 3 from 4, 4 from 7, 5 from 11; a win = the match) ---------------------------------------------------------------------
import {createTennis} from '../minigames/tennis.mjs';
GAMES.tennis={stages:[1,3,5,10,15,20,25,30],play({config,stage,seed,profile:p}){
 const c=config.minigames.tennis,rank=stage<2?1:stage<4?2:stage<7?3:stage<11?4:5,m=createTennis({config:c,stage,seed:seed*7+3,difficulty:'easy',ranks:{speed:rank,hit:rank,serve:rank},phoneFixE:true,stopDead:true,playOut:true}),s=m.getState(),r=seededRandom(seed*191+17),dt=1/60;
 let serveAt=1,tossAt=null,shotKey=null,plan=null,nextAim=0,aimAt=null,lost=0,points=0,lastPoint=0,failAt=null;
 for(let f=0;f<60*900&&s.phase!=='complete';f++){
  const t=f*dt,input={};
  if(s.pointNumber!==lastPoint){lastPoint=s.pointNumber;points++;if(s.event?.winner===1||s.lastPointWinner===1){lost++;if(failAt===null)failAt=t;}}
  if(s.server===0&&s.phase==='serve'){if(tossAt!==null){tossAt=null;serveAt=t+.8+r();}if(t>=serveAt){input.serve=true;serveAt=t+.4;}}
  else if(s.server===0&&s.phase==='toss'){
   // The second tap: the child aims for the middle of the meter and is early or late by its timing error.
   if(tossAt===null)tossAt={err:(r()+r()-1)*(.06+.16*p.noise),done:0};
   const half=c.serve.tossSeconds/2,phase=s.phaseTime%c.serve.tossSeconds,want=half+tossAt.err;
   if(Math.abs(phase-want)<dt&&t>=tossAt.done){if(r()>p.miss){input.serve=true;}tossAt.done=t+.3;}
  }else if(s.phase==='rally'&&s.contact?.side===0&&s.ball.lastHitter===1){
   const key=s.contact.at;if(key!==shotKey){shotKey=key;plan={see:t+p.reaction*(.8+.4*r()),off:[(r()*2-1)*.7*p.noise,(r()*2-1)*.5*p.noise],press:r()>p.miss*.5};aimAt=null;}
   if(t>=plan.see){
    if(t>=nextAim||!aimAt){nextAim=t+p.reaction*.5;aimAt=[s.contact.x+plan.off[0],s.contact.z+plan.off[1]];}
    const me=s.players[0],dx=aimAt[0]-me.x,dz=aimAt[1]-me.z,d=Math.hypot(dx,dz);if(d>.3){input.move=dx/d;input.moveZ=dz/d;}
    if(plan.press)input.prepare=true;   // held: the stroke goes off when the ball arrives (v13)
   }
  }
  m.update(dt,input);
 }
 const res=s.result||m.result;
 return {win:!!res?.won,seconds:+s.elapsed.toFixed(1),failAt,errors:lost,hazards:points,note:res?`${res.gamesFor}-${res.gamesAgainst}`:'timeout '+s.phase};
}};
// ---- Boars / farm defence (the embedded campaign, 40 stages; a headless model of game.js, tools/boar-kid-model.mjs) -------------------
import {playBoarStage,boarGear} from './boar-kid-model.mjs';
GAMES.boar={stages:[1,2,3,5,8,10,13,15,18,20,23,25,28,30,33,35,38,40],play({stage,seed,profile:p,kids}){
 // KIDS_BOAR_NOGEAR=1: a child that bought nothing in the shop
 const r=playBoarStage({stage,seed,profile:p,gear:boarGear(stage,{buy:!process.env.KIDS_BOAR_NOGEAR}),kids:!!kids});
 return {win:r.win,seconds:r.seconds,failAt:r.failAt,errors:r.taken,hazards:r.spawned,note:r.note+' hp'+r.hpLeft};
}};
//@@NEXT
