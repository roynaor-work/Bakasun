// Kids touch controls (?kidsControls=1, off by default): the Codex package workout/island/design/kids-controls-v1 wired into
// basketball and soccer through minigames/kids-controls.mjs (a copy, nothing imported from the package). Age from the address only
// (?kidsControlsAge=7..12, else 9); age 12 is strength 0, so it is the plain game. The Codex unit checks, run on the live files.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {growActions,hoopBalance,hoopDrive,hoopControlContract,kidsControls,soccerBuffer,soccerShot,soccerControlContract,soccerStickConfig} from '../workout/island/minigames/kids-controls.mjs';
import {createSoccerGestureRecognizer} from '../workout/island/minigames/soccer-design-controls.mjs';

const island=new URL('../workout/island/',import.meta.url),read=p=>readFileSync(new URL(p,island),'utf8'),json=p=>JSON.parse(read(p));
const selected=age=>kidsControls(`?kidsControls=1&kidsControlsAge=${age}`);
const rad=d=>d*Math.PI/180,vec=d=>({x:Math.cos(rad(d)),z:Math.sin(rad(d))}),heading=v=>Math.atan2(v.z,v.x)*180/Math.PI;
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} vs ${b}`);

test('the flag: off by default, explicit 1 only, validated ages, age 12 = zero assistance',()=>{
 for(const q of ['','?dev=1','?kidsControls=0&kidsControlsAge=7','?kidsControls=2','?kidsControlsAge=7','?sportsHud=1'])assert.equal(kidsControls(q),null,q);
 assert.deepEqual(kidsControls('?kidsControls=1'),selected(9));assert.deepEqual(selected('07'),selected(9));assert.deepEqual(selected(13),selected(9));
 assert.equal(selected(7).strength,1);assert.equal(selected(7).swipe,16);assert.equal(selected(12).swipe,24);assert.equal(selected(12).strength,0);
});

test('age 12 and no flag hand back the very same objects (the plain game)',()=>{
 const hoops={hoops:json('design/controls/hoops.json'),interaction:json('design/controls/interaction.json')},soccer={controls:json('design/controls/soccer.json'),interaction:json('design/controls/interaction.json')};
 const balance=json('data/config.json').minigames;
 for(const p of [null,selected(12)]){
  assert.equal(hoopControlContract(hoops,p),hoops);assert.equal(soccerControlContract(soccer,p),soccer);assert.equal(hoopBalance(balance.streetSlam,p),balance.streetSlam);
  assert.equal(soccerStickConfig(balance.soccer.controls,p),balance.soccer.controls);assert.equal(soccerBuffer(.18,p,'shot',{phase:'playing',role:'field'},{}),.18);
  const v=vec(20);assert.equal(hoopDrive(v,{x:5,z:0},p),v);assert.equal(soccerShot(vec(24),{x:12,z:0},3.66,p).x,vec(24).x);
 }
});

test('action targets grow without overlap in both orientations and both games',()=>{
 for(const game of ['hoops','soccer']){
  const source=json(`design/controls/${game}.json`);assert.equal(growActions(source,selected(12)),source);
  for(const layout of Object.values(growActions(source,selected(7)).layouts)){
   const slots=Object.entries(layout.slots).filter(([,s])=>s.anchor_x==='right');
   for(const [i,[id,a]] of slots.entries()){
    assert.ok(a.width>=48&&a.height>=48,id);assert.ok(a.x>=0&&a.x+a.width<=layout.viewport.width,id);assert.ok(a.y>=0&&a.y+a.height<=layout.viewport.height,id);
    for(const [next,b] of slots.slice(i+1)){const sep=Math.max(b.x-(a.x+a.width),a.x-(b.x+b.width),b.y-(a.y+a.height),a.y-(b.y+b.height));assert.ok(sep>=8,`${game} ${id}/${next}: ${sep}`);}
   }
  }
 }
});

test('timing window and buffers: wider at 7, the original bounds at 12',()=>{
 const input={player:{bufferTicks:6},shot:{window:.28,green:.35,yellow:.80,minHold:.12}};
 const eased=hoopBalance(input,selected(7));assert.equal(eased.player.bufferTicks,9);near(eased.shot.green*.28,.163);near(eased.shot.yellow*.28,.250);near(eased.shot.window,.28);near(eased.shot.minHold,.12);
 const live={phase:'playing',role:'field'};
 near(soccerBuffer(.18,selected(7),'shot',live,{}),.25);near(soccerBuffer(.18,selected(7),'pass',live,{}),.25);near(soccerBuffer(.18,selected(7),'steal',live,{}),.18);
 near(soccerBuffer(.18,selected(7),'shot',{...live,phase:'restartReady'},{}),.18);near(soccerBuffer(.18,selected(7),'shot',{...live,role:'keeper'},{}),.18);
});

test('bounded aim keeps magnitude, side and wide intentional input',()=>{
 const forward={x:5,z:0},off=vec(20),assist=hoopDrive(off,forward,selected(7));near(heading(assist),12);near(Math.hypot(assist.x,assist.z),1);
 assert.deepEqual(hoopDrive(vec(52),forward,selected(7)),vec(52));
 const goal={x:12,z:0},raw=vec(24),help=soccerShot(raw,goal,3.66,selected(7));assert.ok(heading(help)<24&&heading(help)>=11);
 assert.ok(heading(soccerShot(raw,goal,3.66,selected(9)))>heading(help));near(heading(soccerShot(vec(-24),goal,3.66,selected(7))),-heading(help));
 for(const d of [10,90,180])assert.deepEqual(soccerShot(vec(d),goal,3.66,selected(7)),vec(d));
});

test('soccer thumb cancellation: local with the flag, the shared reset without it or at age 12',()=>{
 const contract=json('design/controls/interaction.json'),rect={left:0,top:0,width:100,height:100,right:100,bottom:100},action={left:200,top:0,width:80,height:80,right:280,bottom:80};
 for(const profile of [null,selected(7),selected(12)]){
  const cancels=[],g=createSoccerGestureRecognizer({thresholds:contract.gesture_thresholds,kids:profile,onCancel:kind=>cancels.push(kind)});
  g.setEnabled(true);g.setState('attack',['stick','kick','pass']);assert.ok(g.beginStick(11,50,50,rect,0));g.move(11,80,50,30,[]);
  assert.ok(g.begin('kick',12,240,40,action,31));assert.ok(g.sample(1,40).kickHeld);g.cancelPointer(12);assert.ok(!g.sample(1,50).kickHeld);
  assert.equal(g.sample(1,50).moveX>0,Boolean(profile?.strength));assert.equal(cancels.at(-1),profile?.strength?'kick':undefined);g.reset();assert.equal(g.sample(1,60).moveX,0);
 }
});

test('wiring: read once per session from the address, nothing from design/kids-controls-v1, in the offline shell',()=>{
 for(const f of ['hoops-session.mjs','soccer-session.mjs','hoops-engine.mjs','soccer.mjs']){const src=read('minigames/'+f);assert.doesNotMatch(src,/design\/kids-controls/,f);}
 assert.match(read('minigames/hoops-session.mjs'),/const kids=kidsControls\(searchFor\(ctx\)\);/);assert.match(read('minigames/soccer-session.mjs'),/const kids=kidsControls\(searchFor\(ctx\)\);/);
 assert.doesNotMatch(read('minigames/kids-controls.mjs'),/localStorage|fetch\(|sendBeacon/,'the age is not stored or sent');
 const manifest=json('offline-manifest.json');for(const f of ['minigames/kids-controls.mjs','minigames/kids-controls.css'])assert.ok(manifest.shell.includes(f),f);
});
