// Assist lives on the current match. No ages, accounts, changes to the league
// ladder, extra points or forced goals. A mode change takes effect on resume.
export const MODES = Object.freeze([
  {key:'easy', label:'קל', pace:.82, hint:'שני כפתורים ועזרה בתזמון'},
  {key:'normal', label:'רגיל', pace:1, hint:'כל הכפתורים בקצב רגיל'},
  {key:'hard', label:'אתגר', pace:1.12, hint:'קצב מהיר ושליטה מלאה'}
]);
const byName = key => MODES.find(m=>m.key===key) || MODES[0];

export function assistKick(input,state,balance) {
  if (state.phase!=='playing' || state.mode!=='attack' || state.ball.owner!==state.controlled ||
      input.kickAim?.manual || input.passHeld || input.tap) return input;
  // A real press has to start the shot. Extend a short tap only while the
  // same player still has the ball and the model is charging that shot.
  if (state.charging && state.chargeKind==='shot' && state.charge<balance.physics.chargeSeconds*.47)
    input.kickHeld=true;
  if (input.kickHeld || state.chargeKind==='shot') {
    const dx=state.attackDir*balance.pitch.length/2-state.ball.x, dz=-state.ball.z;
    const length=Math.hypot(dx,dz)||1;
    input.kickAim={x:dx/length,z:dz/length,manual:false};
  }
  return input;
}

export function assistBasket(input,snapshot,anim) {
  if (input.shootCancel || snapshot.phase!=='live') return input;
  const p=snapshot.players.find(p=>p.id===snapshot.controlled);
  if (!p?.shotHeld || !p.hasBall || p.act!=='shoot') return input;
  const timing=anim[p.shotType]?.release;
  // Release an already started jumper at the top of its arc. The normal
  // defence, distance, skill and outcome calculations still decide the shot.
  if (Number.isFinite(timing)) input.shootUp=p.actT>=timing-1/120;
  return input;
}

export function ballModes(storage) {
  const selected = new Map();
  return function attach(id,dialog) {
    if (id!=='soccer' && id!=='streetSlam') return;
    const key='sportMode.'+id;
    let saved=selected.get(id);
    if(!saved)try { saved=storage.getItem(key); } catch {}
    let mode=byName(saved);
    dialog.dataset.sportMode=mode.key;
    const api={
      get guided(){return mode.key==='easy';},
      get pace(){return mode.pace;},
      get difficulty(){return mode.key;},
      soccer(input,state,balance){
        return api.guided ? assistKick(input,state,balance) : input;
      },
      hoops(input,snapshot,balance){
        return api.guided ? assistBasket(input,snapshot,balance.anim) : input;
      },
      arrange(nodes,w,h,layout){
        api.layout=layout;
        if(!api.guided)return;
        const size=Math.round(Math.min(98, Math.max(74,Math.min(w,h)*.239)));
        for(const [node,primary] of [[nodes.primary,true],[nodes.secondary,false]]){
          const width=primary?size:Math.round(size*.81);
          const values={left:'auto',top:'auto',width:width+'px',height:width+'px',
            right:'calc('+ (primary?12:size+24) +'px + env(safe-area-inset-right,0px))',
            bottom:'calc(16px + env(safe-area-inset-bottom,0px))'};
          for(const [prop,value] of Object.entries(values)) node.style.setProperty(prop,value,'important');
        }
      },
      pause(card) {
        const doc=card.ownerDocument, bar=doc.createElement('div'), hint=doc.createElement('p');
        bar.className='ball-modes';bar.setAttribute('role','group');bar.setAttribute('aria-label','רמת משחק');
        hint.className='ball-hint';hint.setAttribute('role','status');
        const refresh=()=>{
          for(const b of bar.children)b.setAttribute('aria-pressed',String(b.dataset.mode===mode.key));
          hint.textContent=mode.hint;
        };
        for (const [index,option] of MODES.entries()){
          const b=doc.createElement('button');
          b.type='button';b.dataset.mode=option.key;
          const meter=doc.createElement('i');
          meter.setAttribute('aria-hidden','true');
          for(let n=0;n<3;n++){
            const step=doc.createElement('i');
            if(n<=index) step.className='active';
            meter.append(step);
          }
          b.append(meter,option.label);
          b.addEventListener('click',()=>{
            if(mode===option)return;
            mode=option;
            dialog.dataset.sportMode=mode.key;
            selected.set(id,mode.key);
            try{storage.setItem(key,mode.key);}catch{}
            api.layout?.();
            refresh();
          });
          bar.append(b);
        }
        refresh();card.append(bar,hint);
      }
    };
    return api;
  };
}
