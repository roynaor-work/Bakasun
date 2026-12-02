const levels = ['low', 'mid', 'high'];

export const qualityLevels = Object.freeze(levels);
export const qualityNumbers = Object.freeze({low: 1, mid: 2, high: 3});

export function readRenderQuality(search) {
  const query = new URLSearchParams(search);
  if (query.get('renderQ') !== '1') return {enabled: false, level: null};
  const level = query.get('renderQLevel');
  return {enabled: true, level: levels.includes(level) ? level : null};
}

const games = {
  tennis:       {scale: [.72, .91, .95], shadow: [0, 256, 384], key: .95, fill: 1.12, line: '#fff5dd', widths: [0, 1.55, 2.05]},
  islandRacing: {scale: [.70, .88, .96], shadow: [0, 256, 512], key: .95, fill: 1.12, line: '#fff5dd', widths: [0, 1.55, 2.05]},
  alpineRush:   {scale: [.70, .86, 1.00], shadow: [0, 256, 512], key: .94, fill: 1.09, line: '#151f35'},
  navalDuel:    {scale: [.72, .87, .96], shadow: [null, null, null], key: .96, fill: 1.12, line: '#142638'},
  fireRescue:   {scale: [.70, .87, 1.00], shadow: [0, 256, 512], key: .93, fill: 1.10, line: '#141b2c'},
  catchCriminal:{scale: [.72, .87, .96], shadow: [null, null, null], key: .96, fill: 1.11, line: '#f5f7ff'},
  boarDefense:  {scale: [.68, .84, .96], shadow: [256, 512, 768], key: .95, fill: 1.06, line: '#f8efdc'},
  alienDefense: {scale: [.70, .87, .92], shadow: [null, null, null], key: .94, fill: 1.13, line: '#f2faff'},
};

export const gameProfiles = Object.freeze(Object.fromEntries(Object.entries(games).map(([id, spec]) => [
  id, Object.freeze(Object.fromEntries(levels.map((level, i) => [level, Object.freeze({
    scale: spec.scale[i], shadowSize: spec.shadow[i], aa: 'native',
    keyGain: spec.key, fillGain: spec.fill, edgeColor: spec.line,
    edgeWidth: (spec.widths || [0, 1.2, 1.65])[i],
  })]))),
])));
