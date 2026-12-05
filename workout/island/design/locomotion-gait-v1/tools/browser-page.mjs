import { analyze } from './series.mjs?v=island-v2-20261107-36';
import { createHoopsEngine } from '../../../minigames/hoops-engine.mjs?v=island-v2-20261107-36';
import { initialHoops, matchTeams } from '../../../minigames/hoops-franchise.mjs?v=island-v2-20261107-36';
import { readHoopsPolish } from '../../../minigames/hoops-polish-flags.mjs?v=island-v2-20261107-36';
import { engineV250, hoopsV250Flags } from '../../../minigames/hoops-v250.mjs?v=island-v2-20261107-36';
import { engineStopClips } from '../../../minigames/hoops-stop-clips.mjs?v=island-v2-20261107-36';
import { loadHoopsTactics } from '../../../minigames/hoops-tactics.mjs?v=island-v2-20261107-36';

const DT = 1 / 60;
const q = new URLSearchParams(location.search);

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

async function hoops() {
  const configURL = new URL('../../../data/config.json?v=island-v2-20261107-36', import.meta.url);
  const config = (await (await fetch(configURL)).json()).minigames.streetSlam;
  const setup = matchTeams(config, initialHoops(config), { stage: 1, equipment: {}, power: 1 });
  const { createProbeView } = await import('./hoops-probe-view.mjs?v=island-v2-20261107-36');
  const view = await createProbeView(config, setup.teams, q);
  const polish = readHoopsPolish(q), tactics = await loadHoopsTactics();
  const draw = view.renderer.render;
  const metadata = () => ({ ...graphics(view), avatars: view.avatars.size,
    rigs: [...view.avatars.values()].map(av => [av.kind, av.root.userData.characterVersion, Boolean(av.gaitProbe)]),
    stage: view.stage, fallbacks: view.fallbacks, motionPack: view.motionPack, settings: location.search });
  const make = seed => {
    const engine = createHoopsEngine({ config, seed, teams: setup.teams, userTeam: 0,
      profile: 'quick', difficulty: setup.difficulty, assist: setup.assist, autopilot: true,
      rimPhysics: polish.physics, impactDetails: polish.rim || polish.net || polish.audio,
      v250: engineV250(hoopsV250Flags(q)), stopClips: engineStopClips(q) });
    engine.setTacticsData(tactics);
    return engine;
  };
  let previousFixture;
  let incidentRun;
  return {
    metadata,
    sweep(seed, seconds) {
      const engine = make(seed);
      const tracks = new Map(), events = [], trace = [];
      let prev = engine.snapshot(), live = 0;
      view.renderer.render = () => {};
      try {
        for (let frame = 1; frame <= Math.round(seconds * 60); frame++) {
          globalThis.__gaitTickTime = frame * DT * 1000;
          engine.step();
          const now = engine.snapshot(), batch = engine.drainEvents();
          if (batch.length) {
            events.push(...batch);
            view.effects(batch, now);
          }
          const isLive = now.phase === 'live';
          live += Number(isLive) * DT;
          if (frame % 30 === 0) trace.push(now);
          view.render(prev, now, 1, DT);
          prev = now;
          if (!isLive) continue;
          for (const p of now.players) {
            const avatar = view.avatars.get(p.id);
            if (!avatar?.gaitProbe) continue;
            const role = p.hasBall && p.dribbling ? 'dribbler'
              : now.ball.state === 'pass' && now.ball.passTo === p.id ? 'receiver'
                : now.possession !== p.team ? 'defender' : 'other';
            add(tracks, p, frame, avatar.gaitProbe.sample(), avatar.motionState, role, Math.sin(avatar.visualFace ?? p.face),
              Math.cos(avatar.visualFace ?? p.face), p.act || (p.air ? 'air' : ''), p.stumble);
          }
        }
        return { ...analyze(tracks), live, signature: JSON.stringify([trace, events, prev]) };
      } finally {
        delete globalThis.__gaitTickTime;
        view.renderer.render = draw;
        engine.dispose();
      }
    },
    captureIncident(seed, actor, first, index) {
      if (index === 1) {
        incidentRun?.engine.dispose();
        const engine = make(seed);
        incidentRun = { engine, frame: 0, state: engine.snapshot() };
      }
      const target = first + index - 1;
      while (incidentRun.frame < target) {
        const frame = ++incidentRun.frame;
        globalThis.__gaitTickTime = frame * DT * 1000;
        const { engine, state: previous } = incidentRun;
        engine.step();
        const now = engine.snapshot();
        view.effects(engine.drainEvents(), now);
        view.renderer.render = frame === target ? draw : () => {};
        const focus = now.players.find(p => p.id === actor);
        if (focus && frame === target) {
          view.setCameraOverride({ x: focus.x + 1.2, y: 1.34, z: focus.z + 3.4 },
            { x: focus.x, y: .96, z: focus.z }, 42);
        }
        view.render(previous, now, 1, DT);
        incidentRun.state = now;
      }
      const avatar = view.avatars.get(actor);
      const sample = avatar.gaitProbe.sample();
      return { seed, frame: target, actor, state: avatar.motionState, pelvis: sample.pelvis, rest: sample.restPelvis };
    },
    findCatch(seed) {
      const engine = make(seed);
      try {
        for (let frame = 1; frame <= 18 * 60; frame++) {
          engine.step();
          const catchEvent = engine.drainEvents().find(event => event.type === 'catch' && event.playerId);
          if (catchEvent) return { seed, actor: catchEvent.playerId, first: Math.max(1, frame - 4) };
        }
      } finally {
        engine.dispose();
      }
      throw new Error(`No completed pass for seed ${seed}`);
    },
    capture(speed, index, present = true) {
      const engine = make(4242), s = engine.snapshot();
      engine.dispose();
      const source = s.players.find(p => p.team === 0);
      if (index === 1) previousFixture = null;
      const fixture = tick => {
        const x = (tick - 49) * speed * DT;
        const p = { ...source, x, z: 0, y: 0, vx: speed, vz: 0, face: Math.PI / 2,
          air: false, act: null, controlled: true, hasBall: false, dribbling: false, stumble: false, stop: null };
        return { ...s, phase: 'live', possession: p.team, players: [p],
          ball: { ...s.ball, x: x + 3, y: .2, z: -1, state: 'loose', owner: null } };
      };
      const tick = 48 + index;
      if (index === 1) {
        view.renderer.render = () => {};
        view.render(fixture(0), fixture(0), 1, DT);
        for (let i = 1; i < tick; i++) view.render(fixture(i - 1), fixture(i), 1, DT);
        view.renderer.render = draw;
      }
      const now = fixture(tick), x = now.players[0].x;
      view.setCameraOverride({ x: x + 1.1, y: 1.44, z: 3.3 }, { x, y: 1.06, z: 0 }, 43);
      if (!present) view.renderer.render = () => {};
      view.render(previousFixture || fixture(tick - 1), now, 1, DT);
      view.renderer.render = draw;
      previousFixture = now;
      const avatar = view.avatars.get(source.id);
      return { p: now.players[0], pose: avatar.gaitProbe.sample(), state: avatar.motionState };
    },
  };
}

function soccer() {
  const { session, startSoccer, fakeContext, createBot, balance } = globalThis.__gaitSoccer;
  const { view } = session.debug;
  const preserveRender = view.render;
  view.render = () => {}; // Stop the inactive session's RAF from repainting the last match.
  const draw = view.renderer.render;
  const make = seed => startSoccer({ ...fakeContext(), balance, canvas: null, seed });
  return {
    metadata: () => ({ ...graphics(view), ...view.report(), settings: location.search,
      rigs: view.characters.map(c => [c.metrics?.().kind, Boolean(c.gaitProbe)]) }),
    sweep(seed, seconds) {
      const simulation = make(seed);
      const model = simulation.debug.model;
      const input = createBot(seed ^ 0x9e3779b9), tracks = new Map(), trace = [], events = [];
      let live = 0;
      view.renderer.render = () => {};
      try {
        for (let frame = 1; frame <= Math.round(seconds * 60); frame++) {
          model.update(DT, input(model.getState(), DT));
          const now = model.renderState(), batch = model.drainEvents();
          events.push(...batch);
          if (frame % 30 === 0) trace.push(model.getState());
          preserveRender(now, DT, 16.7);
          if (now.phase !== 'playing') continue;
          live += DT;
          for (const p of now.players) {
            const c = view.characters[p.id];
            if (!c?.gaitProbe) continue;
            const role = now.ball.owner === p.id ? 'carrier' : 'outfield';
            const yaw = c.yaw ?? Math.atan2(p.fx, p.fz);
            const action = ['run', 'sprint', 'idle'].includes(c.mode) ? '' : c.mode;
            add(tracks, p, frame, c.gaitProbe.sample(), c.active, role, Math.sin(yaw), Math.cos(yaw), action, false);
          }
        }
        return { ...analyze(tracks), live, signature: JSON.stringify([trace, events, model.getState()]) };
      } finally {
        view.renderer.render = draw;
        simulation.dispose();
      }
    },
    capture(speed, index, present = true) {
      const s = session.debug.model.renderState();
      const focus = s.players.find(p => p.team === 0 && p.role !== 'keeper');
      const fixture = tick => {
        const x = (tick - 49) * speed * DT;
        const players = s.players.map(p => p.id === focus.id ? {
          ...p, x, z: 0, vx: speed, vz: 0, fx: 1, fz: 0, sprinting: speed > 5,
          kickTime: 0, slideTime: 0, diveTime: 0, recover: 0, restartMotion: null, headerTime: 0, receiveTime: 0,
        } : { ...p, x: p.x < 0 ? -26 : 26, z: p.z - 11, vx: 0, vz: 0 });
        return { ...s, phase: 'playing', players, mode: 'attack', controlled: focus.id, restart: null,
          ball: { ...s.ball, owner: null, x: x + 3.3, y: .22, z: -1 } };
      };
      const tick = 48 + index;
      view.poseCamera(focus.id);
      if (index === 1) {
        view.renderer.render = () => {};
        for (let i = 0; i < tick; i++) preserveRender(fixture(i), DT, 16.7);
        view.renderer.render = draw;
      }
      const now = fixture(tick);
      if (!present) view.renderer.render = () => {};
      preserveRender(now, DT, 16.7);
      view.renderer.render = draw;
      const character = view.characters[focus.id];
      return { p: now.players[focus.id], pose: character.gaitProbe.sample(), state: character.active };
    },
  };
}

function add(tracks, p, frame, pose, state, role, fx, fz, action, stumble) {
  if (!tracks.has(p.id)) tracks.set(p.id, []);
  const rows = tracks.get(p.id);
  const speed = Math.hypot(p.vx, p.vz);
  rows.push({ id: p.id, frame, x: p.x, z: p.z, speed, forward: (p.vx * fx + p.vz * fz) / (speed || 1),
    state: state || '', role, action: action || '', stumble: Boolean(stumble), ...pose });
}

export function start(sport) {
  return sport === 'hoops' ? hoops() : soccer();
}

export function fixtureMetrics(view, speed) {
  const tracks = new Map();
  for (let frame = 1; frame <= 240; frame++) {
    const { p, pose, state } = view.capture(speed, frame, false);
    if (frame > 48) add(tracks, p, frame, pose, state, 'fixture', 1, 0, '', false);
  }
  return analyze(tracks);
}
