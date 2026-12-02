// node compare.mjs off.json[,off2.json] on.json[,on2.json]
import {readFileSync} from 'node:fs';
const load=list=>list.split(',').flatMap(f=>JSON.parse(readFileSync(f,'utf8')).runs);
const off=load(process.argv[2]),on=load(process.argv[3]);
const TUNED={tennis:[30],alpineRush:[3],islandRacing:[15,30],navalDuel:[15]};
const NAME={tennis:'טניס',alpineRush:'סקי',islandRacing:'מרוצים',navalDuel:'ספינות'};
function wilson(k,n,z=1.96){if(!n)return[0,0];const p=k/n,d=1+z*z/n,c=p+z*z/(2*n),m=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n));return[(c-m)/d,(c+m)/d];}
const pct=x=>Math.max(0,x*100).toFixed(1)+'%';
const key=r=>[r.game,r.stage,r.age].join('/');
const cells=new Map();
for(const [arm,runs] of [['off',off],['on',on]])for(const r of runs){const k=key(r);if(!cells.has(k))cells.set(k,{game:r.game,stage:r.stage,age:r.age,off:new Map(),on:new Map()});cells.get(k)[arm].set(r.seed,r);}
const rows=[...cells.values()].sort((a,b)=>a.game.localeCompare(b.game)||a.stage-b.stage||a.age-b.age);
let same=0,pairs=0,diffCtrl=[],errors=0;
console.log('| משחק | שלב | גיל | מכוון | בלי דגל | וילסון 95% | עם דגל | וילסון 95% | זהה לפי זרע |');
console.log('|---|---|---|---|---|---|---|---|---|');
for(const c of rows){
 const tuned=TUNED[c.game]?.includes(c.stage);
 const seeds=[...new Set([...c.off.keys(),...c.on.keys()])].sort((a,b)=>a-b);
 const w=m=>[...m.values()].filter(r=>r.outcome==='win').length;
 for(const m of [c.off,c.on])for(const r of m.values())if(!['win','loss','timeout'].includes(r.outcome))errors++;
 let ident=0;for(const s of seeds){const a=c.off.get(s),b=c.on.get(s);if(!a||!b)continue;pairs++;const eq=a.outcome===b.outcome&&a.seconds===b.seconds&&a.reason===b.reason&&JSON.stringify(a.details)===JSON.stringify(b.details);if(eq){ident++;same++;}else if(!tuned)diffCtrl.push(key(c)+'#'+s);}
 const [nOff,nOn]=[c.off.size,c.on.size],[kOff,kOn]=[w(c.off),w(c.on)];
 const wo=wilson(kOff,nOff),wn=wilson(kOn,nOn);
 console.log(`| ${NAME[c.game]||c.game} | ${c.stage} | ${c.age} | ${tuned?'כן':'—'} | ${kOff}/${nOff} | ${pct(wo[0])}–${pct(wo[1])} | ${kOn}/${nOn} | ${pct(wn[0])}–${pct(wn[1])} | ${ident}/${Math.min(nOff,nOn)} |`);
}
console.log(`\npairs ${pairs}, identical ${same}, non-identical control pairs ${diffCtrl.length}${diffCtrl.length?': '+diffCtrl.join(' '):''}, bad outcomes ${errors}`);
