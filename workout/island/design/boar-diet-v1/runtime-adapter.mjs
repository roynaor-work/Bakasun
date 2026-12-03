// No side effects: callers decide when to replace geometry, behind their flag.
// Optional byte-fingerprint pack accelerates verified geometry. Live fallback
// runs the same original QEM on a new random mesh, once per unique geometry.
import {simplifyCaptured} from './tools/runtime-policy.mjs';

export async function loadGeometryPack(url){
  const response=await fetch(url);if(!response.ok)throw new Error('geometry pack unavailable');
  return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).json();
}
export function geometryKey(g){
  let h=2166136261;
  const mix=s=>{for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}};
  const bytes=a=>{const b=new Uint8Array(a.buffer,a.byteOffset,a.byteLength);for(let i=0;i<b.length;i++){h^=b[i];h=Math.imul(h,16777619);}};
  for(const k of Object.keys(g.attributes).sort()){mix(k);mix(String(g.attributes[k].itemSize));bytes(g.attributes[k].array);}
  if(g.index)bytes(g.index.array);
  return `${g.attributes.position.count}-${g.index?.count||0}-${(h>>>0).toString(16)}`;
}

function spatialChunks(THREE,g,size=32){
  const a=g.attributes.position,index=g.index?.array||Array.from({length:a.count},(_,i)=>i),buckets=new Map();
  for(let i=0;i<index.length;i+=3){const ids=[index[i],index[i+1],index[i+2]],x=ids.reduce((n,j)=>n+a.getX(j),0)/3,z=ids.reduce((n,j)=>n+a.getZ(j),0)/3,key=Math.floor(x/size)+','+Math.floor(z/size);
    if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(...ids);}
  return [...buckets.values()].map(ids=>{const result=new THREE.BufferGeometry(),map=new Map(),attributes=Object.fromEntries(Object.entries(g.attributes).map(([k,a])=>[k,{size:a.itemSize,values:[],normalized:a.normalized}])),ix=[];
    for(const old of ids){let next=map.get(old);if(next===undefined){next=map.size;map.set(old,next);for(const [k,a]of Object.entries(g.attributes))for(let d=0;d<a.itemSize;d++)attributes[k].values.push(a.array[old*a.itemSize+d]);}ix.push(next);}
    for(const [k,a]of Object.entries(attributes))result.setAttribute(k,new THREE.Float32BufferAttribute(a.values,a.size,a.normalized));result.setIndex(ix);result.computeBoundingBox();result.computeBoundingSphere();result.boundingBox.expandByScalar(1);result.boundingSphere.radius+=1;result.userData.boarDietV1=true;return result;});
}

export function createGeometryAdapter(THREE,pack={geometries:{}},{liveFallback=true,chunkSize=32}={}){
  const cache=new Map(),originals=new WeakMap(),extras=new WeakMap();
  const counts={matched:0,missed:0,chunks:0};
  function apply(root){root.traverse(o=>{
    if(!o.isMesh||!o.geometry?.attributes.position||o.userData.boarDietChunk)return;
    if(originals.has(o))return;
    if(Array.isArray(o.material)||o.isSkinnedMesh||Object.keys(o.geometry.morphAttributes||{}).length||o.geometry.drawRange.start!==0||Number.isFinite(o.geometry.drawRange.count)){counts.missed++;return;}
    const material=o.material;
    const staticWorld=!!o.parent?.isScene,canChunk=staticWorld&&!material.isShaderMaterial;
    const protectedMaterial=material.alphaTest>0||material.emissive?.getHex()||material.customProgramCacheKey?.().startsWith('sway')||(material.isShaderMaterial&&!material.vertexShader.includes('vH=h'));
    if(protectedMaterial&&!canChunk){counts.missed++;return;}
    const id=geometryKey(o.geometry),cacheKey=id+(staticWorld?'|static':'|actor')+(protectedMaterial?'|protected':'|qem'),cachedRow=pack.geometries[id];let row=protectedMaterial?(cachedRow?.stats?.method==='frond-strip-lod'?cachedRow:null):cachedRow,list=cache.get(cacheKey);
    if(!cache.has(cacheKey)&&!row&&liveFallback){
      const source=o.geometry,m=Array.isArray(o.material)?o.material[0]:o.material,attributes={};
      for(const [k,a]of Object.entries(source.attributes))attributes[k]={itemSize:a.itemSize,array:Array.from(a.array),normalized:a.normalized};
      row=simplifyCaptured({staticWorld,attributes,indices:source.index?Array.from(source.index.array):null,material:{shader:!!m.isShaderMaterial,vertexShader:m.vertexShader||'',alphaTest:m.alphaTest,transparent:m.transparent,emissive:m.emissive?.getHex(),program:m.customProgramCacheKey?.()}});
      if(row.stats.afterTriangles>=row.stats.beforeTriangles)row=null;
    }
    if(!cache.has(cacheKey)&&!row&&canChunk){row={attributes:Object.fromEntries(Object.entries(o.geometry.attributes).map(([k,a])=>[k,{itemSize:a.itemSize,array:a.array,normalized:a.normalized}])),indices:o.geometry.index?Array.from(o.geometry.index.array):null};}
    if(!cache.has(cacheKey)&&!row){cache.set(cacheKey,null);counts.missed++;return;}
    if(!cache.has(cacheKey)){const g=new THREE.BufferGeometry();
      for(const [name,a]of Object.entries(row.attributes))g.setAttribute(name,new THREE.Float32BufferAttribute(a.array,a.itemSize,a.normalized));
      if(row.indices)g.setIndex(row.indices);for(const group of row.groups||[])g.addGroup(group.start,group.count,group.materialIndex);
      g.computeBoundingBox();g.computeBoundingSphere();g.userData.boarDietV1=true;
      list=canChunk?spatialChunks(THREE,g,chunkSize):[g];if(canChunk)g.dispose();cache.set(cacheKey,list);
    }
    if(!list){counts.missed++;return;}
    originals.set(o,o.geometry);o.geometry=list[0];counts.matched++;
    o.userData.boarDietSource=id;
    const children=[];for(const g of list.slice(1)){const child=new THREE.Mesh(g,o.material);child.castShadow=o.castShadow;child.receiveShadow=o.receiveShadow;child.customDepthMaterial=o.customDepthMaterial;child.customDistanceMaterial=o.customDistanceMaterial;child.renderOrder=o.renderOrder;child.userData.boarDietChunk=true;child.userData.boarDietSource=id;o.add(child);children.push(child);counts.chunks++;}extras.set(o,children);
  });return {...counts};}
  function restore(root){root.traverse(o=>{if(originals.has(o)){for(const child of extras.get(o)||[])o.remove(child);extras.delete(o);o.geometry=originals.get(o);originals.delete(o);}});}
  function dispose(){for(const list of cache.values())for(const g of list||[])g.dispose();cache.clear();}
  return {apply,restore,dispose,counts};
}
