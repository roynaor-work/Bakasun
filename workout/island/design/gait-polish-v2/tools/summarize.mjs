import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const [source, destination, separateHoopsSource = source] = process.argv.slice(2);
if (!source || !destination) throw Error('Usage: node summarize.mjs RAW_DIR VERIFICATION_DIR [HOOPS_RAW_DIR]');
const variants = ['before', 'after', 'v2-off-v3', 'stock', 'stock-wired'];
const packagedLayer = createHash('sha256').update(await readFile(new URL('../gait-v3.mjs', import.meta.url))).digest('hex');
const summary = {};
const seedRows = [['sport', 'variant', 'seed', 'live_frames', 'actor_frames', 'digest',
  'peak', 'max_step_m', 'jerk_m_per_tick', 'same_pose', 'moving_pairs', 'ankle_travel_m',
  'ankle_pairs', 'falls_dribbler', 'falls_defender']];

for (const sport of ['soccer', 'hoops']) {
  const folder = sport === 'hoops' ? separateHoopsSource : source;
  const runs = await Promise.all(variants.map(async variant =>
    JSON.parse(await readFile(resolve(folder, sport + '-' + variant + '.json'), 'utf8'))));
  const proofs = Object.fromEntries(runs.map(run => [run.variant, run.digest]));
  const comparisons = {
    beforeAndAfter: proofs.before === proofs.after,
    v2WithV3Absent: proofs.before === proofs['v2-off-v3'],
    stockWithBothFlagsAbsent: proofs.stock === proofs['stock-wired'],
  };
  if (Object.values(comparisons).includes(false)) throw Error('Simulation change in ' + sport);
  const details = {};
  for (const run of runs) {
    const { variant, records, seconds, modelTicks, metadata, metrics, errors, unavailable, external, layerDigest } = run;
    const expected = createHash('sha256');
    if (records.length !== 50 || seconds !== 18 || modelTicks !== 1080 ||
        !/swiftshader/i.test(metadata.gpu) || metadata.exposedWasm !== 'undefined' ||
        errors.length || external.length) throw Error('Incomplete or non-offline run: ' + sport + '/' + variant);
    if (['after', 'v2-off-v3', 'stock-wired'].includes(variant) && layerDigest !== packagedLayer) {
      throw Error('Run did not use the packaged layer: ' + sport + '/' + variant);
    }
    for (const [index, row] of records.entries()) {
      if (row.seed !== 4242 + 7919 * index || !/^[0-9a-f]{64}$/.test(row.digest)) {
        throw Error('Unexpected seed or digest: ' + sport + '/' + variant);
      }
      expected.update(row.seed + ':' + row.digest + '\n');
      const m = row.metrics?.byScope.all;
      const falls = row.metrics?.falls;
      seedRows.push([sport, variant, row.seed, row.liveFrames, row.actorFrames, row.digest,
        m?.peak, m?.maxStep, m?.jerkSamples ? m.jerk / m.jerkSamples : null, m?.same, m?.moving,
        m?.plantedSamples ? m.plantedTravel / m.plantedSamples : null, m?.plantedSamples,
        falls ? falls.dribbler ?? 0 : null, falls ? falls.defender ?? 0 : null]);
    }
    if (expected.digest('hex') !== run.digest) throw Error('Digest mismatch: ' + sport + '/' + variant);
    const { gpu, chromium, stage, viewport, buffer, rendererDpr, motionPack, rigs, fallbacks } = metadata;
    details[variant] = { flags: run.flags, layerDigest, liveFrames: records.reduce((total, row) => total + row.liveFrames, 0),
      image: { gpu, chromium, stage, viewport, buffer, rendererDpr, motionPack, rigs, fallbacks },
      errors, unavailable, external, metrics };
  }
  summary[sport] = { commit: runs[0].declaredSource, release: runs[0].release, seeds: 50, seconds: 18,
    modelTicksPerSeed: 1080, proofs, comparisons, variants: details };
}

await mkdir(destination, { recursive: true });
await Promise.all([
  writeFile(resolve(destination, 'summary.json'), JSON.stringify(summary, null, 2) + '\n'),
  writeFile(resolve(destination, 'seeds.csv'), seedRows.map(row => row.join(',')).join('\n') + '\n'),
]);
