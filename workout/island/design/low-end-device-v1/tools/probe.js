// Injected by Playwright into a disposable context, including same-origin frames.
function installProbe({mode, game}) {
  const root = window.top === window;
  const memory = () => performance.memory?.usedJSHeapSize ?? null;
  let drawGL = 0;
  let draw2D = 0;
  let last = 0;
  let peak = 0;
  let callbackAt = 0;
  let active = false;
  const contexts = new WeakSet();
  const details = new Map();
  const trace = [];
  const changes = [];

  function current() { return root ? window.__lowEnd : window.top.__lowEnd; }
  function selected(canvas) {
    if (root) return Boolean(canvas?.closest?.('.game-screen'));
    return game === 'boarDefense' && canvas?.id === 'scene';
  }
  const probe = {
    mode, game, started: 0, firstDraw: null, latestDraw: 0, policy: null, trace, changes, details,
    get aaOff() { return this.tier === 'low'; },
    get tier() { return mode === 'low' ? 'low' : current()?.policy?.tier ?? 'original'; },
    isGameRenderer(canvas) {
      if (!current()?.started) return false;
      return selected(canvas) || (root && ['fireRescue','navalDuel','alienDefense'].includes(game) && !canvas?.isConnected);
    },
    register(gl) {
      if (!gl) return;
      contexts.add(gl);
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
      const info = {gpu, aa: gl.getContextAttributes()?.antialias ?? null};
      details.set(gl.canvas, info);
    },
    rendered(canvas, ratio, shadows, pointBatches) {
      const info = details.get(canvas);
      if (!info) return;
      info.ratio = ratio;
      info.shadows = shadows;
      info.pointBatchesMax = Math.max(info.pointBatchesMax ?? 0, pointBatches);
    },
    start(policy) {
      this.policy = policy;
      this.started = performance.now();
      peak = memory() ?? 0;
    },
    begin() { active = true; trace.length = 0; last = 0; drawGL = draw2D = 0; },
    considerHeap() { peak = Math.max(peak, memory() ?? 0); },
    get peak() { return peak || null; },
    get callbackAt() { return callbackAt; },
  };
  window.__lowEnd = probe;
  Object.defineProperty(globalThis, 'WebAssembly', {value: undefined, configurable: false});
  // Identical synthetic world/visual random streams in both lanes.
  let seed = 17017;
  Math.random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 0x100000000;
  };

  for (const GL of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
    if (!GL) continue;
    for (const method of ['drawArrays','drawElements','drawRangeElements','drawArraysInstanced','drawElementsInstanced']) {
      const original = GL.prototype[method];
      if (typeof original !== 'function' || !Object.hasOwn(GL.prototype, method)) continue;
      GL.prototype[method] = function (...args) {
        if (contexts.has(this)) ++drawGL;
        return original.apply(this, args);
      };
    }
  }
  for (const method of ['drawImage','fill','stroke','fillRect','strokeRect','fillText','strokeText','putImageData']) {
    const C2D = CanvasRenderingContext2D.prototype;
    const original = C2D[method];
    C2D[method] = function (...args) {
      if (current()?.started && selected(this.canvas)) ++draw2D;
      return original.apply(this, args);
    };
  }
  function frame(t) {
    callbackAt = t;
    if (current()?.started) {
      probe.considerHeap();
      if (drawGL || draw2D) {
        const now = performance.now();
        if (probe.firstDraw === null) probe.firstDraw = now;
        probe.latestDraw = now;
        if (active && last > 0) {
          const ms = t - last;
          trace.push([ms, drawGL, draw2D, memory()]);
          if (!document.hidden && !window.top.document.querySelector('.game-screen[data-paused=true]')) {
            const tier = current().policy?.observe(ms);
            if (tier) changes.push({tier, ms: t - current().started, sample: trace.length - 1});
          } else {
            current().policy?.interrupt();
          }
        }
        if (active) last = t;
      }
    }
    drawGL = draw2D = 0;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
