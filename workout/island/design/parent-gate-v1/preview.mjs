import { createParentGate, LIMITS } from './parent-gate.mjs';
import { parentSummary } from './metrics.mjs';
import { icon } from './icons.mjs';

const app = document.querySelector('#app');
const gate = createParentGate();
// Synthetic aggregate fixture. No reads/writes of the island's saves or browser storage.
let demo = { todaySeconds: 1080, opened: [0, 1, 2], totalGames: 6 };
let unlocked = false, lastActivity = 0, pending = null, dialog = null, frame = 0, confirmation = false;
const names = ['למעלה', 'ימינה', 'למטה', 'שמאלה'];
const button = (name, symbol, cls = 'round', extra = '') => `<button type="button" class="${cls}" aria-label="${name}" ${extra}>${icon(symbol)}</button>`;
function header() {
  return `<header class="top"><div class="brand">${icon('family')}<span class="dots" aria-hidden="true"><i></i><i></i><i></i></span></div>${button(unlocked ? 'יציאה ונעילה' : 'אזור הורים', unlocked ? 'back' : 'lock', 'round', 'data-action="entry"')}</header>`;
}
function render() {
  app.innerHTML = header();
  if (!unlocked) {
    app.insertAdjacentHTML('beforeend', `<section class="landing" aria-label="הכניסה נעולה">${button('כניסה לאזור ההורים', 'family', 'portal', 'data-action="entry"')}<div class="landing-mark" aria-hidden="true"><i></i>${icon('lock')}<i></i></div></section>`);
  } else {
    const summary = parentSummary(demo);
    app.insertAdjacentHTML('beforeend', `<section class="dashboard" aria-label="נתוני הדגמה בלבד">
      <div class="cards"><article class="card time-card" aria-label="זמן משחק היום, ${summary.minutes} דקות, נתון הדגמה"><div class="card-top">${icon('clock')}${icon('sun')}</div><div class="dial">${icon('clock')}<strong>${summary.minutes}:00</strong></div></article>
      <article class="card" aria-label="${summary.opened} מתוך ${summary.totalGames} משחקים נפתחו, נתון הדגמה"><div class="card-top">${icon('game')}<span class="ratio">${summary.opened}<span aria-hidden="true"> / </span>${summary.totalGames}</span></div><div class="tiles" aria-hidden="true">${Array.from({ length: summary.totalGames }, (_, i) => `<div class="tile ${i < summary.opened ? 'on' : ''}">${icon(i < summary.opened ? ['game', 'seed', 'sun'][i % 3] : 'lock')}</div>`).join('')}</div></article></div>
      <article class="card milestones" aria-label="אבני דרך לפי מספר המשחקים שנפתחו, ללא יעד זמן">${icon('seed')}<div class="stones" aria-hidden="true">${Array.from({ length: 6 }, (_, i) => `<i class="${i < summary.opened ? 'on' : ''}"></i>`).join('')}</div></article>
      <footer class="bottom">${button('ניקוי שמירת ההדגמה, נדרש שער נוסף', 'trash', 'round danger', 'data-action="reset"')}</footer></section>`);
  }
  for (const el of app.querySelectorAll('[data-action="entry"]')) el.addEventListener('click', async () => {
    if (unlocked) { lock(); return; }
    if (await request('parent-view')) { unlocked = true; lastActivity = performance.now(); render(); app.querySelector('[data-action="entry"]').focus(); }
  });
  app.querySelector('[data-action="reset"]')?.addEventListener('click', async () => {
    if (await request('reset-save')) showConfirmation();
  });
}
function finish(result) {
  cancelAnimationFrame(frame); frame = 0;
  const resolve = pending?.resolve, returnFocus = pending?.returnFocus;
  pending = null; gate.cancel();
  if (dialog) { dialog.close(); dialog.remove(); dialog = null; }
  returnFocus?.focus(); resolve?.(result);
}
function lock() {
  finish(false); unlocked = false; confirmation = false; render();
}
function request(action) {
  if (pending) return Promise.resolve(false);
  return new Promise(resolve => {
    pending = { resolve, action, returnFocus: document.activeElement };
    const opened = gate.open(action);
    dialog = document.createElement('dialog'); dialog.className = 'gate'; dialog.setAttribute('aria-label', 'שער הורים');
    dialog.innerHTML = `<div class="gate-top">${icon('lock')}${button('ביטול וחזרה', 'close', 'round', 'data-cancel')}</div>
      <p id="gate-instructions" class="sr-only">החזיקו את שני העיגולים יחד במשך שלוש שניות. במקלדת החזיקו רווח על עיגול אחד. אחר כך בחרו את הכיוון ההפוך לחץ בארבעה שלבים. זהו מנגנון ניסיוני ללא אימות גיל.</p>
      <section data-hold class="gate-stage" aria-describedby="gate-instructions"><div class="hold-demo" aria-hidden="true">${icon('touch')}${icon('touch')}${icon('clock')}</div><div class="pads">${button('החזקה בצד שמאל, או רווח במקלדת לשלוש שניות', 'touch', 'pad', 'data-side="left"')}${button('החזקה בצד ימין, או רווח במקלדת לשלוש שניות', 'touch', 'pad', 'data-side="right"')}</div><div class="meter"><progress max="1" value="0" aria-label="התקדמות ההחזקה"></progress></div></section>
      <section data-challenge class="gate-stage" hidden><div class="rotation-rule" aria-label="דוגמה: הכיוון ההפוך">${icon('arrow')}${icon('rotate')}${icon('arrow', 'down')}</div><div class="rounds" aria-label="התקדמות האתגר">${'<i></i>'.repeat(LIMITS.rounds)}</div><div class="reference" data-direction="0" role="img"></div><div class="arrows">${names.map((n, i) => button(n, 'arrow', 'direction', `data-direction="${i}"`)).join('')}</div></section>
      <section data-cooldown class="cooldown" hidden aria-label="המתנה אחרי ניסיון שגוי">${icon('clock')}<div class="meter"><progress max="10000" value="10000" aria-label="זמן ההמתנה שנותר"></progress></div></section><span class="sr-only" role="status" data-status></span>`;
    document.body.append(dialog); dialog.showModal();
    dialog.querySelector('[data-cancel]').onclick = () => finish(false);
    dialog.addEventListener('cancel', event => { event.preventDefault(); finish(false); });
    dialog.addEventListener('close', () => { if (pending) finish(false); }, { once: true });
    const releaseAll = () => {
      for (const pad of dialog?.querySelectorAll('.pad') || []) { delete pad.dataset.held; }
      gate.release('keyboard-left'); gate.release('keyboard-right');
    };
    for (const pad of dialog.querySelectorAll('.pad')) {
      pad.addEventListener('pointerdown', e => {
        if (e.button !== 0 || e.pointerType === 'mouse' && e.buttons !== 1) return;
        e.preventDefault();
        if (gate.press(pad.dataset.side, e.pointerId)) { pad.setPointerCapture(e.pointerId); pad.dataset.held = ''; }
      });
      for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(type, e => { gate.release(e.pointerId); delete pad.dataset.held; });
      pad.addEventListener('pointermove', e => {
        const box = pad.getBoundingClientRect();
        if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) { gate.release(e.pointerId); delete pad.dataset.held; }
      });
      pad.addEventListener('keydown', e => {
        if (![' ', 'Enter'].includes(e.key)) return;
        e.preventDefault(); if (e.repeat) return;
        gate.press('left', 'keyboard-left'); gate.press('right', 'keyboard-right'); pad.dataset.held = '';
      });
      pad.addEventListener('keyup', releaseAll); pad.addEventListener('blur', releaseAll);
    }
    for (const arrow of dialog.querySelectorAll('.direction')) arrow.onclick = () => { gate.answer(Number(arrow.dataset.direction)); paint(); };
    let previous = null, previousRound = -1;
    function paint() {
      if (!dialog || !pending) return;
      const state = gate.tick();
      dialog.dataset.phase = state.phase;
      dialog.querySelector('[data-hold]').hidden = state.phase !== 'hold';
      dialog.querySelector('[data-challenge]').hidden = state.phase !== 'challenge';
      dialog.querySelector('[data-cooldown]').hidden = state.phase !== 'cooldown';
      dialog.querySelector('[data-hold] progress').value = state.progress;
      dialog.querySelector('[data-cooldown] progress').value = state.cooldownMs;
      if (state.phase === 'challenge') {
        const reference = dialog.querySelector('.reference'); reference.dataset.direction = state.direction;
        reference.innerHTML = icon('arrow'); reference.setAttribute('aria-label', `החץ מצביע ${names[state.direction]}, בחרו בכיוון ההפוך`);
        dialog.querySelectorAll('.rounds i').forEach((dot, i) => dot.classList.toggle('on', i < state.round));
      }
      if (state.phase !== previous || state.round !== previousRound) {
        dialog.querySelector('[data-status]').textContent = state.phase === 'challenge' ? `שלב ${state.round + 1} מתוך ${LIMITS.rounds}` : state.phase === 'cooldown' ? 'נדרשת המתנה של עשר שניות' : '';
        if (state.phase === 'challenge' && previous !== 'challenge') dialog.querySelector('.direction').focus();
        previous = state.phase; previousRound = state.round;
      }
      if (state.phase === 'ready') { finish(gate.consume(action)); return; }
      if (state.phase === 'closed') { finish(false); return; }
    }
    function animate() { paint(); if (pending) frame = requestAnimationFrame(animate); }
    if (!opened && gate.snapshot().phase !== 'cooldown') finish(false);
    else animate();
  });
}
function showConfirmation() {
  confirmation = true; lastActivity = performance.now();
  dialog = document.createElement('dialog'); dialog.className = 'gate'; dialog.setAttribute('aria-label', 'ניקוי נתוני ההדגמה בלבד');
  dialog.innerHTML = `<div class="gate-top">${icon('trash')}${button('ביטול', 'close', 'round', 'data-cancel')}</div><div class="gate-stage"><div class="confirm-diagram" aria-label="התקדמות ההדגמה תתאפס">${icon('game')}${icon('back', 'to-empty')}${icon('empty')}</div><div class="confirm-actions">${button('ביטול ניקוי', 'close', 'round', 'data-cancel')}${button('אישור ניקוי נתוני ההדגמה בלבד', 'check', 'round approve', 'data-confirm')}</div></div>`;
  document.body.append(dialog); dialog.showModal();
  const modal = dialog, confirmedAt = performance.now();
  const expiry = setTimeout(() => close(), LIMITS.grantMs);
  const close = () => { clearTimeout(expiry); if (dialog !== modal) return; dialog.close(); dialog.remove(); dialog = null; confirmation = false; app.querySelector('[data-action="reset"]')?.focus(); };
  for (const cancel of dialog.querySelectorAll('[data-cancel]')) cancel.onclick = close;
  dialog.addEventListener('cancel', e => { e.preventDefault(); close(); });
  dialog.querySelector('[data-confirm]').onclick = () => {
    if (performance.now() - confirmedAt >= LIMITS.grantMs) { close(); return; }
    // User explicitly confirms only this in-memory fixture. No production adapter is connected.
    demo = { todaySeconds: 0, opened: [], totalGames: 6 }; close(); render(); app.querySelector('[data-action="reset"]').focus();
  };
}
app.addEventListener('pointerdown', () => { lastActivity = performance.now(); });
app.addEventListener('keydown', () => { lastActivity = performance.now(); });
window.addEventListener('blur', lock);
document.addEventListener('visibilitychange', () => { if (document.hidden) lock(); });
window.addEventListener('pagehide', lock);
setInterval(() => { if (unlocked && performance.now() - lastActivity >= 60000) lock(); }, 1000);
render();
