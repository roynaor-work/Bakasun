// All shipped arena GLBs, including the oldest fallback, require Draco.
// Preserve the engine and avatar code, and retain the original procedural court
// already built by hoops-view instead of replacing it with a compressed model.
export function offlineVenue(source, replaceOnce) {
  const start = source.indexOf(' const arenaOptions=');
  const end = source.indexOf(' loadingModels=models;', start);
  if (start < 0 || end <= start) throw new Error('The base source does not match the offline arena insertion point');
  const venueSelection = source.slice(start, end);

  const withBall = replaceOnce(source,
    "import {replaceArenaAssets} from './hoops-models.mjs';",
    "import {ballTexture} from './hoops-textures.mjs';");
  return replaceOnce(withBall, venueSelection, ` const ballMap=ballTexture(256);
 const models={
  ball:new THREE.Mesh(new THREE.SphereGeometry(court.ballR,24,16),new THREE.MeshStandardMaterial({map:ballMap,roughness:.58})),
  version:0,
  venue:'procedural verification court',
  crowd3d:false,
  dispose(){},
 };
 models.ball.castShadow=quality>=1;
`);
}
