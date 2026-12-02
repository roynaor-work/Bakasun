/** v25.10 leak fixes (design/soak-leaks-v1): soccer kept every closed match's WebGL renderer reachable,
 * alien defense kept its closed contexts, street slam left its game context open.
 * `?leakFix=0` = the behaviour before the fixes. No DOM needed: in node the fixes are on. */
export function leakFixEnabled(search=globalThis.location?.search){
  try{return new URLSearchParams(search||'').get('leakFix')!=='0';}catch{return true;}
}
export const LEAK_FIX=leakFixEnabled();

/** three.js gives every Sprite one module-level quad; each renderer that draws it registers a dispose
 * listener on it that is never removed, so the closed renderer stays reachable. Gives `sprite` a quad
 * owned by the caller instead (one per `holder`, registered through `track` so the session disposes it). */
export function ownSpriteQuad(sprite,holder,track=x=>x){
  if(!LEAK_FIX)return sprite;
  sprite.geometry=holder.quad??=track(sprite.geometry.clone());
  return sprite;
}
