const capture = (renderer, scene, camera, root, layer = 'null') =>
  `(globalThis.__rqTap ? globalThis.__rqTap(${renderer},${scene},${camera},${root},${layer}) : ${renderer}.render(${scene},${camera}))`;

const hook = (renderer, scene, camera, root, layer) => [
  `${renderer}.render(${scene},${camera})`, capture(renderer, scene, camera, root, layer),
];
export const hooks = {
  'tennis-view.mjs': [hook('renderer', 'scene', 'camera', 'holders[0]')],
  'racing-view.mjs': [hook('renderer', 'scene', 'camera', 'cars[0].root')],
  'alpine-runner-view.mjs': [['renderer.render(scene, camera)', capture('renderer', 'scene', 'camera', 'player')]],
  'alpine-view.mjs': [[
    '    renderer.render(scene, camera);\n  }\n  function setQuality',
    `    ${capture('renderer', 'scene', 'camera', "riders.get('player')?.root")};\n  }\n  function setQuality`,
  ]],
  'naval-view.mjs': [[
    'renderer.info.reset();renderer.render(scene,camera);peakTriangles',
    `renderer.info.reset();${capture('renderer', 'scene', 'camera', 'player.root')};peakTriangles`,
  ]],
  'fire-view.mjs': [hook('renderer', 'world.scene', 'world.camera', 'world.truckRoot()')],
  'catch-view6.mjs': [[
    'if (!snap.noRender) renderer.render(scene, camera);',
    `if (!snap.noRender) ${capture('renderer', 'scene', 'camera', "mode==='chase'?playerCar:thieves[0]?.actor?.root||officer?.root")};`,
  ]],
  'game.js': [[
    "  islandFrame=requestAnimationFrame(frame);\n}\nfunction prepareKidBoarHelp()",
    "  globalThis.__rqBoarStep=steps=>{for(let i=0;i<steps;i++)frame(lastTime+1000/60);};\n}\nfunction prepareKidBoarHelp()",
  ], [
    "  islandFrame=requestAnimationFrame(frame);\n  if(islandPaused||qaHold)",
    "  if(islandPaused||qaHold)",
  ], [
    '  renderer.render(scene,camera);\n',
    `  ${capture('renderer', 'scene', 'camera', 'enemies.find(e=>!e.dead&&e.root.visible)?.root||gunRig')};\n`,
  ]],
  'alien-view.mjs': [hook('renderer', 'scene', 'camera', 'player', 'p.canvas')],
};

export function instrument(source, edits, path) {
  for (const [needle, replacement] of edits) {
    if (source.indexOf(needle) < 0 || source.indexOf(needle) !== source.lastIndexOf(needle)) {
      throw Error(`Expected a unique render call in ${path}`);
    }
    source = source.replace(needle, replacement);
  }
  return source;
}
