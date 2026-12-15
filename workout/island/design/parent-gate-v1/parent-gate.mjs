/** Offline candidate, not age verification. No DOM, storage or network. */
export const ACTIONS = Object.freeze(['parent-view', 'reset-save', 'external', 'purchase', 'settings', 'share', 'mail', 'download']);
export const LIMITS = Object.freeze({ holdMs: 3000, rounds: 4, attemptMs: 30000, grantMs: 10000, cooldownMs: 10000 });

export function createParentGate({ now = () => performance.now(), randomDirection = () => {
  const word = new Uint32Array(1);
  globalThis.crypto.getRandomValues(word);
  return word[0] % 4;
} } = {}) {
  let phase = 'closed', action = null, started = 0, heldAt = null, readyAt = 0, cooldownUntil = 0;
  let round = 0, direction = null, lastTime = -Infinity;
  const contacts = new Map();
  function time() {
    const value = now();
    if (!Number.isFinite(value) || value < lastTime) {
      phase = 'closed'; action = null; contacts.clear(); heldAt = null;
      return null;
    }
    lastTime = value;
    return value;
  }
  function draw() {
    let value;
    try { value = randomDirection(); } catch (error) { cancel(); throw error; }
    if (!Number.isInteger(value) || value < 0 || value > 3) { cancel(); throw new RangeError('direction'); }
    direction = value;
  }
  function expire(t) {
    if (t === null) return;
    if (['hold', 'challenge'].includes(phase) && t - started >= LIMITS.attemptMs) cancel();
    if (phase === 'ready' && t - readyAt >= LIMITS.grantMs) cancel();
    if (phase === 'cooldown' && t >= cooldownUntil) phase = 'closed';
  }
  function cancel() {
    // Closing/reopening the dialog cannot erase a cooldown.
    if (phase !== 'cooldown') phase = 'closed';
    contacts.clear(); heldAt = null; action = null; direction = null; round = 0;
  }
  function tick() {
    const t = time(); expire(t);
    if (t !== null && phase === 'hold' && heldAt !== null && t - heldAt >= LIMITS.holdMs) {
      phase = 'challenge'; contacts.clear(); heldAt = null; draw();
    }
    return snapshotAt(t);
  }
  function snapshotAt(t) {
    return Object.freeze({ phase, round, direction,
      progress: phase === 'hold' && heldAt !== null && t !== null ? Math.min(1, (t - heldAt) / LIMITS.holdMs) : 0,
      cooldownMs: phase === 'cooldown' && t !== null ? Math.max(0, cooldownUntil - t) : 0 });
  }
  return Object.freeze({
    open(nextAction) {
      if (!ACTIONS.includes(nextAction)) throw new RangeError('action');
      const t = time(); expire(t);
      if (t === null || phase === 'cooldown') return false;
      cancel(); action = nextAction; started = t; phase = 'hold'; return true;
    },
    press(side, contact) {
      const t = time(); expire(t);
      if (t === null || phase !== 'hold' || !['left', 'right'].includes(side) || contact == null) return false;
      if (contacts.has(side) || [...contacts.values()].includes(contact)) return false;
      contacts.set(side, contact);
      if (contacts.size === 2) heldAt = t;
      return true;
    },
    release(contact) {
      for (const [side, id] of contacts) if (id === contact) { contacts.delete(side); heldAt = null; }
    },
    answer(value) {
      const t = time(); expire(t);
      if (t === null || phase !== 'challenge') return false;
      if (!Number.isInteger(value) || value < 0 || value > 3 || value !== (direction + 2) % 4) {
        phase = 'cooldown'; cooldownUntil = t + LIMITS.cooldownMs; cancel(); return false;
      }
      round++;
      if (round === LIMITS.rounds) { phase = 'ready'; readyAt = t; direction = null; }
      else draw();
      return true;
    },
    consume(expectedAction) {
      const t = time(); expire(t);
      if (t === null || phase !== 'ready' || action !== expectedAction) { cancel(); return false; }
      cancel(); return true;
    },
    cancel, tick, snapshot: tick,
  });
}
