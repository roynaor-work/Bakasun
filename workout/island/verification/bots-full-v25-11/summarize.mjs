// Summarize a full engine-bots run (20 seeds per game x stage x age) and compare it with
// Codex's quick (3 seeds) and full (20 seeds, release -30) runs from origin/codex/engine-bots-v1.
// Usage: node summarize.mjs <outDir> <codexQuick.json> <codexFull.json> <run1.json|jsonl> [run2 ...]
import {readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';

const [outDir, quickPath, codexFullPath, ...runPaths] = process.argv.slice(2);
const NAMES = {soccer: 'כדורגל', tennis: 'טניס', streetSlam: 'כדורסל', alpineRush: 'סקי', islandRacing: 'מרוצים',
  navalDuel: 'ספינות', fireRescue: 'כיבוי אש', alienDefense: 'הגנה מחייזרים', boarDefense: 'אי החזירים'};
const ORDER = Object.keys(NAMES);

function load(path) {
  const text = readFileSync(path, 'utf8');
  if (path.endsWith('.jsonl')) {
    const lines = text.trim().split('\n').map(line => JSON.parse(line));
    return {metadata: lines[0].metadata, runs: lines.slice(1), audit: []};
  }
  return JSON.parse(text);
}

const key = r => `${r.game}/${r.stage}/${r.age}`;
function cells(runs) {
  const map = new Map();
  for (const r of runs) {
    if (!map.has(key(r))) map.set(key(r), {game: r.game, stage: r.stage, age: r.age, runs: []});
    map.get(key(r)).runs.push(r);
  }
  for (const c of map.values()) c.runs.sort((a, b) => a.seed - b.seed);
  return map;
}
function wilson(k, n, z = 1.96) {
  if (!n) return [0, 0];
  const p = k / n, d = 1 + z * z / n, c = (p + z * z / (2 * n)) / d, h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d;
  return [Math.max(0, c - h), Math.min(1, c + h)];
}
const median = xs => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const pct = x => x == null ? '—' : `${Math.round(x * 100)}%`;

const mine = cells(runPaths.flatMap(p => load(p).runs));
const meta = load(runPaths[0]).metadata;
const quick = cells(load(quickPath).runs);
const codexFull = cells(load(codexFullPath).runs);

const rows = [];
for (const c of [...mine.values()].sort((a, b) => ORDER.indexOf(a.game) - ORDER.indexOf(b.game) || a.stage - b.stage || a.age - b.age)) {
  const valid = c.runs.filter(r => r.outcome !== 'error');
  const wins = valid.filter(r => r.outcome === 'win');
  const n = valid.length, k = wins.length, rate = n ? k / n : null;
  const [lo, hi] = wilson(k, n);
  // Four blocks of five seeds: spread of block win rates shows how much a small sample can swing.
  const blocks = [0, 1, 2, 3].map(b => valid.filter(r => r.seed > b * 5 && r.seed <= (b + 1) * 5)).filter(b => b.length)
    .map(b => b.filter(r => r.outcome === 'win').length / b.length);
  const blockSpread = blocks.length ? Math.max(...blocks) - Math.min(...blocks) : 0;
  const q = quick.get(key(c)), qk = q?.runs.filter(r => r.outcome === 'win').length, qn = q?.runs.filter(r => r.outcome !== 'error').length;
  const f = codexFull.get(key(c));
  const fk = f?.runs.filter(r => r.outcome === 'win').length, fn = f?.runs.filter(r => r.outcome !== 'error').length;
  let flips = 0, paired = 0;
  if (f) for (const r of valid) { const o = f.runs.find(x => x.seed === r.seed); if (o && o.outcome !== 'error') { paired++; if ((o.outcome === 'win') !== (r.outcome === 'win')) flips++; } }
  const times = wins.map(r => r.seconds).filter(Number.isFinite);
  const outcomes = Object.fromEntries(Object.entries(Object.groupBy(c.runs, r => r.outcome)).map(([o, xs]) => [o, xs.length]));
  const unstable = n > 0 && blockSpread >= 0.6;
  rows.push({game: c.game, name: NAMES[c.game], stage: c.stage, age: c.age, n, wins: k, rate, wilson: [lo, hi], blocks, blockSpread,
    unstable, outcomes, medianWinSeconds: median(times),
    quick: q ? {wins: qk, n: qn, rate: qn ? qk / qn : null} : null,
    codexFull: f ? {wins: fk, n: fn, rate: fn ? fk / fn : null, seedFlips: flips, paired} : null,
    flag: rate === 0 ? 'too-hard' : rate > 0.95 ? 'too-easy' : null});
}

const total = rows.reduce((a, r) => ({n: a.n + r.n, k: a.k + r.wins}), {n: 0, k: 0});
const errors = rows.reduce((a, r) => a + (r.outcomes.error || 0), 0);
const summary = {metadata: meta, totals: {trials: total.n + errors, valid: total.n, wins: total.k, errors, rate: total.k / total.n}, cells: rows};
writeFileSync(join(outDir, 'summary.json'), JSON.stringify(summary, null, 1) + '\n');
// Compact raw trials: one line per trial (no browser audit logs).
writeFileSync(join(outDir, 'raw-runs.jsonl'), [...mine.values()].flatMap(c => c.runs).map(r => JSON.stringify({
  game: r.game, stage: r.stage, age: r.age, seed: r.seed, outcome: r.outcome, seconds: r.seconds,
  ...(r.reason ? {reason: String(r.reason).slice(0, 160)} : {}), render: r.setup?.renderCheck, totalMs: r.totalMs,
})).join('\n') + '\n');

const ageCols = [7, 9, 12];
let md = `# מעבר מלא של הבוטים, 20 ריצות לתא\n\n`;
md += `- גרסה ${meta.release}, קומיט ${meta.engineCommit.slice(0, 9)}, דפדפן ${meta.browser}, ${meta.mode}, ${meta.requestedRuns} זרעים (${meta.seed}-${meta.seed + meta.requestedRuns - 1}).\n`;
md += `- ${total.k}/${total.n} ניצחונות (${pct(total.k / total.n)}), שגיאות מדידה ${errors}.\n\n`;
md += `## אחוזי ניצחון לפי משחק ושלב (גיל 7 / 9 / 12)\n\n| משחק | שלב | גיל 7 | גיל 9 | גיל 12 | Codex מהיר (3) 7/9/12 | Codex מלא -30 (20) 7/9/12 |\n|---|---|---|---|---|---|---|\n`;
const groups = Object.groupBy(rows, r => `${r.game}/${r.stage}`);
for (const [, g] of Object.entries(groups)) {
  const by = Object.fromEntries(g.map(r => [r.age, r]));
  const cell = r => r ? `${r.wins}/${r.n} (${pct(r.rate)})${r.flag === 'too-hard' ? ' 🔴' : r.flag === 'too-easy' ? ' 🟢' : ''}${r.unstable ? ' ⚠' : ''}` : '—';
  const q = ageCols.map(a => by[a]?.quick ? `${by[a].quick.wins}/${by[a].quick.n}` : '—').join(' · ');
  const f = ageCols.map(a => by[a]?.codexFull ? pct(by[a].codexFull.rate) : '—').join(' · ');
  md += `| ${g[0].name} | ${g[0].stage} | ${ageCols.map(a => cell(by[a])).join(' | ')} | ${q} | ${f} |\n`;
}
md += `\n🔴 = 0% · 🟢 = מעל 95% · ⚠ = מדידה לא יציבה: פער 60 נק׳ ומעלה בין ארבעה בלוקים של 5 זרעים. בכל תא של 20 ריצות באמצע הטווח רווח וילסון רחב ממילא (כ-±20 נק׳).\n`;
md += `\n## גיל 7: קשה מדי (0%) וקל מדי (מעל 95%)\n\n`;
const seven = rows.filter(r => r.age === 7);
md += `- 0%: ${seven.filter(r => r.flag === 'too-hard').map(r => `${r.name} ${r.stage}`).join(', ') || 'אין'}\n`;
md += `- מעל 95%: ${seven.filter(r => r.flag === 'too-easy').map(r => `${r.name} ${r.stage}`).join(', ') || 'אין'}\n`;
md += `\n## כל הגילים: 0% / מעל 95%\n\n| משחק | שלב | גיל | ניצחונות | סימון |\n|---|---|---|---|---|\n`;
for (const r of rows.filter(r => r.flag)) md += `| ${r.name} | ${r.stage} | ${r.age} | ${r.wins}/${r.n} | ${r.flag === 'too-hard' ? 'קשה מדי' : 'קל מדי'} |\n`;
md += `\n## מדידה לא יציבה\n\n| משחק | שלב | גיל | ניצחונות | וילסון 95% | בלוקים של 5 |\n|---|---|---|---|---|---|\n`;
for (const r of rows.filter(r => r.unstable)) md += `| ${r.name} | ${r.stage} | ${r.age} | ${r.wins}/${r.n} | ${pct(r.wilson[0])}–${pct(r.wilson[1])} | ${r.blocks.map(pct).join(' ')} |\n`;
md += `\n## מול הריצה המהירה של Codex (אותם זרעים 1-3) ומול המלאה שלו (גרסה -30)\n\n| משחק | שלב | גיל | כאן | מהיר | פער מהיר | Codex מלא | זרעים שהתהפכו |\n|---|---|---|---|---|---|---|---|\n`;
for (const r of rows) {
  const dq = r.quick?.rate == null ? null : r.rate - r.quick.rate;
  const flips = r.codexFull ? r.codexFull.seedFlips : null;
  if ((dq != null && Math.abs(dq) >= 0.34) || flips) md += `| ${r.name} | ${r.stage} | ${r.age} | ${pct(r.rate)} | ${r.quick ? `${r.quick.wins}/${r.quick.n}` : '—'} | ${dq == null ? '—' : `${Math.round(dq * 100)} נק׳`} | ${r.codexFull ? pct(r.codexFull.rate) : '—'} | ${flips ?? '—'}/${r.codexFull?.paired ?? '—'} |\n`;
}
const allFlips = rows.reduce((a, r) => a + (r.codexFull?.seedFlips || 0), 0), allPaired = rows.reduce((a, r) => a + (r.codexFull?.paired || 0), 0);
md += `\nסך הכול זרעים שהתהפכו (ניצחון↔לא) מול Codex המלא: ${allFlips}/${allPaired}. בטבלה רק תאים שבהם הריצה המהירה רחוקה 34 נק׳ ומעלה או שזרע התהפך.\n`;
writeFileSync(join(outDir, 'REPORT.md'), md);
console.log(JSON.stringify(summary.totals));
