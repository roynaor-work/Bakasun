/** Original trajectory-driven basketball motion author. CC0-1.0.
 * Instances use the requested physics tick, but canonical keys remain 30 Hz.
 */
import {replayCurve,sampleCurve,acceleration} from '../tools/engine-curves.mjs';
import {pose,euler,qi,rotate,sub,add,smooth,clamp} from './math.mjs';

export const definitions = [
 {id:'ready',kind:'pivot',label:'עמדת מוצא',entrySpeed:0,angle:0,duration:.4,domain:[0,0]},
 {id:'stop_sprint',kind:'stop',label:'עצירה מספרינט',entrySpeed:9,domain:[6,9]},
 {id:'stop_sprint_long',kind:'stop',label:'עצירת ספרינט ממושכת',entrySpeed:9,stopTime:.7,domain:[6,9]},
 {id:'stop_run',kind:'stop',label:'עצירה מריצה',entrySpeed:5,domain:[3.5,6]},
 {id:'slow_jog',kind:'stop',label:'האטה מג׳וג',entrySpeed:2.75,domain:[.8,3.5]},
 {id:'slide_left',kind:'slide',label:'החלקת הגנה שמאלה',entrySpeed:3,direction:Math.PI/2,domain:[.8,5.3],loop:true},
 {id:'slide_right',kind:'slide',label:'החלקת הגנה ימינה',entrySpeed:3,direction:-Math.PI/2,domain:[.8,5.3],loop:true},
 ...[-1,1].flatMap(sign=>[45,90].map(deg=>({id:`cut_${sign>0?'left':'right'}_${deg}`,kind:'cut',label:`חיתוך ${deg} ${sign>0?'שמאלה':'ימינה'}`,entrySpeed:5,angle:sign*deg*Math.PI/180,domain:[2,9],angleDomain:[45,90]}))),
 ...[-1,1].map(sign=>({id:`pivot_${sign>0?'left':'right'}`,kind:'pivot',label:`פיבוט ${sign>0?'שמאלה':'ימינה'}`,entrySpeed:0,angle:sign*Math.PI/2,duration:.6,domain:[0,0]})),
 {id:'launch',kind:'start',label:'זינוק מעמידה',entrySpeed:5,targetSpeed:5,direction:0,duration:.6,domain:[.8,9]},
 ...[-1,1].map(sign=>({id:`defense_stop_${sign>0?'left':'right'}`,kind:'defense_stop',label:`עצירת הגנה ${sign>0?'משמאל':'מימין'}`,entrySpeed:3,direction:sign*Math.PI/2,domain:[.8,5.3]})),
];
export const cadence = speed => 1.3 + .58 * speed;
const copy = x => JSON.parse(JSON.stringify(x));
const round = x => Math.round(x*1e8)/1e8;

export function instantiate(idOrDef, options={}) {
 const def=typeof idOrDef==='string'?definitions.find(x=>x.id===idOrDef):idOrDef;
 if (def==null) throw Error('Unknown locomotion definition');
 const d={...def,...options}, speed=d.entrySpeed, dt=d.dt??1/60;
 if(d.kind==='start' && options.targetSpeed===undefined)d.targetSpeed=speed;
 if (speed<def.domain[0]-1e-8 || speed>def.domain[1]+1e-8) throw Error('Speed outside authored domain');
 const stop=d.kind==='stop'||d.kind==='defense_stop', slide=d.kind==='slide';
 const brakeTime=d.stopTime??speed/acceleration(d);
 const cycleSeconds=slide?Math.ceil(30/cadence(speed))/30:null;
 const duration=slide?cycleSeconds:Math.ceil(30*(d.duration??(stop?brakeTime+.24:.6)))/30;
 const curve=replayCurve({...d,duration,dt});
 let distance=0;
 curve.forEach((p,i)=>{if(i>0)distance+=Math.hypot(p.x-curve[i-1].x,p.z-curve[i-1].z);p.distance=distance;});
 const sample=t=>{
  const p=sampleCurve(curve,t),i=Math.min(curve.length-2,Math.max(0,Math.floor(t/dt))),a=curve[i],b=curve[i+1];
  p.distance=a.distance+(b.distance-a.distance)*clamp((t-a.t)/(b.t-a.t));return p;
 };
 const atDistance=s=>{
  if(s<=0){const p=curve[0],a=d.direction??0;return {...p,x:p.x+Math.sin(a)*s,z:p.z+Math.cos(a)*s};}
  if(s>=distance){const p=curve.at(-1);if(stop)return p;const v=Math.hypot(p.vx,p.vz)||1;return {...p,x:p.x+p.vx/v*(s-distance),z:p.z+p.vz/v*(s-distance)};}
  let lo=0,hi=curve.length-1;while(hi-lo>1){const mid=(lo+hi)>>1;if(curve[mid].distance>s)hi=mid;else lo=mid;}
  const a=curve[lo],b=curve[hi],u=(s-a.distance)/(b.distance-a.distance||1);return {x:a.x+(b.x-a.x)*u,z:a.z+(b.z-a.z)*u,yaw:a.yaw+(b.yaw-a.yaw)*u};
 };
 const stride=slide?speed*cycleSeconds:stop?1.05+.033*speed:Math.max(1.05,speed/(1.4+.18*speed));
 const duty=slide?.54:stop?.50:.32;
 const phaseEnd=distance/stride, gatherPhase=Math.ceil(phaseEnd);
 // Finish gathering two native frames before the end, with both feet down.
 const phase=t=>slide?t/cycleSeconds:stop&&t>brakeTime?phaseEnd+(gatherPhase-phaseEnd)*smooth((t-brakeTime)/Math.max(1/30,duration-brakeTime-2/30)):sample(t).distance/stride;
 const foot=(side,t)=>{
  const offset=side==='Left'?0:.5, sign=side==='Left'?1:-1,q=phase(t)+offset,k=Math.floor(q),u=q-k;
  const width=slide?Math.max(.22,stride*.28):.14;
  const anchor=cycle=>{
   const s=(cycle+duty/2-offset)*stride,p=atDistance(s),yaw=slide?0:p.yaw;
   return {position:[p.x+Math.cos(yaw)*sign*width,.08,p.z-Math.sin(yaw)*sign*width],yaw};
  };
  const a=anchor(k),b=anchor(k+1);
  if(u<=duty)return {...a,contact:true,key:k};
  const v=(u-duty)/(1-duty),w=smooth(v);
  return {position:a.position.map((x,i)=>x+(b.position[i]-x)*w+(i===1?(.10+Math.min(speed,9)*.006)*Math.sin(Math.PI*v):0)),yaw:a.yaw+(b.yaw-a.yaw)*w,contact:false,key:k};
 };
 const frames=[],states=[];
 for(let i=0;i<=Math.round(duration*30);i++){
  const t=i/30,body=sample(t),root=[body.x,0,body.z],feet={};
  for(const side of ['Left','Right'])feet[side]=foot(side,t);
  if(d.kind==='pivot'){
   const ready=d.id==='ready',planted=(d.angle??0)>=0?'Left':'Right',free=planted==='Left'?'Right':'Left',sign=planted==='Left'?1:-1;
   feet[planted]={position:[sign*.14,.08,0],yaw:0,contact:true,key:0};
   const u=smooth(clamp((t-.0666666667)/(duration-.1666666667))),a=ready?0:(d.angle??0)*u;
   const v=rotate(euler(0,a*180/Math.PI,0),[-sign*.28,0,0]),contact=ready||t<=.0666666667||t>=duration-.1;
   feet[free]={position:[sign*.14+v[0],.08+(contact?0:.10*Math.sin(Math.PI*u)),v[2]],yaw:a,contact,key:t<duration-.1?0:1};
  }
  const yaw=euler(0,body.yaw*180/Math.PI,0),local=p=>rotate(qi(yaw),sub(p,root));
  const slideWidth=slide?Math.max(.22,stride*.28):.14;
  const h=slide?Math.max(.48,.70-(slideWidth-.22)*1.25):Math.min(.70,.08+Math.sqrt(Math.max(.10,.73**2-(stride*duty/2+.02)**2-.04**2))-.025);
  const lean=stop?-10*smooth(t/Math.max(.1,brakeTime))*(1-smooth((t-brakeTime)/.24)):d.kind==='start'?12*(1-t/duration):d.kind==='cut'?6:0;
  const p=pose({hips:[0,h+.012*Math.sin(phase(t)*Math.PI*2),0],lean,
   leftFoot:local(feet.Left.position),rightFoot:local(feet.Right.position),
   leftFootYaw:(feet.Left.yaw-body.yaw)*180/Math.PI,rightFootYaw:(feet.Right.yaw-body.yaw)*180/Math.PI,
   leftHand:slide?[.38,.99,.12]:[.24,.94,.18+.09*Math.sin(phase(t)*Math.PI*2)],
   rightHand:slide?[-.38,.99,.12]:[-.24,.94,.18-.09*Math.sin(phase(t)*Math.PI*2)]});
  p.root=root;p.rotations.Root=yaw;
  frames.push({time:t,hips:p.hips.map(round),root:root.map(round),rotations:Object.fromEntries(Object.entries(p.rotations).map(([n,q])=>[n,q.map(round)])),reachError:p.reachError});
  states.push(feet);
 }
 const supports=[];
 for(const side of ['Left','Right']){
  let start=null,key=null;
  const finish=end=>{if(start==null)return;if(end-start>=1){const f=states[start][side];supports.push({bone:side+'Foot',start:start/30,end:end/30,local:[0,-.08,0],anchor:[f.position[0],0,f.position[2]],yaw:f.yaw,heel:[0,-.08,-.08],toe:[0,-.08,.16]});}start=null;};
  states.forEach((f,i)=>{const s=f[side];if(s.contact){if(start==null){start=i;key=s.key;}else if(s.key!==key){finish(i-1);start=i;key=s.key;}}else finish(i-1);});finish(states.length-1);
 }
 const events=supports.flatMap(s=>[{type:'plant',event:'plant',bone:s.bone,time:s.start,frame:Math.round(s.start*30)},{type:'release',event:'release',bone:s.bone,time:s.end,frame:Math.round(s.end*30)}]).sort((a,b)=>a.time-b.time);
 if(stop){const time=Math.ceil(brakeTime/dt)*dt;events.push({type:'stop',event:'stop',time,frame:Math.round(time*30)});}
 events.sort((a,b)=>a.time-b.time);
 const path={frame:'clip',unit:'meters',rate:30,samples:frames.map(f=>[f.root[0],f.root[2]]),speeds:frames.map(f=>round(sample(f.time).speed)),yaws:frames.map(f=>round(sample(f.time).yaw))};
 if(d.kind==='pivot')path.yaws=frames.map(f=>2*Math.atan2(f.rotations.Root[1],f.rotations.Root[3]));
 return {id:d.id,label:d.label,category:d.kind,role:'basketball',duration,durationSeconds:duration,nativeRate:30,frameCount:frames.length,loop:slide,rootMotion:true,license:'CC0-1.0',coreRange:{start:0,end:stop?Math.min(duration,Math.ceil(brakeTime/dt)*dt):duration,duration:stop?Math.min(duration,Math.ceil(brakeTime/dt)*dt):duration},variant:{entrySpeedMps:speed,targetSpeedMps:d.targetSpeed??(stop?0:speed),angleDegrees:(d.angle??0)*180/Math.PI,physicsDt:dt,skill:d.skill??.75,user:d.user??true,stopTime:d.stopTime??null},domain:def.domain,definition:copy(def),cadenceHz:slide?1/cycleSeconds:null,strideMeters:stride,events,supports,path,curve,entry:{reference:'displayed',phase:0,blendSeconds:.12,curve:'cubic-smoothstep-support-IK'},exit:{reference:'ready',phase:0,blendSeconds:.12,curve:'cubic-smoothstep-support-IK'},frames};
}
