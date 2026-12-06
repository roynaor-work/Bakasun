// Game transitions (v25.12, `?gameTransitions=1`, off by default). Wires the Codex package game-transitions-v1
// (runtime copy in assets/game-transitions-v1, unchanged) around the existing game flow without editing it:
// app.mjs imports this module only with the flag and hands in the ActivityInterface and the IslandInterface.
// The wrappers call the original method first and only add a picture layer afterwards; the layers are aria-hidden,
// take no input, animate transform and opacity only, and the package itself skips enter/count/back under
// prefers-reduced-motion (load and reward are then static). The nine HOWTO games only; catchCriminal and any other id
// keep the existing path. Nothing is written to any storage.
import {createTransitions,GAME_COLORS} from '../assets/game-transitions-v1/transitions.mjs?v=island-v2-20261107-39';
import {loadState} from './load-rescue.mjs?v=island-v2-20261107-39';

export const transitionsOn=(search=globalThis.location?.search)=>{
  try{return typeof search==='string'&&new URLSearchParams(search).get('gameTransitions')==='1';}catch{return false;}
};
export const isTransitionGame=id=>typeof id==='string'&&Object.hasOwn(GAME_COLORS,id);
/** Stars and "a prize was really received" from a normal result (no league / drill / bonus paths). */
export function rewardOf(result){
  const stars=Math.max(0,Math.min(3,Math.floor(Number(result?.stars)||0)));
  return {stars,hasReward:Number(result?.money)>0||Number(result?.parts)>0||Boolean(result?.certificate)};
}

function stylesheet(doc){
  if(doc.head.querySelector('link[data-game-transitions]'))return;
  const css=doc.createElement('link');css.rel='stylesheet';css.dataset.gameTransitions='';
  css.href=new URL('../assets/game-transitions-v1/transitions.css?v=island-v2-20261107-39',import.meta.url).href;
  const own=doc.createElement('link');own.rel='stylesheet';own.dataset.gameTransitions='host';
  own.href=new URL('./game-transitions.css?v=island-v2-20261107-39',import.meta.url).href;
  doc.head.append(css,own);
}
function hostIn(parent,kind){
  const host=parent.ownerDocument.createElement('div');host.className='gt-host';host.dataset.gtHost=kind;host.setAttribute('aria-hidden','true');
  parent.append(host);return host;
}

export function installGameTransitions({games,ui,doc=globalThis.document,pollMs=150}){
  stylesheet(doc);
  const root=ui.modalRoot;let origin=null,originAt=0,run=null;
  // The card the child pressed, measured before the menu is replaced by the game screen.
  const remember=event=>{
    const target=event.target instanceof Element?event.target:null;if(!target||!root.contains(target))return;
    const art=target.closest('[data-game]')?.querySelector('.adventure-emblem')
      ||target.closest('.modal')?.querySelector('.adventure-game-hero .ik-opening, .adventure-game-hero .adventure-emblem')
      ||target.closest('button');
    const rect=art?.getBoundingClientRect?.();if(rect?.width>0&&rect?.height>0){origin=rect;originAt=performance.now();}
  };
  doc.addEventListener('pointerdown',remember,{capture:true,passive:true});
  doc.addEventListener('click',remember,{capture:true,passive:true});

  const launch=games.launch;
  games.launch=function(id,...rest){
    const before=this.shell;
    const out=launch.call(this,id,...rest);
    const shell=this.shell,dialog=shell?.dialog;
    if(!isTransitionGame(id)||!shell||shell===before||!dialog?.isConnected||dialog.dataset.game!==id)return out;
    run?.abort();const controller=run=new AbortController(),{signal}=controller;
    const anchor=performance.now()-originAt<4000?origin:null;origin=null;
    const host=hostIn(shell.stage,'enter'),fx=createTransitions(host,{enabled:true});
    let timer=0;
    signal.addEventListener('abort',()=>{clearInterval(timer);fx.clear();host.remove();},{once:true});
    const session=()=>this.current?.session;
    const count=()=>{
      // 3-2-1 inside the shell's own countdown window (timing, pause and inert stay the shell's); only its two dots give way.
      if(!shell.countdownOverlay?.isConnected||shell.disposed)return;
      const countHost=hostIn(dialog,'count'),fxCount=createTransitions(countHost,{enabled:true});
      const shown=fxCount.show('count',{game:id,hold:true});
      if(!countHost.querySelector('.gt-layer')){countHost.remove();return;}
      dialog.dataset.gtCount='true';
      const done=()=>{clearInterval(wait);fxCount.clear();countHost.remove();delete dialog.dataset.gtCount;};
      const wait=setInterval(()=>{if(!shell.countdownOverlay?.isConnected||shell.disposed||!dialog.isConnected)done();},pollMs);
      void shown.finished;
    };
    // While the iris opens, the shell's countdown veil gives way (opacity only; it stays in the reading order).
    const entering=fx.show('enter',{game:id,origin:anchor,signal});
    if(host.querySelector('.gt-layer'))dialog.dataset.gtEnter='true';
    void entering.finished.then(()=>{
      delete dialog.dataset.gtEnter;
      if(signal.aborted||!dialog.isConnected)return controller.abort();
      count();
      if(loadState(session())!=='loading')return controller.abort();
      const loading=fx.show('load',{game:id,signal});
      timer=setInterval(()=>{
        const state=dialog.isConnected&&this.shell===shell?loadState(session()):'gone';
        if(state==='loading')return;
        if(state==='ready')loading.setProgress(1);
        controller.abort();
      },pollMs);
    });
    return out;
  };

  const showResult=games.showResult;
  games.showResult=function(id,eventId,result,...rest){
    const out=showResult.call(this,id,eventId,result,...rest);
    if(!isTransitionGame(id))return out;
    const dialog=root.querySelector(`[data-result="${id}"]`),panel=dialog?.querySelector('.ik-result-wrap')||dialog?.querySelector('.game-result');
    if(!dialog||!panel)return out;
    const host=doc.createElement('div');host.className='gt-host gt-reward-host';host.dataset.gtHost='reward';host.setAttribute('aria-hidden','true');
    panel.before(host);
    createTransitions(host,{enabled:true}).show('reward',{game:id,...rewardOf(result),hold:true});
    return out;
  };

  // Back to the city: only when the game screen or its result closes and nothing else opens in the same task.
  let backHost=null,backFx=null;
  const closeModal=ui.closeModal;
  ui.closeModal=function(...args){
    const leaving=root.querySelector('.game-screen[data-game], [data-result]');
    const id=leaving?.dataset.game||leaving?.dataset.result;
    run?.abort();
    const out=closeModal.apply(this,args);
    if(isTransitionGame(id))queueMicrotask(()=>{
      if(root.children.length)return;
      if(!backHost?.isConnected){backHost=hostIn(doc.body,'back');backHost.classList.add('gt-back-host');backFx=createTransitions(backHost,{enabled:true});}
      const controller=new AbortController();
      const watch=new MutationObserver(()=>{if(root.children.length)controller.abort();});watch.observe(root,{childList:true});
      void backFx.show('back',{game:id,signal:controller.signal}).finished.then(()=>watch.disconnect());
    });
    return out;
  };

  return {dispose(){
    run?.abort();backFx?.clear();backHost?.remove();
    doc.removeEventListener('pointerdown',remember,{capture:true});doc.removeEventListener('click',remember,{capture:true});
    games.launch=launch;games.showResult=showResult;ui.closeModal=closeModal;
  }};
}
