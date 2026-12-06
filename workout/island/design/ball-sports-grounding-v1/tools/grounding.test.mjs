import test from 'node:test';
import assert from 'node:assert/strict';
import {groundingMetrics} from './metrics.mjs?v=island-v2-20261107-40';
import {createGroundLift} from './support.mjs?v=island-v2-20261107-40';

const track = (count, map) => new Map([['athlete',Array.from({length:count},(_,i)=>({
  id:'athlete',role:'player',state:'idle',frame:i+1,restPelvis:1,pelvis:1,worldPelvis:1,
  torsoUp:1,soleY:[.01,.01],eligible:true,...map(i)
}))]]);
test('one event per contiguous sustained two-foot hover or single-foot penetration',()=>{
  const m=groundingMetrics(track(29,i=>({soleY:i<8?[.04,.05]:i<15?[.05,.01]:i<22?[-.03,.05]:[.02,.02]})));
  assert.deepEqual(m.counts,{fall:0,hover:1,penetration:1,pelvisChange:0});
  assert.equal(m.first.penetration.first,16);
  assert.equal(m.soleFrames,29);
});
test('a fall must recover and intended air and lost telemetry break events',()=>{
  const m=groundingMetrics(track(17,i=>({eligible:i<9||i>14,pelvis:i>0&&i<6?.55:1,
    worldPelvis:1,soleY:i>6&&i<16?[.07,.07]:null})));
  assert.equal(m.counts.fall,1);
  assert.equal(m.counts.hover,0);
  assert.equal(m.soleFrames,3);
});
test('clipped poses and simulation teleports do not turn into vertical jumps',()=>{
  const m=groundingMetrics(track(4,i=>({x:[0,0,2,2.1][i],worldPelvis:[1,1.11,1.25,1.27][i]})));
  assert.equal(m.counts.pelvisChange,1);
});
test('the correction offsets only the presented frame and leaves an authored jump active',()=>{
  const layer=createGroundLift({floor:.01,preventDeepPenetration:false,pelvisStep:.082});
  const dt=1/60;
  for(let i=0;i<30;i++)layer.solve(.12,dt,true,1);
  const correction=layer.solve(.12,0,true,1);
  assert.ok(correction<-.09 && correction>-.11);
  for(let i=0;i<30;i++)layer.solve(.5,dt,false,1.4);
  assert.ok(Math.abs(layer.solve(.5,0,false,1.4))<.001);
  layer.reset();
  assert.equal(layer.solve(.5,0,false,1.4),0);
});
