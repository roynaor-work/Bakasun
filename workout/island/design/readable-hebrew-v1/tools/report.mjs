import { readFile, writeFile, readdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const design = dirname(dirname(fileURLToPath(import.meta.url)));
const island = join(resolve(process.argv[2] || join(design, '../../../..')), 'workout/island');
const out = join(design, 'verification');
const { evidence, diagnostics, runErrors } = JSON.parse(await readFile(join(out, 'measurements.json')));
const tsv = rows => rows.map(row => row.map(value => String(value ?? '—').replace(/[\r\n\t]/g, ' ').replace(/[!\p{Script=Arabic}]/gu, '')).join('\t')).join('\n') + '\n';
const tables = {
  texts: [['mode','screen','element','text','channel','words','sentence-max','in-viewport','px','weight','foreground','background','ratio','threshold','basis']],
  problems: [['mode','screen','problem','element','text','value','target']],
  targets: [['mode','screen','element','label','width','height','disabled','center-hit']],
};
const summary = [];
for (const [mode, screens] of Object.entries(evidence)) {
  for (const [screen, { rows, controls }] of Object.entries(screens)) {
    const visual = rows.filter(row => row.channel === 'visual');
    const group = { mode, screen, visual:visual.length, small:0, long:0, low:0, unknown:0, touch:0 };
    for (const r of rows) {
      tables.texts.push([mode,screen,r.element,r.text,r.channel,r.words,r.sentenceMax,r.inView,r.font,r.weight,r.color,r.bg,r.ratio,r.target,r.basis]);
      const issue = (kind, value, target) => tables.problems.push([mode,screen,kind,r.element,r.text,value,target]);
      if (r.channel !== 'visual') continue;
      if (r.sentenceMax > 8) { group.long++; issue('sentence', r.sentenceMax, 8); }
      if (r.font < 14) { group.small++; issue('font', r.font, 14); }
      if (r.ratio === null) group.unknown++;
      else if (r.ratio < r.target) { group.low++; issue('contrast', r.ratio, r.target); }
    }
    for (const c of controls) {
      tables.targets.push([mode,screen,c.element,c.text,c.width,c.height,c.disabled,c.centerHit]);
      if (!c.disabled && (c.width < 47.99 || c.height < 47.99)) {
        group.touch++;
        tables.problems.push([mode,screen,'touch',c.element,c.text,c.width+'×'+c.height,'48×48']);
      }
    }
    summary.push(group);
  }
}
for (const [name, table] of Object.entries(tables)) await writeFile(join(out, name + '.tsv'), '\uFEFF' + tsv(table));
await writeFile(join(out,'screen-summary.json'), JSON.stringify({ summary, diagnostics, runErrors }, null, 2) + '\n');

async function scan(relative, source) {
  for (const entry of await readdir(join(island,relative), { withFileTypes:true })) {
    const path = [relative,entry.name].filter(Boolean).join('/');
    if (entry.isDirectory()) await scan(path,source);
    else if (/\.(mjs|js|html|css|json)$/.test(path)) {
      const code = await readFile(join(island,path), 'utf8');
      code.split(/\r?\n/).forEach((line,index) => {
        for (const match of line.matchAll(/[\u05d0-\u05ea][\u0591-\u05ea\p{N} \t״׳.,?…—–:\-]*/gu)) {
          const value = match[0].trim();
          const count = (value.match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}״׳'-]*/gu) ?? []).length;
          source.push([relative.split('/')[0] || 'shell',path,index+1,value,count]);
        }
      });
    }
  }
}
const sources = [['area','file','line','candidate-fragment','words']];
for (const folder of ['ui','minigames','learning','activity','extensions']) await scan(folder,sources);
for (const filename of ['index.html','app.mjs','boot-rescue.js','data/strings.he.json','data/strings.he.v246.json']) {
  const code = await readFile(join(island,filename), 'utf8');
  code.split(/\r?\n/).forEach((line,index) => {
    if (!/[\u05d0-\u05ea]/u.test(line)) return;
    const text = filename.endsWith('.json') ? line.match(/:\s*"(.*)"\s*,?$/)?.[1] : line;
    if (text) sources.push(['shell or translation',filename,index+1,text,
      (text.match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}״׳'-]*/gu) ?? []).length]);
  });
}
await writeFile(join(out,'source-inventory.tsv'), '\uFEFF' + tsv(sources));
for (const mode of Object.keys(evidence)) {
  const group = summary.filter(s => s.mode === mode);
  console.log(mode, group.length, Object.fromEntries(['visual','small','long','low','unknown','touch'].map(k =>
    [k,group.reduce((total,s) => total+s[k],0)])));
}
console.log('source rows', sources.length - 1);
