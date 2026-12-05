// The browser substitutes these responses in memory. The checkout is read-only.
const url = name => `../design/gait-polish-v2/${name}`;

function replace(code, anchor, replacement, expected = 1) {
  const count = code.split(anchor).length - 1;
  if (count !== expected) throw Error(`Base seam changed (${count}/${expected}): ${anchor}`);
  return code.replaceAll(anchor, replacement);
}

export function override(path, source, wire) {
  if (!['soccer-view.mjs', 'soccer-design-character.mjs', 'hoops-tall.mjs', 'perf-soccer.mjs'].includes(path)) return source;
  let code = source.replace(/\r\n/g, '\n');
  if (path === 'soccer-view.mjs') {
    if (!wire) return source;
    return replace(code, 'character.update(p,s,animation,dt*rate);',
      'character.update(p,s,animation,dt*rate,!(show?.replaying||replay.active));');
  }
  if (path === 'perf-soccer.mjs') {
    return replace(code, 'const assetReadyMs=Math.round(performance.now()-loaded);',
      `const assetReadyMs=Math.round(performance.now()-loaded);
      if(query.get('gaitQA')==='1'){
        session.setPaused(true);
        for(let i=0;i<PIN;i++)session.debug.view.qualitySample(20000,1);
        window.__gaitSoccer={session,createBot,fakeContext,startSoccer,balance};
        return;
      }`);
  }
  const poseImport = `import { makePoseProbe } from '${url('tools/pose-probe.mjs')}';\n`;
  if (path === 'hoops-tall.mjs') {
    code = poseImport + code;
    code = replace(code, 'av.pose=function(p,ctx={},dt){',
      'av.gaitProbe=makePoseProbe(THREE,root);\n av.pose=function(p,ctx={},dt){');
    code = replace(code, 'st.catchUntil=performance.now()+420', 'st.catchUntil=(globalThis.__gaitTickTime??performance.now())+420');
    code = replace(code, 'const catching=ctx.catching||performance.now()<',
      'const catching=ctx.catching||(globalThis.__gaitTickTime??performance.now())<');
    if (!wire) return code;
    code = `import {createGaitV3,gaitV3Enabled,hoopsGaitV3Frame} from '${url('gait-v3.mjs')}';\n` + code;
    code = replace(code, 'if(gait)av.gaitV2=gait;',
      `if(gait)av.gaitV2=gait;
       const gaitV3=gait&&gaitV3Enabled()?createGaitV3(THREE,root,{sport:'hoops'}):null;
       if(gaitV3)av.gaitV3=gaitV3;`);
    code = replace(code, 'if(!(dt>0))return;dt=Math.min(.05,dt);',
      'if(!(dt>0))return;dt=Math.min(.05,dt);gaitV3?.restore();');
    return replace(code, '// for the view: state name',
      'gaitV3?.apply(hoopsGaitV3Frame(p,ctx,plan,dt,{catching,ownsJump}));\n   // for the view: state name');
  }
  code = poseImport + code;
  const controllers = /const mixer=new T\.AnimationMixer\((inst\.root|root)\),motion=createSoccerDesignMotion\(mixer,(clipSets\[0\]|clipSets\[index\]),data,config\);/g;
  if ([...code.matchAll(controllers)].length !== 3) throw Error('Expected three stock soccer motion factories');
  code = code.replace(controllers, `const mixer=new T.AnimationMixer($1);
        const makeMotion=()=>createSoccerDesignMotion(mixer,$2,data,config);
        let motion=makeMotion();`);
  code = replace(code, 'mixer.update(0);characters.push(character);',
    `character.gaitProbe=makePoseProbe(T,character.root,pivot);
        character.gaitQAReset=()=>{
          character.gaitV3QA?.reset();gait?.reset();
          mixer.stopAllAction();mixer.uncacheRoot(character.root);mixer.time=0;
          motion=character.motion=makeMotion();
          character.yaw=null;character.slideYaw=null;character.slideLocked=false;
          character.active=data.initialState;character.mode='idle';mixer.update(0);
        };
        mixer.update(0);characters.push(character);`, 3);
  if (!wire) return code;
  code = `import {createGaitV3,gaitV3Enabled,soccerGaitV3Frame} from '${url('gait-v3.mjs')}';\n` + code;
  const construction = 'const gait=gaitEnabled()?createGaitLayer(T,mixer.getRoot(),{actor:pivot}):null;';
  code = replace(code, construction, `${construction}
         const gaitV3=gait&&gaitV3Enabled()?createGaitV3(T,mixer.getRoot(),{actor:pivot,sport:'soccer'}):null;`, 3);
  code = replace(code, 'character.gaitProbe=makePoseProbe(T,character.root,pivot);',
    'character.gaitProbe=makePoseProbe(T,character.root,pivot);character.gaitV3QA=gaitV3;', 3);
  code = replace(code, 'if(characterDisposed)return;\n',
    'if(characterDisposed)return;\n            if(dt>0||p.restartMotion)gaitV3?.restore();\n', 3);
  code = replace(code, 'update(p,s,animation,dt){', 'update(p,s,animation,dt,gaitV3Live=true){', 3);
  const lastV2 = /^(\s*)gait\?\.apply\(p,dt,\{live:s\.phase==='playing'.+\);$/gm;
  if ([...code.matchAll(lastV2)].length !== 3) throw Error('Expected three stock soccer gait applications');
  return code.replace(lastV2, "$&\n$1gaitV3?.apply(soccerGaitV3Frame(p,s,animation,this.active,dt,pivot.visible&&gaitV3Live));");
}
