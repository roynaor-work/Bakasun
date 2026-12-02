/* Evaluated inside each same-origin frame. CSS pixels, top-left origin. */
() => {
  const round = n => Math.round(n * 100) / 100;
  const rect = r => [r.x, r.y, r.width, r.height].map(round);
  const visible = el => {
    const r = el.getBoundingClientRect(), s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' &&
      Number(s.opacity) > 0 && s.display !== 'none' && !el.closest('[hidden]');
  };
  const scope = document.querySelector('.game-screen') || document.querySelector('.modal') || document;
  const nodes = [...scope.querySelectorAll('button,[role=button],[role=group],input,a,canvas,[class*=joystick],[class*=stick],[class*=hud],[class*=score],[class*=life],[class*=health],[class*=gauge],[class*=board],[class*=bug],[class*=counter],[class*=readout],[class*=pips],[id*=hp],[id*=coins],[role=meter],meter,progress,#aim-zone,#aim-ring,#aim-rest,.racing-touch-steer,.racing-steering,.catch-steer,.catch-chase-top,.catch-gap')];
  return {
    url: location.pathname,
    viewport: [innerWidth, innerHeight],
    touch: navigator.maxTouchPoints,
    wasm: typeof WebAssembly,
    nodes: nodes.filter(visible).map(el => {
      const s = getComputedStyle(el), r = el.getBoundingClientRect();
      let left=Math.max(0,r.x),top=Math.max(0,r.y),right=Math.min(innerWidth,r.right),bottom=Math.min(innerHeight,r.bottom);
      for(let p=el.parentElement;p;p=p.parentElement){const ps=getComputedStyle(p),pr=p.getBoundingClientRect();if(/hidden|clip|auto|scroll/.test(ps.overflowX)){left=Math.max(left,pr.left);right=Math.min(right,pr.right);}if(/hidden|clip|auto|scroll/.test(ps.overflowY)){top=Math.max(top,pr.top);bottom=Math.min(bottom,pr.bottom);}}
      const clipped = [left,top,Math.max(0,right-left),Math.max(0,bottom-top)];
      return {
        tag: el.tagName.toLowerCase(), id: el.id, classes: el.className?.baseVal ?? el.className,
        action: el.dataset.action || el.dataset.gameControl || el.dataset.hoopsControl || el.dataset.catchControl || null,
        label: el.getAttribute('aria-label'), text: el.textContent.trim().slice(0,120),
        rect: rect(r), clipped: clipped.map(round),
        color: s.color, background: s.backgroundColor, image: s.backgroundImage,
        border: s.border, radius: s.borderRadius, gap: s.gap, padding: s.padding,
        inert: Boolean(el.closest('[inert]')), pointerEvents: s.pointerEvents, disabled: Boolean(el.disabled),
        centerHit: (()=>{const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return !!hit&&(hit===el||el.contains(hit));})()
      };
    })
  };
}
