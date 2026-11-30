// SPDX-License-Identifier: CC0-1.0
// Original uncompressed binary glTF authoring with an embedded diagnostic athlete.
import {bones, I, normalize, dot, mul} from '../runtime/math.mjs';

function diagnosticMesh() {
  const positions=[], normals=[], colors=[], joints=[], weights=[], indices=[];
  const rest={}; for (const b of bones) rest[b.name]=b.rest.map((v,i)=>v+(rest[b.parent]?.[i] ?? 0));
  const palette={jersey:[.05,.62,.72],shorts:[.035,.11,.19],trim:[.93,.69,.21],skin:[.49,.28,.16],hair:[.055,.035,.025],shoe:[.86,.91,.92],sole:[.045,.065,.08],white:[.95,.97,.98]};
  function tri(bone,a,b,c,color) {
    const joint=bones.findIndex(v=>v.name===bone), origin=rest[bone], start=positions.length/3;
    const u=b.map((v,i)=>v-a[i]),v=c.map((x,i)=>x-a[i]);
    const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]], len=Math.hypot(...n)||1;
    for (const p of [a,b,c]) {positions.push(...p.map((x,i)=>x+origin[i])); normals.push(...n.map(x=>x/len)); colors.push(...color); joints.push(joint,0,0,0); weights.push(1,0,0,0);}
    indices.push(start,start+1,start+2);
  }
  function quad(bone,a,b,c,d,color) {tri(bone,a,b,c,color);tri(bone,a,c,d,color);}
  function box(bone,min,max,color) {
    const p=[]; for(let z=0;z<2;z++)for(let y=0;y<2;y++)for(let x=0;x<2;x++)p.push([x?max[0]:min[0],y?max[1]:min[1],z?max[2]:min[2]]);
    for(const f of [[0,4,6,2],[1,3,7,5],[0,1,5,4],[2,6,7,3],[0,2,3,1],[4,5,7,6]])quad(bone,...f.map(i=>p[i]),color);
  }
  function taper(bone,ya,yb,ra,rb,color,depth=1) {
    const n=10;
    for(let i=0;i<n;i++) {
      const a=i*2*Math.PI/n,b=(i+1)*2*Math.PI/n;
      const p=[Math.cos(a)*ra,ya,Math.sin(a)*ra*depth],q=[Math.cos(b)*ra,ya,Math.sin(b)*ra*depth];
      const r=[Math.cos(b)*rb,yb,Math.sin(b)*rb*depth],s=[Math.cos(a)*rb,yb,Math.sin(a)*rb*depth];
      quad(bone,p,q,r,s,color);tri(bone,[0,ya,0],q,p,color);tri(bone,[0,yb,0],s,r,color);
    }
  }
  function ellipsoid(bone,center,radii,color,lat=8,lon=12) {
    const p=(i,j)=>{const a=Math.PI*i/lat,b=2*Math.PI*j/lon;return [center[0]+radii[0]*Math.sin(a)*Math.cos(b),center[1]+radii[1]*Math.cos(a),center[2]+radii[2]*Math.sin(a)*Math.sin(b)];};
    for(let i=0;i<lat;i++)for(let j=0;j<lon;j++){if(i>0)tri(bone,p(i,j),p(i,j+1),p(i+1,j),color);if(i<lat-1)tri(bone,p(i,j+1),p(i+1,j+1),p(i+1,j),color);}
  }
  box('Hips',[-.165,-.095,-.09],[.165,.07,.10],palette.shorts);
  taper('Spine',-.07,.20,.155,.18,palette.jersey,.64);
  taper('Chest',-.025,.095,.18,.15,palette.jersey,.64);
  box('Chest',[-.155,.068,-.095],[.155,.082,.095],palette.trim);
  taper('Neck',-.005,.105,.05,.048,palette.skin);
  ellipsoid('Head',[0,.025,0],[.102,.132,.097],palette.skin);
  ellipsoid('Head',[0,.107,-.012],[.101,.065,.091],palette.hair,5,12);
  for(const x of [-.036,.036]) {ellipsoid('Head',[x,.047,.088],[.012,.008,.009],palette.white,4,8);ellipsoid('Head',[x,.047,.096],[.005,.006,.004],palette.hair,4,8);}
  for(const side of ['Left','Right']) {
    taper(side+'Arm',.025,-.095,.073,.067,palette.jersey);
    taper(side+'Arm',-.095,-.265,.062,.048,palette.skin);
    ellipsoid(side+'ForeArm',[0,.002,0],[.05,.05,.05],palette.skin,5,8);
    taper(side+'ForeArm',0,-.235,.048,.032,palette.skin);
    ellipsoid(side+'Hand',[0,-.045,.014],[.036,.063,.026],palette.skin,6,10);
    taper(side+'UpLeg',.005,-.18,.09,.078,palette.shorts);
    taper(side+'UpLeg',-.18,-.405,.072,.055,palette.skin);
    ellipsoid(side+'Leg',[0,0,.002],[.056,.058,.054],palette.skin,5,8);
    taper(side+'Leg',-.005,-.28,.054,.035,palette.skin);
    taper(side+'Leg',-.28,-.37,.037,.035,palette.white);
    box(side+'Foot',[-.055,-.08,-.08],[.055,-.062,.16],palette.sole);
    box(side+'Foot',[-.051,-.062,-.075],[.051,-.012,.15],palette.shoe);
    box(side+'Foot',[-.04,-.012,-.04],[.04,.018,.06],palette.trim);
  }
  return {positions,normals,colors,joints,weights,indices,rest};
}

export function buildGLB(clip) {
  const d={asset:{version:'2.0',generator:'hoops-locomotion-v2 original canonical18 author',copyright:'CC0-1.0 original diagnostic geometry and motion'},scene:0,scenes:[{nodes:[0,18]}],
    nodes:bones.map(b=>({name:b.name,translation:[...b.rest],rotation:[...I],children:bones.map((v,i)=>v.parent===b.name?i:null).filter(v=>v!==null)})),
    skins:[],meshes:[],materials:[{name:'Original athlete vertex colors',pbrMetallicRoughness:{baseColorFactor:[1,1,1,1],metallicFactor:0,roughnessFactor:.9},doubleSided:true}],
    animations:[],accessors:[],bufferViews:[],buffers:[],extras:{library:'hoops-locomotion-v2',id:clip.id,nativeRate:30,canonicalBoneCount:18,rootMotion:true,rootPath:clip.path ?? clip.rootPath,events:clip.events,supports:clip.supports,compression:'none',sole:{heel:[0,-.08,-.08],toe:[0,-.08,.16]}}};
  const parts=[]; let length=0;
  function accessor(values,width,type='float',target) {
    const pad=(4-length%4)%4;if(pad){parts.push(Buffer.alloc(pad));length+=pad;}
    const array=type==='u16'?new Uint16Array(values):new Float32Array(values), bytes=Buffer.from(array.buffer);
    const view=d.bufferViews.length;d.bufferViews.push({buffer:0,byteOffset:length,byteLength:bytes.length,...(target?{target}:{})});parts.push(bytes);length+=bytes.length;
    const record={bufferView:view,componentType:type==='u16'?5123:5126,count:values.length/width,type:({1:'SCALAR',3:'VEC3',4:'VEC4',16:'MAT4'})[width]};
    if(width===1||width===3){record.min=Array.from({length:width},(_,i)=>Math.min(...values.filter((_,j)=>j%width===i)));record.max=Array.from({length:width},(_,i)=>Math.max(...values.filter((_,j)=>j%width===i)));}
    d.accessors.push(record);return d.accessors.length-1;
  }
  const mesh=diagnosticMesh();
  d.meshes=[{name:'Original diagnostic basketball athlete',primitives:[{attributes:{POSITION:accessor(mesh.positions,3,'float',34962),NORMAL:accessor(mesh.normals,3,'float',34962),COLOR_0:accessor(mesh.colors,3,'float',34962),JOINTS_0:accessor(mesh.joints,4,'u16',34962),WEIGHTS_0:accessor(mesh.weights,4,'float',34962)},indices:accessor(mesh.indices,1,'u16',34963),material:0,mode:4}]}];
  d.nodes.push({name:'DiagnosticAthleteMesh',mesh:0,skin:0});
  const inverse=[];for(const b of bones){const p=mesh.rest[b.name];inverse.push(1,0,0,0,0,1,0,0,0,0,1,0,-p[0],-p[1],-p[2],1);}
  d.skins=[{name:'Canonical18',joints:bones.map((_,i)=>i),skeleton:0,inverseBindMatrices:accessor(inverse,16)}];
  const input=accessor(clip.frames.map(f=>f.time),1),animation={name:clip.id,samplers:[],channels:[],extras:{nativeRate:30,rootMotion:true,events:clip.events,supports:clip.supports}};
  function channel(node,path,values,width){animation.channels.push({sampler:animation.samplers.length,target:{node,path}});animation.samplers.push({input,output:accessor(values,width),interpolation:'LINEAR'});}
  for(let node=0;node<bones.length;node++){
    let prev=null;const values=[];
    for(const f of clip.frames){let q=normalize(f.rotations[bones[node].name] ?? I);if(prev&&dot(q,prev)<0)q=mul(q,-1);values.push(...q);prev=q;}
    channel(node,'rotation',values,4);
  }
  channel(0,'translation',clip.frames.flatMap(f=>f.root ?? [0,0,0]),3);
  channel(1,'translation',clip.frames.flatMap(f=>f.hips),3);
  d.animations=[animation];d.buffers=[{byteLength:length}];
  const raw=Buffer.from(JSON.stringify(d)),json=Buffer.alloc(Math.ceil(raw.length/4)*4,32);raw.copy(json);
  const source=Buffer.concat(parts),bin=Buffer.alloc(Math.ceil(source.length/4)*4);source.copy(bin);
  const result=Buffer.alloc(28+json.length+bin.length);result.writeUInt32LE(0x46546c67,0);result.writeUInt32LE(2,4);result.writeUInt32LE(result.length,8);
  result.writeUInt32LE(json.length,12);result.writeUInt32LE(0x4e4f534a,16);json.copy(result,20);
  result.writeUInt32LE(bin.length,20+json.length);result.writeUInt32LE(0x004e4942,24+json.length);bin.copy(result,28+json.length);
  return result;
}
