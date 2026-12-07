import { spawnSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CATALOG, dbGain, pcmRate } from '../catalog.mjs';
import { synthesize } from '../synthesis.mjs';
import { SOCCER_FX_SOUNDS } from '../../../minigames/soccer-v24.mjs';
import { HOOPS_REFEREE_WHISTLES } from '../../../minigames/hoops-v241.mjs';
import { hoopsImpactSamples, hoopsImpactCue } from '../../../minigames/hoops-polish-audio.mjs';

const island = new URL('../../../', import.meta.url);
const file = path => fileURLToPath(new URL(path, island));
const mix = JSON.parse(readFileSync(file('design/audio/mix.json')));
const config = JSON.parse(readFileSync(file('data/config.json')));
const hoopsMaster = config.minigames.streetSlam.audio.volume;
const inputMaster = dbGain(mix.master.recommended_gain_db);

function legacy(key, { scale = 1, lowpass } = {}) {
  const asset = mix.assets[key];
  return {
    path: file('design/audio/' + asset.file),
    gain: asset.recommended_gain_linear * inputMaster * scale * (key.startsWith('basketball/') ? hoopsMaster : 1),
    highpass: asset.filters.highpass_hz,
    lowpass: lowpass ? Math.min(lowpass, asset.filters.lowpass_hz || lowpass) : asset.filters.lowpass_hz,
  };
}
function soccerFx(key) {
  const spec = SOCCER_FX_SOUNDS['v24/' + key];
  return { path: file('assets/soccer-v24/fx/audio/' + spec.file), gain: inputMaster * dbGain(spec.gainDb) };
}
function soccerWhistle(kind) {
  return { path: file('assets/soccer-v241/audio/whistle-' + kind + '.ogg'), gain: inputMaster * mix.assets['soccer/whistle'].recommended_gain_linear };
}
function impact(kind, speed) {
  const cue = hoopsImpactCue(kind, speed);
  const spec = new Map(hoopsImpactSamples()).get('impact:' + cue.sample);
  return {
    path: fileURLToPath(spec.url), gain: spec.recommended_gain_linear * cue.volume * inputMaster * hoopsMaster,
    highpass: spec.filters.highpass_hz, lowpass: spec.filters.lowpass_hz, attack: .003,
  };
}
const hoopsFoul = HOOPS_REFEREE_WHISTLES.foul;
const baseline = {
  soccer: {
    kick: soccerFx('kick-strong'), pass: soccerFx('kick-soft'), ball: soccerFx('ball-land'),
    post: soccerFx('post-hit'), bar: soccerFx('crossbar-hit'), net: soccerFx('net-rustle'), save: soccerFx('keeper-catch'),
    'whistle-short': soccerWhistle('kickoff'), 'whistle-double': soccerWhistle('halftime'), 'whistle-triple': soccerWhistle('fulltime'),
    'crowd-bed': { ...legacy('soccer/ambience-loop'), disabled: true },
    'crowd-build': legacy('soccer/crowd-excited', { lowpass: 1100 }),
    'crowd-cheer': legacy('soccer/crowd-goal', { lowpass: 1100, scale: 1.25 }),
  },
  hoops: {
    pass: { path: file('assets/audio/g3h/pass.ogg'), gain: .5 * .8 * inputMaster * hoopsMaster },
    release: { path: file('assets/audio/g3h/pass.ogg'), gain: .5 * .45 * inputMaster * hoopsMaster },
    floor: impact('floor', 4), rim: impact('rim', 4), board: impact('board', 4), net: impact('net'),
    'whistle-short': { path: file('assets/hoops-v241/referee-audio/' + hoopsFoul.id + '.ogg'), gain: hoopsFoul.volume * .9 * inputMaster * hoopsMaster },
    'crowd-bed': { ...legacy('basketball/ambience-loop'), disabled: true },
    'crowd-cheer': legacy('basketball/crowd-excited'),
  },
};

function ffmpeg(input, filters, pcm) {
  const result = spawnSync('ffmpeg', ['-hide_banner', '-nostdin', ...input, '-af', filters, '-f', 'null', '-'], {
    input: pcm, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024,
  });
  if (result.status !== 0) throw new Error(result.stderr, { cause: result.error });
  return result.stderr;
}
function metrics(input, filters, pcm) {
  const log = ffmpeg(input, [...filters, 'aresample=48000', 'apad=whole_dur=0.4', 'ebur128=peak=true'].join(','), pcm);
  const summary = log.slice(log.lastIndexOf('Integrated loudness:'));
  const [lufs, peak] = [/I:\s+(-?[\d.]+) LUFS/, /Peak:\s+(-?[\d.]+) dBFS/].map(pattern => Number(pattern.exec(summary)?.[1]));
  if (!Number.isFinite(lufs) || !Number.isFinite(peak)) throw new Error(summary);
  return { lufs, peak };
}
function rms(input, filters, pcm) {
  const log = ffmpeg(input, [...filters, 'astats=reset=0'].join(','), pcm);
  const sum = log.slice(log.lastIndexOf('Overall'));
  return Number(/RMS level dB: (-?[\d.]+)/.exec(sum)?.[1]);
}
function crowdBand(input, filters, pcm) {
  const base = rms(input, [...filters, 'aresample=48000'], pcm);
  const filtered = rms(input, [...filters, 'aresample=48000', 'highpass=f=2000:p=2', 'lowpass=f=5000:p=2'], pcm);
  return +(100 * 10 ** ((filtered - base) / 10)).toFixed(2);
}
function previous(spec, sport, cue) {
  if (!spec) return null;
  const bytes = statSync(spec.path).size;
  const relative = spec.path.slice(file('').length);
  if (spec.disabled) return { disabled: true, bytes, file: relative };
  const filters = ['highpass', 'lowpass'].filter(key => spec[key]).map(key => key + '=f=' + spec[key] + ':t=q:w=.7071');
  const probe = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=channels:format=duration', '-of', 'json', spec.path], { encoding: 'utf8' });
  if (probe.status !== 0) throw new Error(probe.stderr, { cause: probe.error });
  const source = JSON.parse(probe.stdout);
  filters.push('volume=' + spec.gain, 'afade=t=in:d=' + (spec.attack ?? .04));
  if (sport === 'soccer') filters.push('afade=t=out:st=' + Math.max(.04, +source.format.duration - .04) + ':d=0.04');
  if (source.streams[0].channels === 1) filters.push('pan=stereo|c0=c0|c1=c0');
  const input = ['-i', spec.path];
  return {
    ...(cue.startsWith('crowd-') ? { band: crowdBand(input, filters) } : {}),
    ...metrics(input, filters), bytes, file: relative,
  };
}
function runtimePcm(sport, cue, db) {
  const channels = synthesize(sport, cue), frames = channels[0].length, rate = pcmRate(cue);
  const data = Buffer.alloc(frames * channels.length * 4);
  const gain = dbGain(db) * (cue === 'crowd-bed' ? .58 : 1);
  for (let i = 0; i < frames; i++) {
    for (let c = 0; c < channels.length; c++) data.writeFloatLE(channels[c][i] * gain, (i * channels.length + c) * 4);
  }
  const filters = channels.length === 1 ? ['pan=stereo|c0=c0|c1=c0'] : [];
  return { data, filters, input: ['-f', 'f32le', '-ar', String(rate), '-ac', String(channels.length), '-i', 'pipe:0'] };
}

const results = [];
for (const [sport, cues] of Object.entries(CATALOG)) {
  for (const [cue, [seconds, db]] of Object.entries(cues)) {
    const timings = [];
    for (let i = 0; i < 9; i++) {
      const start = performance.now();
      synthesize(sport, cue);
      timings.push(performance.now() - start);
    }
    const coldMs = +timings[0].toFixed(2);
    const warm = timings.slice(1).sort((a, b) => a - b);
    const medianMs = +((warm[3] + warm[4]) / 2).toFixed(2);
    const { data, input, filters } = runtimePcm(sport, cue, db);
    const before = previous(baseline[sport][cue], sport, cue);
    const after = {
      ...metrics(input, filters, data), pcmBytes: data.length, coldMs, medianMs,
      ...(cue.startsWith('crowd-') ? { band: crowdBand(input, filters, data) } : {}),
    };
    results.push({ sport, cue, seconds, before, after });
  }
}
console.log(JSON.stringify({ node: process.version, ffmpeg: spawnSync('ffmpeg', ['-version'], { encoding: 'utf8' }).stdout.split('\n')[0], results }, null, 2));
