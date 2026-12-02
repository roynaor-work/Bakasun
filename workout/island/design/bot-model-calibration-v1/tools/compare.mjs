import {readFile} from 'node:fs/promises';
import {parseArgs} from 'node:util';
import {passes, score} from './score.mjs';

const {values: args} = parseArgs({options: {
  browser: {type: 'string', multiple: true}, model: {type: 'string', multiple: true},
  format: {type: 'string', default: 'markdown'},
}});
if (!args.browser?.length || !args.model?.length || !['json', 'markdown'].includes(args.format)) {
  throw new Error('Provide --browser and --model paths, repeating each option as needed');
}
const read = file => readFile(file, 'utf8').then(JSON.parse);
const [browsers, models] = await Promise.all([Promise.all(args.browser.map(read)), Promise.all(args.model.map(read))]);
const report = score({browsers, models});
const acceptance = passes(report);
const names = {hoops: 'כדורסל', tennis: 'טניס', fire: 'כיבוי אש'};
const digits = (value, precision = 1) => value === null ? '—' : Number(value.toFixed(precision)).toString();
const table = row => '| ' + row.join(' | ') + ' |';
const markdown = () => {
  const header = ['משחק', 'תאים', 'מספר תאים', 'פער ניצחון לפני', 'פער ניצחון אחרי',
    'פער זמן לפני', 'פער זמן אחרי', 'אי־התאמות בתוצאת זרע אחרי'];
  const rows = [table(header), table(header.map(() => '---'))];
  for (const [game, groups] of Object.entries(report.groups)) {
    for (const [split, label] of [['all', 'כולם'], ['fit', 'כיול'], ['holdout', 'אימות']]) {
      const {cells, before, after} = groups[split];
      rows.push(table([names[game], label, cells, digits(before.meanWinGapPP), digits(after.meanWinGapPP),
        digits(before.meanWinTimeGapPct, 2), digits(after.meanWinTimeGapPct, 2), after.seedOutcomeMismatches]));
    }
  }
  const details = ['משחק', 'שלב', 'גיל', 'קבוצה', 'ניצחונות בדפדפן', 'ניצחונות לפני', 'ניצחונות אחרי',
    'פער לפני', 'פער אחרי', 'זמן בדפדפן', 'זמן לפני', 'זמן אחרי'];
  rows.push('', table(details), table(details.map(() => '---')));
  for (const row of report.rows) {
    const arms = [row.browser, row.before, row.after];
    rows.push(table([names[row.game], row.stage, row.age, row.split === 'fit' ? 'כיול' : 'אימות',
      ...arms.map(arm => arm.wins + '/' + row.samples), digits(row.beforeGap.winGapPP),
      digits(row.afterGap.winGapPP), ...arms.map(arm => digits(arm.medianWinSeconds, 3))]));
  }
  return rows.join('\n');
};
console.log(args.format === 'json' ? JSON.stringify({...report, acceptance}, null, 2) : markdown());
if (!acceptance) process.exitCode = 1;
