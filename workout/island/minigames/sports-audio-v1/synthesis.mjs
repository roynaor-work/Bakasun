import { CATALOG, pcmRate } from './catalog.mjs';

const PCM_RATE = pcmRate('kick');
const CROWD_RATE = pcmRate('crowd-bed');
const TAU = 2 * Math.PI;
const clamp = value => Math.max(0, Math.min(1, value));
const smooth = value => {
  const x = clamp(value);
  return x * x * (3 - 2 * x);
};
function random(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
function seedFor(text) {
  let seed = 2166136261;
  for (const char of text) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619);
  return seed;
}

// A gently damped resonator or a pitch-dropping membrane, plus a separately shaped contact.
function mode(frequency, decay, level, sweep = 0) {
  return { frequency, decay, level, sweep };
}
function texture(low, high, decay, level, hits = [0]) {
  return { low, high, decay, level, hits };
}
const foley = {
  soccer: {
    kick: { modes: [mode(101, .048, .75, .42), mode(228, .024, .16, .22)], noise: texture(270, 2600, .014, .66, [0, .011]) },
    pass: { modes: [mode(144, .028, .56, .31), mode(313, .016, .14)], noise: texture(460, 2900, .016, .49) },
    ball: { modes: [mode(86, .050, .70, .24), mode(178, .025, .22)], noise: texture(140, 980, .024, .45) },
    post: { modes: [mode(133, .035, .44, .20), mode(687, .075, .41), mode(1223, .062, .23), mode(2159, .039, .13)], noise: texture(420, 4900, .009, .53) },
    bar: { modes: [mode(122, .033, .37, .20), mode(493, .089, .45), mode(907, .069, .22), mode(1739, .043, .15)], noise: texture(390, 4400, .011, .50) },
    net: { modes: [mode(126, .042, .30, .25)], noise: texture(345, 3770, .037, .96, [0, .027, .057, .096, .148, .196]) },
    save: { modes: [mode(137, .023, .37, .29), mode(272, .019, .20)], noise: texture(360, 3400, .022, .85, [0, .019]) },
    step: { modes: [mode(104, .027, .35, .28)], noise: texture(220, 2100, .023, .67, [0, .041]) },
  },
  hoops: {
    release: { modes: [mode(185, .023, .20, .24)], noise: texture(520, 4100, .021, .75, [0, .021]) },
    pass: { modes: [mode(164, .032, .56, .44), mode(325, .019, .18)], noise: texture(480, 3450, .018, .61) },
    floor: { modes: [mode(104, .051, .82, .52), mode(261, .037, .37, .24), mode(521, .022, .18, .19)], noise: texture(510, 4430, .014, .62) },
    rim: { modes: [mode(155, .028, .42, .29), mode(744, .064, .48), mode(1193, .052, .27), mode(2293, .036, .16)], noise: texture(510, 5100, .009, .63) },
    board: { modes: [mode(157, .043, .47, .28), mode(367, .051, .43), mode(549, .034, .19), mode(1267, .021, .13)], noise: texture(490, 4500, .013, .56) },
    net: { modes: [mode(171, .029, .17, .20)], noise: texture(740, 4600, .034, .97, [0, .022, .050, .072, .101, .149]) },
    step: { modes: [mode(132, .031, .37, .38), mode(322, .024, .13)], noise: texture(610, 3580, .024, .73, [0, .045]) },
  },
};

const coefficient = (hz, rate = PCM_RATE) => 1 - Math.exp(-TAU * hz / rate);
function scaled(samples, targetPeak) {
  let peak = 0;
  for (const channel of samples) {
    for (const sample of channel) peak = Math.max(peak, Math.abs(sample));
  }
  const gain = targetPeak / (peak || 1);
  for (const channel of samples) {
    for (let i = 0; i < channel.length; i++) channel[i] *= gain;
  }
  return samples;
}

function contact(sport, cue, length, rng) {
  const { modes, noise } = foley[sport][cue];
  const dry = new Float32Array(length);
  const oscillators = modes.map(m => ({ ...m, phase: 0, amplitude: m.level, fall: Math.exp(-1 / (PCM_RATE * m.decay)) }));
  const high = coefficient(noise.high);
  const low = coefficient(noise.low);
  const noiseDecay = Math.exp(-1 / (PCM_RATE * noise.decay));
  const hits = noise.hits.map(t => Math.round(t * PCM_RATE));
  let fast = 0, slow = 0, amplitude = 0, hit = 0;
  for (let i = 0; i < length; i++) {
    let value = 0;
    const bend = Math.exp(-i / (PCM_RATE * .024));
    for (const m of oscillators) {
      const drop = m.sweep * bend;
      m.phase += TAU * m.frequency * (1 + drop) / PCM_RATE;
      value += Math.sin(m.phase) * m.amplitude;
      m.amplitude *= m.fall;
    }
    if (i === hits[hit]) {
      amplitude += noise.level * (1 - hit * .104);
      hit++;
    }
    const white = 2 * rng() - 1;
    fast += high * (white - fast);
    slow += low * (fast - slow);
    dry[i] = (value + amplitude * (fast - slow)) * smooth(i / 28);
    amplitude *= noiseDecay;
  }
  const reflections = sport === 'hoops' ? [[.019, .16], [.041, .10], [.072, .056]] : [[.036, .067]];
  const taps = reflections.map(([delay, gain]) => [Math.round(delay * PCM_RATE), gain]);
  const out = dry.map((value, i) => {
    for (const [delay, gain] of taps) if (i >= delay) value += dry[i - delay] * gain;
    return value * smooth((length - i - 1) / (PCM_RATE * .025));
  });
  return scaled([out], .79);
}

const blasts = {
  'whistle-short': [[0, .235]],
  'whistle-double': [[0, .16], [.272, .207]],
  'whistle-triple': [[0, .15], [.25, .17], [.509, .34]],
};
function whistle(sport, cue, length, rng) {
  const out = new Float32Array(length);
  const base = sport === 'soccer' ? 2260 : 2390;
  for (const [start, duration] of blasts[cue]) {
    let phase = 0, breath = 0;
    const offset = Math.round(start * PCM_RATE);
    const count = Math.round(duration * PCM_RATE);
    for (let i = 0; i < count; i++) {
      const t = i / PCM_RATE;
      const air = 2 * rng() - 1;
      breath += .20 * (air - breath);
      phase += TAU * (base - 155 * Math.exp(-t / .021) + 18 * Math.sin(TAU * 18 * t) + breath * 21) / PCM_RATE;
      const flutter = .78 + .17 * Math.sin(TAU * 24 * t) + .05 * Math.sin(TAU * 33 * t);
      const edge = smooth(t / .018) * smooth((duration - t) / .052);
      out[offset + i] = edge * (flutter * (.69 * Math.sin(phase) + .23 * Math.sin(phase * 1.13)) + .055 * (air - breath));
    }
  }
  return scaled([out], .70);
}

// Overlapping broadband noise bands and irregular clap trains. No resonant crowd carrier.
function band(rng, lo, hi) {
  const high = coefficient(hi, CROWD_RATE), low = coefficient(lo, CROWD_RATE);
  let fast = 0, smoothFast = 0, slow = 0;
  return () => {
    fast += high * (2 * rng() - 1 - fast);
    smoothFast += high * (fast - smoothFast);
    slow += low * (smoothFast - slow);
    return smoothFast - slow;
  };
}
const crowdShape = {
  'crowd-bed': [.47, .12, .12, 7],
  'crowd-build': [.68, .18, .14, 11],
  'crowd-cheer': [.88, .34, .30, 28],
  'crowd-groan': [.92, .095, .15, 3],
};
function crowd(sport, cue, length, rng) {
  const indoor = sport === 'hoops';
  const loop = cue === 'crowd-bed';
  const seam = loop ? Math.round(CROWD_RATE * .36) : 0;
  const renderLength = length + seam;
  const left = new Float32Array(renderLength), right = new Float32Array(renderLength);
  const body = band(rng, 148, indoor ? 525 : 580);
  const air = band(rng, 335, indoor ? 880 : 1035);
  const sideL = band(rng, 225, 887), sideR = band(rng, 225, 887);
  const [bodyGain, airGain, sideGain, clapRate] = crowdShape[cue];
  let moment = 0, clapsL = 0, clapsR = 0, from = .45, to = .53, next = 0, last = 0;
  const clapDecay = Math.exp(-1 / (CROWD_RATE * .010));
  const clapNoise = band(rng, 570, indoor ? 1620 : 1370);
  for (let i = 0; i < renderLength; i++) {
    if (i >= next) {
      from = to;
      to = .30 + rng() * .65;
      last = i;
      next = i + Math.round(CROWD_RATE * (.135 + rng() * .29));
    }
    const drift = from + (to - from) * smooth((i - last) / (next - last));
    const t = i / CROWD_RATE;
    const p = i / (length - 1);
    let envelope = 1;
    if (cue === 'crowd-build') envelope = smooth(p / .81) * smooth((1 - p) / .20);
    if (cue === 'crowd-cheer') envelope = smooth(t / .092) * (.47 + .53 * Math.exp(-t / .49)) * smooth((1 - p) / .55);
    if (cue === 'crowd-groan') envelope = smooth(t / .16) * Math.exp(-t / .78) * smooth((1 - p) / .38);
    if (i >= moment) {
      const pan = rng();
      const level = (.21 + .35 * rng()) * (cue === 'crowd-cheer' ? 1.2 : .72);
      clapsL += level * (.30 + .70 * pan);
      clapsR += level * (1 - .70 * pan);
      moment = i + Math.max(1, Math.round(-Math.log(1 - rng()) * CROWD_RATE / clapRate));
    }
    const clap = clapNoise();
    const shared = body() * bodyGain * (.62 + drift * .78) + air() * airGain * (.85 + drift * .22);
    left[i] = envelope * (shared + sideGain * sideL() + clap * clapsL);
    right[i] = envelope * (shared + sideGain * sideR() + clap * clapsR);
    clapsL *= clapDecay;
    clapsR *= clapDecay;
  }
  // The wrap proceeds straight into the continuation of the tail, then fades into the head.
  if (loop) for (const channel of [left, right]) {
    for (let i = 0; i < seam; i++) {
      const blend = smooth(i / (seam - 1));
      channel[i] = channel[length + i] * (1 - blend) + channel[i] * blend;
    }
    const offset = channel[length - 1] - channel[0];
    const join = Math.round(CROWD_RATE * .004);
    for (let i = 0; i < join; i++) channel[i] += offset * (1 - smooth(i / join));
  }
  return scaled([left.subarray(0, length), right.subarray(0, length)], loop ? .64 : .76);
}

/** Deterministic, original PCM. Browsers play this directly in AudioBufferSourceNodes. */
export function synthesize(sport, cue) {
  const spec = Object.hasOwn(CATALOG, sport) && Object.hasOwn(CATALOG[sport], cue) ? CATALOG[sport][cue] : null;
  if (!spec) throw new RangeError('Unknown sports audio cue');
  const frames = Math.round(spec[0] * pcmRate(cue));
  const rng = random(seedFor(sport + '/' + cue));
  if (cue.startsWith('crowd-')) return crowd(sport, cue, frames, rng);
  if (cue.startsWith('whistle-')) return whistle(sport, cue, frames, rng);
  return contact(sport, cue, frames, rng);
}
