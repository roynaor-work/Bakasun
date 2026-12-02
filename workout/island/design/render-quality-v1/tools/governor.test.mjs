import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createResolutionGovernor,PROFILES,readRenderQuality,rendererOptions} from '../profiles.mjs';
const feed=(g,ms,seconds)=>{for(let t=0;t<seconds*1000;t+=ms)g.sample(ms);};
test('overload reaches the floor, recovery returns slowly to the ceiling, for every tier',()=>{
 for(const level of Object.keys(PROFILES)){
  const changes=[],g=createResolutionGovernor({level,onChange:s=>changes.push(s)});
  feed(g,40,25);assert.equal(g.state.scale,PROFILES[level].minScale);
  const low=g.state.scale;feed(g,10,2);assert.equal(g.state.scale,low,'short recovery does not raise resolution');
  feed(g,1000/60,100);assert.equal(g.state.scale,1,'a paced 60 Hz display can recover');
  assert.ok(changes.length<30,'resizes are bounded across this 127-second trace');
 }
});
test('paused and invalid samples cannot trigger resizing; severe real frames still reduce it',()=>{
 const g=createResolutionGovernor();for(let i=0;i<300;i++){g.sample(400,{active:false});g.sample(NaN);g.sample(0);g.sample(3000);}
 assert.equal(g.state.samples,0);assert.equal(g.state.scale,1);
 feed(g,250,30);assert.equal(g.state.scale,PROFILES.mid.minScale);
});
test('alternating short spikes do not oscillate resolution',()=>{
 const changes=[],g=createResolutionGovernor({onChange:s=>changes.push(s)});
 for(let i=0;i<2000;i++)g.sample(i%10===0?32:14);
 assert.equal(g.state.scale,1);assert.deepEqual(changes,[]);
});
test('flag is opt-in and unknown levels are bounded; MSAA is a construction choice',()=>{
 assert.equal(readRenderQuality('').enabled,false);
 assert.deepEqual(readRenderQuality('?renderQ=1&renderQLevel=alien'),{enabled:true,level:'mid',aa:'msaa'});
 assert.equal(rendererOptions({aa:'fxaa'}).antialias,false);assert.equal(rendererOptions().antialias,true);
});
