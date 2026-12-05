// Original palettes. Both sports use the same team identity and jersey number.
// Rows give ID, Hebrew name, number, light shirt/shorts, then dark shirt/shorts.
const palettes = [
  ['saffron',     'זעפרן',     4, '#F5CE4D', '#EFB83B', '#573508', '#432C17'],
  ['cypress',     'ברושי הרכס', 7, '#CDE887', '#B8D975', '#173B27', '#142F24'],
  ['ember',       'גחלי הערב',  9, '#FFBA72', '#FFA957', '#713018', '#572914'],
  ['amethyst',    'אבני סגול', 11, '#DAD0FF', '#C8BAF0', '#392361', '#301C51'],
  ['lagoon',      'לגונת הטורקיז', 12, '#94F0D8', '#79DDC9', '#084D50', '#063D43'],
  ['pomegranate', 'גרגרי רימון', 14, '#FFD5DE', '#F6BBCD', '#651E39', '#50172E'],
  ['limestone',   'מצוקי גיר', 16, '#F5EDD6', '#E8DEBF', '#3D3A35', '#2C2B29'],
  ['squall',      'רוחות הים', 19, '#B3E4FF', '#95CDEB', '#122D65', '#16244C'],
  ['myrtle',      'חורשת הדס', 21, '#ADF0B3', '#92DC9A', '#0D402B', '#072E28'],
  ['coral',       'שונית אלמוג', 23, '#FFB9AD', '#F5A79C', '#6B2A30', '#512630'],
  ['iris',        'אירוס הגבעה', 26, '#DBBCED', '#CBA5E0', '#412050', '#321E3D'],
  ['dune',        'גלי החול', 31, '#FBD5A6', '#EFC392', '#684322', '#4D351F'],
  ['fig',         'עלי התאנה', 34, '#F6BADA', '#E9A7C8', '#572047', '#441536'],
  ['glacier',     'ערפל הקרח', 37, '#D9F7FE', '#BDE5EE', '#123C5E', '#0B2B49'],
  ['copper',      'נחושת המדבר', 42, '#FFD1AD', '#F3BA8E', '#763A26', '#5B2B1E'],
  ['obsidian',    'אבני לילה', 51, '#FAFAF5', '#E5E9EB', '#22242B', '#11141A'],
];

const soccerDarkHome = new Set([
  'cypress', 'amethyst', 'pomegranate', 'myrtle', 'iris', 'fig', 'copper', 'obsidian',
]);
const basketballDarkHome = new Set(['myrtle', 'obsidian']);

function withSport([id, , , light, lightShorts, dark, darkShorts], sport) {
  const lightKit = Object.freeze({
    shirt: light, trim: lightShorts, shorts: lightShorts,
    socks: sport === 'soccer' ? lightShorts : null,
    light, dark, tone: 'light', numberColor: dark,
  });
  const darkKit = Object.freeze({
    shirt: dark, trim: darkShorts, shorts: darkShorts,
    socks: sport === 'soccer' ? darkShorts : null,
    light, dark, tone: 'dark', numberColor: light,
  });
  const darkHome = sport === 'soccer' ? soccerDarkHome : basketballDarkHome;
  return Object.freeze(darkHome.has(id)
    ? { home: darkKit, away: lightKit }
    : { home: lightKit, away: darkKit });
}

/**
 * The same club ID and number identify a team in both sports. Each kit's `light`
 * and `dark` give its two shirt colors. `tone` selects the shirt's dominant one.
 * `trim` is the shirt stripe, in the shorts color. `numberColor` uses the other
 * shirt color to preserve the team's two-tone design at a readable contrast.
 * Basketball kits use null for `socks` so the host renderer keeps its own socks.
 */
export const TEAMS = Object.freeze(palettes.map((row) => {
  const [id, name, number] = row;
  return Object.freeze({ id, name, number, soccer: withSport(row, 'soccer'),
    basketball: withSport(row, 'basketball') });
}));

export const TEAM_BY_ID = Object.freeze(Object.fromEntries(TEAMS.map((team) => [team.id, team])));
