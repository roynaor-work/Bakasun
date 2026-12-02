/** Sports HUD "arena board" (?sportsHud=1, off by default): the Codex design sports-hud-redesign-v1, direction "arena" only,
 * for basketball (streetSlam) and soccer. One pointer-transparent layer inside .game-stage: the score board (score 38 px,
 * clock 21 px, shot clock with a triangle when low, quarter/half steps, fouls and possession), the stamina/special status,
 * the stage objective (soccer) and the timing/power gauge above the action buttons with the aim arrow. Icons and digits only;
 * the Hebrew names live in ARIA. The game's own buttons, stick and listeners stay; sports-hud.css restyles and moves them
 * (pause to the top right) under .game-screen[data-sports-hud=v1]. Nothing here reads or changes the engine. */

import {meterModel} from './hoops-v250.mjs';

export const sportsHudOn=(search=globalThis.location?.search??'')=>new URLSearchParams(search).get('sportsHud')==='1';
export const sportsHudCss=new URL('./sports-hud.css',import.meta.url).href;

/** Basketball: the board, status and gauge from the snapshot the session's hud() already reads. `clock` is its formatted clock,
 * `rim` the attacking rim of the child's team ({x,y,z}), `project` the view's world-to-screen. */
export function hoopsHudModel(s,me,{clock,balance,rim,project,special}){
 const shooting=!!(me&&me.act==='shoot'&&me.hasBall&&me.shotHeld);let gauge=null;
 if(shooting){
  const rel=balance.anim[me.shotType==='ft'?'freethrow':me.shotType]?.release||0.8,m=meterModel(me.actT,rel,balance.shot);
  // copy each point at once: the view may hand back the same vector for both calls
  let aim=null;if(project&&rim){const p=project(me.x,1.25,me.z),a=p&&p.visible!==false?{x:p.x,y:p.y}:null,q=project(rim.x,rim.y,rim.z),b=q&&q.visible!==false?{x:q.x,y:q.y}:null;aim=aimAngle(a,b);}
  gauge={kind:'timing',value:m.marker,good:m.yellow,ideal:m.green,aim};
 }
 return {score:s.score,fouls:s.teamFouls,possession:s.possession,clock,
  period:{count:4,current:Math.min(4,s.quarter),overtime:s.overtime||0},
  shotClock:{text:String(Math.ceil(s.shotClock)),low:s.shotClock<=5,hidden:!s.shotClockOn&&s.phase==='live'},
  energy:me?{value:me.boost??me.energy,locked:!!me.boostLocked||!!me.exhausted}:{value:1,locked:false},
  special:special&&s.special?{value:s.special.v,ready:!!s.special.ready}:null,gauge};
}

/** Soccer: the design controls contract with the pause slot anchored to the top right (its inline !important placement
 * comes from this contract). A copy; every other slot is untouched. */
export function sportsHudSoccerContract(data){
 const controls=data?.controls;if(!controls?.layouts)return data;
 const layouts=Object.fromEntries(Object.entries(controls.layouts).map(([name,layout])=>[name,!layout.slots?.pause?layout:{...layout,slots:{...layout.slots,pause:{...layout.slots.pause,anchor_x:'right'}}}]));
 return {...data,controls:{...controls,layouts}};
}

/** Soccer: the same from the model state the session's updateHud() reads; `screenPoint` is the view's projection. */
export function soccerHudModel(s,{score,clock,objective,balance,screenPoint,pitch}){
 let gauge=null;const kind=s.charging?s.chargeKind:null;
 if(kind==='shot'||kind==='pass'){
  const seconds=kind==='shot'?balance.physics.chargeSeconds:balance.passing.chargeSeconds;let aim=null;
  if(kind==='shot'&&screenPoint&&s.ball&&pitch){const a={...screenPoint(s.ball.x,.1,s.ball.z)},b={...screenPoint(s.attackDir*pitch.length/2,1,0)};if(a.front!==false&&b.front!==false)aim=aimAngle(a,b);}
  gauge={kind:'power',pass:kind==='pass',value:Math.min(1,s.charge/seconds),aim};
 }
 return {score,clock,period:{count:2,current:s.half===2?2:1,overtime:0},objective,
  energy:{value:s.sprint.value/s.sprint.capacity,locked:!!s.sprint.locked},special:null,gauge};
}

const ICONS={
 clock:'<circle cx="16" cy="17" r="11"/><path d="M16 11v6l4 2M12 2h8"/>',
 shotclock:'<path d="M8 4h16M8 28h16M10 4v5l6 7-6 7v5M22 4v5l-6 7 6 7v5M12 24h8"/>',
 alert:'<path d="m16 4 13 23H3zM16 12v7m0 4v.2"/>',
 bolt:'<path d="M18 3 7 18h8l-1 11 11-16h-8z" fill="currentColor" stroke="none"/>',
 lock:'<rect x="7" y="14" width="18" height="13" rx="3"/><path d="M11 14V9a5 5 0 0 1 10 0v5m-5 5v3"/>',
 spark:'<path d="m16 3 2.8 9.2L28 16l-9.2 3.2L16 29l-3.2-9.8L4 16l8.8-3.8z"/>',
 flag:'<path d="M8 28V5m0 1c6-5 10 5 17 1v12c-7 4-11-6-17-1"/>',
 aim:'<circle cx="16" cy="16" r="10"/><path d="M16 3v7m0 12v7M3 16h7m12 0h7"/><circle cx="16" cy="16" r="2" fill="currentColor" stroke="none"/>',
 vector:'<path d="m16 5 8 21-8-4-8 4z" fill="currentColor" stroke="none"/>',
};

const pct=v=>`${(Math.max(0,Math.min(1,v))*100).toFixed(1)}%`;

/** Screen angle for the aim arrow: atan2(dx,-dy) in degrees (x right, y down); null when the points are missing or the same. */
export function aimAngle(from,to){
 if(!from||!to||!Number.isFinite(from.x+from.y+to.x+to.y))return null;
 const dx=to.x-from.x,dy=to.y-from.y;if(Math.hypot(dx,dy)<4)return null;
 return Math.round(Math.atan2(dx,-dy)*180/Math.PI);
}

export function mountSportsHud({stage,screen,sport,doc=stage.ownerDocument,signal,cssHref}){
 const el=(tag,cls,attrs)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(attrs)for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);return n;};
 const icon=(name,cls='')=>{const s=doc.createElementNS('http://www.w3.org/2000/svg','svg');s.setAttribute('class',('sh-icon '+cls).trim());s.setAttribute('viewBox','0 0 32 32');s.setAttribute('aria-hidden','true');s.setAttribute('focusable','false');s.innerHTML=ICONS[name];return s;};
 const link=el('link');link.rel='stylesheet';link.href=cssHref;link.dataset.sportsHudStyle='';screen.append(link);
 screen.dataset.sportsHud='v1';
 const hoops=sport==='hoops';
 const hud=el('div','sh-hud',{dir:'rtl','data-sport':sport,'data-direction':'arena'});
 // ---- board
 const board=el('div','sh-board',{role:'group','aria-label':'לוח תוצאות'});
 const team=(cls,name)=>{const t=el('span','sh-team '+cls,{role:'group','aria-label':name});const score=el('bdi','sh-score',{dir:'ltr'});score.textContent='0';t.append(el('i','sh-team-mark',{'aria-hidden':'true'}),score);let state=null,poss=null,fouls=[];
  if(hoops){state=el('span','sh-team-state',{'aria-hidden':'true'});poss=el('i','sh-possession',{'data-active':'false'});state.append(poss);for(let k=0;k<5;k++){const f=el('i');f.dataset.used='false';fouls.push(f);state.append(f);}t.append(state);}
  return {t,score,poss,fouls,name};};
 const home=team('sh-home','הקבוצה שלי'),away=team('sh-away','הקבוצה היריבה');
 const period=el('div','sh-period',{role:'img'}),steps=[];
 const clockline=el('div','sh-clockline'),clock=el('span','sh-clock',{role:'group','aria-label':'שעון משחק'}),clockText=el('bdi','',{dir:'ltr'});clock.append(icon('clock'),clockText);clockline.append(clock);
 let shot=null,shotText=null,shotIcon=null;
 if(hoops){shot=el('span','sh-shotclock',{role:'group','data-low':'false'});shotIcon=icon('shotclock');shotText=el('bdi','',{dir:'ltr'});shot.append(shotIcon,shotText);clockline.append(shot);}
 board.append(home.t,period,clockline,away.t);
 // ---- objective (soccer stage goal), status (stamina, special), gauge (timing or power) with the aim arrow
 const objective=el('div','sh-objective',{role:'group'}),objText=el('bdi','',{dir:'ltr'});objective.append(icon('flag'),el('span','',{'aria-hidden':'true'}),objText);objective.hidden=true;
 const status=el('div','sh-status');
 const energy=el('span','sh-energy',{role:'meter','aria-label':'סיבולת ספרינט','aria-valuemin':'0','aria-valuemax':'100','data-locked':'false'}),energyTrack=el('span','sh-status-track'),energyFill=el('i');energyTrack.append(energyFill);const energyIcon=icon('bolt');energy.append(energyIcon,energyTrack);
 const special=el('span','sh-special-status',{role:'meter','aria-label':'מהלך מיוחד','aria-valuemin':'0','aria-valuemax':'100','data-ready':'false'}),specialTrack=el('span','sh-status-track'),specialFill=el('i');specialTrack.append(specialFill);special.append(icon('spark'),specialTrack);special.hidden=true;
 status.append(energy,special);
 const gauge=el('div','sh-gauge');gauge.hidden=true;
 const aim=el('span','sh-aim',{role:'img','aria-label':hoops?'כיוון אל הסל':'כיוון אל השער'}),vector=icon('vector','sh-vector');aim.append(icon('aim','sh-reticle'),vector);
 const meter=el('span','sh-gauge-meter',{role:'meter','aria-valuemin':'0','aria-valuemax':'100'}),linear=el('span','sh-linear',{'aria-hidden':'true'});
 const good=el('i','sh-zone sh-zone-good'),ideal=el('i','sh-zone sh-zone-ideal');linear.append(el('i','sh-track'),good,ideal,el('i','sh-marker'));meter.append(linear);gauge.append(aim,meter);
 hud.append(board,objective,status,gauge);stage.append(hud);
 const last=new Map(),set=(node,key,value,apply)=>{const k=node;const prev=last.get(k)?.[key];if(prev===value)return;if(!last.has(k))last.set(k,{});last.get(k)[key]=value;apply(value);};
 const text=(node,v)=>set(node,'t',v,x=>{node.textContent=x;});
 const data=(node,k,v)=>set(node,'d'+k,v,x=>{node.dataset[k]=x;});
 const attr=(node,k,v)=>set(node,'a'+k,v,x=>{node.setAttribute(k,x);});
 const prop=(node,k,v)=>set(node,'p'+k,v,x=>{node.style.setProperty(k,x);});
 const hide=(node,v)=>set(node,'h',v,x=>{node.hidden=x;});
 function setSteps(count,current){
  if(steps.length!==count){period.replaceChildren();steps.length=0;for(let i=0;i<count;i++){const s=el('i');steps.push(s);period.append(s);}}
  steps.forEach((s,i)=>data(s,'step',i<current-1?'done':i===current-1?'current':'next'));
 }
 function update(m){
  text(home.score,String(m.score[0]));text(away.score,String(m.score[1]));
  if(hoops){
   for(const [i,t] of [[0,home],[1,away]]){const n=m.fouls?.[i]??0;t.fouls.forEach((f,k)=>data(f,'used',String(k<n)));data(t.poss,'active',String(m.possession===i));attr(t.t,'aria-label',`${t.name}, ${n} עבירות${m.possession===i?', מחזיקה בכדור':''}`);}
  }
  const count=m.period.count,current=Math.min(count,m.period.current);setSteps(count,current);
  attr(period,'aria-label',m.period.overtime?`הארכה ${m.period.overtime}`:hoops?`רבע ${current} מתוך ${count}`:`מחצית ${current} מתוך ${count}`);data(period,'ot',String(m.period.overtime||0));
  text(clockText,m.clock);
  if(shot){hide(shot,!m.shotClock||m.shotClock.hidden);if(m.shotClock&&!m.shotClock.hidden){text(shotText,m.shotClock.text);const low=String(!!m.shotClock.low);data(shot,'low',low);set(shot,'icon',low,x=>{shotIcon.innerHTML=ICONS[x==='true'?'alert':'shotclock'];});attr(shot,'aria-label',`שעון זריקה, ${m.shotClock.text} שניות`);}}
  hide(objective,!m.objective);if(m.objective){const o=m.objective;text(objText,`${Math.min(o.current,o.target)}/${o.target}`);attr(objective,'aria-label',`יעד השלב ${Math.min(o.current,o.target)} מתוך ${o.target}`);data(objective,'complete',String(!!o.complete));}
  const ev=Math.round((m.energy?.value??1)*100);prop(energyFill,'--sh-value',ev+'%');attr(energy,'aria-valuenow',String(ev));const locked=String(!!m.energy?.locked);data(energy,'locked',locked);set(energy,'icon',locked,x=>{energyIcon.innerHTML=ICONS[x==='true'?'lock':'bolt'];});
  hide(special,!m.special);if(m.special){const sv=Math.round(m.special.value*100);prop(specialFill,'--sh-value',sv+'%');attr(special,'aria-valuenow',String(sv));data(special,'ready',String(!!m.special.ready));}
  const g=m.gauge;hide(gauge,!g);
  if(g){
   data(gauge,'kind',g.kind);prop(meter,'--sh-value',pct(g.value));attr(meter,'aria-valuenow',String(Math.round(g.value*100)));
   attr(meter,'aria-label',g.kind==='timing'?'תזמון שחרור הזריקה':g.pass?'עוצמת מסירה':'עוצמת בעיטה');
   hide(good,!g.good);hide(ideal,!g.ideal);
   if(g.good){prop(good,'--sh-start',pct(g.good[0]));prop(good,'--sh-span',pct(g.good[1]-g.good[0]));}
   if(g.ideal){prop(ideal,'--sh-start',pct(g.ideal[0]));prop(ideal,'--sh-span',pct(g.ideal[1]-g.ideal[0]));}
   hide(vector,g.aim==null);if(g.aim!=null)prop(vector,'--sh-angle',g.aim+'deg');
  }
 }
 function dispose(){hud.remove();link.remove();if(screen.dataset.sportsHud==='v1')delete screen.dataset.sportsHud;}
 signal?.addEventListener('abort',dispose,{once:true});
 return {update,dispose,root:hud};
}
