export function measure() {
  const rgb = value => {
    if (!/^(?:rgba?\(|color\(srgb )/.test(value)) return null;
    const parts = value.match(/-?[0-9.]+/g)?.map(Number);
    if (value.startsWith('color(srgb ') && parts) {
      for (let i = 0; i < 3; i++) parts[i] = Math.min(255, Math.max(0, parts[i] * 255));
    }
    return parts && parts.length >= 3 ? [parts[0], parts[1], parts[2], parts[3] ?? 1] : null;
  };
  const over = (top, back) => top.slice(0, 3).map((x, i) => x * top[3] + back[i] * (1 - top[3])).concat(1);
  const luminance = color => color.slice(0, 3).map(x => x / 255)
    .map(x => x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4)
    .reduce((sum, x, i) => sum + x * [.2126, .7152, .0722][i], 0);
  const ratio = (a, b) => {
    const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return Math.round((light + .05) / (dark + .05) * 1000) / 1000;
  };
  const modal = [...document.querySelectorAll('.modal')].at(-1);
  const root = modal ?? document.body;
  const words = text => (text.match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}״׳'-]*/gu) ?? []).length;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const rows = [];
  const stats = new WeakMap();
  function info(node) {
    if (stats.has(node)) return stats.get(node);
    const style = getComputedStyle(node);
    let box = node.getBoundingClientRect();
    let bounds = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
    let visible = true;
    let layers = [];
    let unknown = null;
    for (let el = node; el; el = el.parentElement) {
      const s = getComputedStyle(el), r = el.getBoundingClientRect();
      if (s.display === 'none' || s.visibility !== 'visible' || Number(s.opacity) === 0) visible = false;
      if (el !== node) {
        if (/auto|scroll|hidden|clip/.test(s.overflowX)) {
          bounds.left = Math.max(bounds.left, r.left); bounds.right = Math.min(bounds.right, r.right);
        }
        if (/auto|scroll|hidden|clip/.test(s.overflowY)) {
          bounds.top = Math.max(bounds.top, r.top); bounds.bottom = Math.min(bounds.bottom, r.bottom);
        }
      }
      if (Number(s.opacity) < 1) unknown ??= 'opacity';
    }
    for (let el = node; el; el = el.parentElement) {
      const s = getComputedStyle(el);
      if (s.backgroundImage !== 'none' || s.backdropFilter !== 'none' || s.mixBlendMode !== 'normal') {
        unknown ??= 'image, gradient or filter'; break;
      }
      const color = rgb(s.backgroundColor);
      if (!color || !color[3]) continue;
      layers.push(color);
      if (color[3] === 1) break;
    }
    const solid = layers.at(-1)?.[3] === 1 && !unknown;
    const background = solid ? layers.reduceRight((back, layer) => over(layer, back), layers.at(-1)) : null;
    const foreground = rgb(style.color);
    const font = parseFloat(style.fontSize);
    const weight = parseInt(style.fontWeight);
    const details = { font, weight, color: style.color, bg: background?.slice(0, 3).map(Math.round) ?? null,
      ratio: background && foreground ? ratio(over(foreground, background), background) : null,
      basis: background ? 'solid CSS' : unknown ?? 'underlying scene',
      target: font >= 24 || font >= 18.667 && weight >= 700 ? 3 : 4.5,
      visible: visible && box.width > 0 && box.height > 0,
      bounds };
    stats.set(node, details);
    return details;
  }
  const key = el => [el.tagName.toLowerCase(), el.id, el.dataset.action, [...el.classList].slice(0, 3).join('.')].filter(Boolean).join('/');
  function record(el, raw, channel, rectangles) {
    const text = raw.replace(/\s+/gu, ' ').trim();
    if (!text || el.closest('script,style,template,noscript')) return;
    const { visible, bounds, ...format } = info(el);
    if (!visible || !rectangles.length) return;
    const inView = rectangles.some(r => Math.min(r.right,bounds.right) > Math.max(r.left,bounds.left) && Math.min(r.bottom,bounds.bottom) > Math.max(r.top,bounds.top));
    if (!inView && !modal && !el.closest('.game-screen')) return;
    rows.push({ element: key(el), text, channel, words: words(text),
      sentenceMax: Math.max(...text.split(/[.!?…]+(?=\s|$)/u).map(words)),
      inView, ...(channel === 'visual' ? format : {}) });
  }
  for (let n; (n = walker.nextNode());) {
    if (!n.textContent.trim()) continue;
    const range = document.createRange();
    range.selectNodeContents(n);
    record(n.parentElement, n.textContent, 'visual', [...range.getClientRects()]);
  }
  for (const el of root.querySelectorAll('[aria-label],[title],[placeholder],[alt]')) {
    for (const attr of ['aria-label','title','alt','placeholder']) if (el.hasAttribute(attr))
      record(el, el.getAttribute(attr), attr, [el.getBoundingClientRect()]);
  }
  const controls = [...root.querySelectorAll('button,summary,a[href],input,select,[role=button]')].flatMap(el => {
    if (!info(el).visible) return [];
    const r = el.getBoundingClientRect();
    const center = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return [{ element: key(el), text: (el.textContent.trim() || el.getAttribute('aria-label') || '').replace(/\s+/gu,' '),
      width: +r.width.toFixed(2), height: +r.height.toFixed(2), disabled: el.matches(':disabled,[aria-disabled=true]'),
      centerHit: !!center && el.contains(center) }];
  });
  return { viewport: [innerWidth, innerHeight, devicePixelRatio], rows, controls };
}
