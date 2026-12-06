import {createTennis} from '../../../minigames/tennis.mjs?v=island-v2-20261107-39';
import {createTennisView} from '../../../minigames/tennis-view.mjs?v=island-v2-20261107-39';
import {groundingMetrics} from './metrics.mjs?v=island-v2-20261107-39';

const dt=1/60;
export function config() {
  return fetch(new URL('../../../data/config.json?v=island-v2-20261107-38',import.meta.url)).then(r => {
    if (!r.ok) throw Error('Cannot read pinned game config');
    return r.json();
  });
}
export function graphics(renderer) {
  const gl = renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
  return {gpu: ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),
    viewport:[innerWidth,innerHeight],buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],
    dpr:devicePixelRatio, chromium:navigator.userAgent, exposedWasm:typeof WebAssembly};
}
export function surface() {
  const canvas=document.createElement('canvas');
  document.body.append(canvas);
  return canvas;
}

function tennisInput(state, c) {
  const input={};
  if (state.server===0 && state.phase==='serve' && state.phaseTime>.65) input.serve=true;
  if (state.server===0 && state.phase==='toss' && state.phaseTime>=c.serve.tossSeconds*.51) input.serve=true;
  if (state.phase==='rally' && state.contact?.side===0 && state.ball.lastHitter===1) {
    const player=state.players[0], dx=state.contact.x-player.x, dz=state.contact.z-player.z;
    const length=Math.hypot(dx,dz);
    if(length>.20){input.move=dx/length;input.moveZ=dz/length;}
    input.prepare=true;
  }
  return input;
}
async function tennis() {
  const c=(await config()).minigames.tennis;
  const view=await createTennisView(surface(),{...c,stage:1,opponentShirtColor:c.opponents[0].shirtColor});
  await view.groundQA.ready();
  const metadata=() => ({...graphics(view.groundQA.renderer),
    ...view.groundQA.details(), court: view.metrics().v7Fallbacks, stage:1,
    twoPlayers:view.metrics().characterLoaded});
  const make=seed=>createTennis({config:c,stage:1,seed,difficulty:'easy',phoneFixE:true,
    stopDead:true,playOut:true,receiveChoice:c.v9?.receive?.enabled!==false});
  let replay;
  function renderAt(model, frame, draw, focus) {
    const s=model.getState();
    model.update(dt,tennisInput(s,c));
    if (draw && focus) {
      const p=s.players[focus==='opponent'?1:0], side=focus==='opponent'?-1:1;
      view.inspectCamera([p.x+3.5,2.1,p.z+side*2.5],[p.x,.85,p.z]);
    }
    view.render(s,dt,draw);
    return view.groundQA.sample().map((pose,i) => {
      const p=s.players[i], id=i?'opponent':'player';
      const state=pose.clip || (p.running?'run':'idle');
      const action=p.serving?'serve':p.swing>0?'stroke':s.phase;
      return {...pose,id,role:id,state,action,frame,x:p.x,z:p.z,
        eligible:s.phase!=='complete' && !/point_win|childlike_joy/.test(state)};
    });
  }
  return {
    metadata,
    sweep(seed, seconds) {
      view.groundQA.reset();
      const model=make(seed), tracks=new Map([['player',[]],['opponent',[]]]);
      const checkpoints=[];
      for(let frame=1;frame<=Math.round(seconds/dt);frame++){
        for(const row of renderAt(model,frame,false)) tracks.get(row.id).push(row);
        if(frame%30===0) checkpoints.push(model.snapshot());
      }
      return {grounding:groundingMetrics(tracks), signature:JSON.stringify(checkpoints),live:seconds};
    },
    captureIncident(seed,actor,first,index) {
      if(index===1){view.groundQA.reset();replay={model:make(seed),frame:0};}
      let result;
      while(replay.frame<first+index-1) {
        const frame=++replay.frame;
        result=renderAt(replay.model,frame,frame===first+index-1,actor);
      }
      return result.find(row=>row.id===actor);
    },
  };
}

export async function startGame(game) {
  if(game==='tennis') return tennis();
  if(game==='catch') return (await import('./catch.mjs?v=island-v2-20261107-39')).startCatch();
  if(game==='alpine') return (await import('./alpine.mjs?v=island-v2-20261107-39')).startAlpine();
  if(game==='fire') return (await import('./fire.mjs?v=island-v2-20261107-39')).startFire();
  throw Error('Unknown audit target: '+game);
}
