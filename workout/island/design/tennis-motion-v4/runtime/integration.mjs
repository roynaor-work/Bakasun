// SPDX-License-Identifier: CC0-1.0
// Proposed consumer contract only. Does not install itself into the game.
export function selectMotion({index=0,player,phase,server,winner,shot,ball,contact,faults=0,hand='Right',centerX=0,halfLength=9}){
 const suffix=hand==='Left'?'lh':'rh';
 if(['point','game','complete'].includes(phase))return winner===index?'point_win':winner===1-index?'point_disappointment':'ready';
 if(phase==='toss'&&server===index||player.serving&&player.swing>0)return faults>0?'serve_second':'serve_first';
 if(player.swing>0&&player.contactPoint){
  const h=player.contactPoint.y;
  if(shot?.side===index&&shot.drop)return 'drop_shot';
  if(h>=1.75)return 'smash';
  if(Math.abs(player.z)<=Math.min(4,halfLength*.45)){
   if(h<.45&&(ball?.bounces??1)>0)return 'half_volley';
   return h<1?'volley_low':'volley_high';
  }
  return player.stroke==='backhand'?'backhand_'+suffix:'forehand_'+suffix;
 }
 const vx=player.vx||0,vz=player.vz||0,speed=Math.hypot(vx,vz),sign=index===0?-1:1,localX=sign*vx,forward=sign*vz;
 if(speed<.12)return 'ready';
 if(forward<-.45&&Math.abs(forward)>Math.abs(localX))return 'backpedal_defense';
 if(contact?.side===index&&Math.abs(contact.x-player.x)>=1&&speed>1)return localX>0?'wide_slide_left':'wide_slide_right';
 if((centerX-player.x)*vx>0&&Math.abs(player.x-centerX)>.6)return localX>0?'recover_from_right':'recover_from_left';
 return localX>=0?'adjust_left':'adjust_right';
}
export function contactTime(clip){return clip.events.find(e=>e.type==='contact')?.time??null;}
export function startAtContact(clip,engineContactTime){const t=contactTime(clip);return t===null?engineContactTime:engineContactTime-t;}
// Same contact fraction used by tennis-motion.mjs: hit already starts at contact.
export function strokeTime(clip,progress,contactFraction){
 const at=contactTime(clip);if(at===null)return Math.max(0,Math.min(clip.duration,progress*clip.duration));
 const u=Math.max(0,Math.min(1,progress));return u<contactFraction?u/Math.max(1e-9,contactFraction)*at:at+(u-contactFraction)/Math.max(1e-9,1-contactFraction)*(clip.duration-at);
}
// Rebase a displacement clip at a boundary without reversing its court travel.
export function rebasePose(pose,offset){return {...pose,hips:pose.hips.map((v,i)=>v+(i===1?0:offset[i]))};}
// An axis convention conversion keeps anatomical names. It is not clip mirroring.
export function directionsForCharacter(directions,leftHipLocalX){const sign=leftHipLocalX>=0?1:-1;return Object.fromEntries(Object.entries(directions).map(([k,d])=>[k,[sign*d[0],d[1],d[2]]]));}
