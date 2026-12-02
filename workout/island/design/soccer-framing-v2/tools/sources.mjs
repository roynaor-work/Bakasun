import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gunzipSync } from 'node:zlib';

export const root = fileURLToPath(new URL('../../../../../', import.meta.url));
export const sources = {
  base: '589b632ee2de36de772a72ce31e38a1010d3abf5',
  recordings: '5047bc76b28a2f3f0af80284b0dc99406e423094',
  before: '8675940321e145ed8112a53e373fc0f0dfea35fc',
  wire: '362de45a3641228a94f86612c1bbd106449e6186',
};
const pack = 'workout/island/design/camera-director-v1/';
const tune = 'workout/island/design/camera-framing-tune-v1/';
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
export function gitFile(ref, path) {
  return execFileSync('git', ['show', ref + ':' + path], { cwd: root, maxBuffer: 16_000_000 });
}

export async function openSources(usePatchedWire) {
  const compressed = gitFile(sources.recordings, pack + 'verification/recordings.bin.gz');
  const metadata = gitFile(sources.recordings, pack + 'verification/recordings.json.gz');
  const index = JSON.parse(gunzipSync(metadata));
  if (sha256(compressed) !== index.sha256 ||
      index.sha256 !== '0ecd8db66b38032f3eff7fb43f2078bd624a2054bf4ce4d34f291038c0a6cde2') {
    throw new Error('Recording checksum mismatch');
  }
  for (const [i, game] of index.games.entries()) {
    if (game.sport !== (i < 50 ? 'hoops' : 'soccer') || game.seed !== 4242 + (i % 50) * 7919) {
      throw new Error('Unexpected recording roster');
    }
  }
  if (index.games.length !== 100 || index.recordHz !== 5) throw new Error('Unexpected corpus size or cadence');
  const bytes = gunzipSync(compressed);
  const scratch = await mkdtemp(join(tmpdir(), 'soccer-framing-'));
  try {
    const write = (name, data) => writeFile(join(scratch, name), data);
    const load = name => import(pathToFileURL(join(scratch, name)));
    await write('recordings.mjs', gitFile(sources.recordings, pack + 'recordings.mjs'));
    await write('camera-director-framing-tune.mjs', gitFile(sources.before, tune + 'camera-director-framing-tune.mjs'));
    if (usePatchedWire) {
      for (const name of ['camera-director-wire', 'camera-director', 'camera-director-geometry', 'camera-director-adapters']) {
        await write(name + '.mjs', gitFile(sources.wire, 'workout/island/minigames/' + name + '.mjs'));
      }
      await write('camera-director-soccer-framing-v2.mjs', await readFile(new URL('../camera-director-soccer-framing-v2.mjs', import.meta.url)));
      const previousPatch = gitFile(sources.before, tune + 'tools/patches/director.patch');
      const patch = await readFile(new URL('./director.patch', import.meta.url));
      for (const input of [previousPatch, patch]) {
        for (const check of [['--check'], []]) {
          execFileSync('git', ['apply', ...check, '-p4', '-'], { cwd: scratch, input });
        }
        if (input === previousPatch) {
          await write('wire-v1.mjs', await readFile(join(scratch, 'camera-director-wire.mjs')));
        }
      }
    }
    return {
      index, bytes, metadataSha256: sha256(metadata),
      ...(await load('recordings.mjs')),
      before: await load('camera-director-framing-tune.mjs'),
      wire: usePatchedWire ? await load('camera-director-wire.mjs') : null,
      oldWire: usePatchedWire ? await load('wire-v1.mjs') : null,
      dispose: () => rm(scratch, { recursive: true, force: true }),
    };
  } catch (error) {
    await rm(scratch, { recursive: true, force: true });
    throw error;
  }
}
