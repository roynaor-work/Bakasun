// SPDX-License-Identifier: CC0-1.0
// Copy only local, pinned CC0 geometry; retain the skin, rig and UVs unchanged.
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {unpack,compact} from './glb.mjs';
const root=new URL('../',import.meta.url),sources=[];
for(const id of ['idle_relaxed','run']){
 const path=`../soccer-clips-v13/runtime/reference/${id}.glb`,bytes=await fs.readFile(new URL(path,root)),g=unpack(bytes),d=g.document;
 for(const m of d.materials){delete m.normalTexture;delete m.occlusionTexture;delete m.pbrMetallicRoughness.metallicRoughnessTexture;m.pbrMetallicRoughness.roughnessFactor=.8;if(m.extensions?.KHR_materials_clearcoat)delete m.extensions.KHR_materials_clearcoat.clearcoatTexture;}
 d.images=d.images.slice(0,1);d.textures=d.textures.slice(0,1);
 // Re-encode the existing atlas at 512px with a local installed encoder.
 const {default:sharp}=await import(process.env.SHARP_MODULE??createRequire(import.meta.url).resolve('sharp'));
 const v=d.bufferViews[d.images[0].bufferView],image=await sharp(g.binary.subarray(v.byteOffset,v.byteOffset+v.byteLength)).resize({width:512,withoutEnlargement:true}).webp({quality:78}).toBuffer();
 const pad=Buffer.alloc((4-g.binary.length%4)%4),offset=g.binary.length+pad.length;d.images[0].bufferView=d.bufferViews.length;d.bufferViews.push({buffer:0,byteOffset:offset,byteLength:image.length});d.images[0].mimeType='image/webp';
 const output=compact(d,Buffer.concat([g.binary,pad,image]));await fs.writeFile(new URL(`runtime/reference/${id}.glb`,root),output);
 sources.push({path,sourceCommit:'6806a715a5507a62b6e07193e89c91b2519187be',sha256:createHash('sha256').update(bytes).digest('hex'),outputSha256:createHash('sha256').update(output).digest('hex'),changes:'Only material maps: basecolor atlas 512px WebP, normal/ORM removed; mesh, skin, bones, reference animation unchanged.'});
}
await fs.writeFile(new URL('verification/provenance.json',root),JSON.stringify({license:'CC0-1.0',sources},null,2)+'\n');
