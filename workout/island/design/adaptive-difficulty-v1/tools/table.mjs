import {readFileSync} from 'node:fs';

const names = {
  boarDefense: 'חזירים', alienDefense: 'חלליות', tennis: 'טניס',
  islandRacing: 'מרוצים', navalDuel: 'ספינות', fireRescue: 'כיבוי',
  streetSlam: 'כדורסל', soccer: 'כדורגל', catchCriminal: 'פושע',
};

function table(rows) {
  const lines = [
    '| משחק | שלב | גיל | ניסיון 1 | עד 5 לפני / אחרי | ניסיונות לניצחון לפני / אחרי | ניסיון 5 לפני / אחרי | יעד מצטבר |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |',
  ];
  for (const {game, stage, age, runs, before, after} of rows) {
    const pct = count => (100 * count / runs).toFixed(1) + '%';
    const average = arm => arm.meanAttemptsToWin?.toFixed(2) ?? '—';
    const target = after.winsWithin5 / runs;
    const status = target < .4 ? 'מתחת' : target > .85 ? 'מעל' : 'בטווח';
    const fields = [
      names[game], stage, age.slice(1), pct(before.winsByAttempt[0]),
      pct(before.winsWithin5) + ' / ' + pct(after.winsWithin5),
      average(before) + ' / ' + average(after),
      pct(before.winsByAttempt[4]) + ' / ' + pct(after.winsByAttempt[4]),
      status,
    ];
    lines.push('| ' + fields.join(' | ') + ' |');
  }
  return lines.join('\n');
}

const source = process.argv[2] ?? new URL('../verification/simulation.json', import.meta.url);
const {rows} = JSON.parse(readFileSync(source, 'utf8'));
const otherGames = rows.filter(row => row.game !== 'boarDefense');
const boars = rows.filter(row => row.game === 'boarDefense');
console.log('### שמונת המשחקים האחרים\n\n' + table(otherGames));
console.log('\n### חזירים, שלבים 17 עד 40\n\n' + table(boars));
