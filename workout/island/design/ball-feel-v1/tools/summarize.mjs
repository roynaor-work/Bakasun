import {readFile,writeFile,readdir,stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const root=new URL('../',import.meta.url),verification=new URL('verification/',root);
const data=JSON.parse(await readFile(new URL('performance.json',verification),'utf8'));
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
const quantile=(a,p)=>{const s=[...a].sort((x,y)=>x-y),at=(s.length-1)*p,lo=Math.floor(at),hi=Math.ceil(at);return s[lo]+(s[hi]-s[lo])*(at-lo);};
const stats=a=>({mean:mean(a),median:quantile(a,.5),p95:quantile(a,.95)});
const result={method:data.method,measured:[],estimates:[],assumptions:{cpuMultiplier:4,drawRatio:.25,
  explanation:'Planning hypothesis only: phone JS costs 4x the measured browser JS delta; hardware drawing costs 0.25x the SwiftShader draw-wall delta. No phone calibration. Draw wall includes CPU submission and driver completion, so this may double count some CPU.'}};
for(const sport of ['hoops','soccer']) {
  const rows=data.rows.filter(r=>r.sport===sport),pairDeltas=[];
  for(const enabled of [false,true]) {
    const selected=rows.filter(r=>r.enabled===enabled);
    result.measured.push({sport,enabled,frames:selected.reduce((s,r)=>s+r.draw.length,0),cpu:stats(selected.flatMap(r=>r.cpu)),draw:stats(selected.flatMap(r=>r.draw)),total:stats(selected.flatMap(r=>r.total)),
      batchCpu:stats(selected.map(r=>r.updateBatchMs)),calls:selected[0].scene.calls,triangles:selected[0].scene.triangles,lines:selected[0].scene.lines});
  }
  for(let i=0;i<rows.length;i+=2) {
    const a=rows[i].enabled?rows[i]:rows[i+1],b=rows[i].enabled?rows[i+1]:rows[i];
    pairDeltas.push({cpu:a.updateBatchMs-b.updateBatchMs,draw:quantile(a.draw,.5)-quantile(b.draw,.5),drawMean:mean(a.draw)-mean(b.draw)});
  }
  const cpu=quantile(pairDeltas.map(d=>d.cpu),.5),draw=quantile(pairDeltas.map(d=>d.draw),.5);
  const values=[.25,.5,1].map(ratio=>({ratio,estimatedExtraMs:4*Math.max(0,cpu)+ratio*Math.max(0,draw)}));
  result.estimates.push({sport,pairDeltas,medianCpuDelta:cpu,medianDrawDelta:draw,
    sensitivity:values,passesPlanningTarget:values[0].estimatedExtraMs<=.5,
    maxRatioForHalfMs:draw>0?Math.max(0,(.5-4*Math.max(0,cpu))/draw):null});
}
await writeFile(new URL('performance-summary.json',verification),JSON.stringify(result,null,2)+'\n');
let md='| משחק | מצב | עדכון חציון / P95 מ״ש | ציור חציון / P95 מ״ש | סך חציון / P95 מ״ש | קריאות | משולשים / מקטעי קו |\n|---|---|---:|---:|---:|---:|---:|\n';
const pair=v=>`${v.median.toFixed(3)} / ${v.p95.toFixed(3)}`;
for(const r of result.measured)md+=`| ${r.sport==='hoops'?'כדורסל':'כדורגל'} | ${r.enabled?'אחרי':'לפני'} | ${pair(r.cpu)} | ${pair(r.draw)} | ${pair(r.total)} | ${r.calls} | ${r.triangles} / ${r.lines} |\n`;
md+='\n| משחק | הפרש עדכון מזווג | הפרש ציור מזווג | אומדן יחס 0.25 | אומדן יחס 0.5 | אומדן יחס 1 |\n|---|---:|---:|---:|---:|---:|\n';
for(const r of result.estimates)md+=`| ${r.sport==='hoops'?'כדורסל':'כדורגל'} | ${r.medianCpuDelta.toFixed(4)} | ${r.medianDrawDelta.toFixed(3)} | ${r.sensitivity.map(v=>v.estimatedExtraMs.toFixed(3)).join(' | ')} |\n`;
await writeFile(new URL('performance-tables.md',verification),md);
const files=[];
async function walk(url,prefix=''){for(const entry of await readdir(url,{withFileTypes:true})){const next=new URL(entry.name+(entry.isDirectory()?'/':''),url);if(entry.isDirectory())await walk(next,prefix+entry.name+'/');else if(prefix+entry.name!=='verification/package.json'){
  const buffer=await readFile(next);files.push({path:prefix+entry.name,bytes:buffer.length,sha256:createHash('sha256').update(buffer).digest('hex')});}}}
await walk(root);files.sort((a,b)=>a.path.localeCompare(b.path));
const runtime=files.filter(f=>['atlas.mjs','ball-feel.mjs','nets.mjs'].includes(f.path));
const manifest={base:'54a94b1c17751b88581f8c91a0cc8697e1498e49',firstPush:'a08d61c6',files:files.length+1,bytes:0,runtimeCodeBytes:runtime.reduce((s,x)=>s+x.bytes,0),
  newDownloadedAssetBytes:0,generatedAtlasRGBABytes:32768,assetBudgetBytes:300000,fileLimit:50,totalLimitBytes:5000000,
  hashesExclude:'verification/package.json itself',entries:files};
const packageFile=new URL('package.json',verification);
for(let i=0;i<3;i++){await writeFile(packageFile,JSON.stringify(manifest,null,2)+'\n');manifest.bytes=files.reduce((s,f)=>s+f.bytes,0)+(await stat(packageFile)).size;}
await writeFile(packageFile,JSON.stringify(manifest,null,2)+'\n');
if(manifest.files>50||manifest.bytes>5000000||manifest.runtimeCodeBytes>300000)throw Error('Package exceeds a requested cap');
console.log(JSON.stringify({measured:result.measured.map(r=>({sport:r.sport,enabled:r.enabled,draw:r.draw,cpu:r.batchCpu})),estimates:result.estimates,files:manifest.files,bytes:manifest.bytes,runtimeCodeBytes:manifest.runtimeCodeBytes},null,2));
