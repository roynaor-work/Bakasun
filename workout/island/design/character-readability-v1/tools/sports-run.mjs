import {readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {instrument} from './hooks.mjs';

export const sports = ['hoops', 'soccer'];
const flags = 'hoopsV8=0&hoopsV5=0&hoopsV4=0&hoopsShow=0&hoopsCrowd3d=0&hoopsReferee=0&soccerV8=0&soccerCrowd3d=0&soccerReferee=0&soccerShow=0&soccerTier=0';

export async function sportSource() {
  const source = await readFile(new URL('../../../minigames/hoops-view.mjs', import.meta.url), 'utf8');
  return instrument(source, [[
    'if(!models)models=await replaceArenaAssets(arena,dyn,court,arenaOptions);',
    "if(!models)models={ball:new THREE.Mesh(new THREE.SphereGeometry(court.ballR,20,12),new THREE.MeshStandardMaterial({color:0xc76623,roughness:.8})),venue:'procedural verification arena',version:0,baked:[],dispose(){}};",
  ]], 'hoops-view.mjs');
}

export async function captureSports({id, page, server, report, output, smoke, timing, polarity}) {
  await page.goto(server.url + 'design/character-readability-v1/tools/sports.html?sport=' + id + '&' + flags);
  await page.waitForFunction(() => window.readabilitySports);
  for (let index = 0; index < (smoke ? 1 : 6); index++) {
    const row = await page.evaluate(({index, timing, polarity}) => window.readabilitySports.stepScene(index, timing, polarity), {index, timing, polarity});
    for (const [mode, level] of Object.entries(row.report.levels)) {
      if (!level.png) continue;
      await writeFile(join(output, `${id}-${index + 1}-${mode}.png`), Buffer.from(level.png, 'base64'));
      delete level.png;
    }
    report.scenes.push({scene: index + 1, ...row});
    await writeFile(join(output, id + '.json'), JSON.stringify(report, null, 2) + '\n');
    console.log(id, index + 1, row.tick, Object.fromEntries(Object.entries(row.report.levels).map(([name, level]) => [name, level.metrics?.edge ? +level.metrics.edge.p10.toFixed(2) : null])));
  }
}
