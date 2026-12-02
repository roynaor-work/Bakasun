import {soccerProfile,soccerEngineOptions,hoopsEngineOptions} from '../profiles.mjs';
/** Independent 60 Hz sensitivity check on six complete matches, no quantization/interpolation. */
import {readFile,writeFile} from 'node:fs/promises';import {gunzipSync} from 'node:zlib';
import {createHoopsEngine,NO_INPUT} from '../../../minigames/hoops-engine.mjs';
import {initialHoops,matchTeams} from '../../../minigames/hoops-franchise.mjs';import {createSoccer} from '../../../minigames/soccer.mjs';
import {createExistingCamera} from '../existing-camera.mjs';import {createCameraDirector} from '../director.mjs';import {createMetrics} from '../metrics.mjs';import {decodeGame} from '../recordings.mjs';
const root=new URL('../verification/',import.meta.url),full=JSON.parse(await readFile(new URL('../../../data/config.json',import.meta.url))),feel=JSON.parse(await readFile(new URL('../../../design/feel/hoops.json',import.meta.url)));
const index=JSON.parse(gunzipSync(await readFile(new URL('recordings.json.gz',root)))),bytes=gunzipSync(await readFile(new URL('recordings.bin.gz',root))),results=[];
for(const sport of ['hoops','soccer'])for(const match of [0,24,49]){
 const i=(sport==='hoops'?0:50)+match,recorded=decodeGame(index,bytes,i),{seed,stage}=recorded,c=sport==='hoops'?full.minigames.streetSlam:soccerProfile(full.minigames.soccer);
 const setup=sport==='hoops'?matchTeams(c,initialHoops(c),{stage}):null,e=sport==='hoops'?createHoopsEngine({config:c,seed,teams:setup.teams,profile:'quick',difficulty:'normal',autopilot:true,...hoopsEngineOptions()}):createSoccer({config:c,seed,stage,difficulty:'normal',...soccerEngineOptions});
 if(sport==='hoops')e.setAutoSub(true);
 const runs=[['landscape',844/390],['portrait',390/844]].map(([layout,aspect])=>({layout,old:createExistingCamera(sport,c,aspect,feel),director:createCameraDirector({sport,aspect}),before:createMetrics(),after:createMetrics()}));let tick=0,charge=0,maxError=0,compared=0,activeMismatches=0;
 while(!e.result&&tick<72000){
  if(sport==='hoops')e.step(NO_INPUT);else{const s=e.getState(),p=s.players[s.controlled],b=s.ball,owns=b.owner===p.id,shooting=owns&&p.x*s.attackDir>c.pitch.length/2-9;charge=shooting?charge+1:0;e.update(1/60,{moveX:owns?s.attackDir:b.x-p.x,moveZ:owns?-p.z*.15:b.z-p.z,sprintHeld:owns&&tick%360<120,passPressed:owns&&!shooting&&tick%234===0,kickHeld:shooting&&charge%54<36,switchPlayer:!owns&&tick%90===0});}
  tick++;const s=sport==='hoops'?e.snapshot():e.getState(),events=e.drainEvents(),players=s.players.map(p=>({...p,y:p.y||0,hasBall:sport==='hoops'?p.hasBall:s.ball.owner===p.id,controlled:sport==='hoops'?p.id===s.controlled:p.id===s.players[s.controlled].id}));
  const attack=sport==='hoops'?(s.dir[s.possession]||1):s.attackDir,active=players.find(p=>p.controlled)||players[0],velocity=sport==='hoops'?e.debug.state.ball:s.ball;
  const frame={sport,time:tick/60,phase:s.phase,players,active,controlled:active.id,possession:s.possession??s.ball.lastTeam??0,dir:sport==='hoops'?s.dir:[attack,-attack],attack,restart:s.restart,ball:{...s.ball,vx:velocity.vx,vy:velocity.vy,vz:velocity.vz},goal:{x:attack*(sport==='hoops'?12.75:c.pitch.length/2),y:1,z:0},dead:sport==='hoops'?s.phase!=='live':s.phase!=='playing'};
  for(const r of runs){r.before.sample(r.old.update(frame,1/60,events),frame);r.after.sample(r.director.update(frame),frame);}
  if(tick%12===0){const f=recorded.frames[tick/12-1];if(!f)throw Error('Missing recorded sample');if(f.active.id!==active.id)activeMismatches++;for(const [a,b] of [[frame.ball,f.ball],...players.map(p=>[p,f.players.find(q=>q.id===p.id)])]){if(!b)throw Error('Recorded identity');for(const k of ['x','y','z'])maxError=Math.max(maxError,Math.abs((a[k]||0)-(b[k]||0)));}compared++;}
 }
 if(tick!==recorded.ticks||!e.result||activeMismatches||maxError>.005001)throw Error('Recorder verification failed');
 for(const r of runs)results.push({sport,seed,stage,layout:r.layout,ticks:tick,comparedRecordedFrames:compared,maxPositionErrorMetres:maxError,activeMismatches,before:r.before.result(),after:r.after.result()});if(sport==='hoops')e.dispose();console.log(sport,seed,'60Hz complete');
}
await writeFile(new URL('engine-60hz.json',root),JSON.stringify({base:index.base,scope:'Three complete matches per sport, first/middle/last seeds, original engine states at 60 Hz. This is a sensitivity cross-check, separate from the 100 recorded matches.',results},null,2)+'\n');
