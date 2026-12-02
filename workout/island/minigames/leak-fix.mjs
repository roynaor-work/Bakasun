/** v25.10 leak fixes (design/soak-leaks-v1): soccer kept every closed match's WebGL renderer reachable,
 * alien defense kept its closed contexts, street slam left its game context open.
 * `?leakFix=0` = the behaviour before the fixes. No DOM needed: in node the fixes are on. */
import {Sprite} from '../vendor/three.module.js';

export function leakFixEnabled(search=globalThis.location?.search){
  try{return new URLSearchParams(search||'').get('leakFix')!=='0';}catch{return true;}
}
export const LEAK_FIX=leakFixEnabled();

/** v25.11: hands a closed game's WebGL context back once. Skipped when the context is already lost (a second
 * loseContext only logs a GL error) and never throws during cleanup. `?leakFix=0` = the earlier direct call. */
export function loseContext(renderer){
  if(!renderer)return;
  if(!LEAK_FIX){renderer.forceContextLoss?.();return;}
  try{const gl=renderer.getContext?.();if(!gl?.isContextLost?.())renderer.forceContextLoss?.();}catch{/* cleanup only */}
}

/** three.js gives every Sprite one module-level quad; each renderer that draws it registers a dispose
 * listener on it that is never removed, so the closed renderer stays reachable. Gives `sprite` a quad
 * owned by the caller instead (one per `holder`, registered through `track` so the session disposes it). */
export function ownSpriteQuad(sprite,holder,track=x=>x){
  if(!LEAK_FIX)return sprite;
  sprite.geometry=holder.quad??=track(sprite.geometry.clone());
  return sprite;
}

/** v25.11: the same quad ownership for game modules that only have the scene at hand (one quad per scene, kept in a
 * WeakMap so it goes with the scene). The game's own scene cleanup disposes it with the sprites; the module-level
 * quad that the city also draws is no longer disposed (or kept registered) by a game renderer. */
const sceneQuads=new WeakMap();
export function sceneSpriteQuad(sprite,scene){
  if(!LEAK_FIX||!scene||!sprite?.geometry)return sprite;
  let quad=sceneQuads.get(scene);
  if(!quad){quad=sprite.geometry.clone();sceneQuads.set(scene,quad);}
  sprite.geometry=quad;
  return sprite;
}

/** For effect modules that take three.js as a parameter and import nothing: after they built their sprites, the
 * caller moves every sprite still on the module-level quad onto the scene's own quad. */
let sharedQuad;
export function adoptSceneSprites(scene){
  if(!LEAK_FIX||!scene)return scene;
  sharedQuad??=new Sprite().geometry;
  scene.traverse(o=>{if(o.isSprite&&o.geometry===sharedQuad)sceneSpriteQuad(o,scene);});
  return scene;
}
