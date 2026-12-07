/** v25.17: synthesized sports sound behind `?sportsAudio=1` (Codex sports-audio-v1, design/sports-audio-v1/INTEGRATION.md).
 * Off by default: the sessions do not import this file, and the kit in minigames/sports-audio-v1/ (identical copies of
 * the pack's catalog.mjs, synthesis.mjs and sports-audio.mjs) is never requested. With the flag the session's own mixer
 * stays for the opening, victory, defeat and horn cues, and one source plays each replaced event: kicks, passes,
 * frame, net, saves, floor, rim, board, whistles and the crowd (bed, build, cheer, groan) come from the kit.
 * In soccer the old crowd loop is not built (`bedEnabled:false`); in basketball the kit's bed stays off while the old
 * ambience loop is running. Mute: the shell's `island.sound` switch, read every half second (the kit writes nothing). */
import {SOUND_KEY} from './sound.mjs';

export function sportsAudioOn(search=globalThis.location?.search||''){
  return new URLSearchParams(search).get('sportsAudio')==='1';
}
export async function loadSportsKit(){
  const {createSportsAudio}=await import('./sports-audio-v1/sports-audio.mjs');
  return createSportsAudio;
}
const readMuted=storage=>{try{return storage?.getItem(SOUND_KEY)==='off';}catch{return false;}};
const unit=v=>Number.isFinite(v)?Math.max(0,Math.min(1,v)):1;

function shared(base,kit,storage){
  let muteAt=-1;
  const syncMute=now=>{if(now-muteAt<.5)return;muteAt=now;kit.setMuted(readMuted(storage));};
  return {
    syncMute,
    unlock(){const r=base.unlock();kit.setMuted(readMuted(storage));void kit.unlock();return r;},
    setPaused(value){base.setPaused(value);kit.setPaused(Boolean(value)||Boolean(globalThis.document?.hidden));},
  };
}

/** Soccer: the same API as createSoccerDesignAudio (unlock, play, event, whistle, update, setPaused, snapshot, ready, dispose). */
export function wrapSoccerAudio(base,createSportsAudio,{storage=globalThis.localStorage,home=0,clock=()=>(globalThis.performance?.now()??Date.now())/1000,blocked=()=>false}={}){
  const kit=createSportsAudio({sport:'soccer',muted:readMuted(storage)});void kit.prepare();
  const common=shared(base,kit,storage),counts={};let attempt=null,phase=null,building=false;
  const play=(cue,options)=>{if(blocked())return false;counts[cue]=(counts[cue]||0)+1;return kit.play(cue,options);};
  const whistleCue=reason=>reason==='halftime'?'whistle-double':reason==='fulltime'?'whistle-triple':'whistle-short';
  const groan=team=>{play('crowd-groan',{intensity:team===home?1:.5});attempt=null;};
  function whistle(reason,{force=false}={}){counts.whistle=(counts.whistle||0)+1;if(!force&&blocked())return false;return kit.play(whistleCue(reason));}
  function event(e){
    if(!e)return;const now=clock();
    if(attempt&&now-attempt.at>4)attempt=null;
    switch(e.type){
      case 'shot':case 'header':case 'volley':
        play('kick',{intensity:e.type==='header'?.6:unit(e.power??1)});
        if(!e.punt)attempt={team:e.team,at:now};return;
      case 'pass':case 'loft':case 'throw':play('pass',{intensity:unit(e.power??.8)});return;
      case 'post':play(e.kind==='crossbar'?'bar':'post');return;
      case 'parry':play('save');if(attempt)groan(attempt.team);return;
      case 'goal':play('net');play('crowd-cheer',{delay:.075,intensity:e.team===home?1:.5});attempt=null;return;
      case 'restart':
        if(attempt&&(e.restart==='goalKick'||e.restart==='corner'))groan(attempt.team);
        if(e.restart==='kickoff')whistle('kickoff');return;
      case 'possession':if(attempt&&e.team!==attempt.team)groan(attempt.team);return base.event(e);
      case 'halftime':case 'fulltime':case 'kickoff':case 'play':case 'foul':case 'penalty':whistle(e.type);return;
      default:return base.event(e);
    }
  }
  return {
    unlock:common.unlock,play:base.play,event,whistle,
    update(state,crowdMood=null){
      base.update(state,crowdMood);if(!state)return;const now=clock();common.syncMute(now);
      phase=state.phase??phase;const live=phase==='playing'&&!blocked();kit.setLive(live);
      const ball=state.ball,half=(state.pitch?.length??36)/2;
      let activity=ball?Math.max(0,Math.min(1,(Math.abs(ball.x)/half-.55)/.45)):0;
      const shooting=Boolean(state.charging&&state.chargeKind==='shot');
      if(shooting){activity=1;if(!building){building=true;play('crowd-build',{intensity:.6});}}else building=false;
      kit.setActivity(live?activity:0);
    },
    setPaused:common.setPaused,
    get snapshot(){return {...base.snapshot,sportsAudio:{...kit.status,counts:{...counts}}};},
    get ready(){return base.ready;},
    dispose(options){base.dispose(options);kit.dispose();},
  };
}

/** Basketball: the same API as createHoopsAudio (unlock, play, sync, events, dribble, setPaused, metrics, dispose). */
export function wrapHoopsAudio(base,createSportsAudio,{storage=globalThis.localStorage,clock=()=>(globalThis.performance?.now()??Date.now())/1000}={}){
  const kit=createSportsAudio({sport:'hoops',muted:readMuted(storage)});void kit.prepare();
  const common=shared(base,kit,storage),counts={},groaned=new Set();let bedCheck=-1,oldBed=false,touched=0;
  const play=(cue,options)=>{counts[cue]=(counts[cue]||0)+1;return kit.play(cue,options);};
  const speed=e=>e.speed?Math.min(1,.35+e.speed*.12):.8;
  function route(e,userTeam){
    const type=e.type==='contact'?e.what:e.type;
    switch(type){
      case 'shotStart':play('crowd-build');kit.setActivity(1);return true;
      case 'shotCancel':kit.setActivity(.2);return true;
      case 'release':play('release');kit.setActivity(.4);return true;
      case 'pass':play('pass');return true;
      case 'passStart':case 'tapPass':return true;
      case 'floor':case 'bounce':play('floor',{intensity:speed(e)});touched=clock();return true;
      case 'rim':play('rim',{intensity:speed(e)});return true;
      case 'board':play('board',{intensity:speed(e)});return true;
      case 'pad':case 'block':play('board',{intensity:.35});return true;
      case 'net':return true;
      case 'score':if(!e.goaltend)play('net');play('crowd-cheer',{delay:.065,intensity:e.team===userTeam?1:.5});kit.setActivity(.2);return true;
      case 'miss':{const id=e.shotId??e.playerId;if(!groaned.has(id)){groaned.add(id);play('crowd-groan');}kit.setActivity(.2);return true;}
      case 'foul':case 'goaltending':play('whistle-short');return true;
      case 'violation':play(e.kind==='shotclock'?'whistle-double':'whistle-short',{intensity:e.kind==='out'?.6:1});return true;
      default:return false;
    }
  }
  return {
    unlock:common.unlock,play:base.play,sync:base.sync,
    events(list,options={}){const rest=[];for(const e of list)if(!route(e,options.userTeam??0))rest.push(e);if(rest.length)base.events(rest,options);},
    dribble(speedValue){if(clock()-touched>.05)play('floor',{intensity:.3+Math.min(.25,speedValue*.04)});},
    /** Called by the session every frame while the match is on: the bed only in live/free-throw play, never with the old loop or a replay. */
    live(on){const now=clock();common.syncMute(now);if(now-bedCheck>1){bedCheck=now;oldBed=Boolean(base.metrics?.().bed);}kit.setLive(Boolean(on)&&!oldBed);},
    setPaused:common.setPaused,
    metrics(){return {...base.metrics(),sportsAudio:{...kit.status,counts:{...counts}}};},
    dispose(){base.dispose();kit.dispose();},
  };
}
