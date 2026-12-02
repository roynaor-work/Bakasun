// This adapter is installed only by the benchmark. Real integration should use each view's own knobs.
import {LOW} from './auto-quality.mjs';

export const lowPixelRatio = ratio => Math.min(ratio * LOW.resolutionScale, LOW.maxPixelRatio);

export function adaptRenderer(Base, probe) {
  return class BenchmarkRenderer extends Base {
    constructor(options = {}) {
      const isGame = probe.isGameRenderer(options.canvas);
      super(isGame && probe.aaOff ? {...options, antialias: LOW.antialias} : options);
      if (!isGame) return;

      probe.register(this.getContext());
      if (probe.mode === 'before') return;

      const render = this.render.bind(this);
      const setPixelRatio = this.setPixelRatio.bind(this);
      let originalRatio = this.getPixelRatio();
      let appliedRatio = originalRatio;
      let scaleApplied = false;

      const syncScale = () => {
        const low = probe.tier === 'low';
        if (low === scaleApplied && (!low || appliedRatio === lowPixelRatio(originalRatio))) return;
        scaleApplied = low;
        appliedRatio = low ? lowPixelRatio(originalRatio) : originalRatio;
        if (appliedRatio !== this.getPixelRatio()) setPixelRatio(appliedRatio);
      };

      this.setPixelRatio = ratio => {
        originalRatio = ratio;
        appliedRatio = probe.tier === 'low' ? lowPixelRatio(ratio) : ratio;
        scaleApplied = probe.tier === 'low';
        if (appliedRatio !== this.getPixelRatio()) setPixelRatio(appliedRatio);
      };

      this.render = (scene, camera) => {
        if (this.getRenderTarget() !== null) return render(scene, camera);
        syncScale();
        const shadows = this.shadowMap.enabled;
        const restore = [];
        if (probe.tier === 'low') {
          this.shadowMap.enabled = LOW.shadows;
          // Limit existing point batches. Mesh and sprite emitters need explicit per-game hooks.
          scene.traverseVisible(object => {
            if (!object.isPoints || !object.geometry?.attributes.position) return;
            const {geometry} = object;
            const {start, count} = geometry.drawRange;
            const max = geometry.index?.count ?? geometry.attributes.position.count;
            const visible = Math.max(0, Math.min(count, max - start));
            if (visible < 2) return;
            geometry.setDrawRange(start, Math.max(1, Math.floor(visible * LOW.particleFraction)));
            restore.push({geometry, start, count});
          });
        }
        try {
          return render(scene, camera);
        } finally {
          this.shadowMap.enabled = shadows;
          for (const {geometry, start, count} of restore.reverse()) geometry.setDrawRange(start, count);
          probe.rendered(this.domElement, appliedRatio, probe.tier === 'low' ? LOW.shadows : shadows, restore.length);
        }
      };
    }
  };
}

// Canvas fallbacks keep their CSS size, simulation dimensions and input mapping.
export function canvasRatio(context, probe, ratio, cssWidth, cssHeight) {
  const canvas = context.canvas;
  const effective = probe.tier === 'low' ? lowPixelRatio(ratio) : ratio;
  const width = Math.max(1, Math.round(cssWidth * effective));
  const height = Math.max(1, Math.round(cssHeight * effective));
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  return effective;
}
