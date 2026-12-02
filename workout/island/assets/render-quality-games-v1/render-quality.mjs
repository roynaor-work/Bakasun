import {createPlayerOutlines} from '../../minigames/readable-players.mjs';
import {gameProfiles} from './profiles.mjs';

const sizeOf = renderer => renderer.getSize({set(x, y) { this.x = x; this.y = y; return this; }});

export function createRenderQuality({three, renderer, scene, game, sun, fill}) {
  const profiles = gameProfiles[game];
  if (!Object.hasOwn(gameProfiles, game)) throw new RangeError(game);
  const original = {
    dpr: renderer.getPixelRatio(), size: sizeOf(renderer), shadows: renderer.shadowMap.enabled,
    cast: sun?.castShadow, mapSize: sun?.shadow?.mapSize.clone(),
    key: sun?.intensity, fill: fill?.intensity,
  };
  let level = null, outlines = null, boundRoot = null;
  let outlineWidth, outlineColor;
  let width = original.size.x, height = original.size.y;
  function resize(nextWidth, nextHeight, legacyDpr, scale = 1) {
    width = nextWidth;
    height = nextHeight;
    const profile = profiles[level];
    renderer.setPixelRatio(legacyDpr * (profile ? profile.scale * scale : 1));
    renderer.setSize(width, height, false);
    outlines?.resize(width, height);
  }
  function setShadowSize(size) {
    if (!sun?.shadow || !size || sun.shadow.mapSize.x === size.x && sun.shadow.mapSize.y === size.y) return;
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
    sun.shadow.mapSize.copy(size);
    sun.shadow.needsUpdate = true;
    renderer.shadowMap.needsUpdate = true;
  }
  function setLevel(next) {
    if (next !== null && !Object.hasOwn(profiles, next)) throw new RangeError(next);
    level = next;
    const profile = profiles[level];
    if (sun) sun.intensity = original.key * (profile?.keyGain ?? 1);
    if (fill) fill.intensity = original.fill * (profile?.fillGain ?? 1);
    if (profile?.shadowSize != null && sun?.shadow) {
      renderer.shadowMap.enabled = original.shadows && profile.shadowSize > 0;
      sun.castShadow = original.cast && profile.shadowSize > 0;
      if (profile.shadowSize) setShadowSize(new three.Vector2(profile.shadowSize, profile.shadowSize));
    } else {
      renderer.shadowMap.enabled = original.shadows;
      if (sun) sun.castShadow = original.cast;
      setShadowSize(original.mapSize);
    }
    resize(original.size.x, original.size.y, original.dpr);
  }
  function update(root) {
    const profile = profiles[level];
    if (!profile?.edgeWidth || !root) {
      outlines?.update([]);
      return 0;
    }
    if (boundRoot !== root || outlineWidth !== profile.edgeWidth || outlineColor !== profile.edgeColor) {
      outlines?.dispose();
      boundRoot = root;
      outlineWidth = profile.edgeWidth;
      outlineColor = profile.edgeColor;
      outlines = createPlayerOutlines(three, {pixels: outlineWidth, colors: {selected: outlineColor}});
      outlines.resize(width, height);
    }
    outlines.update([{id: 'focus', kind: 'selected', root}]);
    return outlines.count;
  }
  return {
    setLevel, resize, update,
    render(camera) { renderer.render(scene, camera); },
    dispose() {
      outlines?.dispose();
      outlines = null;
      boundRoot = null;
      setLevel(null);
    },
  };
}
