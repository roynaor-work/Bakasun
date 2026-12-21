// Separate opt-in entry point. Only the small tile module precedes the first choice.
import {catalog,el,button,icon,gameTile} from './cards.mjs?v=island-v2-20261107-43';

const query=new URLSearchParams(location.search);
const root=document.querySelector('#interface');
if(query.getAll('gamesHome').at(-1)!=='1')location.replace(new URL('../../../island/',import.meta.url));
else boot().catch(error=>{
  console.error(error);
  const message=el('div','gh-retry','לא הצלחנו לפתוח את המשחקים');
  const retry=el('a','','לנסות שוב');
  retry.href=location.href;
  message.append(retry);
  root.replaceChildren(message);
  retry.focus();
});

function earlyMenu(){
  const tiles=new Map();
  const header=el('header','gh-head gh-first');
  const grid=el('section','gh-grid');
  grid.dataset.view='games';
  grid.setAttribute('aria-label','בחירת משחק');
  const caption=el('span','','משחקים');
  caption.setAttribute('role','status');
  const cancel=button('','ביטול',()=>select(null));
  cancel.textContent='ביטול';
  header.append(icon('pad'),caption);
  let queued=null,run;
  function select(id){
    if(run)return run(id);
    tiles.get(queued)?.removeAttribute('data-queued');
    queued=id;
    if(!id){
      caption.textContent='משחקים';
      cancel.remove();
      return;
    }
    const card=tiles.get(id);
    card.dataset.queued='';
    caption.textContent='טוענים '+card.querySelector('.gh-label').textContent+'…';
    header.append(cancel);
  }
  for(const item of catalog){
    const tile=gameTile(item,select);
    tiles.set(item.id,tile);
    grid.append(tile);
  }
  root.replaceChildren(header,grid);
  return {tiles,grid,header,connect(start,enabled){
    run=start;
    if(!queued)return;
    tiles.get(queued)?.removeAttribute('data-queued');
    if(enabled.has(queued)&&!document.hidden)start(queued);
  }};
}

async function boot(){
  document.documentElement.dataset.gamesHome='1';
  // The module graph alone exceeds the default resource timing buffer. Keep
  // room for the game's own loading counter, without sending any metrics.
  performance.setResourceTimingBufferSize?.(2500);
  const early=earlyMenu();
  const data=import('../../engine/load-data.mjs?v=island-v2-20261107-43').then(m=>m.loadData(undefined,undefined,{parallel:true}));
  const strings=fetch(new URL('../../data/strings.he.json?v=island-v2-20261107-43',import.meta.url)).then(r=>{
    if(!r.ok)throw Error('strings');
    return r.json();
  });
  const [prepared,labels,{createTranslator},{installUiIcons},{startGamesHome}]=await Promise.all([
    data,strings,import('../../ui/translate.mjs?v=island-v2-20261107-43'),
    import('../../ui/ui-icons.mjs?v=island-v2-20261107-43'),import('./start.mjs?v=island-v2-20261107-43')
  ]);
  installUiIcons();
  await startGamesHome({root,t:createTranslator(labels),query,early,prepared});
  window.__islandBooted=true;
}
