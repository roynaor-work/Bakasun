// Runtime copy of design/ball-feel-v1/ball-feel.mjs (Codex, ball feel v1). Only this header and the import paths differ; tests/island-ball-feel.test.mjs keeps the two in step.
import * as T from '../vendor/three.module.js';
import {createFeelAtlas} from './ball-feel-atlas.mjs';

const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const BALL_FEEL_LIMITS=Object.freeze({maxSquash:.08,dustSlots:2,trailDiameters:2,atlasBytes:32768});
export const ballFeelEnabled=(search=globalThis.location?.search||'')=>new URLSearchParams(search).get('ballFeel')==='1';

/** Presentation only. Caller owns root.position and the supplied visual's resources.
 * root and overlay must be siblings in the same metre-based, unrotated coordinate frame.
 * update never changes root.position, input samples, or visual's authored local transform. */
export function createBallFeel({visual,radius=.12,sport='hoops',floorY=.014,reducedMotion=false}={}) {
  if(!visual||!(radius>0))throw new Error('A visual and a positive radius are required');
  const root=new T.Group(),squashRoot=new T.Group(),spinRoot=new T.Group();
  root.name='ball-feel-root';root.add(squashRoot);squashRoot.add(spinRoot);spinRoot.add(visual);
  const texture=createFeelAtlas(),positions=new Float32Array(16*3),colors=new Float32Array(16*4),uvs=[],indices=[];
  for(let q=0;q<4;q++) {
    const tile=q<2?q:2,x0=(tile*32+1)/128,x1=(tile*32+31)/128;
    uvs.push(x0,1/64,x1,1/64,x1,63/64,x0,63/64);
    const i=q*4;indices.push(i,i+1,i+2,i,i+2,i+3);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(positions,3).setUsage(T.DynamicDrawUsage));
  geometry.setAttribute('color',new T.BufferAttribute(colors,4).setUsage(T.DynamicDrawUsage));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));geometry.setIndex(indices);
  const material=new T.MeshBasicMaterial({map:texture,vertexColors:true,transparent:true,depthWrite:false,
    side:T.DoubleSide,forceSinglePass:true,toneMapped:false});
  const overlay=new T.Mesh(geometry,material);overlay.name='ball-feel-shadow-trail-dust';
  overlay.frustumCulled=false;overlay.renderOrder=2;
  const orientation=new T.Quaternion(),delta=new T.Quaternion(),align=new T.Quaternion(),inverse=new T.Quaternion();
  const up=new T.Vector3(0,1,0),axis=new T.Vector3(1,0,0),normal=new T.Vector3(0,1,0);
  const dir=new T.Vector3(),side=new T.Vector3(),view=new T.Vector3();
  const dust=Array.from({length:2},()=>({age:1,x:0,z:0,power:0}));
  const stats={squash:0,shadowScale:1,shadowOpacity:0,trailLength:0,dustActive:0,angularSpeed:0};
  let age=1,amplitude=0,disposed=false,cursor=0;
  function quad(q,cx,cy,cz,ax,ay,az,bx,by,bz,r,g,b,a) {
    const offset=q*12;
    for(let k=0;k<4;k++) {
      const sa=k===0||k===3?-1:1,sb=k<2?-1:1,i=offset+k*3;
      positions[i]=cx+sa*ax+sb*bx;positions[i+1]=cy+sa*ay+sb*by;positions[i+2]=cz+sa*az+sb*bz;
      const color=q*16+k*4;colors[color]=r;colors[color+1]=g;colors[color+2]=b;colors[color+3]=a;
    }
  }
  function impact({speed=0,normal:n=up,ground=false,point=root.position}={}) {
    if(disposed||!Number.isFinite(speed))return;
    amplitude=Math.min(.08,Math.max(0,speed)*.012)*(reducedMotion?.4:1);age=0;
    normal.set(n.x,n.y,n.z);if(normal.lengthSq()<1e-10)normal.copy(up);normal.normalize();
    if(ground&&!reducedMotion&&speed>=1.5) {
      const slot=dust[cursor++%2];slot.age=0;slot.x=point.x;slot.z=point.z;slot.power=clamp(speed/8,.2,1);
    }
  }
  function reset() {
    age=1;amplitude=0;orientation.identity();squashRoot.position.set(0,0,0);
    squashRoot.quaternion.identity();squashRoot.scale.set(1,1,1);spinRoot.quaternion.identity();
    for(const d of dust)d.age=1;colors.fill(0);geometry.attributes.color.needsUpdate=true;
    Object.assign(stats,{squash:0,shadowScale:1,shadowOpacity:0,trailLength:0,dustActive:0,angularSpeed:0});
  }
  function update(dt,{velocity,grounded=false,held=false,hard=false,camera,visible=root.visible}={}) {
    if(disposed)return;
    dt=Number.isFinite(dt)?clamp(dt,0,.1):0;
    const vx=Number.isFinite(velocity?.x)?velocity.x:0,vy=Number.isFinite(velocity?.y)?velocity.y:0,vz=Number.isFinite(velocity?.z)?velocity.z:0;
    const horizontal=Math.sqrt(vx*vx+vz*vz),speed=Math.sqrt(vx*vx+vy*vy+vz*vz);
    if(horizontal>1e-5)axis.set(vz/horizontal,0,-vx/horizontal);
    stats.angularSpeed=held?0:Math.min(grounded?60:36,(grounded?horizontal:speed*(sport==='hoops'?.30:.5))/radius);
    delta.setFromAxisAngle(axis,stats.angularSpeed*dt);orientation.premultiply(delta).normalize();
    age+=dt;
    // A short, smooth impulse response, zero at onset and release, bounded at 8 percent.
    stats.squash=age<.14?amplitude*Math.sin(Math.PI*age/.14)**2:0;
    const vertical=1-stats.squash,wide=1/Math.sqrt(vertical);
    align.setFromUnitVectors(up,normal);squashRoot.quaternion.copy(align);
    squashRoot.scale.set(wide,vertical,wide);squashRoot.position.copy(normal).multiplyScalar(-radius*stats.squash);
    spinRoot.quaternion.copy(inverse.copy(align).invert()).multiply(orientation);
    const p=root.position,height=Math.max(0,p.y-floorY-radius);
    stats.shadowScale=1+Math.min(4,height)*.33;stats.shadowOpacity=.48*Math.exp(-height*.85)+.025;
    const size=radius*1.85*stats.shadowScale;
    quad(0,p.x,floorY,p.z,size,0,0,0,0,size,0,0,0,visible?stats.shadowOpacity:0);
    stats.trailLength=visible&&hard&&!held&&!reducedMotion&&speed>6?Math.min(radius*4,speed*.025):0;
    if(stats.trailLength>0&&camera) {
      dir.set(vx,vy,vz).normalize();view.copy(camera.position).sub(p).normalize();side.crossVectors(dir,view);
      if(side.lengthSq()<1e-8)side.set(0,1,0);else side.normalize();
      const half=stats.trailLength/2,gap=radius*1.18,center=gap+half,width=radius*.42;
      quad(1,p.x-dir.x*center,p.y-dir.y*center,p.z-dir.z*center,dir.x*half,dir.y*half,dir.z*half,
        side.x*width,side.y*width,side.z*width,1,sport==='hoops'?.64:.91,sport==='hoops'?.25:.76,.28);
    } else {stats.trailLength=0;for(let i=0;i<4;i++)colors[16+i*4+3]=0;}
    stats.dustActive=0;
    for(let j=0;j<2;j++) {
      const d=dust[j];d.age+=dt;const live=visible&&d.age<.32;
      if(live)stats.dustActive++;
      const span=radius*(1.1+Math.min(d.age,.32)*7),opacity=live?.22*d.power*(1-d.age/.32)**2:0;
      quad(2+j,d.x,floorY+.002,d.z,span,0,0,0,0,span*.72,.64,.53,.36,opacity);
    }
    overlay.visible=visible;geometry.attributes.position.needsUpdate=true;geometry.attributes.color.needsUpdate=true;
  }
  return {root,overlay,visual,squashRoot,spinRoot,impact,update,reset,metrics:()=>({...stats}),
    dispose(){if(disposed)return;disposed=true;root.removeFromParent();overlay.removeFromParent();spinRoot.remove(visual);
      geometry.dispose();material.dispose();texture.dispose();}};
}
