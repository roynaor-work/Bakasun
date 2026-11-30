// SPDX-License-Identifier: CC0-1.0
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {bones} from '../runtime/rig.mjs';
import {pack} from './glb.mjs';
import {author,HEAD_LOCAL,MOUNT,ATTACH,PALM} from './author.mjs';
const base=new URL('../',import.meta.url),clips=author();
const data={version:'tennis-motion-v4',format:'soccer-clips-v13',license:'CC0-1.0',nativeRate:30,rootMotion:false,
 baseCommit:'6806a715a5507a62b6e07193e89c91b2519187be',skeleton:bones,
 axes:{up:'+Y',forward:'+Z',anatomicalLeft:'+X'},grip:{headInHand:HEAD_LOCAL,mount:MOUNT,attachment:ATTACH,palm:PALM},clips};
// Animation-only GLB: 18 canonical nodes plus the non-skeletal Ball helper.
const doc={asset:{version:'2.0',generator:'Original tennis-motion-v4 30Hz',copyright:'CC0-1.0'},scene:0,
 scenes:[{nodes:[0,18]}],nodes:bones.map(b=>({name:b.name,translation:b.rest,children:bones.map((c,i)=>c.parent===b.name?i:-1).filter(i=>i>=0)})),
 buffers:[],bufferViews:[],accessors:[],animations:[],extras:{format:data.format,nativeRate:30,canonicalBoneCount:18}};
doc.nodes.push({name:'Ball',translation:[0,-10,0]});
for(const node of doc.nodes)if(node.children?.length===0)delete node.children;
const parts=[];let offset=0;
function accessor(values,width){const bytes=Buffer.from(Float32Array.from(values).buffer),i=doc.accessors.length;
 doc.bufferViews.push({buffer:0,byteOffset:offset,byteLength:bytes.length});offset+=bytes.length;parts.push(bytes);
 const a={bufferView:doc.bufferViews.length-1,componentType:5126,count:values.length/width,type:{1:'SCALAR',3:'VEC3',4:'VEC4'}[width]};
 if(width===1){a.min=[values[0]];a.max=[values.at(-1)];}doc.accessors.push(a);return i;}
for(const c of clips){const input=accessor(c.frames.map(f=>f.time),1),a={name:c.id,samplers:[],channels:[],extras:{events:c.events,nativeRate:30}};
 const channel=(node,path,values,width)=>{a.channels.push({sampler:a.samplers.length,target:{node,path}});a.samplers.push({input,output:accessor(values,width),interpolation:'LINEAR'});};
 for(let i=0;i<bones.length;i++)channel(i,'rotation',c.frames.flatMap(f=>f.rotations[bones[i].name]),4);
 channel(1,'translation',c.frames.flatMap(f=>f.hips),3);channel(18,'translation',c.frames.flatMap(f=>f.ball),3);
 channel(18,'scale',c.frames.flatMap(f=>Array(3).fill(f.ballVisible?1:0)),3);doc.animations.push(a);
}
doc.buffers=[{byteLength:offset}];const bytes=pack(doc,Buffer.concat(parts));
await fs.writeFile(new URL('runtime/tennis-motion-v4.glb',base),bytes);
await fs.writeFile(new URL('runtime/motions.json',base),JSON.stringify(data)+'\n');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const catalog={...data,asset:'tennis-motion-v4.glb',referenceAsset:'player.glb',assetBytes:bytes.length,assetSha256:sha(bytes),
 clips:clips.map(({frames,...c})=>c)};
await fs.writeFile(new URL('runtime/catalog.json',base),JSON.stringify(catalog,null,2)+'\n');
console.log(JSON.stringify({created:clips.length,glbBytes:bytes.length}));
