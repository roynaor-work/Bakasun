// Independent structural and delivery gates. Node built-ins only; no network or WASM.
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const repo=path.resolve(root,'../../../..');
const prefix=path.relative(repo,root).split(path.sep).join('/')+'/';
const base='54a94b1c17751b88581f8c91a0cc8697e1498e49';
const failures=[],checks=[],screenshotReferences=[];
function check(ok,message){checks.push({ok:!!ok,message});if(!ok)failures.push(message);}
function equal(a,b,message){check(JSON.stringify(a)===JSON.stringify(b),message);}
const hash=b=>createHash('sha256').update(b).digest('hex');
const git=(...args)=>execFileSync('git',args,{cwd:repo,encoding:'utf8'}).trim();
async function walk(dir){const list=[];for(const d of await fs.readdir(dir,{withFileTypes:true})){const p=path.join(dir,d.name);if(d.isDirectory())list.push(...await walk(p));else if(d.isFile())list.push(p);else check(false,`No symlink or special file: ${p}`);}return list.sort();}
const hasFile=async p=>fs.stat(p).then(x=>x.isFile()).catch(()=>false);
const required=['README.md','REPORT.md','INTEGRATION.md','LICENSES.md','tools/qem.mjs','tools/qem.test.mjs','verification/runtime.json','verification/runtime-extra.json','verification/runtime-sequence.json','verification/defense.json','verification/images.json'];
for(const name of required)check(await hasFile(path.join(root,name)),`Required file: ${name}`);
const changed=git('diff','--no-renames','--name-status',base,'--').split('\n').filter(Boolean).map(x=>x.split('\t'));
for(const [status,name]of changed)check(status==='A'&&name.startsWith(prefix),`Additions confined to delivery: ${status} ${name}`);
for(const name of git('ls-files','--others','--exclude-standard').split('\n').filter(Boolean))check(name.startsWith(prefix),`Untracked file confined to delivery: ${name}`);
check(git('merge-base',base,'HEAD')===base,'Requested base is an ancestor');

// Full accessor reader validates bounds and sparse data without a glTF library.
const components={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT2:4,MAT3:9,MAT4:16};
const componentTypes={5120:[1,'getInt8'],5121:[1,'getUint8'],5122:[2,'getInt16'],5123:[2,'getUint16'],5125:[4,'getUint32'],5126:[4,'getFloat32']};
const align4=n=>(n+3)&~3;
function layout(type,size){if(!type.startsWith('MAT'))return {offsets:Array.from({length:components[type]},(_,i)=>i*size),length:components[type]*size};const n=Number(type.slice(3)),stride=align4(n*size);return {offsets:Array.from({length:n*n},(_,i)=>Math.floor(i/n)*stride+i%n*size),length:stride*n};}
function parseGlb(bytes,label){
 if(bytes.readUInt32LE(0)!==0x46546c67||bytes.readUInt32LE(4)!==2||bytes.readUInt32LE(8)!==bytes.length)throw Error(`${label}: GLB header`);
 let json,bin=Buffer.alloc(0),offset=12;
 while(offset<bytes.length){if(offset+8>bytes.length)throw Error(`${label}: truncated chunk`);const n=bytes.readUInt32LE(offset),tag=bytes.readUInt32LE(offset+4);if(n%4||offset+8+n>bytes.length)throw Error(`${label}: invalid chunk length`);const chunk=bytes.subarray(offset+8,offset+8+n);if(tag===0x4e4f534a)json=JSON.parse(chunk.toString('utf8'));else if(tag===0x004e4942)bin=chunk;offset+=8+n;}
 if(!json)throw Error(`${label}: missing JSON`);
 const view=new DataView(bin.buffer,bin.byteOffset,bin.byteLength);
 function readView(id,byteOffset,count,type,kind){
  const bv=json.bufferViews?.[id],ct=componentTypes[kind],nc=components[type];if(!bv||!ct||!nc)throw Error(`${label}: invalid accessor format`);
  if((bv.buffer||0)!==0)throw Error(`${label}: multiple/external buffers unsupported`);
  const shape=layout(type,ct[0]),stride=bv.byteStride||shape.length,start=(bv.byteOffset||0)+byteOffset,end=count?start+(count-1)*stride+shape.length:start;
  if(!Number.isInteger(count)||count<0||byteOffset<0||stride<shape.length||end>(bv.byteOffset||0)+bv.byteLength||end>bin.length||start%ct[0])throw Error(`${label}: accessor bounds/alignment`);
  const data=new Array(count*nc);for(let i=0;i<count;i++)for(let c=0;c<nc;c++)data[i*nc+c]=view[ct[1]](start+i*stride+shape.offsets[c],true);return data;
 }
 const cache=new Map();
 function accessor(id){
  if(cache.has(id))return cache.get(id);const a=json.accessors?.[id];if(!a||!components[a.type]||!componentTypes[a.componentType])throw Error(`${label}: invalid accessor ${id}`);
  const nc=components[a.type];let data=a.bufferView===undefined?new Array(a.count*nc).fill(0):readView(a.bufferView,a.byteOffset||0,a.count,a.type,a.componentType);
  if(a.sparse){const s=a.sparse,ix=readView(s.indices.bufferView,s.indices.byteOffset||0,s.count,'SCALAR',s.indices.componentType),values=readView(s.values.bufferView,s.values.byteOffset||0,s.count,a.type,a.componentType);for(let i=0;i<s.count;i++){if(ix[i]>=a.count||i&&ix[i]<=ix[i-1])throw Error(`${label}: sparse accessor indices`);for(let c=0;c<nc;c++)data[ix[i]*nc+c]=values[i*nc+c];}}
  if(data.some(x=>!Number.isFinite(x)))throw Error(`${label}: nonfinite accessor ${id}`);cache.set(id,data);return data;
 }
 return {json,bin,accessor};
}
function imageHashes(g){return (g.json.images||[]).map(i=>{if(i.uri)return hash(Buffer.from(i.uri));const v=g.json.bufferViews[i.bufferView];return hash(g.bin.subarray(v.byteOffset||0,(v.byteOffset||0)+v.byteLength));});}
function animationData(g){return(g.json.animations||[]).map(a=>({name:a.name,channels:a.channels,samplers:a.samplers.map(s=>({interpolation:s.interpolation||'LINEAR',input:g.accessor(s.input),output:g.accessor(s.output)}))}));}
function nodeData(g){return(g.json.nodes||[]).map(n=>Object.fromEntries(['name','children','mesh','skin','translation','rotation','scale','matrix','weights'].filter(k=>n[k]!==undefined).map(k=>[k,n[k]])));}
function skinData(g){return(g.json.skins||[]).map(s=>({joints:s.joints,skeleton:s.skeleton,bind:s.inverseBindMatrices===undefined?null:g.accessor(s.inverseBindMatrices)}));}
const glbs=[];
for(const file of await walk(root))if(file.endsWith('.glb')){
 const name=path.relative(root,file);try{
  const bytes=await fs.readFile(file),g=parseGlb(bytes,name),j=g.json;
  check(!(j.extensionsUsed||[]).some(x=>/draco|meshopt/i.test(x))&&!(j.extensionsRequired||[]).some(x=>/draco|meshopt/i.test(x)),`${name}: plain glTF, no compressed geometry`);
  check(!(j.buffers||[]).some(b=>b.uri),`${name}: embedded buffer only`);
  check(!(j.images||[]).some(i=>i.uri&&!i.uri.startsWith('data:')),`${name}: no external images`);
  for(let id=0;id<(j.accessors||[]).length;id++)g.accessor(id);
  let triangles=0;
  for(const m of j.meshes||[])for(const p of m.primitives){
   check(!p.extensions?.KHR_draco_mesh_compression,`${name}: no primitive Draco`);
   const position=j.accessors[p.attributes.POSITION],n=position?.count;check(Number.isInteger(n),`${name}: POSITION exists`);
   for(const [semantic,id]of Object.entries(p.attributes))check(j.accessors[id].count===n,`${name}: ${semantic} count agrees`);
   const ix=p.indices===undefined?Array.from({length:n},(_,i)=>i):g.accessor(p.indices);check(ix.every(x=>Number.isInteger(x)&&x>=0&&x<n),`${name}: indices in bounds`);
   if((p.mode??4)===4){check(ix.length%3===0,`${name}: triangle index triples`);triangles+=ix.length/3;}
   if(p.attributes.WEIGHTS_0!==undefined){const a=j.accessors[p.attributes.WEIGHTS_0],data=g.accessor(p.attributes.WEIGHTS_0),den=a.normalized?(a.componentType===5121?255:a.componentType===5123?65535:1):1;for(let i=0;i<data.length;i+=4){const sum=(data[i]+data[i+1]+data[i+2]+data[i+3])/den;if(Math.abs(sum-1)>1e-4)throw Error(`${name}: unnormalized skin weights at ${i/4}`);}}
  }
  const baseline=path.join(process.env.BOAR_DIET_BASELINE||'/tmp/boar-diet-defense',path.basename(file).replace(/-diet\.glb$/,'.glb'));
  let compared=false;if(await hasFile(baseline)){const original=parseGlb(await fs.readFile(baseline),`baseline/${name}`);equal(nodeData(g),nodeData(original),`${name}: node hierarchy and transforms preserved`);equal(skinData(g),skinData(original),`${name}: skins and bind matrices preserved`);equal(animationData(g),animationData(original),`${name}: animation samples preserved`);equal(j.materials,original.json.materials,`${name}: materials preserved`);equal(imageHashes(g),imageHashes(original),`${name}: embedded texture bytes preserved`);compared=true;}
  glbs.push({file:name,bytes:bytes.length,sha256:hash(bytes),triangles,nodes:j.nodes?.length||0,skins:j.skins?.length||0,animations:j.animations?.length||0,baselineCompared:compared});
 }catch(e){check(false,String(e.message||e));}
}
check(glbs.length>0,'Generated GLB assets exist');
const defensePath=path.join(root,'verification','defense.json');
if(await hasFile(defensePath)){
 try{
  const data=JSON.parse(await fs.readFile(defensePath,'utf8'));equal(data.baseCommit,base,'Defense measurement uses requested base');
  for(const row of data.assets||[]){const asset=glbs.find(g=>g.file===row.output);check(asset,`Defense table output exists: ${row.id}`);if(asset){equal(asset.triangles,row.afterTriangles,`Defense table triangle count agrees: ${row.id}`);equal(asset.bytes,row.afterBytes,`Defense table byte count agrees: ${row.id}`);equal(asset.sha256,row.outputSHA256,`Defense table output signature agrees: ${row.id}`);}const original=await fs.readFile(path.resolve(root,row.source));equal(original.length,row.originalCompressedBytes,`Defense original bytes agree: ${row.id}`);equal(hash(original),row.originalSHA256,`Defense original signature agrees: ${row.id}`);}
 }catch(e){check(false,`defense.json: ${e.message}`);}
}
const plainRuntimePackPath=path.join(root,'models','runtime-pack.json');
const compressedRuntimePackPath=path.join(root,'models','runtime-pack.json.gz');
const runtimePackPath=await hasFile(compressedRuntimePackPath)?compressedRuntimePackPath:plainRuntimePackPath;
let runtimePackSummary=null;
check(await hasFile(runtimePackPath),'Runtime geometry pack exists as JSON or gzip');
if(await hasFile(runtimePackPath)){
 try{
  const packed=await fs.readFile(runtimePackPath),decoded=runtimePackPath.endsWith('.gz')?gunzipSync(packed):packed;
  const data=JSON.parse(decoded.toString('utf8'));equal(data.base,base,'Runtime geometry pack uses requested base');
  runtimePackSummary={file:path.relative(root,runtimePackPath),encoding:runtimePackPath.endsWith('.gz')?'gzip':'identity',bytes:packed.length,decodedBytes:decoded.length,sha256:hash(packed),decodedSHA256:hash(decoded),geometries:Object.keys(data.geometries||{}).length};
  check(runtimePackSummary.geometries>0,'Runtime geometry pack contains candidates');
  if(runtimePackPath.endsWith('.gz')&&await hasFile(plainRuntimePackPath))equal(hash(await fs.readFile(plainRuntimePackPath)),runtimePackSummary.decodedSHA256,'Gzip geometry pack decodes to exact source JSON');
  for(const [id,g]of Object.entries(data.geometries||{})){
   const count=g.attributes?.position?.array?.length/3;check(Number.isInteger(count),`Runtime pack POSITION count: ${id}`);
   for(const [name,a]of Object.entries(g.attributes||{}))check(Number.isInteger(a.itemSize)&&a.itemSize>0&&a.array.length===count*a.itemSize&&a.array.every(Number.isFinite),`Runtime pack finite compatible ${name}: ${id}`);
   check(g.indices?.length%3===0&&g.indices.every(i=>Number.isInteger(i)&&i>=0&&i<count),`Runtime pack triangle indices: ${id}`);
   if(g.stats?.afterTriangles!==undefined)equal(g.indices.length/3,g.stats.afterTriangles,`Runtime pack table triangle count: ${id}`);
  }
 }catch(e){check(false,`${path.basename(runtimePackPath)}: ${e.message}`);}
}

// Raster metadata is read from PNG IHDR; source metrics remain independently
// inspectable in runtime.json/images.json rather than being rewritten here.
for(const file of await walk(root)){
 if(file.endsWith('.wasm'))check(false,`No WASM file: ${file}`);
 if(file.endsWith('.png')){const b=await fs.readFile(file);check(b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])),`PNG signature: ${path.basename(file)}`);if(/(?:before|after)\.png$/.test(file))equal([b.readUInt32BE(16),b.readUInt32BE(20)],[844,390],`Paired screenshot dimensions: ${path.basename(file)}`);}
 if(/\.(?:md|mjs|js|html|json|py|cpp)$/.test(file)){const text=await fs.readFile(file,'utf8');check(!/[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff]/u.test(text),`No Arabic text: ${path.relative(root,file)}`);if(file.endsWith('.md'))check(!text.split('\n').some(s=>/[\u0590-\u05ff]/u.test(s)&&s.includes('!')),`No exclamation in Hebrew prose: ${path.relative(root,file)}`);if(/\.(?:mjs|js|html)$/.test(file))check(!/(?:from\s*|import\s*\(|src\s*=\s*)['"]https?:\/\//.test(text),`No remote script import: ${path.relative(root,file)}`);}
}
for(const [file,validate]of [
 ['runtime.json',data=>{equal(data.base,base,'Runtime measurement uses requested base');const rows=data.rows||[];check(rows.length>=3,'Runtime includes multiple gameplay/character/boss cases');for(const row of rows){check(!(row.errors?.length||row.denied?.length||row.missing?.length),`Runtime ${row.scenario?.id}: no browser/request errors`);check(row.camera?.before&&row.camera?.after,`Runtime ${row.scenario?.id}: both camera records exist`);if(row.camera?.before&&row.camera?.after)equal(row.camera.before,row.camera.after,`Runtime ${row.scenario?.id}: identical camera`);check(Number.isFinite(row.metrics?.mae)&&Number.isFinite(row.metrics?.waterMae),`Runtime ${row.scenario?.id}: finite frame and water difference`);screenshotReferences.push(...Object.values(row.screenshots||{}));}const means=rows.map(r=>r.after?.all?.triangles).filter(Number.isFinite);check(means.length===rows.length,'Runtime all-pass triangle counts complete');if(means.length){const mean=means.reduce((a,b)=>a+b,0)/means.length;check(mean<90000,`Runtime measured mean all-pass triangles ${mean} < 90000`);if(data.summary?.meanAfterTriangles!==undefined)check(Math.abs(data.summary.meanAfterTriangles-mean)<1e-6,'Runtime summary agrees with raw samples');}}],
 ['images.json',data=>{equal(data.baseCommit,base,'Defense image measurement uses requested base');check(!(data.blockedExternalRequests?.length||data.missingLocalRequests?.length||data.errors?.length),'Defense images: no external/missing/error requests');check(data.scenarios?.length>=3,'Defense images cover boars, guards and boss');for(const row of data.scenarios||[]){check(row.wasmUnavailable,`Defense ${row.id}: WASM unavailable`);check(Number.isFinite(row.metrics?.rgbMae255)&&Number.isFinite(row.metrics?.foregroundRgbMae255),`Defense ${row.id}: finite RGB and foreground difference`);screenshotReferences.push(...Object.values(row.screenshots||{}));}}]
]){const p=path.join(root,'verification',file);if(await hasFile(p)){try{validate(JSON.parse(await fs.readFile(p,'utf8')));}catch(e){check(false,`${file}: ${e.message}`);}}}
for(const name of screenshotReferences)check(typeof name==='string'&&await hasFile(path.resolve(root,'verification',name)),`Recorded screenshot exists: ${name}`);
const extraPath=path.join(root,'verification','runtime-extra.json');
if(await hasFile(extraPath)){
 try{
  const extra=JSON.parse(await fs.readFile(extraPath,'utf8'));equal(extra.base,base,'Secondary-seed measurement uses requested base');
  check(extra.seed!==4242,'Secondary-seed measurement uses another random world');
  const expected=['sourcesUnchangedDuringRun','wasmUnavailable','drawsPresent','cachedDrawsMatch','cameraUnchanged','sourceTexturesUnchanged','textureReadbackControlStable','textureHashesComplete','pixelReadsPresent','noPageErrors','noExternalRequests'];
  for(const name of expected)check(extra.checks?.[name]===true,`Secondary seed: ${name}`);
  check(!(extra.errors?.length||extra.denied?.length),'Secondary seed: no browser/request errors');
  for(const name of ['runtime-adapter.mjs','tools/runtime-policy.mjs','tools/qem.mjs','tools/project-attributes.mjs'])equal(hash(await fs.readFile(path.join(root,name))),extra.sourceHashes?.[name],`Secondary seed: current source signature ${name}`);
  equal(extra.camera?.before,extra.camera?.after,'Secondary seed: identical before/after camera');
  equal(extra.after,extra.afterCached,'Secondary seed: cached and fresh triangle counts agree');
  equal(extra.textureWarmupControl?.afterFirstRender,extra.textureWarmupControl?.afterSecondRender,'Secondary seed: texture readback stable before applying adapter');
  equal(extra.textureFingerprints?.before,extra.textureFingerprints?.after,'Secondary seed: stabilized texture contents preserved');
  check(extra.textureFingerprints?.before?.length>0&&extra.textureFingerprints.before.every(t=>t.pixelBytes>0&&typeof t.contentFNV1a32==='string'&&!t.hashError),'Secondary seed: every source texture has a pixel fingerprint');
  check(Number.isFinite(extra.after?.all?.triangles)&&extra.after.all.triangles<90000,'Secondary seed: all-pass stage triangles < 90000');
  equal(extra.waveFrames?.map(f=>f.time),[0,1,3],'Wave sampling includes fixed times 0, 1 and 3');
  for(const frame of extra.waveFrames||[])check(Number.isFinite(frame.metrics?.mae)&&Number.isFinite(frame.metrics?.waterMae)&&frame.metrics.beforeMeanRGB>0&&frame.metrics.afterMeanRGB>0,`Wave time ${frame.time}: nonempty finite image measurements`);
  check(Number.isFinite(extra.firstApplyMs)&&Number.isFinite(extra.cachedApplyMs),'Secondary seed: finite preparation timings');
 }catch(e){check(false,`runtime-extra.json: ${e.message}`);}
}
const sequencePath=path.join(root,'verification','runtime-sequence.json');
if(await hasFile(sequencePath)){
 try{
  const sequence=JSON.parse(await fs.readFile(sequencePath,'utf8')),frames=sequence.frames||[];
  equal(sequence.base,base,'Game sequence uses requested base');
  check(sequence.sourcesUnchanged===true,'Game sequence: sources unchanged while measuring');
  check(!(sequence.errors?.length||sequence.external?.length||sequence.missing?.length),'Game sequence: no browser/external/missing requests');
  equal(frames.length,24,'Game sequence has 24 frame samples');equal(sequence.samples,frames.length,'Game sequence sample count agrees');
  for(const name of ['runtime-adapter.mjs','tools/runtime-policy.mjs','tools/qem.mjs','tools/project-attributes.mjs','models/runtime-pack.json.gz'])equal(hash(await fs.readFile(path.join(root,name))),sequence.sourceHashes?.[name],`Game sequence: current source signature ${name}`);
  for(let i=0;i<frames.length;i++){
   const frame=frames[i];check(frame.cameraUnchanged&&frame.wasmUnavailable,`Game sequence frame ${i}: same camera and WASM unavailable`);
   check(frame.mode==='battle'&&frame.alive>0,`Game sequence frame ${i}: active enemies`);
   check(Math.abs(frame.time-(i+1)*.5)<1e-8,`Game sequence frame ${i}: fixed half-second sampling`);
   for(const side of ['before','after']){const f=frame[side];check(['all','main','shadow'].every(k=>Number.isInteger(f?.[k]?.triangles)&&f[k].triangles>=0),`Game sequence frame ${i}: finite ${side} triangle counts`);equal(f?.all?.triangles,(f?.main?.triangles||0)+(f?.shadow?.triangles||0),`Game sequence frame ${i}: ${side} all-pass sum agrees`);}
  }
  for(const side of ['before','after'])for(const pass of ['all','main','shadow']){
   const values=frames.map(f=>f[side][pass].triangles).sort((a,b)=>a-b),derived={mean:values.reduce((a,b)=>a+b,0)/values.length,p95:values[Math.ceil(values.length*.95)-1],max:values.at(-1)};
   equal(sequence.summary?.[side]?.[pass],derived,`Game sequence ${side}/${pass}: recomputed mean, p95 and max agree`);
  }
  check(sequence.summary?.after?.all?.mean<90000,'Game sequence measured all-pass mean < 90000');
 }catch(e){check(false,`runtime-sequence.json: ${e.message}`);}
}

// Create this result before counting, so the stated file count includes itself.
const resultPath=path.join(root,'verification','checks.json');
await fs.writeFile(resultPath,'{}\n');
let files=await walk(root),totalBytes=0;for(const f of files)totalBytes+=(await fs.stat(f)).size;
check(files.length<=80,`Package file count ${files.length} <= 80`);
const bytesExcludingResult=totalBytes-3;
const result={base,head:git('rev-parse','HEAD'),checks,failures,assets:glbs,runtimePack:runtimePackSummary,package:{files:files.length,bytes:0},notes:['All-pass frame means are derived from runtime raw scenario samples.','Texture preservation compares embedded image bytes, not GPU allocation.','Native baseline comparison requires /tmp decoded originals or BOAR_DIET_BASELINE.']};
const updateBytes=()=>{for(let i=0;i<5;i++)result.package.bytes=bytesExcludingResult+Buffer.byteLength(JSON.stringify(result,null,2)+'\n');};
updateBytes();check(result.package.bytes<40000000,'Final package bytes < 40000000');updateBytes();
await fs.writeFile(resultPath,JSON.stringify(result,null,2)+'\n');
const exactBytes=result.package.bytes;
console.log(JSON.stringify({checks:checks.length,failures,glbs:glbs.length,files:files.length,bytes:exactBytes},null,2));
if(failures.length)process.exitCode=1;
