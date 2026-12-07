import { CATALOG, pcmRate } from '../catalog.mjs';
import { createSportsAudio } from '../sports-audio.mjs';
import { synthesize } from '../synthesis.mjs';

function assert(value, message) {
  if (!value) throw new Error(message);
}
const rate = 48000;
function rms(buffer, start, end) {
  const samples = buffer.getChannelData(0).subarray(Math.round(start * rate), Math.round(end * rate));
  let energy = 0;
  for (const sample of samples) energy += sample ** 2;
  return Math.sqrt(energy / samples.length);
}
function peak(buffer) {
  let result = 0;
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    for (const value of buffer.getChannelData(channel)) {
      assert(Number.isFinite(value), 'Non-finite sample');
      result = Math.max(result, Math.abs(value));
    }
  }
  return +(20 * Math.log10(result)).toFixed(2);
}
function graph(sport, seconds, sampleRate = rate) {
  const offline = new OfflineAudioContext(2, Math.ceil(sampleRate * seconds), sampleRate);
  // OfflineAudioContext reports suspended before rendering. The facade permits
  // scheduling in that state while all graph creation and rendering stay native.
  const context = {
    get currentTime() { return offline.currentTime; },
    state: 'running',
    createGain: () => offline.createGain(),
    createBufferSource: () => offline.createBufferSource(),
    createBuffer: (...args) => offline.createBuffer(...args),
  };
  return { offline, audio: createSportsAudio({ context, destination: offline.destination, sport }) };
}
function at(offline, seconds, fn) {
  return offline.suspend(seconds).then(() => {
    try { fn(); } finally { void offline.resume(); }
  });
}
async function scenario(sport) {
  const { offline, audio } = graph(sport, 16);
  const start = performance.now();
  await audio.prepare();
  const preparedMs = +(performance.now() - start).toFixed(2);
  const copyStart = performance.now();
  assert(await audio.unlock(), 'Offline graph initialization');
  const initializedMs = +(performance.now() - copyStart).toFixed(2);
  audio.setLive(true);
  const hit = sport === 'soccer' ? 'kick' : 'floor';
  const events = [
    at(offline, .8, () => audio.setActivity(1)),
    at(offline, 1.75, () => assert(audio.play('crowd-build'), 'Anticipation')),
    at(offline, 2.78, () => assert(audio.play(hit), 'Contact')),
    at(offline, 2.97, () => {
      assert(audio.play('net'), 'Net');
      assert(audio.play('crowd-cheer', { delay: .065 }), 'Cheer');
      assert(!audio.play('crowd-build'), 'Reaction priority');
    }),
    at(offline, 5.31, () => assert(audio.play('crowd-groan'), 'Groan')),
    at(offline, 6.95, () => {
      assert(audio.play('whistle-triple'), 'Whistle');
      assert(!audio.play('whistle-short'), 'Global whistle spacing');
    }),
    at(offline, 8.30, () => {
      audio.setMuted(true);
      assert(!audio.play(hit), 'Mute blocks playback');
    }),
    at(offline, 8.75, () => audio.setMuted(false)),
    at(offline, 10.4, () => {
      assert(audio.play('whistle-short'), 'Whistle after spacing');
      audio.setPaused(true);
      assert(!audio.play(hit), 'Pause blocks playback');
    }),
    at(offline, 11, () => audio.setPaused(false)),
    at(offline, 11.75, () => audio.setLive(false)),
    at(offline, 13.20, () => {
      assert(audio.play(hit, { delay: .12 }), 'Delayed contact');
      audio.dispose();
      assert(!audio.play(hit), 'Dispose blocks playback');
    }),
  ];
  const renderStart = performance.now();
  const [buffer] = await Promise.all([offline.startRendering(), ...events]);
  const renderMs = +(performance.now() - renderStart).toFixed(2);
  const ratio = (start, end, baseStart, baseEnd) => +(rms(buffer, start, end) / rms(buffer, baseStart, baseEnd)).toFixed(2);
  const louder = ratio(1.37, 1.67, .43, .73);
  const anticipation = ratio(2.44, 2.64, 1.37, 1.67);
  const cheer = ratio(3.15, 3.40, 1.37, 1.67);
  const groan = ratio(5.60, 5.94, 1.37, 1.67);
  assert(louder >= 1.6 && anticipation >= 1.35 && cheer >= 2 && groan >= 1.4, 'Crowd level changes');
  assert(rms(buffer, 7.90, 8.01) < rms(buffer, 1.37, 1.67) * .45, 'Whistle ducks bed');
  assert(rms(buffer, 8.40, 8.69) === 0, 'Mute stops audible output');
  assert(rms(buffer, 9.2, 10.1) > .001, 'Unmute restores bed');
  assert(rms(buffer, 10.52, 10.92) === 0, 'Pause stops audible output');
  assert(rms(buffer, 11.40, 11.65) > .001, 'Resume restores bed');
  assert(rms(buffer, 11.85, 13.15) === 0, 'Dead phase has no loop');
  assert(rms(buffer, 13.25, 15.9) === 0, 'Dispose removes scheduled audio');
  const db = peak(buffer);
  assert(db < -6, 'Scenario peak headroom');
  return { preparedMs, initializedMs, renderMs, peakDbfs: db, activityRmsRatio: louder, buildRmsRatio: anticipation, cheerRmsRatio: cheer, groanRmsRatio: groan };
}

async function overlap(sport, sampleRate) {
  const { offline, audio } = graph(sport, 2, sampleRate);
  assert(await audio.unlock(), 'Overlap graph');
  audio.setLive(true);
  audio.setActivity(1);
  let peakVoices = 0;
  const hit = sport === 'soccer' ? 'post' : 'rim';
  const event = at(offline, .3, () => {
    for (let i = 0; i < 28; i++) {
      audio.play(i % 2 ? 'crowd-groan' : 'crowd-cheer');
      audio.play(hit);
      audio.play('net');
      audio.play('step');
      peakVoices = Math.max(peakVoices, audio.status.active);
    }
    assert(audio.play('whistle-short'), 'Referee takes priority over full bus');
    assert(!audio.play('whistle-double'), 'Whistles stay exclusive');
  });
  const [buffer] = await Promise.all([offline.startRendering(), event]);
  audio.dispose();
  const db = peak(buffer);
  assert(peakVoices === 4 && db < -6, 'Overlap does not clip');
  return { sampleRate, peakVoices, peakDbfs: db };
}

export async function verifyOffline() {
  const results = {};
  for (const sport of Object.keys(CATALOG)) {
    let pcmBytes = 0;
    for (const [cue, [seconds]] of Object.entries(CATALOG[sport])) {
      const first = synthesize(sport, cue), second = synthesize(sport, cue);
      assert(first.length === (cue.startsWith('crowd-') ? 2 : 1), 'Channel count ' + cue);
      for (let ch = 0; ch < first.length; ch++) {
        const pcm = first[ch];
        assert(pcm.length === Math.round(seconds * pcmRate(cue)), 'Length ' + cue);
        assert(pcm.every((sample, i) => Number.isFinite(sample) && sample === second[ch][i]), 'Determinism ' + cue);
        pcmBytes += pcm.byteLength;
        if (cue === 'crowd-bed') {
          const end = pcm.length - 1, delta = Math.abs(pcm[0] - pcm[end]);
          assert(delta < .002, 'Bed loop seam');
        } else {
          assert(pcm[0] === 0 && pcm[pcm.length - 1] === 0, 'Transient starts and ends at zero ' + cue);
        }
      }
    }
    results[sport] = { pcmBytes, scenario: await scenario(sport), overlap: [await overlap(sport, 44100), await overlap(sport, 48000)] };
  }
  return results;
}
