import {qualityLevels, qualityNumbers} from './profiles.mjs';

export function createQualityMenu(document, {level = 'low', onChange}) {
  const group = document.createElement('div');
  group.className = 'rqg-quality';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', 'איכות תצוגה');
  const buttons = new Map();
  for (const id of qualityLevels) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = String(qualityNumbers[id]);
    button.addEventListener('click', () => {
      if (level !== id && onChange(id) !== false) select(id);
    });
    buttons.set(id, button);
    group.append(button);
  }
  function select(next) {
    if (!buttons.has(next)) throw new RangeError(next);
    level = next;
    for (const [id, button] of buttons) button.setAttribute('aria-pressed', String(level === id));
  }
  select(level);
  return {element: group, select};
}
