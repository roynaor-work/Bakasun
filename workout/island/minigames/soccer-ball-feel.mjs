/** Ball feel v1 in soccer (Codex package design/ball-feel-v1, runtime copies ball-feel.mjs / ball-feel-nets.mjs / ball-feel-atlas.mjs).
 * Loaded by soccer-view.mjs only with `?ballFeel=1` (dynamic import; off by default). Presentation only: the simulation, the ball's flight,
 * the goal decision and the events are untouched. The ball root keeps its world position (every reader of `ballRoot.position` is unchanged);
 * its matrix is composed from the feel's spin and squash (matrixAutoUpdate off), so the design ball, the kit ball and the fallback ball are
 * all carried without being re-parented. It adds: spin from the shown motion, a squash of up to 8% on a bounce, one soft shadow (the old ball
 * shadow instance is drawn at size 0), a short trail after a shot, and new goal nets on the v24 pitch kit (its merged net hidden, the frames
 * kept) that bulge when the shown ball reaches the back of the goal. soccer-v24-fx skips its trail, net ripple and landing dust meanwhile. */
import * as T from '../vendor/three.module.js';
import {createBallFeel} from './ball-feel.mjs';
import {createGoalNet} from './ball-feel-nets.mjs';

export const SOCCER_BALL_FEEL_FX_SKIP=Object.freeze(new Set(['ball-trail','goal-net-ripple','landing-turf']));
const SHOT_WINDOW=.9,GOAL_WAIT=.18;

export function createSoccerBallFeel({scene,config,ballRoot,reducedMotion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches===true}){
 const scale=ballRoot.scale.x||1,radius=config.physics.ballRadius*scale,hx=config.pitch.length/2;
 const proxy=new T.Group(),feel=createBallFeel({visual:proxy,radius,sport:'soccer',floorY:.03,reducedMotion});
 scene.add(feel.overlay);ballRoot.matrixAutoUpdate=false;
 const goal={width:config.pitch.goalWidth,height:config.pitch.goalHeight,depth:config.pitch.goalDepth};
 const nets=[1,-1].map(side=>{const net=createGoalNet({...goal,reducedMotion});net.mesh.position.x=side*hx;if(side<0)net.mesh.rotation.y=Math.PI;net.mesh.visible=false;scene.add(net.mesh);return {side,net};});
 const last={x:0,y:0,z:0,ok:false},velocity={x:0,y:0,z:0};
 let kitNets=null,lastEvent=null,shotWindow=0,pendingGoal=null,wasReplay=false,prevVy=0,impacts=0,netHits=0;
 function hitNet(side,b,speed){const n=nets.find(x=>x.side===side);if(!n||!n.net.mesh.visible)return;n.net.hit({y:b.y,z:side>0?b.z:-b.z,speed});netHits++;}
 return {
  fxSkip:SOCCER_BALL_FEEL_FX_SKIP,
  /** Once per frame after the ball root has its final position. `live` = the live state (events), `shown` = the drawn one. */
  update(dt,{live,shown,held=false,camera,kitReady=false,replay=false}){
   if(replay!==wasReplay){wasReplay=replay;this.reset();}
   // nets: only over the v24 pitch kit (its merged net is hidden, posts and bar stay); otherwise the old nets are kept
   if(kitReady&&!kitNets){kitNets=scene.getObjectByName('soccer-v24-nets');}
   if(kitNets)kitNets.visible=!kitReady;for(const n of nets)n.net.mesh.visible=kitReady;
   const b=shown.ball;
   if(live.eventId!==lastEvent){lastEvent=live.eventId;const type=live.event?.type;
    if(type==='shot')shotWindow=SHOT_WINDOW;
    if(type==='goal'&&!replay)pendingGoal={side:Math.sign(live.ball.x)||1,age:0,speed:Math.max(4,Math.abs(live.ball.vx||0))};}
   shotWindow=Math.max(0,shotWindow-Math.max(0,dt));
   if(pendingGoal){pendingGoal.age+=Math.max(0,dt);
    // the goal event comes as the ball crosses the line: the net moves when the shown ball reaches the back (or after 180 ms at the latest)
    if(Math.abs(b.x)>=hx+goal.depth*.8||pendingGoal.age>=GOAL_WAIT){hitNet(pendingGoal.side,b,pendingGoal.speed);pendingGoal=null;}}
   // a bounce of a free ball: the simulated vertical speed turns from falling to rising near the grass
   const vy=b.vy||0,free=b.owner===null||b.owner===undefined;
   if(free&&prevVy<-1.5&&vy>=0&&b.y<config.physics.ballRadius+.25){feel.impact({speed:-prevVy,normal:{x:0,y:1,z:0},ground:true,point:ballRoot.position});impacts++;}
   prevVy=vy;
   const p=ballRoot.position;feel.root.position.copy(p);
   if(last.ok&&dt>0){const dx=p.x-last.x,dy=p.y-last.y,dz=p.z-last.z;if(dx*dx+dy*dy+dz*dz>4){velocity.x=velocity.y=velocity.z=0;}else{velocity.x=dx/dt;velocity.y=dy/dt;velocity.z=dz/dt;}}
   last.x=p.x;last.y=p.y;last.z=p.z;last.ok=true;
   const grounded=p.y<=radius+.06&&Math.abs(velocity.y)<1.5;
   feel.update(dt,{velocity,grounded,held,hard:free&&shotWindow>0,camera,visible:ballRoot.visible});
   for(const n of nets)n.net.update(dt);
   feel.root.updateMatrixWorld(true);ballRoot.matrix.copy(proxy.matrixWorld).scale(ballRoot.scale);ballRoot.matrixWorldNeedsUpdate=true;
  },
  reset(){last.ok=false;pendingGoal=null;shotWindow=0;prevVy=0;feel.reset();for(const n of nets)n.net.reset();},
  metrics(){return {...feel.metrics(),nets:nets.map(n=>({side:n.side,visible:n.net.mesh.visible,...n.net.metrics()})),impacts,netHits};},
  dispose(){feel.dispose();for(const n of nets)n.net.dispose();if(kitNets)kitNets.visible=true;ballRoot.matrixAutoUpdate=true;},
 };
}
