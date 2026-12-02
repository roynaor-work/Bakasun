// Runtime copy of design/ball-feel-v1/nets.mjs (Codex, ball feel v1). Only this header and the import path differ; tests/island-ball-feel.test.mjs keeps the two in step.
import * as T from '../vendor/three.module.js';

const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function lines(rest,index,name) {
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(rest.slice(),3).setUsage(T.DynamicDrawUsage));
  geometry.setIndex(index);geometry.computeBoundingSphere();geometry.boundingSphere.radius+=.6;
  const material=new T.LineBasicMaterial({color:0xf3eedc,transparent:true,opacity:.76,depthWrite:false});
  const mesh=new T.LineSegments(geometry,material);mesh.name=name;
  return {mesh,geometry,material,positions:geometry.attributes.position.array};
}

/** 8 pinned rim knots + 32 free knots. Rest tethers and neighbour coupling, fixed 120 Hz.
 * It deforms only its own buffer; no ball, rim, or simulation object is retained. */
export function createBasketNet({radius=.225,depth=.42,reducedMotion=false}={}) {
  const count=40,rest=new Float32Array(count*3),index=[],edges=[];
  for(let row=0;row<5;row++)for(let col=0;col<8;col++) {
    const u=row/4,a=(col+(row%2)*.5)/8*Math.PI*2,r=radius*(1-.38*u);
    rest.set([Math.cos(a)*r,-depth*u,Math.sin(a)*r],(row*8+col)*3);
    if(row<4)for(const step of [0,row%2?1:-1]) {
      const next=(row+1)*8+(col+step+8)%8;index.push(row*8+col,next);edges.push([row*8+col,next]);
    }
    if(row===0||row===4)index.push(row*8+col,row*8+(col+1)%8);
  }
  const {mesh,geometry,material,positions}=lines(rest,index,'ball-feel-basket-net');
  const velocity=new Float32Array(count*3),acceleration=new Float32Array(count*3);
  let accumulator=0,active=false,elapsed=0,disposed=false,maxDisplacement=0;
  function reset() {positions.set(rest);velocity.fill(0);accumulator=0;active=false;elapsed=0;maxDisplacement=0;geometry.attributes.position.needsUpdate=true;}
  function hit({kind='swish',speed=5,x=0,z=0}={}) {
    if(disposed)return;
    const power=clamp(speed/6,.15,1)*(reducedMotion?.28:1);active=true;elapsed=0;
    for(let i=8;i<count;i++) {
      const j=i*3,w=(i/8|0)/4;
      velocity[j]+=power*(kind==='swish'?rest[j]*1.8:x*.65)*w;
      velocity[j+1]-=power*(kind==='swish'?1.5:.45)*w;
      velocity[j+2]+=power*(kind==='swish'?rest[j+2]*1.8:z*.65)*w;
    }
  }
  function step() {
    for(let j=24;j<count*3;j++)acceleration[j]=-125*(positions[j]-rest[j])-13*velocity[j];
    for(const [a,b] of edges)for(let k=0;k<3;k++) {
      const ia=a*3+k,ib=b*3+k,f=38*((positions[ib]-rest[ib])-(positions[ia]-rest[ia]));
      if(a>=8)acceleration[ia]+=f;if(b>=8)acceleration[ib]-=f;
    }
    maxDisplacement=0;
    for(let i=8;i<count;i++) {
      const j=i*3;
      for(let k=0;k<3;k++) {velocity[j+k]+=acceleration[j+k]/120;positions[j+k]+=velocity[j+k]/120;}
      const dx=positions[j]-rest[j],dy=positions[j+1]-rest[j+1],dz=positions[j+2]-rest[j+2],d=Math.sqrt(dx*dx+dy*dy+dz*dz);
      if(d>.16)for(let k=0;k<3;k++){positions[j+k]=rest[j+k]+(positions[j+k]-rest[j+k])*.16/d;velocity[j+k]*=.5;}
      maxDisplacement=Math.max(maxDisplacement,Math.min(.16,d));
    }
  }
  function update(dt) {
    if(disposed||!active||!Number.isFinite(dt)||dt<=0)return;
    accumulator+=Math.min(dt,.1);elapsed+=Math.min(dt,.1);
    let steps=0;while(accumulator+1e-10>=1/120&&steps++<12){step();accumulator-=1/120;}
    if(elapsed>=1.8)reset();else geometry.attributes.position.needsUpdate=true;
  }
  return {mesh,hit,update,reset,metrics:()=>({nodes:count,pinned:8,segments:index.length/2,active,maxDisplacement}),
    dispose(){if(disposed)return;disposed=true;mesh.removeFromParent();geometry.dispose();material.dispose();}};
}

/** Local goal: mouth x=0, back x=depth, width on Z, Y up. A local pulse slides
 * down the back cloth. Four indexed surfaces, one draw call, no iterative solver. */
export function createGoalNet({width=5.4,height=2.3,depth=1.6,reducedMotion=false}={}) {
  const vertices=[],index=[],back=[];
  function grid(nu,nv,point,isBack=false) {
    const start=vertices.length/3;
    for(let v=0;v<=nv;v++)for(let u=0;u<=nu;u++) {
      vertices.push(...point(u/nu,v/nv));if(isBack)back.push(start+v*(nu+1)+u);
      const a=start+v*(nu+1)+u;if(u<nu)index.push(a,a+1);if(v<nv)index.push(a,a+nu+1);
    }
  }
  grid(30,12,(u,v)=>[depth,v*height,(u-.5)*width],true);
  grid(30,3,(u,v)=>[v*depth,height,(u-.5)*width]);
  for(const side of [-1,1])grid(3,12,(u,v)=>[u*depth,v*height,side*width/2]);
  const rest=new Float32Array(vertices),{mesh,geometry,material,positions}=lines(rest,index,'ball-feel-goal-net');
  material.opacity=.5;
  let age=2,power=0,hitY=height*.5,hitZ=0,disposed=false,bulge=0,centerY=hitY;
  function reset(){age=2;power=0;bulge=0;positions.set(rest);geometry.attributes.position.needsUpdate=true;}
  function hit({y=height*.5,z=0,speed=12}={}) {
    if(disposed)return;
    age=0;hitY=clamp(y,.03,height-.03);hitZ=clamp(z,-width/2+.03,width/2-.03);
    power=clamp(speed/18,.2,1)*(reducedMotion?.28:1);
  }
  function update(dt) {
    if(disposed||age>=1.5||!Number.isFinite(dt)||dt<=0)return;
    age+=Math.min(.1,dt);if(age>=1.5){reset();return;}
    centerY=Math.max(.08,hitY-age*.8);
    bulge=power*.38*(1-Math.exp(-age*32))*Math.exp(-age*3.6)*Math.min(1,(1.5-age)/.15);
    for(const i of back) {
      const j=i*3,y=rest[j+1],z=rest[j+2],dy=(y-centerY)/.55,dz=(z-hitZ)/.65;
      const edge=Math.min(1,y/.22,(height-y)/.22,(width/2-Math.abs(z))/.22);
      const local=Math.exp(-(dy*dy+dz*dz)*1.3)*Math.max(0,edge);
      positions[j]=rest[j]+bulge*local;positions[j+1]=y-bulge*.15*local;
    }
    geometry.attributes.position.needsUpdate=true;
  }
  return {mesh,hit,update,reset,metrics:()=>({nodes:rest.length/3,segments:index.length/2,active:age<1.5,bulge,centerY}),
    dispose(){if(disposed)return;disposed=true;mesh.removeFromParent();geometry.dispose();material.dispose();}};
}
