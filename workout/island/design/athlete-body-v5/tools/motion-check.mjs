// SPDX-License-Identifier: CC0-1.0
import {writeFile} from 'node:fs/promises';
import {T, loadData, roles, belongsTo, originalPlayer, captureClips} from './data.mjs';
import {createContactMotion} from '../runtime/contact-motion.mjs';

const data = await loadData();
const sides = ['Left', 'Right'];
const requested = process.argv.slice(2);
const selected = requested.length ? roles.filter(role => requested.includes(role)) : roles;
const v = new T.Vector3();
const xyDelta = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const extreme = (record, field, value, info) => {
  if (value > (record[field]?.value ?? -Infinity)) record[field] = {value, ...info};
};
const meshProbes = actor => actor.meshes.full.filter(mesh => mesh.isSkinnedMesh).map(mesh => {
  const {position, skinIndex, skinWeight, _region} = mesh.geometry.attributes;
  const names = mesh.skeleton.bones.map(bone => bone.name);
  const ids = sides.map(() => []);
  for (let i = 0; i < position.count; i++) {
    const joints = [skinIndex.getX(i), skinIndex.getY(i), skinIndex.getZ(i), skinIndex.getW(i)];
    const weights = [skinWeight.getX(i), skinWeight.getY(i), skinWeight.getZ(i), skinWeight.getW(i)];
    const name = names[joints[weights.indexOf(Math.max(...weights))]];
    for (const [side, prefix] of sides.entries()) {
      if (name === prefix + 'Foot' || (name === prefix + 'Leg' && position.getY(i) < .25)) {
        ids[side].push({i, name, region: _region.getX(i), footWeight: name.endsWith('Foot') ? Math.max(...weights) : 0});
      }
    }
  }
  const bind = mesh.skeleton.boneInverses.map(matrix => matrix.clone().multiply(mesh.bindMatrix));
    const rigid = ids.map(entries => entries.filter(e => e.footWeight === 1).map(e => ({
      mesh,
      index: e.i,
      local: new T.Vector3().fromBufferAttribute(position, e.i)
        .applyMatrix4(bind[mesh.skeleton.bones.findIndex(bone => bone.name === e.name)]),
    })));
    return {mesh, ids, rigid};
});

function minima(probes, status, detail) {
  const result = [Infinity, Infinity];
  for (const {mesh, ids} of probes) {
    for (const [side, entries] of ids.entries()) {
      for (const entry of entries) {
        mesh.getVertexPosition(entry.i, v).applyMatrix4(mesh.matrixWorld);
        if (!Number.isFinite(v.x + v.y + v.z)) status.nonFinite++;
        result[side] = Math.min(result[side], v.y);
        if (v.y < 0) extreme(status, 'penetrationM', -v.y, {...detail, side: sides[side],
          mode: mesh.name, joint: entry.name, region: entry.region, weight: entry.footWeight,
          worldVertex: v.toArray(), footPivotY: mesh.skeleton.getBoneByName(sides[side] + 'Foot').matrixWorld.elements[13]});
      }
    }
  }
  return result;
}

function wholeMeshMinimum(probes, status) {
  let result = Infinity;
  for (const {mesh} of probes) {
    for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
      mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld);
      if (!Number.isFinite(v.x + v.y + v.z)) status.nonFinite++;
      result = Math.min(result, v.y);
    }
  }
  return result;
}

function joints(actor, poses, status, detail, prior) {
  for (const [i, bone] of Object.values(actor.bones).entries()) {
    const curr = poses[i];
    curr.p.setFromMatrixPosition(bone.matrixWorld);
    bone.getWorldQuaternion(curr.q);
    if (!Number.isFinite(curr.p.x + curr.p.y + curr.p.z + curr.q.x + curr.q.y + curr.q.z + curr.q.w)) status.nonFinite++;
    if (prior) {
      const item = {...detail, joint: bone.name};
      extreme(status, 'boneJumpM', curr.p.distanceTo(prior[i].p), item);
      extreme(status, 'boneTurnRad', curr.q.angleTo(prior[i].q), item);
      if (/(Leg|Foot)$/.test(bone.name)) {
        extreme(status, 'legJumpM', curr.p.distanceTo(prior[i].p), item);
        extreme(status, 'legTurnRad', curr.q.angleTo(prior[i].q), item);
        if (detail.dense) extreme(status, 'legJumpDenseM', curr.p.distanceTo(prior[i].p), item);
      }
    }
  }
}

function probeAt(cloud, point) {
  let match, minimum = Infinity;
  for (const candidate of cloud) {
    const d = candidate.local.distanceToSquared(point);
    if (d < minimum) { match = candidate; minimum = d; }
  }
  if (minimum > 1e-12) throw Error('The planted point has no corresponding skinned vertex');
  return match;
}

function plantedTracks(windows, support, clouds) {
  return windows.map((list, side) => list.map(window => {
    const point = new T.Vector3().fromArray(support[sides[side]], window.point);
    return {window, before: [], after: [], matches: clouds.map(actor => probeAt(actor[side], point))};
  }));
}

function range2D(points) {
  let diameter = 0, adjacent = 0;
  for (let i = 0; i < points.length; i++) {
    if (i) adjacent = Math.max(adjacent, xyDelta(points[i], points[i-1]));
    for (let j = 0; j < i; j++) diameter = Math.max(diameter, xyDelta(points[i], points[j]));
  }
  return {diameter, adjacent};
}

const initialStatus = () => ({nonFinite: 0, belowFloorFrames: 0, plantedWindows: 0, plantedSamples: 0,
  windowsOver20mm: 0, penetrationM: {value: 0}, plantDriftM: {value: 0}, plantAdjacentM: {value: 0},
  wholeBodyPenetrationM: {value: 0}, proximityAdjacentM: {value: 0},
  bodyBelowFloorFrames: 0, contactBandPairs: 0});
const result = [];
try {
  for (const role of selected) {
    const a = data.actor(role, false), b = data.actor(role, true);
    const beforePose = originalPlayer(a), contact = createContactMotion(T, b);
    const actors = [a, b], probes = actors.map(meshProbes), stats = [initialStatus(), initialStatus()];
    const frames = [0, 1].map(() => [0, 1].map(() => Object.values(a.bones).map(() =>
      ({p: new T.Vector3(), q: new T.Quaternion()}))));
    let samples = 0, clips = 0, samplesInAir = 0, correctedSamplesInAir = 0;
    const fixedPoints = b.root.userData.shoeSupport;
    const clouds = probes.map(levels => sides.map((_, side) => levels.flatMap(level => level.rigid[side])));
    const midPoint = clouds.map(legs => legs.map(cloud => {
      const bottom = Math.min(...cloud.map(candidate => candidate.local.y));
      return probeAt(cloud, cloud.filter(candidate => candidate.local.y <= bottom + .004)
        .reduce((a, b) => Math.abs(a.local.x) + Math.abs(a.local.z - .06) <=
          Math.abs(b.local.x) + Math.abs(b.local.z - .06) ? a : b).local);
    }));
    let retainedHighFlight = 0, highFlight = 0;
    const worstPoseCorrectionM = {}, bindLengthErrorM = {};
    let wholeBodySamples = 0;
    for (const [id, clip] of data.clips) {
      if (!belongsTo(role, id)) continue;
      clips++;
      const windows = plantedTracks(contact.windows(clip), fixedPoints, clouds);
      const dense = captureClips[role].includes(id);
      const count = dense ? Math.max(32, Math.ceil(clip.duration * 120)) : 32;
      const regular = Array.from({length: 33}, (_, i) => i * clip.duration / 32);
      const times = new Set(regular);
      if (dense) for (let i = 0; i <= count; i++) times.add(i * clip.duration / count);
      for (const list of windows) for (const {window} of list) {
        times.add(window.start);
        times.add(window.wrap ? window.end - clip.duration : window.end);
        for (let i = 1; i < 5; i++) {
          const t = window.start + (window.end - window.start)*i/5;
          times.add(t > clip.duration ? t - clip.duration : t);
        }
      }
      let index = 0;
      let previous = null, previousBand = null, regularIndex = 0;
      for (const time of [...times].sort((x, y) => x - y)) {
        if (previous !== null && time - previous < 1e-7) continue;
        const detail = {clip: id, timeSec: time, stepSec: previous === null ? null : time - previous, dense};
        const baseFrame = Math.abs(time - regular[regularIndex]) < 1e-7;
        if (baseFrame) regularIndex++;
        beforePose(clip, time);
        contact.pose(clip, time);
        b.root.updateMatrixWorld(true);
        const ground = probes.map((p, n) => minima(p, stats[n], detail));

        if (Math.min(...ground[0]) > .045) samplesInAir++;
        if (Math.min(...ground[0]) > .045 && Math.min(...ground[1]) > .04) correctedSamplesInAir++;
        if (Math.min(...ground[0]) > .12) {
          highFlight++;
          if (Math.min(...ground[1]) > .04) retainedHighFlight++;
        }
        const hips = a.bones.Hips.getWorldPosition(new T.Vector3()).distanceTo(b.bones.Hips.getWorldPosition(new T.Vector3()));
        extreme(worstPoseCorrectionM, 'hips', hips, detail);
        if (baseFrame || dense) wholeBodySamples++;
        for (const [n, actor] of actors.entries()) {
          if (Math.min(...ground[n]) < -1e-8) stats[n].belowFloorFrames++;
          if (baseFrame || dense) {
            const minimum = wholeMeshMinimum(probes[n], stats[n]);
            if (minimum < -1e-8) stats[n].bodyBelowFloorFrames++;
            extreme(stats[n], 'wholeBodyPenetrationM', Math.max(0, -minimum), detail);
          }
          const parity = index % 2;
          joints(actor, frames[n][parity], stats[n], detail, index ? frames[n][1 - parity] : null);
        }
        for (const bone of Object.values(b.bones)) {
          if (bone.name === 'Hips' || !bone.parent?.isBone) continue;
          const original = a.bones[bone.name];
          const aLength = v.setFromMatrixPosition(original.matrixWorld)
            .distanceTo(new T.Vector3().setFromMatrixPosition(original.parent.matrixWorld));
          const bLength = v.setFromMatrixPosition(bone.matrixWorld)
            .distanceTo(new T.Vector3().setFromMatrixPosition(bone.parent.matrixWorld));
          extreme(bindLengthErrorM, 'length', Math.abs(aLength - bLength), {...detail, bone: bone.name});
        }
        if (baseFrame) {
          const band = midPoint.map((legs, n) => legs.map(({mesh, index}, side) => ({
            near: Math.abs(ground[n][side]) <= .03,
            p: mesh.getVertexPosition(index, new T.Vector3()).applyMatrix4(mesh.matrixWorld),
          })));
          for (const [n, legs] of band.entries()) for (const [side, current] of legs.entries()) {
            const prev = previousBand?.[n][side];
            if (prev?.near && current.near) {
              stats[n].contactBandPairs++;
              extreme(stats[n], 'proximityAdjacentM', xyDelta(current.p, prev.p), {...detail, side: sides[side]});
            }
          }
          previousBand = band;
        }
        for (const [side, list] of windows.entries()) {
          for (const track of list) {
            const w = track.window;
            const effective = w.wrap && time < w.start ? time + clip.duration : time;
            if (effective < w.start - 1e-8 || effective > w.end + 1e-8) continue;
            for (const [n, {mesh, index}] of track.matches.entries()) {
              const marker = mesh.getVertexPosition(index, new T.Vector3()).applyMatrix4(mesh.matrixWorld);
              const trace = n ? track.after : track.before;
              trace.push({time: effective, marker});
              stats[n].plantedSamples++;
              extreme(stats[n], 'plantedSoleClearanceM', Math.abs(ground[n][side]), {...detail, side: sides[side]});
              extreme(stats[n], 'markedPointHeightM', Math.abs(marker.y), {...detail, side: sides[side]});
            }
          }
        }
        previous = time;
        index++;
        samples++;
      }
      for (const [side, list] of windows.entries()) for (const track of list) {
        for (const [n, field] of ['before', 'after'].entries()) {
          const trace = track[field].sort((a, b) => a.time - b.time).map(x => x.marker);
          const {diameter, adjacent} = range2D(trace);
          const label = {clip: id, side: sides[side], window: track.window, samples: trace.length};
          extreme(stats[n], 'plantDriftM', diameter, label);
          extreme(stats[n], 'plantAdjacentM', adjacent, label);
          stats[n].plantedWindows++;
          if (diameter > .02) stats[n].windowsOver20mm++;
        }
      }
    }
    result.push({role, clips, samples, wholeBodySamples, sourceInAirSamples: samplesInAir, retainedInAirSamples: correctedSamplesInAir,
      highFlight, retainedHighFlight, worstPoseCorrectionM: worstPoseCorrectionM.hips,
      bindLengthErrorM: bindLengthErrorM.length, v4: stats[0], v5: stats[1]});
    console.log(JSON.stringify(result.at(-1)));
    a.dispose();
    b.dispose();
  }
  const out = requested.length ? new URL('file:///tmp/athlete-motion-diagnostic.json') : new URL('../verification/motion.json', import.meta.url);
  await writeFile(out, JSON.stringify({units: 'm / rad / s', baseSamplesPerClip: 33, additionalSamplesPerSecondOnCapturedClips: 120,
    plantedMetric: 'XZ diameter of the same material point over identical source-defined windows', result}, null, 2) + '\n');
  if (result.some(r => r.v5.belowFloorFrames || r.v5.bodyBelowFloorFrames || r.v5.windowsOver20mm ||
      r.v5.nonFinite || r.v5.plantedSoleClearanceM.value > .001 || r.bindLengthErrorM.value > 1e-6 ||
      r.retainedHighFlight !== r.highFlight)) process.exitCode = 1;
} finally { await data.cleanup(); }
