/** Boars ("farm defence", 29/11/2026): a headless model of one campaign stage for the kids level measurement (tools/kids-level-sim.mjs).
 * The battle loop of the real game lives in boar-island/game.js together with Three.js and the DOM, so it cannot run here. This module
 * keeps the game's own data (levels.mjs levelPlan / levelEnemyStats, chain.mjs stats / weaponStats / sustainedDps / computeDamage / waveBonus)
 * and re-states the rules of game.js updateBattle / updateEnemy / hurtPlayer in plain numbers (BOAR_RULES below; the test
 * tests/island-kids-level.test.mjs checks every one of them against the text of game.js, so a change there fails the test).
 * Simplified on purpose (the report says so): positions are the lane (x) and the depth (z) only, a hit is a probability (the child aim model
 * tests/boar-kid-bot.mjs + boar-aim-model.mjs measured 41-45% of machine-gun shots on a boar for 8-12 deg aim noise), the eyes are a
 * share of the hits, the child uses the machine-gun family only and buys with a clean winner's coins. Pure: no DOM, no Three.js. */
import {levelPlan,levelEnemyStats,LEVELS} from '../minigames/boar-island/levels.mjs';
import {stats,weaponStats,sustainedDps,computeDamage,waveBonus,isBoss,freshSave,weaponCost,buyWeapon,upgradeCost,buyUpgrade,UPGRADE_DEFS} from '../minigames/boar-island/chain.mjs';
import {seededRandom} from '../minigames/context.mjs';

/** The rules of game.js the model re-states (seconds, metres, hit points). */
export const BOAR_RULES=Object.freeze({
 spawnZ:[-104,-84],bossZ:-115,
 stopZ:{mortar:[-36,-28],drone:[-16,-8],king:[-6,-6],shark:[-34,-24],manta:[-46,-36],crab:[-2.5,.5],turtle:[-9,-9],leviathan:[-62,-62],hive:[-58,-58],raft:[-17,-17],ground:[-.5,1.5]},
 firstAttack:1.2,melee:[2,2.6],kingMelee:1.6,turtleMelee:2.4,
 mortarEvery:[3.8,4.8],droneEvery:[2.2,3],crabEvery:[4.6,5.6],firstFire:[2,4],kingShell:[5,6.5],kingShellDamage:10,
 hiveBomb:[2.6,3.4],hiveSpawn:[5,3.2],hiveDrones:[2,3],turtleShell:[4.4,5.8],turtleShellShare:.4,turretShare:.08,
 sharkSurface:2.3,sharkDive:3.4,sharkTorpedoAt:1.3,mantaMark:1,mantaDive:26,
 levRise:1.4,levSurface:[7.6,6.8],levDive:1.6,levCruise:[4.6,3],
 frozen:.4,shellFrozen:.45,lastStand:.3,rocketShare:.38,rocketMissiles:6,furyTime:7,furyKill:8,furyHit:1.2,
 raftRunners:2,rageRunners:3,clearDelay:1.2,timeout:600,
});
const U=(r,[a,b])=>a+(b-a)*r();
/** Shell flight time as launchShell computes it (from the enemy to the wall, about z 14). */
const flight=(type,dist)=>type==='torpedo'?dist/15:type==='bomb'?2.2+dist/90:2.6+dist/80;

/** The child at the guns: how long it takes to get the crosshair onto a new robot (after its reaction), the share of the shots that hit,
 * the share of the hits on the glowing eyes, how often it notices a shell in the air or a manta that is marking, how often it turns to the
 * boss when it picks a new target (the banner tells it to), and lost button taps. */
export function boarChild(p){
 return {reaction:p.reaction,aim:[.7+1.3*p.noise,1.1+1.9*p.noise],hit:.43+.06*(1-p.noise),eyes:.12+.12*(1-p.noise),
  shell:.55-.35*p.noise,manta:.75-.35*p.noise,boss:.5,idle:.06*(1+p.noise),miss:p.miss,ability:1+2*p.noise};
}

/** What the child owns on reaching `stage`: a clean winner's coins (every robot of every earlier stage plus the stage bonus) spent after each
 * stage on the cheapest of the machine-gun family, the wall, the turret and the cooling. */
const gearCache=new Map();
export function boarGear(stage,{buy=true}={}){
 const key=stage+':'+buy;if(gearCache.has(key))return structuredClone(gearCache.get(key));
 const save=freshSave();let gun='mg';
 for(let s=1;s<stage&&buy;s++){
  for(const e of expandPlan(s))save.coins+=levelEnemyStats(e.kind,s).reward;save.coins+=waveBonus(s);
  for(let guard=0;guard<60;guard++){
   if(save.weapons[gun]>=10){const next={mg:'mg2',mg2:'mg3'}[gun];if(next&&!save.weapons[next])gun=next;}
   const offers=[['w',gun,weaponCost(save,gun)],...['armor','turret','cooling'].filter(k=>save.upgrades[k]<UPGRADE_DEFS[k].max).map(k=>['u',k,upgradeCost(save,k)])].filter(o=>Number.isFinite(o[2])&&o[2]<=save.coins).sort((a,b)=>a[2]-b[2]);
   if(!offers.length)break;const [t,k]=offers[0];if(t==='w')buyWeapon(save,k);else buyUpgrade(save,k);}
 }
 const best=['mg3','mg2','mg'].find(k=>save.weapons[k]>0);const out={save,gun:best};gearCache.set(key,out);return structuredClone(out);
}
/** The plan plus the robots that come out of rafts (two runners each); the coins of a stage. */
function expandPlan(stage){const p=levelPlan(stage),out=[...p];for(const e of p)if(e.kind==='raft')for(let i=0;i<BOAR_RULES.raftRunners;i++)out.push({kind:'runner'});return out;}

/** One stage, one child. Returns {win, seconds, failAt, hpLeft, hits taken, enemies, note}. `kids` = the kids level as the frame applies it;
 * `statsOf(kind, stage)` defaults to the game's levelEnemyStats. */
export function playBoarStage({stage,seed=1,profile,gear=boarGear(stage),kids=false,statsOf=(k,s)=>levelEnemyStats(k,s,{kids}),dt=1/20}){
 const R=BOAR_RULES,r=seededRandom(seed*977+31),kid=boarChild(profile),save=gear.save,st=stats(save),gun=gear.gun;
 const ws=weaponStats(save,gun),dps=sustainedDps(ws,st.cooling),burst=ws.damage*ws.pellets*ws.rate,maxHp=st.hp;
 const plan=levelPlan(stage);let hp=maxHp,t=0,next=0,enemies=[],shells=[],lastStand=false,failAt=null,taken=0;
 let target=null,busy=0,rocketCd=0,frostCd=0,frostT=0,fury=0,furyT=0,furyWant=null,turretT=[1,1.5],spawned=0,clear=-1;
 const hurt=d=>{hp-=d;taken++;if(failAt===null)failAt=t;if(hp<=0&&!lastStand){lastStand=true;hp=Math.round(maxHp*R.lastStand);frostT=Math.max(frostT,2.5);for(const e of enemies)e.attack=Math.max(e.attack,2.5);}};
 const spawn=(kind,at)=>{const s=statsOf(kind,stage),boss=isBoss(kind),sz=R.stopZ[kind]||R.stopZ.ground;
  const e={kind,hp:s.hp,maxHp:s.hp,speed:s.speed,damage:s.damage,armor:s.armor,reward:s.reward,boss,x:at?at.x:(r()*2-1)*24,z:at?at.z:boss?R.bossZ:U(r,R.spawnZ),stopZ:U(r,sz),
   state:'advance',st:0,attack:R.firstAttack,fire:U(r,R.firstFire),spawnT:3,turrets:kind==='turtle'?3:0,turretHp:s.hp*R.turretShare,rage:0};
  if(kind==='leviathan')e.state='approach';enemies.push(e);spawned++;return e;};
 const shell=(type,dmg,from)=>{const dist=Math.hypot(from.x,14-from.z),T=flight(type,dist);
  // a child sees the shell (or not) once; if it does and there is time, it turns, aims and shoots it down
  const seen=r()<kid.shell&&T>kid.reaction+.6;shells.push({t:0,T,dmg,kill:seen?kid.reaction+.4+r()*.6:Infinity});if(seen)busy=Math.max(busy,kid.reaction+.6);};
 const hittable=e=>!(e.kind==='shark'&&e.state==='dive')&&!(e.kind==='leviathan'&&!['rise','surface'].includes(e.state))&&e.state!=='retreat'&&e.hp>0;
 const damage=(e,amount,{crit=false,explosive=false}={})=>{if(e.hp<=0)return;
  if(e.turrets&&!explosive&&r()<.3){e.turretHp-=amount;if(e.turretHp<=0){e.turrets--;e.turretHp=e.maxHp*R.turretShare;e.hp-=e.maxHp*.05;if(!e.turrets)e.armor=.18;}}
  e.hp-=computeDamage(amount,{armor:e.armor,crit,explosive});if(e.hp<=0)fury=Math.min(100,fury+R.furyKill*(e.boss?3:1));};
 const step=()=>{
  while(next<plan.length&&t>=plan[next].time){const it=plan[next++];spawn(it.kind,it.lane?{x:it.lane[0]+(r()*2-1)*it.lane[2],z:isBoss(it.kind)?R.bossZ:it.kind==='shark'?U(r,R.spawnZ):it.lane[1]}:null);}
  const slow=frostT>0?R.frozen:1;
  for(const e of [...enemies]){if(e.hp<=0)continue;const sp=e.speed*slow*(e.rage>0?2.3:1);e.rage=Math.max(0,e.rage-dt);e.st+=dt*slow;const at=e.z>=e.stopZ-.05;
   if(e.state==='retreat'){if(e.st>2.6)e.hp=0;continue;}
   if(e.kind==='leviathan'){const rg=e.hp<e.maxHp*.5?1:0;
    if(e.state==='approach'){e.z=Math.min(e.stopZ,e.z+sp*dt);if(at){e.state='rise';e.st=0;}}
    else if(e.state==='rise'){if(e.st>R.levRise){e.state='surface';e.st=0;e.shots=0;e.spawned=false;}}
    else if(e.state==='surface'){const v=rg?4:3;if(e.shots<v&&e.st>1.1+e.shots*1.1){shell('torpedo',e.damage,e);e.shots++;}
     if(!e.spawned&&e.st>2.2){e.spawned=true;if(enemies.filter(x=>x.kind==='shark'&&x.hp>0).length<4)for(const s of [-1,1])spawn('shark',{x:e.x+s*10,z:e.z+9}).reward*=.5;if(rg)for(let i=0;i<2;i++)spawn('manta',{x:e.x,z:e.z});}
     if(e.st>R.levSurface[rg]){e.state='dive';e.st=0;}}
    else if(e.state==='dive'){if(e.st>R.levDive){e.state='cruise';e.st=0;}}
    else if(e.state==='cruise'&&e.st>R.levCruise[rg]){e.state='rise';e.st=0;}continue;}
   if(e.kind==='shark'){if(e.state==='advance'){e.z=Math.min(e.stopZ,e.z+sp*dt);if(at){e.state='surface';e.st=0;e.fired=false;}}
    else if(e.state==='surface'){if(e.st>R.sharkTorpedoAt&&!e.fired){e.fired=true;shell('torpedo',e.damage,e);}if(e.st>R.sharkSurface){e.state='dive';e.st=0;}}
    else if(e.state==='dive'&&e.st>R.sharkDive){e.state='surface';e.st=0;e.fired=false;}continue;}
   if(e.kind==='manta'){if(e.state==='advance'){e.z+=sp*dt;if(e.z>=e.stopZ){e.state='mark';e.st=0;}}
    else if(e.state==='mark'){if(e.st>R.mantaMark){e.state='dive';e.st=0;e.dist=Math.hypot(e.x,19-e.z,14);}}
    else{e.dist-=R.mantaDive*slow*dt;if(e.dist<2.6){hurt(e.damage);e.hp=0;e.gone=true;}}continue;}
   if(!at){e.z=Math.min(e.stopZ,e.z+sp*dt);continue;}
   if(e.kind==='raft'){for(let i=0;i<R.raftRunners;i++)spawn('runner',{x:e.x+(r()*2-1)*2,z:e.z+1.5});e.state='retreat';e.st=0;continue;}
   if(e.kind==='hive'){const rg=e.hp<e.maxHp*.5?1:0;e.spawnT-=dt;if(e.spawnT<=0){e.spawnT=R.hiveSpawn[rg];for(let i=0;i<R.hiveDrones[rg];i++){const d=spawn('drone',{x:e.x,z:e.z});d.reward*=.5;d.hp=d.maxHp=Math.round(d.maxHp*.7);}}
    e.fire-=dt;if(e.fire<=0){e.fire=U(r,R.hiveBomb);shell('bomb',e.damage,e);}continue;}
   if(e.kind==='mortar'||e.kind==='crab'){e.fire-=dt*slow;if(e.fire<=0){e.fire=U(r,e.kind==='mortar'?R.mortarEvery:R.crabEvery);shell(e.kind==='crab'?'siege':'shell',e.damage,e);}continue;}
   if(e.kind==='drone'){e.fire-=dt*slow;if(e.fire<=0){e.fire=U(r,R.droneEvery);hurt(e.damage);}continue;}
   if(e.kind==='turtle'){if(e.turrets){e.fire-=dt*slow*e.turrets/3;if(e.fire<=0){e.fire=U(r,R.turtleShell);shell('shell',Math.round(e.damage*R.turtleShellShare),e);}}
    if(!e.raged&&e.hp<e.maxHp*.5){e.raged=true;for(let i=0;i<R.rageRunners;i++)spawn('runner',{x:e.x,z:e.z+2});for(let i=0;i<5;i++)shell('siege',Math.round(e.damage*.35),e);}}
   if(e.kind==='king'){for(const th of [.66,.33])if(e.hp<e.maxHp*th&&!e['r'+th]){e['r'+th]=true;e.rage=2.6;for(let i=0;i<R.rageRunners;i++)spawn('runner',{x:e.x,z:e.z+1});}
    e.fire-=dt*slow;if(e.fire<=0){e.fire=U(r,R.kingShell);shell('shell',R.kingShellDamage,e);shell('shell',R.kingShellDamage,e);}}
   e.attack-=dt*slow;if(e.attack<=0){e.attack=e.kind==='king'?R.kingMelee:e.kind==='turtle'?R.turtleMelee:U(r,R.melee);hurt(e.damage);}
  }
  for(const s of [...shells]){s.t+=dt*(frostT>0?R.shellFrozen:1);if(s.t>=s.kill){shells.splice(shells.indexOf(s),1);continue;}if(s.t>=s.T){shells.splice(shells.indexOf(s),1);hurt(s.dmg);}}
  enemies=enemies.filter(e=>e.hp>0);
  // turrets: the front robot, turretDamage every turretGap
  for(let i=0;i<2;i++){if(save.upgrades.turret<(i?3:1))continue;turretT[i]-=dt;const f=enemies.filter(hittable).sort((a,b)=>b.z-a.z)[0];if(f&&turretT[i]<=0){turretT[i]=st.turretGap*(i?1.4:1);damage(f,st.turretDamage);}}
  // the child: picks the front robot (a marking manta if it sees it), reacts, aims, holds fire
  busy-=dt;if(target&&(target.hp<=0||!enemies.includes(target)))target=null;
  const live=enemies.filter(hittable);
  const manta=live.find(e=>e.kind==='manta'&&e.state!=='advance'&&e.noticed!==false&&(e.noticed??=r()<kid.manta));
  if(manta&&target!==manta){target=manta;busy=Math.max(busy,kid.reaction*.8);}
  if(!target&&live.length){const big=live.find(e=>e.boss);target=big&&r()<kid.boss?big:live.sort((a,b)=>b.z-a.z)[0];busy=Math.max(busy,kid.reaction*(.8+.4*r())+U(r,kid.aim)*(target.z<-60?1.2:target.z>-20?.7:1));}
  if(target&&!hittable(target))target=null;
  if(target&&busy<=0&&r()>kid.idle*dt*4){const fury1=furyT>0,rate=fury1?burst*1.5*2:dps;const hits=rate*dt*kid.hit;const eyes=r()<kid.eyes;damage(target,hits,{crit:eyes});fury=Math.min(100,fury+R.furyHit*ws.rate*kid.hit*dt*(fury1?0:1));}
  // abilities: rockets at four or more robots, frost at three close ones, fury when full (taps can be lost)
  rocketCd-=dt;frostCd-=dt;frostT-=dt;furyT-=dt;
  if(rocketCd<=0&&live.length>=4&&target){rocketCd=r()<kid.miss?kid.ability:st.rocketCd;if(rocketCd===st.rocketCd){const R2=st.radius*.6;for(let m=0;m<R.rocketMissiles;m++)for(const e of live){const d=Math.hypot(e.x-target.x,e.z-target.z)*(.6+.8*r());if(d<R2)damage(e,st.rocket*R.rocketShare*(1-.4*d/R2),{explosive:true});}}}
  if(frostCd<=0&&live.filter(e=>e.z>-25).length>=3){frostCd=r()<kid.miss?kid.ability:st.frostCd;if(frostCd===st.frostCd)frostT=st.frostTime;}
  if(fury>=100&&furyT<=0){if(furyWant===null)furyWant=t+kid.reaction+kid.ability;if(t>=furyWant){furyWant=null;if(r()>kid.miss){fury=0;furyT=R.furyTime;}}}
  enemies=enemies.filter(e=>e.hp>0);
 };
 for(;t<R.timeout;t+=dt){step();if(hp<=0)return {win:false,seconds:+t.toFixed(1),failAt,hpLeft:0,taken,spawned,note:'wall down'};
  if(next===plan.length&&!enemies.length&&!shells.length){if(clear<0)clear=R.clearDelay;clear-=dt;if(clear<=0)return {win:true,seconds:+t.toFixed(1),failAt,hpLeft:+(hp/maxHp).toFixed(2),taken,spawned,note:`${gun} ${save.weapons[gun]} wall ${save.upgrades.armor} turret ${save.upgrades.turret}`};}}
 return {win:false,seconds:R.timeout,failAt,hpLeft:+(hp/maxHp).toFixed(2),taken,spawned,note:'timeout'};
}
export const BOAR_STAGES=LEVELS.map(l=>l.id);
