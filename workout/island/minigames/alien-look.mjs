/**
 * v25.7: the "copper eclipse" look behind the aliens arena (Roy's pick from the Codex pack
 * codex/game-looks-v1, design/game-looks-v1/assets/aliens/copper-eclipse). Only the backdrop changes:
 * the vector sky (background.svg) and its tiled dust (texture.svg, 34% with a clear centre, as in the
 * pack preview) are rasterised once per canvas size into one bitmap and drawn as the first thing of
 * every frame. The effects sheet of the pack is not used: it is a frozen frame of explosions and shots
 * at fixed places, which in a live game would read as real shots.
 * Nothing else moves: ships, saucers, shots, collisions, the HUD and the lights stay as they are.
 * ?alienLook=0 keeps the earlier shader sky exactly (no file is requested, no code path changes).
 * Until both files are decoded, or if one fails, paint() answers false and the earlier sky is drawn.
 */
export const ALIEN_LOOK_FILES=Object.freeze({
 background:'../assets/alien-look-v1/copper-eclipse-background.svg',
 texture:'../assets/alien-look-v1/copper-eclipse-texture.svg',
});
export const ALIEN_LOOK_SIZE=Object.freeze({width:844,height:390,tile:160,tileHeight:96,textureOpacity:.34,maskFrom:.18,maskTo:.95});
const param=(name,search)=>{try{return new URLSearchParams(search).get(name);}catch{return null;}};
export function alienLookEnabled(search=globalThis.location?.search||''){return param('alienLook',search)!=='0';}

/** Cover fit of the 844x390 art into a w x h canvas: uniform scale, centred, no stretch. */
export function coverRect(w,h,{width,height}=ALIEN_LOOK_SIZE){
 const s=Math.max(w/width,h/height);return {s,x:(w-width*s)/2,y:(h-height*s)/2,w:width*s,h:height*s};
}

function loadImage(url){
 return new Promise((resolve,reject)=>{const img=new Image();img.decoding='async';img.onload=()=>resolve(img);img.onerror=()=>reject(Error('alien look: '+url));img.src=url;});
}

let shared=null;
/** One loader per page; null when the flag is off or there is no DOM (tests, workers). */
export function alienLook(options={}){
 const search=options.search??globalThis.location?.search??'';
 if(!alienLookEnabled(search))return null;
 if(options.fresh)shared=null;
 if(shared)return shared;
 const makeCanvas=options.createCanvas||(globalThis.document?(()=>document.createElement('canvas')):null);
 if(!makeCanvas||(!options.loadImage&&typeof globalThis.Image!=='function'))return null;
 const load=options.loadImage||loadImage,base=options.base||import.meta.url;
 let images=null,failed=false,cache=null,builds=0;
 const ready=Promise.all([load(new URL(ALIEN_LOOK_FILES.background,base).href),load(new URL(ALIEN_LOOK_FILES.texture,base).href)])
  .then(([background,texture])=>{images={background,texture};return true;}).catch(()=>{failed=true;return false;});
 function build(W,H){
  const c=cache||makeCanvas();c.width=W;c.height=H;const g=c.getContext('2d');const fit=coverRect(W,H);
  g.setTransform(1,0,0,1,0,0);g.globalAlpha=1;g.globalCompositeOperation='source-over';g.clearRect(0,0,W,H);
  g.drawImage(images.background,fit.x,fit.y,fit.w,fit.h);
  // The dust layer: tiles at the art's scale, 34%, fading in from the centre outwards (radial mask 18% -> 95%).
  const d=makeCanvas();d.width=W;d.height=H;const t=d.getContext('2d'),tw=ALIEN_LOOK_SIZE.tile*fit.s,th=ALIEN_LOOK_SIZE.tileHeight*fit.s;
  for(let y=0;y<H;y+=th)for(let x=0;x<W;x+=tw)t.drawImage(images.texture,x,y,tw,th);
  const rx=W/2*Math.SQRT2,ry=H/2*Math.SQRT2;t.globalCompositeOperation='destination-in';t.save();t.translate(W/2,H/2);t.scale(1,ry/rx);
  const mask=t.createRadialGradient(0,0,0,0,0,rx);mask.addColorStop(ALIEN_LOOK_SIZE.maskFrom,'rgba(0,0,0,0)');mask.addColorStop(ALIEN_LOOK_SIZE.maskTo,'rgba(0,0,0,1)');mask.addColorStop(1,'rgba(0,0,0,1)');
  t.fillStyle=mask;t.fillRect(-rx,-rx,rx*2,rx*2);t.restore();
  g.globalAlpha=ALIEN_LOOK_SIZE.textureOpacity;g.drawImage(d,0,0);g.globalAlpha=1;d.width=d.height=0;
  cache=c;builds++;
 }
 shared={ready,
  get state(){return failed?'failed':images?'ready':'loading';},
  /** Paints the backdrop over the whole canvas of p in device pixels. false = not painted (draw the earlier sky). */
  paint(p){
   if(!images||failed)return false;const c=p?.canvas;const W=c?.width|0,H=c?.height|0;if(!W||!H)return false;
   try{if(!cache||cache.width!==W||cache.height!==H)build(W,H);}catch{failed=true;return false;}
   p.save();p.setTransform(1,0,0,1,0,0);p.globalAlpha=1;p.globalCompositeOperation='source-over';p.drawImage(cache,0,0);p.restore();return true;
  },
  metrics(){return {look:'copper-eclipse',state:this.state,builds,size:cache?[cache.width,cache.height]:null};},
  /** Frees the bitmap when a session ends; the decoded images stay for the next session. */
  release(){if(cache){cache.width=cache.height=0;cache=null;}},
 };
 return shared;
}
