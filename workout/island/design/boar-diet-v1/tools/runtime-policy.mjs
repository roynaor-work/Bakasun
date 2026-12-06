import {simplifyGeometry} from './qem.mjs';
import {projectAttributes} from './project-attributes.mjs';

const triangleCount=g=>(g.indices?.length||g.attributes.position.array.length/3)/3;
const bytes=g=>Object.values(g.attributes).reduce((n,a)=>n+a.array.length*4,0)+(g.indices?.length||0)*((g.attributes.position.array.length/3)>65535?4:2);

// A nonuniform tensor grid keeps the original nine-unit samples near the camera.
// Outer cells become coarser; the shared row/column topology has no T junctions.
function seaGrid(g){
  function samples(lo,hi,denseLo,denseHi){const out=new Set([lo,hi]);for(let x=denseLo;x<=denseHi;x+=9)out.add(x);
    for(const [start,direction,end]of [[denseLo,-1,lo],[denseHi,1,hi]]){let x=start,step=18;while(direction<0?x>end:x<end){x+=step*direction;out.add(Math.max(lo,Math.min(hi,x)));step=Math.min(144,step*1.5);}}return [...out].sort((a,b)=>a-b);}
  const xs=samples(-900,900,-180,180),zs=samples(-900,900,297,594),p=[],n=[],uv=[],idx=[];
  for(const z of zs)for(const x of xs){p.push(x,0,z);n.push(0,1,0);uv.push((x+900)/1800,1-(z+900)/1800);}
  for(let j=0;j<zs.length-1;j++)for(let i=0;i<xs.length-1;i++){const a=j*xs.length+i,b=a+1,c=a+xs.length,d=c+1;idx.push(a,c,b,b,c,d);}
  return {attributes:{position:{itemSize:3,array:p},normal:{itemSize:3,array:n},uv:{itemSize:2,array:uv}},indices:idx,groups:[],stats:{method:'nonuniform-sea-grid',columns:xs.length,rows:zs.length,nearCell:9,nearWorldZ:[-203,94]}};
}

function components(g,{charts=false}={}){
  const pos=g.attributes.position.array,n=pos.length/3,parent=new Int32Array(n),keys=new Map();
  for(let i=0;i<n;i++)parent[i]=i;
  const find=a=>{while(parent[a]!==a){parent[a]=parent[parent[a]];a=parent[a];}return a;};
  const join=(a,b)=>{a=find(a);b=find(b);if(a!==b)parent[b]=a;};
  for(let i=0;i<n;i++){const fields=[pos[i*3],pos[i*3+1],pos[i*3+2]];if(charts)for(const name of ['normal','uv']){const a=g.attributes[name];if(a)fields.push(...a.array.slice(i*a.itemSize,(i+1)*a.itemSize));}const key=fields.map(x=>Math.round(x*1e5)).join(',');if(keys.has(key))join(i,keys.get(key));else keys.set(key,i);}
  const index=g.indices||Array.from({length:n},(_,i)=>i);
  for(let i=0;i<index.length;i+=3){join(index[i],index[i+1]);join(index[i],index[i+2]);}
  const sets=new Map();for(let i=0;i<index.length;i+=3){const key=find(index[i]);if(!sets.has(key))sets.set(key,[]);sets.get(key).push(index[i],index[i+1],index[i+2]);}
  return [...sets.values()].map(ids=>{const map=new Map(),attributes=Object.fromEntries(Object.entries(g.attributes).map(([k,a])=>[k,{itemSize:a.itemSize,array:[],normalized:a.normalized}])),indices=[];
    for(const old of ids){let id=map.get(old);if(id===undefined){id=map.size;map.set(old,id);for(const [k,a]of Object.entries(g.attributes))attributes[k].array.push(...a.array.slice(old*a.itemSize,(old+1)*a.itemSize));}indices.push(id);}return {attributes,indices};});
}

function farFrondLOD(g){
  if(!g.staticWorld||!g.material?.alphaTest||!g.attributes.uv)return null;
  const parts=components(g,{charts:true}),attributes=Object.fromEntries(Object.entries(g.attributes).map(([k,a])=>[k,{itemSize:a.itemSize,array:[],normalized:a.normalized}])),indices=[];
  let reduced=0,reducedNear=0;
  for(const part of parts){let selected=part;const a=part.attributes;
    if(triangleCount(part)===40){const chart=new Map();let valid=true,cx=0,cz=0;
      for(let i=0;i<a.position.array.length/3;i++){cx+=a.position.array[i*3];cz+=a.position.array[i*3+2];const u=a.uv.array[i*2]*2,v=a.uv.array[i*2+1]*10;if(Math.abs(u-Math.round(u))>1e-4||Math.abs(v-Math.round(v))>1e-4){valid=false;break;}chart.set(Math.round(u)+','+Math.round(v),i);}
      const count=a.position.array.length/3,far=Math.hypot(cx/count,cz/count)>100;
      if(valid&&chart.size===33){const attrs=Object.fromEntries(Object.entries(a).map(([k,v])=>[k,{itemSize:v.itemSize,array:[],normalized:v.normalized}])),ix=[],rows=far?[0,5,10]:[0,2,5,8,10];
        for(const v of rows)for(const u of [0,1,2]){const old=chart.get(u+','+v);for(const [k,b]of Object.entries(a))attrs[k].array.push(...b.array.slice(old*b.itemSize,(old+1)*b.itemSize));}
        for(let v=0;v<rows.length-1;v++)for(let u=0;u<2;u++){const p=v*3+u,b=p+1,c=p+3,d=c+1;ix.push(p,c,b,b,c,d);}selected={attributes:attrs,indices:ix};if(far)reduced++;else reducedNear++;
      }
    }
    const offset=attributes.position.array.length/3;for(const [k,b]of Object.entries(selected.attributes))attributes[k].array.push(...b.array);for(const i of selected.indices)indices.push(i+offset);
  }
  if(!reduced&&!reducedNear)return null;const result={attributes,indices,groups:[]};result.stats={method:'frond-strip-lod',reducedFarFronds:reduced,reducedNearFronds:reducedNear,distanceThreshold:100,sourceRows:11,farRows:[0,5,10],nearRows:[0,2,5,8,10],beforeTriangles:triangleCount(g),afterTriangles:triangleCount(result),beforeBytes:bytes(g),afterBytes:bytes(result)};return result;
}

export function simplifyCaptured(g,{ratio=.16}={}){
  const fronds=farFrondLOD(g);if(fronds)return fronds;
  const before=triangleCount(g);let reason=null;
  const staticWorld=!!g.staticWorld;
  if(staticWorld){const p=g.attributes.position.array;let maxZ=-Infinity;for(let i=2;i<p.length;i+=3)maxZ=Math.max(maxZ,p[i]);if(maxZ < -100)reason='far-island-and-lighthouse-silhouette';}
  if(g.material?.shader&&g.material.vertexShader.includes('vH=h')){const result=seaGrid(g);result.stats={...result.stats,beforeTriangles:before,afterTriangles:triangleCount(result),beforeBytes:bytes(g),afterBytes:bytes(result)};return result;}
  if(before<(staticWorld?24:150))reason='small-geometry';
  if(g.material?.alphaTest>0)reason='alpha-cutout';
  if(g.material?.shader)reason='custom-shader';
  if(g.material?.transparent)reason='transparent-surface';
  if(g.material?.program?.startsWith('sway'))reason='wind-displaced-geometry';
  if(g.material?.emissive)reason='emissive-critical-detail';
  if(Object.keys(g.attributes).some(k=>!['position','normal','uv','color'].includes(k)))reason='unsupported-attribute';
  if(reason)return {...g,stats:{method:'protected',reason,beforeTriangles:before,afterTriangles:before,beforeBytes:bytes(g),afterBytes:bytes(g)}};
  const parts=components(g),attributes=Object.fromEntries(Object.entries(g.attributes).map(([k,a])=>[k,{itemSize:a.itemSize,array:[],normalized:a.normalized}])),indices=[];
  let collapsed=0,protectedParts=0,projectedParts=0;
  for(const part of parts){const n=triangleCount(part),a=part.attributes;
    let result;
    if(n<(staticWorld?24:150)){result=part;protectedParts++;}
    else{
      const source={positions:a.position.array,indices:part.indices,normals:a.normal?.array,uvs:a.uv?.array,colors:a.color?.array};
      const projected=n<=2000;
      if(projected)projectedParts++;
      const r=simplifyGeometry(projected?{positions:source.positions,indices:source.indices}:source,{ratio:staticWorld?.1:ratio,minTriangles:Math.min(staticWorld?(n<=64?16:n<128?48:n<=160?24:32):96,n),maxError:projected&&staticWorld?(n<=160?.01:.001):1e-4,preserveBoundary:true,ignoreNormalsForWeld:!!a.color,ignoreColorsForWeld:!!a.color,recomputeNormals:!!a.color});
      collapsed+=r.stats.collapseCount;
      const mapped=projected?projectAttributes(source,r):r;
      result={attributes:{position:{itemSize:3,array:mapped.positions},...(a.normal?{normal:{itemSize:3,array:mapped.normals}}:{}),...(a.uv?{uv:{itemSize:2,array:mapped.uvs}}:{}),...(a.color?{color:{itemSize:3,array:mapped.colors}}:{})},indices:mapped.indices};
    }
    const offset=attributes.position.array.length/3;for(const [k,a]of Object.entries(result.attributes))attributes[k].array.push(...a.array);for(const i of result.indices)indices.push(i+offset);
  }
  const result={attributes,indices,groups:[]};result.stats={method:projectedParts?'qem-position-and-corner-projection':'qem-per-component',components:parts.length,protectedParts,projectedParts,collapseCount:collapsed,beforeTriangles:before,afterTriangles:triangleCount(result),beforeBytes:bytes(g),afterBytes:bytes(result)};return result;
}
