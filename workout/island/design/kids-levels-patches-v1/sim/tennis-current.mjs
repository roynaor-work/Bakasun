/** Current session flags and touch inputs, with the existing profile's reaction,
 * lost-tap share and triangular timing/position error. Kept separate from the
 * historical held-hit proxy so both measurements can be reproduced. */
import path from 'node:path';
import {pathToFileURL} from 'node:url';
export async function makeCurrentTennis(repo,{serveOnly=false}={}){
 const {createTennis}=await import(pathToFileURL(path.join(repo,'workout/island/minigames/tennis.mjs')));
 const {seededRandom}=await import(pathToFileURL(path.join(repo,'workout/island/minigames/context.mjs')));
 return function playCurrentTennis({config,stage,seed,profile:p}){
  const c=config.minigames.tennis,rank=stage<2?1:stage<4?2:stage<7?3:stage<11?4:5;
  const m=createTennis({config:c,stage,seed:seed*7+3,difficulty:'easy',ranks:{speed:rank,hit:rank,serve:rank},phoneFixE:true,stopDead:true,playOut:true,returnMeter:true,softDrop:true,receiveChoice:true});
  const s=m.getState(),r=seededRandom(seed*191+17),dt=1/60;
  let serveAt=1,tossAt=null,shotKey=null,plan=null,nextAim=0,aimAt=null,lost=0,points=0,lastPoint=0,failAt=null;
  for(let f=0;f<60*900&&s.phase!=='complete';f++){
   const t=f*dt,input={};
   if(s.pointNumber!==lastPoint){lastPoint=s.pointNumber;points++;if(s.event?.winner===1||s.lastPointWinner===1){lost++;if(failAt===null)failAt=t;}}
   if(s.server===0&&s.phase==='serve'){
    if(tossAt!==null){tossAt=null;serveAt=t+.8+r();}
    if(t>=serveAt){input.serve=true;serveAt=t+.4;}
   }else if(s.server===0&&s.phase==='toss'){
    if(tossAt===null)tossAt={err:(r()+r()-1)*(.06+.16*p.noise),done:0};
    const half=c.serve.tossSeconds/2,phase=s.phaseTime%c.serve.tossSeconds,want=half+tossAt.err;
    if(Math.abs(phase-want)<dt&&t>=tossAt.done){if(r()>p.miss)input.serve=true;tossAt.done=t+.3;}
   }else if(s.phase==='rally'&&s.contact?.side===0&&s.ball.lastHitter===1){
    const key=s.contact.at;
    if(key!==shotKey){shotKey=key;plan={see:t+p.reaction*(.8+.4*r()),off:[(r()*2-1)*.7*p.noise,(r()*2-1)*.5*p.noise],press:r()>p.miss,err:(r()+r()-1)*(.06+.16*p.noise),done:false};aimAt=null;}
    if(!serveOnly&&t>=plan.see){
     if(t>=nextAim||!aimAt){nextAim=t+p.reaction*.5;aimAt=[s.contact.x+plan.off[0],s.contact.z+plan.off[1]];}
     const me=s.players[0],dx=aimAt[0]-me.x,dz=aimAt[1]-me.z,d=Math.hypot(dx,dz);
     if(d>.3){input.move=dx/d;input.moveZ=dz/d;}
     if(plan.press&&!plan.done&&s.elapsed>=s.contact.at+plan.err){input.swing=true;plan.done=true;}
    }
   }
   // applyTennisSample maps the same visible stick into the shot's manual aim.
   const length=Math.hypot(input.move||0,input.moveZ||0);
   input.aim={x:input.move||0,z:input.moveZ||0,manual:length>0};
   m.update(dt,input);
  }
  const res=s.result||m.result;
  return {assists:s.returnAssists||0,win:!!res?.won,seconds:+s.elapsed.toFixed(1),failAt,errors:lost,hazards:points,note:res?`${res.gamesFor}-${res.gamesAgainst}`:'timeout '+s.phase};
 };
}
