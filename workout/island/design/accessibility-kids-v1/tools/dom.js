() => {
  const root = document.querySelector('.game-screen, .modal[data-game-library], .modal[data-game-home], .modal[data-intro], .modal[data-stage-map], #game') || document.body;
  const nodes = [...root.querySelectorAll('*')];
  const view = {left: 0, top: 0, right: innerWidth, bottom: innerHeight};
  const clip = (a, b) => ({left: Math.max(a.left, b.left), top: Math.max(a.top, b.top), right: Math.min(a.right, b.right), bottom: Math.min(a.bottom, b.bottom)});
  const box = r => [r.left, r.top, r.right - r.left, r.bottom - r.top].map(x => Math.round(x * 100) / 100);
  const styles = new Map(nodes.map(e => [e, getComputedStyle(e)]));
  function clipped(e, rect) {
    let r = clip(rect, view);
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
      const s = styles.get(p) || getComputedStyle(p);
      if (/(auto|hidden|clip|scroll)/.test(`${s.overflowX} ${s.overflowY}`) && p instanceof HTMLElement) {
        const b = p.getBoundingClientRect();
        r = clip(r, {left: b.left + p.clientLeft, top: b.top + p.clientTop, right: b.left + p.clientLeft + p.clientWidth, bottom: b.top + p.clientTop + p.clientHeight});
      }
    }
    return r.right > r.left && r.bottom > r.top ? r : null;
  }
  function visible(e) {
    return !!e.getClientRects().length && e.checkVisibility({checkOpacity: true, checkVisibilityCSS: true}) && !e.closest('[inert], [hidden]');
  }
  const squish = x => x?.replace(/\s+/g, ' ').trim().slice(0, 130) || '';
  function id(e) {
    const a = ['data-action', 'data-game-control', 'data-hoops-control', 'data-naval-control', 'data-control', 'data-stage', 'data-theme', 'data-game-id'];
    return [e.localName, e.id ? '#' + e.id : '', e.getAttribute('class')?.trim().replace(/\s+/g, '.') ? '.' + e.getAttribute('class').trim().replace(/\s+/g, '.') : '', ...a.filter(n => e.hasAttribute(n)).map(n => `[${n}=${e.getAttribute(n)}]`)].join('');
  }
  function emit(e, kind, r, info, mask, result) {
    const cut = clipped(e, r);
    if (!cut) return;
    if (mask) e.setAttribute(mask, '');
    result.push({kind, selector: id(e), box: box(cut), ...info});
  }
  const candidates = [], targets = [], graphical = [];
  for (const e of nodes) {
    if (!visible(e)) continue;
    const s = styles.get(e), r = e.getBoundingClientRect();
    const disabled = e.matches(':disabled,[aria-disabled=true]') || !!e.closest('button:disabled,[aria-disabled=true]');
    const glyph = e.matches('svg, img, [role=img], .brand-icon, .ability-icon, .coin') && !e.closest('svg')?.isSameNode(e.parentElement) && (!e.closest('svg') || e.matches('svg'));
    if (glyph) {
      const control = e.closest('button,[role=button],[data-action],label');
      const label = squish(control?.getAttribute('aria-label') || control?.textContent || e.getAttribute('aria-label') || e.getAttribute('alt'));
      emit(e, 'icon', r, {label, nominal: box(r).slice(2), decorative: !control && e.matches('img[alt=""],[aria-hidden=true]'), disabled}, e.matches('svg,img') ? 'data-audit-icon' : null, candidates);
    }
    if (!e.closest('svg') && !e.matches('script,style,canvas')) {
      for (const t of e.childNodes) {
        if (t.nodeType !== Node.TEXT_NODE || !squish(t.textContent)) continue;
        const range = document.createRange(); range.selectNode(t);
        const size = parseFloat(s.fontSize), weight = parseFloat(s.fontWeight);
        const info = {label: squish(t.textContent), size, weight, threshold: size >= 24 || (size >= 18.6667 && weight >= 700) ? 3 : 4.5, disabled};
        for (const rect of range.getClientRects()) emit(e, 'text', rect, info, 'data-audit-text', candidates);
      }
      for (const p of ['before', 'after']) {
        const ps = getComputedStyle(e, `::${p}`);
        if (!['none','normal','""'].includes(ps.content) && ps.display !== 'none' && ps.visibility !== 'hidden') {
          emit(e, `pseudo-${p}`, r, {label: ps.content, nominal: [ps.width, ps.height]}, `data-audit-${p}`, candidates);
        }
      }
    }
    if (e.matches('button,input,select,summary,a[href],[role=button],[role=tab],#joystick,[class*="stick-zone"],[class*="joystick"],canvas[tabindex]') && r.width * r.height > 0) {
      const cut = clipped(e, r);
      if (!cut) continue;
      const hit = [];
      for (const x of [.1,.5,.9]) for (const y of [.1,.5,.9]) {
        const node = document.elementFromPoint(cut.left + (cut.right - cut.left) * x, cut.top + (cut.bottom - cut.top) * y);
        hit.push(e === node || e.contains(node) ? 1 : 0);
      }
      targets.push({selector: id(e), label: squish(e.getAttribute('aria-label') || e.innerText || e.getAttribute('title')), box: box(cut), rect: box(r), hit, disabled, joint: e.parentElement ? id(e.parentElement) : ''});
    }
    if (e.matches('progress,meter,[role=meter],[role=progressbar],.bar,.ih-meter,.hoops-shot-meter,#crosshair,#hit-marker,[class*="-meter"],.soccer-knob,.hoops-knob')) {
      emit(e, 'graphic', r, {label: squish(e.getAttribute('aria-label') || e.innerText), background: s.backgroundColor, foreground: s.color, border: s.borderColor}, null, graphical);
    }
  }
  return {candidates, targets, graphical, viewport: [innerWidth, innerHeight], wasm: typeof WebAssembly};
}
