/** Kids touch controls (?kidsControls=1, off by default): the runtime of the Codex package kids-controls-v1, copied as is.
 * One profile per age from 7 to 12, read once per session from the address (?kidsControlsAge=7..12; missing or other = 9);
 * strength (12-age)/5, so age 12 is strength 0 and every function returns its input untouched. Nothing is stored or sent:
 * the age lives only in the address. Age 7: larger action buttons (x1.18), drag threshold 24 -> 16 px, smaller stick dead
 * zone, wider basketball green release window and pass buffer, longer soccer kick/pass buffer, a bounded lean of a close
 * drive toward the rim (8 deg) and of a near-miss manual shot toward the inside of the same post (13 deg). */
import {levelSearch} from '../kids-privacy.mjs?v=island-v2-20261107-43';
const ageStrength = age => (12 - age) / 5;
const radians = degrees => degrees * Math.PI / 180;

export function kidsControls(search = globalThis.location?.search ?? '') {
  const params = new URLSearchParams(levelSearch(search)); // v25.18: ?kidsPrivacy=1 adds the start level's switches (kids-privacy.mjs); without it the same string
  if (params.get('kidsControls') !== '1') return null;
  const selected = params.get('kidsControlsAge') ?? '';
  const age = /^(7|8|9|10|11|12)$/.test(selected) ? Number(selected) : 9;
  const strength = ageStrength(age);
  return {
    age, strength,
    growth: 1 + .18 * strength,
    swipe: Math.round(24 - 8 * strength),
    hoopDeadZone: .10 - .02 * strength,
    soccerDeadZone: .06 - .01 * strength,
    hoopPassTicks: Math.round(3 * strength),
    hoopTimingSeconds: .065 * strength,
    soccerBufferSeconds: .07 * strength,
  };
}

// Scale the right/bottom action group as a unit, preserving ordering and gaps.
export function growActions(contract, profile) {
  if (!profile?.strength) return contract;
  const layouts = Object.fromEntries(Object.entries(contract.layouts).map(([name, layout]) => {
    const growth = name === '844x390' ? profile.growth : 1 + (profile.growth - 1) / 2;
    const slots = Object.fromEntries(Object.entries(layout.slots).map(([id, slot]) => {
      if (slot.anchor_x !== 'right' || slot.anchor_y !== 'bottom') return [id, slot];
      const scale = size => Math.round(size * growth);
      const offset = size => 12 + scale(size - 12);
      const width = scale(slot.width), height = scale(slot.height);
      const offset_x = offset(slot.offset_x), offset_y = offset(slot.offset_y);
      return [id, {...slot, width, height, offset_x, offset_y,
        x: layout.viewport.width - offset_x - width, y: layout.viewport.height - offset_y - height}];
    }));
    return [name, {...layout, slots}];
  }));
  return {...contract, layouts};
}

export function hoopControlContract(contract, profile) {
  if (!profile?.strength) return contract;
  return {
    hoops: growActions(contract.hoops, profile),
    interaction: {...contract.interaction, gesture_thresholds: {
      ...contract.interaction.gesture_thresholds,
      swipe_min_distance_px: profile.swipe,
      stick_dead_zone: profile.hoopDeadZone,
    }},
  };
}

export function hoopBalance(balance, profile) {
  if (!profile?.strength) return balance;
  const {player, shot} = balance;
  const green = shot.green ?? .35, yellow = shot.yellow ?? .8;
  const extra = profile.hoopTimingSeconds / shot.window;
  return {
    ...balance,
    player: {...player, bufferTicks: (player.bufferTicks ?? 6) + profile.hoopPassTicks},
    shot: {...shot, green: Math.min(yellow - .01, green + extra),
      yellow: Math.min(.98, yellow + extra * .4)},
  };
}

export function soccerControlContract(contract, profile) {
  if (!profile?.strength) return contract;
  return {
    ...contract,
    controls: growActions(contract.controls, profile),
    interaction: {...contract.interaction, gesture_thresholds: {
      ...contract.interaction.gesture_thresholds, swipe_min_distance_px: profile.swipe,
    }},
  };
}

export function soccerStickConfig(controls, profile) {
  if (!profile?.strength || !controls.stick) return controls;
  const {stick} = controls;
  return {...controls, stick: {...stick, deadZone: profile.soccerDeadZone,
    padLandscape: {...stick.padLandscape, widthPct: stick.padLandscape.widthPct + 3 * profile.strength,
      heightPct: stick.padLandscape.heightPct + 7 * profile.strength}}};
}

export function soccerBuffer(base, profile, kind, state, player) {
  return profile?.strength && (kind === 'shot' || kind === 'pass') &&
    state.phase === 'playing' && state.role !== 'keeper' && !player.hands
    ? base + profile.soccerBufferSeconds : base;
}

// Rotate by part of the angular error, with a smooth falloff at the cone edge.
function lean(vector, target, {mix, cap, cone}) {
  const length = Math.hypot(vector.x, vector.z);
  if (!length || !Math.hypot(target.x, target.z)) return vector;
  const error = Math.atan2(vector.x * target.z - vector.z * target.x, vector.x * target.x + vector.z * target.z);
  const magnitude = Math.abs(error);
  if (magnitude >= radians(cone)) return vector;
  const taper = Math.min(1, (1 - magnitude / radians(cone)) * 3);
  const turn = Math.sign(error) * Math.min(magnitude * mix * taper, radians(cap));
  const c = Math.cos(turn), s = Math.sin(turn);
  return {x: vector.x * c - vector.z * s, z: vector.x * s + vector.z * c};
}

// Basketball already aims the ball at the basket. Only guide a close, intentional drive.
export function hoopDrive(vector, toRim, profile) {
  const distance = Math.hypot(toRim.x, toRim.z);
  if (!profile?.strength || distance < 1.6 || distance > 7 || Math.hypot(vector.x, vector.z) < .20) return vector;
  return lean(vector, toRim, {mix: .55 * profile.strength, cap: 8 * profile.strength, cone: 42});
}

// Keep the intended side of the goal. Nudge near misses toward a point inside
// the same post, leaving a chosen central or already-in-bounds lane alone.
export function soccerShot(vector, toGoal, goalHalf, profile) {
  const towardGoal = vector.x * Math.sign(toGoal.x);
  if (!profile?.strength || !(towardGoal > 0) || Math.abs(toGoal.x) < 2) return vector;
  const crossing = vector.z * toGoal.x / vector.x - toGoal.z;
  if (Math.abs(crossing) <= goalHalf * .88) return vector;
  const side = Math.sign(crossing);
  const target = {x: toGoal.x, z: toGoal.z + side * goalHalf * .72};
  return lean(vector, target, {mix: .88 * profile.strength, cap: 13 * profile.strength, cone: 32});
}

export function mountTouchCue(root, profile) {
  if (!profile?.strength) return;
  root.dataset.kidsTouch = '';
  const doc = root.ownerDocument;
  if (doc.head.querySelector('[data-kids-touch-style]')) return;
  const link = doc.createElement('link');
  link.rel = 'stylesheet';
  link.href = new URL('./kids-controls.css?v=island-v2-20261107-43', import.meta.url).href;
  link.dataset.kidsTouchStyle = '';
  doc.head.append(link);
}
