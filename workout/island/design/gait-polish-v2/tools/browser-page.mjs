import { createRunMetrics } from './metrics.mjs';
import { createProbeView } from './hoops-probe-view.mjs';
import { createHoopsEngine } from '../../../minigames/hoops-engine.mjs?v=island-v2-20261107-37';
import { initialHoops, matchTeams } from '../../../minigames/hoops-franchise.mjs?v=island-v2-20261107-37';
import { readHoopsPolish } from '../../../minigames/hoops-polish-flags.mjs?v=island-v2-20261107-37';
import { engineV250, hoopsV250Flags } from '../../../minigames/hoops-v250.mjs?v=island-v2-20261107-37';
import { engineStopClips } from '../../../minigames/hoops-stop-clips.mjs?v=island-v2-20261107-37';
import { loadHoopsTactics } from '../../../minigames/hoops-tactics.mjs?v=island-v2-20261107-37';

const FPS = 60, DT = 1 / FPS;
const q = new URLSearchParams(location.search);
const magnitude = p => Math.hypot(p.vx, p.vz);
const vectorDelta = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

function graphics(view) {
  const gl = view.renderer.getContext();
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const canvas = view.renderer.domElement;
  return {
    gpu: ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),
    viewport: [innerWidth, innerHeight], buffer: [canvas.width, canvas.height],
    dpr: devicePixelRatio, rendererDpr: view.renderer.getPixelRatio(),
    chromium: navigator.userAgent, exposedWasm: typeof WebAssembly,
  };
}

function randomFor(seed) {
  let n = seed >>> 0;
  return () => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
    return n / 4294967296;
  };
}

async function digest(trace) {
  const value = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(trace.join('\n')));
  return Array.from(new Uint8Array(value), byte => byte.toString(16).padStart(2, '0')).join('');
}

function bodyRow(shape, p, frame, live, lastPose) {
  const pose = shape.probe.sample();
  const speed = magnitude(p), priorSpeed = lastPose?.speed ?? speed;
  const turning = vectorDelta(lastPose?.yaw ?? pose.yaw, pose.yaw) > .035 && speed > .65;
  const scope = shape.action ? 'action' : shape.dribble ? 'dribble'
    : shape.stop || (priorSpeed - speed > .09 && priorSpeed > .7) ? 'stop'
      : turning ? 'turn' : speed > .28 ? 'run' : 'idle';
  return { ...pose, id: p.id, frame, live, speed, scope, role: shape.role,
    canFall: shape.canFall, action: shape.evidenceAction, state: shape.state };
}

async function hoops() {
  const configURL = new URL('../../../data/config.json?v=island-v2-20261107-37', import.meta.url);
  const config = (await (await fetch(configURL)).json()).minigames.streetSlam;
  const setup = matchTeams(config, initialHoops(config), { stage: 1, equipment: {}, power: 1 });
  const view = await createProbeView(config, setup.teams, q);
  const polish = readHoopsPolish(q), tactics = await loadHoopsTactics();
  const draw = view.renderer.render;
  return {
    renderer: view.renderer, draw,
    metadata: () => ({ ...graphics(view), stage: view.stage, fallbacks: view.fallbacks,
      motionPack: view.motionPack, rigs: [...view.avatars].map(([id, av]) => ({ id, kind: av.kind,
        characterVersion: av.root.userData.characterVersion, probe: Boolean(av.gaitProbe), v3: Boolean(av.gaitV3) })) }),
    resetView: view.resetAvatars,
    make(seed) {
      const engine = createHoopsEngine({ config, seed, teams: setup.teams, userTeam: 0,
        profile: 'quick', difficulty: setup.difficulty, assist: setup.assist, autopilot: true,
        rimPhysics: polish.physics, impactDetails: polish.rim || polish.net || polish.audio,
        v250: engineV250(hoopsV250Flags(q)), stopClips: engineStopClips(q) });
      engine.setTacticsData(tactics);
      return {
        initial: engine.snapshot(),
        next() { engine.step(); const now = engine.snapshot(); return [now, engine.drainEvents(), now]; },
        dispose: () => engine.dispose(),
      };
    },
    render(previous, now, batch, focus, scene) {
      if (batch.length) view.effects(batch, now);
      if (focus != null) {
        const p = now.players.find(player => player.id === focus);
        const action = scene === 'action' || scene === 'action-cycle';
        if (p && scene === 'stop') view.setCameraOverride({ x: p.x + 1.2, y: 1.4, z: p.z + 3.5 },
          { x: p.x, y: .98, z: p.z }, 42);
        else if (p) view.setCameraOverride({ x: p.x + 1.45, y: action ? 2.25 : 1.80, z: p.z + 5.6 },
          { x: p.x, y: action ? 1.58 : 1.07, z: p.z }, 42);
      }
      view.render(previous, now, 1, DT, scene === 'stop' ? focus : null);
    },
    live: now => now.phase === 'live',
    shape(p, now) {
      const avatar = view.avatars.get(p.id);
      if (!avatar?.gaitProbe) return null;
      const dribble = p.hasBall && p.dribbling !== false;
      const action = Boolean(p.air || (p.act && !['cross', 'spin'].includes(p.act)));
      const role = dribble ? 'dribbler' : now.ball.state === 'pass' && now.ball.passTo === p.id ? 'receiver'
        : now.possession !== p.team ? 'defender' : 'other';
      return { probe: avatar.gaitProbe, state: avatar.motionState, role, dribble, action,
        evidenceAction: /shoot|layup|dunk/.test(p.act || ''),
        canFall: p.y < .05 && !p.air && (!p.act || ['cross', 'spin', 'pass', 'steal'].includes(p.act)), stop: Boolean(p.stop) };
    },
  };
}

function soccer() {
  const { session, startSoccer, fakeContext, createBot, balance } = globalThis.__gaitSoccer;
  const { view } = session.debug;
  const render = view.render;
  view.render = () => {}; // Stop the paused host RAF from repainting a replay.
  const draw = view.renderer.render;
  return {
    renderer: view.renderer, draw,
    metadata: () => ({ ...graphics(view), ...view.report(), stage: 'soccer game view',
      rigs: view.characters.map((c, id) => ({ id, kind: c.metrics?.().kind, probe: Boolean(c.gaitProbe), v3: Boolean(c.gaitV3QA) })) }),
    resetView() {
      view.poseCamera(null);
      for (const character of view.characters) character.gaitQAReset?.();
    },
    make(seed) {
      const simulation = startSoccer({ ...fakeContext(), balance, canvas: null, seed });
      const model = simulation.debug.model, input = createBot(seed ^ 0x9e3779b9);
      return {
        initial: model.renderState(),
        next() {
          model.update(DT, input(model.getState(), DT));
          return [model.renderState(), model.drainEvents(), model.getState()];
        },
        dispose: () => simulation.dispose(),
      };
    },
    render(_previous, now, _events, focus) {
      if (focus != null) view.poseCamera(focus);
      render(now, DT, 16.7);
    },
    live: now => now.phase === 'playing',
    shape(p, now) {
      const character = view.characters[p.id];
      if (!character?.gaitProbe) return null;
      const dribble = now.ball.owner === p.id && magnitude(p) > .35;
      const action = !['run', 'sprint', 'idle', 'walk', 'jog'].includes(character.mode);
      const owner = now.ball.owner == null ? null : now.players[now.ball.owner];
      return { probe: character.gaitProbe, state: character.active, dribble, action,
        role: dribble ? 'dribbler' : owner && owner.team !== p.team ? 'defender' : 'other',
        evidenceAction: Boolean(p.kickTime > 0 || /kick|shot/.test(character.mode || '')),
        canFall: !action && !p.recover && !p.slideTime && !p.diveTime };
    },
  };
}

export async function start(sport) {
  const stage = sport === 'hoops' ? await hoops() : soccer();
  let replay;

  function tick(run, frame, draw, actor, scene) {
    globalThis.__gaitTickTime = frame * DT * 1000;
    const previousRandom = Math.random;
    Math.random = run.random;
    try {
      const [now, batch, simulation] = run.match.next();
      stage.renderer.render = draw ? stage.draw : () => {};
      stage.render(run.previous, now, batch, actor, scene);
      run.previous = now;
      return { now, batch, simulation };
    } finally {
      Math.random = previousRandom;
      delete globalThis.__gaitTickTime;
    }
  }

  function make(seed) {
    stage.resetView();
    const match = stage.make(seed);
    return { match, previous: match.initial, random: randomFor(seed ^ 0x2951be71), frame: 0 };
  }

  return {
    metadata: stage.metadata,
    async sweep(seed, seconds, collect, select) {
      const run = make(seed);
      const trace = [], metrics = collect ? createRunMetrics({ fps: FPS }) : null;
      const tracks = new Map(), previousRows = new Map();
      let liveFrames = 0, actorFrames = 0;
      try {
        for (let frame = 1; frame <= Math.round(seconds * FPS); frame++) {
          const { now, batch, simulation } = tick(run, frame, false, null);
          trace.push(JSON.stringify([frame, simulation, batch]));
          const live = stage.live(now);
          if (!live) continue;
          liveFrames++;
          if (!metrics) continue;
          for (const p of now.players) {
            const shape = stage.shape(p, now);
            if (!shape) continue;
            const previous = previousRows.get(p.id);
            const row = bodyRow(shape, p, frame, live, previous);
            row.kickTime = p.kickTime;
            previousRows.set(p.id, row);
            metrics.pushPlayer(row);
            actorFrames++;
            if (!select) continue;
            if (!tracks.has(row.id)) tracks.set(row.id, []);
            const { id, speed, along, yaw, scope, role, action, state } = row;
            const release = sport === 'hoops'
              ? batch.some(event => event.type === 'release' && event.playerId === id)
              : action && (p.kickTime || 0) > (previous?.kickTime || 0) + .001;
            tracks.get(row.id).push({ id, frame, speed, along, yaw, scope, role, action, release, state, keeper: p.role === 'keeper' });
          }
        }
        return { seed, liveFrames, actorFrames, digest: await digest(trace),
          metrics: metrics?.finish(), tracks: select ? [...tracks] : undefined };
      } finally {
        stage.renderer.render = stage.draw;
        run.match.dispose();
      }
    },
    capture(seed, frame, actor, first, scene) {
      if (first || !replay || replay.frame >= frame) {
        replay?.match.dispose();
        replay = make(seed);
      }
      let now, batch;
      while (replay.frame < frame) {
        replay.frame++;
        ({ now, batch } = tick(replay, replay.frame, replay.frame === frame, actor, scene));
      }
      const p = now.players.find(player => player.id === actor), shape = stage.shape(p, now);
      if (!shape) throw Error(`Missing ${sport} rig at frame ${frame} for ${actor}`);
      return { ...bodyRow(shape, p, frame, stage.live(now), null),
        ball: [now.ball.x, now.ball.y ?? now.ball.h, now.ball.z],
        events: batch.map(event => event.type),
        drawVisibility: sport === 'hoops' && scene === 'stop' ? 'actor-only' : 'all', gpu: stage.metadata().gpu };
    },
    async review({ seed, actor, anchor, ticks, scene }) {
      replay?.match.dispose();
      replay = null;
      const run = make(seed);
      const start = Math.max(1, Math.min(ticks[0], anchor) - 24), end = Math.max(ticks.at(-1), anchor) + 28;
      try {
        for (let f = 1; f < start; f++) tick(run, f, false, actor, scene);
        let frame = start - 1, drawn = 0;
        const elapsedMs = await new Promise(resolve => {
          let origin;
          function step(at) {
            origin ??= at;
            const target = Math.min(end, start + Math.floor((at - origin) * FPS / 1000));
            if (frame < target) {
              while (frame < target) tick(run, ++frame, frame === target, actor, scene);
              drawn++;
            }
            if (frame < end) requestAnimationFrame(step);
            else resolve(at - origin);
          }
          requestAnimationFrame(step);
        });
        return { start, end, elapsedMs, drawn, drawnFps: drawn * 1000 / elapsedMs };
      } finally { run.match.dispose(); }
    },
  };
}
