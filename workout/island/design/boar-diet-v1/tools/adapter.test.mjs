import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../../../minigames/boar-island/vendor/three.module.js';
import {createGeometryAdapter,geometryKey} from '../runtime-adapter.mjs';

function sourceGeometry(){const g=new THREE.SphereGeometry(1,16,10);g.clearGroups();return g;}
function plainMaterial(){return new THREE.MeshStandardMaterial({color:0x66885a});}
function row(g){return {attributes:Object.fromEntries(Object.entries(g.attributes).map(([name,a])=>[name,{itemSize:a.itemSize,array:Array.from(a.array),normalized:a.normalized}])),indices:g.index?Array.from(g.index.array):null};}
function packFor(source){return {geometries:{[geometryKey(source)]:row(new THREE.PlaneGeometry(1,1))}};}
function triangles(root){let total=0;root.traverse(o=>{if(o.isMesh)total+=(o.geometry.index?.count||o.geometry.getAttribute('position').count)/3;});return total;}
function graph(root){const nodes=[];root.traverse(o=>nodes.push({uuid:o.uuid,parent:o.parent?.uuid,children:o.children.map(c=>c.uuid),material:o.material,position:o.position.toArray(),rotation:o.rotation.toArray(),scale:o.scale.toArray()}));return nodes;}

test('shared cached geometry does not simplify an emissive actor',()=>{
 const original=sourceGeometry(),root=new THREE.Group();
 const body=new THREE.Mesh(original,plainMaterial()),critical=new THREE.Mesh(original,new THREE.MeshStandardMaterial({emissive:0x33aa22}));root.add(body,critical);
 const adapter=createGeometryAdapter(THREE,packFor(original),{liveFallback:false});adapter.apply(root);
 assert.notEqual(body.geometry,original);assert.equal(critical.geometry,original);
 adapter.restore(root);adapter.dispose();assert.equal(body.geometry,original);assert.equal(critical.geometry,original);
});

test('static emissive geometry stays complete even after an ordinary sibling primes the cache',()=>{
 const original=sourceGeometry(),scene=new THREE.Scene();
 const body=new THREE.Mesh(original,plainMaterial()),critical=new THREE.Mesh(original,new THREE.MeshStandardMaterial({emissive:0x33aa22}));scene.add(body,critical);
 const before=triangles(critical),adapter=createGeometryAdapter(THREE,packFor(original),{liveFallback:false});adapter.apply(scene);
 assert.equal(triangles(critical),before,'critical geometry may be chunked for culling but must retain every triangle');
 adapter.restore(scene);adapter.dispose();assert.equal(critical.geometry,original);assert.equal(critical.children.length,0);
});

test('actor apply and restore preserve object references, materials and transforms',()=>{
 const original=sourceGeometry(),root=new THREE.Group(),actor=new THREE.Group(),mesh=new THREE.Mesh(original,plainMaterial());
 root.add(actor);actor.add(mesh);mesh.position.set(3,4,5);mesh.rotation.set(.2,.4,.6);mesh.scale.set(1,2,.5);const before=graph(root);
 const adapter=createGeometryAdapter(THREE,packFor(original),{liveFallback:false});adapter.apply(root);
 assert.deepEqual(graph(root),before);assert.notEqual(mesh.geometry,original);const candidate=mesh.geometry;let disposed=0;candidate.addEventListener('dispose',()=>disposed++);
 adapter.apply(root);assert.equal(mesh.geometry,candidate,'repeated apply is idempotent');
 adapter.restore(root);assert.equal(mesh.geometry,original);assert.deepEqual(graph(root),before);
 adapter.dispose();assert.equal(disposed,1);assert.equal(mesh.geometry,original);
});

test('unsupported skin, morph, material arrays and partial ranges stay untouched',()=>{
 const cases=[
  g=>new THREE.SkinnedMesh(g,plainMaterial()),
  g=>{g.morphAttributes.position=[g.getAttribute('position').clone()];return new THREE.Mesh(g,plainMaterial());},
  g=>{g.addGroup(0,3,0);g.addGroup(3,3,1);return new THREE.Mesh(g,[plainMaterial(),plainMaterial()]);},
  g=>new THREE.Mesh(g,[plainMaterial(),plainMaterial()]),
  g=>{g.setDrawRange(0,3);return new THREE.Mesh(g,plainMaterial());}
 ];
 for(const make of cases){const original=sourceGeometry(),mesh=make(original),root=new THREE.Group();root.add(mesh);const adapter=createGeometryAdapter(THREE,packFor(original),{liveFallback:false});adapter.apply(root);assert.equal(mesh.geometry,original);assert.equal(mesh.children.length,0);adapter.dispose();}
});

test('scalar material ignores face groups and restores the original grouped geometry',()=>{
 const original=new THREE.BoxGeometry(2,3,4),groups=structuredClone(original.groups),material=plainMaterial(),root=new THREE.Group(),mesh=new THREE.Mesh(original,material);root.add(mesh);
 assert.equal(groups.length,6);const adapter=createGeometryAdapter(THREE,packFor(original),{liveFallback:false});
 adapter.apply(root);assert.notEqual(mesh.geometry,original);assert.equal(triangles(mesh),2);assert.equal(mesh.material,material);assert.deepEqual(original.groups,groups);
 adapter.restore(root);adapter.dispose();assert.equal(mesh.geometry,original);assert.deepEqual(mesh.geometry.groups,groups);assert.equal(mesh.material,material);
});

test('wind-displaced actor surface ignores a matching simplified pack entry',()=>{
 const original=sourceGeometry(),material=plainMaterial(),root=new THREE.Group();material.customProgramCacheKey=()=> 'sway0.55x';const mesh=new THREE.Mesh(original,material);root.add(mesh);
 const adapter=createGeometryAdapter(THREE,packFor(original),{liveFallback:false});adapter.apply(root);assert.equal(mesh.geometry,original);adapter.dispose();
});

test('live simplification reuses the same generated geometry for shared actors',()=>{
 const original=sourceGeometry(),root=new THREE.Group(),first=new THREE.Mesh(original,plainMaterial()),second=new THREE.Mesh(original,plainMaterial());root.add(first,second);
 const before=triangles(first),adapter=createGeometryAdapter(THREE);adapter.apply(root);
 assert.notEqual(first.geometry,original);assert.equal(first.geometry,second.geometry);assert.ok(triangles(first)<before);
 adapter.restore(root);adapter.dispose();assert.equal(first.geometry,original);assert.equal(second.geometry,original);
});

test('spatial chunks retain exact world triangles under parent transforms and restore cleanly',()=>{
 const original=new THREE.BufferGeometry(),points=[];
 for(const [x,z]of [[-70,-70],[70,-70],[-70,70],[70,70]])points.push(x,0,z,x+2,1,z,x,0,z+2);
 original.setAttribute('position',new THREE.Float32BufferAttribute(points,3));original.setIndex(Array.from({length:12},(_,i)=>i));
 const sourceRow=row(original),scene=new THREE.Scene(),material=plainMaterial(),mesh=new THREE.Mesh(original,material);scene.add(mesh);
 mesh.position.set(7,5,-3);mesh.rotation.set(.3,.7,-.2);mesh.scale.set(2,.5,1.3);mesh.castShadow=true;mesh.receiveShadow=true;mesh.renderOrder=4;
 function worldTriangles(root){const result=[];root.updateMatrixWorld(true);root.traverse(o=>{if(!o.isMesh)return;const p=o.geometry.getAttribute('position'),ix=o.geometry.index?.array||Array.from({length:p.count},(_,i)=>i);for(let i=0;i<ix.length;i+=3){const face=[];for(let d=0;d<3;d++){const v=new THREE.Vector3().fromBufferAttribute(p,ix[i+d]).applyMatrix4(o.matrixWorld);face.push(v.toArray().map(x=>Math.round(x*1e6)));}result.push(JSON.stringify(face));}});return result.sort();}
 const before=worldTriangles(scene),beforeGraph=graph(scene),adapter=createGeometryAdapter(THREE,undefined,{liveFallback:false});
 adapter.apply(scene);assert.ok(mesh.children.length>=3,'scene geometry is split across spatial cells');assert.deepEqual(worldTriangles(scene),before);
 for(const child of mesh.children){assert.equal(child.material,material);assert.equal(child.castShadow,true);assert.equal(child.receiveShadow,true);assert.equal(child.renderOrder,4);}
 assert.deepEqual(row(original),sourceRow);adapter.restore(scene);assert.equal(mesh.geometry,original);assert.equal(mesh.children.length,0);assert.deepEqual(graph(scene),beforeGraph);assert.deepEqual(worldTriangles(scene),before);assert.deepEqual(row(original),sourceRow);adapter.dispose();
});
