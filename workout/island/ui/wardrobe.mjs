// Wardrobe (v25.12, `?wardrobe=1`, off by default). Wires the Codex package avatar-wardrobe-v1 (runtime copy in
// assets/avatar-wardrobe-v1: wardrobe.json, anchors.json and the 38 item SVGs, unchanged; the preview sprites stay in design/).
// app.mjs imports this module only with the flag. One round button next to the map controls opens the wardrobe: the city
// avatar turns in the existing preview canvas, the items of one category are shown as pictures with their price in island
// coins; the base look is free and always there. Coins are spent through the existing balance (engine.state.money and
// engine.save(), the way equipment and repairs spend them), so the save schema does not change. What is owned and worn lives
// in its own key `island.wardrobe.v1` = {version:1, owned:[ids], worn:{head, accessory, shoes, ball}}. Worn items are
// bone-local decals on the city avatar (Head, Hand_R, Foot_L/R, Ball), as in the package's attachments example.
// No timers, offers, draws or reminders; nothing is bought without a second press on the price.
import * as T from '../vendor/three.module.js';

export const WARDROBE_KEY='island.wardrobe.v1';
export const SLOTS=Object.freeze(['head','accessory','shoes','ball']);
const BASE=new URL('../assets/avatar-wardrobe-v1/',import.meta.url);
export const wardrobeOn=(search=globalThis.location?.search)=>{
  try{return typeof search==='string'&&new URLSearchParams(search).get('wardrobe')==='1';}catch{return false;}
};

/** Stored wardrobe, cleaned against the catalogue: known ids only, worn ⊆ owned and in its own slot. */
export function readWardrobe(storage,items){
  let raw=null;try{raw=JSON.parse(storage.getItem(WARDROBE_KEY)||'null');}catch{}
  const byId=new Map((items||[]).map(i=>[i.id,i]));
  const owned=raw?.version===1&&Array.isArray(raw.owned)?[...new Set(raw.owned.filter(id=>typeof id==='string'&&byId.has(id)))]:[];
  const worn={};for(const slot of SLOTS){const id=raw?.version===1?raw.worn?.[slot]:null;worn[slot]=owned.includes(id)&&byId.get(id).slot===slot?id:null;}
  return {version:1,owned,worn};
}
export function writeWardrobe(storage,state){
  try{storage.setItem(WARDROBE_KEY,JSON.stringify({version:1,owned:state.owned,worn:state.worn}));return true;}catch{return false;}
}
/** Buying: only a known, not yet owned item, never during a game, never below zero. The wardrobe key is written first, then the coins
 * leave through the ordinary save; a wardrobe that cannot be written costs nothing. */
export function buyItem({engine,storage,items,state,id}){
  const item=items.find(i=>i.id===id);
  if(!item||!Number.isSafeInteger(item.priceCoins)||item.priceCoins<=0)return {ok:false,reason:'reason.invalid'};
  if(state.owned.includes(id))return {ok:true,state};
  if(engine.isMinigameActive?.())return {ok:false,reason:'reason.gameBusy'};
  if(!(engine.state.money>=item.priceCoins))return {ok:false,reason:'reason.money'};
  const next={...state,owned:[...state.owned,id],worn:{...state.worn,[item.slot]:id}};
  if(!writeWardrobe(storage,next))return {ok:false,reason:'reason.storage'};
  engine.state.money-=item.priceCoins;engine.save();
  return {ok:true,state:next};
}
export function wearItem(state,items,slot,id){
  if(!SLOTS.includes(slot))return state;
  if(id!==null&&!(state.owned.includes(id)&&items.find(i=>i.id===id)?.slot===slot))return state;
  return {...state,worn:{...state.worn,[slot]:id}};
}

/** Decals on the city avatar's bones (one per worn slot), after design/avatar-wardrobe-v1/tools/attachments.mjs. */
export function createAvatarDressing(profile,{loader=new T.TextureLoader()}={}){
  const textures=new Map(),parts=[];let root=null,shoes=[];
  const texture=item=>{
    if(!textures.has(item.id)){const t=loader.load(new URL(item.svg,BASE).href);t.colorSpace=T.SRGBColorSpace;textures.set(item.id,t);}
    return textures.get(item.id);
  };
  const mat=map=>new T.MeshBasicMaterial({map,alphaTest:.04,transparent:true,side:T.DoubleSide,depthWrite:true,toneMapped:false});
  const add=(bone,geometry,map,center)=>{const node=root.getObjectByName(bone);if(!node)return null;const part=new T.Mesh(geometry,mat(map));part.position.fromArray(center);part.name='wardrobe-v1';node.add(part);parts.push(part);return part;};
  const decal=(config,map,bone=config.bone,mirror=false)=>{
    const [w,h]=config.size,geo=new T.PlaneGeometry(w,h,12,1),{position,uv}=geo.attributes;
    for(let i=0;i<position.count;i++){const u=uv.getX(i);position.setZ(i,-w*(config.curve??.64)*(u-.5)**2);if(mirror)uv.setX(i,1-u);}
    const part=add(bone,geo,map,config.center);if(!part)return;
    part.rotation.z=(config.roll||0)*(mirror?-1:1);if(config.bones&&mirror)part.position.x*=-1;
  };
  function clear(){
    for(const p of parts.splice(0)){p.removeFromParent();p.geometry.dispose();p.material.dispose();}
    for(const s of shoes)s.visible=true;
  }
  function dress(target,worn){
    if(root!==target){clear();root=target;shoes=(profile.shoes.surfaces||[]).map(n=>root?.getObjectByName(n)).filter(Boolean);}
    clear();if(!root)return 0;
    for(const item of worn){
      const map=texture(item);
      if(item.slot==='shoes'){profile.shoes.bones.forEach((bone,i)=>decal(profile.shoes,map,bone,i===0));for(const s of shoes)s.visible=false;}
      else if(item.slot==='ball'){
        const spec=profile.ball[item.sport],r=spec.diameter/2,geo=new T.SphereGeometry(r,32,20),{position,uv}=geo.attributes;
        for(let i=0;i<position.count;i++)uv.setXY(i,.5+.45*position.getX(i)/r,.5+.45*position.getY(i)/r);
        const bone=spec.bone??profile.ball.bone,anchor=root.getObjectByName(bone);
        if(!anchor){geo.dispose();continue;}
        if(bone==='Ball'){anchor.updateMatrix();const part=new T.Mesh(geo,mat(map));part.name='wardrobe-v1';part.position.copy(new T.Vector3().fromArray(spec.center).applyMatrix4(anchor.matrix));anchor.parent.add(part);parts.push(part);}
        else add(bone,geo,map,spec.center);
      }else decal(item.slot==='head'?(item.kind==='hat'?profile.hat??profile.head:profile.head):profile[item.kind],map);
    }
    return parts.length;
  }
  return {dress,clear,dispose(){clear();for(const t of textures.values())t.dispose();textures.clear();}};
}

function stylesheet(doc){
  if(doc.head.querySelector('link[data-wardrobe]'))return;
  const css=doc.createElement('link');css.rel='stylesheet';css.dataset.wardrobe='';css.href=new URL('./wardrobe.css?v=island-v2-20261107-41',import.meta.url).href;doc.head.append(css);
}
const img=(doc,src,alt='')=>{const n=doc.createElement('img');n.src=new URL(src,BASE).href;n.alt=alt;n.draggable=false;n.decoding='async';return n;};
const CATEGORY=Object.freeze({head:'assets/head/top-knot.svg',accessory:'assets/accessory/band-stripe.svg',shoes:'assets/shoes/high-top.svg',ball:'assets/ball/pitch-panels.svg'});
const CATEGORY_LABEL=Object.freeze({head:'שיער וכובעים',accessory:'צמידים וסרטי ראש',shoes:'נעליים',ball:'כדורים'});

export async function installWardrobe({ui,engine,cityAccess,storage=globalThis.localStorage,doc=globalThis.document,fetchJson=url=>fetch(url).then(r=>{if(!r.ok)throw new Error('wardrobe');return r.json();})}){
  const [catalogue,anchors]=await Promise.all([fetchJson(new URL('wardrobe.json?v=island-v2-20261107-41',BASE).href),fetchJson(new URL('anchors.json?v=island-v2-20261107-41',BASE).href)]);
  stylesheet(doc);
  const items=catalogue.items,byId=new Map(items.map(i=>[i.id,i]));
  const dressing=createAvatarDressing(anchors.profiles.kid);
  let state=readWardrobe(storage,items),dressed=null;
  const apply=()=>{const root=ui.view?.avatar?.root;if(!root)return false;dressed=root;dressing.dress(root,SLOTS.map(s=>byId.get(state.worn[s])).filter(Boolean));return true;};
  // The avatar model loads with the city; dress it once it is there (and again if the view ever replaces it).
  const watch=setInterval(()=>{const root=ui.view?.avatar?.root;if(root&&root!==dressed)apply();},500);apply();
  const open=doc.createElement('button');open.type='button';open.className='city-map-button wardrobe-open';open.dataset.action='wardrobe';
  open.setAttribute('aria-label','הארון');open.append(img(doc,'assets/shoes/high-top.svg'));
  open.onclick=()=>show('head');
  (cityAccess?.controls||ui.root).append(open);

  function show(slot,confirmId=null){
    if(engine.isMinigameActive?.())return;
    state=readWardrobe(storage,items);
    const dialog=ui.openModal('app.title','app.title');dialog.classList.add('wardrobe');dialog.dataset.wardrobe=slot;
    const heading=dialog.querySelector('h2');heading.textContent='';heading.append(img(doc,'assets/shoes/high-top.svg','הארון'));
    dialog.querySelector('.modal-subtitle')?.remove();
    const preview=doc.createElement('canvas');preview.className='wardrobe-preview';preview.setAttribute('aria-hidden','true');
    const coins=doc.createElement('p');coins.className='wardrobe-coins';coins.setAttribute('aria-label',`${Math.floor(engine.state.money)} מטבעות`);
    coins.append(img(doc,'../ui-icons-v2/normal/coin.svg'),Object.assign(doc.createElement('bdi'),{textContent:Math.floor(engine.state.money).toLocaleString('he-IL')}));
    const tabs=doc.createElement('nav');tabs.className='wardrobe-tabs';tabs.setAttribute('aria-label','חלקי הארון');
    for(const s of SLOTS){const tab=doc.createElement('button');tab.type='button';tab.className='wardrobe-tab';tab.dataset.slot=s;tab.setAttribute('aria-label',CATEGORY_LABEL[s]);tab.setAttribute('aria-pressed',String(s===slot));tab.append(img(doc,CATEGORY[s]));tab.onclick=()=>show(s);tabs.append(tab);}
    const grid=doc.createElement('div');grid.className='wardrobe-grid';grid.setAttribute('role','group');grid.setAttribute('aria-label',CATEGORY_LABEL[slot]);
    const base=doc.createElement('button');base.type='button';base.className='wardrobe-item wardrobe-base';base.dataset.item='';base.setAttribute('aria-label','בלי');
    base.setAttribute('aria-pressed',String(state.worn[slot]===null));base.onclick=()=>{state=wearItem(state,items,slot,null);writeWardrobe(storage,state);apply();show(slot);};grid.append(base);
    for(const item of items.filter(i=>i.slot===slot)){
      const owned=state.owned.includes(item.id),b=doc.createElement('button');b.type='button';b.className='wardrobe-item';b.dataset.item=item.id;
      b.dataset.owned=String(owned);b.setAttribute('aria-pressed',String(state.worn[slot]===item.id));b.append(img(doc,item.svg));
      if(owned){b.setAttribute('aria-label',item.nameHe);b.onclick=()=>{state=wearItem(state,items,slot,item.id);writeWardrobe(storage,state);apply();show(slot);};}
      else{
        const price=doc.createElement('span');price.className='wardrobe-price';price.append(img(doc,'../ui-icons-v2/normal/coin.svg'),Object.assign(doc.createElement('bdi'),{textContent:String(item.priceCoins)}));b.append(price);
        const afford=engine.state.money>=item.priceCoins;b.dataset.afford=String(afford);b.setAttribute('aria-label',`${item.nameHe}, ${item.priceCoins} מטבעות`);
        if(confirmId===item.id){b.dataset.confirm='true';b.setAttribute('aria-label',`${item.nameHe}: לקנות ב-${item.priceCoins} מטבעות`);}
        b.disabled=!afford;
        b.onclick=()=>{if(confirmId!==item.id)return show(slot,item.id);const r=buyItem({engine,storage,items,state,id:item.id});if(r.ok){state=r.state;apply();}else ui.toast?.(r.reason);show(slot);};
      }
      grid.append(b);
    }
    dialog.append(preview,coins,tabs,grid);
    ui.view?.attachAvatarPreview?.(preview);
    queueMicrotask(()=>(grid.querySelector('[data-confirm="true"]')||tabs.querySelector('[aria-pressed="true"]'))?.focus({preventScroll:true}));
    return dialog;
  }
  return {show,apply,state:()=>state,dispose(){clearInterval(watch);dressing.dispose();open.remove();}};
}
