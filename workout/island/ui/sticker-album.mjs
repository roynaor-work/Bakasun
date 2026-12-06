// Sticker album (v25.12, `?stickerAlbum=1`, off by default). Wires the Codex package sticker-album-v1 (runtime copy in
// assets/sticker-album-v1: the 60 stickers, the 6 pages, achievements.json, animation.css and the reference evaluator, unchanged).
// app.mjs imports this module only with the flag. What it adds: one round button next to the map controls that opens the album;
// stickers the saved game already earns wait in a tray, the child picks one and touches its marked place on the page.
// Storage: its own key `island.stickerAlbum.v1` = {version:1, earnedIds, placedIds}, sticker ids only (no dates, no counters);
// island.v1 and every other key are only read. No text on the stickers or pages, no timers, no draws, no purchases.
import {eligibleIds} from '../assets/sticker-album-v1/eligibility.mjs?v=island-v2-20261107-39';
import {readOpenStars} from '../kids-tonight.mjs?v=island-v2-20261107-39';

export const ALBUM_KEY='island.stickerAlbum.v1';
const BASE=new URL('../assets/sticker-album-v1/',import.meta.url);
export const stickerAlbumOn=(search=globalThis.location?.search)=>{
  try{return typeof search==='string'&&new URLSearchParams(search).get('stickerAlbum')==='1';}catch{return false;}
};

/** The stored album, cleaned: known ids only, no duplicates, placed ⊆ earned. A broken or missing value is an empty album. */
export function readAlbum(storage,known){
  let raw=null;try{raw=JSON.parse(storage.getItem(ALBUM_KEY)||'null');}catch{}
  const ids=list=>[...new Set((Array.isArray(list)?list:[]).filter(id=>typeof id==='string'&&(!known||known.has(id))))];
  const earnedIds=raw?.version===1?ids(raw.earnedIds):[];
  const placedIds=raw?.version===1?ids(raw.placedIds).filter(id=>earnedIds.includes(id)):[];
  return {version:1,earnedIds,placedIds};
}
/** Union of what was already recognised and what the save earns now (earned stickers are never taken back). */
export function mergeEarned(album,eligible){
  const earnedIds=[...new Set([...album.earnedIds,...eligible])];
  return {version:1,earnedIds,placedIds:album.placedIds.filter(id=>earnedIds.includes(id))};
}
/** Placing is safe to call twice; only an earned, not yet placed sticker changes the album. */
export function placeSticker(album,id){
  if(!album.earnedIds.includes(id)||album.placedIds.includes(id))return album;
  return {...album,placedIds:[...album.placedIds,id]};
}
export function writeAlbum(storage,album){
  try{storage.setItem(ALBUM_KEY,JSON.stringify({version:1,earnedIds:album.earnedIds,placedIds:album.placedIds}));return true;}catch{return false;}
}
const same=(a,b)=>a.earnedIds.length===b.earnedIds.length&&a.placedIds.length===b.placedIds.length;

function stylesheets(doc){
  if(doc.head.querySelector('link[data-sticker-album]'))return;
  for(const href of [new URL('../assets/sticker-album-v1/animation.css?v=island-v2-20261107-39',import.meta.url).href,new URL('./sticker-album.css?v=island-v2-20261107-39',import.meta.url).href]){
    const css=doc.createElement('link');css.rel='stylesheet';css.dataset.stickerAlbum='';css.href=href;doc.head.append(css);
  }
}
const img=(doc,src,alt='')=>{const n=doc.createElement('img');n.src=new URL(src,BASE).href;n.alt=alt;n.draggable=false;n.decoding='async';return n;};

export async function installStickerAlbum({ui,engine,cityAccess,storage=globalThis.localStorage,doc=globalThis.document,fetchJson=url=>fetch(url).then(r=>{if(!r.ok)throw new Error('album');return r.json();})}){
  const manifest=await fetchJson(new URL('achievements.json?v=island-v2-20261107-39',BASE).href);
  stylesheets(doc);
  const known=new Set(manifest.stickers.map(s=>s.id));
  const pages=new Map(manifest.pages.map(p=>[p.id,p]));
  const refresh=()=>{
    const before=readAlbum(storage,known);
    let eligible=[];try{eligible=eligibleIds(manifest,engine.state,readOpenStars(storage));}catch{}
    const album=mergeEarned(before,eligible);
    if(!same(before,album))writeAlbum(storage,album);
    return album;
  };
  const open=doc.createElement('button');open.type='button';open.className='city-map-button sticker-album-open';open.dataset.action='sticker-album';
  open.setAttribute('aria-label','אלבום המדבקות');open.append(img(doc,'stickers/soccer/ball.svg'));
  const dot=()=>{const album=refresh();open.dataset.fresh=String(album.earnedIds.some(id=>!album.placedIds.includes(id)));};
  open.onclick=()=>show(manifest.pages[0].id);
  (cityAccess?.controls||ui.root).append(open);dot();
  let pending=0;const unsubscribe=engine.subscribe?.(()=>{clearTimeout(pending);pending=setTimeout(dot,400);});

  function show(pageId,justPlaced=null,selected=null){
    if(engine.isMinigameActive?.())return;
    const album=refresh(),page=pages.get(pageId)||manifest.pages[0];
    const dialog=ui.openModal('app.title','app.title');dialog.classList.add('sticker-album');dialog.dataset.stickerAlbum=page.id;
    const heading=dialog.querySelector('h2');heading.textContent='';heading.append(img(doc,'stickers/soccer/ball.svg','אלבום המדבקות'));
    dialog.querySelector('.modal-subtitle')?.remove();
    const waiting=s=>album.earnedIds.includes(s.id)&&!album.placedIds.includes(s.id);
    const tabs=doc.createElement('nav');tabs.className='sticker-album-tabs';tabs.setAttribute('aria-label','עמודי האלבום');
    for(const p of manifest.pages){
      const tab=doc.createElement('button');tab.type='button';tab.className='sticker-album-tab';tab.dataset.page=p.id;tab.setAttribute('aria-label',p.labelHe);
      tab.setAttribute('aria-pressed',String(p.id===page.id));
      tab.dataset.fresh=String(manifest.stickers.some(s=>s.page===p.id&&waiting(s)));
      const cover=manifest.stickers.find(s=>s.id===p.coverStickerId);tab.append(img(doc,cover.asset));
      tab.onclick=()=>show(p.id);tabs.append(tab);
    }
    const board=doc.createElement('div');board.className='sticker-album-board';board.style.aspectRatio=`${page.width} / ${page.height}`;
    board.append(img(doc,page.asset));
    const rows=manifest.stickers.filter(s=>s.page===page.id);
    for(const s of rows){
      const {cx,cy,width,height}=s.position;
      const place=node=>{node.style.left=`${100*(cx-width/2)/page.width}%`;node.style.top=`${100*(cy-height/2)/page.height}%`;node.style.width=`${100*width/page.width}%`;node.style.height=`${100*height/page.height}%`;return node;};
      if(album.placedIds.includes(s.id)){
        const n=place(doc.createElement('span'));n.className='sticker-album-slot';n.dataset.sticker=s.id;n.dataset.state='placed';
        const pic=img(doc,s.asset,s.labelHe);if(s.id===justPlaced)pic.classList.add('sticker-press');n.append(pic);board.append(n);
      }else if(selected===s.id){
        const n=place(doc.createElement('button'));n.type='button';n.className='sticker-album-slot';n.dataset.sticker=s.id;n.dataset.state='target';
        n.setAttribute('aria-label',s.labelHe);
        n.onclick=()=>{const next=placeSticker(refresh(),s.id);writeAlbum(storage,next);dot();show(page.id,s.id);};
        board.append(n);queueMicrotask(()=>n.focus({preventScroll:true}));
      }
    }
    const tray=doc.createElement('div');tray.className='sticker-album-tray';tray.setAttribute('role','group');tray.setAttribute('aria-label','מדבקות להדבקה');
    for(const s of rows.filter(waiting)){
      const pick=doc.createElement('button');pick.type='button';pick.className='sticker-album-pick';pick.dataset.sticker=s.id;
      pick.setAttribute('aria-label',s.labelHe);pick.setAttribute('aria-pressed',String(selected===s.id));pick.append(img(doc,s.asset));
      pick.onclick=()=>show(page.id,null,selected===s.id?null:s.id);tray.append(pick);
    }
    tray.hidden=!tray.children.length;
    dialog.append(tabs,board,tray);
    if(!selected&&!justPlaced)queueMicrotask(()=>tabs.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true}));
    return dialog;
  }
  return {show,refresh,dispose(){clearTimeout(pending);unsubscribe?.();open.remove();}};
}
