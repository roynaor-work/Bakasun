import {capture} from './probe.mjs';

const query = new URLSearchParams(location.search);
const sport = query.get('sport') || 'hoops';
const hoops = sport === 'hoops';
const canvas = document.querySelector('canvas');
const response = await fetch('../../../data/config.json');
if (!response.ok) throw Error(`Configuration HTTP ${response.status}`);
const {minigames} = await response.json();
let camera, snapshot, tick = 0;

async function loadHoops() {
  const [{createHoopsView}, {createHoopsEngine}, {initialHoops, matchTeams}, {createCourt}] = await Promise.all([
    import('../../../minigames/hoops-view.mjs'),
    import('../../../minigames/hoops-engine.mjs'),
    import('../../../minigames/hoops-franchise.mjs'),
    import('../../../minigames/hoops-court.mjs'),
  ]);
  const config = minigames.streetSlam;
  const {teams} = matchTeams(config, initialHoops(config));
  const engine = createHoopsEngine({config, seed: 4242, teams, autopilot: true, profile: 'quick'});
  const view = await createHoopsView(canvas, config, {
    court: createCourt(config.court), teams, quality: 2, assetBase: new URL('../../../', import.meta.url),
  });
  view.resize(innerWidth, innerHeight, 1);
  snapshot = engine.snapshot();
  view.render(snapshot, snapshot, 1, 0);
  camera = view.camera;
  return {view, engine};
}

async function loadSoccer() {
  const [
    {createSoccerView}, {createSoccer}, {applySoccerFull}, {expandSoccerConfig},
    {applySoccerPitchV23, applySoccerControlV23}, {applySoccerV249View}, {applySoccerV250View},
    {applyReadablePlayersSoccer},
  ] = await Promise.all([
    import('../../../minigames/soccer-view.mjs'),
    import('../../../minigames/soccer.mjs'),
    import('../../../minigames/soccer-full.mjs'),
    import('../../../minigames/soccer-squad.mjs'),
    import('../../../minigames/soccer-v23.mjs'),
    import('../../../minigames/soccer-r249.mjs'),
    import('../../../minigames/soccer-r250.mjs'),
    import('../../../minigames/readable-players.mjs'),
  ]);
  const full = expandSoccerConfig(applySoccerFull(minigames.soccer));
  const v23 = applySoccerControlV23(applySoccerPitchV23(full));
  const readable = applyReadablePlayersSoccer(applySoccerV250View(applySoccerV249View(v23)));
  const config = {
    ...readable,
    opponent: (readable.opponents.teams || readable.opponents)[0],
    view: {...readable.view, designScene: false},
  };
  const engine = createSoccer({config, seed: 4242, team: config.team});
  const view = createSoccerView({canvas, config});
  const render = view.renderer.render.bind(view.renderer);
  view.renderer.render = (scene, nextCamera) => {
    if (scene === view.scene) camera = nextCamera;
    return render(scene, nextCamera);
  };
  await view.ready;
  snapshot = engine.getState();
  view.render(snapshot, 0);
  // The reference fixture uses the kit turf without the coincident fallback plane.
  for (const mesh of view.scene.children) {
    const g = mesh.geometry;
    if (mesh.isMesh && g.type === 'PlaneGeometry' &&
        g.parameters.width === config.pitch.length && g.parameters.height === config.pitch.width) mesh.visible = false;
  }
  return {view, engine};
}

const {view, engine} = await (hoops ? loadHoops() : loadSoccer());
const {renderer, scene} = view;
const baseFov = camera.fov;

function stepScene(index, timing, polarity) {
  const target = (index + 1) * 120;
  while (tick < target) {
    if (hoops) engine.step();
    else engine.update(1 / 60, {move: {x: .55, z: .2}});
    tick++;
  }
  snapshot = hoops ? engine.snapshot() : engine.getState();
  camera.fov = baseFov;
  camera.updateProjectionMatrix();
  if (hoops) {
    view.snapCamera();
    view.setCameraOverride(null, null, 0);
    view.render(snapshot, snapshot, 1, 1 / 60);
    camera = view.camera;
  } else view.render(snapshot, 1 / 60);

  // Four reference close-ups are on the holder or controlled player.
  if (index > 0 && index < 5) {
    const actor = hoops ? snapshot.players.find(p => p.hasBall) || snapshot.players[0] : snapshot.players[snapshot.controlled];
    const angle = [0, .4, Math.PI - .4, 1.45, .8][index] + (actor.face ?? Math.atan2(actor.fx, actor.fz));
    const low = index === 4;
    const distance = low ? 3.5 : 5.4;
    camera.position.set(actor.x + Math.sin(angle) * distance, low ? .75 : 2.35, actor.z + Math.cos(angle) * distance);
    camera.fov = low ? 34 : 36;
    camera.lookAt(actor.x, low ? .35 : 1.02, actor.z);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
  const controlled = snapshot.players.find(p => p.controlled)?.id ?? snapshot.controlled;
  const focus = hoops ? view.avatars.get(controlled)?.root : view.characters[snapshot.controlled]?.pivot;
  return {tick, report: window.__rqFreezeRandom(() => capture({renderer, scene, camera, focus, id: sport}, {
    timing, polarity, compareTiming: index === 0,
  }))};
}

window.readabilitySports = {stepScene};
