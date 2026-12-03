import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const BASE = '54a94b1c17751b88581f8c91a0cc8697e1498e49';
const root = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
const patterns = {
  href: /href/gi, open: /window\s*\.\s*open/g, location: /location/g, mail: /mailto/gi,
  share: /navigator\s*\.\s*share/g, fetch: /fetch/g,
  extra: /https?:\/\/|download|clipboard|XMLHttpRequest|WebSocket|sendBeacon|ACTION_SEND|ACTION_VIEW|openURL|SFSafariViewController|Browser\.open/gi,
};
const pattern = 'href|window[[:space:]]*\\.[[:space:]]*open|location|mailto|navigator[[:space:]]*\\.[[:space:]]*share|fetch|https?://|download|clipboard|XMLHttpRequest|WebSocket|sendBeacon|ACTION_SEND|ACTION_VIEW|openURL|SFSafariViewController|Browser\\.open';
let raw;
try { raw = execFileSync('git', ['grep', '-n', '-I', '-E', pattern, BASE, '--', 'workout/island/', 'store/'], { cwd: root, encoding: 'utf8', maxBuffer: 100 * 1024 * 1024 }); }
catch (e) { if (e.status === 1) raw = ''; else throw e; }
const summary = new Map(), details = [], outbound = [], totals = {}, countsByScope = {};
function scope(path) {
  if (path.startsWith('store/')) return /\/(scripts|src\/.*[Tt]est)\//.test(path) || /package-lock|gradle|Package\.swift/.test(path) ? 'store-tooling' : 'store-config-docs';
  if (/\/(vendor|lib)\//.test(path)) return 'vendor';
  if (/\/(verification|tools|tests|iterations|source|evidence|snapshot|snapshots)\//.test(path)) return 'tools-tests-evidence';
  if (/\/design\//.test(path)) return 'design';
  if (/\/assets\//.test(path)) return 'assets';
  if (/\.(md|txt)$/i.test(path)) return 'documentation';
  return 'runtime';
}
for (const entry of raw.trimEnd().split('\n').filter(Boolean)) {
  const match = entry.match(/^[^:]+:([^:]+):(\d+):([\s\S]*)$/); if (!match) throw Error('unparsed git grep row');
  const [, path, line, source] = match, group = scope(path), words = {};
  for (const target of source.matchAll(/\bhref\s*=\s*["']((?:https?:\/\/|\/\/|mailto:|tel:)[^"']+)["']/gi)) {
    outbound.push({ path, line: Number(line), scope: group, kind: 'literal-href', url: target[1] });
  }
  for (const target of source.matchAll(/(?:window\s*\.\s*open|navigator\s*\.\s*share)\s*\(/g)) {
    outbound.push({ path, line: Number(line), scope: group, kind: 'outbound-api', excerpt: source.slice(target.index, target.index + 200) });
  }
  for (const [key, re] of Object.entries(patterns)) {
    const count = [...source.matchAll(re)].length;
    if (count) { words[key] = count; totals[key] = (totals[key] || 0) + count; }
  }
  if (!Object.keys(words).length) continue;
  const row = summary.get(path) || { path, scope: group, matchingLines: 0, tokens: {} };
  row.matchingLines++;
  for (const [key, n] of Object.entries(words)) row.tokens[key] = (row.tokens[key] || 0) + n;
  summary.set(path, row); countsByScope[group] = (countsByScope[group] || 0) + 1;
  // Per-file totals cover the whole tree. Detailed evidence covers executable first-party
  // modules, HTML credit pages and all store docs/config (not dependency lockfiles).
  if (group === 'runtime' || group === 'store-config-docs' || /credits\.html$/.test(path) || path === 'workout/island/STORE-READINESS.md' || path === 'store/scripts/build-web.mjs') {
    const index = source.search(/href|window\.open|location|mailto|navigator\.share|fetch|https?:\/\/|download|clipboard/i);
    const start = Math.max(0, index - 70);
    details.push({ path, line: Number(line), tokens: words, excerpt: source.slice(start, start + 340), truncated: source.length > 340 });
  }
}
const files = execFileSync('git', ['ls-tree', '-r', '--name-only', BASE, '--', 'workout/island/', 'store/'], { cwd: root, encoding: 'utf8', maxBuffer: 20 * 1024 * 1024 }).trim().split('\n');
const result = { base: BASE, method: 'git grep -n -I -E over every tracked text file at the pinned commit; lexical inventory, not reachability proof; repeated literal links are retained', filesInScope: files.length, matchingFiles: summary.size, totals, countsByScope, files: [...summary.values()].sort((a, b) => a.path.localeCompare(b.path)), outbound, details };
const out = fileURLToPath(new URL('../verification/scan.json', import.meta.url));
writeFileSync(out, JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify({ filesInScope: files.length, matchingFiles: summary.size, totals, countsByScope, detailRows: details.length }));
