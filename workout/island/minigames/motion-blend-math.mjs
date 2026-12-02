// Runtime copy of design/motion-blend-v1/math.mjs (Codex, motion blend v1, CC0). Only this header differs; tests/island-motion-blend.test.mjs keeps the two in step.
/** Original renderer-free canonical-18 mathematics. CC0-1.0. Metres, seconds, xyzw. */
export const I = Object.freeze([0, 0, 0, 1]);
export const BONES = Object.freeze([
 ['Root',null,[0,0,0]],['Hips','Root',[0,.86,0]],['Spine','Hips',[0,.2,0]],['Chest','Spine',[0,.18,0]],['Neck','Chest',[0,.1,0]],['Head','Neck',[0,.13,0]],
 ['LeftArm','Chest',[.16,.06,0]],['LeftForeArm','LeftArm',[0,-.27,0]],['LeftHand','LeftForeArm',[0,-.24,0]],['RightArm','Chest',[-.16,.06,0]],['RightForeArm','RightArm',[0,-.27,0]],['RightHand','RightForeArm',[0,-.24,0]],
 ['LeftUpLeg','Hips',[.1,0,0]],['LeftLeg','LeftUpLeg',[0,-.41,0]],['LeftFoot','LeftLeg',[0,-.37,0]],['RightUpLeg','Hips',[-.1,0,0]],['RightLeg','RightUpLeg',[0,-.41,0]],['RightFoot','RightLeg',[0,-.37,0]],
].map(([name,parent,rest])=>Object.freeze({name,parent,rest:Object.freeze(rest)})));
export const add=(a,b)=>a.map((v,i)=>v+b[i]);
export const sub=(a,b)=>a.map((v,i)=>v-b[i]);
export const scale=(a,s)=>a.map(v=>v*s);
export const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);
export const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
export const normalize=a=>{const n=Math.hypot(...a);return n>1e-15?scale(a,1/n):a.map(()=>0);};
export const qNorm=q=>{const n=Math.hypot(...q);if(!(n>1e-15)||!Number.isFinite(n))throw new RangeError('Rotation must be finite and nonzero.');return scale(q,1/n);};
export const qInv=q=>{const s=dot(q,q);return [-q[0]/s,-q[1]/s,-q[2]/s,q[3]/s];};
export const qMul=(a,b)=>[
 a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],
 a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],
 a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],
 a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2],
];
export const qYaw=y=>[0,Math.sin(y/2),0,Math.cos(y/2)];
export const wrapAngle=a=>Math.atan2(Math.sin(a),Math.cos(a));
export function qRotate(q,v){q=qNorm(q);const u=q.slice(0,3),uv=cross(u,v);return add(v,add(scale(uv,2*q[3]),scale(cross(u,uv),2)));}
export function qExp(v){const a=Math.hypot(...v);return a<1e-12?qNorm([...scale(v,.5),1]):[...scale(v,Math.sin(a/2)/a),Math.cos(a/2)];}
/** Rotation vector in radians. A reference quaternion selects a continuous log branch. */
export function qLog(q,reference){q=qNorm(q);if(reference?dot(q,reference)<0:q[3]<0)q=scale(q,-1);const n=Math.hypot(...q.slice(0,3));return n<1e-12?scale(q.slice(0,3),2):scale(q.slice(0,3),2*Math.atan2(n,q[3])/n);}
export function qSlerp(a,b,u){a=qNorm(a);b=qNorm(b);if(dot(a,b)<0)b=scale(b,-1);const d=clamp(dot(a,b),-1,1);if(d>.9999995)return qNorm(add(scale(a,1-u),scale(b,u)));const angle=Math.acos(d),s=Math.sin(angle);return qNorm(add(scale(a,Math.sin((1-u)*angle)/s),scale(b,Math.sin(u*angle)/s)));}
export const angleBetween=(a,b)=>2*Math.acos(clamp(Math.abs(dot(qNorm(a),qNorm(b))),0,1));
export function qBetween(a,b){a=normalize(a);b=normalize(b);const d=clamp(dot(a,b),-1,1);if(d<-.9999999){const axis=normalize(cross(a,Math.abs(a[0])<.8?[1,0,0]:[0,1,0]));return [...axis,0];}return qNorm([...cross(a,b),1+d]);}
export function clonePose(p){return {hips:[...p.hips],rotations:Object.fromEntries(BONES.map(b=>[b.name,qNorm(p.rotations[b.name]??I)])),root:{position:[...(p.root?.position??[0,0,0])],yaw:p.root?.yaw??0}};}
/** The actor root is applied once. Hips is an absolute local translation. */
export function forwardPose(p){const out={},actor={position:p.root?.position??[0,0,0],rotation:qYaw(p.root?.yaw??0)};for(const b of BONES){const parent=out[b.parent]??actor;out[b.name]={position:add(parent.position,qRotate(parent.rotation,b.name==='Hips'?p.hips:b.rest)),rotation:qNorm(qMul(parent.rotation,p.rotations[b.name]??I))};}return out;}
export function point(p,bone,local=[0,0,0]){const b=forwardPose(p)[bone];if(!b)throw new RangeError('Unknown bone.');return add(b.position,qRotate(b.rotation,local));}
/** Two-bone positional IK, preserving the sampled knee plane and segment twist.
 * Mutates only the supplied output pose; no stretching or root displacement.
 * Returns the unreachable ankle distance and the final positional residual.
 */
export function solveLeg(p,bone,targetWorld,orientationWorld,reference){
 if(!['LeftFoot','RightFoot'].includes(bone))throw new RangeError('IK expects a canonical foot.');
 const side=bone.slice(0,-4),upper=side+'UpLeg',lower=side+'Leg',w=forwardPose(p),hip=w[upper].position,knee=w[lower].position,ankle=w[bone].position;
 const desiredOrientation=orientationWorld??w[bone].rotation;
 if(Math.hypot(...sub(targetWorld,ankle))<1e-11&&angleBetween(desiredOrientation,w[bone].rotation)<1e-7)return {unreachable:0,residual:0};
 const l1=.41,l2=.37,delta=sub(targetWorld,hip),distance=Math.hypot(...delta),d=clamp(distance,Math.abs(l1-l2)+1e-8,l1+l2-1e-8),axis=distance>1e-12?scale(delta,1/distance):[0,-1,0];
 let pole;
 if(reference){const priorAxis=normalize(qRotate(w.Hips.rotation,reference.axis)),priorBend=qRotate(w.Hips.rotation,reference.bend),cosine=dot(priorAxis,axis);pole=cosine>-.9999999?sub(priorBend,scale(add(priorAxis,axis),dot(priorBend,axis)/(1+cosine))):sub(priorBend,scale(axis,dot(priorBend,axis)));}
 else pole=sub(sub(knee,hip),scale(axis,dot(sub(knee,hip),axis)));
 if(Math.hypot(...pole)<1e-8){const forward=qRotate(w.Hips.rotation,[0,0,1]);pole=sub(forward,scale(axis,dot(forward,axis)));if(Math.hypot(...pole)<1e-8)pole=cross(axis,[1,0,0]);}
 pole=normalize(pole);const along=(l1*l1-l2*l2+d*d)/(2*d),height=Math.sqrt(Math.max(0,l1*l1-along*along)),desiredKnee=add(hip,add(scale(axis,along),scale(pole,height))),actualAnkle=add(hip,scale(axis,d));
 const uq=qNorm(qMul(qBetween(sub(knee,hip),sub(desiredKnee,hip)),w[upper].rotation)),lq=qNorm(qMul(qBetween(sub(ankle,knee),sub(actualAnkle,desiredKnee)),w[lower].rotation));
 p.rotations[upper]=qNorm(qMul(qInv(w.Hips.rotation),uq));p.rotations[lower]=qNorm(qMul(qInv(uq),lq));p.rotations[bone]=qNorm(qMul(qInv(lq),desiredOrientation));
 return {unreachable:Math.abs(distance-d),residual:Math.hypot(...sub(forwardPose(p)[bone].position,targetWorld))};
}
