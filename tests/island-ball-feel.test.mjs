// Ball feel v1 in basketball and soccer (Codex design/ball-feel-v1, wired behind ?ballFeel=1, off by default).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from '../workout/island/vendor/three.module.js';
import {createHoopsBallFeel} from '../workout/island/minigames/hoops-ball-feel.mjs';
import {createSoccerBallFeel,SOCCER_BALL_FEEL_FX_SKIP} from '../workout/island/minigames/soccer-ball-feel.mjs';

const island=new URL('../workout/island/',import.meta.url);
const read=p=>readFile(new URL(p,island),'utf8');
const body=text=>text.split('\n').filter(line=>!line.startsWith('// ')).join('\n');
const fixPaths=t=>t.replaceAll("'../../vendor/three.module.js'","'../vendor/three.module.js'").replace("from './atlas.mjs'","from './ball-feel-atlas.mjs'");

test('the runtime copies match the Codex design files (only the header and the import paths differ)',async()=>{
  for(const [design,runtime] of [['ball-feel.mjs','ball-feel.mjs'],['nets.mjs','ball-feel-nets.mjs'],['atlas.mjs','ball-feel-atlas.mjs']])
    assert.equal(body(await read('minigames/'+runtime)),body(fixPaths(await read('design/ball-feel-v1/'+design))),runtime);
});

test('off by default: only ?ballFeel=1 loads the modules, by dynamic import, and nothing imports from design/',async()=>{
  const view=await read('minigames/hoops-view.mjs'),soccer=await read('minigames/soccer-view.mjs');
  assert.match(view,/if\(params\.get\('ballFeel'\)==='1'\)\{try\{const \{createHoopsBallFeel\}=await import\('\.\/hoops-ball-feel\.mjs'\)/);
  assert.match(soccer,/get\('ballFeel'\)==='1'\)\{ballFeelState\.status='loading';\s*import\('\.\/soccer-ball-feel\.mjs'\)/);
  for(const text of [view,soccer]){
    assert.doesNotMatch(text,/^import[^\n]*ball-feel/m,'no static import of the ball feel');
    assert.doesNotMatch(text,/(?:from|import\()\s*['"][^'"]*design\/ball-feel/);
  }
  for(const f of ['minigames/hoops-ball-feel.mjs','minigames/soccer-ball-feel.mjs','minigames/ball-feel.mjs','minigames/ball-feel-nets.mjs','minigames/ball-feel-atlas.mjs'])
    assert.doesNotMatch(await read(f),/(?:from|import\()\s*['"][^'"]*design\//,f);
  // every old path is kept behind `!ballFeel` / `ballFeel?` (null without the flag)
  assert.match(view,/if\(!ballFeel\)ball\.rotation\.x\+=/);assert.match(view,/if\(!polish\.net&&!ballFeel\)for\(const n of dyn\.nets\)\{if\(n\.swing>0\)/);
  assert.match(soccer,/if\(!ballFeel\)\{ballRoot\.rotation\.z-=/);assert.match(soccer,/dummy\.scale\.setScalar\(ballFeel\?0:config\.view\.ballShadowScale/);
  const manifest=JSON.parse(await read('offline-manifest.json'));
  for(const file of ['minigames/hoops-ball-feel.mjs','minigames/soccer-ball-feel.mjs','minigames/ball-feel.mjs','minigames/ball-feel-nets.mjs','minigames/ball-feel-atlas.mjs']){
    assert.ok(manifest.shell.includes(file),file+' is in the offline shell');assert.ok(manifest.files[file],file+' is hashed');
  }
});

test('soccer-v24-fx skips only what the ball feel replaces, and only when asked',async()=>{
  const fx=await read('minigames/soccer-v24-fx.mjs');
  assert.deepEqual([...SOCCER_BALL_FEEL_FX_SKIP].sort(),['ball-trail','goal-net-ripple','landing-turf']);
  for(const id of SOCCER_BALL_FEEL_FX_SKIP)assert.match(fx,new RegExp(`!skip\\?\\.has\\('${id}'\\)`));
  assert.match(fx,/ringScale=1,skip=null\}=\{\}\)/);
});

function hoopsScene(){
  const scene=new T.Scene(),ball=new T.Mesh(new T.SphereGeometry(.12),new T.MeshBasicMaterial());ball.position.set(3,1,2);scene.add(ball);
  const basket=new T.Group();scene.add(basket);const nets=[1,-1].map(side=>{const mesh=new T.Mesh(new T.BufferGeometry());mesh.position.set(side*12.6,3.05,0);basket.add(mesh);return {mesh,side,swing:0,base:new Float32Array(0)};});
  return {scene,ball,nets,court:{ballR:.12,rimR:.225,rimX:12.6,rimY:3.05}};
}

test('basketball: the ball is carried by the feel root, the old nets hidden, events wait for the displayed tick, dispose gives back',()=>{
  const {scene,ball,nets,court}=hoopsScene(),f=createHoopsBallFeel({scene,ball,court,nets});
  assert.equal(ball.position.length(),0);assert.ok(f.root.getObjectById(ball.id));assert.equal(nets[0].mesh.visible,false);
  assert.equal(f.nets.length,2);for(const n of f.nets)assert.ok(Math.abs(n.mesh.position.x-n.side*12.6)<1e-9);
  const cam=new T.PerspectiveCamera();cam.position.set(0,5,-10);
  f.root.position.set(0,2,0);f.update(1/60,{displayTick:0,camera:cam,visible:true});
  f.effects([{type:'contact',what:'rim',speed:5,x:12.7,z:.05,nx:0,ny:1,nz:0,tick:10},{type:'score',team:0,side:1,tick:12}],{dir:[1,-1]});
  f.update(1/60,{displayTick:9,camera:cam,visible:true});assert.equal(f.metrics().queue,2,'not yet');
  f.update(1/60,{displayTick:12,camera:cam,visible:true});const m=f.metrics();assert.equal(m.queue,0);assert.equal(m.hits,2);assert.ok(m.squash>0);
  assert.ok(m.nets[0].active);
  for(let i=0;i<30;i++){f.root.position.x+=.2;f.update(1/60,{displayTick:20,camera:cam,visible:true,hard:true});}
  assert.ok(f.metrics().angularSpeed>0);assert.ok(f.metrics().trailLength>0,'a 12 m/s shot gets the trail');
  f.update(1/60,{displayTick:21,camera:cam,visible:true,held:true});assert.equal(f.metrics().angularSpeed,0);
  f.dispose();assert.equal(nets[0].mesh.visible,true);
});

test('soccer: world position kept on the ball root, matrix composed, nets only over the pitch kit, goal hit once at the back',()=>{
  const scene=new T.Scene(),ballRoot=new T.Group();ballRoot.add(new T.Mesh(new T.SphereGeometry(.11)));scene.add(ballRoot);
  const kitNets=new T.Mesh();kitNets.name='soccer-v24-nets';scene.add(kitNets);
  const config={physics:{ballRadius:.11},pitch:{length:105,goalWidth:7.32,goalHeight:2.44,goalDepth:2}};
  const f=createSoccerBallFeel({scene,config,ballRoot,reducedMotion:false}),cam=new T.PerspectiveCamera();
  const state=(x,y,vx,eventId=0,event=null)=>({eventId,event,ball:{x,y,z:1,vx,vy:0,vz:0,owner:null}});
  ballRoot.position.set(10,.11,1);f.update(1/60,{live:state(10,.11,0),shown:state(10,.11,0),camera:cam,kitReady:false});
  assert.equal(kitNets.visible,true);assert.ok(scene.children.filter(o=>o.name==='ball-feel-goal-net').every(o=>!o.visible));
  assert.equal(ballRoot.matrixAutoUpdate,false);assert.ok(Math.abs(ballRoot.matrix.elements[12]-10)<1e-9,'the matrix carries the position');
  f.update(1/60,{live:state(52.6,1,20,1,{type:'goal'}),shown:state(52.6,1,20),camera:cam,kitReady:true});
  assert.equal(kitNets.visible,false);assert.equal(f.metrics().netHits,0,'waits for the shown ball to reach the back');
  ballRoot.position.set(54.3,1,1);f.update(1/60,{live:state(54.3,1,20,1,{type:'goal'}),shown:state(54.3,1,20),camera:cam,kitReady:true});
  assert.equal(f.metrics().netHits,1);assert.ok(f.metrics().nets.find(n=>n.side===1).active);
  f.update(1/60,{live:state(54.3,1,20,1,{type:'goal'}),shown:state(54.3,1,20),camera:cam,kitReady:true});assert.equal(f.metrics().netHits,1,'once');
  f.dispose();assert.equal(kitNets.visible,true);assert.equal(ballRoot.matrixAutoUpdate,true);
});
