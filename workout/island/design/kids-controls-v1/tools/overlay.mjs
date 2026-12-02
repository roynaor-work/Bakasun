import {createHash} from 'node:crypto';
import {mkdir, readFile, readdir, symlink, writeFile} from 'node:fs/promises';
import {fileURLToPath, pathToFileURL} from 'node:url';
import path from 'node:path';

const island = fileURLToPath(new URL('../../../', import.meta.url));
const runtime = '../design/kids-controls-v1/controls.mjs';
const marker = 'island-v2-20261107-34';
const base = '54a94b1c17751b88581f8c91a0cc8697e1498e49';
const blobs = {
  'hoops-controls.mjs': 'c75997682d18e080318f00bab6a2c0fc8b03fde5',
  'hoops-engine.mjs': 'ca7da44ecdebc2e4b2ce14a96a062a2cf0318c5f',
  'hoops-session.mjs': '39236283c01bc437bd5493f3904ae2479005c30e',
  'soccer-design-controls.mjs': 'ead99c8fa81971212a8f4d66ba747b199f670ed2',
  'soccer-session.mjs': 'e7bf6302b85101f157aa94044e16325ce0486516',
  'soccer.mjs': '6d7d401e8b0f4728202c51b4c4be1b83c5b98aae',
};

function replace(source, from, to, file) {
  const first = source.indexOf(from);
  if (first < 0 || source.indexOf(from, first + from.length) >= 0) {
    throw Error(`Expected exactly one anchor in ${file}: ${from.slice(0, 180)}`);
  }
  return source.slice(0, first) + to + source.slice(first + from.length);
}

const edits = {
  'hoops-session.mjs': [
    ['const balance=ctx.balance,', 'const kids=kidsControls(searchFor(ctx));\n const balance=hoopBalance(ctx.balance,kids),'],
    ['impactDetails:polish.rim||polish.net||polish.audio,timeoutFeedback,v250:', 'impactDetails:polish.rim||polish.net||polish.audio,timeoutFeedback,kids,v250:'],
    ['const canvas=ctx.canvas;if(!canvas)return session;',
      'const canvas=ctx.canvas;if(!canvas){if(ctx.kidsProbe)session.debug={engine};return session;}'],
    ['{root,doc,config:{...balance.controls', '{root,doc,kids,config:{...balance.controls'],
    ["root.classList.add('hoops-controls');", "root.classList.add('hoops-controls');mountTouchCue(root,kids);"],
    ["clearTimeout(loadTimer);saveGameReport('hoops',{status:'failed'", "clearTimeout(loadTimer);if(!kids)saveGameReport('hoops',{status:'failed'"],
    ["clearTimeout(loadTimer);saveGameReport('hoops',{status:'ready'", "clearTimeout(loadTimer);if(!kids)saveGameReport('hoops',{status:'ready'"],
    ['controls.setProfile(profile);', 'controls.setProfile(hoopControlContract(profile,kids));'],
  ],
  'hoops-controls.mjs': [
    ['onEscape,config={},profile}={})', 'onEscape,config={},profile,kids}={})'],
    ['center={x:z.left+lx,y:z.top+ly};', 'center=kids?.strength?{x,y}:{x:z.left+lx,y:z.top+ly};'],
    ["zone.style.width='min(calc(50% - '+L+'), calc(100% - '+(reach+gap)+'px - '+safe('right')+' - '+L+'))';",
      "const padLeft=kids?.strength?safe('left'):L;if(kids?.strength)zone.style.left=padLeft;\n  zone.style.width='min(calc(50% - '+padLeft+'), calc(100% - '+(reach+gap)+'px - '+safe('right')+' - '+padLeft+'))';"],
    ["zone.style.height='';zone.style.top='max(30%, calc(72px + '+safe('top')+'))';",
      "zone.style.height=kids?.strength?'auto':'';zone.style.top='max('+(30-5*(kids?.strength??0))+'%, calc(72px + '+safe('top')+'))';"],
    ['idle={x:slot.width/2,y:', 'idle={x:slot.width/2+(kids?.strength?st.offset_x:0),y:'],
    ['sprintTap=false;records.get(\'sprint\').sampled=true;', "if(kids?.strength&&stickPointer!==null&&!ks)frame.kidsTouchMove=true;\n   sprintTap=false;records.get('sprint').sampled=true;"],
  ],
  'hoops-engine.mjs': [
    ['v250=null,stopClips=null}={})', 'v250=null,stopClips=null,kids=null}={})'],
    ['p.intent.x=ml>0.05?m.x/ml:0;p.intent.z=ml>0.05?m.z/ml:0;',
      `let drive=m;
  if(kids?.strength&&inp.kidsTouchMove&&S.phase==='live'&&S.ball.owner===p.id&&S.ball.state==='held'&&!p.act&&!p.dead&&p.air<0){
   const rim=court.rim(side(p.team));drive=hoopDrive(m,{x:rim.x-p.x,z:rim.z-p.z},kids);
  }
  p.intent.x=ml>0.05?drive.x/ml:0;p.intent.z=ml>0.05?drive.z/ml:0;`],
  ],
  'soccer-session.mjs': [
    ['  const {balance:sourceBalance,canvas,controls,status,t}=ctx', '  const kids=kidsControls(searchFor(ctx));\n  const {balance:sourceBalance,canvas,controls,status,t}=ctx'],
    ['  const defaults=gameContext', '  balance.controls=soccerStickConfig(balance.controls,kids);\n  const defaults=gameContext'],
    ['role:context.role,league:!context.drill});', 'role:context.role,league:!context.drill,kids});'],
    ["controls.classList.add('soccer-controls');", "controls.classList.add('soccer-controls');mountTouchCue(controls,kids);"],
    ['onCancel:()=>model.clearInput(),autoAim', 'onCancel:kind=>kind?model.cancelTouchAction?.(kind):model.clearInput(),autoAim,kids'],
    ['const telemetry=context.drill?null:', 'const telemetry=context.drill||kids?null:'],
    ['  function saveLoadReport(){', '  function saveLoadReport(){\n    if(kids)return;'],
    ['contracts=data;', 'data=soccerControlContract(data,kids);contracts=data;'],
  ],
  'soccer-design-controls.mjs': [
    ['switchOnPress=false,keepStick=false})', 'switchOnPress=false,keepStick=false,kids})'],
    ['const cancelAction=()=>reset();', `const cancelAction=action=>{
    if(!kids?.strength){reset();return;}
    actions.delete(action.action);
    if(stick?.pointer===action.pointer){stick=null;movement={x:0,z:0};sprintSince=null;autoSprint=false;}
    if(action.action==='switch')switchPulse=false;
    if(action.action==='sprint')sprintUntil=0;
    onCancel(action.action);
  };`],
    ['const candidate=stick?.candidate;if(!candidate||time-candidate.since<120)return;',
      'const candidate=stick?.candidate;if(!candidate||time-candidate.since<120||kids?.strength&&[...actions.values()].some(action=>action.held))return;'],
    ['cancelPointer(pointer){if(stick?.pointer===pointer||actionByPointer(pointer))reset();},',
      `cancelPointer(pointer){
      if(!kids?.strength){if(stick?.pointer===pointer||actionByPointer(pointer))reset();return;}
      const action=actionByPointer(pointer);if(action)cancelAction(action);
      if(stick?.pointer===pointer){stick=null;movement={x:0,z:0};sprintSince=null;autoSprint=false;}
    },`],
    ['manual:true,height:Math.max(0,Math.min(1,-(action?.dy||0)/120))',
      "manual:true,height:Math.max(0,Math.min(1,-(action?.dy||0)/120)),...((kids?.strength&&typeof action?.pointer==='number')?{kidsTouch:true}:{})"],
    ["switchV23=soccerSwitchVersion()==='v23'})", "switchV23=soccerSwitchVersion()==='v23',kids})"],
    ['keepStick:switchV23}),captures=', 'keepStick:switchV23,kids}),captures='],
    ['return {left:cx-w/2,top:cy-h/2,width:w,height:h,right:cx+w/2,bottom:cy+h/2};',
      'const originX=kids?.strength?x:cx,originY=kids?.strength?y:cy;\n    return {left:originX-w/2,top:originY-h/2,width:w,height:h,right:originX+w/2,bottom:originY+h/2};'],
    ['const [x,y]=point(event),rect=floating?', 'if(kids?.strength&&recognizer.snapshot.stickMode)return;\n    const [x,y]=point(event),rect=floating?'],
    ['recognizer.end(event.pointerId,...point(event),now());release(event.pointerId);if(floating)home();',
      'const owner=captures.has(event.pointerId);recognizer.end(event.pointerId,...point(event),now());release(event.pointerId);if(floating&&(!kids?.strength||owner))home();'],
    ['recognizer.cancelPointer(event.pointerId);release(event.pointerId);if(node===pad&&floating)home();',
      'const owner=captures.has(event.pointerId);recognizer.cancelPointer(event.pointerId);release(event.pointerId);if(node===pad&&floating&&(!kids?.strength||owner))home();'],
  ],
  'soccer.mjs': [
    ['v250:v250Option}={})', 'v250:v250Option,kids=null}={})'],
    ['  function kick(p,power', "  const bufferFor=(kind,p)=>soccerBuffer(config.assistance?.contact?.inputBufferSeconds??.18,kids,kind,s,p);\n  function kick(p,power"],
    ['p.cooldown<=(config.assistance?.contact?.inputBufferSeconds??.18)', "p.cooldown<=bufferFor(pass?'pass':'shot',p)"],
    ['const aim=pass||!manual?rawAim:safeShotAim(rawAim,action,d,power,config);',
      `let aim=pass||!manual?rawAim:safeShotAim(rawAim,action,d,power,config);
    if(kids?.strength&&!pass&&manual&&action?.manual&&action.kidsTouch&&s.phase==='playing'&&role!=='keeper'&&!p.hands&&!forceLoft&&!shot250){
      aim=soccerShot(aim,{x:d*hx-s.ball.x,z:-s.ball.z},config.pitch.goalWidth/2,kids);
    }`],
    ['remaining:config.assistance?.contact?.inputBufferSeconds??.18', 'remaining:bufferFor(kind,p)'],
    ['    clearInput,', `    clearInput,
    cancelTouchAction(channel){
      const kind=channel==='kick'?'shot':channel==='pass'?'pass':null;
      if(!kind)return;
      if(channel==='kick'){held=previousKick=pendingKick=pendingRelease=pendingSlide=false;rawKickHeld=consumedKick=false;curveFrom=null;s.headerArm=null;}
      else {previousPassHeld=pendingPassStart=pendingPassRelease=false;rawPassHeld=consumedPass=false;}
      if(s.bufferedAction?.kind===kind)s.bufferedAction=null;
      if(s.chargeKind===kind){s.charging=false;s.charge=0;s.chargeKind=null;}
    },`],
  ],
};

const headers = {
  'hoops-session.mjs': `import {kidsControls, hoopBalance, hoopControlContract, mountTouchCue} from '${runtime}';\nconst searchFor = ctx => ctx.kidsSearch ?? globalThis.location?.search;\n`,
  'hoops-engine.mjs': `import {hoopDrive} from '${runtime}';\n`,
  'soccer-session.mjs': `import {kidsControls, soccerControlContract, soccerStickConfig, mountTouchCue} from '${runtime}';\nconst searchFor = ctx => ctx.kidsSearch ?? globalThis.location?.search;\n`,
  'soccer.mjs': `import {soccerBuffer, soccerShot} from '${runtime}';\n`,
};

const probes = {
  'hoops-session.mjs': [
    ['view.render(prev,cur,alpha,paused||doc.hidden?0:dt);hud(cur,now);',
      "if(globalThis.__kidsProbe?.shouldDraw()!==false)view.render(prev,cur,alpha,paused||doc.hidden?0:dt);globalThis.__kidsProbe?.frame('hoops',cur);hud(cur,now);"],
  ],
  'soccer-session.mjs': [
    ['const sampled=input.sample(model.getState().attackDir);',
      "const sampled=input.sample(model.getState().attackDir);globalThis.__kidsProbe?.sample('soccer',sampled);"],
    ['view.render(model.renderState?.()??model.getState(),dt,frameMs);hud+=dt;',
      "if(globalThis.__kidsProbe?.shouldDraw()!==false)view.render(model.renderState?.()??model.getState(),dt,frameMs);globalThis.__kidsProbe?.frame('soccer',model.getState());hud+=dt;"],
  ],
};

export async function overlay(output, {measure = false} = {}) {
  const release = JSON.parse(await readFile(path.join(island, 'release.json')));
  if (release.version !== marker) throw Error(`Use base ${base}; found ${release.version}`);
  await mkdir(output);
  const source = path.join(island, 'minigames'), dest = path.join(output, 'minigames');
  await mkdir(dest);
  for (const entry of await readdir(island)) {
    if (entry !== 'minigames') await symlink(path.join(island, entry), path.join(output, entry));
  }
  for (const entry of await readdir(source)) {
    const target = path.join(dest, entry), original = path.join(source, entry);
    const patches = edits[entry], observations = measure ? probes[entry] : null;
    if (!patches && !observations) {
      await symlink(original, target);
      continue;
    }
    const bytes = await readFile(original);
    const digest = createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex');
    if (blobs[entry] !== digest) throw Error(`Source differs from ${base}: ${entry}`);
    let code = bytes.toString('utf8');
    for (const [from, to] of [...(patches ?? []), ...(observations ?? [])]) code = replace(code, from, to, entry);
    await writeFile(target, (headers[entry] ?? '') + code);
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  if (!process.argv[2]) throw Error('Usage: node overlay.mjs NEW_DIRECTORY [--measure]');
  await overlay(path.resolve(process.argv[2]), {measure: process.argv.includes('--measure')});
}
