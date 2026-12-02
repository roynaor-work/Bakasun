import * as T from '../../../vendor/three.module.js';
import {GLTFLoader} from '../../../vendor/GLTFLoader.js';

import {createAttachments} from './attachments.mjs';

const loader = new GLTFLoader();
const [kid, athlete, hair, catalog, avatar, anchors] = await Promise.all([
  loader.loadAsync('../../../assets/kid-full.glb'),
  loader.loadAsync('./source/soccer.glb'),
  loader.loadAsync('./source/hair.glb'),
  fetch('../wardrobe.json').then(r => r.json()),
  fetch('../../../data/avatar.json').then(r => r.json()),
  fetch('../anchors.json').then(r => r.json()),
]);

const scene = new T.Scene();
scene.add(new T.HemisphereLight(0xfff3e0, 0xbad2f3, 2.15));
const key = new T.DirectionalLight(0xfff2e0, 2.6);
key.position.set(-3, 6, 5);
scene.add(key);
const renderer = new T.WebGLRenderer({alpha:true, antialias:true, preserveDrawingBuffer:true});
renderer.setClearColor(0x000000, 0);
renderer.setPixelRatio(2);
document.body.append(renderer.domElement);
const camera = new T.OrthographicCamera();

function recolorKid(root, record) {
  const color = new T.Color();
  const originalShirt = new T.Color('#214eb7');
  const originalPants = new T.Color('#1c4099');
  const originalHair = new T.Color('#60402d');
  const targetShirt = new T.Color(record.shirtColor);
  const targetPants = new T.Color(record.pantsColor);
  const targetHair = new T.Color(record.hairColor);
  root.traverse(mesh => {
    if (!mesh.isMesh) return;
    mesh.frustumCulled = false;
    const {color:colors, position} = mesh.geometry.attributes;
    if (!colors) return;
    for (let i = 0; i < colors.count; i++) {
      const r = colors.getX(i), g = colors.getY(i), b = colors.getZ(i);
      let source, target;
      if (mesh.name.startsWith('Head') && r > g * 1.25 && g > b * 1.2 && r < .25) {
        [source, target] = [originalHair, targetHair];
      } else if (mesh.name.startsWith('Skin_') && b > r * 1.4 && b > g * 1.25) {
        [source, target] = position.getY(i) < .88 ? [originalPants, targetPants] : [originalShirt, targetShirt];
      }
      if (source) {
        color.copy(target).multiplyScalar((r + g + b) / (source.r + source.g + source.b));
        colors.setXYZ(i, color.r, color.g, color.b);
      }
    }
  });
}

recolorKid(kid.scene, avatar.defaults);
kid.scene.getObjectByName('Ball').visible = false;
const mixer = new T.AnimationMixer(kid.scene);
mixer.clipAction(kid.animations.find(clip => clip.name === 'stand')).play();
mixer.setTime(0);
athlete.scene.getObjectByName('AthleteLOD').visible = false;
const crop = hair.scene.getObjectByName('crop');
athlete.scene.getObjectByName('Head').add(crop);
const kidHead = kid.scene.getObjectByName('HeadSurface').geometry;
if (kidHead.index.count !== 15012 || kidHead.attributes.position.count !== 3108) {
  throw new Error('The pinned kid head topology changed');
}
const models = {kid:kid.scene, athlete:athlete.scene};
const profiles = anchors.profiles;
const textureLoader = new T.TextureLoader();
const textures = new Map(await Promise.all(catalog.items.map(async item => {
  const texture = await textureLoader.loadAsync('../' + item.svg);
  texture.colorSpace = T.SRGBColorSpace;
  return [item.id, texture];
})));
const attachments = Object.fromEntries(Object.entries(models).map(([id, root]) => [id, createAttachments(T, root, profiles[id], textures)]));
for (const root of Object.values(models)) {
  scene.add(root);
  root.updateMatrixWorld(true);
}

function selectCamera(size, body, yawDegrees = 16) {
  const side = size + (size <= 85 ? 20 : 54);
  renderer.setSize(side, side);
  const target = new T.Vector3(0, profiles[body].height * .50, 0);
  const yaw = yawDegrees * Math.PI / 180;
  camera.position.copy(target).add(new T.Vector3(Math.sin(yaw) * 12, 1.35, Math.cos(yaw) * 12));
  camera.lookAt(target);
  const targetHeight = profiles[body].cameraHeight * side / size;
  camera.left = -targetHeight / 2;
  camera.right = targetHeight / 2;
  camera.top = targetHeight / 2;
  camera.bottom = -targetHeight / 2;
  camera.updateProjectionMatrix();
}

const items = new Map(catalog.items.map(item => [item.id, item]));
window.wardrobe = {
  catalog,
  render({size=208, body='kid', yaw=11, id=null}={}) {
    for (const [key, root] of Object.entries(models)) root.visible = key === body;
    const item = items.get(id);
    const replaceHair = item?.slot === 'head' && item.kind === 'hair';
    kidHead.setDrawRange(0, replaceHair ? 1440 : Infinity);
    crop.visible = !replaceHair;
    attachments[body].wear(item, size);
    selectCamera(size, body, yaw);
    renderer.render(scene, camera);
    return renderer.domElement.toDataURL('image/png').split(',')[1];
  },
  inspect(body) {
    const root = models[body];
    const names = [];
    root.traverse(o => {
      const p = o.getWorldPosition(new T.Vector3()).toArray();
      names.push([o.name, o.type, p.map(n => +n.toFixed(3)), o.geometry?.boundingBox]);
    });
    return names;
  }
};
