import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const base = '54a94b1c17751b88581f8c91a0cc8697e1498e49';
const read = path => execFileSync('git', ['show', `${base}:${path}`], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
const config = JSON.parse(read('workout/island/data/config.json'));
const flags = JSON.parse(read('workout/island/data/featureFlags.json'));
const racing = read('workout/island/minigames/racing-v25-2.mjs');
// The flag module has no dependencies; execute the pinned source, not working-tree imports.
const racingModule = await import('data:text/javascript,' + encodeURIComponent(racing));
const credits = read('workout/island/assets/racing/credits.html');
const externalAnchors = text => [...text.matchAll(/<a\b[^>]*\bhref=["'](https?:\/\/[^"']+)/gi)].map(m => m[1]);
const build = read('store/scripts/build-web.mjs');
const transform = build.match(/function plainExternalLinks\(root\) \{[\s\S]+?\n\}/)?.[0];
assert.ok(transform, 'existing store transform found');
let transformed = credits;
const context = { fs: { readFileSync: () => transformed, writeFileSync: (_path, content) => { transformed = content; } }, walk: () => ['credits.html'] };
const removed = vm.runInNewContext(transform + "\nplainExternalLinks('memory');", context, { timeout: 1000 });
assert.equal(removed, 4); assert.equal(externalAnchors(transformed).length, 0);
assert.equal(racingModule.racingV252Flags('').credit, 'intro');
assert.equal(racingModule.racingV252Flags('?racingCredit=old').credit, 'old');
const policy = JSON.parse(read('store/flag-policy.json'));
const result = {
  base, configuredParentHoldMs: config.ui.parentHoldMs, parentEntryEnabled: flags.parentTransfer,
  racingCredit: { default: racingModule.racingV252Flags('').credit, legacy: racingModule.racingV252Flags('?racingCredit=old').credit, externalAnchors: externalAnchors(credits) },
  store: { pin: policy.pin, transforms: policy.transforms.map(t => t.id), isolatedCreditTransform: { removed, remainingExternalAnchors: externalAnchors(transformed).length }, fullBuildExecuted: false, nativeBinaryInspected: false },
  note: 'Measured configuration and isolated pure behavior at the base; not a complete app or store runtime test',
};
writeFileSync(new URL('../verification/baseline.json', import.meta.url), JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify(result));
