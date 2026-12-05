const TAG = '?v=island-v2-20261107-36';
const IMPORT = "../design/locomotion-gait-v1/tools/gait-v2.mjs" + TAG;
export const patchedFiles = ['hoops-view.mjs', 'hoops-tall.mjs', 'soccer-design-character.mjs'];

function replace(source, anchor, replacement, expected = 1) {
  const count = source.split(anchor).length - 1;
  if (count !== expected) throw new Error(`Expected ${expected} matches, found ${count}: ${anchor}`);
  return source.replaceAll(anchor, replacement);
}

/** Apply only to a response or a separate checkout. The baseline project is read-only. */
export function propose(name, source) {
  if (!patchedFiles.includes(name)) return source;
  const imports = name === 'hoops-view.mjs' ? 'gaitEnabled'
    : name === 'hoops-tall.mjs' ? 'createGaitLayer, hoopsPlanPlayer'
    : 'createGaitLayer, createSoccerGaitClock, gaitEnabled';
  let code = `import {${imports}} from '${IMPORT}';\n` + source.replace(/\r\n/g, '\n');

  if (name === 'hoops-view.mjs') {
    code = replace(code, "if(motionBlendEnabled(search))assets.motionBlend=true;",
      "if(motionBlendEnabled(search))assets.motionBlend=true;\n if(gaitEnabled(search))assets.gaitV2=true;");
    code = replace(code, "if(av.motionBlend&&!av.root.visible)av.motionBlend.reset();",
      "if(av.motionBlend&&!av.root.visible)av.motionBlend.reset();\n   if(av.gaitV2&&!av.root.visible)av.gaitV2.reset();");
    return replace(code, '...(av.motionBlend?{motionLive:s.phase===\'live\'&&!state.replay}:null)',
      "...(av.motionBlend?{motionLive:s.phase==='live'&&!state.replay}:null),...(av.gaitV2?{gaitLive:s.phase==='live'&&!state.replay}:null)");
  }

  if (name === 'hoops-tall.mjs') {
    code = replace(code, 'av.pose=function(p,ctx={},dt){',
      'const gait=assets.gaitV2?createGaitLayer(THREE,root):null;\n if(gait)av.gaitV2=gait;\n av.pose=function(p,ctx={},dt){');
    code = replace(code, 'let plan=chooseTallMotion(pack,p,{',
      'let plan=chooseTallMotion(pack,gait?hoopsPlanPlayer(p,ctx.gaitLive):p,{');
    code = replace(code, 'if(footContact){const reset=',
      "const gaitGround=Boolean(ctx.gaitLive&&!ownsJump&&!p.air&&p.y<.03);\n"+
      "   const gaitActive=gait?.apply(p,dt,{live:gaitGround,locomotion:plan.kind==='loop'&&(plan.group==='gait'||plan.closeout),upright:gaitGround&&!p.act,floor:.008});\n"+
      "   if(footContact){const reset=");
    return replace(code, 'active:!!ctx.footLive&&!ownsJump&&!p.air&&p.y<.02,reset',
      'active:!gaitActive&&!!ctx.footLive&&!ownsJump&&!p.air&&p.y<.02,reset:reset||gaitActive');
  }

  code = replace(code, 'actions[state].play();\n  const change=',
    "const distanceGait=gaitEnabled()?createSoccerGaitClock():null;\n  const gaitNames=[...new Set([...ladder,'run','dribble_run'])];\n  actions[state].play();\n  const change=");
  code = replace(code, 'update(p,s,animation,dt) {\n      const restart=p.restartMotion;',
    'update(p,s,animation,dt) {\n      if(dt>0||p.restartMotion)distanceGait?.restore();\n      const restart=p.restartMotion;');
  code = replace(code, 'if(restartName){\n        if(state!==restartName)',
    'if(restartName){\n        distanceGait?.update(actions,state,gaitNames,p,dt,false);\n        if(state!==restartName)');
  code = replace(code, 'if(armedTouch&&s.passTarget!==armedTouch&&!armed)armedTouch=null;\n      updateMixer(dt);',
    'if(armedTouch&&s.passTarget!==armedTouch&&!armed)armedTouch=null;\n'+
    "      distanceGait?.update(actions,state,gaitNames,p,dt,s.phase==='playing'&&moving&&['run','sprint'].includes(mode));\n      updateMixer(dt);");
  code = replace(code, 'let characterDisposed=false;',
    'const gait=gaitEnabled()?createGaitLayer(T,mixer.getRoot(),{actor:pivot}):null;\n        let characterDisposed=false;', 3);
  code = replace(code, 'this.active=motion.update(p,s,animation,dt);this.mode=animation.mode;',
    "this.active=motion.update(p,s,animation,dt);this.mode=animation.mode;\n"+
    "            gait?.apply(p,dt,{live:s.phase==='playing'&&!p.restartMotion,locomotion:false,upright:/^(?:(?:v9_|v10_)?(?:jog|run|sprint)(?:_[1-5])?|dribble_run)$/.test(this.active)&&['run','sprint'].includes(animation.mode)});", 3);
  return code;
}

/** Test-only probes, attached before the first mixer sample. */
export function instrument(name, code) {
  if (name === 'hoops-tall.mjs') {
    code = 'import {createPoseProbe} from ' + JSON.stringify(IMPORT) + ';\n' + code;
    code = replace(code, 'av.pose=function(p,ctx={},dt){',
      'av.gaitProbe=createPoseProbe(THREE,root);\n av.pose=function(p,ctx={},dt){');
    code = replace(code, 'st.catchUntil=performance.now()+420',
      'st.catchUntil=(globalThis.__gaitTickTime??performance.now())+420');
    return replace(code, 'const catching=ctx.catching||performance.now()<',
      'const catching=ctx.catching||(globalThis.__gaitTickTime??performance.now())<');
  }
  if (name === 'soccer-design-character.mjs') {
    code = 'import {createPoseProbe} from ' + JSON.stringify(IMPORT) + ';\n' + code;
    return replace(code, 'mixer.update(0);characters.push(character);',
      'character.gaitProbe=createPoseProbe(T,character.root,{actor:pivot});mixer.update(0);characters.push(character);', 3);
  }
  if (name === 'perf-soccer.mjs') {
    const anchor = 'const assetReadyMs=Math.round(performance.now()-loaded);';
    return replace(code, anchor, anchor +
      '\n  if(query.get("gaitQA")==="1"){session.setPaused(true);window.__gaitSoccer={session,createBot,fakeContext,startSoccer,balance};return;}');
  }
  return code;
}
