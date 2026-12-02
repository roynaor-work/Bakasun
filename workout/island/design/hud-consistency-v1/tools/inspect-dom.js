/* Evaluated inside each same-origin frame. CSS pixels, top-left origin. */
() => {
  const round = n => Math.round(n * 100) / 100;
  const rect = r => [r.x, r.y, r.width, r.height].map(round);
  const visible = el => {
    const r = el.getBoundingClientRect(), s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' &&
      s.display !== 'none' && !el.closest('[hidden]');
  };
  const nodes = [...document.querySelectorAll('button,[role=button],[role=group],input,a,canvas,[class*=joystick],[class*=stick],[class*=hud],[class*=score],[class*=life],[class*=health],meter,progress')];
  return {
    url: location.pathname,
    viewport: [innerWidth, innerHeight],
    touch: navigator.maxTouchPoints,
    wasm: typeof WebAssembly,
    nodes: nodes.filter(visible).map(el => {
      const s = getComputedStyle(el), r = el.getBoundingClientRect();
      const clipped = [Math.max(0,r.x), Math.max(0,r.y), Math.max(0,Math.min(innerWidth,r.right)-Math.max(0,r.x)), Math.max(0,Math.min(innerHeight,r.bottom)-Math.max(0,r.y))];
      return {
        tag: el.tagName.toLowerCase(), id: el.id, classes: el.className?.baseVal ?? el.className,
        action: el.dataset.action || el.dataset.gameControl || el.dataset.hoopsControl || el.dataset.catchControl || null,
        label: el.getAttribute('aria-label'), text: el.textContent.trim().slice(0,120),
        rect: rect(r), clipped: clipped.map(round),
        color: s.color, background: s.backgroundColor, image: s.backgroundImage,
        border: s.border, radius: s.borderRadius, gap: s.gap, padding: s.padding,
        pointerEvents: s.pointerEvents, disabled: Boolean(el.disabled),
        centerHit: (()=>{const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return !!hit&&(hit===el||el.contains(hit));})()
      };
    })
  };
}
