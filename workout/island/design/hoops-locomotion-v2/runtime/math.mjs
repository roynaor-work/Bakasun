// SPDX-License-Identifier: CC0-1.0
// Canonical-18 geometry and analytic two-link IK. Metres, xyzw, Y up, Z forward.
export const bones = [
  ['Root', null, [0, 0, 0]], ['Hips', 'Root', [0, .86, 0]],
  ['Spine', 'Hips', [0, .2, 0]], ['Chest', 'Spine', [0, .18, 0]],
  ['Neck', 'Chest', [0, .1, 0]], ['Head', 'Neck', [0, .13, 0]],
  ['LeftArm', 'Chest', [.16, .06, 0]], ['LeftForeArm', 'LeftArm', [0, -.27, 0]],
  ['LeftHand', 'LeftForeArm', [0, -.24, 0]], ['RightArm', 'Chest', [-.16, .06, 0]],
  ['RightForeArm', 'RightArm', [0, -.27, 0]], ['RightHand', 'RightForeArm', [0, -.24, 0]],
  ['LeftUpLeg', 'Hips', [.1, 0, 0]], ['LeftLeg', 'LeftUpLeg', [0, -.41, 0]],
  ['LeftFoot', 'LeftLeg', [0, -.37, 0]], ['RightUpLeg', 'Hips', [-.1, 0, 0]],
  ['RightLeg', 'RightUpLeg', [0, -.41, 0]], ['RightFoot', 'RightLeg', [0, -.37, 0]],
].map(([name, parent, rest]) => ({name, parent, rest}));
export const I = [0, 0, 0, 1];
export const add = (a, b) => a.map((v, i) => v + b[i]);
export const sub = (a, b) => a.map((v, i) => v - b[i]);
export const mul = (a, s) => a.map(v => v * s);
export const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);
export const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
export const unit = a => {const n = Math.hypot(...a); return n > 1e-12 ? mul(a, 1/n) : a.map(() => 0);};
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const smooth = v => {v = clamp(v); return v*v*(3-2*v);};
export const mix = (a, b, t) => Array.isArray(a) ? a.map((v, i) => v + (b[i]-v)*t) : a + (b-a)*t;
export const normalize = q => {const n = Math.hypot(...q); if (n < 1e-12) throw new Error('Zero quaternion'); return mul(q, 1/n);};
export const qm = (a, b) => [
  a[0]*b[3]+a[3]*b[0]+a[1]*b[2]-a[2]*b[1],
  a[1]*b[3]+a[3]*b[1]+a[2]*b[0]-a[0]*b[2],
  a[2]*b[3]+a[3]*b[2]+a[0]*b[1]-a[1]*b[0],
  a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2],
];
export const qi = q => {const n = dot(q, q); return [-q[0]/n, -q[1]/n, -q[2]/n, q[3]/n];};
export const rotate = (q, v) => {
  const uv = cross(q.slice(0, 3), v), uuv = cross(q.slice(0, 3), uv);
  return add(v, add(mul(uv, 2*q[3]), mul(uuv, 2)));
};
export const euler = (x = 0, y = 0, z = 0) => {
  const r = Math.PI/360;
  return qm(qm([Math.sin(x*r),0,0,Math.cos(x*r)], [0,Math.sin(y*r),0,Math.cos(y*r)]), [0,0,Math.sin(z*r),Math.cos(z*r)]);
};
export const slerp = (a, b, t) => {
  a = normalize(a); b = normalize(b);
  let d = dot(a, b); if (d < 0) {b = mul(b, -1); d = -d;}
  d = clamp(d, -1, 1);
  if (d > .9999995) return normalize(mix(a, b, t));
  const angle = Math.acos(d), den = Math.sin(angle);
  return normalize(add(mul(a, Math.sin((1-t)*angle)/den), mul(b, Math.sin(t*angle)/den)));
};
export function fk(p) {
  const out = {};
  for (const b of bones) {
    const parent = out[b.parent] ?? {position: [0,0,0], rotation: I};
    const local = b.name === 'Root' ? (p.root ?? [0,0,0]) : b.name === 'Hips' ? p.hips : b.rest;
    out[b.name] = {position: add(parent.position, rotate(parent.rotation, local)), rotation: normalize(qm(parent.rotation, p.rotations[b.name] ?? I))};
  }
  return out;
}
export const forwardPose = fk;
export function point(p, bone, local = [0,0,0]) {const b = fk(p)[bone]; return add(b.position, rotate(b.rotation, local));}
// Rotation from an orthonormal basis, with columns x,y,z.
function basisQuaternion(x, y, z) {
  const m00=x[0], m01=y[0], m02=z[0], m10=x[1], m11=y[1], m12=z[1], m20=x[2], m21=y[2], m22=z[2];
  const tr=m00+m11+m22; let q;
  if (tr > 0) {const s=2*Math.sqrt(tr+1); q=[(m21-m12)/s,(m02-m20)/s,(m10-m01)/s,s/4];}
  else if (m00 > m11 && m00 > m22) {const s=2*Math.sqrt(1+m00-m11-m22); q=[s/4,(m01+m10)/s,(m02+m20)/s,(m21-m12)/s];}
  else if (m11 > m22) {const s=2*Math.sqrt(1+m11-m00-m22); q=[(m01+m10)/s,s/4,(m12+m21)/s,(m02-m20)/s];}
  else {const s=2*Math.sqrt(1+m22-m00-m11); q=[(m02+m20)/s,(m12+m21)/s,s/4,(m10-m01)/s];}
  return normalize(q);
}
function frame(direction, pole) {
  const y = mul(unit(direction), -1);
  let z = sub(pole, mul(y, dot(y, pole)));
  if (Math.hypot(...z) < 1e-7) z = sub([0,0,1], mul(y, y[2]));
  z = unit(z); const x = unit(cross(y, z)); z = cross(x, y);
  return basisQuaternion(x, y, z);
}
export function solve(p, upper, lower, end, target, pole, orientation) {
  const w = fk(p), origin = w[upper].position;
  const parent = w[bones.find(b => b.name === upper).parent].rotation;
  const a = Math.hypot(...bones.find(b => b.name === lower).rest), b = Math.hypot(...bones.find(b => b.name === end).rest);
  const delta = sub(target, origin), raw = Math.hypot(...delta), d = clamp(raw, Math.abs(a-b)+.00001, a+b-.000001);
  const axis = raw > 1e-9 ? mul(delta, 1/raw) : [0,-1,0];
  let bend = sub(pole, mul(axis, dot(axis, pole)));
  if (Math.hypot(...bend) < 1e-7) bend = sub([0,0,1], mul(axis, axis[2]));
  bend = unit(bend);
  const along = (a*a-b*b+d*d)/(2*d), h = Math.sqrt(Math.max(0, a*a-along*along));
  const joint = add(origin, add(mul(axis, along), mul(bend, h))), actual = add(origin, mul(axis, d));
  const arm = upper.includes('Arm'), uq = frame(sub(joint, origin), arm ? mul(bend, -1) : bend);
  const flex = Math.acos(clamp((d*d-a*a-b*b)/(2*a*b), -1, 1))*180/Math.PI, signedFlex = arm ? -flex : flex;
  const lq = qm(uq, euler(signedFlex));
  p.rotations[upper] = normalize(qm(qi(parent), uq)); p.rotations[lower] = euler(signedFlex);
  p.rotations[end] = orientation ? normalize(qm(qi(lq), orientation)) : [...I];
  return {error: Math.abs(raw-d), actual};
}
export function pose(s = {}) {
  const {hips=[0,.76,0], root=[0,0,0], rootYaw=0, yaw=0, hipYaw=yaw, lean=0, roll=0, twist=0, head=0,
    leftFoot=[.12,.08,.02], rightFoot=[-.12,.08,-.02], leftHand=[.23,.86,.12], rightHand=[-.23,.86,.12]} = s;
  const p = {root:[...root], hips:[...hips], rotations:Object.fromEntries(bones.map(b => [b.name,[...I]]))};
  p.rotations.Root = euler(0, rootYaw, 0);
  p.rotations.Hips = qm(euler(0,hipYaw,0), euler(s.hipPitch ?? lean*.45,0,roll));
  p.rotations.Spine = euler(s.spinePitch ?? lean*.3,twist*.4,0);
  p.rotations.Chest = euler(s.chestPitch ?? lean*.25,twist*.6,0);
  p.rotations.Head = euler(head,s.headYaw ?? 0,0);
  const direction = rotate(euler(0,yaw+rootYaw,0), [0,0,1]), errors = [];
  for (const [side, foot, hand, sign] of [['Left',leftFoot,leftHand,1], ['Right',rightFoot,rightHand,-1]]) {
    const k = side.toLowerCase();
    errors.push(solve(p,side+'UpLeg',side+'Leg',side+'Foot',foot,s[k+'Knee'] ?? direction,euler(s[k+'FootPitch'] ?? 0,s[k+'FootYaw'] ?? 0,0)).error);
    errors.push(solve(p,side+'Arm',side+'ForeArm',side+'Hand',hand,s[k+'Elbow'] ?? rotate(euler(0,yaw+rootYaw,0),[sign*.4,-.7,-.6]),s[k+'HandAim']).error);
  }
  p.reachError = Math.max(...errors); return p;
}
