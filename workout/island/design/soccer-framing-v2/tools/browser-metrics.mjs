import * as T from '../../../vendor/three.module.js';

const width = 844, height = 390;
const camera = new T.PerspectiveCamera(50, width / height, .45, 500);
const sample = new T.Vector3();

function fits(p, radius, halfHeight, centerY) {
  for (const x of [-radius, radius]) for (const y of [-halfHeight, halfHeight]) for (const z of [-radius, radius]) {
    sample.set(p.x + x, centerY + y, p.z + z).project(camera);
    if (Math.abs(sample.x) > 1 || Math.abs(sample.y) > 1 || Math.abs(sample.z) > 1) return false;
  }
  return true;
}

export async function measure(restartType) {
  const capture = restartType ? 285 : 210;
  const { frames, images, ...metadata } = await window.wire.run({
    seconds: 8, restartType, shots: [capture], keepFrames: true,
  });
  const heights = [];
  let playerClips = 0, ballClips = 0, eitherClips = 0, jumps = 0, last;
  let maxStep = 0, maxTurn = 0, maxFovStep = 0;
  for (const frame of frames) {
    const pose = frame.camera;
    camera.position.set(pose.x, pose.y, pose.z);
    camera.quaternion.set(pose.qx, pose.qy, pose.qz, pose.qw);
    camera.fov = pose.fov;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    if (last) {
      const step = camera.position.distanceTo(last.position);
      const turn = camera.quaternion.angleTo(last.quaternion) * 180 / Math.PI;
      const lens = Math.abs(camera.fov - last.fov);
      maxStep = Math.max(maxStep, step);
      maxTurn = Math.max(maxTurn, turn);
      maxFovStep = Math.max(maxFovStep, lens);
      jumps += Number(step > 2 || turn > 8 || lens > 4);
    }
    last = { position: camera.position.clone(), quaternion: camera.quaternion.clone(), fov: camera.fov };
    const requested = restartType ? frame.restart === restartType : frame.phase === 'playing';
    if (!requested) continue;
    const p = frame.player, b = frame.drawnBall;
    const playerClip = !fits(p, .55, 1.25, p.y + 1.25);
    const ballClip = !fits(b, .12, .12, b.y);
    playerClips += Number(playerClip);
    ballClips += Number(ballClip);
    eitherClips += Number(playerClip || ballClip);
    const feet = sample.set(p.x, p.y, p.z).project(camera).y;
    const head = sample.set(p.x, p.y + 2.5, p.z).project(camera).y;
    heights.push(Math.abs(head - feet) * height / 2);
  }
  const captured = frames.find(frame => frame.slot === capture);
  if (restartType ? captured?.restart !== restartType : captured?.phase !== 'playing') throw new Error('Capture phase mismatch');
  return {
    metadata, image: images[0].jpeg, captureSlot: capture,
    summary: { frames: heights.length, measuredCameraFrames: frames.length, playerClips, ballClips, eitherClips, jumps, maxStep,
      maxTurn, maxFovStep, reached: heights.filter(px => px >= 36).length,
      mean: heights.reduce((sum, px) => sum + px, 0) / heights.length },
  };
}
