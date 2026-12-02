// Reference evaluator for the design handoff. No connection to the island UI or storage.
const own = (value, key) => value && Object.hasOwn(value, key) ? value[key] : undefined;
const at = (value, path) => path.reduce(own, value);
const array = value => Array.isArray(value) ? value : [];
const validStars = value => Number.isInteger(value) && value >= 1 && value <= 3 ? value : 0;

function passes(rule, save, page, earlyStars) {
  if (rule.any) return rule.any.some(child => passes(child, save, page, earlyStars));
  const value = at(save, rule.path);
  switch (rule.op) {
    case 'atLeast':
      return Number.isSafeInteger(value) && value >= rule.minimum;
    case 'contains':
      return array(value).includes(rule.value);
    case 'uniqueCount':
      return new Set(array(value).filter(id => rule.values.includes(id))).size >= rule.minimum;
    case 'raceCount':
      return array(value).filter(row => Number.isInteger(row?.place) &&
        row.place >= 1 && row.place <= rule.maximumPlace).length >= rule.minimum;
    case 'stageCount': {
      const primary = array(value);
      const early = own(earlyStars, page.game);
      let count = 0;
      for (let stage = 1; stage <= page.stageCount; stage += 1) {
        const best = Math.max(validStars(primary[stage - 1]), validStars(own(early, stage)));
        if (best >= rule.minimumStars) count += 1;
      }
      return count >= rule.minimum;
    }
    default:
      throw new Error(`Unknown achievement operator: ${rule.op}`);
  }
}

// save is the value after the existing main-save loader and migration.
// earlyStars is the optional, already shipped readOpenStars(storage) result.
export function eligibleIds(manifest, save, earlyStars = {}) {
  if (!save || typeof save !== 'object' || Array.isArray(save)) return [];
  const pages = new Map(manifest.pages.map(page => [page.id, page]));
  return manifest.stickers.filter(sticker => passes(sticker.condition, save, pages.get(sticker.page), earlyStars))
    .map(sticker => sticker.id);
}
