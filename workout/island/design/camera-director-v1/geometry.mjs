/** Metres, Y up. Perspective maths shared by the director and canvas review renderer. */
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const mix=(a,b,t)=>a+(b-a)*t;
export const smoother=u=>(u=clamp(u,0,1))*u*u*(u*(u*6-15)+10);
export const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
export const sub=(a,b)=>({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z});
export function basis(yaw=0,elevation=.72){
 const s=Math.sin(elevation),c=Math.cos(elevation),x=Math.sin(yaw),z=Math.cos(yaw);
 return {back:{x:x*c,y:s,z:-z*c},right:{x:-z,y:0,z:-x},up:{x:-x*s,y:c,z:z*s}};
}
export function pose(target,distance,aspect,yaw=0,elevation=.72,fov=45){
 const b=basis(yaw,elevation);
 return {target:{...target},position:{x:target.x+b.back.x*distance,y:target.y+b.back.y*distance,z:target.z+b.back.z*distance},distance,aspect,yaw,elevation,fov,near:.1,far:500};
}
export function project(point,camera){
 const b=basis(camera.yaw,camera.elevation),p=sub(point,camera.target),depth=camera.distance-dot(p,b.back),t=Math.tan(camera.fov*Math.PI/360);
 return {x:dot(p,b.right)/(depth*t*camera.aspect),y:dot(p,b.up)/(depth*t),depth};
}
export function fit(points,target,aspect,yaw=0,elevation=.72,fov=45,safe=.78){
 const b=basis(yaw,elevation),t=Math.tan(fov*Math.PI/360);let d=1;
 for(const point of points){const p=sub(point,target);d=Math.max(d,dot(p,b.back)+Math.max(Math.abs(dot(p,b.right))/(t*aspect*safe),Math.abs(dot(p,b.up))/(t*safe)));}
 return d;
}
export function subjects(frame){
 const p=frame.active,b=frame.ball,r=frame.sport==='hoops'?.14:.12,h=p.height||2.5,out=[];
 for(const x of [-1,1])for(const y of [-1,1])for(const z of [-1,1]){
  out.push({x:b.x+x*r,y:b.y+y*r,z:b.z+z*r});
  out.push({x:p.x+x*.45,y:(p.y||0)+(y+1)*h/2,z:p.z+z*.45});
 }return out;
}
