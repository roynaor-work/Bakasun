import { CATALOG, pcmRate, dbGain } from './catalog.mjs';
import { synthesize } from './synthesis.mjs';

const LIMIT = 4;
const WHISTLE_SPACING = { soccer: 3, hoops: 2.5 };
const unit = (value, fallback = 0) => Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : fallback;
const reaction = cue => cue.startsWith('crowd-');
const isWhistle = cue => cue.startsWith('whistle-');

/** Use a caller-supplied context/destination to share a master. Only an owned context is closed. */
export function createSportsAudio({
  sport,
  context: suppliedContext,
  destination,
  AudioContext = globalThis.AudioContext || globalThis.webkitAudioContext,
  muted: initiallyMuted = false,
} = {}) {
  if (!Object.hasOwn(CATALOG, sport)) throw new RangeError('Unknown sport');
  const specs = CATALOG[sport];
  const voices = new Set(), lastPlayed = new Map(), takes = new Map();
  let context = suppliedContext, master, ambience, duck, bed, buffers;
  let prepared, preparation, unlockTask, live = false, paused = false, muted = Boolean(initiallyMuted), disposed = false;
  let activity = 0, lastWhistle = -Infinity, duckUntil = 0, duckLevel = 1;

  // Yield between cues so warm-up can run while the game's loading screen is on.
  function prepare() {
    if (disposed || buffers) return Promise.resolve();
    preparation ??= (async () => {
      prepared = new Map();
      for (const cue of Object.keys(specs)) {
        await new Promise(resolve => setTimeout(resolve, 0));
        if (disposed) return;
        prepared.set(cue, synthesize(sport, cue));
      }
    })();
    return preparation;
  }
  function init() {
    if (master) return;
    buffers = new Map();
    for (const [cue, channels] of prepared) {
      const buffer = context.createBuffer(channels.length, channels[0].length, pcmRate(cue));
      for (let i = 0; i < channels.length; i++) buffer.copyToChannel(channels[i], i);
      buffers.set(cue, buffer);
    }
    prepared = null;
    master = context.createGain();
    ambience = context.createGain();
    duck = context.createGain();
    master.gain.value = muted || paused ? 0 : 1;
    ambience.gain.value = .58 + .83 * activity;
    duck.gain.value = 1;
    ambience.connect(duck);
    duck.connect(master);
    master.connect(destination ?? context.destination);
  }
  function audible() {
    return !disposed && !muted && !paused && context?.state === 'running' && Boolean(master);
  }
  function unlock() {
    if (disposed || paused || (!context && !AudioContext)) return Promise.resolve(false);
    try {
      context ??= new AudioContext();
      if (context.state === 'closed') return Promise.resolve(false);
      // Invoke resume in the trusted gesture itself. Do not queue events played before unlock.
      if (unlockTask) {
        // A trusted gesture can arrive while a previous autoplay resume is pending.
        if (context.state !== 'running') void context.resume().catch(() => {});
        return unlockTask;
      }
      const resumed = context.state === 'running' ? Promise.resolve() : context.resume();
      unlockTask = resumed.then(async () => {
        await prepare();
        if (disposed || paused || context.state !== 'running') return false;
        init();
        syncBed();
        return true;
      }).catch(() => false).finally(() => { unlockTask = null; });
      return unlockTask;
    } catch {
      return Promise.resolve(false);
    }
  }

  function remove(item) {
    item.source.disconnect();
    item.gain.disconnect();
    voices.delete(item);
    if (bed === item) bed = null;
  }
  function stop(item, fade = .028) {
    if (item.stopping && fade > 0) return;
    const now = context.currentTime;
    item.stopping = true;
    if (fade > 0) {
      item.gain.gain.cancelScheduledValues(now);
      item.gain.gain.setTargetAtTime(0, now, fade / 6);
    }
    try { item.source.stop(now + fade); } catch { /* The source has already ended. */ }
    if (fade === 0) remove(item);
  }
  function syncBed() {
    const shouldPlay = live && audible();
    if (!shouldPlay && bed) {
      stop(bed);
      bed = null;
    }
    if (!shouldPlay || bed) return;
    const source = context.createBufferSource(), gain = context.createGain(), now = context.currentTime;
    source.buffer = buffers.get('crowd-bed');
    source.loop = true;
    gain.gain.value = 0;
    source.connect(gain);
    gain.connect(ambience);
    gain.gain.setTargetAtTime(dbGain(specs['crowd-bed'][1]), now, .11);
    const item = { cue: 'crowd-bed', source, gain };
    source.onended = () => remove(item);
    source.start(now);
    bed = item;
  }
  function duckBed(level, seconds) {
    const now = context.currentTime;
    if (duckUntil <= now) duckLevel = 1;
    duckLevel = Math.min(duckLevel, level);
    duckUntil = Math.max(duckUntil, now + seconds);
    duck.gain.cancelScheduledValues(now);
    duck.gain.setTargetAtTime(duckLevel, now, .024);
    duck.gain.setTargetAtTime(1, duckUntil, .15);
  }
  function play(cue, { intensity = 1, delay = 0 } = {}) {
    if (!audible() || !Object.hasOwn(specs, cue) || cue === 'crowd-bed') return false;
    const [duration, decibels, cooldown, priority] = specs[cue];
    const now = context.currentTime, start = now + Math.max(0, Math.min(.12, Number.isFinite(delay) ? delay : 0));
    if (isWhistle(cue) && start - lastWhistle < WHISTLE_SPACING[sport]) return false;
    if (start - (lastPlayed.get(cue) ?? -Infinity) < cooldown) return false;
    const previousReaction = [...voices].find(item => !item.stopping && reaction(item.cue));
    if (reaction(cue) && previousReaction) {
      if (priority < previousReaction.priority) return false;
      stop(previousReaction);
    }
    const active = [...voices].filter(item => !item.stopping);
    if (active.length >= LIMIT) {
      const lowest = active.reduce((a, b) => a.priority <= b.priority ? a : b);
      if (lowest.priority >= priority) return false;
      stop(lowest);
    }
    // Bound even the short tails when many events arrive in a single simulation step.
    if (voices.size >= LIMIT + 2) stop([...voices].find(item => item.stopping), 0);
    const source = context.createBufferSource(), gain = context.createGain();
    source.buffer = buffers.get(cue);
    const strength = unit(intensity, 1);
    gain.gain.value = dbGain(decibels) * (.44 + .56 * strength);
    if (!reaction(cue) && !isWhistle(cue)) {
      const take = takes.get(cue) ?? 0;
      source.playbackRate.value = [.972, 1.020, .990, 1.037, 1][take % 5] * (.97 + .03 * strength);
      takes.set(cue, (take + 1) % 5);
    }
    source.connect(gain);
    gain.connect(master);
    const item = { source, gain, cue, priority };
    voices.add(item);
    source.onended = () => remove(item);
    source.start(start);
    lastPlayed.set(cue, start);
    if (isWhistle(cue)) {
      lastWhistle = start;
      duckBed(.30, duration);
    } else if (cue === 'crowd-cheer' || cue === 'crowd-groan') {
      duckBed(.56, Math.min(duration, .85));
    }
    return true;
  }

  function syncMute() {
    if (!master) return;
    const now = context.currentTime;
    const silent = muted || paused;
    master.gain.setTargetAtTime(silent ? 0 : 1, now, .007);
    if (silent) for (const item of voices) stop(item);
    syncBed();
  }
  return {
    prepare, unlock, play,
    setLive(value) {
      live = Boolean(value);
      syncBed();
    },
    setActivity(value) {
      const next = unit(value);
      if (Math.abs(next - activity) < .035 && next !== 0) return;
      if (next === activity) return;
      activity = next;
      if (ambience) ambience.gain.setTargetAtTime(.58 + .83 * next, context.currentTime, .16);
    },
    setPaused(value) {
      if (paused === Boolean(value)) return;
      paused = Boolean(value);
      syncMute();
    },
    setMuted(value) {
      if (muted === Boolean(value)) return;
      muted = Boolean(value);
      syncMute();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      prepared = buffers = null;
      if (bed) stop(bed, 0);
      for (const item of voices) stop(item, 0);
      ambience?.disconnect();
      duck?.disconnect();
      master?.disconnect();
      if (!suppliedContext && context && context.state !== 'closed') void context.close().catch(() => {});
    },
    get status() {
      return {
        context: context?.state ?? 'none', paused, muted, disposed, live,
        bed: Boolean(bed), active: [...voices].filter(item => !item.stopping).length, activity,
      };
    },
  };
}
