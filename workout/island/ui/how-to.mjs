/** How-to demos without words (Codex package design/how-to-icons-v1, CC0; runtime copies in assets/how-to-v1).
 * A seven-year-old who does not read yet sees a 4.5-second looping touch demo before the first stage of each game and
 * before a stage that brings a new mechanic (the package's beforeStage map). Each demo plays two loops and the next one
 * follows; after the last the game starts. A big icon button skips at any time, a tap on the picture shows the next demo.
 * Each game/stage shows once (localStorage 'island.howTo.v1', apart from the island save). The game home and the
 * instructions card carry an icon button that plays all of the game's demos again.
 * In-game "first use" moments (beforeMechanic) are not wired to game events: their demos play in the replay.
 * catchCriminal has no demo in the package, so it shows nothing.
 * ?howTo=0 turns all of it off (no gate, no button: the v25.6 flow exactly); ?howTo=1 forces it on. */
export const HOWTO_GAMES=Object.freeze({"soccer": {"beforeStage": {"1": ["soccer-move", "soccer-shoot"]}, "beforeMechanic": {"firstPass": "soccer-pass", "firstDefending": "soccer-slide"}}, "streetSlam": {"beforeStage": {"1": ["hoops-shoot"]}, "beforeMechanic": {"firstPass": "hoops-pass", "firstDefending": "hoops-block"}}, "tennis": {"beforeStage": {"1": ["tennis-hit", "tennis-serve"], "3": ["tennis-lob"], "4": ["tennis-drop"]}, "beforeMechanic": {"firstServe": "tennis-serve", "firstLob": "tennis-lob", "firstDrop": "tennis-drop"}}, "islandRacing": {"beforeStage": {"1": ["racing-steer", "racing-brake"]}, "beforeMechanic": {"firstFullNitro": "racing-nitro", "firstAutomaticPit": "racing-pit"}}, "alpineRush": {"beforeStage": {"1": ["ski-lane", "ski-jump", "ski-duck"]}, "beforeMechanic": {"firstLowFence": "ski-jump", "firstOverheadBar": "ski-duck"}, "variants": {"league": {"beforeStage": {"1": ["ski-league-steer"]}, "beforeMechanic": {"firstBoostAvailable": "ski-league-boost", "firstRamp": "ski-league-trick"}}}}, "fireRescue": {"beforeStage": {"1": ["fire-approach", "fire-spray"], "3": ["fire-ladder"], "4": ["fire-moving"], "5": ["fire-spray", "fire-ladder"], "6": ["fire-sequence"], "7": ["fire-wind"]}, "beforeMechanic": {"firstLowWater": "fire-refill"}}, "alienDefense": {"beforeStage": {"1": ["alien-move", "alien-fire"], "5": ["alien-boss"]}, "beforeMechanic": {"firstVulcan": "alien-vulcan", "firstMissile": "alien-missile"}}, "navalDuel": {"beforeStage": {"1": ["naval-steer", "naval-aim"], "3": ["naval-air"], "5": ["naval-base"], "11": ["naval-torpedo"]}, "beforeMechanic": {"firstRadarTarget": "naval-lock"}}, "boarDefense": {"beforeStage": {"1": ["boar-aim", "boar-fire"], "5": ["boar-boss"]}, "beforeMechanic": {"firstAffordableGear": "boar-garage"}}});
export const HOWTO_LABELS=Object.freeze({"soccer-shoot": "גרירה, שחרור ובעיטה לשער", "soccer-move": "ריצה אל הכדור", "soccer-pass": "מסירה לחבר לקבוצה", "soccer-slide": "גלישה בהגנה", "hoops-shoot": "שחרור בירוק וקליעה לסל", "hoops-pass": "מסירה קצרה", "hoops-block": "קפיצה לחסימה", "tennis-hit": "חבטה כשהמחט בירוק", "tennis-serve": "הגשה בשתי הקשות", "tennis-lob": "הגבהה מעל היריב", "tennis-drop": "כדור קצר מעבר לרשת", "racing-steer": "היגוי עם המחוון", "racing-brake": "בלימה לפני סיבוב", "racing-nitro": "ניטרו בישורת", "racing-pit": "עצירה אוטומטית להחלפת צמיגים", "ski-lane": "החלקה ימינה למעבר נתיב", "ski-jump": "החלקה למעלה מעל גדר", "ski-duck": "החלקה למטה מתחת לקורה", "ski-league-steer": "היגוי בג׳ויסטיק דרך שער", "ski-league-boost": "האצה בכפתור הברק", "ski-league-trick": "סיבוב באוויר ונחיתה", "fire-approach": "נגיעה באש ונסיעה אליה", "fire-spray": "החזקת ריסוס עד כיבוי", "fire-refill": "נגיעה בברז ומילוי מים", "fire-ladder": "נגיעה בחלון והקשה על סולם", "fire-moving": "חילוץ מחלון משתנה", "fire-sequence": "חילוץ לפי סדר החלונות", "fire-wind": "הפעלת סולם שמתאזן ברוח", "alien-move": "הזזת החללית לצד כדי להתחמק", "alien-fire": "החזקת ירי רגיל", "alien-vulcan": "ירי מהיר עד התחממות", "alien-missile": "טיל מיוחד לאזור מסומן", "alien-boss": "טיל מול ספינת בוס", "naval-aim": "גרירה ושחרור של כפתור האש", "naval-steer": "השטה בג׳ויסטיק", "naval-lock": "נגיעה בספינה וירי אחרי נעילה", "naval-air": "ירי וולקן במטרה אווירית", "naval-base": "גרירה ושחרור נגד מבנה חוף", "naval-torpedo": "כפתור טורפדו מול צוללת", "boar-aim": "הזזת הכוונת עם הג׳ויסטיק", "boar-fire": "החזקת כפתור הירי הימני", "boar-garage": "בחירת ציוד במוסך", "boar-boss": "ירי מול בוס ומד החיים שלו"});
export const HOWTO_STORAGE_KEY='island.howTo.v1';
export const HOWTO_DEFAULT_ON=true;
export const HOWTO_LOOPS=2;
export const HOWTO_LOOP_SECONDS=4.5;
const param=(name,search)=>{try{return new URLSearchParams(search).get(name);}catch{return null;}};
export function howToOn(search=globalThis.location?.search||''){const v=param('howTo',search);if(v==='0')return false;if(v==='1')return true;return HOWTO_DEFAULT_ON;}
export const howToUrl=(id,base=import.meta.url)=>new URL(`../assets/how-to-v1/${id}.svg?v=island-v2-20261107-30`,base).href;
const entry=(gameId,league)=>{const g=HOWTO_GAMES[gameId];if(!g)return null;return league?g.variants?.league||null:g;};
export const howToKey=(gameId,stage,{league=false}={})=>`${gameId}${league?':league':''}:${Number(stage)||1}`;
/** Demo ids for this stage (empty when the stage brings nothing new). */
export function howToDemos(gameId,stage,{league=false}={}){return [...(entry(gameId,league)?.beforeStage?.[String(Number(stage)||1)]||[])];}
/** Every demo of a game, in stage order, then the first-use moments, then the ski league: what the replay button plays. */
export function howToAll(gameId){
 const out=[],g=HOWTO_GAMES[gameId];if(!g)return out;
 const add=e=>{if(!e)return;for(const s of Object.keys(e.beforeStage||{}).sort((a,b)=>a-b))out.push(...e.beforeStage[s]);out.push(...Object.values(e.beforeMechanic||{}));};
 add(g);add(g.variants?.league);return [...new Set(out)];
}
export const hasHowTo=gameId=>howToAll(gameId).length>0;
function readSeen(storage){try{const v=JSON.parse(storage?.getItem(HOWTO_STORAGE_KEY)||'[]');return Array.isArray(v)?v.filter(x=>typeof x==='string'):[];}catch{return [];}}
export function howToSeen(key,storage=globalThis.localStorage){return readSeen(storage).includes(key);}
export function markHowToSeen(key,storage=globalThis.localStorage){const seen=readSeen(storage);if(seen.includes(key))return;seen.push(key);try{storage?.setItem(HOWTO_STORAGE_KEY,JSON.stringify(seen.slice(-200)));}catch{}}
/** What to show before this stage now: the demos, or nothing when the flag is off, they were already seen or the stage has none. */
export function howToGate(gameId,stage,{league=false,storage=globalThis.localStorage,search}={}){
 if(!howToOn(search))return {ids:[],key:null};
 const key=howToKey(gameId,stage,{league}),ids=howToDemos(gameId,stage,{league});
 if(!ids.length||howToSeen(key,storage))return {ids:[],key};
 return {ids,key};
}
const NS='http://www.w3.org/2000/svg';
/* icons as element lists (no markup strings) */
const SKIP_ICON=[['path',{d:'M13 10L33 24 13 38Z',fill:'currentColor',stroke:'currentColor','stroke-width':3,'stroke-linejoin':'round'}],['rect',{x:35,y:10,width:5,height:28,rx:2,fill:'currentColor'}]];
const REPLAY_ICON=[['rect',{x:5,y:9,width:38,height:26,rx:5,fill:'none',stroke:'currentColor','stroke-width':3.2}],['path',{d:'M20 15.5L30 22 20 28.5Z',fill:'currentColor'}],['circle',{cx:35,cy:37,r:5.5,fill:'#ffd25a',stroke:'currentColor','stroke-width':2.4}],['path',{d:'M26 41h-8',stroke:'currentColor','stroke-width':3,'stroke-linecap':'round'}]];
function icon(doc,parts,size){
 const svg=doc.createElementNS(NS,'svg');svg.setAttribute('viewBox','0 0 48 48');svg.setAttribute('width',size);svg.setAttribute('height',size);svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');
 for(const [tag,attrs] of parts){const node=doc.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))node.setAttribute(k,String(v));svg.append(node);}
 return svg;
}
const CSS=`.howto-overlay{position:fixed;inset:0;z-index:90;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:max(10px,env(safe-area-inset-top)) max(10px,env(safe-area-inset-right)) max(10px,env(safe-area-inset-bottom)) max(10px,env(safe-area-inset-left));background:#0b2233f2;touch-action:manipulation}
.howto-frame{display:block;padding:0;border:3px solid #fff4ce;border-radius:18px;background:#123;overflow:hidden;width:min(92vw,calc((100dvh - 118px) * 16 / 9),760px);aspect-ratio:16/9;min-height:0;box-shadow:0 10px 30px #0009;cursor:pointer}
.howto-frame img{display:block;width:100%;height:100%;object-fit:contain;pointer-events:none;user-select:none}
.howto-bar{display:flex;align-items:center;gap:18px;direction:ltr}
.howto-dots{display:flex;gap:8px}.howto-dots i{width:12px;height:12px;border-radius:50%;background:#fff4ce55}.howto-dots i[data-on]{background:#ffd25a;box-shadow:0 0 0 3px #ffd25a55}
.howto-skip{display:grid;place-items:center;width:76px;height:64px;min-height:64px;padding:0;border:3px solid #fff4ce;border-radius:32px;background:linear-gradient(#4fc27a,#22834a);color:#fff;box-shadow:0 5px 0 #145a31,0 8px 18px #0007;cursor:pointer;animation:howto-pulse 1.6s ease-in-out infinite}
.howto-skip:active{transform:translateY(3px);box-shadow:0 2px 0 #145a31}
.howto-skip:focus-visible,.howto-frame:focus-visible,.howto-replay:focus-visible{outline:4px solid #ffd25a;outline-offset:3px}
@keyframes howto-pulse{50%{transform:scale(1.07)}}
@media (prefers-reduced-motion:reduce){.howto-skip{animation:none}}
.howto-replay{display:inline-grid;place-items:center;min-width:64px;min-height:56px;padding:4px 10px;border-radius:16px}`;
function installStyle(doc){if(!doc?.head||doc.querySelector('style[data-howto]'))return;const s=doc.createElement('style');s.dataset.howto='';s.textContent=CSS;doc.head.append(s);}
/** Full-screen demo player. `onDone(skipped)` runs once, after the last demo or on the skip button. Returns {close, overlay}. */
export function showHowTo({root=globalThis.document?.body,ids,onDone=()=>{},loops=HOWTO_LOOPS,replay=false,label='איך משחקים'}={}){
 const doc=root.ownerDocument||document;installStyle(doc);
 const overlay=doc.createElement('div');overlay.className='howto-overlay';overlay.dataset.howto=replay?'replay':'gate';overlay.dataset.howtoCount=String(ids.length);
 overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');overlay.setAttribute('aria-label',label);
 const frame=doc.createElement('button');frame.type='button';frame.className='howto-frame';frame.dataset.action='howto-next';
 const bar=doc.createElement('div');bar.className='howto-bar';const dots=doc.createElement('div');dots.className='howto-dots';dots.setAttribute('aria-hidden','true');
 for(let i=0;i<ids.length;i++)dots.append(doc.createElement('i'));
 const skip=doc.createElement('button');skip.type='button';skip.className='howto-skip';skip.dataset.action='howto-skip';skip.setAttribute('aria-label',replay?'סגירה':'דילוג');skip.append(icon(doc,SKIP_ICON,34));
 if(ids.length>1)bar.append(dots);bar.append(skip);overlay.append(frame,bar);
 let index=-1,timer=0,done=false;
 const finish=skipped=>{if(done)return;done=true;clearTimeout(timer);overlay.remove();onDone(skipped);};
 const show=i=>{
  clearTimeout(timer);if(done)return;
  /* the modal root was cleared under the player (closeModal elsewhere): stop quietly, no launch */
  if(index>=0&&!overlay.isConnected){done=true;return;}
  if(i>=ids.length)return finish(false);index=i;const id=ids[i];
  /* a new <img> per demo so its SMIL timeline starts at 0 */
  const img=doc.createElement('img');img.src=howToUrl(id);img.alt=HOWTO_LABELS[id]||'';img.width=320;img.height=180;img.decoding='async';img.draggable=false;img.dataset.demo=id;
  img.onerror=()=>{if(index===i)show(i+1);};frame.replaceChildren(img);frame.setAttribute('aria-label',HOWTO_LABELS[id]||label);overlay.dataset.demo=id;
  [...dots.children].forEach((d,k)=>{if(k===i)d.dataset.on='';else delete d.dataset.on;});
  timer=setTimeout(()=>show(i+1),loops*HOWTO_LOOP_SECONDS*1000);
 };
 frame.onclick=()=>show(index+1);skip.onclick=()=>finish(true);
 overlay.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();finish(true);}});
 root.append(overlay);show(0);queueMicrotask(()=>skip.focus());
 return {close:()=>finish(true),overlay};
}
/** Icon button (no caption) that plays every demo of the game again. */
export function howToButton(gameId,onClick,doc=globalThis.document){
 installStyle(doc);
 const b=doc.createElement('button');b.type='button';b.className='secondary-button howto-replay';b.dataset.action='howto-replay';b.dataset.gameId=gameId;b.setAttribute('aria-label','איך משחקים');b.title='איך משחקים';
 b.append(icon(doc,REPLAY_ICON,40));b.onclick=onClick;return b;
}
