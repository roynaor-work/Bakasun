/** Home and away kits v2 (Codex, design/kits-v2-home-away; wired v25.13). Every club has a home and an away kit (one light, one dark);
 * the host wears its home kit and the visitor takes its home, away or a neutral third kit, the first one that passes the contrast check
 * (resolve-kits.mjs: luminance 3:1, delta E 35 and hue 30 in normal vision, protanopia and deuteranopia). Soccer keepers get their own colours.
 *
 * Off unless `?kitsV2=1`. Off = this module only answers "off" (its catalog is loaded lazily by nothing else), and the games keep their path.
 * Precedence (design/kits-v2-home-away/INTEGRATION.md): kitsV2 over kitsV1; when v2 cannot resolve a match, the whole pair falls back to the
 * kitsV1 route if `?kitsV1=1`, otherwise to the base colours. The route is decided once per match, before the team materials are made.
 * Runtime copies of the design modules: minigames/kits-v2/ (colors, teams, resolve-kits). */
import {resolveKits} from './kits-v2/resolve-kits.mjs?v=island-v2-20261107-40';
import {TEAMS as CATALOG} from './kits-v2/teams.mjs?v=island-v2-20261107-40';

const params = search => new URLSearchParams(search || '');
/** `?kitsV2=1` only (`?kitsV2=0` or no value: off). */
export function kitsV2Enabled(search = globalThis.location?.search || '') { return params(search).get('kitsV2') === '1'; }

const IDS = CATALOG.map(team => team.id);
/** Basketball league ids (hoops-league.mjs TEAMS) to catalog clubs, fixed so a club keeps its colours across matches and sessions. */
export const HOOPS_TO_CATALOG = Object.freeze({waves: 'squall', eagles: 'coral', storm: 'amethyst', lions: 'ember', bolts: 'saffron', reef: 'lagoon', wolves: 'cypress', stars: 'obsidian'});
/** The island's own soccer team (state.team) always plays as this club: light blue at home, dark blue away. */
export const SOCCER_USER_CLUB = 'squall';

function hash(text) { let h = 2166136261; for (const ch of String(text)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
/** A stable catalog id for any game team key: a catalog id stays itself, a known hoops id uses the table, anything else hashes into the catalog. */
export function catalogIdFor(key, avoid = null) {
  const id = typeof key === 'string' ? key : key?.id ?? key?.nameId ?? '';
  let pick = IDS.includes(id) ? id : HOOPS_TO_CATALOG[id] ?? IDS[hash(id) % IDS.length];
  if (pick === avoid) pick = IDS[(IDS.indexOf(pick) + 1 + hash(id) % (IDS.length - 1)) % IDS.length];
  return pick;
}

/** Map a match to kits. `teams` = [user, opponent] game team keys (index 0 = the side the child controls); `hostIndex` = which of them hosts.
 * Returns {kits: [userKit, opponentKit], keepers: [userKeeper, opponentKeeper] | null, clubs, awayChoice} in the game's own index order, or null when
 * the match cannot be resolved (then the caller falls back for the whole pair). `resolve` is replaceable for tests (simulated failure). */
export function matchKits(sport, teams, {hostIndex = 0, resolve = resolveKits} = {}) {
  try {
    const kind = sport === 'hoops' ? 'basketball' : sport;
    const user = sport === 'soccer' ? SOCCER_USER_CLUB : catalogIdFor(teams[0]);
    const opponent = catalogIdFor(teams[1], user);
    const clubs = [user, opponent], host = hostIndex === 1 ? 1 : 0, visitor = 1 - host;
    const out = resolve(clubs[host], clubs[visitor], kind);
    if (!out?.home || !out?.away) return null;
    const kits = [], keepers = kind === 'soccer' ? [] : null;
    kits[host] = out.home; kits[visitor] = out.away;
    if (keepers) { if (!out.keepers) return null; keepers[host] = out.keepers.home; keepers[visitor] = out.keepers.away; }
    return {kits, keepers, clubs, awayChoice: out.awayChoice, host};
  } catch { return null; }
}

/** One route for the whole match: 'v2' (kitsV2 on and the match resolves), 'v1' (`?kitsV1=1`, also the fallback of a failed v2), 'base'. */
export function kitsRoute(search = globalThis.location?.search || '', {v1 = params(search).get('kitsV1') === '1', probe = () => matchKits('soccer', ['islandTeam', 'minigame.soccer.opponent.0'])} = {}) {
  if (kitsV2Enabled(search) && probe()) return 'v2';
  return v1 ? 'v1' : 'base';
}

/** The athlete kit (athlete-body.mjs athleteKitFor `selected`) of a v2 outfit. The v3 body paints the shirt number and the keeper's gloves in the
 * trim region, so `secondary` carries the outfit's number colour (the other shirt tone); the shorts trim and the socks trim take the outfit's trim. */
export function athleteKitV2(kit, style = 'soccer') {
  return {style, primary: kit.shirt, secondary: kit.numberColor, shorts: kit.shorts, shortsTrim: kit.trim, socks: kit.socks ?? kit.shorts, socksTrim: kit.trim, ...(style === 'basketball' ? {boots: '#f6f6f3', bootAccent: kit.numberColor} : {})};
}
/** The game's [shirt, second] colour pair (rings, crowd, fallback bodies). */
export const kitColorsV2 = kit => [kit.shirt, kit.numberColor];
