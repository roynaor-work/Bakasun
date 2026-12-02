(() => {
  const realNow = performance.now.bind(performance);
  const request = requestAnimationFrame.bind(window);
  const cancel = cancelAnimationFrame.bind(window);
  const work = new Map();
  let id = 0, source, time, frameAt, virtual = false;
  const dt = 1000 / 60;
  const records = [];
  let nextDraw = false;
  let name, runtime = 0, render = 0, samples = 0, controlled;

  function capture(type, data = {}) {
    if (name) records.push({type, time: performance.now(), wall: realNow(), virtual, render, runtime, samples, ...data});
  }

  performance.now = () => virtual ? time : source == null ? realNow() : source + realNow();
  function schedule(key, fn) {
    const native = virtual ? null : request(at => {
      work.delete(key);
      fn(at + (source ?? 0));
    });
    work.set(key, {fn, native});
  }

  window.requestAnimationFrame = fn => {
    const key = ++id;
    schedule(key, fn);
    return key;
  };
  window.cancelAnimationFrame = key => {
    if (work.get(key)?.native != null) cancel(work.get(key).native);
    work.delete(key);
  };

  Object.defineProperty(globalThis, 'WebAssembly', {value: undefined});
  Object.defineProperty(HTMLElement.prototype, 'requestFullscreen', {value: undefined});
  // Isolate the ephemeral test profile and prevent the inherited service worker
  // from attempting a cache refresh. The page's normal offline code can no-op.
  Object.defineProperty(Navigator.prototype, 'serviceWorker', {get: () => undefined});
  localStorage.setItem('island.sound', 'off');
  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) {
    window.addEventListener(type, event => {
      if(type==='pointermove')window.__kidsLastMove=[event.clientX,event.clientY];
      capture(type, {
      trusted: event.isTrusted, pointer: event.pointerId, device: event.pointerType,
      target: event.target.closest?.('button')?.id || event.target.closest?.('[data-hoops-control]')?.dataset.hoopsControl || event.target.className,
      x: event.clientX, y: event.clientY,
      });
    }, true);
  }

  window.__kidsProbe = {
    freeze() {
      if (virtual) return;
      time = frameAt = performance.now();
      virtual = true;
      for (const entry of work.values()) if (entry.native != null) cancel(entry.native);
    },
    resume() {
      if (!virtual) return;
      source = time - realNow();
      virtual = false;
      for (const [key, entry] of work) schedule(key, entry.fn);
    },
    lead(milliseconds) {
      if (!virtual || milliseconds < 0 || milliseconds >= dt) throw Error("Phase outside frame");
      time = frameAt + milliseconds;
    },
    advance(frames = 1) {
      if (!virtual) throw Error('Freeze before stepping');
      for (let i = 0; i < frames; i++) {
        frameAt += dt;
        time = frameAt;
        for (const [key, entry] of [...work]) {
          if (!work.delete(key)) continue;
          entry.fn(time);
        }
      }
    },
    forceDraw() { nextDraw = true; },
    shouldDraw() {
      const wanted = !virtual || nextDraw;
      nextDraw = false;
      return wanted;
    },
    begin(test, player) {
      name = test;
      controlled = player;
      records.length = render = runtime = samples = 0;
    },
    saw(type) { return records.some(record => record.type === type); },
    end() {
      name = null;
      return records.slice();
    },
    sample(game, input) {
      if (!name) return;
      samples++;
      const move = input.move || {x: input.moveX, z: input.moveZ};
      capture('sample', {game, move, aim: input.kickAim || input.passDir,
        charge: input.kickHeld || input.shootDown, release: input.shootUp,
        cancelled: input.shootCancel, pass: input.passHeld || input.passPress});
    },
    hop(engine) {
      const old = engine.step;
      engine.step = input => {
        runtime++;
        window.__kidsProbe.sample('hoops', input);
        old.call(engine, input);
        if (name && input?.move && Math.hypot(input.move.x, input.move.z) > .15) {
          const {intent} = engine.debug.api.byId(controlled);
          capture('drive', {x:intent.x, z:intent.z});
        }
      };
    },
    events(model) {
      const drain = model.drainEvents;
      model.drainEvents = () => {
        const events = drain.call(model);
        if (name) for (const row of events) {
          if ((row.player ?? row.playerId) === controlled || row.type === 'pass' && row.from === controlled) {
            capture('game:' + row.type, {event: row});
          }
        }
        return events;
      };
    },
    frame(game, state) {
      if (!name) return;
      render++;
      const player = state.players.find(p => p.id === controlled);
      capture('frame', {game, tick: state.tick ?? Number((state.elapsed * 60).toFixed(3)),
        player: {x: player?.x, z: player?.z, vx: player?.vx, vz: player?.vz, act: player?.act},
        charge: state.charging, kind: state.chargeKind, buffer: state.bufferedAction?.remaining,
        owner: state.ball.owner, aim: state.kickAim, ball: {vx: state.ball.vx, vz: state.ball.vz}});
    },
  };
  window.__kidsProbe.freeze();
})();
