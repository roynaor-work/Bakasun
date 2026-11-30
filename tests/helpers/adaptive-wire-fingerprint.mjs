// Adaptive ease + boar balance wiring (30/11/2026): fingerprints of the default (flags off) output of the pure parts the wiring touches,
// so a test can show that, without ?adaptiveEase=1 and ?boarBalance=1, every value is exactly what main produced before the wiring.
// The hashes in tests/island-adaptive-wire.test.mjs were taken with this file on main c59996e92, before any wiring edit.
import {createHash} from 'node:crypto';
import {ENEMIES} from '../../workout/island/minigames/boar-island/core.mjs';
import {LEVELS,levelPlan,levelEnemyStats} from '../../workout/island/minigames/boar-island/levels.mjs';
import {createAlpineRunner} from '../../workout/island/minigames/alpine-runner-engine.mjs';

const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0,24);

export function boarFingerprint(levels=LEVELS,plan=levelPlan,stats=levelEnemyStats){
  const out=[];
  for(let stage=1;stage<=levels.length;stage++){
    out.push({stage,difficulty:levels[stage-1].difficulty,plan:plan(stage),stats:Object.keys(ENEMIES).map(kind=>stats(kind,stage))});
  }
  return hash(out);
}

/** A fixed run per stage: the same commands at the same times until the runner crashes or 120 s pass. */
export function alpineFingerprint(make=createAlpineRunner){
  const out=[];
  const pattern=['left','jump','right','slide','right','jump','left','slide'];
  for(const seed of ['wire-a','wire-b'])for(const difficulty of [1,2,3]){
    const e=make({seed,difficulty,theme:'pine'});let i=0;
    for(let frame=0;frame<120*30&&e.snapshot().status==='running';frame++){
      if(frame%23===0)e.command(pattern[i++%pattern.length]);
      e.step(1/30);
    }
    const s=e.snapshot();
    out.push({seed,difficulty,status:s.status,distance:s.distance,elapsed:s.elapsed,coins:s.coins,score:s.score});
  }
  return hash(out);
}

if(process.argv[1]&&import.meta.url.endsWith(process.argv[1].split('/').pop()))console.log(JSON.stringify({boar:boarFingerprint(),alpine:alpineFingerprint()}));
