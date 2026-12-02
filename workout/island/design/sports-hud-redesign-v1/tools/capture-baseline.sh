#!/usr/bin/env bash
# Re-run the two production fixtures from the HUD audit, with local files only.
set -euo pipefail

sports_tools=$(cd "$(dirname "$0")" && pwd)
sports_root=$(git -C "$sports_tools" rev-parse --show-toplevel)
sports_base=54a94b1c17751b88581f8c91a0cc8697e1498e49
sports_audit=da0b34955f30f83622b05740d2e8640903958429
sports_prefix=workout/island/design/hud-consistency-v1/tools
sports_output=$(realpath -m "${1:-$sports_tools/../verification}")
sports_temp=$(mktemp -d /tmp/sports-hud-before.XXXXXX)
trap 'rm -rf "$sports_temp"' EXIT

# Accept the base checkout or this design branch with no production changes.
git -C "$sports_root" diff --quiet "$sports_base" -- .   ':(exclude)workout/island/design/sports-hud-redesign-v1/**'
for sports_file in capture.mjs inspect-dom.js native-gltf.py; do
  git -C "$sports_root" show "$sports_audit:$sports_prefix/$sports_file" > "$sports_temp/$sports_file"
done
node - "$sports_temp/capture.mjs" "$sports_root" <<'JS'
const fs = require('node:fs');
const [, , filename, root] = process.argv;
const source = fs.readFileSync(filename, 'utf8')
  .replace("'/opt/codex/cua_node/lib/node_modules/sharp'", "process.env.SHARP_MODULE || 'sharp'")
  .replace("'/opt/codex/cua_node/lib/node_modules/playwright'", "'playwright'")
  .replace("ROOT=path.resolve(HERE,'../../../../..')", 'ROOT=' + JSON.stringify(root))
  .replace("row.states[name]={file,method,frames:data,snapshot};", `const typography=await page.evaluate(game=>{
    const keys=game==='streetSlam'
      ? {score:'.hoops-score',clock:'.hoops-clock',otherClock:'.hoops-shotclock'}
      : {score:'.soccer-score bdi',clock:'.soccer-clock',period:'.soccer-half'};
    return Object.fromEntries(Object.entries(keys).map(([key,selector])=>{
      const node=document.querySelector(selector);
      if(!node)return [key,null];
      const css=getComputedStyle(node);
      return [key,{selector,size:parseFloat(css.fontSize),digits:css.fontVariantNumeric}];
    }));
  },id);
  row.states[name]={file,method,frames:data,snapshot,typography};`);
fs.writeFileSync(filename, source);
JS
HUD_NATIVE_GLTF=1 HUD_CAPTURE_OUTPUT="$sports_temp" node "$sports_temp/capture.mjs" soccer streetSlam
mkdir -p "$sports_output"
node - "$sports_temp" "$sports_output" "$sports_audit" <<'JS'
const fs = require('node:fs');
const path = require('node:path');
const [, , temp, out, audit] = process.argv;
const {games, ...information} = JSON.parse(fs.readFileSync(path.join(temp, 'measurements.json')));
const result = {...information, audit, games:{}};
const isRelevant = n => n.tag === 'button' || n.id === 'joystick' ||
  /(^| )(hoops-stick|hoops-stick-zone|hoops-bug|soccer-stick-pad|soccer-scoreboard)( |$)/.test(n.classes);
for (const [gameId, game] of Object.entries(games)) {
  const play = game.states.play;
  if (!play || game.errors.length || game.playBlocked || game.blocked.length || game.missing.length) {
    throw new Error(`${gameId} production capture failed: ${JSON.stringify(game.errors)} ${game.playBlocked || ''}`);
  }
  const frame = play.frames[0];
  const nodes = frame.nodes.filter(isRelevant).map(({tag, id, classes, action, rect, clipped, centerHit, disabled}) =>
    ({tag, id, classes, action, rect, clipped, centerHit, disabled}));
  result.games[gameId] = {
    method: play.method, wasm: frame.wasm, touch: frame.touch, nodes, typography: play.typography,
    nativeDecoded: game.nativeDecoded, blocked: game.blocked.length, missing: game.missing.length,
  };
  fs.copyFileSync(path.join(temp, play.file), path.join(out, `before-${gameId}.webp`));
}
fs.writeFileSync(path.join(out, 'before.json'), JSON.stringify(result, null, 2) + '\n');
JS
