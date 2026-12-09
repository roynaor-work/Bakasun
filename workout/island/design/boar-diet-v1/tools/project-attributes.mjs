/**
 * Original triangle-surface attribute projection after position-only QEM.
 * Every output face corner gets its own vertex so a UV seam or hard normal can
 * have different values at the same position on neighboring faces. Positions
 * are unchanged. Attributes come from the nearest original surface triangle
 * aligned with the output face, using closest-point barycentric coordinates.
 * O(source triangles * output corners), intended for small static components.
 * No dependencies, IO, network, or WASM.
 */
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const distance2=(a,b)=>{const d=sub(a,b);return dot(d,d);};
const normalize=(v,fallback=[0,1,0])=>{const n=Math.hypot(...v);return n>1e-20?v.map(x=>x/n):fallback.slice();};

/** Closest point and barycentric weights, including segment/point degeneracies. */
export function closestPointOnTriangle(p,a,b,c){
  const ab=sub(b,a),ac=sub(c,a),ap=sub(p,a),n=cross(ab,ac);
  function result(weights){
    const point=[0,1,2].map(d=>a[d]*weights[0]+b[d]*weights[1]+c[d]*weights[2]);
    return {point,barycentric:weights,distanceSquared:distance2(p,point)};
  }
  if(dot(n,n)<=1e-28*Math.max(dot(ab,ab)*dot(ac,ac),1e-20)){
    let best=null;
    for(const [x,y,i,j] of [[a,b,0,1],[b,c,1,2],[c,a,2,0]]){
      const delta=sub(y,x),den=dot(delta,delta),t=den?Math.max(0,Math.min(1,dot(sub(p,x),delta)/den)):0;
      const w=[0,0,0];w[i]=1-t;w[j]=t;
      const candidate=result(w);if(!best||candidate.distanceSquared<best.distanceSquared)best=candidate;
    }
    return best;
  }
  const d1=dot(ab,ap),d2=dot(ac,ap);
  if(d1<=0&&d2<=0)return result([1,0,0]);
  const bp=sub(p,b),d3=dot(ab,bp),d4=dot(ac,bp);
  if(d3>=0&&d4<=d3)return result([0,1,0]);
  const vc=d1*d4-d3*d2;
  if(vc<=0&&d1>=0&&d3<=0){const v=d1/(d1-d3);return result([1-v,v,0]);}
  const cp=sub(p,c),d5=dot(ab,cp),d6=dot(ac,cp);
  if(d6>=0&&d5<=d6)return result([0,0,1]);
  const vb=d5*d2-d1*d6;
  if(vb<=0&&d2>=0&&d6<=0){const w=d2/(d2-d6);return result([1-w,0,w]);}
  const va=d3*d6-d5*d4;
  if(va<=0&&(d4-d3)>=0&&(d5-d6)>=0){const w=(d4-d3)/((d4-d3)+(d5-d6));return result([0,1-w,w]);}
  const inverse=1/(va+vb+vc),v=vb*inverse,w=vc*inverse;
  return result([1-v-w,v,w]);
}

function validate(g,label){
  if(!g?.positions||g.positions.length%3)throw new TypeError(`${label} positions must be XYZ triples`);
  const count=g.positions.length/3;
  for(const [name,size] of [['positions',3],['normals',3],['uvs',2],['colors',3]])if(g[name]){
    if(g[name].length!==count*size)throw new TypeError(`${label} ${name} length mismatch`);
    for(const value of g[name])if(!Number.isFinite(value))throw new TypeError(`${label} non-finite attribute`);
  }
  const indices=g.indices??Array.from({length:count},(_,i)=>i);
  if(indices.length%3)throw new TypeError(`${label} indices must be triangle triples`);
  for(const id of indices)if(!Number.isInteger(id)||id<0||id>=count)throw new RangeError(`${label} index outside vertex range`);
  return indices;
}

/**
 * @param {{positions:ArrayLike<number>,indices?:ArrayLike<number>|null,normals?:ArrayLike<number>,uvs?:ArrayLike<number>,colors?:ArrayLike<number>}} source
 * @param {{positions:ArrayLike<number>,indices?:ArrayLike<number>|null}} simplified
 * @param {{normalAlignment?:number}} options
 * @returns {{positions:number[],indices:number[],normals:number[],uvs:number[]|null,colors:number[]|null,stats:object}}
 */
export function projectAttributes(source,simplified,{normalAlignment=.2}={}){
  if(!Number.isFinite(normalAlignment)||normalAlignment< -1||normalAlignment>1)throw new RangeError('normalAlignment must be within -1 to 1');
  const sourceIndex=validate(source,'source'),outputIndex=validate(simplified,'simplified');
  const point=(g,id)=>[g.positions[id*3],g.positions[id*3+1],g.positions[id*3+2]];
  const low=[Infinity,Infinity,Infinity],high=[-Infinity,-Infinity,-Infinity],triangles=[];
  for(let i=0;i<source.positions.length;i++){const d=i%3;low[d]=Math.min(low[d],source.positions[i]);high[d]=Math.max(high[d],source.positions[i]);}
  const tolerance=Math.max(distance2(low,high)*1e-12,1e-24);
  for(let i=0;i<sourceIndex.length;i+=3){
    const ids=[sourceIndex[i],sourceIndex[i+1],sourceIndex[i+2]],points=ids.map(id=>point(source,id));
    const raw=cross(sub(points[1],points[0]),sub(points[2],points[0]));
    if(Math.hypot(...raw)<1e-20)continue;
    triangles.push({ids,points,normal:normalize(raw),center:[0,1,2].map(d=>(points[0][d]+points[1][d]+points[2][d])/3)});
  }
  if(outputIndex.length&&!triangles.length)throw new RangeError('cannot project onto an empty or degenerate source surface');
  const out={positions:[],indices:[],normals:[],uvs:source.uvs?[]:null,colors:source.colors?[]:null,stats:{method:'aligned-triangle-attribute-projection',sourceTriangles:sourceIndex.length/3,nondegenerateSourceTriangles:triangles.length,outputTriangles:outputIndex.length/3,projectedCorners:0,fallbackCorners:0,maxProjectionDistance:0,meanProjectionDistance:0}};
  let totalDistance=0;
  for(let i=0;i<outputIndex.length;i+=3){
    const corners=[outputIndex[i],outputIndex[i+1],outputIndex[i+2]].map(id=>point(simplified,id));
    const faceNormal=normalize(cross(sub(corners[1],corners[0]),sub(corners[2],corners[0])));
    const center=[0,1,2].map(d=>(corners[0][d]+corners[1][d]+corners[2][d])/3);
    let candidates=triangles.filter(t=>dot(t.normal,faceNormal)>=normalAlignment);
    if(!candidates.length){candidates=triangles;out.stats.fallbackCorners+=3;}
    for(const p of corners){
      let best=null;
      for(const triangle of candidates){
        const projected=closestPointOnTriangle(p,...triangle.points),centerDistance=distance2(center,triangle.center),alignment=dot(faceNormal,triangle.normal);
        // At coincident hard-edge/seam vertices, choose the chart nearest the
        // output face center. Stable source order resolves exact remaining ties.
        if(!best||projected.distanceSquared<best.distanceSquared-tolerance||
          (Math.abs(projected.distanceSquared-best.distanceSquared)<=tolerance&&(centerDistance<best.centerDistance-tolerance||
          (Math.abs(centerDistance-best.centerDistance)<=tolerance&&alignment>best.alignment+1e-12))))best={...projected,triangle,centerDistance,alignment};
      }
      out.indices.push(out.indices.length);out.positions.push(...p);
      const interpolate=(attribute,size)=>Array.from({length:size},(_,d)=>best.triangle.ids.reduce((sum,id,k)=>sum+attribute[id*size+d]*best.barycentric[k],0));
      out.normals.push(...(source.normals?normalize(interpolate(source.normals,3),best.triangle.normal):best.triangle.normal));
      if(out.uvs)out.uvs.push(...interpolate(source.uvs,2));
      if(out.colors)out.colors.push(...interpolate(source.colors,3));
      const distance=Math.sqrt(Math.max(0,best.distanceSquared));totalDistance+=distance;
      out.stats.maxProjectionDistance=Math.max(out.stats.maxProjectionDistance,distance);out.stats.projectedCorners++;
    }
  }
  out.stats.meanProjectionDistance=out.stats.projectedCorners?totalDistance/out.stats.projectedCorners:0;
  return out;
}
