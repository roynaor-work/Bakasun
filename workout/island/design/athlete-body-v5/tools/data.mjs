// SPDX-License-Identifier: CC0-1.0
import {mkdtemp, readFile, rm, symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import * as T from '../../../vendor/three.module.js';
import {GLTFLoader} from '../../../vendor/GLTFLoader.js';
import {clone} from '../../../vendor/SkeletonUtils.js';
import {loadMotionCatalog} from '../../athlete-body-v2/runtime/motion.mjs';
import {createAthleteV5Instance, loadAthleteV5, V5_BODIES} from '../runtime/athlete.mjs';
import {extractV4, island, repo} from './local.mjs';

export {T, V5_BODIES};
export const roles = Object.keys(V5_BODIES);
export const sportFor = role => ['soccer', 'goalkeeper'].includes(role) ? 'soccer' : 'basketball';
export const belongsTo = (role, id) => sportFor(role) === 'soccer' ? id.startsWith('soccer-') :
  id.startsWith('hoops-v11/') || id.startsWith('hoops-tall-v12/' + role + '/');
export const kit = {primary: '#235eaa', secondary: '#f1c453', shorts: '#152b4a', socks: '#235eaa', boots: '#263038'};

export async function loadData() {
  const scratch = await mkdtemp(path.join(tmpdir(), 'athlete-motion-'));
  const cleanup = () => rm(scratch, {recursive: true, force: true});
  try {
    const root4 = extractV4(scratch);
    const tempIsland = path.join(scratch, island.slice(1));
    await Promise.all(['minigames', 'vendor'].map(dir =>
      symlink(path.join(repo, island.slice(1), dir), path.join(tempIsland, dir), 'dir')));
    const v4 = await import(pathToFileURL(path.join(root4, 'runtime/athlete.mjs')));
    const loader = new GLTFLoader();
    const load = async url => {
      const file = new URL(url);
      if (file.protocol !== 'file:') throw Error('GLB must be local');
      const data = await readFile(file);
      return loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '');
    };
    const realFetch = globalThis.fetch;
    // Use the exact catalog adapters from v2, with file-only I/O in Node.
    globalThis.fetch = async url => {
      const file = new URL(url);
      if (file.protocol !== 'file:') throw Error('Motion must be local');
      return new Response(await readFile(file));
    };
    const [before, after, clips] = await Promise.all([
      v4.loadAthleteV4(load, {T, bodies: roles}), loadAthleteV5(load, {T, bodies: roles}), loadMotionCatalog(T),
    ]).finally(() => { globalThis.fetch = realFetch; });
    const actor = (role, corrected) => {
      const opts = {bodyId: role, height: V5_BODIES[role].height, style: sportFor(role), cloneRig: clone,
        appearance: {skin: '#bd8058', hairStyle: 'crop'}, kit, number: 23};
      return corrected ? createAthleteV5Instance(T, after, opts) : v4.createAthleteV4Instance(T, before, opts);
    };
    return {actor, clips, cleanup};
  } catch (error) { await cleanup(); throw error; }
}

export function originalPlayer(actor) {
  const mixer = new T.AnimationMixer(actor.root);
  let action, current;
  return (clip, t) => {
    if (current !== clip) {
      mixer.stopAllAction();
      action = mixer.clipAction(clip);
      action.setLoop(T.LoopOnce, 1);
      action.clampWhenFinished = true;
      action.play();
      current = clip;
    }
    action.time = t;
    mixer.update(0);
    actor.root.updateMatrixWorld(true);
  };
}

export const captureClips = {
  soccer: ['soccer-v12/v9/run', 'soccer-v9/long_shot', 'soccer-v12/v9/run_brake'],
  goalkeeper: ['soccer-v12/v9/goalkeeper_getup'],
  guard: ['hoops-tall-v12/guard/dribble_forward', 'hoops-tall-v12/guard/jump_shot', 'hoops-tall-v12/guard/defensive_slide_left'],
  wing: ['hoops-tall-v12/wing/rebound_land'],
  center: ['hoops-tall-v12/center/dunk_two_hands'],
};
