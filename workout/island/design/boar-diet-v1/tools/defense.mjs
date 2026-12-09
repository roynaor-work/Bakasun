/** Original CC0 offline GLB reduction. Run from any directory; no downloads. */
import fs from 'node:fs/promises';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {simplifyGeometry} from './qem.mjs';

const root = path.resolve(import.meta.dirname, '..');
const sourceRoot = path.resolve(root, '../defense-v7/models');
const temp = '/tmp/boar-diet-defense';
export const defenseIds = ['boar-amber','boar-ash','boar-striped','guard-ranger','guard-lookout','guard-keeper','alien-boss','farm-island','crop-patch','farm-shelter','guard-station','island-palm'];
const components = {SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16};
const types = {5120:Int8Array,5121:Uint8Array,5122:Int16Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array};
const digest = b => createHash('sha256').update(b).digest('hex');
function parse(blob) {
  if (blob.readUInt32LE(0)!==0x46546c67 || blob.readUInt32LE(4)!==2 || blob.readUInt32LE(8)!==blob.length) throw Error('Invalid GLB');
  const jsonLength=blob.readUInt32LE(12);
  return {json:JSON.parse(blob.subarray(20,20+jsonLength)),bin:blob.subarray(28+jsonLength)};
}
function accessor(doc,id,normalized=true) {
  const a=doc.json.accessors[id],v=doc.json.bufferViews[a.bufferView],Type=types[a.componentType],width=Type.BYTES_PER_ELEMENT,n=components[a.type];
  const stride=v.byteStride||n*width,start=(v.byteOffset||0)+(a.byteOffset||0),values=[];
  for(let i=0;i<a.count;i++)for(let j=0;j<n;j++) {
    const bytes=doc.bin.subarray(start+i*stride+j*width,start+i*stride+(j+1)*width);
    let value=new Type(Uint8Array.from(bytes).buffer)[0];
    if(normalized&&a.normalized&&a.componentType!==5126){const signed=a.componentType===5120||a.componentType===5122;value=signed?Math.max(-1,value/(2**(width*8-1)-1)):value/(2**(width*8)-1);}
    values.push(value);
  }
  return values;
}
function appendAccessor(doc,template,values,componentType=5126) {
  const Type=types[componentType],data=Buffer.from(new Type(values).buffer),offset=(doc.bin.length+3)&~3;
  doc.bin=Buffer.concat([doc.bin,Buffer.alloc(offset-doc.bin.length),data]);
  const a={...template,componentType,count:values.length/components[template.type],bufferView:doc.json.bufferViews.length};
  delete a.byteOffset;delete a.sparse;delete a.normalized;
  if(componentType!==5126&&template.normalized)a.normalized=true;
  if(template.type==='VEC3'&&template.min&&template.max){a.min=[0,1,2].map(axis=>Math.min(...values.filter((_,i)=>i%3===axis)));a.max=[0,1,2].map(axis=>Math.max(...values.filter((_,i)=>i%3===axis)));}
  else{delete a.min;delete a.max;}
  doc.json.bufferViews.push({buffer:0,byteOffset:offset,byteLength:data.length});
  doc.json.accessors.push(a);return doc.json.accessors.length-1;
}
function triangleCount(doc) {return doc.json.meshes.reduce((sum,m)=>sum+m.primitives.reduce((s,p)=>s+(p.indices!==undefined?doc.json.accessors[p.indices].count:doc.json.accessors[p.attributes.POSITION].count)/3,0),0);}
function protectFeatures(input,skin,threshold,preserveSnout=false) {
  const count=input.positions.length/3,parent=Array.from({length:count},(_,i)=>i);
  const find=i=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;};
  const join=(a,b)=>{a=find(a);b=find(b);if(a!==b)parent[b]=a;};
  for(let i=0;i<input.indices.length;i+=3){join(input.indices[i],input.indices[i+1]);join(input.indices[i],input.indices[i+2]);}
  const sizes=new Map();for(let i=0;i<input.indices.length;i+=3){const key=find(input.indices[i]);sizes.set(key,(sizes.get(key)||0)+1);}
  const front=new Map();for(let i=0;i<count;i++){const key=find(i);front.set(key,Math.max(front.get(key)??-Infinity,input.positions[i*3+2]));}
  return Array.from({length:count},(_,i)=>{
    const small=(sizes.get(find(i))||0)<=threshold || preserveSnout&&(front.get(find(i))??-Infinity)>.70;
    return (small?'protected:'+i:'surface')+(skin?'|'+skin.joints.slice(i*4,i*4+4).join(',')+'|'+skin.weights.slice(i*4,i*4+4).join(','):'');
  });
}
function compact(doc) {
  const used=new Set(),references=[];
  const ref=(object,key)=>{if(object[key]!==undefined){used.add(object[key]);references.push([object,key]);}};
  for(const mesh of doc.json.meshes)for(const p of mesh.primitives){ref(p,'indices');for(const key of Object.keys(p.attributes))ref(p.attributes,key);for(const target of p.targets||[])for(const key of Object.keys(target))ref(target,key);}
  for(const skin of doc.json.skins||[])ref(skin,'inverseBindMatrices');
  for(const animation of doc.json.animations||[])for(const sampler of animation.samplers){ref(sampler,'input');ref(sampler,'output');}
  const ids=[...used].sort((a,b)=>a-b),remap=new Map(ids.map((id,i)=>[id,i]));
  for(const [o,key]of references)o[key]=remap.get(o[key]);doc.json.accessors=ids.map(id=>doc.json.accessors[id]);
  const views=new Set(doc.json.accessors.map(a=>a.bufferView).filter(x=>x!==undefined));
  for(const image of doc.json.images||[])if(image.bufferView!==undefined)views.add(image.bufferView);
  const chunks=[],viewMap=new Map(),newViews=[];let offset=0;
  for(const id of [...views].sort((a,b)=>a-b)){
    const view=doc.json.bufferViews[id],aligned=(offset+3)&~3;
    if(aligned>offset)chunks.push(Buffer.alloc(aligned-offset));offset=aligned;
    chunks.push(doc.bin.subarray(view.byteOffset||0,(view.byteOffset||0)+view.byteLength));
    viewMap.set(id,newViews.length);newViews.push({...view,buffer:0,byteOffset:offset});offset+=view.byteLength;
  }
  for(const a of doc.json.accessors)if(a.bufferView!==undefined)a.bufferView=viewMap.get(a.bufferView);
  for(const image of doc.json.images||[])if(image.bufferView!==undefined)image.bufferView=viewMap.get(image.bufferView);
  doc.json.bufferViews=newViews;doc.bin=Buffer.concat(chunks);
}
function encode(doc) {
  compact(doc);const binary=Buffer.concat([doc.bin,Buffer.alloc((-doc.bin.length)&3)]);
  doc.json.buffers=[{byteLength:binary.length}];
  const text=Buffer.from(JSON.stringify(doc.json)),json=Buffer.concat([text,Buffer.alloc((-text.length)&3,32)]);
  const header=Buffer.alloc(20);header.writeUInt32LE(0x46546c67,0);header.writeUInt32LE(2,4);header.writeUInt32LE(28+json.length+binary.length,8);header.writeUInt32LE(json.length,12);header.writeUInt32LE(0x4e4f534a,16);
  const bh=Buffer.alloc(8);bh.writeUInt32LE(binary.length,0);bh.writeUInt32LE(0x004e4942,4);return Buffer.concat([header,json,bh,binary]);
}
async function reduce(id,{aggressive=false}={}) {
  const original=await fs.readFile(path.join(sourceRoot,id+'.glb'));
  const baseline=await fs.readFile(path.join(temp,id+'.glb'));
  const doc=parse(baseline),before=triangleCount(doc),stats=[];
  const imageBytes=(doc.json.images||[]).reduce((sum,image)=>sum+(image.bufferView!==undefined?doc.json.bufferViews[image.bufferView].byteLength:0),0);
  // The first skinned candidates lost faces and shoes in the actual captures.
  // Keep all guard topology and attributes exactly; only remove compression.
  const protectedGuard = !aggressive && ['guard-ranger','guard-lookout','guard-keeper'].includes(id);
  const protectedCrop = !aggressive && id==='crop-patch';
  for(const mesh of doc.json.meshes)for(const p of mesh.primitives){
    if(protectedGuard){stats.push({mesh:mesh.name||'',skinned:true,protected:true,beforeTriangles:doc.json.accessors[p.indices].count/3,afterTriangles:doc.json.accessors[p.indices].count/3,reason:'First candidate lost faces and shoes in captured detail and distance comparisons; retain complete topology'});continue;}
    if(protectedCrop){stats.push({mesh:mesh.name||'',skinned:false,protected:true,beforeTriangles:doc.json.accessors[p.indices].count/3,afterTriangles:doc.json.accessors[p.indices].count/3,reason:'Captured crop candidate lost orange corn cobs and food recognition; retain complete topology'});continue;}
    if(p.targets?.length)throw Error('Morph targets require a separate policy');
    const attributes={...p.attributes},read=name=>attributes[name]===undefined?null:accessor(doc,attributes[name]);
    const input={positions:read('POSITION'),normals:read('NORMAL'),uvs:read('TEXCOORD_0'),colors:read('COLOR_0'),indices:accessor(doc,p.indices)};
    const skin=attributes.JOINTS_0!==undefined?{joints:read('JOINTS_0'),weights:read('WEIGHTS_0')}:null;
    input.featureKeys=aggressive?null:protectFeatures(input,skin,id.startsWith('boar-')?192:48,id.startsWith('boar-'));
    const result=simplifyGeometry(input,{ratio:aggressive?.015:id.startsWith('boar-')?.45:.28,minTriangles:aggressive?4:48,maxError:aggressive?Infinity:id.startsWith('boar-')?.00001:.0005,preserveBoundary:!aggressive,normalFlipCos:aggressive?-.9:.25});
    for(const [name,key]of [['POSITION','positions'],['NORMAL','normals'],['TEXCOORD_0','uvs'],['COLOR_0','colors']])if(attributes[name]!==undefined&&result[key])p.attributes[name]=appendAccessor(doc,doc.json.accessors[attributes[name]],result[key]);
    for(const name of Object.keys(attributes).filter(x=>!['POSITION','NORMAL','TEXCOORD_0','COLOR_0'].includes(x))){
      const template=doc.json.accessors[attributes[name]],old=accessor(doc,attributes[name],false),n=components[template.type];
      const values=result.sourceIndices.flatMap(source=>old.slice(source*n,source*n+n));
      p.attributes[name]=appendAccessor(doc,template,values,template.componentType);
    }
    p.indices=appendAccessor(doc,{type:'SCALAR'},result.indices,result.positions.length/3<65536?5123:5125);
    stats.push({mesh:mesh.name||'',skinned:!!skin,...result.stats});
  }
  const after=triangleCount(doc),output=encode(doc);
  const destination=aggressive?path.join(temp,'rejected-'+id+'.glb'):path.join(root,'models',id+'-diet.glb');
  await fs.writeFile(destination,output);
  return {id,source:`../defense-v7/models/${id}.glb`,output:aggressive?destination:`models/${id}-diet.glb`,beforeTriangles:before,afterTriangles:after,originalCompressedBytes:original.length,decodedBaselineBytes:baseline.length,afterBytes:output.length,embeddedImageBytesBefore:imageBytes,embeddedImageBytesAfter:imageBytes,originalSHA256:digest(original),baselineSHA256:digest(baseline),outputSHA256:digest(output),nodes:doc.json.nodes.length,skins:doc.json.skins?.length||0,animations:doc.json.animations?.map(a=>a.name)||[],stats};
}
await fs.mkdir(path.join(root,'models'),{recursive:true});await fs.mkdir(temp,{recursive:true});
if(!process.argv.includes('--no-decode'))for(const id of defenseIds)execFileSync('python3',['-B',path.join(import.meta.dirname,'decode-draco.py'),path.join(sourceRoot,id+'.glb'),path.join(temp,id+'.glb')]);
const assets=[];for(const id of defenseIds){assets.push(await reduce(id));console.log(id,assets.at(-1).beforeTriangles,'→',assets.at(-1).afterTriangles);}
const rejected=await reduce('boar-amber',{aggressive:true});
let firstCandidate=null;try{firstCandidate=JSON.parse(await fs.readFile(path.join(temp,'first-candidate.json'),'utf8'));}catch{}
let historicalRejected=[];try{historicalRejected=JSON.parse(await fs.readFile(path.join(root,'verification','defense.json'),'utf8')).rejectedFirstCandidates||[];}catch{}
const rejectedFirstCandidates=firstCandidate?.assets.filter(a=>['boar-amber','boar-ash','boar-striped','guard-ranger','guard-lookout','guard-keeper','crop-patch'].includes(a.id)).map(a=>({...a,output:null,shipped:false,verdict:a.id==='crop-patch'?'Rejected after captured orange corn cobs disappeared, reducing food recognition':a.id.startsWith('boar-')?'Rejected after captured snout lost round profile':'Rejected after captured faces and shoes lost complete surfaces'}))||historicalRejected;
const report={baseCommit:'54a94b1c17751b88581f8c91a0cc8697e1498e49',scope:'Separate defense-v7 asset pack, not the active procedural boar runtime',codec:{wasm:false,network:false,nativeLibrary:'/usr/lib/x86_64-linux-gnu/libdraco.so.8.0.0',sha256:'39597dfa95a3d9951e3c1aaffffd4962c0e476072e3ddc2bf0f74ec2c0a81aaa',limitation:'Offline build bridge uses private C++ layouts, pinned to exactly this installed binary; final assets need no codec.'},policy:{smallComponents:'All vertices in <=192-triangle boar components or <=48-triangle other components are pinned; every boar component with maximum local Z above .70 is pinned to preserve head and snout',skin:'All guard topology/attributes retained unchanged after observed first-candidate readability loss; no skinned simplification is shipped',crops:'Complete crop-patch topology and attributes retained after orange corn cobs disappeared in captured candidate',textures:'Embedded image bytes are retained unchanged; no texture reduction claimed'},assets,rejectedFirstCandidates,rejected:{...rejected,shipped:false,verdict:'aggressive experiment only; review evidence in rejected-candidates.json'}};
await fs.writeFile(path.join(root,'verification','defense.json'),JSON.stringify(report,null,2)+'\n');
