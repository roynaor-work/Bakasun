// Sports HUD "arena board" (?sportsHud=1, off by default): the arena direction of the Codex package
// workout/island/design/sports-hud-redesign-v1, wired into basketball and soccer without importing from design/.
// Off = the sessions never mount it and the soccer controls contract is the file's, object for object.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {sportsHudOn,aimAngle,hoopsHudModel,soccerHudModel,sportsHudSoccerContract,sportsHudCss} from '../workout/island/minigames/sports-hud.mjs';
import {meterModel} from '../workout/island/minigames/hoops-v250.mjs';

const island=new URL('../workout/island/',import.meta.url),read=p=>readFileSync(new URL(p,island),'utf8');
const config=JSON.parse(read('data/config.json')).minigames;

test('the flag: only ?sportsHud=1 turns it on',()=>{
 for(const q of ['','?dev=1','?sportsHud=0','?sportsHud=true','?sportsHud=2','?kidsControls=1'])assert.equal(sportsHudOn(q),false,q);
 for(const q of ['?sportsHud=1','?dev=1&sportsHud=1'])assert.equal(sportsHudOn(q),true,q);
 assert.match(sportsHudCss,/minigames\/sports-hud\.css$/);
});

test('the aim arrow angle: atan2(dx,-dy) in degrees, hidden for missing or equal points',()=>{
 assert.equal(aimAngle({x:0,y:0},{x:0,y:-10}),0);assert.equal(aimAngle({x:0,y:0},{x:10,y:0}),90);assert.equal(aimAngle({x:0,y:0},{x:-10,y:0}),-90);
 assert.equal(aimAngle({x:5,y:5},{x:6,y:6}),null);assert.equal(aimAngle(null,{x:1,y:1}),null);assert.equal(aimAngle({x:NaN,y:0},{x:9,y:9}),null);
});

test('basketball: the board shows the snapshot as it is, the gauge is the engine\'s own meter model',()=>{
 const balance=config.streetSlam;
 const s={score:[12,9],teamFouls:[2,4],possession:1,quarter:3,overtime:0,shotClock:4.2,shotClockOn:true,phase:'live',players:[],dir:[1,-1],special:{v:.4,ready:false}};
 const idle={x:1,z:2,team:0,act:null,hasBall:false,boost:.3,boostLocked:true};
 const m=hoopsHudModel(s,idle,{clock:'4:05',balance,rim:{x:6,y:3,z:0},project:null,special:true});
 assert.deepEqual(m.score,[12,9]);assert.deepEqual(m.fouls,[2,4]);assert.equal(m.possession,1);assert.equal(m.clock,'4:05');
 assert.deepEqual(m.period,{count:4,current:3,overtime:0});assert.deepEqual(m.shotClock,{text:'5',low:true,hidden:false});
 assert.deepEqual(m.energy,{value:.3,locked:true});assert.deepEqual(m.special,{value:.4,ready:false});assert.equal(m.gauge,null,'no gauge without a held shot');
 assert.equal(hoopsHudModel(s,idle,{clock:'',balance,special:false}).special,null,'no special meter when the special flag is off');
 const shooter={...idle,act:'shoot',hasBall:true,shotHeld:true,shotType:'jump',actT:.5};
 const rel=balance.anim.jump?.release||0.8,want=meterModel(.5,rel,balance.shot);
 const project=(x,y,z)=>({x:400+x*10,y:300-z*10-y*5});
 const g=hoopsHudModel(s,shooter,{clock:'',balance,rim:{x:6,y:3,z:0},project}).gauge;
 assert.equal(g.kind,'timing');assert.equal(g.value,want.marker);assert.deepEqual(g.good,want.yellow);assert.deepEqual(g.ideal,want.green);assert.equal(typeof g.aim,'number');
 // a view that hands back one shared vector must not turn the arrow into a zero-length one
 const shared={x:0,y:0},reuse=(x,y,z)=>{shared.x=400+x*10;shared.y=300-z*10-y*5;return shared;};
 assert.equal(hoopsHudModel(s,shooter,{clock:'',balance,rim:{x:6,y:3,z:0},project:reuse}).gauge.aim,g.aim);
});

test('soccer: half steps, stamina and the kick or pass power gauge',()=>{
 const balance=config.soccer;
 const s={half:2,sprint:{value:30,capacity:120,locked:false},charging:true,chargeKind:'shot',charge:balance.physics.chargeSeconds/2,attackDir:1,ball:{x:0,z:0}};
 const m=soccerHudModel(s,{score:[1,0],clock:'03:10',objective:{current:2,target:3,complete:false},balance,screenPoint:(x,y,z)=>({x:422+x*5,y:300-y*20+z*5,front:true}),pitch:balance.pitch});
 assert.deepEqual(m.period,{count:2,current:2,overtime:0});assert.deepEqual(m.energy,{value:.25,locked:false});assert.equal(m.gauge.kind,'power');assert.equal(m.gauge.value,.5);assert.equal(m.gauge.pass,false);assert.equal(typeof m.gauge.aim,'number');
 assert.equal(soccerHudModel({...s,charging:false},{score:[0,0],clock:'',objective:null,balance}).gauge,null);
 const pass=soccerHudModel({...s,chargeKind:'pass',charge:balance.passing.chargeSeconds*2},{score:[0,0],clock:'',objective:null,balance}).gauge;
 assert.equal(pass.pass,true);assert.equal(pass.value,1);assert.equal(pass.aim,null,'no arrow on a pass');
});

test('soccer contract: only the pause slot changes side, and only in the copy',()=>{
 const data={tactics:{},controls:{layouts:{'844x390':{viewport:{width:844,height:390},slots:{pause:{anchor_x:'left',anchor_y:'top',offset_x:12,offset_y:12,width:56,height:56},primary:{anchor_x:'right',anchor_y:'bottom',offset_x:12,offset_y:12,width:80,height:80}}},'390x844':{slots:{primary:{anchor_x:'right'}}}}}};
 const before=structuredClone(data),out=sportsHudSoccerContract(data);
 assert.deepEqual(data,before,'the source is not mutated');
 assert.equal(out.controls.layouts['844x390'].slots.pause.anchor_x,'right');
 assert.deepEqual({...out.controls.layouts['844x390'].slots.pause,anchor_x:'left'},before.controls.layouts['844x390'].slots.pause);
 assert.equal(out.controls.layouts['844x390'].slots.primary,data.controls.layouts['844x390'].slots.primary);
 assert.equal(out.controls.layouts['390x844'],data.controls.layouts['390x844']);assert.equal(out.tactics,data.tactics);
});

test('wiring: both sessions mount it only behind the flag, nothing comes from design/, and it is in the offline shell',()=>{
 const hoops=read('minigames/hoops-session.mjs'),soccer=read('minigames/soccer-session.mjs'),hud=read('minigames/sports-hud.mjs'),css=read('minigames/sports-hud.css');
 assert.match(hoops,/const sportsHud=sportsHudOn\(\)\?mountSportsHud\(/);assert.match(hoops,/if\(sportsHud\)sportsHud\.update\(hoopsHudModel\(/);
 assert.match(soccer,/const sportsHud=sportsHudOn\(\)&&/);assert.match(soccer,/if\(sportsHud\)\{/);assert.match(soccer,/contracts=sportsHud\?sportsHudSoccerContract\(data\):data;/);
 for(const [name,src] of [['hoops',hoops],['soccer',soccer],['hud',hud]])assert.doesNotMatch(src,/from\s+['"][^'"]*design\//,name+' imports nothing from design/');
 assert.doesNotMatch(css,/(url\(|@import)[^;]*design\//,"the stylesheet loads nothing from design/");
 for(const rule of css.replace(/\/\*[\s\S]*?\*\//g,"").match(/[^{}]+\{/g))assert.match(rule.trim(),/^(@container|\.game-screen\[data-(game|sports-hud))/,'every rule is scoped to the flagged screen: '+rule.trim().slice(0,80));
 const manifest=JSON.parse(read('offline-manifest.json'));for(const f of ['minigames/sports-hud.mjs','minigames/sports-hud.css'])assert.ok(manifest.shell.includes(f),f);
});
