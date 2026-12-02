(() => {
  'use strict';
  class LeakMark { constructor(p, i) { this.p = p; this.i = i; } }

  const parentProbe = window !== window.top ? window.top.__soak : null;
  let phase = parentProbe?.phase() ?? 0;
  const origin = location.origin;
  const nativeAdd = EventTarget.prototype.addEventListener;
  const canvas2d = new WeakMap();
  const canvasFrames = new Map();
  const nativeRemove = EventTarget.prototype.removeEventListener;
  const nativeSetTimeout = window.setTimeout.bind(window);
  const listenerTargets = new WeakMap();
  const watchedTargets = new Set();
  const pending = new Map();
  const contexts = new WeakMap();
  const contextRefs = new Set();
  const renderers = new WeakMap();
  const rendererRefs = new Set();
  const csp = new Set();
  let nextId = 0;

  function site() {
    return new Error().stack?.split('\n').slice(2)
      .find(line => line.includes(origin))?.trim().replace(origin, '').replace(/\?v=[\w-]+(?=:)/g, '') ?? 'browser or test';
  }

  function targetRecords(target) {
    let records = listenerTargets.get(target);
    if (!records) {
      records = new Map();
      listenerTargets.set(target, records);
      watchedTargets.add(new WeakRef(target));
    }
    return records;
  }

  function dropListener(target, key, callback) {
    const records = listenerTargets.get(target);
    const callbacks = records?.get(key);
    const record = callbacks?.get(callback);
    callbacks?.delete(callback);
    if (callbacks?.size === 0) records.delete(key);
    return record;
  }

  function capture(options) {
    return typeof options === 'boolean' ? options : Boolean(options?.capture);
  }

  EventTarget.prototype.addEventListener = function (type, callback, options) {
    if (!callback || (typeof callback !== 'function' && typeof callback !== 'object'))
      return nativeAdd.call(this, type, callback, options);
    type = String(type);
    const key = `${type}:${capture(options)}`;
    const existing = listenerTargets.get(this)?.get(key)?.get(callback);
    if (existing && !existing.signal?.aborted)
      return nativeAdd.call(this, type, existing.nativeCallback, options);
    const signal = options?.signal;
    const nativeCallback = options?.once ? function (event) {
      dropListener(this, key, callback);
      if (typeof callback === 'function') return callback.call(this, event);
      return callback.handleEvent(event);
    } : callback;
    const result = nativeAdd.call(this, type, nativeCallback, options);
    if (signal?.aborted) return result;
    const records = targetRecords(this);
    if (!records.has(key)) records.set(key, new Map());
    records.get(key).set(callback, {type, nativeCallback, signal, phase, site: site()});
    return result;
  };

  EventTarget.prototype.removeEventListener = function (type, callback, options) {
    type = String(type);
    const record = dropListener(this, `${type}:${capture(options)}`, callback);
    return nativeRemove.call(this, type, record?.nativeCallback ?? callback, options);
  };

  // Event handler properties are separate from addEventListener registrations.
  const handlerPrototypes = [Window, Document, HTMLElement, SVGElement, HTMLMediaElement, Worker]
    .map(type => type.prototype);
  for (const prototype of handlerPrototypes) {
    for (const key of Object.getOwnPropertyNames(prototype).filter(key => key.startsWith('on'))) {
      const descriptor = Object.getOwnPropertyDescriptor(prototype, key);
      if (!descriptor.configurable || !descriptor.set || !descriptor.get) continue;
      Object.defineProperty(prototype, key, {...descriptor, set(value) {
        descriptor.set.call(this, value);
        if (descriptor.get.call(this) === null) dropListener(this, key, key);
        else targetRecords(this).set(key, new Map([[key, {type: key, phase, site: site()}]]));
      }});
    }
  }

  function trackTimer(key, cancelKey, repeating, prefix) {
    const schedule = window[key].bind(window);
    const cancel = window[cancelKey].bind(window);
    window[key] = function (callback, ...args) {
      const record = {type: key, phase, site: site()};
      let id;
      if (typeof callback === 'function') {
        id = schedule(function (...values) {
          if (!repeating) pending.delete(prefix + id);
          return callback.apply(this, values);
        }, ...args);
      } else {
        return schedule(callback, ...args);
      }
      pending.set(prefix + id, record);
      return id;
    };
    window[cancelKey] = function (id) {
      pending.delete(prefix + Number(id));
      return cancel(id);
    };
  }

  trackTimer('setTimeout', 'clearTimeout', false, 'timer:');
  trackTimer('setInterval', 'clearInterval', true, 'timer:');
  trackTimer('requestAnimationFrame', 'cancelAnimationFrame', false, 'raf:');
  if (window.requestIdleCallback) trackTimer('requestIdleCallback', 'cancelIdleCallback', false, 'idle:');

  for (const type of [HTMLCanvasElement, globalThis.OffscreenCanvas].filter(Boolean)) {
    const getContext = type.prototype.getContext;
    type.prototype.getContext = function (kind, ...args) {
      const context = getContext.call(this, kind, ...args);
      if (context && ['webgl', 'webgl2', 'experimental-webgl'].includes(kind)) {
        (parentProbe?.trackContext ?? trackContext)(context, phase, kind, site);
      }
      return context;
    };
  }

  function trackContext(context, cycle, kind, source) {
    if (contexts.has(context)) return;
    const record = {id: ++nextId, ref: new WeakRef(context), phase: cycle, kind, site: source()};
    contexts.set(context, record);
    contextRefs.add(record);
  }

  const clearRect = CanvasRenderingContext2D.prototype.clearRect;
  CanvasRenderingContext2D.prototype.clearRect = function (...args) {
    // Only count clears of the visible game canvas, not scratch canvases for textures.
    if (phase > 0) {
      let cycle = canvas2d.get(this);
      if (cycle === undefined) {
        cycle = this.canvas.closest('.game-screen') ? phase : 0;
        canvas2d.set(this, cycle);
      }
      if (cycle) canvasFrames.set(cycle, (canvasFrames.get(cycle) ?? 0) + 1);
    }
    return clearRect.apply(this, args);
  };

  function attach(renderer, gl, cycle = phase) {
    if (parentProbe) return parentProbe.attach(renderer, gl, cycle);
    if (renderers.has(renderer)) return;
    const record = {id: ++nextId, phase: cycle, frames: 0, ref: new WeakRef(renderer), contextId: contexts.get(gl)?.id};
    renderers.set(renderer, record);
    rendererRefs.add(record);
  }

  function frame(renderer) {
    if (parentProbe) return parentProbe.frame(renderer);
    const record = renderers.get(renderer);
    if (record) record.frames++;
  }

  function group(records) {
    const grouped = new Map();
    for (const {type, phase, site} of records) {
      const key = JSON.stringify([type, phase, site]);
      grouped.set(key, (grouped.get(key) ?? 0) + 1);
    }
    return [...grouped].map(([key, count]) => [...JSON.parse(key), count]);
  }

  function activity(cycle) {
    const gpuFrames = [...rendererRefs].reduce((sum, r) => sum + (r.phase === cycle ? r.frames : 0), 0);
    return {gpuFrames, canvasClears: canvasFrames.get(cycle) ?? 0};
  }

  function snapshot() {
    const listeners = [];
    for (const ref of watchedTargets) {
      const target = ref.deref();
      if (!target) {
        watchedTargets.delete(ref);
        continue;
      }
      for (const [key, callbacks] of listenerTargets.get(target)) {
        for (const [callback, record] of callbacks) {
          if (record.signal?.aborted) dropListener(target, key, callback);
          else listeners.push(record);
        }
      }
    }
    const gl = [];
    for (const record of contextRefs) {
      const context = record.ref.deref();
      if (!context) contextRefs.delete(record);
      else gl.push({id: record.id, phase: record.phase, kind: record.kind, site: record.site, lost: context.isContextLost()});
    }
    const gpu = [];
    for (const record of rendererRefs) {
      const renderer = record.ref.deref();
      if (!renderer) rendererRefs.delete(record);
      else gpu.push({id: record.id, phase: record.phase, frames: record.frames, contextId: record.contextId,
        lost: renderer.getContext().isContextLost(), ...renderer.info.memory});
    }
    return {listeners: group(listeners), timers: group(pending.values()), gl, gpu};
  }

  nativeAdd.call(document, 'securitypolicyviolation', event => {
    csp.add(`${event.effectiveDirective} ${event.blockedURI}`);
  });
  Object.defineProperty(window, '__soak', {value: {
    attach, frame, snapshot, activity, trackContext, rendererFrames: renderer => renderers.get(renderer)?.frames ?? 0,
    markLost: () => { const r = []; for (const rec of contextRefs) { const c = rec.ref.deref(); if (c && c.isContextLost()) { c.__leakMark = new LeakMark(rec.phase, rec.id); r.push([rec.id, rec.phase, rec.site]); } } return r; },
    phase: value => value === undefined ? phase : (phase = value),
    delay: milliseconds => new Promise(resolve => nativeSetTimeout(resolve, milliseconds)),
    csp: () => [...csp],
  }});
})();
