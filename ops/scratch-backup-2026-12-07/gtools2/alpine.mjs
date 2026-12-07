import {createAlpineRunner} from '../../../minigames/alpine-runner-engine.mjs?v=island-v2-20261107-37';
import {createAlpineRunnerView} from '../../../minigames/alpine-runner-view.mjs?v=island-v2-20261107-37';
import {graphics, surface} from './games.mjs?v=island-v2-20261107-37';
import {groundingMetrics} from './metrics.mjs?v=island-v2-20261107-37';

const dt=1/60;
export async function startAlpine() {
  const canvas=surface();
  const view=await createAlpineRunnerView(document.body,{canvas,quality:'low'});
  if(!view.groundQA.probe) throw Error('Unsupported alpine rider');
  const make=seed=>createAlpineRunner({seed:String(seed),difficulty:1,theme:'pine'});
  function frame(engine,frame,draw) {
    const s=engine.snapshot();
    const next=s.nextEvents.find(event=>event.lane===s.lane&&event.distance>=s.distance&&['jump','slide','block'].includes(event.kind));
    if(next&&next.distance-s.distance<s.speed*.32&&s.stance==='stand'){
      engine.command(next.kind==='block'?(s.lane===2?'left':'right'):next.kind);
    }
    engine.step(dt);
    const now=engine.snapshot();
    view.render(now,draw);
    const {soleY,...pose}=view.groundQA.probe.sample();
    // The rider stands on equipment. Shoe-to-snow would count the board
    // thickness as levitation, so the audit records the rider pose separately.
    return {row:{...pose,soleY:null,id:'rider',role:'rider',frame,x:now.lanePosition,z:0,
      state:now.stance,eligible:now.status==='running'&&now.stance==='stand'}, now};
  }
  let replay;
  return {
    metadata:()=>({...graphics(view.groundQA.renderer),fixture:'Alpine Runner stage 1, glide and lane changes',
      shoes:'snowboard; floor contact field omitted',missingTextures:view.metrics().missingTextures}),
    sweep(seed,seconds) {
      const engine=make(seed),rows=[],trace=[];
      for(let f=1;f<=Math.round(seconds/dt);f++){
        const {row,now}=frame(engine,f,false);
        rows.push(row);
        if(f%30===0)trace.push([now.distance,now.lane,now.status,now.stance]);
        if(now.status!=='running')break;
      }
      return {grounding:groundingMetrics(new Map([['rider',rows]])),signature:JSON.stringify(trace),live:rows.length*dt};
    },
    captureIncident(seed,actor,first,index) {
      if(index===1)replay={engine:make(seed),frame:0};
      let result;
      while(replay.frame<first+index-1) {
        const f=++replay.frame;
        result=frame(replay.engine,f,f===first+index-1).row;
      }
      return result;
    },
  };
}
