import {soccerProfile,soccerEngineOptions,hoopsEngineOptions} from '../profiles.mjs';
/** Read-only engine recorder. No fixture placement, debug mutation or edited config. */
import {readFile,writeFile} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {createHoopsEngine,NO_INPUT} from '../../../minigames/hoops-engine.mjs';
import {initialHoops,matchTeams} from '../../../minigames/hoops-franchise.mjs';
import {createSoccer} from '../../../minigames/soccer.mjs';
import {encodeGames} from '../recordings.mjs';
const base='54a94b1c17751b88581f8c91a0cc8697e1498e49';
const config=JSON.parse(await readFile(new URL('../../../data/config.json',import.meta.url)));
const output=new URL('../verification/',import.meta.url),games=[];
const hz=5,dt=1/60;
for(const sport of ['hoops','soccer'])for(let match=0;match<50;match++){
 const seed=4242+match*7919,stage=1+match%30,c=sport==='hoops'?config.minigames.streetSlam:soccerProfile(config.minigames.soccer);
 const setup=sport==='hoops'?matchTeams(c,initialHoops(c),{stage}):null;
 const e=sport==='hoops'?createHoopsEngine({config:c,seed,teams:setup.teams,profile:'quick',difficulty:'normal',autopilot:true,...hoopsEngineOptions()}):createSoccer({config:c,seed,stage,difficulty:'normal',...soccerEngineOptions});
 if(sport==='hoops')e.setAutoSub(true);
 const game={sport,seed,stage,hz,frames:[],events:[],result:null,pitch:sport==='soccer'?c.pitch:c.court},ids=new Map();let tick=0,charge=0;
 while(!(sport==='hoops'?e.result:e.result)&&tick<60*1200){
  if(sport==='hoops')e.step(NO_INPUT);
  else {
   const s=e.getState(),p=s.players[s.controlled],b=s.ball,owns=b.owner===p.id,shooting=owns&&p.x*s.attackDir>c.pitch.length/2-9;
   charge=shooting?charge+1:0;
   // Deterministic public inputs for the human-controlled team. Rival uses engine AI.
   e.update(dt,{moveX:owns?s.attackDir:b.x-p.x,moveZ:owns?-p.z*.15:b.z-p.z,
    sprintHeld:owns&&tick%360<120,passPressed:owns&&!shooting&&tick%234===0,
    kickHeld:shooting&&charge%54<36,switchPlayer:!owns&&tick%90===0});
  }
  tick++;
  const events=e.drainEvents();for(const ev of events)if(['score','goal','shotStart','block','fall','perfectLanding','final','fulltime','halftime','contact'].includes(ev.type))game.events.push({tick,...ev});
  if(tick%12===0){
   const s=sport==='hoops'?e.snapshot():e.getState(),all=sport==='hoops'?s.players:s.players;
   const players=all.map(p=>{if(!ids.has(p.id))ids.set(p.id,ids.size);return {id:p.id,x:p.x,y:p.y||0,z:p.z,vx:p.vx||0,vz:p.vz||0,team:p.team,hands:!!p.hands,maxSpeed:p.maxSpeed||6,hasBall:sport==='hoops'?p.hasBall:s.ball.owner===p.id};});
   const controlled=sport==='hoops'?s.controlled:s.players[s.controlled].id;
   const velocity=sport==='hoops'?e.debug.state.ball:s.ball; // read only; snapshots omit these fields
   game.frames.push({time:tick*dt,phase:s.phase,attack:sport==='hoops'?(s.dir[s.possession]||1):s.attackDir,
    dir:sport==='hoops'?s.dir:[s.attackDir,-s.attackDir],possession:s.possession??s.ball.lastTeam??0,controlled,
    restart:s.restart?{type:s.restart.type}:null,ball:{x:s.ball.x,y:s.ball.y,z:s.ball.z,vx:velocity.vx,vy:velocity.vy,vz:velocity.vz,owner:s.ball.owner,state:s.ball.state,flight:s.ball.flight||null},players});
  }
 }
 game.result=structuredClone(e.result);game.ticks=tick;game.ids=[...ids.keys()];
 if(!game.result)throw Error(`Incomplete ${sport} seed ${seed}`);
 if(sport==='hoops')e.dispose();games.push(game);
 console.log(`${sport} ${match+1}/50 seed=${seed} seconds=${(tick/60).toFixed(1)} frames=${game.frames.length}`);
}
const {index,bytes}=encodeGames(games);index.base=base;index.engineHz=60;index.recordHz=hz;index.quantizationMetres=.01;
const gzip=gzipSync(bytes,{level:9});index.sha256=createHash('sha256').update(gzip).digest('hex');index.compressedBytes=gzip.length;
await writeFile(new URL('recordings.bin.gz',output),gzip);await writeFile(new URL('recordings.json.gz',output),gzipSync(Buffer.from(JSON.stringify(index)),{level:9}));
console.log(JSON.stringify({games:games.length,bytes:gzip.length,frames:index.games.reduce((n,g)=>n+g.count,0)}));
