import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile,readdir,stat} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import * as T from '../../../vendor/three.module.js';
import {createBallFeel,ballFeelEnabled} from '../ball-feel.mjs';
import {createBasketNet,createGoalNet} from '../nets.mjs';
const dir=new URL('../',import.meta.url),base='54a94b1c17751b88581f8c91a0cc8697e1498e49';
const near=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<tol,`${a} versus ${b}`);
function make(options={}){return createBallFeel({visual:new T.Group(),...options});}
test('flag is opt-in and accepts only 1',()=>{assert.equal(ballFeelEnabled(''),false);assert.equal(ballFeelEnabled('?ballFeel=0'),false);assert.equal(ballFeelEnabled('?ballFeel=1'),true);});
test('presentation never writes snapshot, position or authored visual transform',()=>{
  const visual=new T.Group();visual.scale.setScalar(.8);const f=make({visual});f.root.position.set(1,2,3);
  const sample=Object.freeze({velocity:Object.freeze({x:3,y:-5,z:1}),grounded:false});
  f.impact({speed:10});f.update(.07,sample);assert.deepEqual(f.root.position.toArray(),[1,2,3]);assert.deepEqual(visual.scale.toArray(),[.8,.8,.8]);f.dispose();
});
test('squash stays at or below 8 percent for arbitrary impacts and keeps volume',()=>{
  const f=make();for(const speed of [0,.5,4,20,1e6])for(const n of [{x:0,y:1,z:0},{x:1,y:1,z:1}]) {
    f.reset();f.impact({speed,normal:n});for(let i=0;i<140;i++){f.update(.001);const s=f.squashRoot.scale;
      assert.ok(s.y>=.92-1e-8&&s.y<=1);assert.ok(s.x<=1.08&&s.z<=1.08);near(s.x*s.y*s.z,1);}
  }f.dispose();
});
test('floor contact remains on the plane at maximum squash',()=>{
  const f=make({radius:.12});f.root.position.y=.12;f.impact({speed:100});f.update(.07);
  near(f.root.position.y+f.squashRoot.position.y-.12*f.squashRoot.scale.y,0);f.dispose();
});
test('constant-speed spin is frame-rate independent and stops while held',()=>{
  const result=[];for(const fps of [30,60,120]){const f=make();for(let i=0;i<fps;i++)f.update(1/fps,{velocity:{x:4,y:0,z:2}});result.push(f.spinRoot.quaternion.clone());
    f.update(.1,{held:true,velocity:{x:20,y:0,z:10}});assert.ok(result.at(-1).angleTo(f.spinRoot.quaternion)<1e-7);f.dispose();}
  assert.ok(result[0].angleTo(result[1])<1e-7);assert.ok(result[1].angleTo(result[2])<1e-7);
});
test('shadow broadens and fades monotonically with height',()=>{
  const f=make();let scale=0,opacity=1;for(const y of [.12,.3,1,2,4,8]){f.root.position.y=y;f.update(.01);const s=f.metrics();assert.ok(s.shadowScale>=scale&&s.shadowOpacity<=opacity);scale=s.shadowScale;opacity=s.shadowOpacity;}f.dispose();
});
test('trail is bounded, absent without a hard release, and absent when held',()=>{
  const f=make(),camera=new T.PerspectiveCamera();camera.position.set(0,4,8);
  f.update(.01,{velocity:{x:50,y:0,z:0},hard:true,camera});assert.ok(f.metrics().trailLength<=.48);assert.ok(f.metrics().trailLength>0);
  f.update(.01,{velocity:{x:50,y:0,z:0},camera});near(f.metrics().trailLength,0);
  f.update(.01,{velocity:{x:50,y:0,z:0},hard:true,held:true,camera});near(f.metrics().trailLength,0);f.dispose();
});
test('two dust slots saturate and fully fade without allocating new objects',()=>{
  const f=make();assert.equal(f.overlay.material.forceSinglePass,true);for(let i=0;i<50;i++)f.impact({speed:8,ground:true});f.update(.01);assert.equal(f.metrics().dustActive,2);
  for(let i=0;i<50;i++)f.update(.01);assert.equal(f.metrics().dustActive,0);f.dispose();
});
test('reduced motion suppresses trail and dust',()=>{
  const f=make({reducedMotion:true});f.impact({speed:100,ground:true});f.update(.07,{velocity:{x:40,y:0,z:0},hard:true,camera:new T.Camera()});
  assert.equal(f.metrics().dustActive,0);assert.equal(f.metrics().trailLength,0);assert.ok(f.metrics().squash<=.032);f.dispose();
});
test('basket has at most 40 nodes, pinned lip, bounded repeated impacts and exact rest',()=>{
  const n=createBasketNet(),a=n.mesh.geometry.attributes.position,rest=a.array.slice();assert.equal(n.metrics().nodes,40);
  for(let i=0;i<180;i++){if(i%3===0)n.hit({kind:i%2?'rim':'swish',speed:100,x:1,z:1});n.update(1/60);assert.deepEqual(a.array.slice(0,24),rest.slice(0,24));assert.ok(n.metrics().maxDisplacement<=.160001);}
  for(let i=0;i<240;i++)n.update(1/120);assert.deepEqual(a.array,rest);assert.equal(n.metrics().active,false);
  const version=a.version;n.update(1/60);assert.equal(a.version,version);n.dispose();n.dispose();
});
test('basket solver gives the same state at 30, 60 and 120 Hz',()=>{
  const states=[];for(const fps of [30,60,120]){const n=createBasketNet();n.hit({kind:'swish'});for(let i=0;i<fps/2;i++)n.update(1/fps);states.push(n.mesh.geometry.attributes.position.array.slice());n.dispose();}
  for(let j=0;j<120;j++){near(states[0][j],states[1][j]);near(states[1][j],states[2][j]);}
});
test('goal bulges locally, slides down, pins all borders and settles',()=>{
  const n=createGoalNet(),a=n.mesh.geometry.attributes.position,rest=a.array.slice();n.hit({y:1.7,z:.6,speed:20});n.update(.1);const first=n.metrics();
  assert.ok(first.bulge>0);n.update(.1);assert.ok(n.metrics().centerY<first.centerY);
  for(let i=0;i<a.count;i++){const j=i*3;if(rest[j+1]===0||Math.abs(rest[j+1]-2.3)<1e-5||Math.abs(Math.abs(rest[j+2])-2.7)<1e-5)near(a.array[j],rest[j]);}
  for(let i=0;i<180;i++)n.update(1/120);assert.deepEqual(a.array,rest);n.dispose();
});
test('reset removes all previous visual history and dispose leaves borrowed assets intact',()=>{
  const visual=new T.Mesh(new T.SphereGeometry(.12,8,6),new T.MeshBasicMaterial());let disposed=false;visual.geometry.addEventListener('dispose',()=>disposed=true);
  const f=make({visual});f.impact({speed:8,ground:true});f.update(.07);f.reset();near(f.metrics().squash,0);assert.equal(f.metrics().dustActive,0);f.dispose();f.dispose();assert.equal(disposed,false);assert.equal(visual.parent,null);
});
test('all changes are additions under the authorized path, within 50 files and 5 MB',async()=>{
  const root=fileURLToPath(new URL('../../../../../',import.meta.url));
  const lines=execFileSync('git',['diff','--name-status',base],{cwd:root,encoding:'utf8'}).trim().split('\n').filter(Boolean);
  for(const line of lines)assert.match(line,/^A\tworkout\/island\/design\/ball-feel-v1\//);
  let count=0,bytes=0;async function walk(url){for(const entry of await readdir(url,{withFileTypes:true})){const child=new URL(entry.name+(entry.isDirectory()?'/':''),url);if(entry.isDirectory())await walk(child);else{count++;bytes+=(await stat(child)).size;
    if(/\.(mjs|html|md|json)$/.test(entry.name)){const text=await readFile(child,'utf8');assert.ok(!/[\u0600-\u06ff]/u.test(text),'forbidden script in '+child.pathname);}
  }}}await walk(dir);assert.ok(count<=50,`${count} files`);assert.ok(bytes<=5_000_000,`${bytes} bytes`);
});
