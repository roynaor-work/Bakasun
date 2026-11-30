// SPDX-License-Identifier: CC0-1.0
// Native-key FK diagnostic contact sheets. Four fixed views and eight keys per clip.
import fs from 'node:fs/promises';
import path from 'node:path';
import {fk,rotate,add} from '../runtime/math.mjs';
const esc = x => String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const views=[['Front',0],['Left side',Math.PI/2],['Back',Math.PI],['Three quarter',Math.PI/4]];
const segments=[['Hips','Spine',.18,'#0894ab'],['Spine','Chest',.23,'#0894ab'],['Chest','Neck',.20,'#0894ab'],['Neck','Head',.07,'#a1673e'],
  ...['Left','Right'].flatMap(s=>[[s+'Arm',s+'ForeArm',.095,'#a1673e'],[s+'ForeArm',s+'Hand',.07,'#a1673e'],[s+'UpLeg',s+'Leg',.13,'#173149'],[s+'Leg',s+'Foot',.085,'#a1673e']])];
const n=x=>Number(x.toFixed(3));

export async function sheets(motions,baseDir) {
  const target=path.join(baseDir,'verification','sheets');await fs.mkdir(target,{recursive:true});
  const outputs=[];
  for(const clip of motions.clips){
    const selected=Array.from({length:8},(_,i)=>clip.frames[Math.round(i*(clip.frames.length-1)/7)]),all=selected.map(f=>fk(f));
    const width=1440,height=1042,cellW=180,cellH=238;
    const svg=[`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="#0c1520"/><g font-family="sans-serif" fill="#e7eef5"><text x="20" y="28" font-size="20">${esc(clip.id)} · canonical18 · 30 Hz · original FK diagnostic</text><text x="20" y="49" font-size="12" fill="#9eafbf">Eight native frames, four fixed orthographic views. Green soles indicate declared support. Same world framing within each row.</text>`];
    for(let row=0;row<views.length;row++){
      const [label,angle]=views[row],project=p=>[Math.cos(angle)*p[0]-Math.sin(angle)*p[2],p[1]+.12*(Math.sin(angle)*p[0]+Math.cos(angle)*p[2])];
      const projected=all.flatMap(w=>Object.values(w).map(b=>project(b.position))),pathProjected=clip.path.samples.map(p=>project([p[0],0,p[1]]));
      const minX=Math.min(...projected.map(p=>p[0]),...pathProjected.map(p=>p[0]))-.25,maxX=Math.max(...projected.map(p=>p[0]),...pathProjected.map(p=>p[0]))+.25;
      const minY=Math.min(0,...projected.map(p=>p[1]))-.14,maxY=Math.max(...projected.map(p=>p[1]))+.18;
      const scale=Math.min((cellW-22)/(maxX-minX),(cellH-48)/(maxY-minY));
      for(let col=0;col<8;col++){
        const f=selected[col],w=all[col],left=col*cellW,top=70+row*cellH;
        const p=v=>{const q=project(v);return [left+cellW/2+(q[0]-(minX+maxX)/2)*scale,top+cellH-26-(q[1]-minY)*scale];};
        const poly=points=>points.map(v=>p(v).map(n).join(',')).join(' ');
        svg.push(`<rect x="${left+3}" y="${top}" width="${cellW-6}" height="${cellH-3}" rx="6" fill="#111f2c" stroke="#203446"/><text x="${left+9}" y="${top+16}" font-size="10" fill="#91a7bc">${label} · ${f.time.toFixed(3)} s</text><clipPath id="cell-${row}-${col}"><rect x="${left+4}" y="${top+23}" width="${cellW-8}" height="${cellH-48}"/></clipPath><g clip-path="url(#cell-${row}-${col})">`);
        for(let v=-4;v<=4;v++){const a=p([v*.5,0,-4]),b=p([v*.5,0,4]),c=p([-4,0,v*.5]),d=p([4,0,v*.5]);svg.push(`<path d="M${a.map(n)}L${b.map(n)}M${c.map(n)}L${d.map(n)}" fill="none" stroke="#1b3041" stroke-width=".65"/>`);}
        svg.push(`<polyline points="${poly(clip.path.samples.map(q=>[q[0],.002,q[1]]))}" fill="none" stroke="#8b83cc" stroke-width="1.3" stroke-dasharray="3 3"/>`);
        for(const [a,b,r,color]of segments){const u=p(w[a].position),v=p(w[b].position);svg.push(`<line x1="${n(u[0])}" y1="${n(u[1])}" x2="${n(v[0])}" y2="${n(v[1])}" stroke="${color}" stroke-width="${n(r*scale)}" stroke-linecap="round"/>`);}
        const h=p(add(w.Head.position,rotate(w.Head.rotation,[0,.025,0])));svg.push(`<circle cx="${n(h[0])}" cy="${n(h[1])}" r="${n(.106*scale)}" fill="#a1673e"/>`);
        for(const side of ['Left','Right']){
          const bone=side+'Foot',foot=w[bone],active=clip.supports.some(s=>s.bone===bone&&f.time>=s.start-1e-6&&f.time<=s.end+1e-6);
          const corners=[[-.055,-.08,-.08],[.055,-.08,-.08],[.055,-.08,.16],[-.055,-.08,.16]].map(v=>add(foot.position,rotate(foot.rotation,v)));
          svg.push(`<polygon points="${poly(corners)}" fill="${active?'#58df9b':'#e2ebf2'}" stroke="#0b1820" stroke-width="1.2"/>`);
          const hand=p(w[side+'Hand'].position);svg.push(`<circle cx="${n(hand[0])}" cy="${n(hand[1])}" r="${n(.037*scale)}" fill="#ba8051"/>`);
        }
        const root=p(f.root??[0,0,0]);svg.push(`<circle cx="${n(root[0])}" cy="${n(root[1])}" r="2.5" fill="#edb85b"/>`);
        const ix=clip.frames.indexOf(f),speed=clip.path.speeds[ix]??0;svg.push(`</g><text x="${left+9}" y="${top+cellH-10}" font-size="10" fill="#afc2d2">${speed.toFixed(2)} m/s · frame ${ix}</text>`);
      }
    }
    svg.push('<text x="20" y="1030" font-size="11" fill="#90a6b9">Contact sheet generated from exported native poses. It is a geometry diagnostic, not a game render or an independent slip measurement.</text></g></svg>');
    const file=path.join(target,clip.id+'.svg');await fs.writeFile(file,svg.join('\n')+'\n');outputs.push(file);
  }
  return outputs;
}
