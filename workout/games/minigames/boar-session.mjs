import {DATA_VERSION} from '../release.mjs?v=island-v2-20261107-43';
import { pinBoarResults } from '../ui/kid-ux-result.mjs?v=island-v2-20261107-43';

/** A local frame preserves the original game's CSS, Three.js and campaign.
 * The island still owns fullscreen, Back, visibility, pause, mute and exit. */
export function runBoarSession(ctx) {
  let disposed=false,paused=false,ready=false,frame,bridge,error=null,timeout,observer;
  const listeners=[];
  const listen=(node,type,fn)=>{node.addEventListener(type,fn);listeners.push(()=>node.removeEventListener(type,fn));};
  const muted=()=>{try{return globalThis.localStorage?.getItem('island.sound')==='off';}catch{return false;}};
  const syncSound=()=>bridge?.setMuted(muted());
  const session={
    setPaused(value){paused=Boolean(value);bridge?.setPaused(paused);syncSound();if(bridge&&!paused)frame.contentWindow?.focus();},
    dispose(){
      if(disposed)return;disposed=true;clearTimeout(timeout);observer?.disconnect();
      for(const remove of listeners)remove();
      try{bridge?.dispose();}catch{}
      if(frame){frame.src='about:blank';frame.remove();}
      ctx.canvas?.removeAttribute('hidden');ctx.controls?.removeAttribute('hidden');
      ctx.dialog?.classList.remove('boar-game-screen');
    },
    get snapshot(){return {ready,paused,disposed,error,campaign:bridge?.snapshot||null};}
  };
  if(!ctx.canvas)return session;
  const doc=ctx.canvas.ownerDocument,stage=ctx.canvas.parentElement;
  frame=doc.createElement('iframe');frame.className='boar-game-frame';
  frame.title='אי החזירים — הגנת החווה';frame.setAttribute('allow','autoplay; fullscreen');
  const url=new URL('./boar-island/index.html',import.meta.url);url.searchParams.set('v',DATA_VERSION);url.searchParams.set('island','1');
  {const v=new URLSearchParams(globalThis.location?.search).get('boarsLevels');if(v==='0'||v==='20')url.searchParams.set('boarsLevels',v);}
  // v25.5 open stages: every level of the campaign can be picked (`?openStages=0` on the island restores the locks). A level played early keeps the campaign progress as it is.
  if(new URLSearchParams(globalThis.location?.search).get('openStages')!=='0')url.searchParams.set('openStages','1');
  // Forward F's kill switches into the embedded campaign, including when launched from the island URL.
  {const q=new URLSearchParams(globalThis.location?.search);for(const key of ['phoneFixes','phoneFixF'])if(q.has(key))url.searchParams.set(key,q.get(key));}
  const urlFlags=new URLSearchParams(globalThis.location?.search);
  if(urlFlags.getAll('gamesHome').at(-1)==='1')url.searchParams.set('gamesHome','1');
  // v25.3 quiet UI: the frame hides its words in battle unless the island URL says ?quietUi=0
  if(urlFlags.get('quietUi')==='0')url.searchParams.set('quietUi','0');
  const kidValue=urlFlags.get('kidUx'),selected=kidValue?.split(',')||[];
  const boarFlags=['024','025','026'].filter(id=>kidValue==='1'||selected.includes(id));
  if(boarFlags.length)url.searchParams.set('kidUx',boarFlags.join(','));
  if(urlFlags.get('dev')==='1')url.searchParams.set('qa','1');
  if(new URLSearchParams(globalThis.location?.search).get('boar')==='v1')url.searchParams.set('boar','v1');
  // 30/11/2026 `?boarBalance=1` on the island URL: the Codex difficulty patch for the 40 stages (boar-island/levels.mjs). Off by default.
  if(new URLSearchParams(globalThis.location?.search).get('boarBalance')==='1')url.searchParams.set('boarBalance','1');
  // v25.12 render quality: `?renderQ=1|low|mid|high` on the island URL reaches the frame (render-quality-games-wire.mjs); absent = nothing added
  {const v=new URLSearchParams(globalThis.location?.search).get('renderQ');if(v)url.searchParams.set('renderQ',v);}
  // 11/11/2026 kill switch: `?boarFire=v20` on the island URL restores the v20 touch layout and firing paths inside the frame.
  if(new URLSearchParams(globalThis.location?.search).get('boarFire')==='v20')url.searchParams.set('boarFire','v20');
  if(new URLSearchParams(globalThis.location?.search).get('boarHud')==='v20')url.searchParams.set('boarHud','v20');
  if(new URLSearchParams(globalThis.location?.search).get('boarStick')==='v20')url.searchParams.set('boarStick','v20');
  // 14/11/2026: `?boarAim=v23` (the v23 stick, no v24 aim help) and `?boarAim=axes` (the per-axis speeds before QA 3) reach the frame too.
  {const aim=new URLSearchParams(globalThis.location?.search).get('boarAim');if(aim==='v23'||aim==='axes')url.searchParams.set('boarAim',aim);}
  // 14/11/2026 v24.1: `?boarAim=v24` (the v24 stick, before the v24.1 sensitivity) and `?boarFx=v24` (the v24 tracers and four sounds) reach the frame too.
  {const q=new URLSearchParams(globalThis.location?.search);if(q.get('boarAim')==='v24')url.searchParams.set('boarAim','v24');if(q.get('boarFx')==='v24')url.searchParams.set('boarFx','v24');}
  // QA only: `?adapt=1` on the island URL keeps the game's adaptive resolution running under `?qa=1` (it is off there by default), to measure re-size hitches.
  if(new URLSearchParams(globalThis.location?.search).get('adapt')==='1')url.searchParams.set('adapt','1');
  const failed=()=>{if(disposed)return;error='reason.gameStart';ctx.warning.hidden=false;ctx.warning.textContent=ctx.t('boar.loadError');};
  listen(frame,'load',()=>{
    if(disposed)return;
    bridge=frame.contentWindow?.__boarIsland;
    if(!bridge?.ready){failed();return;}
    clearTimeout(timeout);error=null;ready=true;ctx.warning.hidden=true;
    bridge.onExit=()=>ctx.cancel();
    pinBoarResults(frame.contentDocument,bridge.onExit);
    bridge.onPause=()=>ctx.dialog.querySelector('[data-action=game-pause]')?.click();
    // Adaptive ease (`?adaptiveEase=1` only): each stage attempt in the frame takes one enemy hit-point scale from the island and reports back.
    if(ctx.adaptive)bridge.adaptiveStart=base=>ctx.adaptive.raw(base);
    bridge.setPaused(paused);syncSound();if(!paused)frame.contentWindow.focus();
    // simple city (`?simpleCity=1`): straight into the next wave of the frame's own campaign save (no home or stage picker); garage and buying stay for adults
    if(ctx.simpleCity)bridge.startCampaign?.();
  });
  listen(frame,'error',failed);
  const toggle=ctx.dialog.querySelector('.sound-toggle');
  if(toggle){
    observer=new MutationObserver(syncSound);observer.observe(toggle,{attributes:true,childList:true,subtree:true});
  }
  listen(ctx.dialog,'click',event=>{
    if(['game-sound','game-pause-sound'].includes(event.target.closest('button')?.dataset.action))queueMicrotask(syncSound);
  });
  listen(doc.defaultView,'storage',event=>{if(event.key==='island.sound')syncSound();});
  ctx.dialog.classList.add('boar-game-screen');ctx.canvas.hidden=true;ctx.controls.hidden=true;
  // v25.3 quiet UI: the shell's pause button keeps its drawing and loses its caption over the battle (the frame hides its own words, style.css)
  if(urlFlags.get('quietUi')!=='0'&&ctx.dialog.dataset){ctx.dialog.dataset.quietUiB='';const quietStyle=doc.createElement('style');quietStyle.textContent='.game-screen.game-screen.boar-game-screen[data-quiet-ui-b] .game-header .game-pause::after{display:none!important}';stage.append(quietStyle);}
  ctx.status.textContent='';frame.src=url.href;stage.append(frame);
  timeout=setTimeout(()=>{if(!ready)failed();},60000);
  return session;
}
