export const GAME_COLORS = Object.freeze({
  soccer: '#8edeae',
  streetSlam: '#ffb278',
  tennis: '#deeb89',
  islandRacing: '#f6cc8c',
  alpineRush: '#bde9fa',
  fireRescue: '#ff9e84',
  alienDefense: '#d3bffa',
  navalDuel: '#90d9e6',
  boarDefense: '#d9b5a0',
});
export const DURATIONS = Object.freeze({ enter: 420, load: 280, count: 570, reward: 520, back: 420 });
export const TRANSITIONS_FLAG = 'gameTransitions';

export function transitionsEnabled(search = globalThis.location?.search, defaultOn = false) {
  const value = new URLSearchParams(search).get(TRANSITIONS_FLAG);
  return value === '1' || (value !== '0' && defaultOn);
}

const svgNamespace = 'http://www.w3.org/2000/svg';
const icons = new URL('./icons.svg', import.meta.url);
const visuals = new URL('./visuals.svg', import.meta.url);
const idle = Object.freeze({ finished: Promise.resolve(false), setProgress() {} });

export function gameGlyph(doc, id, className) {
  return symbol(doc, icons, Object.hasOwn(GAME_COLORS, id) ? id : 'soccer', className);
}

function symbol(doc, file, id, className) {
  const svg = doc.createElementNS(svgNamespace, 'svg');
  svg.setAttribute('class', className);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const use = doc.createElementNS(svgNamespace, 'use');
  use.setAttribute('href', file.href + '#' + id);
  svg.append(use);
  return svg;
}

function block(doc, className, ...children) {
  const node = doc.createElement('div');
  node.className = className;
  node.append(...children);
  return node;
}

function portalOrigin(layer, host, origin) {
  const area = host.getBoundingClientRect();
  const rect = origin?.getBoundingClientRect?.() ?? origin;
  const valid = rect?.width > 0 && rect?.height > 0
    && rect.right > area.left && rect.left < area.right && rect.bottom > area.top && rect.top < area.bottom;
  const x = valid ? rect.left + rect.width / 2 - area.left : area.width / 2;
  const y = valid ? rect.top + rect.height / 2 - area.top : area.height / 2;
  const badgeSize = valid ? Math.min(rect.width, rect.height) : Math.min(72, area.width, area.height);
  const radius = Math.hypot(area.width / 2, area.height / 2);
  layer.style.setProperty('--gt-x', x + 'px');
  layer.style.setProperty('--gt-y', y + 'px');
  layer.style.setProperty('--gt-dx', (area.width / 2 - x) + 'px');
  layer.style.setProperty('--gt-dy', (area.height / 2 - y) + 'px');
  layer.style.setProperty('--gt-badge', Math.max(1, badgeSize) + 'px');
  layer.style.setProperty('--gt-cover', String((radius * 2 + 12) / Math.max(1, badgeSize)));
}

export function createTransitions(host, { enabled = transitionsEnabled() } = {}) {
  const doc = host.ownerDocument;
  const view = doc.defaultView;
  const art = (id, name) => symbol(doc, visuals, id, name);
  let active;

  function clear() {
    active?.();
  }

  function show(phase, { game, origin, emblem, progress, stars = 0, hasReward = false, signal, hold = false } = {}) {
    clear();
    if (!enabled || !Object.hasOwn(DURATIONS, phase) || !Object.hasOwn(GAME_COLORS, game)
      || signal?.aborted || !host.isConnected) return idle;

    const reduced = view.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced && (phase === 'enter' || phase === 'count' || phase === 'back')) return idle;
    const layer = block(doc, 'gt-layer');
    layer.dataset.gt = phase;
    layer.setAttribute('aria-hidden', 'true');
    layer.style.setProperty('--gt-accent', GAME_COLORS[game]);
    layer.style.setProperty('--gt-duration', DURATIONS[phase] + 'ms');
    const dial = art('dial', 'gt-dial');
    let setProgress = idle.setProgress;

    if (phase === 'enter' || phase === 'back') {
      portalOrigin(layer, host, origin);
      const glyph = emblem ? emblem.cloneNode(true) : gameGlyph(doc, game, 'gt-game-icon');
      layer.append(block(doc, 'gt-iris'), block(doc, 'gt-portal', dial, glyph));
    } else if (phase === 'load') {
      const fill = block(doc, 'gt-fill');
      const meter = block(doc, 'gt-meter', fill);
      layer.append(block(doc, 'gt-load-card', block(doc, 'gt-medallion', dial, art('tern', 'gt-tern')), meter));
      setProgress = value => {
        const known = Number.isFinite(value);
        meter.toggleAttribute('data-indeterminate', !known);
        fill.style.transform = 'scaleX(' + (known ? Math.max(0, Math.min(1, value)) : 0) + ')';
      };
      setProgress(progress);
    } else if (phase === 'count') {
      layer.append(block(doc, 'gt-count-card', dial, ...['3', '2', '1'].map((digit, index) => {
        const mark = art(digit, 'gt-digit');
        mark.dataset.digit = digit;
        mark.style.setProperty('--gt-delay', index * DURATIONS.count / 3 + 'ms');
        return mark;
      })));
    } else {
      const rating = Math.max(0, Math.min(3, Math.floor(Number(stars) || 0)));
      const row = block(doc, 'gt-stars');
      for (let index = 0; index < 3; index += 1) {
        const star = art('star', 'gt-star');
        star.toggleAttribute('data-earned', index < rating);
        star.style.setProperty('--gt-delay', index * 52 + 'ms');
        row.append(star);
      }
      const prize = hasReward ? art('coin', 'gt-prize') : gameGlyph(doc, game, 'gt-prize');
      layer.append(block(doc, 'gt-reward-card', dial, prize, row));
    }

    host.append(layer);
    let resolve;
    const finished = new Promise(done => { resolve = done; });
    let timer;
    function remove() {
      view.clearTimeout(timer);
      layer.remove();
      signal?.removeEventListener('abort', remove);
      if (active === remove) active = undefined;
      resolve(false);
    }
    function settle() {
      view.clearTimeout(timer);
      resolve(true);
      if (!hold && phase !== 'load') remove();
    }
    active = remove;
    signal?.addEventListener('abort', remove, { once: true });
    const animations = layer.getAnimations({ subtree: true });
    if (animations.length) {
      timer = view.setTimeout(settle, DURATIONS[phase] + 24);
      Promise.allSettled(animations.map(animation => animation.finished)).then(() => {
        if (active === remove) settle();
      });
    } else {
      settle();
    }
    return { finished, setProgress };
  }

  return { show, clear };
}
