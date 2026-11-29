// Behaviour proof v25.5 (29/11/2026, after Roy's phone notes of 22/11 on aliens, racing and ships; fixed in v24.9, v25.2 and v25.4, and a QA scan
// could neither reproduce nor cover them). A real browser through the island shell: Chromium as a phone (844x390, hasTouch, isMobile, SwiftShader
// WebGL), real touch through CDP Input.dispatchTouchEvent, Playwright's clock for the frames. The games are only read, never driven from inside.
// PROOF=aliens   stage ALIEN_STAGE (1), default equipment, the whole stage (up to ALIEN_SECONDS of game time): the stick follows a laser token, else
//                the fullest column; the cannon is held and the Vulcan is held in turns. Every frame, per round (cannon, wing, Vulcan): the ships it hit,
//                whether the laser bonus ran when it was fired, and whether its centre went into the DRAWN disc of a ship (alien-view.mjs: pixels =
//                min(cap, radius*2*H/480*1.65)) and came out above it while flying (through on the screen). Per wave: laser seconds, lit beam seconds,
//                chip seconds; the beam's pixels on the canvas; screenshots of plain fire, the beam and the chip.
// PROOF=speech   speechSynthesis.speak, SpeechSynthesisUtterance, new Audio, HTMLMediaElement.play and AudioBufferSourceNode.start (with the file it
//                was decoded from) are counted, each call with the phase it happened in: the opening card, play, the result card. Every game is
//                started from its opening card and played by a child-like finger for SPEECH_SECONDS of game time (every button on the game screen in
//                turn, taps on the field); ships play a whole battle (to the result or NAVAL_SECONDS). SPEECH_GAMES limits the list. SPEECH_QUERY adds a query.
// PROOF=racing   a whole race (RACE_STAGE, default 10: tight corners) with the pilot of racing-v24-9-touch-browser.mjs (gas, wheel, the drift finger in the
//                corners, the brake before them) and, once, the car set down 330 m before the end of the stop lap so it drives into the pit lane. Every
//                frame: every visible text of the game screen (where, what), tyre words outside the pit lane, any message over the road; screenshots at the
//                pit stop, a real drift, an overtake, the braking before a corner.
// Run: PLAYWRIGHT_MODULE=/opt/node22/lib/node_modules/playwright/index.js CHROMIUM_PATH=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome \
//      PROOF=aliens|speech|racing node workout/island/tests/behavior-proof-v25-5-browser.mjs
// Reports: workout/island/verification/behavior-proof-v25-5/<proof>.json and frames/.
import {verify} from './night-browser.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const PROOF=process.env.PROOF||'aliens',QUERY=process.env.PROOF_QUERY||'';
const dir=fileURLToPath(new URL('../verification/behavior-proof-v25-5/',import.meta.url)),framesDir=dir+'frames/';await mkdir(framesDir,{recursive:true});
const T0=Date.now(),say=m=>console.error(`[${Math.round((Date.now()-T0)/1000)}s] ${m}`);
const fails=[];const check=(ok,text)=>{if(!ok)fails.push(text);console.log((ok?'PASS ':'FAIL ')+text);};
const save=(name,data)=>writeFile(dir+name+'.json',JSON.stringify(data,null,1)+'\n');

/** In the page: the counters for speech and every sound that starts, each with its phase. */
function installSpeechSpy(){
 if(window.__proof)return;
 const vis=sel=>{for(const n of document.querySelectorAll(sel))if(n.checkVisibility?.({opacityProperty:true,visibilityProperty:true}))return true;return false;};
 const phase=()=>{if(vis('[data-action=game-understood]'))return 'card-open';if(vis('[data-action=game-again],[data-action=game-next-stage]'))return 'card-result';if(vis('.catch-help'))return 'card-help';
  const s=window.__island?.games?.current?.session?.snapshot;if(s)return s.result?'result':'play';return 'shell';};
 const log=window.__proof={calls:[],phase,game:null,trigger:null};
 const rec=(kind,detail)=>log.calls.push({kind,detail:String(detail||'').slice(0,90),phase:phase(),game:log.game,trigger:log.trigger,time:+(window.__island?.games?.current?.session?.snapshot?.time||0).toFixed?.(2)||0});
 Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{speaking:false,pending:false,paused:false,getVoices:()=>[{lang:'he-IL',localService:true,name:'local Hebrew',voiceURI:'local-he',default:true}],speak(u){rec('speak',u?.text);},cancel(){},pause(){},resume(){},addEventListener(){},removeEventListener(){},onvoiceschanged:null}});
 window.SpeechSynthesisUtterance=class{constructor(text){rec('utterance',text);this.text=text;}addEventListener(){}removeEventListener(){}};
 const RealAudio=window.Audio;window.Audio=function(...a){rec('new-audio',a[0]);return new RealAudio(...a);};window.Audio.prototype=RealAudio.prototype;
 const play=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(...a){rec('media-play',(this.currentSrc||this.src||'').split('/').pop());return play.apply(this,a);};
 const urls=new WeakMap(),bufUrl=new WeakMap(),realFetch=window.fetch;
 window.fetch=async function(input,...a){const r=await realFetch.call(this,input,...a);const url=String(input?.url||input);if(/\.(mp3|m4a|mp4|ogg|wav|webm|aac|opus)(\?|$)/i.test(url)){const ab=r.arrayBuffer.bind(r);r.arrayBuffer=async()=>{const b=await ab();urls.set(b,url.split('/').pop().split('?')[0]);return b;};}return r;};
 for(const C of [window.AudioContext,window.webkitAudioContext,window.OfflineAudioContext].filter(Boolean)){const d=C.prototype.decodeAudioData;C.prototype.decodeAudioData=function(b,...a){const name=urls.get(b);const p=d.call(this,b,...a);return Promise.resolve(p).then(buf=>{if(buf&&name)bufUrl.set(buf,name);return buf;});};}
 const start=AudioBufferSourceNode.prototype.start;AudioBufferSourceNode.prototype.start=function(...a){rec('buffer-start',this.buffer?bufUrl.get(this.buffer)||'(decoded earlier or synthesised)':'(no buffer)');return start.apply(this,a);};
}
/** Narration-like sounds by their file name (a recorded voice, a word, a commentator); every other buffer is an effect, music or a loop. */
const VOICE_FILE=/voice|speech|say|word|narrat|comment|announc|speak|callout|kol|qol/i;

await verify('behavior-proof-v25-5/'+PROOF,[{width:844,height:390,isMobile:true}],async({page,context,tick,snap,start,exit,nav,ready,assert})=>{
 page.setDefaultTimeout(30000);
 const cdp=await context.newCDPSession(page),touch=(type,points=[])=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points});
 const capture=name=>page.screenshot({path:framesDir+name+'.jpg',type:'jpeg',quality:80,timeout:20000}).catch(e=>say('screenshot '+name+' skipped: '+e.message.split('\n')[0]));
 const setSearch=q=>page.evaluate(q=>history.replaceState(null,'',location.pathname+'?dev=1'+q),q);
 const leave=async()=>{await touch('touchEnd',[]).catch(()=>{});
  if(await page.locator('[data-action=game-exit]:visible').count()){await page.locator('[data-action=game-exit]:visible').last().tap();await tick(400);}else{try{await exit();}catch{await tick(1500);await nav().catch(()=>{});}}
  for(let i=0;i<3&&await page.locator('[data-action=close-modal]:visible').count();i++){await page.locator('[data-action=close-modal]:visible').first().tap();await tick(300);}await tick(300);};
 const center=async sel=>{const b=await page.locator(sel).first().boundingBox();return b&&{x:Math.round(b.x+b.width/2),y:Math.round(b.y+b.height/2)};};

 // ================================================================== aliens
 if(PROOF==='aliens'){
  const stage=Number(process.env.ALIEN_STAGE)||1,seconds=Number(process.env.ALIEN_SECONDS)||75;
  await setSearch(QUERY);await start('alienDefense',stage);
  await page.waitForFunction(()=>window.__island.games.current?.session.snapshot.artModels?.loaded===6,{timeout:240000}).catch(()=>{});say('aliens started');
  const F=await center('#shoot'),V=await center('#vulcan'),S={x:128,y:315};
  await page.evaluate(()=>{const g=window.__island.games.current,m=g.session.debug.model,cv=document.querySelector('.game-screen canvas'),H0=480,W0=360;
   const live=new Map(),out=window.__ap={plain:[],bonus:[],through:[],waves:{},chip:0,frames:0,view:g.session.debug.view?.mode||null};
   const drawnR=(a,H)=>Math.min(a.boss?100:62,a.radius*2*H/H0*1.65)/2;
   window.__apStep=dt=>{const r=cv.getBoundingClientRect(),W=r.width,H=r.height;out.frames++;
    const w=out.waves[m.wave]||(out.waves[m.wave]={seconds:0,laser:0,beam:0,chip:0,tokens:0});w.seconds+=dt;if(m.laserTime>0)w.laser+=dt;if(m.laserBurst?.left>0)w.beam+=dt;
    const chip=document.querySelector('.alien-laser-chip');if(chip&&!chip.hidden&&chip.checkVisibility?.())w.chip+=dt;
    for(const d of m.pickups)if(d.kind===1&&!d.__seen){d.__seen=1;w.tokens++;}
    for(const s of m.shots){if(s.kind===2||live.has(s))continue;live.set(s,{bonus:m.laserTime>0,vulcan:Boolean(s.vulcan),wing:Boolean(s.wing),inside:new Map()});}
    for(const [s,rec] of live){
     if(!m.shots.includes(s)){(rec.bonus?out.bonus:out.plain).push(s.hitIds?s.hitIds.size:0);live.delete(s);continue;}
     for(const a of m.aliens){const dx=(s.x-a.x)*W/W0,dy=(s.y-a.y)*H/H0;if(Math.hypot(dx,dy)<drawnR(a,H)*.8&&!rec.inside.has(a.id))rec.inside.set(a.id,a);}
     if(!rec.bonus)for(const [id,a] of rec.inside)if(m.aliens.includes(a)&&(a.y-s.y)*H/H0>drawnR(a,H)+2){out.through.push({t:+m.time.toFixed(2),wave:m.wave,vulcan:rec.vulcan,wing:rec.wing});rec.inside.delete(id);}
    }
    const tok=m.pickups.find(d=>d.kind===1)||m.pickups[0];if(tok)return {d:tok.x-m.player.x,time:m.time,laser:m.laserTime,beam:m.laserBurst?.left||0,result:m.result,wave:m.wave,shots:m.shots.length};
    const cols=new Map();for(const a of m.aliens)if(a.y>0){const k=Math.round(a.x/20);cols.set(k,(cols.get(k)||[]).concat(a));}
    let best=null;for(const list of cols.values()){const x=list.reduce((s,a)=>s+a.x,0)/list.length,score=list.length*100-Math.abs(x-m.player.x);if(!best||score>best.score)best={x,score};}
    return {d:best?best.x-m.player.x:0,time:m.time,laser:m.laserTime,beam:m.laserBurst?.left||0,result:m.result,wave:m.wave,shots:m.shots.length};};
  });
  let stick=false,vul=false,shot={plain:0,beam:0,chip:0},beamPixels=null,last=null;
  await touch('touchStart',[{...F,id:1}]);
  for(let f=0;f<60*seconds;f++){
   const st=await page.evaluate(()=>window.__apStep(.016));if(!st||st.result){last=st;break;}last=st;
   const wantV=Math.floor(st.time/3)%2===1&&st.laser<=0;
   const pts=[{...F,id:1}];if(wantV&&V)pts.push({...V,id:2});
   if(wantV!==vul){vul=wantV;await touch(wantV?'touchStart':'touchEnd',pts.concat(stick?[{...S,id:3}]:[]));}
   if(Math.abs(st.d)>2){const p={x:S.x+Math.sign(st.d)*Math.min(40,Math.abs(st.d)*3+6),y:S.y,id:3};if(!stick)await touch('touchStart',[...pts,{...S,id:3}]);await touch('touchMove',[...pts,p]);stick=true;}
   else if(stick)await touch('touchMove',[...pts,{...S,id:3}]);
   await tick(16);
   if(!shot.plain&&st.laser<=0&&st.shots>2&&st.time>2.5){shot.plain=1;await capture(`aliens-s${stage}-plain-fire`);}
   if(!shot.beam&&st.beam>0&&st.laser>0&&st.laser<7.2){shot.beam=1;await capture(`aliens-s${stage}-laser-beam`);
    beamPixels=await page.evaluate(()=>{const m=window.__island.games.current.session.debug.model,cv=document.querySelector('.game-screen canvas'),b=m.laserBurst;
     const px=(x,y)=>{const sx=cv.width/360,sy=cv.height/480,d=cv.getContext('2d').getImageData(Math.round(x*sx),Math.round(y*sy),1,1).data;return [d[0],d[1],d[2],d[3]];};
     const clear=y=>!m.aliens.some(a=>Math.abs(a.y-y)<a.radius*2&&Math.abs(a.x-b.x)<a.radius*3);let y=b.y-60;while(y>20&&!clear(y))y-=10;
     const chip=document.querySelector('.alien-laser-chip');return {core:px(b.x,y),side:px(b.x+(b.x>180?-45:45),y),chip:chip&&!chip.hidden?chip.textContent.trim():null,chipTop:chip&&!chip.hidden?Math.round(chip.getBoundingClientRect().top):null};});}
   if(shot.beam&&!shot.chip&&st.laser>0&&st.laser<4){shot.chip=1;await capture(`aliens-s${stage}-laser-chip`);}
   if(f%600===0)say(`aliens t=${st.time.toFixed(1)} wave ${st.wave}`);
  }
  await touch('touchEnd',[]);await tick(200);
  const ap=await page.evaluate(()=>{const a=window.__ap,sum=l=>({rounds:l.length,hitRounds:l.filter(n=>n>0).length,multi:l.filter(n=>n>=2).length,max:Math.max(0,...l)});
   const r=n=>+n.toFixed(2);return {view:a.view,frames:a.frames,plain:sum(a.plain),bonus:sum(a.bonus),through:a.through.length,throughSample:a.through.slice(0,8),waves:Object.fromEntries(Object.entries(a.waves).map(([k,w])=>[k,{seconds:r(w.seconds),laser:r(w.laser),beam:r(w.beam),chip:r(w.chip),tokens:w.tokens}]))};});
  const report={stage,query:QUERY,result:last?.result||null,gameSeconds:+(last?.time||0).toFixed(1),...ap,beamPixels};say(JSON.stringify(report));
  await save(`aliens-stage${stage}${QUERY?'-'+QUERY.replace(/[^a-z0-9=]/gi,'_'):''}`,report);
  check(ap.view==='three','the 3D layer is on (the phone view)');
  if(!QUERY){
   check(ap.plain.hitRounds>50&&ap.plain.multi===0&&ap.plain.max===1,`regular rounds (cannon and Vulcan, no laser bonus): ${ap.plain.hitRounds} hit, every one stopped on its first ship (max ${ap.plain.max})`);
   check(ap.through===0,`no regular round came out above a drawn ship it went into (${ap.through})`);
   check(ap.bonus.max<=4,`rounds fired while the laser bonus ran: at most ${ap.bonus.max} ships`);
   const w1=ap.waves[1]||{};check(w1.laser>=3&&w1.beam>=3,`wave 1: the laser ran ${w1.laser} s with the beam lit ${w1.beam} s`);
   const c=beamPixels?.core||[0,0,0,0],d=beamPixels?.side||[0,0,0,0];check(c[3]>200&&(c[1]+c[2])-(d[1]+d[2])>150,`the beam is bright on the canvas (core ${c}, 45 px aside ${d})`);
   check(beamPixels?.chip&&/^\d+$/.test(beamPixels.chip)&&beamPixels.chipTop<60,`the laser chip shows the seconds at the top edge (${beamPixels?.chip} at ${beamPixels?.chipTop} px)`);
  }
  await leave();return report;
 }

 // ================================================================== speech
 if(PROOF==='speech'){
  await page.evaluate(installSpeechSpy);await page.evaluate(()=>{try{localStorage.setItem('island.sound','on');}catch{}const e=window.__island.engine;if(!e.state.buildings.some(b=>b.typeId==='basketball')){let done=false;for(let z=0;z<e.state.world.size&&!done;z++)for(let x=0;x<e.state.world.size&&!done;x++)if(e.place('basketball',x,z).ok)done=true;}});
  const all=['navalDuel','alienDefense','fireRescue','soccer','islandRacing','tennis','streetSlam','alpineRush','catchCriminal','boarDefense'];
  const games=(process.env.SPEECH_GAMES||all.join(',')).split(',').filter(Boolean),secs=Number(process.env.SPEECH_SECONDS)||25,navalSecs=Number(process.env.NAVAL_SECONDS)||160;
  const rows=[];
  for(const id of games){
   say('speech: '+id);await setSearch(QUERY);
   await page.evaluate(id=>{window.__proof.calls.length=0;window.__proof.game=id;window.__proof.trigger='opening card';const p=window.__island.engine.state;p.instructionsSeen=(p.instructionsSeen||[]).filter(x=>x!==id);},id);
   let started=true,err=null;
   try{
    await page.evaluate(id=>window.__island.games.start(id,undefined,1),id);await tick(600);
    const card=await page.locator('[data-action=game-understood]').count();
    if(card){await capture(`speech-${id}-card`);await tick(1500);await page.evaluate(()=>{window.__proof.trigger='play button';});await page.locator('[data-action=game-understood]').first().tap();}
    await ready();await tick(100);await nav();
    for(let i=0;i<300&&!await page.evaluate(()=>Boolean(window.__island.games.current?.session?.snapshot));i++)await tick(100);
    for(const sel of ['[data-action=racing-intro-go]'])if(await page.locator(sel+':visible').count()){await page.evaluate(()=>{window.__proof.trigger='intro go';});await page.locator(sel).first().tap();await tick(100);}
   }catch(e){started=false;err=e.message.slice(0,160);}
   const limit=id==='navalDuel'?navalSecs:secs;let t0=null,t=0,k=0,taps=0,lastTime=0,shotDone=false,stall=0,stallInfo=null,endedBy=null,lastLabel=null;
   while(started){
    let s=await snap().catch(e=>({__err:e.message.slice(0,120)}));for(let r=0;r<10&&(!s||s.__err);r++){if(s?.__err)say('snapshot read failed: '+s.__err);await tick(200);s=await snap().catch(e=>({__err:e.message.slice(0,120)}));}if(s?.__err)s=null;
    if(!s||s.result){await capture(`speech-${id}-ended`);endedBy={after:lastLabel,snapshot:Boolean(s),current:await page.evaluate(()=>{const g=window.__island.games.current;return g?{id:g.id||null,keys:Object.keys(g).slice(0,12),session:Boolean(g.session),snapKeys:g.session?Object.keys(g.session).slice(0,15):null,snap:typeof g.session?.snapshot}:null;}),result:s?.result?.outcome||null,screen:await page.evaluate(()=>[...document.querySelectorAll('.modal,[role=dialog]')].filter(n=>n.checkVisibility?.()).map(n=>(n.dataset.game||n.dataset.result||n.dataset.intro||n.className).slice(0,40)))};break;}
    // seconds of play = the page clock ticked while the game ran (every game keeps its own clock field, some none); the game clock, when there is one, only detects a stall
    const now=Number(s.time??s.elapsed??s.raceTime)||0;if(t0===null)t0=now;if(t>=limit)break;
    // the child's finger: every visible, enabled button of the game screen in turn (not pause, exit or sound), and taps on the field
    const targets=await page.evaluate(()=>{const scr=document.querySelector('.game-screen');if(!scr)return [];const out=[];
     for(const b of scr.querySelectorAll('button,[role=button]')){if(b.disabled||!b.checkVisibility?.({opacityProperty:true,visibilityProperty:true}))continue;const a=(b.dataset.action||'')+' '+(b.className||'')+' '+(b.getAttribute('aria-label')||'');
      if(/pause|exit|close|sound|mute|again|next-stage|understood|hand|credit|fullscreen/i.test(a))continue;const r=b.getBoundingClientRect();if(r.width<4||r.height<4)continue;out.push({x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2),label:a.trim().slice(0,50)});}
     return out;});
    const field=[{x:420,y:200,label:'field centre'},{x:560,y:150,label:'field right'},{x:300,y:170,label:'field left'}];
    // NAVAL_KEEP=1 (a fixture, said in the report): the ship's hull is topped up so a child-like finger plays the whole clock of the battle
    if(id==='navalDuel'&&process.env.NAVAL_KEEP){const kept=await page.evaluate(()=>{const m=window.__island.games.current?.session?.debug?.model,p=m?.playerShip;if(!p)return 'no model';window.__keepHp??=p.hp;p.hp=Math.max(p.hp,window.__keepHp);return p.hp;});if(k===0)say('keep hull: '+kept);}
    let list=[...targets,...field];
    // ships: the battle needs Lock and Fire most of the time; every other control (the weapon picker included) gets one tap in eight
    if(id==='navalDuel'){const main=targets.filter(b=>/lock|shoot|fire/i.test(b.label));if(main.length&&k%8!==7)list=main;}
    const p=list[k++%list.length];lastLabel=p.label;
    await page.evaluate(l=>{window.__proof.trigger=l;},p.label);
    const hold=id==='navalDuel'&&/shoot|fire|lock/i.test(p.label)?380:120;await touch('touchStart',[{x:p.x,y:p.y,id:7}]);await tick(hold);await touch('touchEnd',[]);taps++;
    await tick(260);t+=(hold+260)/1000;
    if(!shotDone&&t>6){shotDone=true;await capture(`speech-${id}-play`);}
    // the game clock stood still: close an open weapon menu or a pause sheet; give up after a long stall
    if(now&&now===lastTime){stall++;if(stall>=3){if(await page.locator('[data-action=game-resume]:visible').count())await page.locator('[data-action=game-resume]:visible').first().tap().catch(()=>{});else if(await page.locator('[data-weapon-menu=true] .naval-weapon-picker').count())await page.locator('.naval-weapon-picker').first().tap().catch(()=>{});await tick(300);}if(stall===14){await capture(`speech-${id}-stall`);stallInfo=await page.evaluate(()=>{const s=window.__island.games.current?.session?.snapshot||{};const o={};for(const [k,v] of Object.entries(s))if(v===null||['number','string','boolean'].includes(typeof v))o[k]=v;o.modals=[...document.querySelectorAll('.game-pause-sheet,.modal,[role=dialog]')].filter(n=>n.checkVisibility?.()).map(n=>n.className.slice(0,40));return o;});say('stall '+JSON.stringify(stallInfo).slice(0,600));}if(stall>=60)break;}else stall=0;lastTime=now;
   }
   const final=await snap().catch(()=>null);
   // the session ends with its result: the shell then shows the result card (games.current is gone)
   const resultCard=await page.locator('[data-action=game-again]:visible').count()>0;
   if(final?.result||resultCard){await page.evaluate(()=>{window.__proof.trigger='result';});for(let i=0;i<20&&!await page.locator('[data-action=game-again]:visible').count();i++)await tick(300);await tick(2500);await capture(`speech-${id}-result`);}
   const calls=await page.evaluate(()=>window.__proof.calls.slice());
   const by=(ph,kind)=>calls.filter(c=>c.phase===ph&&kind.includes(c.kind));
   const playSpeak=by('play',['speak']),cardSpeak=calls.filter(c=>c.kind==='speak'&&c.phase!=='play');
   const playVoiceFiles=calls.filter(c=>c.phase==='play'&&['media-play','buffer-start','new-audio'].includes(c.kind)&&VOICE_FILE.test(c.detail));
   const files={};for(const c of calls)if(['media-play','buffer-start'].includes(c.kind)){const key=c.phase+' '+c.detail;files[key]=(files[key]||0)+1;}
   const row={game:id,started,error:err,stallInfo,endedBy,gameSeconds:+t.toFixed(1),gameClock:t0===null?null:+((Number(final?.time??final?.elapsed??final?.raceTime)||lastTime)-t0).toFixed(1),taps,result:final?.result?.outcome||final?.result||(resultCard?'result card':null),
    speakInPlay:playSpeak.length,speakInCards:cardSpeak.length,utterancesInPlay:by('play',['utterance']).length,voiceFilesInPlay:playVoiceFiles.length,
    playSpeakSample:playSpeak.slice(0,6).map(c=>({at:c.time,text:c.detail,trigger:c.trigger})),cardSpeakSample:cardSpeak.slice(0,4).map(c=>({phase:c.phase,text:c.detail,trigger:c.trigger})),
    voiceFileSample:playVoiceFiles.slice(0,6),soundFiles:files};
   rows.push(row);say(JSON.stringify({game:id,started,t:row.gameSeconds,speakInPlay:row.speakInPlay,speakInCards:row.speakInCards,voiceFiles:row.voiceFilesInPlay,result:row.result,sample:row.playSpeakSample.slice(0,2)}));
   await save('speech-'+(process.env.SPEECH_GAMES?games.join('_'):'all')+(process.env.NAVAL_KEEP?'-keep':'')+(QUERY?'-'+QUERY.replace(/[^a-z0-9=]/gi,'_'):''),{query:QUERY,rows});
   await leave().catch(()=>{});await tick(400);
  }
  if(!QUERY){const n=rows.find(r=>r.game==='navalDuel');if(n){check(n.started&&(n.result||n.gameSeconds>=60),`ships: the battle ran ${n.gameSeconds} s to ${n.result||'no result'}`);check(n.speakInPlay===0&&n.utterancesInPlay===0&&n.voiceFilesInPlay===0,`ships: no speech while playing (${n.speakInPlay} speak, ${n.utterancesInPlay} utterances, ${n.voiceFilesInPlay} voice files)`);}}
  return {rows};
 }

 // ================================================================== pickers
 // The two tool pickers the speech scan found speaking in the middle of play: fire rescue (stage 9 has two tools; the truck is set down at the door,
 // the only write to the game, so the check does not need a drive in software rendering) and catch the criminal (the chase is skipped through the dev
 // handle to the throw, where the nets are). Every tool button is tapped twice; run as shipped and with ?toolVoice=1 (the sentences back).
 if(PROOF==='pickers'){
  await page.evaluate(installSpeechSpy);await page.evaluate(()=>{try{localStorage.setItem('island.sound','on');}catch{}const e=window.__island.engine;for(const id of ['fireRescue','catchCriminal']){const p=e.state.minigameProgress[id];if(p){p.stage=Math.max(p.stage||1,12);if(p.stars)p.stars.fill(1,0,11);}}});
  const rows=[];
  const tapAll=async sel=>{let n=0;for(let round=0;round<2;round++){const pts=await page.evaluate(sel=>[...document.querySelectorAll(sel)].filter(b=>!b.disabled&&b.checkVisibility?.()).map(b=>{const r=b.getBoundingClientRect();return {x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2),label:b.dataset.tool||b.className};}),sel);
   for(const p of pts){await page.evaluate(l=>{window.__proof.trigger=l;},p.label);await touch('touchStart',[{x:p.x,y:p.y,id:5}]);await tick(80);await touch('touchEnd',[]);await tick(700);n++;}}return n;};
  const PICK=(process.env.PICK_GAME||'fireRescue,catchCriminal').split(','),QS=process.env.PROOF_QUERY!==undefined?[QUERY]:['','&toolVoice=1'];
  for(const q of QS){
   await setSearch(q);
   // fire rescue, stage 9
   if(PICK.includes('fireRescue')){await page.evaluate(()=>{window.__proof.calls.length=0;window.__proof.game='fireRescue';});await start('fireRescue',9);
   for(let i=0;i<300;i++){const s=await snap();if(s?.renderMetrics?.truck?.loaded)break;await tick(50);}
   await page.evaluate(()=>{const d=window.__island.games.current.session.debug,door=d.flow.building.door;Object.assign(d.model.truck,{x:door[0],z:door[2]});});
   let s;for(let i=0;i<100;i++){await tick(100);s=await snap();if(s?.v24?.state==='ready')break;}
   const ready=s?.v24?.state==='ready';if(ready){await page.locator('#fire-enter').tap();}
   for(let i=0;i<300;i++){await tick(100);s=await snap();const it=s?.v24?.interior;if(it?.phase==='play')break;if((it?.tutorialOpen||it?.phase==='intro')&&i%5===4&&await page.locator('.fv24-card:visible').count())await page.locator('.fv24-card').first().tap().catch(()=>{});}
   const inside=s?.v24?.interior?.phase==='play',fireTaps=inside?await tapAll('.fv24-tool'):0;if(inside)await capture('pickers-fire'+(q?'-voice':''));
   const fc=await page.evaluate(()=>window.__proof.calls.filter(c=>c.kind==='speak'));
   rows.push({game:'fireRescue',stage:9,query:q,ready,inside,taps:fireTaps,speakInPlay:fc.filter(c=>c.phase==='play').length,sample:fc.slice(0,3).map(c=>c.detail)});say(JSON.stringify(rows.at(-1)));
   await leave().catch(()=>{});}
   // catch the criminal: the chase skipped to the throw
   if(PICK.includes('catchCriminal')){
   await page.evaluate(()=>{window.__proof.calls.length=0;window.__proof.game='catchCriminal';});await start('catchCriminal',1);await tick(500);
   for(let i=0;i<20&&await page.locator('.catch-help:visible button:visible').count();i++){await page.locator('.catch-help:visible button:visible').last().tap().catch(()=>{});await tick(300);}
   const before=await page.evaluate(()=>{const g=window.__island.games.current,d=g?.session?.debug;const r={snap:Object.keys(g?.session?.snapshot||{}).slice(0,30),mode:g?.session?.snapshot?.mode,phase:g?.session?.snapshot?.phase,help:[...document.querySelectorAll('.catch-help')].map(n=>n.hidden)};try{d.skipChase();r.skipped=true;}catch(e){r.err=e.message;}r.after=g?.session?.snapshot?.mode;return r;});say('catch '+JSON.stringify(before));
   let tools=0;for(let i=0;i<100;i++){await tick(100);tools=await page.locator('.catch-tool:visible').count();if(tools)break;}
   const catchTaps=tools?await tapAll('.catch-tool'):0;if(tools)await capture('pickers-catch'+(q?'-voice':''));
   const cc=await page.evaluate(()=>window.__proof.calls.filter(c=>c.kind==='speak'));
   rows.push({game:'catchCriminal',query:q,throwPhase:tools>0,taps:catchTaps,speakInPlay:cc.filter(c=>c.phase==='play').length,sample:cc.slice(0,3).map(c=>c.detail)});say(JSON.stringify(rows.at(-1)));
   await leave().catch(()=>{});}
   await save('pickers'+(process.env.PICK_GAME?'-'+process.env.PICK_GAME:'')+(q?'-voice':''),{rows});
  }
  const get=(g,q)=>rows.find(r=>r.game===g&&r.query===q)||{};
  for(const g of PICK)for(const q of QS){const a=get(g,q);
   if(!q)check(a.taps>=2&&a.speakInPlay===0,`${g}: ${a.taps} tool taps during play, ${a.speakInPlay} speech calls`);
   else check(a.taps>=2&&a.speakInPlay>=1,`${g} with ${q}: ${a.taps} tool taps, ${a.speakInPlay} speech calls (the sentences are back)`);}
  return {rows};
 }

 // ================================================================== racing
 if(PROOF==='racing'){
  const stage=Number(process.env.RACE_STAGE)||10,FPS=30,FRAME=Math.round(1000/FPS),maxSeconds=Number(process.env.RACE_SECONDS)||400,PIT_AFTER=Number(process.env.PIT_AFTER)||20;
  const ROAD={x0:.27,x1:.66,y0:.2,y1:1};
  await setSearch(QUERY?'&'+QUERY.replace(/^&/,''):'');
  await page.evaluate(()=>{const {engine,data,games}=window.__island;engine.tick=()=>({ok:true});data.featureFlags.events=false;games.now=()=>0;try{localStorage.setItem('island.sound','on');localStorage.removeItem('island.racing.driftTip');}catch{}});
  await page.evaluate(n=>{const e=window.__island.engine;e.state.money=Math.max(e.state.money||0,100000);const pr=e.state.minigameProgress.islandRacing;if(pr)pr.stage=Math.max(pr.stage||1,30);window.__island.games.start('islandRacing',undefined,n);},stage);await tick(100);
  if(await page.locator('[data-action=game-understood]').count()){await tick(32);await page.locator('[data-action=game-understood]').tap();}
  for(let i=0;i<600&&!await page.evaluate(()=>window.__island.games.current?.session?.snapshot?.renderMetrics?.frames>1);i++){await tick(100);await page.waitForTimeout(100);if(i%50===49)say('still loading');}
  await ready();await tick(100);await nav();
  if(await page.locator('[data-action=racing-intro-go]').count()){await page.locator('[data-action=racing-intro-go]').tap();await tick(32);}
  await page.evaluate(ms=>{if(!window.__pr){window.__pr=1;window.requestAnimationFrame=cb=>setTimeout(()=>cb(performance.now()),ms);}},FRAME);
  await page.evaluate(road=>{const s=window.__island.games.current.session,m=s.debug.model,wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));window.__log=[];const step=m.step;
   m.step=(dt,i)=>{const r=step(dt,i);for(const e of m.state.events)if(e.car==='player'&&['driftStart','driftEnd','crash','pitIn','pitDone','lap','overtake','position'].includes(e.type))window.__log.push({t:+m.state.time.toFixed(2),type:e.type});return r;};
   const screen=document.querySelector('.game-screen[data-game=islandRacing]');
   const visible=el=>{if(!el.checkVisibility({opacityProperty:true,visibilityProperty:true}))return false;const r=el.getBoundingClientRect();return r.width>1&&r.height>1&&r.right>0&&r.bottom>0&&r.left<innerWidth&&r.top<innerHeight;};
   // a text node counts only when its glyphs take room on the screen (an icon button's label for screen readers has no visible glyph box)
   const range=document.createRange(),drawn=n=>{range.selectNodeContents(n);const r=range.getBoundingClientRect();const cs=getComputedStyle(n.parentElement);return r.width>=3&&r.height>=3&&parseFloat(cs.fontSize)>=4&&cs.color!=='rgba(0, 0, 0, 0)'&&cs.color!=='transparent';};
   const ownText=el=>[...el.childNodes].filter(n=>n.nodeType===3&&n.textContent.trim()&&drawn(n)).map(n=>n.textContent.trim()).join(' ').trim();
   window.__texts=()=>{const out=[];for(const el of screen.querySelectorAll('*')){const text=ownText(el);if(!text||!visible(el))continue;const r=el.getBoundingClientRect();out.push({cls:String(el.className?.baseVal??el.className??el.tagName).slice(0,40),text:text.slice(0,40),x0:r.left,x1:r.right,y0:r.top,y1:r.bottom,gauge:!!el.closest('.racing-readout,.racing-gearbox,.racing-gear-dial,.racing-energy')});}return out;};
   window.__pilot=()=>{const p=m.state.player,tr=m.track,pr=tr.project(p.x,p.z,p.s),tg=tr.sample(pr.s+10+p.speed*.5),err=wrap(Math.atan2(tg.x-p.x,tg.z-p.z)-p.heading);
    let vmax=99;for(let d=4;d<=96;d+=6){const c=Math.abs(tr.headingAt(pr.s+d+6)-tr.headingAt(pr.s+d-2))/8;if(c<.002)continue;const vc=Math.sqrt(38/c);vmax=Math.min(vmax,Math.sqrt(vc*vc+2*22*Math.max(0,d-8)));}
    let c=0;for(let d=0;d<=14;d+=7)c=Math.max(c,Math.abs(tr.headingAt(pr.s+d+6)-tr.headingAt(pr.s+d-2))/8);
    let ahead=0;for(let d=20;d<=70;d+=10)ahead=Math.max(ahead,Math.abs(tr.headingAt(pr.s+d+6)-tr.headingAt(pr.s+d-2))/8);
    const W=innerWidth,H=innerHeight,texts=window.__texts(),inPit=!!p.pit,racing=m.state.phase==='racing';
    const words=texts.filter(t=>/[֐-׿a-zA-Z]{2,}/.test(t.text.replace(/[֑-ׇ]/g,''))&&!t.gauge);
    const over=racing&&!inPit?texts.filter(t=>!t.gauge&&t.x1>road.x0*W&&t.x0<road.x1*W&&t.y1>road.y0*H&&t.y0<road.y1*H):[];
    const tyre=texts.filter(t=>/צמיג|tyre|tire/i.test(t.text)&&!/rt-/.test(t.cls)),meter=document.querySelector('.racing-tyres');
    const fx=s.snapshot.renderMetrics?.effects||{};
    return {steer:Math.max(-1,Math.min(1,err*1.7)),vmax,vGrip:c>.004?Math.sqrt(25/c):99,curveAhead:ahead,speed:p.speed,t:m.state.time,phase:m.state.phase,lap:p.lap,laps:m.state.laps,rank:s.snapshot.rank??p.rank??null,wide:p.wide||0,drifting:!!p.drifting,pit:inPit,pitPhase:p.pit?.phase||'',
     words:words.map(t=>({cls:t.cls,text:t.text,box:[t.x0,t.y0,t.x1,t.y1].map(Math.round)})),over:over.map(t=>({cls:t.cls,text:t.text})),tyre:tyre.map(t=>t.text),meter:!!meter&&visible(meter),smoke:fx.driftSmoke||0,result:s.snapshot.result||null};};},ROAD);
  for(let i=0;i<300&&(await snap()).phase!=='racing';i++)await tick(100);
  assert.equal((await snap()).phase,'racing','the race started');say('racing');
  const touches=new Map(),send=type=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:[...touches.values()]});
  const down=async(id,x,y)=>{touches.set(id,{x,y,id,radiusX:6,radiusY:6,force:1});await send('touchStart');},move=async(id,x,y)=>{touches.set(id,{x,y,id,radiusX:6,radiusY:6,force:1});await send('touchMove');};
  const up=async id=>{if(!touches.has(id))return;const t=touches.get(id);touches.delete(id);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[t]});};
  const box=async sel=>(await page.locator(sel).count())&&await page.locator(sel).first().isVisible()?await page.locator(sel).first().boundingBox():null;
  const gas=await box('.racing-accelerate'),pad=await box('.racing-pad'),brakeBtn=await box('.racing-drift'),slideBtn=await box('.racing-slide');assert.ok(gas&&pad&&brakeBtn,'gas, wheel pad and brake on screen');
  const travel=Math.max(44,Math.min(70,pad.width*.14)),cx=pad.x+pad.width*.45,cy=pad.y+pad.height*.62,fingerX=v=>{const a=Math.min(1,Math.abs(v));return a<.01?cx:cx-Math.sign(v)*(.04+.96*Math.pow(a,1/1.2))*travel;};
  let gasOn=false,brakeOn=false,slideOn=false,wheelOn=false,braking=false,sliding=false,hold=0,moved=false,pitSeen=false;
  const setGas=async on=>{if(on===gasOn)return;gasOn=on;if(on)await down(1,gas.x+gas.width/2,gas.y+gas.height/2);else await up(1);};
  const setBrake=async on=>{if(on===brakeOn)return;brakeOn=on;if(on)await down(3,brakeBtn.x+brakeBtn.width/2,brakeBtn.y+brakeBtn.height/2);else await up(3);};
  const setSlide=async on=>{if(!slideBtn||on===slideOn)return;slideOn=on;if(on)await down(4,slideBtn.x+slideBtn.width/2,slideBtn.y+slideBtn.height/2);else await up(4);};
  const rows=[],shots={},words=new Map();let lastRank=null,speedPeak=0,brakeShotArmed=false,armed=null;
  const shoot=async(name,q)=>{if(shots[name])return;shots[name]={t:+q.t.toFixed(1),speed:+q.speed.toFixed(1),words:q.words.map(w=>w.text),over:q.over.map(w=>w.text),tyre:q.tyre,meter:q.meter};await capture('racing-'+name);};
  for(let k=0;k<maxSeconds*FPS;k++){
   const q=await page.evaluate(()=>window.__pilot());
   if(!wheelOn){wheelOn=true;await down(2,cx,cy);}await move(2,fingerX(q.steer),cy);
   if(!braking&&q.speed>q.vmax+2)braking=true;else if(braking&&(q.speed<q.vmax-1||q.speed<9))braking=false;
   hold+=1/FPS;
   if(!q.pit){if(!sliding&&hold>.25&&Math.abs(q.steer)>.3&&(q.wide>.15||q.speed>q.vGrip+1)){sliding=true;hold=0;}else if(sliding&&(Math.abs(q.steer)<.18||hold>2.2||(hold>.95&&q.speed<q.vGrip-1.5))){sliding=false;hold=0;}}else sliding=false;
   await setBrake(braking&&!q.pit);await setSlide(sliding&&!braking);await setGas(!braking&&!sliding);await tick(FRAME);
   rows.push(q);if(q.phase==='racing')for(const w of q.words){const key=w.cls+' | '+w.text.replace(/[\d:.]+/g,'#');if(!words.has(key))words.set(key,{...w,t:+q.t.toFixed(1),frames:0,inPit:q.pit});words.get(key).frames++;}
   if(q.phase==='racing'){
    if(q.drifting&&q.smoke>=8)await shoot('drift',q);
    if(q.pitPhase==='change'||(q.pit&&!shots['pit-stop']&&q.speed<3))await shoot('pit-stop',q);
    if(q.pit&&!shots['pit-lane'])await shoot('pit-lane',q);
    if(lastRank!==null&&q.rank!==null&&q.rank<lastRank)await shoot('overtake',q);
    if(lastRank!==null&&q.rank!==null&&q.rank>lastRank)await shoot('passed',q);
    if(q.speed>speedPeak)speedPeak=q.speed;if(brakeOn&&q.curveAhead>.004&&speedPeak-q.speed>4&&!q.pit){await shoot('brake-before-corner',q);}
    if(!brakeOn&&!q.drifting)speedPeak=q.speed;
    if(!q.pit&&!moved&&q.t>PIT_AFTER){moved=true;await capture('racing-armed');
     armed=await page.evaluate(()=>{const m=window.__island.games.current.session.debug.model,p=m.state.player,tr=m.track,s=tr.length-330,q=tr.sample(s),k=Math.floor(s/(tr.length/tr.checkpoints.length));const was={pitRequest:!!p.pitRequest,pitAuto:!!p.pitAuto,lap:p.lap,laps:m.state.laps,tyre:+p.tyre.toFixed(3)};
      if(!p.pitRequest)return {...was,moved:false};
      Object.assign(p,{x:q.x,y:q.y,z:q.z,heading:q.heading,s:q.s,routeS:s,previousS:s,progress:s,lateral:0,checkpoints:k,nextCheckpoint:k+1,slipAngle:0,steer:0});return {...was,moved:true};});say('pit: '+JSON.stringify(armed));}
    if(q.pit)pitSeen=true;
   }
   lastRank=q.rank;
   if(k%(FPS*15)===0)say(`race t=${q.t.toFixed(1)} lap ${q.lap}/${q.laps} rank ${q.rank} ${q.phase}`);
   if(q.result||q.phase==='finished'||q.phase==='done')break;
  }
  await setGas(false);await setBrake(false);await setSlide(false);await up(2);await tick(1500);await capture('racing-finish');
  const racing=rows.filter(r=>r.phase==='racing'),out=racing.filter(r=>!r.pit);
  const events=await page.evaluate(()=>window.__log.slice(0,300));
  const report={stage,query:QUERY,raceSeconds:+(rows.at(-1)?.t||0).toFixed(1),frames:racing.length,lapsDone:rows.at(-1)?.lap,laps:rows.at(-1)?.laps,finished:Boolean(rows.at(-1)?.result)||rows.at(-1)?.phase!=='racing',result:rows.at(-1)?.result||null,armedPit:armed,pitFrames:racing.filter(r=>r.pit).length,
   driftSeconds:+(racing.filter(r=>r.drifting).length/FPS).toFixed(1),rankChanges:racing.filter((r,i)=>i&&r.rank!==racing[i-1].rank).length,
   tyreTextOutsidePitFrames:out.filter(r=>r.tyre.length).length,tyreTextInPitFrames:racing.filter(r=>r.pit&&r.tyre.length).length,tyreMeterOutsidePitFrames:out.filter(r=>r.meter).length,
   textOverRoadFrames:out.filter(r=>r.over.length).length,textOverRoad:[...new Set(out.flatMap(r=>r.over.map(o=>o.cls+' | '+o.text)))].slice(0,20),
   wordsOnScreen:[...words.values()].slice(0,40),shots,events:events.filter(e=>e.type!=='lap').slice(0,40)};
  say(JSON.stringify({t:report.raceSeconds,laps:report.lapsDone,pit:report.pitFrames,drift:report.driftSeconds,ranks:report.rankChanges,tyreOut:report.tyreTextOutsidePitFrames,over:report.textOverRoadFrames,words:report.wordsOnScreen.map(w=>w.text+'@'+w.cls+(w.inPit?' (pit)':'')),shots:Object.keys(shots)}));
  await save('racing'+(QUERY?'-'+QUERY.replace(/[^a-z0-9=]/gi,'_'):''),report);
  if(!QUERY){
   check(report.tyreTextOutsidePitFrames===0&&report.tyreMeterOutsidePitFrames===0,`no tyre text or meter outside the pit lane (${report.tyreTextOutsidePitFrames} / ${report.tyreMeterOutsidePitFrames} frames of ${out.length})`);
   check(report.textOverRoadFrames===0,`no message over the road (${report.textOverRoadFrames} frames: ${report.textOverRoad.slice(0,4).join('; ')})`);
   const msgWords=report.wordsOnScreen.filter(w=>!w.inPit&&!/rt-|tower|timing|minimap/i.test(w.cls));check(msgWords.length===0,`no words on the race screen outside the pit lane and the timing tower: ${msgWords.map(w=>w.text+'@'+w.cls).join('; ')}`);
   check(report.pitFrames>20,`the car went through the pit lane (${report.pitFrames} frames)`);check(report.driftSeconds>=1,`the car drifted ${report.driftSeconds} s`);
  }
  return report;
 }
});
if(fails.length){console.error('FAILED:\n'+fails.join('\n'));process.exit(1);}
console.log('behaviour proof '+PROOF+': all checks passed');
