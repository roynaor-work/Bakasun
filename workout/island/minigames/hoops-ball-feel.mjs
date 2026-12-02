/** Ball feel v1 in basketball (Codex package design/ball-feel-v1, runtime copies ball-feel.mjs / ball-feel-nets.mjs / ball-feel-atlas.mjs).
 * Loaded by hoops-view.mjs only with `?ballFeel=1` (dynamic import; off by default). Presentation only: the engine, the ball's physics, the
 * shot result and the events are untouched. What it adds: spin from the displayed motion, a squash of up to 8% on the contacts the engine
 * already reports (rim, board, floor), one soft shadow (the old ball shadow is hidden), a short trail on hard shots and passes, and a new
 * net per basket (8 pinned + 32 free knots) that the existing rim motion carries and that swings on rim contacts and made baskets.
 * Events wait until the displayed tick reaches theirs (queue of 32), each consumed once; a replay resets the ball and the nets. */
import {createBallFeel} from './ball-feel.mjs';
import {createBasketNet} from './ball-feel-nets.mjs';

const QUEUE=32;
/** `ball` = the existing ball model (re-parented under the feel's spin node, centred at its origin). `nets` = dyn.nets of the venue. */
export function createHoopsBallFeel({scene,ball,court,nets=[],floorY=.014,reducedMotion=false}){
 scene.remove(ball);ball.position.set(0,0,0);ball.rotation.set(0,0,0);
 const feel=createBallFeel({visual:ball,radius:court.ballR,sport:'hoops',floorY,reducedMotion});
 scene.add(feel.root,feel.overlay);
 // one new net per basket, in the parent of the old one, centred on the rim; the old net is only hidden (rim, board and frame stay)
 const baskets=[],motionNets=[];
 for(const n of nets){
  const parent=n.mesh.parent;if(!parent)continue;
  const net=createBasketNet({radius:court.rimR,depth:.42,reducedMotion});
  parent.updateMatrixWorld(true);net.mesh.position.copy(parent.worldToLocal(n.mesh.position.clone().set(n.side*court.rimX,court.rimY,0)));
  parent.add(net.mesh);n.mesh.visible=false;
  baskets.push({side:n.side,net,old:n.mesh});motionNets.push({mesh:net.mesh,side:n.side,swing:0,base:net.mesh.geometry.attributes.position.array.slice()});
 }
 const queue=[],shotTouches=new Map(),last={x:0,y:0,z:0,ok:false},velocity={x:0,y:0,z:0};let wasReplay=false,hits=0,impacts=0;
 const netFor=side=>baskets.find(b=>b.side===side)?.net||null;
 function fire(e,snapshot){
  if(e.type==='contact'){
   const speed=Number.isFinite(e.speed)?e.speed:0,what=e.what;
   if(what==='rim'||what==='board'||what==='floor'){
    const n=Number.isFinite(e.nx)?{x:e.nx,y:e.ny,z:e.nz}:{x:0,y:1,z:0},ground=what==='floor';
    feel.impact({speed,normal:ground?{x:0,y:1,z:0}:n,ground,point:Number.isFinite(e.x)?{x:e.x,z:e.z}:feel.root.position});impacts++;
   }
   if(what==='rim'){
    const side=e.side??Math.sign(e.x||0),net=netFor(side);
    if(net){net.hit({kind:'rim',speed,x:((e.x??side*court.rimX)-side*court.rimX),z:e.z??0});hits++;}
    if(e.shotId!=null)shotTouches.set(e.shotId,true);
    shotTouches.set('last',true);
   }
  }else if(e.type==='score'&&!e.goaltend){
   const side=e.side??snapshot?.dir?.[e.team],net=netFor(side);
   const touched=e.shotId!=null?shotTouches.get(e.shotId):shotTouches.get('last');
   if(net){net.hit({kind:'swish',speed:touched?3:6});hits++;}
   shotTouches.clear();
  }else if(e.type==='shotStart')shotTouches.delete('last');
 }
 return {
  root:feel.root,nets:motionNets,
  /** Called from the view's effects(): the events wait in a bounded queue for the displayed tick. */
  effects(events,snapshot){
   for(const e of events){if(!['contact','score','shotStart'].includes(e.type))continue;queue.push({e,snapshot});if(queue.length>QUEUE)queue.shift();}
  },
  /** Once per frame after the ball has its final displayed position. */
  update(dt,{displayTick,replay=false,held=false,hard=false,camera,visible}){
   if(replay!==wasReplay){wasReplay=replay;this.reset();}
   if(!replay)for(let i=0;i<queue.length;){const q=queue[i];if(!Number.isFinite(q.e.tick)||q.e.tick<=displayTick+1e-6){queue.splice(i,1);fire(q.e,q.snapshot);}else i++;}
   const p=feel.root.position;
   if(last.ok&&dt>0){const dx=p.x-last.x,dy=p.y-last.y,dz=p.z-last.z;
    // a jump of more than 2 m in one frame is a teleport (inbound, replay cut): no spin from it
    if(dx*dx+dy*dy+dz*dz>4){velocity.x=velocity.y=velocity.z=0;}else{velocity.x=dx/dt;velocity.y=dy/dt;velocity.z=dz/dt;}}
   last.x=p.x;last.y=p.y;last.z=p.z;last.ok=true;
   const grounded=p.y<=court.ballR+floorY+.03&&Math.abs(velocity.y)<1.5;
   feel.update(dt,{velocity,grounded,held,hard,camera,visible});
   for(const b of baskets)b.net.update(dt);
  },
  reset(){queue.length=0;shotTouches.clear();last.ok=false;feel.reset();for(const b of baskets)b.net.reset();},
  metrics(){return {...feel.metrics(),nets:baskets.map(b=>b.net.metrics()),queue:queue.length,hits,impacts};},
  dispose(){feel.dispose();for(const b of baskets){b.net.dispose();b.old.visible=true;}baskets.length=0;},
 };
}
