import test from 'node:test';
import assert from 'node:assert/strict';
import {closestPointOnTriangle,projectAttributes} from './project-attributes.mjs';
import {simplifyGeometry} from './qem.mjs';
const near=(a,b,t=1e-10)=>assert.ok(Math.abs(a-b)<t,`${a} != ${b}`);

function cylinder(n=10){
  const positions=[],normals=[],uvs=[],indices=[];
  const add=(p,n,u)=>{const id=positions.length/3;positions.push(...p);normals.push(...n);uvs.push(...u);return id;};
  for(let i=0;i<n;i++){
    const a=i/n*Math.PI*2,b=(i+1)/n*Math.PI*2,pa=[Math.cos(a),0,Math.sin(a)],pb=[Math.cos(b),0,Math.sin(b)],na=[pa[0],0,pa[2]],nb=[pb[0],0,pb[2]];
    const q=[add([pa[0],-1,pa[2]],na,[i/n,0]),add([pa[0],1,pa[2]],na,[i/n,1]),add([pb[0],1,pb[2]],nb,[(i+1)/n,1]),add([pb[0],-1,pb[2]],nb,[(i+1)/n,0])];
    indices.push(q[0],q[1],q[2],q[0],q[2],q[3]);
    for(const side of [-1,1]){
      const c=add([0,side,0],[0,side,0],[.5,.5]),x=add([pa[0],side,pa[2]],[0,side,0],[pa[0]/2+.5,pa[2]/2+.5]),y=add([pb[0],side,pb[2]],[0,side,0],[pb[0]/2+.5,pb[2]/2+.5]);
      if(side===1)indices.push(c,y,x);else indices.push(c,x,y);
    }
  }
  return {positions,normals,uvs,indices};
}

test('closest triangle point has correct barycentrics for interior, edge, vertex and degenerate cases',()=>{
  const a=[0,0,0],b=[2,0,0],c=[0,2,0];
  let r=closestPointOnTriangle([.5,.5,3],a,b,c);assert.deepEqual(r.barycentric,[.5,.25,.25]);near(r.distanceSquared,9);
  r=closestPointOnTriangle([2,2,0],a,b,c);assert.deepEqual(r.point,[1,1,0]);assert.deepEqual(r.barycentric,[0,.5,.5]);
  r=closestPointOnTriangle([-1,-1,0],a,b,c);assert.deepEqual(r.point,a);
  r=closestPointOnTriangle([.5,1,0],[0,0,0],[1,0,0],[2,0,0]);assert.deepEqual(r.point,[.5,0,0]);near(r.distanceSquared,1);
});

test('attributes interpolate by known barycentric coordinates without moving simplified positions',()=>{
  const source={positions:[0,0,0,2,0,0,0,2,0],indices:[0,1,2],normals:[0,0,1,0,0,1,0,0,1],uvs:[0,0,1,0,0,1],colors:[1,0,0,0,1,0,0,0,1]};
  const simplified={positions:[.25,.25,.1,1,.25,.1,.25,1,.1],indices:[0,1,2]};
  const out=projectAttributes(source,simplified);
  assert.deepEqual(out.positions,simplified.positions);assert.deepEqual(out.indices,[0,1,2]);
  near(out.uvs[0],.125);near(out.uvs[1],.125);near(out.colors[0],.75);near(out.colors[1],.125);near(out.colors[2],.125);
  near(out.stats.maxProjectionDistance,.1);near(out.stats.meanProjectionDistance,.1);
});

test('cylinder seam keeps both UV 0/1 charts and cap normals stay distinct from side normals',()=>{
  const source=cylinder(),out=projectAttributes(source,{positions:source.positions,indices:source.indices});
  let seam0=false,seam1=false,cap=0,side=0;
  for(let i=0;i<out.indices.length;i+=3){
    const ids=out.indices.slice(i,i+3),ys=ids.map(id=>out.positions[id*3+1]);
    const isCap=ys.every(y=>y===ys[0]);
    for(const id of ids){
      const p=out.positions.slice(id*3,id*3+3),n=out.normals.slice(id*3,id*3+3),uv=out.uvs.slice(id*2,id*2+2);
      near(Math.hypot(...n),1);
      if(isCap){near(Math.abs(n[1]),1);cap++;}else{near(n[1],0);side++;if(Math.abs(p[0]-1)<1e-10&&Math.abs(p[2])<1e-10){seam0 ||= Math.abs(uv[0])<1e-10;seam1 ||= Math.abs(uv[0]-1)<1e-10;}}
    }
  }
  assert.ok(cap>0&&side>0&&seam0&&seam1);near(out.stats.maxProjectionDistance,0);
});

test('position-only QEM reduces a closed 40-triangle cylinder, projected attributes remain finite and separated per corner',()=>{
  const source=cylinder(10),simplified=simplifyGeometry({positions:source.positions,indices:source.indices},{ratio:.4,minTriangles:16});
  assert.equal(simplified.stats.afterTriangles,16);
  const out=projectAttributes(source,simplified);
  assert.equal(out.indices.length/3,16);assert.equal(out.positions.length,out.indices.length*3);assert.equal(out.normals.length,out.positions.length);assert.equal(out.uvs.length,out.indices.length*2);
  for(const attr of [out.positions,out.normals,out.uvs])assert.ok(attr.every(Number.isFinite));
  for(let i=0;i<out.normals.length;i+=3)near(Math.hypot(...out.normals.slice(i,i+3)),1);
  assert.equal(out.stats.fallbackCorners,0);
  assert.deepEqual(out,projectAttributes(source,simplified));
});

test('opposite-facing output falls back to nearest source surface and invalid inputs are rejected',()=>{
  const source={positions:[0,0,0,1,0,0,0,1,0],indices:[0,1,2]};
  const out=projectAttributes(source,{positions:source.positions,indices:[0,2,1]});assert.equal(out.stats.fallbackCorners,3);assert.ok(out.normals.every(Number.isFinite));
  assert.throws(()=>projectAttributes({positions:[]},{positions:source.positions,indices:[0,1,2]}),RangeError);
  assert.throws(()=>projectAttributes({...source,uvs:[0,0]},{positions:[]}),TypeError);
  assert.throws(()=>projectAttributes(source,{positions:[NaN,0,0]}),TypeError);
  assert.equal(projectAttributes({positions:[]},{positions:[]}).stats.projectedCorners,0);
});
