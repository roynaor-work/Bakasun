// SPDX-License-Identifier: CC0-1.0
// Local deterministic authoring. Does not run verification or contact a service.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {definitions,instantiate} from '../runtime/planner.mjs';
import {bones} from '../runtime/math.mjs';
import {bridgeEdges} from '../runtime/player.mjs';
import {buildGLB} from './glb.mjs';
import {sheets} from './sheets.mjs';
const base=fileURLToPath(new URL('../',import.meta.url));
const sha=x=>createHash('sha256').update(x).digest('hex');
const clips=definitions.map(d=>instantiate(d));
const document={version:'soccer-clips-v13',kit:'hoops-locomotion-v2',license:'CC0-1.0',nativeRate:30,rootMotion:true,units:'meters',baseCommit:'6806a715a5507a62b6e07193e89c91b2519187be',axes:{up:'+Y',forward:'+Z',anatomicalLeft:'+X'},skeleton:bones,bridgeEdges,clips};
fs.mkdirSync(path.join(base,'runtime/clips'),{recursive:true});
const entries=clips.map(clip=>{
 const buffer=buildGLB(clip),asset=`clips/${clip.id}.glb`;
 fs.writeFileSync(path.join(base,'runtime',asset),buffer);
 const {frames,curve,...meta}=clip;
 return {...meta,asset,bytes:buffer.length,sha256:sha(buffer),compression:'none'};
});
const motions=JSON.stringify(document);
fs.writeFileSync(path.join(base,'runtime/motions.json'),motions+'\n');
fs.writeFileSync(path.join(base,'runtime/catalog.json'),JSON.stringify({...document,clips:entries,sourceMotionSha256:sha(motions+'\n')},null,2)+'\n');
await sheets(document,base);
console.log(`Authored ${clips.length} original clips and contact sheets. Verification is separate.`);
