/** v25.16: "תודות ורישיונות" in the parent window behind `?credits=1` (Codex credits-screen-v1, design/credits-screen-v1/INTEGRATION.md).
 * Without the flag the parent window is unchanged (no button; the screen module, data and style are not loaded). The flag only decides whether the entry
 * appears in the menu: the screen opens from the parent window, which is reached only through the hold gate. The screen
 * module (ui/credits/credits.mjs) and the data (data/credits.json) are identical copies of the pack's files; the style
 * is the pack's credits.css scoped to `.island-credits`. Back returns to the parent window with focus on the credits
 * button; closing the parent window keeps the host's own focus return (the gate button). */
export function creditsEnabled(search=globalThis.location?.search||''){
  return new URLSearchParams(search).get('credits')==='1';
}
const language=()=>(globalThis.document?.documentElement?.lang||'he').toLowerCase().startsWith('en')?'en':'he';
let entriesPromise=null;
const loadEntries=()=>entriesPromise||=fetch(new URL('../data/credits.json?v=island-v2-20261107-41',import.meta.url).href)
  .then(r=>{if(!r.ok)throw new Error('credits');return r.json();}).catch(error=>{entriesPromise=null;throw error;});
// The style is awaited (load or error) so the first open does not show the screen unstyled.
let stylePromise=null;
function ensureStyle(doc){
  if(stylePromise)return stylePromise;
  const css=doc.createElement('link');css.rel='stylesheet';css.dataset.islandCredits='';
  css.href=new URL('./credits/credits.css?v=island-v2-20261107-41',import.meta.url).href;
  stylePromise=new Promise(resolve=>{css.onload=css.onerror=()=>resolve();setTimeout(resolve,3000);});
  doc.head.append(css);
  return stylePromise;
}
/** Adds the entry button to the parent window's controls. `label` is the Hebrew button text. Returns the button or null. */
export function addCreditsEntry(modal,controls,{search,label='תודות ורישיונות',doc=globalThis.document}={}){
  if(!creditsEnabled(search)||!modal||!controls||!doc)return null;
  const entry=doc.createElement('button');entry.type='button';entry.className='secondary-button';entry.dataset.action='credits';entry.textContent=label;
  entry.onclick=async()=>{
    let entries;
    try{entries=await loadEntries();}catch{return;}
    const {renderCredits}=await import('./credits/credits.mjs?v=island-v2-20261107-41');
    await ensureStyle(doc);
    if(modal.querySelector('.island-credits')||!modal.isConnected)return; // a second tap while loading, or the window was closed
    const hidden=[...modal.children].filter(node=>!node.hidden&&!node.classList.contains('modal-close'));
    for(const node of hidden)node.hidden=true;
    const box=doc.createElement('div');box.className='island-credits';modal.append(box);
    const back=()=>{box.remove();for(const node of hidden)node.hidden=false;entry.focus();};
    renderCredits(box,entries,{language:language(),onBack:back});
  };
  controls.insertBefore(entry,controls.querySelector('.danger-button')||null);
  return entry;
}
