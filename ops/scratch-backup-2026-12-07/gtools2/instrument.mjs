export function at(code, anchor, value, expected=1) {
  const actual = code.split(anchor).length-1;
  if (actual!==expected) throw Error('Expected '+expected+' anchors, found '+actual+': '+anchor);
  return code.replaceAll(anchor,value);
}
const own = '../design/ball-sports-grounding-v1/tools/';
const tag = '?v=island-v2-20261107-37';
export function editResponse(name, code, legacy, candidate) {
  if (['hoops-tall.mjs','soccer-design-character.mjs','perf-soccer.mjs'].includes(name)) {
    code=legacy(name,code).replace('../design/locomotion-gait-v1/tools/gait-v2.mjs?v=island-v2-20261107-36',
      own+'pose-probe.mjs'+tag);
    if(name==='hoops-tall.mjs'&&candidate){
      code="import {createGroundLift} from '"+own+"support.mjs"+tag+"';\n"+code;
      // Possession can return before the shot action ends. Only a genuinely
      // held shot should freeze the clip at release on the candidate path.
      code=at(code,"if(p.hasBall&&type!=='ft')t=Math.min(t,ev(clip,'release')-.012);",
        "if(p.hasBall&&type!=='ft'&&(!ctx.groundingV2||p.shotHeld))t=Math.min(t,ev(clip,'release')-.012);");
      code=at(code,'{...ctx,stopClips:SCa,catching,feet250,',
        '{...ctx,groundingV2:Boolean(gait),stopClips:SCa,catching,feet250,');
      code=at(code,'av.gaitProbe=createPoseProbe(THREE,root);',
        'av.gaitProbe=createPoseProbe(THREE,root,{floor:.008});\n'+
        ' const groundLift=gait&&av.gaitProbe?.soles?createGroundLift({floor:.008,maxLift:.18,maxDrop:.18,'+
        'responseRate:35,maxSpeed:3,preventDeepPenetration:false,pelvisStep:.082}):null;\n'+
        ' let lastGroundX,lastGroundZ;');
      return at(code,'// for the view: state name (the dribble code keys on "dribble"), the bounce phase, the ball track',
        'if(groundLift){const continuous=Math.hypot(p.x-(lastGroundX??p.x),p.z-(lastGroundZ??p.z))<.40;'+
        ' lastGroundX=p.x;lastGroundZ=p.z;if(!ctx.gaitLive||!continuous)groundLift.reset();'+
        ' const sole=Math.min(...av.gaitProbe.soles());'+
        ' if(gaitGround)root.position.y+=groundLift.solve(sole,dt,true,av.gaitProbe.pelvis.matrixWorld.elements[13]);'+
        ' else groundLift.reset();}\n'+
        '  // for the view: state name (the dribble code keys on "dribble"), the bounce phase, the ball track');
    }
    if(name==='hoops-tall.mjs') {
      code=at(code,' if(gait3)av.gaitV3=gait3;',' if(gait3){av.gaitV3=gait3;globalThis.__gait3=(globalThis.__gait3||0)+1;}');
      code=at(code,'  if(gait3)gait3.apply(','  if(gait3)globalThis.__gait3Apply=(globalThis.__gait3Apply||0)+1;\n  if(gait3)gait3.apply(');
      code=at(code,' if(groundFix)av.groundFix=groundFix;',' if(groundFix){av.groundFix=groundFix;globalThis.__ground=(globalThis.__ground||0)+1;}');
      return at(code,'av.gaitProbe=createPoseProbe(THREE,root);','av.gaitProbe=createPoseProbe(THREE,root,{floor:.008});');
    }
    if(name==='soccer-design-character.mjs'&&!candidate) {
      code=code.replaceAll("if(gait3)gait3.apply(","globalThis.__gait3Apply=(globalThis.__gait3Apply||0)+(gait3?1:0);if(gait3)gait3.apply(");
      return code.replaceAll("if(groundFix){const moved","globalThis.__ground=(globalThis.__ground||0)+(groundFix?1:0);if(groundFix){const moved");
    }
    if(name==='soccer-design-character.mjs'&&candidate) {
      code="import {createGroundLift} from '"+own+"support.mjs"+tag+"';\n"+code;
      const init='const gait=gaitEnabled()?createGaitLayer(T,mixer.getRoot(),{actor:pivot}):null;';
      code=at(code,init,init+'\n const groundLift=gait?createGroundLift({floor:0,maxLift:.13,maxDrop:.13,'+
        'responseRate:32,maxSpeed:3,preventDeepPenetration:false,pelvisStep:.079}):null;'+
        'let lastGroundX,lastGroundZ;',3);
      const applied="gait?.apply(p,dt,{live:s.phase==='playing'&&!p.restartMotion,locomotion:false,upright:/^(?:(?:v9_|v10_)?(?:jog|run|sprint)(?:_[1-5])?|dribble_run)$/.test(this.active)&&['run','sprint'].includes(animation.mode)});";
      return at(code,applied,applied+
        '\n if(groundLift&&this.gaitProbe?.soles){const moved=Math.hypot(p.x-(lastGroundX??p.x),p.z-(lastGroundZ??p.z));'+
        'lastGroundX=p.x;lastGroundZ=p.z;'+
        'const grounded=s.phase==="playing"&&!p.restartMotion&&pivot.position.y<.025&&'+
        '["run","sprint","idle"].includes(this.mode)&&!/dive|slide|header|jump|tackle|restart|aerial|save|fall|get_up/i.test(this.active||"");'+
        'if(!grounded||moved>=.4)groundLift.reset();'+
        'if(grounded){const sole=Math.min(...this.gaitProbe.soles());'+
        'pivot.position.y+=groundLift.solve(sole,dt,true,this.gaitProbe.pelvis.matrixWorld.elements[13]);}}',3);
    }
    return code;
  }
  if (name==='browser-page.mjs') {
    code=at(code,'return { seed, frame: target, actor, state: avatar.motionState, pelvis: sample.pelvis, rest: sample.restPelvis };',
      'const player=incidentRun.state.players.find(p=>p.id===actor);\n'+
      '      return {seed,frame:target,actor,state:avatar.motionState,pelvis:sample.pelvis,rest:sample.restPelvis,'+
      'soleY:sample.soleY,worldPelvis:sample.worldPelvis,engineAction:player.act,engineY:player.y,engineAir:!!player.air,'+
      'hasBall:player.hasBall,shotHeld:player.shotHeld};');
    code=at(code,"now.ball.owner === p.id ? 'carrier' : 'outfield'",
      "p.role==='keeper' ? 'keeper' : now.ball.owner === p.id ? 'carrier' : 'outfield'");
    code=at(code,"const action = ['run', 'sprint', 'idle'].includes(c.mode) ? '' : c.mode;",
      "const intentional = /dive|slide|header|jump|tackle|restart|aerial|save|fall|get_up/i.test(c.active||'') || p.y>.025;\n"+
      "            const action = intentional ? 'intentional' : ['run','sprint','idle'].includes(c.mode) ? '' : c.mode;");
    return at(code,'...analyze(tracks), live, signature:',
      '...analyze(tracks), grounding:globalThis.__groundedAnalyze(tracks), live, signature:',2);
  }
  if (name==='catch-actors.mjs') {
    code="import {createPoseProbe} from '"+own+"pose-probe.mjs"+tag+"';\n"+
      "import {createGroundLift} from '"+own+"support.mjs"+tag+"';\n"+
      "import {gaitEnabled} from './gait-v2.mjs"+tag+"';\n"+code;
    code=at(code,'    root, body, bones, state, mixer, standTime,',
      '    root, body, bones, state, mixer, standTime, groundQA, groundReset,');
    code=at(code,'  const posed = () =>',
      '  const groundQA=createPoseProbe(T,body,{actor:root,floor:.01});\n'+
      '  const groundLift=null;\n'+
      '  function groundReset(){state.t=0;state.run=0;state.throwT=1;mixer.setTime(0);walk.time=standTime;groundLift?.reset();groundFix?.reset();}\n'+
      '  const posed = () =>');
    return at(code,'else { applyThief(dt); if (posed()) ground(); }',
      'else { applyThief(dt); if (posed()) ground();'+
      'if(groundLift){const grounded=root.position.y<.024&&root.visible&&["run","idle"].includes(state.mode);'+
      'body.position.y+=groundLift.solve(Math.min(...groundQA.soles()),dt,grounded);} }');
  }
  if (name==='alpine-runner-view.mjs') {
    code="import {createPoseProbe} from '"+own+"pose-probe.mjs"+tag+"';\n"+code;
    code=at(code,'const animation = createRiderAnimation(rider);',
      'const animation = createRiderAnimation(rider);\n'+
      '  const groundQA={renderer,probe:createPoseProbe(THREE,rider.scene,{actor:player})};');
    code=at(code,'function render(snapshot) {','function render(snapshot,draw=true) {');
    code=at(code,'if (!rqg?.draw(renderer, scene, camera, player)) renderer.render(scene, camera);',
      'if (draw && !rqg?.draw(renderer, scene, camera, player)) renderer.render(scene, camera);');
    return at(code,"mode: 'webgl',","mode: 'webgl', groundQA,");
  }
  if (name==='tennis-view.mjs') {
    code="import {createPoseProbe} from '"+own+"pose-probe.mjs"+tag+"';\n"+
      "import {createGroundLift} from '"+own+"support.mjs"+tag+"';\n"+
      "import {gaitEnabled} from './gait-v2.mjs"+tag+"';\n"+code;
    code=at(code,'let motion=null;const motionApi={};',
      'let motion=null;const motionApi={};let groundQAMotion=Promise.resolve();');
    code=at(code,'modelArrived.then(startMotion);','groundQAMotion=modelArrived.then(startMotion);');
    code=at(code,'if(!lazyLoad)startMotion();','if(!lazyLoad)groundQAMotion=startMotion();');
    code=at(code,'const rk=config.animation.racket,racket=new T.Group()',
      'characters[index].groundProbe=createPoseProbe(T,root,{actor:holders[index],floor:v7?.root ? .09 : .077});\n'+
      '      if(!characters[index].groundProbe?.soles)throw Error("Unsupported tennis shoes");\n'+

      '      const rk=config.animation.racket,racket=new T.Group()');
    code=at(code,'applyMotion(ch,i,state,p,dt,pose);ch.root.updateWorldMatrix(true,true);',
      'applyMotion(ch,i,state,p,dt,pose);ch.root.updateWorldMatrix(true,true);\n'+
      '      if(ch.groundLift){const grounded=state.phase!=="complete"&&!/point_win|childlike_joy/.test(ch.motionName||"");'+
      'ch.root.position.y+=ch.groundLift.solve(Math.min(...ch.groundProbe.soles()),dt,grounded,ch.groundProbe.pelvis.matrixWorld.elements[13]);'+
      'ch.root.updateWorldMatrix(true,true);}');
    code=at(code,'function render(state,dt=0){','function render(state,dt=0,draw=true){');
    code=at(code,'if(!rqg?.draw(renderer,scene,camera,holders[0]))renderer.render(scene,camera);frameCount++;',
      'if(draw&&!rqg?.draw(renderer,scene,camera,holders[0]))renderer.render(scene,camera);frameCount++;');
    return at(code,'return {render,observeFrame,metrics,dispose,setQuality,',
      'const groundQA={renderer,ready:()=>groundQAMotion,details:()=>({motion1:!!motion,motion3:!!motion3,'+
      'courtPath:v7?.root?"v7":"procedural"}),sample:()=>characters.map(ch=>({...ch.groundProbe.sample(),clip:ch.motionName,contactDistance:ch.contactDistance,contactWeight:ch.contactIKWeight})),reset:()=>{'+
      'for(const ch of characters){ch.mixer.setTime(0);ch.reachOffset.set(0,0,0);ch.reachSpeed=0;ch.racketPitch=0;'+
      'ch.motion=null;ch.hipsDrop=0;ch.readyW=undefined;ch.pose25W=0;ch.pose25=null;ch.groundLift?.reset();ch.groundFix?.reset();}}};'+
      'return {groundQA,render,observeFrame,metrics,dispose,setQuality,');
  }
  return code;
}
