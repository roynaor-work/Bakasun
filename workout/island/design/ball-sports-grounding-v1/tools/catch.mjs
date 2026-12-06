import * as T from '../../../vendor/three.module.js';
import {createChaseEngine6} from '../../../minigames/catch-chase6.mjs?v=island-v2-20261107-40';
import {createCatchEngine} from '../../../minigames/catch-engine.mjs?v=island-v2-20261107-40';
import {createCatchView6} from '../../../minigames/catch-view6.mjs?v=island-v2-20261107-40';
import {config, graphics, surface} from './games.mjs?v=island-v2-20261107-40';
import {groundingMetrics} from './metrics.mjs?v=island-v2-20261107-40';

const dt=1/60;
export async function startCatch() {
  const stage=1;
  const original=(await config()).minigames.catchCriminal;
  const balance={...original,levels:original.levels.map(level=>({...level,obstacles:[],movers:[],...level.v6}))};
  const chase=createChaseEngine6({balance,stage,seed:4242});
  const make=seed=>createCatchEngine({balance,stage,seed,v2:true,feel:true,arch:true});
  const view=await createCatchView6({canvas:surface(),balance,stage,chase,quality:'low'});
  await view.bindThrow(make(4242),{s0:10,d0:0});
  if(!view.bow?.bind) throw Error('Catch bow renderer fell back');
  const thief=view.thieves[0].actor;
  const metadata=() => ({...graphics(view.renderer),stage,fixture:'bow stage via start after chase',
    roles:['thief'],soleProbe:Boolean(thief.groundQA?.soles)});
  if(!thief.groundQA?.soles) throw Error('Missing catch shoes');
  function reset(model) {
    view.bow.leave();
    view.bow.bind(model);
    view.bow.enter();
    thief.groundReset();
    Object.assign(view.thieves[0],{lastX:undefined,lastZ:undefined,dodge:0,stagger:0,hopPrev:0,arrive:1});
    thief.root.rotation.z=0;
  }
  function frame(model, number, draw=false) {
    if(model.state.phase==='aim' && model.clock-model.state.phaseAt > 1.25) {
      const aim=[12,.16,0];
      model.setAim(...aim);
      model.release();
    }
    model.step(dt);
    view.handle(model.drainEvents(),{});
    view.update(dt,{noRender:true,hidePreview:true});
    const actor=thief.root.position;
    if(draw){
      view.camera.position.copy(actor).add(new T.Vector3(2.9,1.5,2.8));
      view.camera.lookAt(actor.x,.95,actor.z);
      view.renderer.render(view.scene,view.camera);
    }
    const c=model.criminalAt(model.clock), pose=thief.groundQA.sample();
    return {...pose,id:'thief',role:'thief',frame:number,x:actor.x,z:actor.z,
      state:thief.state.mode,eligible:thief.root.visible && ['aim','throw','flight','flee','escape'].includes(model.state.phase) &&
        c.y<.024 && actor.y<.024 && ['run','idle'].includes(thief.state.mode)};
  }
  let replay;
  return {
    metadata,
    sweep(seed,seconds) {
      const model=make(seed);
      reset(model);
      const rows=[], trace=[];
      for(let f=1;f<=Math.round(seconds/dt);f++){
        rows.push(frame(model,f));
        if(f%30===0) trace.push([model.state.phase,model.criminalAt(model.clock),model.state.throwsLeft]);
      }
      return {grounding:groundingMetrics(new Map([['thief',rows]])), signature:JSON.stringify(trace),live:seconds};
    },
    captureIncident(seed,actor,first,index) {
      if(index===1){const model=make(seed);reset(model);replay={model,frame:0};}
      let row;
      while(replay.frame<first+index-1) {
        const f=++replay.frame;
        row=frame(replay.model,f,f===first+index-1);
      }
      return row;
    },
  };
}
