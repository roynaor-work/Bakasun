// Original instrumentation. Playwright installs it before the app scripts.
export function installProbe({city, seed}) {
  const states = new Map();
  const unknown = new Set();
  let target = city ? '#world' : '.game-screen';
  let firstDraw = null;
  let frames = [];
  let frame = null;
  let pending = new Map();
  let blitted = new Set();
  let lastStamp;
  let number = seed;
  Math.random = () => {
    number = (Math.imul(1664525, number) + 1013904223) >>> 0;
    return number / 4294967296;
  };

  function selected(canvas) {
    if (!canvas?.isConnected || canvas.hidden) return false;
    if (city) return canvas.id === 'world';
    if (location.pathname.endsWith('/boar-island/index.html')) return canvas.id === 'scene';
    return Boolean(canvas.closest(target)) && !canvas.matches('.racing-minimap, .pit-micro-canvas');
  }

  const patch = (object, name, callback) => {
    const original = object?.[name];
    if (!original) return;
    object[name] = function (...args) {
      const result = original.apply(this, args);
      callback(this, args, result);
      return result;
    };
  };

  const counters = () => ({triangles: 0, calls: 0, offscreenTriangles: 0, offscreenCalls: 0, canvas2d: 0});
  function record(canvas, surface, count = 0, instances = 1, mode = 0) {
    if (!(selected(canvas) || (!canvas.isConnected && states.has(canvas))) || count < 0 || instances < 1) return;
    const row = pending.get(canvas) ?? counters();
    const triangles = (mode === 4 ? Math.floor(count / 3) : mode === 5 || mode === 6 ? Math.max(0, count - 2) : 0) * instances;
    if (surface === '2d') row.canvas2d++;
    else {
      row.triangles += triangles;
      row.calls++;
      if (surface === 'offscreen') {
        row.offscreenCalls++;
        row.offscreenTriangles += triangles;
      }
    }
    pending.set(canvas, row);
    if (selected(canvas)) {
      const state = states.get(canvas);
      if (state) state.used = true;
      firstDraw ??= performance.now();
    }
  }

  function snapshotFrame(stamp) {
    if (lastStamp !== undefined && pending.size) {
      const current = [...pending].filter(([canvas]) => selected(canvas) || blitted.has(canvas));
      const gl = current.filter(([canvas]) => states.has(canvas));
      const sources = gl.length ? gl : current;
      if (sources.length) {
        const data = counters();
        for (const [, row] of sources) for (const key of Object.keys(data)) data[key] += row[key];
        let textureBytes = 0;
        for (const [canvas, state] of states) {
          if ((selected(canvas) || blitted.has(canvas)) && !state.context.isContextLost()) textureBytes += state.textureBytes;
        }
        frame = {stamp: lastStamp, ...data, textureBytes, mode: gl.length ? 'WebGL' : 'Canvas2D'};
        frames.push(frame);
      }
    }
    pending = new Map();
    blitted = new Set();
    lastStamp = stamp;
    requestAnimationFrame(snapshotFrame);
  }

  // WebGL internal formats, expressed as logical bytes per texel.
  const formats = new Map();
  function sizes(bytes, ...enums) { for (const value of enums) formats.set(value, bytes); }
  sizes(1, 0x8229,0x8f94,0x8231,0x8232,0x1906,0x1909,0x1903);
  sizes(2, 0x822b,0x8f95,0x8237,0x8238,0x822d,0x8233,0x8234,0x8056,0x8057,0x8d62,0x81a5,0x190a,0x8227);
  sizes(3, 0x8051,0x8f96,0x8d8f,0x8d7d,0x8c41,0x81a6,0x1907);
  sizes(4, 0x8058,0x8f97,0x8d8e,0x8d7c,0x8c43,0x8059,0x906f,0x8c3a,0x8c3d,0x822e,0x8235,0x8236,0x822f,0x8239,0x823a,0x88f0,0x8cac,0x1908,0x84f9);
  sizes(6, 0x881b,0x8d89,0x8d77);
  sizes(8, 0x881a,0x8d88,0x8d76,0x8230,0x823b,0x823c,0x8cad);
  sizes(12,0x8815,0x8d83,0x8d71);
  sizes(16,0x8814,0x8d82,0x8d70);
  const blockSizes = new Map([
    [0x83f0,8],[0x83f1,8],[0x83f2,16],[0x83f3,16],
    [0x8d64,8],[0x9270,8],[0x9271,8],[0x9272,16],[0x9273,16],
    [0x9274,8],[0x9275,8],[0x9276,8],[0x9277,8],[0x9278,16],[0x9279,16]
  ]);

  function levelSize(format, type, width, height, depth) {
    const block = blockSizes.get(format);
    if (block) return Math.ceil(width / 4) * Math.ceil(height / 4) * depth * block;
    const packed = [0x8363,0x8033,0x8034].includes(type) ? 2 : [0x84fa,0x8368,0x8c3b,0x8c3e].includes(type) ? 4 : 0;
    const componentBytes = type === 0x1406 ? 4 : [0x1402,0x1403,0x140b,0x8d61].includes(type) ? 2 : 1;
    const unsized = [0x1906,0x1909,0x190a,0x1903,0x8227,0x1907,0x1908].includes(format);
    const bytes = packed || formats.get(format) * (unsized ? componentBytes : 1);
    if (!Number.isFinite(bytes)) { unknown.add(format); return 0; }
    return width * height * depth * bytes;
  }

  function trackContext(context, canvas, kind) {
    const renderer = context.getParameter(context.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? context.RENDERER);
    const state = {context, kind, renderer, textureBytes: 0, unit: 0, bound: [], textures: new Map(), offscreen: false};
    states.set(canvas, state);
    const hook = (name, callback) => patch(context, name, (_, args, result) => callback(args, result));
    const draw = (args, countAt, instanceAt) => record(canvas, state.offscreen ? 'offscreen' : 'main', args[countAt], args[instanceAt] ?? 1, args[0]);
    for (const [name, countAt, instanceAt] of [['drawArrays',2],['drawElements',1],['drawRangeElements',3],['drawArraysInstanced',2,3],['drawElementsInstanced',1,4]]) {
      hook(name, args => draw(args, countAt, instanceAt));
    }
    const installed = new WeakSet();
    hook('getExtension', ([name], extension) => {
      if (!extension || installed.has(extension)) return;
      installed.add(extension);
      if (name === 'ANGLE_instanced_arrays') {
        patch(extension, 'drawArraysInstancedANGLE', (_, args) => draw(args, 2, 3));
        patch(extension, 'drawElementsInstancedANGLE', (_, args) => draw(args, 1, 4));
      }
      if (name === 'WEBGL_multi_draw') {
        for (const [method, countAt, instancesAt, drawsAt] of [
          ['multiDrawArraysWEBGL',3,null,5],['multiDrawElementsWEBGL',1,null,6],
          ['multiDrawArraysInstancedWEBGL',3,5,7],['multiDrawElementsInstancedWEBGL',1,6,8]
        ]) {
          patch(extension, method, (_, args) => {
            for (let i = 0; i < args[drawsAt]; i++) {
              const instances = instancesAt === null ? 1 : args[instancesAt][args[instancesAt + 1] + i];
              record(canvas, state.offscreen ? 'offscreen' : 'main', args[countAt][args[countAt + 1] + i], instances, args[0]);
            }
          });
        }
      }
    });
    hook('bindFramebuffer', ([target, fb]) => { if (target !== context.READ_FRAMEBUFFER) state.offscreen = !!fb; });
    hook('activeTexture', ([unit]) => { state.unit = unit - context.TEXTURE0; });
    hook('bindTexture', ([target, texture]) => {
      (state.bound[state.unit] ??= new Map()).set(target, texture);
    });
    const cubeFace = target => target >= 0x8515 && target <= 0x851a;
    const texturesAt = target => {
      const texture = state.bound[state.unit]?.get(cubeFace(target) ? 0x8513 : target);
      if (!texture) return null;
      if (!state.textures.has(texture)) state.textures.set(texture, new Map());
      return state.textures.get(texture);
    };
    function allocate(target, level, format, type, width, height, depth) {
      const levels = texturesAt(target);
      if (!levels) return;
      const bytes = levelSize(format, type, width, height, depth);
      const key = target + ':' + level;
      state.textureBytes += bytes - (levels.get(key)?.bytes ?? 0);
      levels.set(key, {bytes, format, type, width, height, depth});
    }
    function pyramid(target, count, format, type, width, height, depth) {
      const faces = target === 0x8513 ? [0x8515,0x8516,0x8517,0x8518,0x8519,0x851a] : [target];
      for (let level = 0; level < count; level++) {
        for (const face of faces) allocate(face, level, format, type, width, height, depth);
        width = Math.max(1, Math.floor(width / 2));
        height = Math.max(1, Math.floor(height / 2));
        if (target === 0x806f) depth = Math.max(1, Math.floor(depth / 2));
      }
    }
    hook('texStorage2D', ([target, count, format, w, h]) => pyramid(target, count, format, 0, w, h, 1));
    hook('texStorage3D', ([target, count, format, w, h, d]) => pyramid(target, count, format, 0, w, h, d));
    hook('texImage2D', args => {
      const [target, level, format, widthOrFormat, heightOrType, borderOrSource] = args;
      if (args.length === 6) {
        const source = borderOrSource;
        allocate(target, level, format, heightOrType, source.videoWidth || source.naturalWidth || source.width, source.videoHeight || source.naturalHeight || source.height, 1);
      } else allocate(target, level, format, args[7], widthOrFormat, heightOrType, 1);
    });
    hook('texImage3D', ([target, level, format, w, h, d, , , type]) => allocate(target, level, format, type, w, h, d));
    hook('copyTexImage2D', ([target, level, format, , , w, h]) => allocate(target, level, format, 0, w, h, 1));
    hook('compressedTexImage2D', ([target, level, format, w, h]) => allocate(target, level, format, 0, w, h, 1));
    hook('compressedTexImage3D', ([target, level, format, w, h, d]) => allocate(target, level, format, 0, w, h, d));
    hook('generateMipmap', ([target]) => {
      const base = texturesAt(target)?.get((target === 0x8513 ? 0x8515 : target) + ':0');
      if (!base) return;
      const {format, type, width, height, depth} = base;
      const maxSize = Math.max(width, height, target === 0x806f ? depth : 1);
      pyramid(target, 1 + Math.floor(Math.log2(maxSize)), format, type, width, height, depth);
    });
    hook('deleteTexture', ([texture]) => {
      for (const {bytes} of state.textures.get(texture)?.values() ?? []) state.textureBytes -= bytes;
      state.textures.delete(texture);
    });
  }

  patch(HTMLCanvasElement.prototype, 'getContext', (canvas, [kind], context) => {
    if (context && /^(webgl2?|experimental-webgl)$/.test(kind) && !states.has(canvas)) trackContext(context, canvas, kind);
  });
  for (const method of ['fill','stroke','fillRect','clearRect','putImageData','strokeRect','fillText']) {
    patch(CanvasRenderingContext2D.prototype, method, context => record(context.canvas, '2d'));
  }

  patch(CanvasRenderingContext2D.prototype, 'drawImage', (context, [source]) => {
    if (selected(context.canvas) && states.has(source)) {
      states.get(source).composited = true;
      blitted.add(source);
    }
    record(context.canvas, '2d');
  });

  performance.setResourceTimingBufferSize(4000);
  requestAnimationFrame(snapshotFrame);
  window.__perfBudget = {
    retarget(selector) {
      target = selector;
      firstDraw = null;
      this.reset();
    },
    reset() { frames = []; frame = null; pending.clear(); blitted.clear(); },
    status() {
      return {firstDraw, frame, frameCount: frames.length, spanMs: frames.length ? frames.at(-1).stamp - frames[0].stamp : 0};
    },
    result() {
      return {
        frames,
        contexts: [...states].filter(([canvas, state]) => (selected(canvas) || state.used || state.composited)).map(([canvas, {kind, renderer, composited}]) => ({
          kind, renderer, composited: Boolean(composited), width: canvas.width, height: canvas.height, cssWidth: canvas.clientWidth, cssHeight: canvas.clientHeight
        })),
        unknownFormats: [...unknown]
      };
    }
  };
}
