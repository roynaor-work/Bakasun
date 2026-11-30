/** CC0-1.0. Preview-only load of existing CC0 geometry without its old atlas.
 * Rebuilds the GLB container in memory. Input files are never written. */
import * as T from '../../../vendor/three.module.js';
import {GLTFLoader} from '../../../vendor/GLTFLoader.js';
import {V22_HAIR,V22_BODIES} from '../../../minigames/athlete-body-v22.mjs';
import {athleteRig} from '../../../minigames/athlete-body.mjs';

export async function loadUntextured(url) {
  const r=await fetch(url); if(r.ok===false)throw Error('Base geometry '+r.status);
  const bytes=new Uint8Array(await r.arrayBuffer()),view=new DataView(bytes.buffer);
  const jsonSize=view.getUint32(12,true),json=JSON.parse(new TextDecoder().decode(bytes.subarray(20,20+jsonSize)));
  if((json.extensionsRequired||[]).length>0)throw Error('Preview accepts uncompressed geometry only');
  delete json.images;delete json.textures;delete json.samplers;
  json.materials=[{name:'geometry-only',pbrMetallicRoughness:{baseColorFactor:[1,1,1,1],metallicFactor:0,roughnessFactor:.86}}];
  for(const mesh of json.meshes)for(const p of mesh.primitives)p.material=0;
  const raw=new TextEncoder().encode(JSON.stringify(json)),size=Math.ceil(raw.length/4)*4;
  const tail=bytes.subarray(20+jsonSize),out=new Uint8Array(20+size+tail.length),header=new DataView(out.buffer);
  header.setUint32(0,0x46546c67,true);header.setUint32(4,2,true);header.setUint32(8,out.length,true);
  header.setUint32(12,size,true);header.setUint32(16,0x4e4f534a,true);
  out.fill(32,20,20+size);out.set(raw,20);out.set(tail,20+size);
  return new GLTFLoader().parseAsync(out.buffer,'');
}

export async function loadPreviewBody() {
  const assets=new URL('../../../assets/',import.meta.url),ids=['guard','wing','center'];
  const [bodies,hairs]=await Promise.all([
    Promise.all(ids.map(id=>loadUntextured(new URL('hoops-v241/body/models/'+id+'.glb',assets)))),
    Promise.all(V22_HAIR.map(id=>loadUntextured(new URL('athlete-body-v22/hair/'+id+'.glb',assets)))),
  ]);
  const out={bodies:{},hair:{},material:new T.MeshStandardMaterial({vertexColors:true,roughness:.86})};
  ids.forEach((id,i)=>{
    const scene=bodies[i].scene;scene.updateMatrixWorld(true);
    const box=new T.Box3().setFromObject(scene),bones={};scene.traverse(o=>{if(o.isBone)bones[o.name]=o;});
    out.bodies[id]={scene,height:box.max.y-box.min.y,floor:box.min.y,rig:athleteRig(scene),bones,info:V22_BODIES[id],id};
  });
  V22_HAIR.forEach((id,i)=>{out.hair[id]=hairs[i].scene;});
  return out;
}
