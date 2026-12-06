// Node-only offline build from captured, original procedural BufferGeometry.
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {gzipSync} from 'node:zlib';
import {simplifyCaptured} from './runtime-policy.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const sources=process.argv.slice(2);
if(!sources.length)throw Error('Pass /tmp/boar-runtime-SCENARIO.json capture paths');
const pack={version:1,base:'54a94b1c17751b88581f8c91a0cc8697e1498e49',seedOnly:true,geometries:{}};
const table=[];
for(const source of sources){
  const {geometries}=JSON.parse(await fs.readFile(source,'utf8'));
  for(const g of geometries){if(pack.geometries[g.id])continue;
    const t=performance.now(),result=simplifyCaptured(g);
    const row={id:g.id,instances:g.instances,...result.stats,nodeMs:+(performance.now()-t).toFixed(2)};
    table.push(row);if(result.stats.afterTriangles<result.stats.beforeTriangles)pack.geometries[g.id]=result;
    console.log(JSON.stringify(row));
  }
}
await fs.mkdir(path.join(root,'models'),{recursive:true});
await fs.writeFile(path.join(root,'models','runtime-pack.json.gz'),gzipSync(JSON.stringify(pack),{level:9}));
await fs.writeFile(path.join(root,'verification','runtime-assets.json'),JSON.stringify(table,null,2));
console.log('pack',Object.keys(pack.geometries).length,(await fs.stat(path.join(root,'models','runtime-pack.json.gz'))).size);
