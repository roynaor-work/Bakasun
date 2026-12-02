import {soccerProfile} from '../profiles.mjs';
import {readFile,writeFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {decodeGame,frameAt} from '../recordings.mjs';
import {createCameraDirector} from '../director.mjs';
import {createExistingCamera} from '../existing-camera.mjs';
import {createDirectorReplay} from '../replay.mjs';
import {createMetrics} from '../metrics.mjs';
const root=new URL('../',import.meta.url),json=async p=>JSON.parse(await readFile(new URL(p,root)));
const index=JSON.parse(gunzipSync(await readFile(new URL('verification/recordings.json.gz',root)))),compressed=await readFile(new URL('verification/recordings.bin.gz',root));
if(createHash('sha256').update(compressed).digest('hex')!==index.sha256)throw Error('Recording checksum');
const bytes=gunzipSync(compressed),full=JSON.parse(await readFile(new URL('../../../data/config.json',import.meta.url))),feel=JSON.parse(await readFile(new URL('../../../design/feel/hoops.json',import.meta.url)));
const groups=[],perGame=[],replays=[];
for(const sport of ['hoops','soccer'])for(const [layout,aspect] of [['landscape',844/390],['portrait',390/844]]){
 const c=sport==='hoops'?full.minigames.streetSlam:soccerProfile(full.minigames.soccer),group={sport,layout,aspect,before:createMetrics(),after:createMetrics(),games:0,scoreEvents:0};
 // An accumulator resets derivatives between matches without dropping any match's samples.
 const rows=[];
 for(let gi=0;gi<index.games.length;gi++){
  if(index.games[gi].sport!==sport)continue;
  const game=decodeGame(index,bytes,gi),director=createCameraDirector({sport,aspect}),existing=createExistingCamera(sport,c,aspect,feel),before=createMetrics(),after=createMetrics();
  let ei=0,scoreEvents=0,angleRequests=0;
  for(let tick=12;tick<=game.ticks;tick++){
   const frame=frameAt(game,tick/60),events=[];
   while(ei<game.events.length&&game.events[ei].tick<=tick)events.push(game.events[ei++]);
   scoreEvents+=events.filter(e=>e.type==='score'||e.type==='goal').length;angleRequests+=events.filter(e=>e.type==='score'&&e.shotType!=='ft'&&layout==='landscape').length;
   before.sample(existing.update(frame,1/60,events),frame);after.sample(director.update(frame,1/60),frame);
  }
  rows.push({seed:game.seed,before:before.result(),after:after.result(),scoreEvents,angleRequests});
  // Replay separately: host holds the dead score frame; do not mix a changed timeline into live A/B.
  const score=game.events.find(e=>['score','goal'].includes(e.type)&&e.tick/60>3);
  if(score&&replays.filter(r=>r.sport===sport&&r.layout===layout).length<5){
   const replay=createDirectorReplay({aspect}),live=game.frames.find(f=>f.time>=score.tick/60&&f.time<score.tick/60+1&&f.dead);if(!live)continue;
   const d=createCameraDirector({sport,aspect});let cam;
   for(let t=Math.max(1/game.hz,live.time-3);t<=live.time;t+=1/60){const f=frameAt(game,t);replay.record(f);cam=d.update(f);}
   cam=d.update(live);const frozen=JSON.stringify(live),started=replay.start(live,cam,{kind:sport==='hoops'?'score':'goal',id:`${game.seed}:${score.tick}`,playerId:score.playerId??score.player}),m=createMetrics(),angles=new Set();let count=0;
   while(replay.active&&count<200){const out=replay.update(1/60,live,cam);m.sample(out.camera,out.frame);angles.add(out.angle);count++;}
   if(!started||count<167||count>169||!angles.has('A')||!angles.has('B')||JSON.stringify(live)!==frozen)throw Error('Replay contract');
   replays.push({sport,layout,seed:game.seed,seconds:count/60,angles:[...angles],...m.result()});
  }
  console.log(`${sport} ${layout} ${rows.length}/50`);
 }
 // Frame-weighted RMS; global maxima; p95 is conservatively max of match p95, labelled explicitly.
 const aggregate=key=>{
  const list=rows.map(r=>r[key]),frames=list.reduce((n,r)=>n+r.frames,0),out={games:rows.length,frames,seconds:frames/60};
  for(const field of ['offBallPct','offActivePct'])out[field]=list.reduce((n,r)=>n+r[field]*r.frames,0)/frames;
  for(const field of ['safetyFitFrames','jumpProxy'])out[field]=list.reduce((n,r)=>n+r[field],0);
  out.jumpProxyPerMinute=out.jumpProxy/(frames/3600);
  for(const field of ['jerk','zoomSpeed','fovSpeed','rotationRate'])out[field]={rms:Math.sqrt(list.reduce((n,r)=>n+r[field].rms**2*r.frames,0)/frames),maxMatchP95:Math.max(...list.map(r=>r[field].p95)),max:Math.max(...list.map(r=>r[field].max))};
  out.activeHeight={mean:list.reduce((n,r)=>n+r.activeHeight.mean*r.frames,0)/frames,min:Math.min(...list.map(r=>r.activeHeight.min))};
  return out;
 };
 groups.push({sport,layout,aspect,before:aggregate('before'),after:aggregate('after'),scoreEvents:rows.reduce((n,r)=>n+r.scoreEvents,0),scoreAngleRequestsBefore:rows.reduce((n,r)=>n+r.angleRequests,0),hardEditorialCutsAfter:0});
 perGame.push({sport,layout,games:rows});
}
await writeFile(new URL('verification/measurements.json',root),JSON.stringify({base:index.base,engineHz:60,recordHz:index.recordHz,renderHz:60,quantizationMetres:.01,method:'Same recorded paths, linear interpolation. Existing live camera + hoops score cuts and authored feel. Automatic existing replay excluded. Derivatives reset per match. RMS weighted by frames. maxMatchP95 is highest per-match p95, not pooled p95. Jump proxy: >2m translation, >8deg rotation or >4deg FOV per frame; includes fast continuous movement.',groups,replays,perGame},null,2)+'\n');
console.log(JSON.stringify(groups));
