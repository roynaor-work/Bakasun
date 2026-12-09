import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const dir = process.argv[2] ?? path.join(import.meta.dirname, '..', 'verification');
const files = (await readdir(dir)).filter(file => file.endsWith('_before.json')).sort();
const rows = [['צילום','רוחב','גובה','מסך','מילים בעברית','גופן עברית מינימלי','גופן עברית מקסימלי','הקשות במסלול','גלילות','הקשות אבחון','יעדים פעילים שנדגמו','יעדים קטנים','יעדים פעילים','גופנים בעברית','הוראה חזותית','הוראה בקול']];
const targets = [['צילום','פעולה','תווית','תג','הוצג ברוחב','הוצג בגובה','מלבן ברוחב','מלבן בגובה','נגיש בנקודת דגימה','מושבת']];
const texts = [['צילום','טקסט','מילים בעברית','מילים חתוכות','גופן בפיקסלים','מחלקה','מקור']];
const dim = values => values.map(value => Math.round(value * 100) / 100).join('×');
const label = item => item.action || item.label || item.id || item.className || item.tag;
const short = (list, max) => list.slice(0, max).join(' · ');
function guidance(file) {
  if (file.includes('-demo_')) return ['הדגמת מחווה מונפשת', 'אין קריינות בהדגמה'];
  if (file.includes('-rotate')) return ['איור מכשיר מסתובב', 'אין קריינות'];
  if (file.includes('-help')) {
    const visual = file.includes('alpineRush') ? 'איור פתיחה סטטי וכפתור הדגמה' : 'הדגמת מחווה מאוירת';
    const sound = file.includes('-audio') ? 'נבדק, אין קול עברי זמין' : 'כפתור הקראה, נדרש קול עברי מקומי';
    return [visual, sound];
  }
  if (file.includes('-first-play')) return ['סמלי פעולות ומשוב משחק', 'אין הוראת כניסה מוקראת שנצפתה'];
  if (file.includes('-theme_')) return ['תצוגת המסלול, הוראות כתובות', 'אין קריינות שנצפתה'];
  if (file.includes('-loading_')) return ['איור משחק וחיווי טעינה', 'אין קריינות שנצפתה'];
  if (file.includes('-stages')) {
    return [file.includes('streetSlam') ? 'כרטיס משחק, סמל וסימון קבוצה' : 'מספרים וכוכבים, בחירה עם תוויות', 'אין קריינות שנצפתה'];
  }
  if (file.includes('-library')) return ['תמונות וסמלי משחקים', 'אין קריינות שנצפתה'];
  if (file.includes('-home')) return ['איור משחק, סמל הפעלה על הכפתור', 'אין קריינות שנצפתה'];
  if (file.includes('-avatar_')) return ['תצוגה מקדימה של הדמות', 'אין קריינות שנצפתה'];
  if (file.includes('-city_')) return ['סמלי ניווט', 'אין קריינות שנצפתה'];
  return ['מחוון טעינה', 'אין קריינות שנצפתה'];
}

const csv = rows => rows.map(row => row.map(value => '"' + String(value).replaceAll('"', '""') + '"').join(',')).join('\r\n') + '\r\n';

for (const file of files) {
  const item = JSON.parse(await readFile(path.join(dir, file), 'utf8'));
  const image = file.replace(/\.json$/, '.png');
  const touches = item.trace.contacts;
  const operational = item.targets.filter(target => target.hit && !target.disabled && target.pointerEvents !== 'none');
  const small = operational.filter(target => Math.min(...target.visible.slice(2)) < 48);
  const fontSizes = item.words.map(word => word.font);
  const activeLabels = operational.map(target => label(target) + ' ' + dim(target.visible.slice(2)));
  rows.push([
    image, ...item.viewport, item.scope.className, item.words.reduce((count, word) => count + word.count, 0),
    fontSizes.length ? Math.min(...fontSizes) : '',
    fontSizes.length ? Math.max(...fontSizes) : '',
    touches.filter(touch => !touch.gesture && !touch.purpose).length, touches.filter(touch => touch.gesture === 'swipe').length,
    touches.filter(touch => touch.purpose).length,
    operational.length, small.length, activeLabels.join(' · '), [...new Set(fontSizes)].sort((a, b) => a - b).join(' · '), ...guidance(file),
  ]);
  for (const target of item.targets) {
    targets.push([image, target.action ?? '', target.label, target.tag, ...target.visible.slice(2), ...target.rect.slice(2), target.hit, target.disabled]);
  }
  for (const word of item.words) {
    texts.push([image, word.text, word.count, word.cut, word.font, word.className, word.pseudo ?? 'DOM']);
  }
  for (const itemText of item.otherText ?? []) {
    texts.push([image, itemText.text, 0, '', itemText.font, itemText.className, 'DOM']);
  }
  console.log([image.replace('_before.png', ''), rows.at(-1).slice(4, 12).join(' | '),
    short(small.map(target => label(target) + ' ' + dim(target.visible.slice(2))), 5)].join(' | '));
}
await Promise.all([
  writeFile(path.join(dir, 'screens.csv'), '\uFEFF' + csv(rows)),
  writeFile(path.join(dir, 'targets.csv'), '\uFEFF' + csv(targets)),
  writeFile(path.join(dir, 'text.csv'), '\uFEFF' + csv(texts)),
]);
