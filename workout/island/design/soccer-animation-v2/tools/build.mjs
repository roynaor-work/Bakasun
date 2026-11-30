// SPDX-License-Identifier: CC0-1.0
// Original soccer performances. Offline deterministic 30 Hz canonical-18 bake.
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {bones,pose,fk,point,solve,curve,euler,rotate,add,sub,mul,mix,slerp,qm,I} from './rig.mjs';
import {unpack,readAccessor,compact} from './glb.mjs';
const root=new URL('../',import.meta.url), rate=30, R=.11, sole=[0,-.08,0];
const read=p=>fs.readFile(new URL(p,root));
const write=(p,s)=>fs.writeFile(new URL(p,root),s);
const hash=b=>createHash('sha256').update(b).digest('hex');
const round=(k,v)=>typeof v==='number'?Math.round(v*1e7)/1e7:v;
const template=unpack(await read('runtime/reference/idle_relaxed.glb'));
const idle={hips:[0,.785,0],rotations:Object.fromEntries(bones.map(b=>[b.name,[...I]]))};
for(const c of template.document.animations[0].channels){const s=template.document.animations[0].samplers[c.sampler],v=readAccessor(template,s.output).values,n=template.document.nodes[c.target.node].name;if(c.target.path==='rotation')idle.rotations[n]=v.slice(0,4);if(n==='Hips'&&c.target.path==='translation')idle.hips=v.slice(0,3);}
const iw=fk(idle), targets=Object.fromEntries(['LeftFoot','RightFoot','LeftHand','RightHand'].map(n=>[n[0].toLowerCase()+n.slice(1),iw[n].position]));
const C=(t,k)=>curve(k,t), seq=(t,...v)=>C(t,v), blend=(a,b,u)=>({hips:mix(a.hips,b.hips,u),rotations:Object.fromEntries(bones.map(({name})=>[name,slerp(a.rotations[name],b.rotations[name],u)]))});
function facing(p,yaw){const q=euler(0,yaw);return {...p,hips:rotate(q,p.hips),rotations:{...p.rotations,Hips:qm(q,p.rotations.Hips)}};}
const cue=(type,u,bone,local=[0,0,0],extra={})=>({type,u,bone,local,...extra});
const specs=[];
function addSpec(id,label,duration,fn,events,options={}){specs.push({id,label,duration,fn,events,...options});}
function base(s={}){return pose({...targets,...s});}
function hands(a){return {leftHand:add(targets.leftHand,[.11*Math.abs(a),.12*Math.abs(a),-.14*a]),rightHand:add(targets.rightHand,[-.11*Math.abs(a),.12*Math.abs(a),.14*a])};}

// Three distinct cadences, low centre of mass, alternating flight and contact.
for(const [speed,cycle,height] of [[2.5,.8,.2],[4.5,2/3,.24],[6.5,8/15,.28]]){
 const duration=cycle*3+.8,id=`dribble_${speed===2.5?'slow':speed===4.5?'medium':'fast'}`;
 function gait(t){const phase=(Math.max(0,Math.min(cycle*3,t-.4))/cycle)%1;
  function foot(offset,side){const u=(phase+offset)%1,anchor=targets[side+'Foot'];if(u<.38)return anchor;const v=(u-.38)/.62;return add(anchor,[0,height*Math.sin(Math.PI*v),-.22*Math.sin(2*Math.PI*v)]);}
  const a=Math.sin(2*Math.PI*phase),active=C(t,[[0,0],[.4,1],[duration-.4,1],[duration,0]]);
  return base({hips:[.018*a,.705+.027*Math.cos(4*Math.PI*phase),.015],lean:22,head:-12,leftFoot:foot(0,'left'),rightFoot:foot(.5,'right'),leftHand:[.24,.92,.18+.15*a],rightHand:[-.24,.92,.18-.15*a],leftElbow:[.3,-.5,-1],rightElbow:[-.3,-.5,-1],leftFootPitch:0,rightFootPitch:0});}
 const events=Array.from({length:3},(_,j)=>({type:'touch',time:.4+(j+.5)*cycle,bone:'RightFoot',local:[0,.03,.14]}));
 addSpec(id,`דריבל שפוף · ${speed} מ׳ לשנייה`,duration,gait,events,{gait:true,cycle,speed,notes:'Three low running cycles with alternating support, bent elbows, forward trunk and repeated controlled right-foot touches. Full clip includes still entry and exit; repeat only coreRange.'});
}
for(const sign of [1,-1]){
 const id=sign===1?'feint_left':'feint_right';
 addSpec(id,sign===1?'הטעיית גוף שמאלה':'הטעיית גוף ימינה',1.8,(t,u)=>{const a=seq(u,[0,0],[.25,sign],[.48,-sign*.55],[.8,0],[1,0]);return base({hips:[.085*a,.745-.035*Math.abs(a),0],roll:-12*a,twist:17*a,headYaw:-12*a,...hands(a),rightFoot:seq(u,[0,targets.rightFoot],[.3,[-.19,.12,.16]],[.55,[-.11,.08,.26]],[.8,targets.rightFoot],[1,targets.rightFoot])});},[cue('deceive',.27,'Chest'),cue('touch',.55,'RightFoot',[0,.03,.14])],{rightAir:[.08,.8],notes:'Load one hip and shoulder, sell the first direction, counter-shift and touch across the defender.'});
}
addSpec('turn_180','סיבוב 180 מעלות עם כדור',2.6,(t,u)=>{
 const yaw=seq(u,[0,0],[.15,0],[.38,65],[.63,125],[.84,180],[1,180]);
 const feet={};for(const side of ['left','right']){const offset=side==='left'?0:.22,phase=Math.max(0,Math.min(1,(u-.18-offset)/.4));const fy=side==='left'?seq(u,[0,0],[.33,0],[.56,180],[1,180]):seq(u,[0,0],[.15,0],[.4,90],[.58,90],[.8,180],[1,180]);const lift=side==='left'?seq(u,[0,0],[.34,0],[.45,.14],[.57,0],[1,0]):seq(u,[0,0],[.17,0],[.27,.14],[.4,0],[.59,0],[.69,.14],[.8,0],[1,0]);feet[side+'Foot']=add(rotate(euler(0,fy),targets[side+'Foot']),[0,lift,0]);feet[side+'FootYaw']=fy;}
 return base({hips:[0,.75,0],yaw,lean:12,head:-8,...feet,leftHand:rotate(euler(0,yaw),[.26,.88,.18]),rightHand:rotate(euler(0,yaw),[-.26,.88,.18])});
},[cue('drag',.3,'RightFoot',[0,.03,.14]),cue('touch',.76,'RightFoot',[0,.03,.14]),cue('heading',.84,'Hips',[0,0,0],{yawDeltaDegrees:180})],{endYaw:180,turn:true,notes:'Three planted steps turn the hips through 180 degrees while the ball is dragged into the new lane. Final facing is retained, never unwound.'});

for(const sprint of [true,false]){
 addSpec(sprint?'stop_sprint':'decelerate_jog',sprint?'עצירה מספרינט':'האטה מג׳וג',sprint?2.2:2.4,(t,u)=>{
 const a=seq(u,[0,0],[.15,1],[.36,.9],[.65,.4],[.9,0],[1,0]);
 const lean=seq(u,[0,0],[.13,sprint?26:15],[.35,-12],[.65,-6],[.9,0],[1,0]);
 return base({hips:[0,.785-(sprint?.09:.05)*a,-.03*a],lean,head:-lean*.3,...hands(a),leftFoot:seq(u,[0,targets.leftFoot],[.14,[.12,.19,.18]],[.3,[.12,.08,.22]],[.68,[.12,.08,.22]],[.84,[.12,.16,.1]],[.94,targets.leftFoot],[1,targets.leftFoot]),rightFoot:seq(u,[0,targets.rightFoot],[.34,targets.rightFoot],[.43,[-.12,.2,.12]],[.56,[-.12,.08,.1]],[.8,[-.12,.08,.1]],[.92,targets.rightFoot],[1,targets.rightFoot])});
 },[cue('brake',.3,'LeftFoot',sole),cue('settle',.9,'Hips')],{brake:true,speed:sprint?7:3,notes:'Animated approach handle, forward braking step, lowered pelvis, trunk leans back, shortened second step and a still balanced finish. Actor travel follows speedProfile.'});
}
addSpec('shoulder_challenge','כתף בהתמודדות',1.8,(t,u)=>{const a=seq(u,[0,0],[.22,.5],[.42,1],[.57,.65],[.85,0],[1,0]);return base({hips:[-.065*a,.755-.025*a,0],roll:13*a,twist:-16*a,headYaw:15*a,leftHand:add(targets.leftHand,[.03*a,.12*a,.1*a]),rightHand:add(targets.rightHand,[-.09*a,.2*a,.04*a])});},[cue('challenge',.42,'RightArm',[0,.015,0])],{notes:'Grounded lateral weight transfer and shoulder contact, elbows remain bent and close rather than a pushing arm.'});

for(const type of ['chest','thigh','foot']){
 const labels={chest:'קבלת כדור בחזה',thigh:'קבלת כדור בירך',foot:'קבלת כדור בכף הרגל'};
 addSpec(`receive_${type}`,labels[type],1.8,(t,u)=>{const open=seq(u,[0,0],[.25,1],[.48,.8],[.64,-.4],[.9,0],[1,0]),absorb=seq(u,[0,0],[.42,0],[.66,1],[.9,0],[1,0]);return base({hips:[.018*absorb,.785-.045*absorb,-.035*absorb],hipPitch:type==='chest'?-4*open:0,spinePitch:type==='chest'?-6*open:0,chestPitch:type==='chest'?-9*open:0,head:type==='chest'?7*open:14*open,leftHand:add(targets.leftHand,[.1*Math.abs(open),.18*Math.abs(open),0]),rightHand:add(targets.rightHand,[-.1*Math.abs(open),.18*Math.abs(open),0]),rightFoot:type==='chest'?targets.rightFoot:type==='thigh'?seq(u,[0,targets.rightFoot],[.18,targets.rightFoot],[.44,[-.13,.37,.49]],[.57,[-.13,.34,.43]],[.82,targets.rightFoot],[1,targets.rightFoot]):seq(u,[0,targets.rightFoot],[.18,targets.rightFoot],[.43,[-.13,.18,.29]],[.57,[-.13,.14,.21]],[.82,targets.rightFoot],[1,targets.rightFoot]),rightFootPitch:type==='foot'?-12*open:0});},[cue('receive',.48,type==='chest'?'Chest':type==='thigh'?'RightUpLeg':'RightFoot',type==='chest'?[0,.055,.095]:type==='thigh'?[0,-.21,.055]:[0,.035,.11])],{rightAir:type==='chest'?null:[.18,.82],receive:type,notes:'Present the receiving surface, meet the incoming ball, then withdraw the surface and flex the supporting knee to absorb speed.'});
}
for(const type of ['half_volley','pass_inside','pass_deep']){
 const labels={half_volley:'בעיטת חצי וולי',pass_inside:'מסירה קצרה בצד פנים',pass_deep:'מסירה עמוקה'};
 addSpec(type,labels[type],type==='pass_inside'?1.7:2,(t,u)=>{const a=seq(u,[0,0],[.14,0],[.32,-.65],[.5,1],[.65,1.15],[.87,0],[1,0]);const rf=seq(u,[0,targets.rightFoot],[.14,targets.rightFoot],[.32,[-.14,.2,-.24]],[.5,type==='half_volley'?[-.14,.17,.35]:[-.14,.08,.28]],[.65,type==='pass_inside'?[-.06,.2,.36]:[-.14,.46,.45]],[.87,targets.rightFoot],[1,targets.rightFoot]);return base({hips:[.025*a,.765-.018*Math.abs(a),0],hipYaw:-7*a,twist:-15*a,lean:type==='pass_deep'?8*a:0,...hands(a),rightFoot:rf,rightFootYaw:type==='pass_inside'?seq(u,[0,0],[.32,-55],[.5,-70],[.65,-55],[.87,0],[1,0]):0,rightFootPitch:type==='half_volley'?12*a:type==='pass_deep'?-12*a:0});},[...(type==='half_volley'?[cue('bounce',.42,null)]:[]),cue('contact',.5,'RightFoot',type==='pass_inside'?[.045,.03,.08]:[0,.03,.14])],{rightAir:[.14,.87],kick:type,notes:type==='half_volley'?'Ball bounces first, right instep strikes during the rising phase. Left sole remains planted.':type==='pass_inside'?'Right hip opens and the medial foot surface faces the passing lane, with a short controlled follow-through.':'Long backswing, contralateral arm, planted left sole, full instep strike and a high but reachable follow-through.'});
}
addSpec('slide_tackle_rise','גלישת תיקול וקימה',2.8,(t,u)=>{const low=seq(u,[0,0],[.12,.15],[.3,1],[.5,1],[.64,.85],[.84,.4],[.95,0],[1,0]),extend=seq(u,[0,0],[.13,0],[.31,1],[.48,1],[.68,.25],[.9,0],[1,0]);return base({hips:[.025*low,.785-.575*low,-.015*low],roll:-16*low,hipPitch:-25*low,spinePitch:10*low,chestPitch:8*low,head:15*low,rightFoot:[-.13,.08+.025*extend,-.025+.64*extend],leftFoot:[.13,.08,.025-.25*low],leftKnee:[low,low,1-.8*low],rightFootPitch:-6*extend,leftHand:seq(u,[0,targets.leftHand],[.28,[.34,.115,.025]],[.52,[.34,.115,.025]],[.7,[.28,.38,.18]],[.9,targets.leftHand],[1,targets.leftHand]),leftHandAim:euler(-55,0,0),rightHand:add(targets.rightHand,[-.12*low,.015*low,.18*low])});},[cue('contact',.36,'RightFoot',[0,.03,.14]),cue('brace',.4,'LeftHand',[0,-.18,0]),cue('recover',.62,'Hips'),cue('stand',.95,'Hips')],{slide:true,notes:'Crouch into a side-on slide with one extended leg and the other folded, brace with left palm, tuck the legs under the pelvis, push to a squat and stand. Engine supplies travel only during slideProfile.'});
addSpec('throw_in','זריקת חוץ משופרת',2.2,(t,u)=>{const cock=seq(u,[0,0],[.15,0],[.4,1],[.55,-.25],[.87,0],[1,0]),h=seq(u,[0,[.175,.86,.2]],[.17,[.175,1.17,.22]],[.35,[.175,1.68,-.18]],[.44,[.175,1.71,-.17]],[.55,[.175,1.64,.34]],[.7,[.24,1.11,.39]],[.88,targets.leftHand],[1,targets.leftHand]);return base({hips:[0,.785-.025*Math.abs(cock),-.02*cock],hipPitch:-5*cock,spinePitch:-7*cock,chestPitch:-8*cock,head:6*cock,leftHand:h,rightHand:h.map((v,i)=>i===0?-v:v),leftElbow:[.8,0,.2],rightElbow:[-.8,0,.2],leftHandAim:euler(0,0,-90),rightHandAim:euler(0,0,90)});},[cue('release',.55,'LeftHand',[0,-.065,.015],{bones:['LeftHand','RightHand']})],{notes:'Two planted soles, symmetrical two-hand grip, ball behind and above the head, extension through the trunk and simultaneous overhead release.'});

function supportWindows(s){
 const out=[],d=s.duration,at=u=>Math.round(u*d*30)/30;
 const put=(side,start,end,anchor,yaw=0)=>out.push({bone:side+'Foot',start,end,local:sole,anchor,orientation:euler(0,yaw)});
 const anchor=side=>point(idle,side+'Foot',sole);
 if(s.gait){for(const [side,offset] of [['Left',0],['Right',.5]]){
   put(side,0,1/30,anchor(side));put(side,d-1/30,d,anchor(side));
   for(let j=-1;j<4;j++){const a=.4+(j-offset)*s.cycle,b=a+.38*s.cycle;if(b>=.4&&a<=d-.4)put(side,Math.ceil(Math.max(.4,a)*30-1e-7)/30,Math.floor(Math.min(d-.4,b)*30+1e-7)/30,anchor(side));}
 }return out;}
 if(s.turn){put('Left',0,at(.33),anchor('Left'));put('Right',0,at(.15),anchor('Right'));put('Right',at(.41),at(.58),rotate(euler(0,90),anchor('Right')),90);put('Left',at(.58),d,rotate(euler(0,180),anchor('Left')),180);put('Right',at(.81),d,rotate(euler(0,180),anchor('Right')),180);return out;}
 if(s.brake){for(const side of ['Left','Right']){put(side,0,1/30,anchor(side));put(side,d-1/30,d,anchor(side));}put('Right',at(.07),at(.32),anchor('Right'));put('Left',at(.31),at(.67),[.12,0,.22]);put('Right',at(.57),at(.79),[-.12,0,.1]);return out;}
 if(s.slide){for(const side of ['Left','Right']){put(side,0,at(.1),anchor(side));put(side,at(.95),d,anchor(side));}put('Left',at(.31),at(.5),[.13,0,-.225]);return out;}
 put('Left',0,d,anchor('Left'));
 if(s.rightAir){put('Right',0,at(s.rightAir[0]),anchor('Right'));put('Right',at(s.rightAir[1]),d,anchor('Right'));}else put('Right',0,d,anchor('Right'));
 return out;
}
const clips=[];
for(const s of specs){const duration=Math.round(s.duration*rate)/rate,frames=[],supports=supportWindows({...s,duration});
 for(let i=0;i<=duration*rate+.1;i++){const time=i/rate,u=time/duration;let p=s.fn(time,u);
  // A still native interval at both ends; no forced snap at the loop seam.
  const handle=s.id==='throw_in'?.4:.25;const env=seq(time,[0,0],[1/rate,0],[handle,1],[duration-handle,1],[duration-1/rate,0],[duration,0]);
  p=blend(s.id==='throw_in'&&u<.5?s.fn(0,0):facing(idle,s.endYaw&&u>.5?s.endYaw:0),p,env);
  for(const w of supports)if(time>=w.start-1e-8&&time<=w.end+1e-8){const side=w.bone.startsWith('Left')?'Left':'Right',yaw=s.turn?seq(u,[0,0],[.15,0],[.38,65],[.63,125],[.84,180],[1,180]):0;solve(p,side+'UpLeg',side+'Leg',side+'Foot',sub(w.anchor,rotate(w.orientation,w.local)),s.slide&&side==='Left'?((k)=>[k,k,1-.8*k])(env*seq(u,[0,0],[.12,.15],[.3,1],[.5,1],[.64,.85],[.84,.4],[.95,0],[1,0])):rotate(euler(0,yaw),[0,0,1]),w.orientation);}
  frames.push({time,hips:p.hips,rotations:p.rotations});
 }
 const sample=t=>{const a=frames[Math.min(frames.length-1,Math.floor(t*rate+1e-7))],b=frames[Math.min(frames.length-1,Math.ceil(t*rate-1e-7))];return blend(a,b,b.time>a.time?(t-a.time)/(b.time-a.time):0);};
 const events=s.events.map(e=>{const time=e.time??Math.round(e.u*duration*rate)/rate;const {u,...v}=e;return {...v,time,frame:Math.round(time*rate),...(e.bone?{position:point(sample(time),e.bone,e.local)}:{})};});
 const hit=events.find(e=>['contact','receive','release','touch','drag'].includes(e.type));
 let ball=null;
 if(hit){let normal=s.receive==='thigh'?[0,1,0]:s.kick==='pass_inside'?[1,0,0]:s.id==='throw_in'?[-1,0,0]:[0,0,1];
  const centre=add(hit.position,mul(normal,R)),outgoing=s.receive?[0,-.65,.55]:s.kick==='pass_deep'?[0,3.5,12]:s.kick==='pass_inside'?[0,.15,4]:s.kick==='half_volley'?[0,2,11]:s.id.startsWith('feint_')?[s.id==='feint_left'?.6:-.6,.1,1.3]:s.slide?[0,.2,3]:[0,2.7,5];
  ball={radius:R,role:'demonstration-only',samples:frames.map(f=>{const dt=f.time-hit.time;let position;
   if(s.gait){const age=(f.time-events[0].time)/s.cycle;position=add(events[0].position,[0,0,R+.09*Math.sin(Math.PI*age)**2]);position[1]=R;}
   else if(s.turn){position=C(f.time,[[0,[-.16,R,.37]],...events.filter(e=>e.type==='touch'||e.type==='drag').map(e=>[e.time,add(e.position,[0,0,R])]),[duration,[.16,R,-.37]]]);}
   else if(s.id==='throw_in'&&dt<=0){const p=sample(f.time),a=point(p,'LeftHand',[0,-.065,.015]),b=point(p,'RightHand',[0,-.065,.015]);position=mix(a,b,.5);}
   else if(s.kick==='half_volley'&&dt<=0){const bounce=events.find(e=>e.type==='bounce').time,age=f.time-bounce,span=hit.time-bounce,v=(centre[1]-R+4.905*span*span)/span;position=[centre[0],Math.max(R,R+v*Math.abs(age)-4.905*age*age),centre[2]-2*dt];}
   else if(dt<=0)position=s.receive?add(centre,[0,-.5*dt,-2.4*dt]):centre;
   else position=add(centre,[outgoing[0]*dt,outgoing[1]*dt-4.905*dt*dt,outgoing[2]*dt]);
   position[1]=Math.max(R,position[1]);return {time:f.time,position};})};
 }
 const {fn,gait,cycle,rightAir,brake,turn,slide,kick,receive,...meta}=s;
 clips.push({...meta,duration,durationSeconds:duration,role:'field',nativeRate:rate,frameCount:frames.length,license:'CC0-1.0',loop:false,rootMotion:false,events,supports,ball,coreRange:{start:s.gait?.4:.25,end:s.gait?duration-.4:duration-.25},headingDeltaDegrees:s.endYaw??0,speedProfile:s.brake?[{time:0,metersPerSecond:0},{time:.25,metersPerSecond:s.speed},{time:duration*.65,metersPerSecond:s.speed*.2},{time:duration*.9,metersPerSecond:0}]:undefined,frames});
}
const data={version:'soccer-animation-v2',license:'CC0-1.0',nativeRate:rate,rootMotion:false,axes:{up:'+Y',forward:'+Z',anatomicalLeft:'+X'},skeleton:bones,clips};
const source=JSON.stringify(data,round)+'\n';await write('runtime/motions.json',source);
const entries=[];
for(const motion of data.clips){const document=structuredClone(template.document),parts=[template.binary];let length=template.binary.length;
 function accessor(values,width){const bytes=Buffer.from(new Float32Array(values).buffer),padding=(4-length%4)%4;if(padding){parts.push(Buffer.alloc(padding));length+=padding;}const bufferView=document.bufferViews.length;document.bufferViews.push({buffer:0,byteOffset:length,byteLength:bytes.length});parts.push(bytes);length+=bytes.length;const a={bufferView,componentType:5126,count:values.length/width,type:width===1?'SCALAR':width===3?'VEC3':'VEC4'};if(width===1){a.min=[Math.min(...values)];a.max=[Math.max(...values)];}document.accessors.push(a);return document.accessors.length-1;}
 const input=accessor(motion.frames.map(f=>f.time),1),animation={name:motion.id,samplers:[],channels:[],extras:{nativeRate:rate,canonicalSkeleton:'motion2-18',license:'CC0-1.0',rootMotion:false,events:motion.events,supports:motion.supports}};
 function channel(name,path,values,width){const node=document.nodes.findIndex(n=>n.name===name);animation.channels.push({sampler:animation.samplers.length,target:{node,path}});animation.samplers.push({input,output:accessor(values,width),interpolation:'LINEAR'});}
 for(const {name} of bones){let previous;const values=[];for(const f of motion.frames){let q=f.rotations[name],n=Math.hypot(...q);q=q.map(x=>x/n);if(previous&&q.reduce((a,x,i)=>a+x*previous[i],0)<0)q=q.map(x=>-x);values.push(...q);previous=q;}channel(name,'rotation',values,4);}channel('Hips','translation',motion.frames.flatMap(f=>f.hips),3);
 document.animations=[animation];document.asset.generator='Original CC0 soccer-animation-v2 canonical18 30Hz offline';document.asset.copyright='CC0-1.0 original motion, fictional CC0 reference geometry';document.extras={library:data.version,id:motion.id,rootMotion:false,compression:'none'};
 const bytes=compact(document,Buffer.concat(parts));await write(`runtime/clips/${motion.id}.glb`,bytes);const {frames,...entry}=motion;entries.push({...entry,asset:`clips/${motion.id}.glb`,bytes:bytes.length,sha256:hash(bytes),compression:'none'});
}
await write('runtime/catalog.json',JSON.stringify({...data,clips:entries,sourceMotionSha256:hash(source)},round,2)+'\n');
console.log(`Created ${entries.length} original GLBs, ${entries.reduce((s,c)=>s+c.bytes,0)} bytes.`);
