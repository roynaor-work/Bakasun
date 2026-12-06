import {kidUx, kidUxStyle, kidSpeak} from '../kid-ux.mjs?v=island-v2-20261107-40';
import {catchPracticeStyle, mountCatchPractice} from './catch-kid-practice.mjs?v=island-v2-20261107-40';
import {createCatchEngine} from './catch-engine.mjs?v=island-v2-20261107-40';
import {createChaseEngine6, STRINGS as CHASE_STRINGS} from './catch-chase6.mjs?v=island-v2-20261107-40';
import {STRINGS as TYRE_STRINGS} from './catch-tyres.mjs?v=island-v2-20261107-40';
import {createCatchAudio} from './catch-audio.mjs?v=island-v2-20261107-40';
import {STRINGS as WEAPON_STRINGS} from './catch-weapons.mjs?v=island-v2-20261107-40';
import {assistRelease, levels7} from './catch-assist.mjs?v=island-v2-20261107-40';
import {adaptCatch} from './adaptive-ease.mjs?v=island-v2-20261107-40';

/** v7 (13/11, Roy after v22): a softer siren, tools from the first second, aim assist. Flags:
 * ?catchSiren=v6 the v6 siren, ?catchWeapons=0 the v6 tyre gun (armed after 14 s), ?catchAssist=0 the v6/v22 hitting
 * (no cone, no lead, no close time, the v6 throw numbers), ?catchElements=0 the v6 road (no nitro, roadblocks, oil on him),
 * ?catchAssets=0 the v7 drawn shapes and synth sounds instead of the Codex packs (props: catch-props7.mjs, sounds: catch-audio.mjs
 * PACK7; the pack siren is 5.9 dB under the v6 siren, without the pack the v6 siren loop plays at SIREN7 = .55, -5.2 dB). */
export const SIREN7 = .55;
/** v8 (14/11, Roy after v23), each part on by default with its own way back to v7:
 *  ?catchIntro=v7       the v7 opening (the saw "vroom", beeps); v8 = the engine idles in, soft dings, one siren whoop at "go"
 *  ?catchEngine=v7      the v7 engine buzz with its turbo whine; v8 = a V6 with gears (catch-audio8.mjs)
 *  ?catchSiren=v7       the v7 pack siren (a pure sine wail, like an air-raid alert); v8 = a soft two-tone 7 dB under it (v6 still works)
 *  ?catchWeaponsFix=0   the v7 tools; v8 = the police car follows instead of passing him, an honest spike ring, a tap that cannot fire
 *                       says why, a ring sized and named for the tool's target (catch-weapons.mjs ARSENAL8, catch-chase6.mjs CHASE8)
 *  ?catchBurst=0        one beep per tyre shot; v8 = a rapid burst with tracers and muzzle flashes (catch-burst8.mjs), same damage
 *  ?catchSound8=synth   the v8 engine and opening synthesized only; by default the Codex pack (catch-audio-v2: the police V6 layers, the gear
 *                       change, the opening) plays once it decodes, with the synthesis as the stand-in and the fallback (catch-audio8.mjs PACK8) */
export function flags8(params, ctx = {}) {
  const siren = ctx.v7?.siren ?? params.get('catchSiren');
  return {
    intro: ctx.v8?.intro ?? params.get('catchIntro') !== 'v7', engine: ctx.v8?.engine ?? params.get('catchEngine') !== 'v7',
    siren: ctx.v8?.siren ?? (siren !== 'v7' && siren !== 'v6'), weaponsFix: ctx.v8?.weaponsFix ?? params.get('catchWeaponsFix') !== '0',
    burst: ctx.v8?.burst ?? params.get('catchBurst') !== '0', pack: ctx.v8?.pack ?? params.get('catchSound8') !== 'synth',
  };
}

const SVG = 'http://www.w3.org/2000/svg';
const ICONS = {
  narrow: '<circle cx="12" cy="12" r="8"/><path d="M12 4v16M4 12h16M6.3 6.3l11.4 11.4M17.7 6.3 6.3 17.7"/>',
  wide: '<path d="M3 9c3-5 15-5 18 0M3 9l3 11M21 9l-3 11M3 9h18M7 9l2 11M17 9l-2 11M12 9v11M5 15h14"/>',
  rope: '<ellipse cx="14" cy="10" rx="7" ry="5"/><path d="M8 13c-3 1-5 4-6 8M2 21l5 0"/>',
  throw: '<path d="M4 17c3-9 9-12 16-12M20 5l-5-1M20 5l-2 5"/><circle cx="6" cy="18" r="2.2"/>',
  boost: '<path d="M13 2 4 14h6l-1 8 9-12h-6l1-8Z"/>',
  brake: '<circle cx="12" cy="12" r="8"/><path d="M8 12h8"/>',
  fire: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.5"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>',
  star: '<path d="m12 3 2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4l-5.3 3 1.2-6-4.5-4.1 6-.7Z"/>',
  turnL: '<path d="M14 5 7 12l7 7M7 12h11"/>', turnR: '<path d="m10 5 7 7-7 7M17 12H6"/>',
};
const LOCAL = {...CHASE_STRINGS, ...TYRE_STRINGS, ...WEAPON_STRINGS,
  'catch.help7.2': 'אפשר לירות מההתחלה. מחליפים כלי בכפתור הכלי: ירי לגלגל, רשת דבק, קוצים, גל חשמלי או סימון למעקב. מכניסים את הנקודה לעיגול שעל הרכב. כשהעיגול ירוק, לוחצים ירי. כל פגיעה ממלאת את מד הנזק. כשהמד מלא, הרכב נעצר.',
  'catch.help7.4': 'מספר הזריקות מוגבל, וצריך לפגוע כמה פעמים. מכוונים קרוב לפושע כדי לקבל עזרה בכיוון. הוא מאט לרגע. העיגול המקווקו מראה לאן הוא רץ.',
  'catch.help8.2': 'אפשר לירות מההתחלה. מחליפים כלי בכפתור הכלי. העיגול מראה את המטרה: הגלגל, הגג, הכביש לפני הרכב, הרכב כולו או תא המטען. מכניסים את הנקודה לעיגול. כשהעיגול ירוק, לוחצים ירי. עיגול אפור מסביר למה אי אפשר לירות כרגע.',
  'catch.pop.nitro': 'ניטרו', 'catch.pop.nearBonus': 'עקיפה צמודה, עוד ניטרו', 'catch.pop.crimOil': 'הוא החליק על השמן', 'catch.pop.block': 'מחסום משטרה, נשאר נתיב אחד',
  'catch.help6.1': 'מתחילים במרדף: גוררים ימינה ושמאלה כדי להטות את ההגה, ובפניות מחזיקים לכיוון הפנייה. טורבו ובלם בימין.',
  'catch.help6.2': 'כשהרכב הנמלט קרוב וישר לפניכם מופיעה כוונת. כשהיא ירוקה לוחצים ירי ופוגעים בגלגל. שני פנצ׳רים והרכב נעצר.',
  'catch.help6.3': 'הפושע בורח ברגל. מחזיקים כדי למתוח את הרשת. גוררים כדי לכוון ומשחררים כדי לזרוק.',
  'catch.help6.4': 'יש כמה זריקות, וצריך כמה פגיעות מדויקות כדי לתפוס. הרוח דוחפת את הרשת הצידה, והחץ למעלה מראה לאן.',
  'catch.bend': 'פנייה', 'catch.lock': 'כוונת', 'catch.pop.nearMiss': 'עקיפה צמודה',
};
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function svg(name, size = 28) {
  const s = document.createElementNS(SVG, 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', size); s.setAttribute('height', size); s.setAttribute('aria-hidden', 'true');
  s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '1.9'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round');
  s.innerHTML = ICONS[name] || ''; return s;
}
/** v25.3 quiet UI (Roy 28/11/2026: no words over the game while playing; icons, numbers, bars and rings stay). ?quietUi=0 brings the words back.
 * Read locally in this module; without a page address (unit tests) the words stay. */
let quietSearch,quietOn=false;
export function catchQuietUi(search=globalThis.location?.search){if(search!==quietSearch){quietSearch=search;try{quietOn=search!=null&&new URLSearchParams(search).get('quietUi')!=='0';}catch{quietOn=true;}}return quietOn;}
function node(tag, cls, text) { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; }

const kidNetExamples = {
  narrow:{shape:'M5 18L59 11L59 25Z',y:18,x:59,text:'לטווח ארוך',voice:'רֶשֶׁת צָרָה מַגִּיעָה רָחוֹק, אֲבָל צָרִיךְ לְכַוֵּן מְדֻיָּק.'},
  wide:{shape:'M5 18L40 3L40 33Z',y:18,x:40,text:'לטווח קרוב',voice:'רֶשֶׁת רְחָבָה תּוֹפֶסֶת שֶׁטַח גָּדוֹל, כְּשֶׁהַיָּעַד קָרוֹב.'},
  rope:{shape:'M5 16H57V20H5Z',y:18,x:57,text:'ישר ברוח',voice:'חֶבֶל הַלְּכִידָה טָס יָשָׁר, גַּם בָּרוּחַ.'},
};
const kidNetStyle = `
.catch-hud[data-v6][data-mode=throw][data-kid-nets] .catch-tool{min-width:92px;min-height:66px;padding:4px 6px;background:#122747;color:white;font-size:14px;line-height:1.15}
.catch-hud[data-v6][data-mode=throw][data-kid-nets] .catch-tool[aria-pressed=true]{background:#174069}
.catch-kid-net-cone{width:62px;height:28px}
.catch-kid-net-range{font-size:14px;color:#cfeeff;white-space:nowrap}
@media(max-width:450px){.catch-hud[data-v6][data-mode=throw][data-kid-nets] .catch-tools{right:8px;bottom:122px;flex-wrap:wrap;justify-content:flex-end}}
`;
function kidNetCone(tool,doc) {
  const n=doc.createElementNS(SVG,'svg');
  n.classList.add('catch-kid-net-cone');n.setAttribute('viewBox','0 0 66 36');n.setAttribute('aria-hidden','true');
  const cone=doc.createElementNS(SVG,'path');cone.setAttribute('d',tool.shape);cone.setAttribute('fill','#6fcfff55');cone.setAttribute('stroke','#cfeeff');
  const target=doc.createElementNS(SVG,'circle');target.setAttribute('cx',tool.x);target.setAttribute('cy',tool.y);target.setAttribute('r','3');target.setAttribute('fill','#ffdf83');
  n.append(cone,target);return n;
}

const STYLE6 = `
.catch-hud[data-v6] .catch-chase{display:contents}
.catch-fire{position:absolute;right:max(14px,env(safe-area-inset-right));bottom:max(122px,calc(env(safe-area-inset-bottom) + 108px));width:84px;height:84px;border-radius:50%;border:3px solid #ffd6c8;background:radial-gradient(circle at 35% 28%,#ff9d7a,#d8401f 72%);color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:15px;font-weight:800;box-shadow:0 5px 0 #7a1d0a,0 8px 22px #0008;cursor:pointer;transition:transform .08s,opacity .15s}
.catch-fire:active{transform:translateY(4px)}
.catch-fire[data-locked=false]{opacity:.45;filter:grayscale(.6)}
.catch-fire[data-reload=true]{opacity:.7}
.catch-ammo{position:absolute;right:max(104px,calc(env(safe-area-inset-right) + 90px));bottom:max(148px,calc(env(safe-area-inset-bottom) + 134px));display:flex;gap:4px;direction:ltr}
.catch-ammo i{width:9px;height:18px;border-radius:4px;background:#ffd25e;box-shadow:0 0 6px #ffd25e99}.catch-ammo i[data-used=true]{background:#ffffff33;box-shadow:none}
.catch-reticle{position:absolute;width:64px;height:64px;margin:-32px 0 0 -32px;border-radius:50%;border:3px solid #fff;box-shadow:0 0 12px #000a,inset 0 0 12px #0006;pointer-events:none;transition:border-color .15s}
.catch-reticle::before,.catch-reticle::after{content:"";position:absolute;background:currentColor}.catch-reticle::before{left:50%;top:-10px;width:3px;height:14px;margin-left:-1px}.catch-reticle::after{top:50%;left:-10px;height:3px;width:14px;margin-top:-1px}
.catch-reticle[data-q=green]{border-color:#7dffb0;color:#7dffb0}.catch-reticle[data-q=yellow]{border-color:#ffe08a;color:#ffe08a}.catch-reticle[data-q=grey]{border-color:#ffffff88;color:#ffffff88}
.catch-bend{position:absolute;left:50%;top:18%;transform:translateX(-50%);display:flex;align-items:center;gap:8px;padding:6px 16px;border-radius:18px;background:#0c1830c4;border:2px solid #ffd25e;font-weight:800;font-size:16px;color:#ffe08a}
.catch-bend[hidden],.catch-reticle[hidden],.catch-fire[hidden],.catch-ammo[hidden]{display:none}
.catch-steer-ring{position:absolute;width:64px;height:64px;margin:-32px 0 0 -32px;border-radius:50%;border:3px solid #8fdcffcc;background:#8fdcff22}
.catch-steer-ring i{position:absolute;top:50%;left:50%;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;background:#fff}
.catch-steer-ring[hidden]{display:none}
.catch-hud[data-v6][data-mode=throw] .catch-tools{left:auto;right:max(118px,calc(env(safe-area-inset-right) + 104px));transform:none;bottom:max(14px,env(safe-area-inset-bottom))}
.catch-hud[data-v6][data-mode=throw] .catch-tool{min-width:62px;min-height:50px;font-size:11px}
.catch-hud[data-v7] .catch-steer-hint{top:74%;left:27%}
.catch-hud[data-v6] .catch-help{z-index:40}.catch-hud[data-v6] .catch-help-card{max-height:94%;overflow:auto}
.catch-damage.bump{animation:catch-damage-bump .45s cubic-bezier(.2,1.6,.4,1)}
@keyframes catch-damage-bump{0%{transform:translateX(-50%) scale(1)}40%{transform:translateX(-50%) scale(1.18)}100%{transform:translateX(-50%) scale(1)}}
`;

/** v6 controller: a chase on the winding track (catch-chase6), tyre shots, then the archery-style net throw.
 * Owns the engines, the view, the loop, the input and the HUD; the island owns the rewards (ctx.finish once).
 * Without a canvas it runs headless and plays only the throw (tests). */
export function runCatchSession6(ctx) {
  const balance = ctx.balance, stage = ctx.level || 1, P = balance.controls;
  const t = (key, vars) => { let v = ctx.t ? ctx.t(key, vars) : undefined; if (v == null || v === key) { const s = LOCAL[key]; if (s) v = s.replace(/{(\w+)}/g, (_, x) => vars?.[x] ?? `{${x}}`); } return v ?? key; };
  const params = new URLSearchParams(globalThis.location?.search || '');
  const policeLevel = (ctx.state?.buildings || []).filter(b => b.typeId === 'police').reduce((n, b) => n + (b.level || 1), 0);
  const prisonLevel = (ctx.state?.buildings || []).filter(b => b.typeId === 'prison').reduce((n, b) => n + (b.level || 1), 0);
  const city = {police: Math.min(balance.city.policeMax, policeLevel * balance.city.policeRadiusPerLevel), prison: Math.min(balance.city.prisonMax, prisonLevel * balance.city.prisonCoinPerLevel)};
  // v6 overrides per level (`levels[].v6`, e.g. radiusScale tuned for the fixed-draw archery) without touching the v5 balance
  // v6 drops the v5 street cover (obstacles, crossing cars): the archery stage stands in the chase world, where those props are not drawn, and at the v6 distances they would block the net unseen
  const v7 = {weapons: ctx.v7?.weapons ?? params.get('catchWeapons') !== '0', assist: ctx.v7?.assist ?? params.get('catchAssist') !== '0', elements: ctx.v7?.elements ?? params.get('catchElements') !== '0'};
  const sirenScale = (ctx.v7?.siren ?? params.get('catchSiren')) === 'v6' ? 1 : SIREN7;
  const assets7 = (v7.weapons || v7.elements) && (ctx.v7?.assets ?? params.get('catchAssets') !== '0'); // the Codex prop and sound packs
  const v8 = flags8(params, ctx), chase8 = v8.weaponsFix && v7.weapons ? {weaponsFix: true} : null, audio8 = {intro: v8.intro, engine: v8.engine, siren: v8.siren, burst: v8.burst, pack: v8.pack};
  // Adaptive ease (?adaptiveEase=1 only): the catch radius of this stage, on a copy; without the flag balance6 is exactly as before.
  const balance6 = adaptCatch({...balance, levels: v7.assist ? levels7(balance) : balance.levels.map(l => ({...l, obstacles: [], movers: [], ...(l.v6 || {})}))}, stage, ctx.adaptive);
  const makeThrow = mods => createCatchEngine({balance: balance6, stage, seed: ctx.seed, equipment: ctx.equipment, city, v2: true, mods, feel: true, arch: true});
  const withChase = Boolean(ctx.canvas);
  const chase = withChase ? createChaseEngine6({balance, stage, seed: ctx.seed, equipment: ctx.equipment, v8: chase8, v7: (v7.weapons || v7.elements) ? v7 : null}) : null;
  let engine = withChase ? null : makeThrow({});
  let mode = withChase ? 'loading' : 'throw';
  let dryAt = -9, blockSirenUntil = 0, scrapeSaid = false, nearSaid = false, nearAt = -9, blockSaid = false, toolSaid = {}, view = null, audio = null, hud = null, disposed = false, paused = false, finished = false, helpOpen = false, raf = 0, last = 0, acc = 0, slow = 0, error = null, finishTimer = 0, bailTimer = 0, sirenAt = 0, fireHud = null, bowHud = null, frame6 = null;
  const abort = new AbortController(), hudNodes = {};
  const session = {
    setPaused(value) { paused = Boolean(value); last = 0; audio?.setPaused?.(paused); },
    dispose() {
      if (disposed) return; disposed = true; if (raf) cancelAnimationFrame(raf); clearTimeout(finishTimer); clearTimeout(bailTimer); abort.abort();
      try { view?.dispose(); } catch { /* the page is going away anyway */ }
      try { audio?.engineStop?.(); } catch { /* optional */ } audio?.dispose?.(); fireHud?.dispose?.(); bowHud?.dispose?.(); hud?.remove();
      ctx.controls?.removeAttribute('hidden');
    },
    get snapshot() { return {ready: Boolean(view) || !ctx.canvas, paused, disposed, error, mode, v2: true, v6: true, v7: {...v7, siren: sirenScale, assets: assets7, props: Boolean(view?.props7), sounds: audio?.status?.().pack || null}, v8: {...v8, weaponsFix: chase ? Boolean(chase.v8?.weaponsFix) : Boolean(v8.weaponsFix && v7.weapons), audio: audio?.status?.().v8 || null, burstFx: Boolean(view?.burst8)}, phase: engine?.state.phase || mode, throwsLeft: engine?.state.throwsLeft ?? null, tool: chase?.v7?.weapons ? chase.gun.current : null, damage: chase?.state.damage ?? null}; },
    get engine() { return engine; }, get chase() { return chase; }, city, v2: true, v6: true, v7, v8,
  };
  if (params.get('dev') === '1' || ctx.debug) session.debug = {get engine() { return engine; }, chase, view: () => view, release: () => (ctx.canvas ? release() : (engine.release() && undefined)), setAim: a => engine?.setAim(a), step: dt => stepThrow(dt), stepChase: dt => stepChase(dt), skipChase: () => { if (mode === 'chase') { chase.state.phase = 'run'; if (chase.v7?.weapons) chase.forceDown(); else { chase.gun.state.hitChance = 1; chase.gun.state.locked = true; while (!chase.gun.state.stopped) { chase.gun.state.reload = 0; chase.fire(); } } while (chase.state.phase !== 'end') { chase.step(1 / 60); } handleChase(chase.drainEvents()); } }, cycle: () => chase?.cycle?.(), fire: () => chase?.fire(), held: () => ({boostHeld, brakeHeld, frames: frameCount})};
  if (!ctx.canvas) return session;

  const {canvas, controls} = ctx, stageEl = canvas.parentElement, doc = canvas.ownerDocument;
  try { audio = createCatchAudio({sirenScale, pack: assets7 ? 'v7' : null, v8: audio8, muted: () => { try { return globalThis.localStorage?.getItem('island.sound') === 'off'; } catch { return false; } }}); } catch { audio = null; }
  controls?.setAttribute('hidden', '');
  const css = doc.createElement('link'); css.rel = 'stylesheet'; css.href = new URL('./catch.css?v=island-v2-20261107-40', import.meta.url).href; stageEl.append(css);
  const style6 = doc.createElement('style'); style6.textContent = STYLE6; stageEl.append(style6);
  canvas.setAttribute('aria-label', t('catch.canvas'));

  // ----- HUD shared by both parts -----
  hud = node('div', 'catch-hud'); hud.dir = 'rtl'; hud.dataset.mode = mode; hud.dataset.arch = '1'; hud.dataset.v6 = '1'; if (v7.weapons) hud.dataset.v7 = '1'; stageEl.append(hud);
  const quiet = catchQuietUi(), quietScreen = quiet ? stageEl.closest?.('.game-screen') : null; if (quiet) hud.dataset.quietUiB = ''; if (quietScreen) quietScreen.dataset.quietUiB = '';
  const kidNets=kidUx('036');
  if(kidNets){kidUxStyle('036',kidNetStyle);hud.dataset.kidNets='';}
  const top = node('div', 'catch-top');
  const wind = node('div', 'catch-wind'); wind.setAttribute('role', 'img');
  const windArrow = document.createElementNS(SVG, 'svg'); windArrow.setAttribute('viewBox', '0 0 24 24'); windArrow.setAttribute('width', 22); windArrow.setAttribute('height', 22); windArrow.innerHTML = '<path d="M3 12h16M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>';
  const windText = node('bdi', 'catch-wind-text'); wind.append(windArrow, windText); hudNodes.windArrow = windArrow; hudNodes.windText = windText; hudNodes.wind = wind;
  const totalThrows = () => engine?.throwsTotal ?? balance.throws;
  const pips = node('div', 'catch-pips'); pips.setAttribute('role', 'img'); let pipNodes = [];
  const crewChip = node('div', 'catch-chip'); crewChip.hidden = true;
  top.append(wind, pips, crewChip); hud.append(top);
  const readout = node('div', 'catch-readout'); const angleText = node('bdi'), powerText = node('bdi'); readout.append(angleText, powerText); hud.append(readout);
  const power = node('div', 'catch-power'), powerFill = node('span'); power.append(powerFill); hud.append(power);
  const setPowerAt = e => { const r = power.getBoundingClientRect(); engine?.setAim({power: 1 - (e.clientY - r.top) / Math.max(1, r.height)}); };
  power.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); power.setPointerCapture?.(e.pointerId); power.dataset.drag = '1'; setPowerAt(e); });
  power.addEventListener('pointermove', e => { if (power.dataset.drag) { e.stopPropagation(); setPowerAt(e); } });
  for (const type of ['pointerup', 'pointercancel']) power.addEventListener(type, e => { delete power.dataset.drag; e.stopPropagation(); });
  const ring = node('div', 'catch-ring'); ring.hidden = true; const ringLine = node('i'); ring.append(ringLine); hud.append(ring);
  const dragHint = node('div', 'catch-drag-hint', t('catch.dragHintArch')); hud.append(dragHint);
  const toolBar = node('div', 'catch-tools'); toolBar.setAttribute('role', 'group'); toolBar.setAttribute('aria-label', t('catch.tools')); let toolButtons = [];
  hud.append(toolBar);
  const throwButton = node('button', 'catch-throw'); throwButton.type = 'button'; throwButton.setAttribute('aria-label', t('catch.throwHint'));
  throwButton.append(svg('throw', 34), node('span', '', t('catch.throw'))); hud.append(throwButton);
  const popup = node('div', 'catch-popup'); popup.setAttribute('role', 'status'); popup.setAttribute('aria-live', 'polite'); hud.append(popup);
  const loading = node('div', 'catch-loading', t('catch.loading')); hud.append(loading);
  const help = node('div', 'catch-help'); help.hidden = true;
  const kidPractice = kidUx('035'), helpKey = kidPractice ? 'island.catch.kid-practice' : 'island.catch.help6';
  const helpCard = node('div', 'catch-help-card');
  const tips = (v7.weapons || v7.assist ?
    ['6.1', v7.weapons ? (chase8 ? '8.2' : '7.2') : '6.2', '6.3', v7.assist ? '7.4' : '6.4'] :
    ['6.1', '6.2', '6.3', '6.4']).map(k => t('catch.help' + k));
  const dismissHelp = () => {
    help.hidden = true;
    helpOpen = false;
    try { localStorage.setItem(helpKey, '1'); } catch { /* private mode */ }
  };
  if (kidPractice) {
    kidUxStyle('035', catchPracticeStyle);
    help.setAttribute('role', 'dialog');
    help.setAttribute('aria-label', 'אימון קצר למרדף');
    mountCatchPractice(helpCard, tips, dismissHelp, kidSpeak);
  } else {
    helpCard.append(...tips.map(tip => node('p', '', tip)));
    const ok = node('button', 'catch-help-ok', t('catch.help.dismiss'));
    ok.type = 'button';
    ok.addEventListener('click', dismissHelp);
    helpCard.append(ok);
  }
  help.append(helpCard);
  hud.append(help);
  const seenHelp = (() => {
    try { return localStorage.getItem(helpKey) === '1' || (!kidPractice && localStorage.getItem('island.catch.help2') === '1'); }
    catch { return true; }
  })();
  const stars = node('div', 'catch-stars'); stars.hidden = true; hud.append(stars);

  // ----- chase HUD -----
  const chaseBox = node('div', 'catch-chase'); chaseBox.hidden = true; hud.append(chaseBox);
  const gapText = node('bdi', 'catch-gap'), timeBar = node('span', 'catch-time'), timeFill = node('i'); timeBar.append(timeFill);
  const chaseTop = node('div', 'catch-chase-top'); chaseTop.append(gapText, timeBar); chaseBox.append(chaseTop);
  const damageBox = node('div', 'catch-damage'), damageFill = node('span'); damageBox.setAttribute('role', 'meter'); damageBox.setAttribute('aria-label', t('catch.damage')); damageBox.append(node('small', '', t('catch.damage')), node('i')); damageBox.lastChild.append(damageFill); chaseBox.append(damageBox);
  const tankBar = node('div', 'catch-tank'), tankFill = node('span'); tankBar.append(tankFill); chaseBox.append(tankBar);
  const boostButton = node('button', 'catch-boost'); boostButton.type = 'button'; boostButton.setAttribute('aria-label', t('catch.boost')); boostButton.append(svg('boost', 34), node('span', '', t('catch.boost')));
  const brakeButton = node('button', 'catch-brake'); brakeButton.type = 'button'; brakeButton.setAttribute('aria-label', t('catch.brake')); brakeButton.append(svg('brake', 26), node('span', '', t('catch.brake')));
  chaseBox.append(boostButton, brakeButton);
  // tyre gun: a fire button, ammo pips and a reticle on the thief's car (replaced by catch-fire-hud.mjs when it is present)
  const fireButton = node('button', 'catch-fire'); fireButton.type = 'button'; fireButton.setAttribute('aria-label', t('catch.fireHint')); fireButton.append(svg('fire', 30), node('span', '', t('catch.fire'))); chaseBox.append(fireButton);
  const ammo = node('div', 'catch-ammo'); chaseBox.append(ammo); let ammoNodes = [];
  const reticle = node('div', 'catch-reticle'); reticle.hidden = true; chaseBox.append(reticle);
  const bend = node('div', 'catch-bend'); bend.hidden = true; const bendIcon = node('span'), bendText = node('bdi', '', t('catch.bend')); bend.append(bendIcon, bendText); chaseBox.append(bend);
  const count = node('div', 'catch-count'); count.hidden = true; hud.append(count);
  const steerHint = node('div', 'catch-drag-hint catch-steer-hint', t('catch.steerHint6')); chaseBox.append(steerHint);
  const steerRing = node('div', 'catch-steer-ring'); steerRing.hidden = true; const steerKnob = node('i'); steerRing.append(steerKnob); chaseBox.append(steerRing);

  function buildThrowHud() {
    pips.replaceChildren(); pipNodes = Array.from({length: totalThrows()}, () => { const p = node('i'); pips.append(p); return p; });
    toolBar.replaceChildren();
    toolButtons = engine.tools.map(tool => {
      const b = node('button', 'catch-tool'); b.type = 'button'; b.dataset.tool = tool.id; b.setAttribute('aria-label', t(tool.title) + ': ' + t(tool.hint));
      const example=kidNets&&kidNetExamples[tool.id];
      if(example)b.append(kidNetCone(example,doc),node('span','',t(tool.title)),node('span','catch-kid-net-range',example.text));
      else b.append(svg(tool.icon || tool.id, 26), node('span', '', t(tool.title)));
      b.addEventListener('click', () => {
        if(!selectTool(tool.id)||!example)return;
        try { if(localStorage.getItem('island.sound')!=='off')kidSpeak(example.voice); } catch { /* drawing remains */ }
      });
      toolBar.append(b); return b;
    });
  }
  function selectTool(id) {
    if (!engine?.setTool(id)) return false;
    audio?.cue('tool'); refreshTools(); return true;
  }
  function refreshTools() { for (const b of toolButtons) { const on = b.dataset.tool === engine.aim.tool; b.setAttribute('aria-pressed', String(on)); b.disabled = engine.state.phase !== 'aim'; } }
  function say(key, kind = '', vars) { if (quiet) { const sign = {good: '✓', perfect: '★', bad: '✕', warn: '⚠'}[kind]; if (!sign) return; popup.textContent = sign; popup.setAttribute('aria-label', t(key, vars)); } else popup.textContent = t(key, vars); popup.dataset.kind = kind; popup.classList.remove('show'); void popup.offsetWidth; popup.classList.add('show'); }
  function release() { if (mode !== 'throw' || engine.state.phase !== 'aim' || finished || helpOpen || !view) return; if (v7.assist) { try { assistRelease(engine, stage); } catch { /* the plain release still works */ } } engine.release(); audio?.cue('twang'); audio?.cue('swing'); hud.dataset.phase = 'throw'; }

  // ----- chase -----
  function setMode(next) { mode = next; hud.dataset.mode = next; chaseBox.hidden = next !== 'chase' && next !== 'bail'; const inThrow = next === 'throw'; for (const el of [top, readout, power, toolBar, throwButton, dragHint]) el.hidden = !inThrow; if (bowHud) { power.hidden = true; readout.hidden = true; } }
  function startChase() {
    setMode('chase'); view.enterChase(chase); count.hidden = false; count.textContent = '3'; audio?.cue('engine');
    // simple city (`?simpleCity=1`): the chase starts with its countdown; the practice is not marked seen and still opens on a regular run
    if (!seenHelp && stage === 1 && !ctx.simpleCity) { help.hidden = false; helpOpen = true; }
  }
  function stepChase(dt) {
    chase.step(dt); const events = chase.drainEvents();
    if (events.length) handleChase(events);
    if (mode === 'chase' && chase.state.phase === 'run' && performance.now() - sirenAt > 800) { sirenAt = performance.now(); audio?.cue('siren', {approach: clamp((chase.state.v - chase.state.crim.v) / 8, -1, 1), near: performance.now() < blockSirenUntil}); }
    audio?.engineState?.(chase.state.phase, chase.state.braking); // v8: the V6 idles through the countdown and lifts off the throttle on the brake
    audio?.engine?.(chase.state.v, chase.state.boosting);
  }
  function handleChase(events) {
    view?.handleChase(events); fireHud?.handle?.(events);
    for (const e of events) {
      if (e.type === 'count') { count.textContent = String(e.value); count.dataset.k = String(e.value); audio?.cue('count'); }
      else if (e.type === 'go') { count.textContent = quiet ? '▶' : t('catch.go'); audio?.cue('go'); setTimeout(() => { count.hidden = true; }, 700); }
      else if (e.type === 'crash') { audio?.cue(e.kind === 'barrier' ? 'barrier' : 'crash'); say(e.kind === 'cone' ? 'catch.pop.cone' : e.kind === 'parked' ? 'catch.pop.parked' : 'catch.pop.crash', 'bad'); }
      else if (e.type === 'crimCrash') { if (e.kind === 'barrier') audio?.cue('barrier', {far: true}); else audio?.cue('crimCrash'); say('catch.pop.crimCrash', 'good'); }
      else if (e.type === 'nearMiss') { audio?.cue('whoosh'); if (e.bonus) { audio?.cue('pickup'); const now = performance.now(); if (now - nearAt > 2500) { nearAt = now; say('catch.pop.nearBonus', 'good'); } } else if (!nearSaid) { nearSaid = true; say('catch.pop.nearMiss', 'good'); } }
      else if (e.type === 'nitro') { audio?.cue('nitroPickup'); if (e.count === 1) say('catch.pop.nitro', 'good'); }
      else if (e.type === 'crimOil') { audio?.cue('scrape'); say('catch.pop.crimOil', 'good'); }
      else if (e.type === 'block') { blockSirenUntil = performance.now() + 3500; if (!blockSaid) { blockSaid = true; say('catch.pop.block', 'warn'); } } // the pack's near siren while the police roadblock comes up
      else if (e.type === 'weapon') { audio?.cue('toolSwap'); if (!toolSaid[e.id]) { toolSaid[e.id] = true; say('catch.weapon.' + e.id + '.hint', 'warn'); } else if (chase8) say('catch.weapon.next8', '', {name: t('catch.weapon.' + e.id), aim: t('catch.aim.' + e.id)}); else say('catch.weapon.next', '', {name: t('catch.weapon.' + e.id)}); }
      else if (e.type === 'wshot') { if (!e.late) { if (!v8.burst) audio?.cue('shot'); else if (e.weapon === 'mark') audio?.cue('burst', {rounds: 4}); else if (e.weapon === 'emp') audio?.cue('charge'); else audio?.cue('launch'); } if (!e.hit) { if (e.late) say('catch.pop.spikesMiss', 'warn'); else say('catch.pop.toolMiss', 'warn'); } }
      else if (e.type === 'spikesOut') { if (v8.burst) audio?.cue('launch'); else audio?.cue('swing'); say('catch.pop.spikesOut', 'warn'); }
      else if (e.type === 'dry') { audio?.cue('dry'); const now = performance.now(); if (now - dryAt > 1500) { dryAt = now; say('catch.dry.' + e.reason, 'warn'); } } // v8: a tap that could not fire says why
      else if (e.type === 'spikes') { audio?.cue('spikes'); say('catch.pop.spikes', 'good'); bump(); }
      else if (e.type === 'netted') { audio?.cue('sticky'); say('catch.pop.net', 'good'); bump(); }
      else if (e.type === 'emp') { audio?.cue('zap'); say('catch.pop.emp', 'good'); bump(); }
      else if (e.type === 'marked') { audio?.cue('tracker'); say('catch.pop.mark', 'good'); bump(); }
      else if (e.type === 'closeTime') { audio?.cue('slowmo'); }
      else if (e.type === 'pad') { audio?.cue('pad'); }
      else if (e.type === 'oil') { audio?.cue('scrape'); say('catch.pop.oil', 'warn'); }
      else if (e.type === 'scrape') { audio?.cue('scrape'); if (!scrapeSaid) { scrapeSaid = true; say('catch.pop.kerb', 'warn'); } }
      else if (e.type === 'turn') { audio?.cue('turn'); bend.hidden = false; bendIcon.replaceChildren(svg(e.dir > 0 ? 'turnL' : 'turnR', 26)); bendText.textContent = t(e.dir > 0 ? 'catch.pop.turnLeft' : 'catch.pop.turnRight'); }
      else if (e.type === 'ram') { audio?.cue('ram'); }
      else if (e.type === 'crimBoost') { audio?.cue('nitro'); say('catch.pop.crimBoost', 'warn'); }
      else if (e.type === 'shot') { if (v8.burst) { audio?.cue('shot'); if (e.hit) audio?.cue('shotHit', {delay: .12}); } else audio?.cue(e.hit ? 'shotHit' : 'shot'); if (!e.hit) say('catch.pop.shotMiss', 'warn'); }
      else if (e.type === 'flat') { audio?.cue('flat'); say('catch.pop.flat', 'good'); bump(); }
      else if (e.type === 'stopped') { audio?.cue('skid'); say(chase.v7?.weapons ? 'catch.pop.down' : 'catch.pop.stopped', 'good'); }
      else if (e.type === 'noAmmo') { say(chase.v7?.weapons ? 'catch.pop.toolEmpty' : 'catch.pop.noAmmo', 'warn'); }
      else if (e.type === 'end') endChase();
    }
  }
  function endChase() {
    if (mode !== 'chase') return;
    const res = chase.result(); mode = 'bail'; chase.setBoost(false); chase.setSteer(0); keys.clear(); boostHeld = brakeHeld = false; steerDrag = null; steerRing.hidden = true; reticle.hidden = true; bend.hidden = true; count.hidden = true;
    audio?.engineStop?.();
    const key = res.byWeapons ? 'catch.chase.down' : res.byTyres ? 'catch.chase.stopped' : res.caught ? 'catch.chase.caught' : res.closeness >= .66 ? 'catch.chase.close' : res.closeness >= .33 ? 'catch.chase.mid' : 'catch.chase.far';
    say(key, res.caught || res.closeness >= .66 ? 'good' : res.closeness >= .33 ? 'warn' : 'bad', {gap: Math.round(res.gap), throws: (balance.levels[stage - 1].throws || balance.throws) + (res.mods.extraThrows || 0)});
    audio?.cue('brake');
    bailTimer = setTimeout(async () => {
      if (disposed) return;
      engine = makeThrow(res.mods); frame6 = res.frame;
      await view.bindThrow(engine, res.frame);
      if (disposed) return;
      await installBow();
      buildThrowHud(); setMode('throw'); refreshHud();
      audio?.cue('swing'); ctx.onChaseDone?.(res);
    }, 2000);
  }
  /** The archery HUD of catch-bow-hud.mjs when it exists; otherwise the v5 drag aim stays usable. */
  async function installBow() {
    try {
      const m = await import('./catch-bow-hud.mjs?v=island-v2-20261107-40');
      bowHud = m.installBowHud({hud, stageEl, doc, t, engine: () => engine, balance, onRelease: release, audio, stage: () => view?.bow, project: (x, y, z) => view.project(x, y, z), level: stage, assist: v7.assist ? {} : null});
      bowHud.show?.(true);
    } catch { bowHud = null; }
  }

  function handle(events) {
    view?.handle(events, {}); bowHud?.handle?.(events);
    for (const e of events) {
      if (e.type === 'launch') audio?.cue('whoosh');
      else if (e.type === 'catch') { audio?.cue(e.perfect ? 'perfect' : 'catch'); say(e.perfect ? 'catch.pop.perfect' : 'catch.pop.catch', e.perfect ? 'perfect' : 'good'); slow = .9; }
      else if (e.type === 'bossHit') { audio?.cue('bossHit'); say('catch.pop.hit', 'good', {hp: e.hp}); slow = .6; }
      else if (e.type === 'crew') { audio?.cue('siren', {crew: true}); say('catch.pop.crew', 'warn', {left: engine.state.crewLeft + 1}); }
      else if (e.type === 'blocked') { audio?.cue('thud'); say('catch.pop.blocked', 'bad'); }
      else if (e.type === 'miss') { if (e.near) { audio?.cue('near'); say('catch.pop.near', 'warn'); slow = .5; } else { audio?.cue('miss'); say('catch.pop.miss', 'bad'); } }
      else if (e.type === 'hidden') { audio?.cue('miss'); say('catch.pop.hidden', 'bad'); }
      else if (e.type === 'flee') { if (!e.boss) say('catch.pop.flee', 'warn'); }
      else if (e.type === 'escape') { audio?.cue('engine', {rev: true}); say('catch.pop.escape', 'bad'); }
      else if (e.type === 'turn') { hud.dataset.phase = 'aim'; }
      else if (e.type === 'done') finish();
    }
  }
  function stepThrow(dt) {
    engine.step(dt); const events = engine.drainEvents();
    if (ctx.canvas) handle(events); else if (events.some(e => e.type === 'done')) finish();
  }
  function showStars(count) {
    stars.replaceChildren(); stars.hidden = false;
    for (let i = 0; i < 3; i++) { const s = node('span', i < count ? 'on' : 'off'); s.style.animationDelay = (i * .22) + 's'; s.append(svg('star', 54)); stars.append(s); }
    stars.setAttribute('role', 'img'); stars.setAttribute('aria-label', t('catch.stars', {count})); audio?.cue('stars');
  }
  function finish() {
    if (finished) return; finished = true;
    const sum = engine.summary();
    let score = sum.score;
    if (sum.outcome === 'win' && city.prison) score = Math.min(balance.maximumScore, Math.round(score * (1 + city.prison)));
    const report = () => {
      if (disposed) return;
      if (ctx.adaptive && sum.throws > 0) ctx.adaptive.margin(sum.catches / sum.throws);
      const settled = ctx.finish({outcome: sum.outcome, score, performance: sum.performance, catchCriminal: {perfect: sum.perfect, throws: sum.throws, tools: sum.tools, v2: true, v6: true, catches: sum.catches, crew: sum.crew, boss: sum.boss, closeness: chase ? chase.result().closeness : null, byTyres: chase ? chase.result().byTyres : null}});
      if (settled && settled.ok === false && !disposed) { ctx.onError?.(settled.reason); ctx.cancel(); }
    };
    if (ctx.canvas && sum.outcome === 'win') { showStars(1 + (sum.performance >= .45) + (sum.performance >= .8)); finishTimer = setTimeout(report, 1500); } else report();
  }

  // ----- input -----
  let drag = null, steerDrag = null, boostHeld = false, brakeHeld = false, frameCount = 0;
  const placeRing = (el, e, r) => { el.hidden = false; el.style.left = (e.clientX - r.left) + 'px'; el.style.top = (e.clientY - r.top) + 'px'; };
  stageEl.addEventListener('pointerdown', e => {
    if (paused || helpOpen || finished) return;
    if (e.target.closest('button,.catch-tools,.catch-help')) return;
    const r = stageEl.getBoundingClientRect();
    if (mode === 'chase') {
      if (e.clientX - r.left > r.width * .62) return;
      steerDrag = {id: e.pointerId, x: e.clientX, y: e.clientY}; stageEl.setPointerCapture?.(e.pointerId); steerHint.hidden = true;
      placeRing(steerRing, e, r); steerKnob.style.transform = 'translate(0,0)'; return;
    }
    if (mode !== 'throw' || engine.state.phase !== 'aim' || bowHud) return;
    drag = {id: e.pointerId, x: e.clientX, y: e.clientY, angle: engine.aim.angle, power: engine.aim.power, yaw: engine.aim.yaw || 0};
    stageEl.setPointerCapture?.(e.pointerId);
    placeRing(ring, e, r); ringLine.style.width = '0px'; dragHint.hidden = true;
  }, {signal: abort.signal});
  stageEl.addEventListener('pointermove', e => {
    if (steerDrag && e.pointerId === steerDrag.id) { const dx = e.clientX - steerDrag.x; chase.setSteer(clamp(dx / 60, -1, 1)); steerKnob.style.transform = `translate(${clamp(dx, -26, 26)}px,0)`; return; }
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.to = {angle: drag.angle + dy * P.anglePerPx, yaw: drag.yaw + dx * (P.yawPerPx || .1)};
    const len = Math.hypot(dx, dy), ang = Math.atan2(dy, dx); ringLine.style.width = len + 'px'; ringLine.style.transform = `rotate(${ang}rad)`;
  }, {signal: abort.signal});
  const endDrag = e => {
    if (steerDrag && e.pointerId === steerDrag.id) { steerDrag = null; chase?.setSteer(0); steerRing.hidden = true; }
    if (drag && e.pointerId === drag.id) { if (drag.to) engine?.setAim(drag.to); drag = null; ring.hidden = true; }
  };
  stageEl.addEventListener('pointerup', endDrag, {signal: abort.signal}); stageEl.addEventListener('pointercancel', endDrag, {signal: abort.signal});
  throwButton.addEventListener('click', release, {signal: abort.signal});
  const hold = (button, set) => {
    button.addEventListener('pointerdown', e => { e.preventDefault(); set(true); try { button.setPointerCapture?.(e.pointerId); } catch { /* a synthetic event has no active pointer */ } }, {signal: abort.signal});
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(type, () => set(false), {signal: abort.signal});
  };
  hold(boostButton, v => { boostHeld = v; }); hold(brakeButton, v => { brakeHeld = v; });
  const fireNow = () => { if (mode !== 'chase' || paused || helpOpen) return; chase.fire(); };
  const cycleNow = () => { if (mode !== 'chase' || paused || helpOpen) return; chase.cycle?.(); };
  const bump = () => { damageBox.classList.remove('bump'); void damageBox.offsetWidth; damageBox.classList.add('bump'); };
  fireButton.addEventListener('pointerdown', e => { e.preventDefault(); fireNow(); }, {signal: abort.signal});
  fireButton.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); fireNow(); } }, {signal: abort.signal});
  const keys = new Set();
  doc.addEventListener('keydown', e => {
    if (disposed || paused || helpOpen) return;
    if (mode === 'chase') {
      if (e.key === ' ' || e.key === 'Enter') { boostHeld = true; e.preventDefault(); }
      else if (e.key === 'Shift' || e.key === 'b' || e.key === 'B') brakeHeld = true;
      else if (e.key === 'f' || e.key === 'F' || e.key === 'x' || e.key === 'X') fireNow();
      else if (e.key === 'q' || e.key === 'Q' || e.key === 'c' || e.key === 'C') cycleNow();
      else if (['ArrowLeft', 'ArrowRight', 'a', 'A', 'd', 'D'].includes(e.key)) { keys.add(e.key); e.preventDefault(); }
      return;
    }
    if (e.key === ' ' || e.key === 'Enter') { if (e.target?.tagName !== 'BUTTON' || e.target === throwButton) { e.preventDefault(); release(); } return; }
    if (['1', '2', '3'].includes(e.key)) { const tool = engine?.tools[Number(e.key) - 1]; if (tool) selectTool(tool.id); return; }
    if (e.key.startsWith('Arrow')) { keys.add(e.key); e.preventDefault(); }
  }, {signal: abort.signal});
  doc.addEventListener('keyup', e => { keys.delete(e.key); if (e.key === ' ' || e.key === 'Enter') boostHeld = false; if (e.key === 'Shift' || e.key === 'b' || e.key === 'B') brakeHeld = false; }, {signal: abort.signal});
  canvas.addEventListener('webglcontextlost', e => { if (disposed) return; e.preventDefault(); error = 'webgl-context-lost'; fail(t('catch.contextLost')); }, {signal: abort.signal});

  function fail(message) {
    loading.hidden = false; loading.textContent = message; ctx.warning && (ctx.warning.hidden = false, ctx.warning.textContent = message);
    if (!loading.querySelector('button')) { const back = node('button', 'catch-help-ok', t('rescue.back')); back.type = 'button'; back.onclick = () => ctx.cancel(); loading.append(back); }
  }

  // ----- HUD refresh -----
  function refreshChaseHud() {
    const st = chase.state, spec = chase.spec, g = chase.gun.state;
    gapText.textContent = quiet ? Math.max(0, Math.round(st.gap)) + ' מ׳' : t('catch.gap', {gap: Math.max(0, Math.round(st.gap))});
    damageFill.style.width = Math.round(st.damage * 100) + '%'; damageBox.dataset.hot = String(st.damage > .6);
    timeFill.style.width = clamp(100 - st.t / spec.seconds * 100, 0, 100) + '%'; tankFill.style.height = Math.round(st.tank / Math.max(1, st.tank > 1 ? st.tank : 1) * 100) + '%';
    boostButton.dataset.ready = String(st.tank > .12); tankBar.dataset.low = String(st.tank < .2);
    steerHint.hidden = !(st.phase === 'run' && st.t < 4 && !steerDrag);
    if (!fireHud) {
      fireButton.dataset.locked = String(g.locked); fireButton.dataset.reload = String(g.reload > 0); fireButton.hidden = st.phase !== 'run';
      if (ammoNodes.length !== g.ammoMax) { ammo.replaceChildren(); ammoNodes = Array.from({length: g.ammoMax}, () => { const i = node('i'); ammo.append(i); return i; }); }
      ammoNodes.forEach((n, i) => { n.dataset.used = String(i >= g.ammo); }); ammo.hidden = st.phase !== 'run';
      if (g.locked && view && st.phase === 'run') { const w = view.crimWorld(), p = view.project(w.x, .6, w.z); reticle.hidden = !p.visible; reticle.style.left = p.x + 'px'; reticle.style.top = p.y + 'px'; reticle.dataset.q = g.hitChance > .6 ? 'green' : g.hitChance > .3 ? 'yellow' : 'grey'; }
      else reticle.hidden = true;
    }
    if (!bend.hidden && (!st.bendAhead || st.phase !== 'run')) bend.hidden = true;
    fireHud?.refresh?.();
  }
  function refreshHud() {
    if (mode === 'chase' || mode === 'bail') { refreshChaseHud(); return; }
    if (!engine) return;
    const s = engine.state, w = engine.wind, a = engine.aim;
    const dir = w >= 0 ? 1 : -1;
    hudNodes.windArrow.style.transform = `scaleX(${dir})`; hudNodes.wind.dataset.calm = String(Math.abs(w) < .05);
    hudNodes.windText.textContent = quiet ? Math.abs(w).toFixed(1) : Math.abs(w) < .05 ? t('catch.windNone') : `${t('catch.wind')} ${Math.abs(w).toFixed(1)}`;
    hudNodes.wind.setAttribute('aria-label', Math.abs(w) < .05 ? t('catch.windNone') : t(dir > 0 ? 'catch.windRight' : 'catch.windLeft') + ' ' + Math.abs(w).toFixed(1));
    pipNodes.forEach((p, i) => { p.dataset.state = i < s.throwsLeft ? 'ready' : 'used'; });
    pips.setAttribute('aria-label', t('catch.throws', {count: s.throwsLeft}));
    const crew = engine.level.crew || 1, need = engine.hitsNeeded || 1;
    crewChip.hidden = !(crew > 1 || need > 1);
    crewChip.textContent = (quiet ? [need > 1 ? `${need - s.bossHp}/${need}` : '', crew > 1 ? `${s.caught.length}/${crew}` : ''] : [need > 1 ? t('catch.hits', {hit: need - s.bossHp, need}) : '', crew > 1 ? t('catch.crew', {caught: s.caught.length, total: crew}) : '']).filter(Boolean).join(' · ');
    angleText.textContent = quiet ? `${Math.round(a.yaw || 0)}° · ${Math.round(a.angle)}°` : t('catch.yaw', {value: Math.round(a.yaw || 0)}) + ' · ' + t('catch.angle', {value: Math.round(a.angle)}); powerText.textContent = quiet ? Math.round(a.power * 100) + '%' : t('catch.power', {value: Math.round(a.power * 100)});
    powerFill.style.height = Math.round(a.power * 100) + '%';
    hud.dataset.phase = s.phase; throwButton.disabled = s.phase !== 'aim' || finished || !view; refreshTools();
    dragHint.hidden = Boolean(bowHud) || !(s.phase === 'aim' && s.thrown === 0 && !drag && !(crew > 1 && s.crimIndex > 0));
    bowHud?.refresh?.();
  }

  // ----- loop -----
  const STEP = 1 / 60;
  function frame(now) {
    raf = requestAnimationFrame(frame); frameCount++;
    if (disposed) return;
    if (!last) last = now;
    let dt = Math.min(.05, (now - last) / 1000); last = now;
    if (paused || !view || helpOpen) { if (view && !paused) view.update(0, {}); return; }
    if (mode === 'chase' || mode === 'bail') {
      let steer = ((keys.has('ArrowLeft') || keys.has('a') || keys.has('A') ? -1 : 0) + (keys.has('ArrowRight') || keys.has('d') || keys.has('D') ? 1 : 0));
      if (steer && !steerDrag) chase.setSteer(steer); else if (!steerDrag) chase.setSteer(0);
      chase.setBoost(boostHeld && mode === 'chase'); chase.setBrake(brakeHeld && mode === 'chase');
      acc += dt; while (acc >= STEP) { acc -= STEP; if (mode === 'chase' || chase.state.phase !== 'end') stepChase(STEP); else chase.drainEvents(); }
      view.update(dt, {}); refreshHud(); return;
    }
    if (!engine) return;
    const fn = engine.flightNow(); let scale = 1;
    if (fn && fn.share > .45 && fn.dist < 4.5) scale = .3 + .7 * clamp((fn.dist - 1.2) / 3.3, 0, 1);
    if (slow > 0) { slow -= dt; scale = Math.min(scale, .45); }
    dt *= scale;
    if (!bowHud) {
      const keyAngle = ((keys.has('ArrowUp') ? -1 : 0) + (keys.has('ArrowDown') ? 1 : 0)) * P.keyAngle * dt * 60, keyPower = ((keys.has('ArrowLeft') ? 1 : 0) + (keys.has('ArrowRight') ? -1 : 0)) * P.keyPower * dt * 60;
      if (engine.state.phase === 'aim' && (keyAngle || keyPower)) engine.setAim({angle: engine.aim.angle - keyAngle, yaw: engine.aim.yaw - keyPower * 20});
      if (drag?.to && engine.state.phase === 'aim') { const k = 1 - Math.exp(-dt * 26); engine.setAim({angle: engine.aim.angle + (drag.to.angle - engine.aim.angle) * k, yaw: engine.aim.yaw + (drag.to.yaw - engine.aim.yaw) * k}); }
    } else bowHud.tick?.(dt);
    acc += dt;
    while (acc >= STEP) { acc -= STEP; stepThrow(STEP); }
    view.update(dt, {});
    refreshHud();
  }

  import('./catch-view6.mjs?v=island-v2-20261107-40').then(async ({createCatchView6}) => {
    const quality = params.get('quality') === 'low' || ctx.lite ? 'low' : 'high';
    view = await createCatchView6({canvas, balance, stage, chase, quality, assets7, burst8: v8.burst, maxDpr: balance.render.maxDpr, lowDpr: balance.render.lowDpr, signal: abort.signal, onProgress: p => { loading.dataset.progress = String(Math.round(p * 100)); }});
    if (disposed) { view.dispose(); view = null; return; }
    try {
      if (chase.v7?.weapons) { const m = await import('./catch-arsenal-hud.mjs?v=island-v2-20261107-40'); fireHud = m.installArsenalHud({hud: chaseBox, stageEl, t, chase: () => chase, project: (x, y, z) => view.project(x, y, z), onFire: fireNow, onCycle: cycleNow, active: () => chase.state.phase === 'run', fix8: Boolean(chase8)}); }
      else { const m = await import('./catch-fire-hud.mjs?v=island-v2-20261107-40'); fireHud = m.installFireHud({hud: chaseBox, stageEl, t, gun: () => chase.gun, project: (x, y, z) => view.project(x, y, z), crimWorld: () => view.crimWorld(), onFire: fireNow, active: () => chase.state.phase === 'run'}); }
      fireButton.hidden = true; ammo.hidden = true; reticle.hidden = true;
    } catch { fireHud = null; }
    loading.hidden = true;
    startChase();
    ctx.onReady?.();
  }).catch(err => { if (disposed) return; error = String(err?.message || err); fail(t('catch.loadError')); ctx.onError?.('catch.loadError'); });
  setMode('loading');
  raf = requestAnimationFrame(frame);
  return session;
}
