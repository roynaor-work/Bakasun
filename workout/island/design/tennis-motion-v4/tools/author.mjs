// SPDX-License-Identifier: CC0-1.0
// Original v4 choreography. No mirrored pose, swapped limb or negative scale.
import * as T from '../vendor/three.module.js';
import {pose,fk,rotate,add,sub,mul,qi,qm,euler,unit,dot,clamp,slerp,solve} from '../runtime/rig.mjs';
export const RATE=30, RADIUS=.0335, GRAVITY=9.81;
export const ATTACH=[0,0,-.8803408430861305,.47434164901935494];
export const MOUNT=[-.05428570253711336,-.019249999999272134,.02];
export const HEAD_LOCAL=add(MOUNT,rotate(ATTACH,[0,.5,0]));
export const PALM=[0,-.075,.027];
const ready={hips:[0,.735,0],leftFoot:[.18,.08,.035],rightFoot:[-.18,.08,-.035],
 rightHand:[-.145,1.035,.29],leftHand:[.23,1.015,.22],shaft:[-.12,.98,.15],normal:[0,0,1],
 hipYaw:0,twist:0,lean:6,head:0,rightElbow:[-1,-.48,-.3],leftElbow:[1,-.48,-.3]};
const clone=x=>structuredClone(x);
// Monotone cubic Hermite controls. Shared tangents carry the swing through contact.
export function curve(keys,t){
 if(t<=keys[0][0])return clone(keys[0][1]);if(t>=keys.at(-1)[0])return clone(keys.at(-1)[1]);
 let k=1;while(t>keys[k][0])k++;
 const derivative=(i,j)=>{if(i===0||i===keys.length-1)return 0;
  const [a,b,c]=keys.slice(i-1,i+2),get=x=>j===null?x:x[j],h0=b[0]-a[0],h1=c[0]-b[0];
  const x=(get(b[1])-get(a[1]))/h0,y=(get(c[1])-get(b[1]))/h1;
  if(x*y<=0)return 0;return 3*(h0+h1)/((2*h1+h0)/x+(h1+2*h0)/y);};
 const a=keys[k-1],b=keys[k],h=b[0]-a[0],u=(t-a[0])/h;
 const one=(v,w,j)=>(2*u**3-3*u*u+1)*v+(u**3-2*u*u+u)*h*derivative(k-1,j)+(-2*u**3+3*u*u)*w+(u**3-u*u)*h*derivative(k,j);
 return Array.isArray(a[1])?a[1].map((v,j)=>one(v,b[1][j],j)):one(a[1],b[1],null);
}
function racketFrame(shaft,normal){
 const y=new T.Vector3(...shaft).normalize(),z=new T.Vector3(...normal);z.addScaledVector(y,-z.dot(y));
 if(z.lengthSq()<1e-8)z.set(1,0,0).addScaledVector(y,-y.x);z.normalize();
 const x=new T.Vector3().crossVectors(y,z).normalize();z.crossVectors(x,y);
 return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z)).toArray();
}
// Closest wrist-cone correction. Minimal swing preserves the desired hand twist
// without the ambiguous projected forearm basis used by the older relief solve.
function constrainHand(handRotation,forearm){
 const hand=new T.Quaternion(...handRotation);
 const direction=new T.Vector3(0,-1,0).applyQuaternion(hand),along=new T.Vector3(...forearm),angle=direction.angleTo(along);
 if(angle<=55*Math.PI/180)return hand.toArray();
 const correction=new T.Quaternion().setFromUnitVectors(direction,along);
 correction.slerp(new T.Quaternion(),(55*Math.PI/180)/angle);
 return correction.multiply(hand).normalize().toArray();
}
function wristFrame(racket,forearm){return qm(constrainHand(qm(racket,qi(ATTACH)),forearm),ATTACH);}
export function sampleDefinition(d,t){
 const f=clamp(t*RATE,0,d.count),s=clone(ready),tracks={};
 for(const [frame,values] of d.keys)for(const [name,value] of Object.entries(values))(tracks[name]??=[]).push([frame,value]);
 for(const [name,keys] of Object.entries(tracks))s[name]=curve(keys,f);
 if(d.travel)for(const key of ['leftHand','rightHand'])s[key]=add(s[key],[s.hips[0],0,s.hips[2]]);
 const dominant=d.hand==='Left'?'Left':'Right',other=dominant==='Left'?'Right':'Left';
 const rq=racketFrame(s.shaft,s.normal);s[dominant.toLowerCase()+'HandAim']=qm(rq,qi(ATTACH));
 s[other.toLowerCase()+'HandAim']=euler(-25,0,dominant==='Right'?-12:14);
 const p=pose(s),w=fk(p),forearm=unit(sub(w[dominant+'Hand'].position,w[dominant+'ForeArm'].position)),relieved=wristFrame(rq,forearm);
 p.rotations[dominant+'Hand']=qm(qi(w[dominant+'ForeArm'].rotation),qm(relieved,qi(ATTACH)));
 // Two-handed backhand uses the actual top of the handle, not a free-hand guess.
 let weight=0,grip=null;
 if(d.twoHand){
  weight=curve([[0,0],[4,0],[10,1],[d.contact+3,1],[d.count-5,0],[d.count,0]],f);
  const ww=fk(p),hand=ww[dominant+'Hand'];grip=add(hand.position,rotate(hand.rotation,add(MOUNT,rotate(ATTACH,[0,.153,0]))));
  const otherQ=qm(relieved,qi([0,0,.8803408430861305,.47434164901935494]));
  const target=sub(grip,rotate(otherQ,[0,-.055,.02]));
  solve(p,other+'Arm',other+'ForeArm',other+'Hand',s[other.toLowerCase()+'Hand'].map((v,i)=>v+(target[i]-v)*weight),s[other.toLowerCase()+'Elbow'],slerp(s[other.toLowerCase()+'HandAim'],otherQ,weight));
 }
 // The free wrist and the supporting wrist use the same anatomical cone.
 // On a two-hand grip, iterate the socket target so the palm stays on the handle.
 for(let iteration=0;iteration<5;iteration++){
  const ww=fk(p),fore=ww[other+'ForeArm'],hand=ww[other+'Hand'],q=constrainHand(hand.rotation,unit(sub(hand.position,fore.position)));
  if(grip&&weight>0){const target=sub(grip,rotate(q,[0,-.055,.02]));
   solve(p,other+'Arm',other+'ForeArm',other+'Hand',s[other.toLowerCase()+'Hand'].map((v,i)=>v+(target[i]-v)*weight),s[other.toLowerCase()+'Elbow'],q);
  }else p.rotations[other+'Hand']=qm(qi(fore.rotation),q);
 }
 return {...p,time:t,racketRotation:relieved};
}
const plant=(bone,a,b)=>({bone,start:a/RATE,end:b/RATE,local:[0,-.08,0]});
// Every action includes one held frame at each boundary for stable bridges.
const action=(id,label,count,contact,keys,extra={})=>({id,label,count,contact,keys:[[0,clone(ready)],[1,clone(ready)],...keys,[count-1,clone(ready)],[count,clone(ready)]],...extra});
const defs=[];
defs.push(action('ready','עמידת קבלה',60,null,[[25,{hips:[0,.739,0]}]],{loop:true}));
defs.push(action('ready_lh','עמידת קבלה ביד שמאל',60,null,[[27,{hips:[0,.739,0]}]],{loop:true,hand:'Left'}));
defs.push(action('split_step','פיצול ונחיתה',30,null,[[8,{hips:[0,.715,0]}],[13,{hips:[0,.79,0],leftFoot:[.18,.135,.035],rightFoot:[-.18,.135,-.035]}],[18,{hips:[0,.71,0],leftFoot:ready.leftFoot,rightFoot:ready.rightFoot}]],{
 supports:[...['LeftFoot','RightFoot'].flatMap(b=>[plant(b,0,8),plant(b,18,30)])],events:[{type:'takeoff',frame:8},{type:'land',frame:18}]}));
// Independent left and right step plans, including asymmetric stance timing.
function travel(id,label,count,delta,lead,breaks){
 const [a,b,c,d]=breaks,lf=add(ready.leftFoot,delta),rf=add(ready.rightFoot,delta),h=add(ready.hips,delta),hipMid=add(ready.hips,mul(delta,.5));
 const foot=lead==='Left'?'leftFoot':'rightFoot',trail=lead==='Left'?'rightFoot':'leftFoot',start=ready[foot],end=lead==='Left'?lf:rf,trailEnd=lead==='Left'?rf:lf;
 return {id,label,count,travel:delta,keys:[[0,clone(ready)],[1,clone(ready)],
  [a,{hips:ready.hips,[foot]:start}],[Math.round((a+b)/2),{[foot]:add(start,add(mul(delta,.5),[0,.07,0]))}],
  [b,{hips:hipMid,[foot]:end,[trail]:ready[trail]}],[Math.round((b+c)/2),{[trail]:add(ready[trail],add(mul(delta,.5),[0,.075,0]))}],
  [c,{hips:h,[trail]:trailEnd}],[d,{hips:h,leftFoot:lf,rightFoot:rf}],[count,{...clone(ready),hips:h,leftFoot:lf,rightFoot:rf}]],
 supports:[plant(lead+'Foot',0,a),plant(lead+'Foot',b,count),plant((lead==='Left'?'Right':'Left')+'Foot',0,b),plant((lead==='Left'?'Right':'Left')+'Foot',c,count)]};
}
defs.push(travel('adjust_left','צעדי מיקום לשמאל',30,[.16,0,0],'Left',[4,13,23,29]));
defs.push(travel('adjust_right','צעדי מיקום לימין',33,[-.18,0,.015],'Right',[5,15,25,32]));
defs.push(travel('recover_from_left','חזרה למרכז משמאל',45,[-.42,0,-.035],'Right',[5,20,36,44]));
defs.push(travel('recover_from_right','חזרה למרכז מימין',48,[.44,0,-.025],'Left',[6,22,39,47]));
// Sliding is labeled as a skid, never counted as planted support.
defs.push({id:'wide_slide_left',label:'החלקה לכדור רחב בשמאל',count:51,travel:[.58,0,.04],
 keys:[[0,clone(ready)],[1,clone(ready)],[9,{hips:[.03,.71,0],leftFoot:ready.leftFoot,rightFoot:ready.rightFoot}],[23,{hips:[.36,.63,.025],leftFoot:[.72,.08,.08],rightFoot:[.18,.08,-.035]}],[34,{hips:[.58,.64,.04],leftFoot:[.85,.08,.075],rightFoot:[.4,.08,.005]}],[43,{hips:[.58,.735,.04],leftFoot:[.76,.08,.075],rightFoot:[.4,.08,.005]}],[51,{...clone(ready),hips:[.58,.735,.04],leftFoot:[.76,.08,.075],rightFoot:[.4,.08,.005]}]],
 supports:[plant('LeftFoot',0,9),plant('RightFoot',0,9),plant('RightFoot',34,51),plant('LeftFoot',43,51)],
 groundContacts:[{kind:'intentional-clay-skid',start:9/30,end:43/30,bones:['LeftFoot','RightFoot']}]});
defs.push({id:'wide_slide_right',label:'החלקה לכדור רחב בימין',count:54,travel:[-.62,0,.02],
 keys:[[0,clone(ready)],[1,clone(ready)],[10,{hips:[-.025,.705,0],leftFoot:ready.leftFoot,rightFoot:ready.rightFoot}],[25,{hips:[-.39,.625,.015],leftFoot:[-.2,.08,.035],rightFoot:[-.77,.08,-.04]}],[36,{hips:[-.62,.65,.02],leftFoot:[-.44,.08,.055],rightFoot:[-.88,.08,-.015]}],[46,{hips:[-.62,.735,.02],leftFoot:[-.44,.08,.055],rightFoot:[-.8,.08,-.015]}],[54,{...clone(ready),hips:[-.62,.735,.02],leftFoot:[-.44,.08,.055],rightFoot:[-.8,.08,-.015]}]],
 supports:[plant('LeftFoot',0,10),plant('RightFoot',0,10),plant('LeftFoot',36,54),plant('RightFoot',46,54)],
 groundContacts:[{kind:'intentional-clay-skid',start:10/30,end:46/30,bones:['LeftFoot','RightFoot']}]});
defs.push(action('forehand_rh','פורהנד ביד ימין',42,21,[[10,{rightHand:[-.38,1.02,-.04],shaft:[-.86,.5,-.08],twist:-34}],[18,{rightHand:[-.39,.95,.24],shaft:[-.91,.18,.37],twist:-12}],[21,{rightHand:[-.34,1.02,.4],shaft:[-.87,.36,.19],twist:10}],[29,{rightHand:[.035,1.32,.3],shaft:[.65,.73,.2],twist:31}]]));
defs.push(action('backhand_rh','בקהנד ביד ימין',45,23,[[11,{rightHand:[.13,1.12,.22],shaft:[.75,.62,-.13],twist:31}],[23,{rightHand:[.13,1.1,.38],shaft:[.9,.37,.1],twist:-5}],[32,{rightHand:[-.12,1.29,.3],shaft:[-.64,.73,.17],twist:-30}]],{twoHand:true}));
// Left-handed actions are separately authored controls, not a reflection of RH.
defs.push(action('forehand_lh','פורהנד ביד שמאל',45,22,[[10,{leftHand:[.37,1.06,-.065],shaft:[.79,.59,-.17],twist:29,rightHand:[-.28,1.12,.14]}],[19,{leftHand:[.4,1,.27],shaft:[.88,.28,.37],twist:8}],[22,{leftHand:[.33,1.075,.39],shaft:[.85,.4,.14],twist:-13}],[31,{leftHand:[-.025,1.33,.27],shaft:[-.59,.78,.21],twist:-28}]],{hand:'Left'}));
defs.push(action('backhand_lh','בקהנד ביד שמאל',48,24,[[12,{leftHand:[-.12,1.14,.2],shaft:[-.73,.65,-.12],twist:-28,rightHand:[-.27,1.15,.22]}],[24,{leftHand:[-.14,1.115,.37],shaft:[-.88,.4,.13],twist:7}],[34,{leftHand:[.11,1.31,.27],shaft:[.59,.78,.2],twist:28}]],{hand:'Left'}));
defs.push(action('volley_low','וולי נמוך',36,18,[[9,{hips:[0,.66,.035],rightHand:[-.31,.91,.3],shaft:[-.55,.8,.1],twist:-12}],[18,{hips:[0,.62,.07],rightHand:[-.32,.77,.43],shaft:[-.65,-.66,.1],twist:8}],[25,{hips:[0,.67,.04],rightHand:[-.22,.9,.44],shaft:[-.4,.88,.1],twist:13}]]));
defs.push(action('volley_high','וולי גבוה',39,19,[[10,{rightHand:[-.28,1.23,.25],shaft:[-.35,.93,.07],twist:-13}],[19,{hips:[0,.76,.035],rightHand:[-.28,1.35,.39],shaft:[-.3,.95,.05],twist:10}],[27,{rightHand:[-.18,1.34,.43],shaft:[-.1,.98,.16],twist:16}]]));
defs.push(action('half_volley','חצי וולי אחרי קפיצה',42,21,[[10,{hips:[0,.62,.035],rightHand:[-.3,.81,.3],shaft:[-.42,-.84,.18],lean:16}],[21,{hips:[0,.55,.05],rightHand:[-.32,.62,.42],shaft:[-.48,-.87,.1],twist:7,lean:18}],[28,{hips:[0,.62,.04],rightHand:[-.26,.85,.46],shaft:[-.55,.78,.22],twist:15}]],{bounce:19}));
defs.push(action('drop_shot','כדור קצר',42,21,[[11,{rightHand:[-.32,.99,.22],shaft:[-.7,.7,-.05],twist:-17}],[21,{hips:[0,.71,.03],rightHand:[-.3,.94,.42],shaft:[-.75,.6,-.27],twist:6}],[27,{rightHand:[-.25,1.03,.45],shaft:[-.62,.7,-.35],twist:12}]],{outgoing:[0,1.4,2.5]}));
defs.push(action('smash','סמאש',54,29,[[12,{rightHand:[-.32,1.3,-.01],leftHand:[.22,1.48,.22],shaft:[-.24,.79,-.54],twist:-25,head:-14}],[22,{hips:[0,.77,0],rightHand:[-.25,1.51,-.12],shaft:[-.23,.28,-.93],twist:-19}],[29,{hips:[0,.79,.025],rightHand:[-.22,1.67,.14],shaft:[-.1,.99,.03],leftHand:[.28,1.2,.18],twist:12}],[38,{rightHand:[.025,1.2,.4],shaft:[.42,-.35,.82],twist:29}]],{outgoing:[0,-3.2,12]}));
const back=travel('backpedal_defense','הגנה בריצה לאחור',60,[.015,0,-.36],'Right',[4,15,26,30]);
back.contact=38;back.keys=back.keys.filter(([f])=>f<30);
back.keys.at(-1)[1].rightHand=ready.rightHand;
back.keys.push([30,{hips:[.015,.735,-.36],leftFoot:[.195,.08,-.325],rightFoot:[-.165,.08,-.395],rightHand:[-.25,1.14,.2],shaft:[-.12,.9,.25],rightElbow:[-1,-.1,-.35]}],
 [34,{rightHand:[-.27,1.3,.04],shaft:[-.36,.79,-.48],twist:-18,head:-12}],
 [38,{rightHand:[-.24,1.46,.08],shaft:[-.21,.97,.1],twist:8}],
 [46,{rightHand:[-.06,1.12,.04],shaft:[.3,.72,.62],twist:22}],
 [59,{...clone(ready),hips:[.015,.735,-.36],leftFoot:[.195,.08,-.325],rightFoot:[-.165,.08,-.395]}],
 [60,{...clone(ready),hips:[.015,.735,-.36],leftFoot:[.195,.08,-.325],rightFoot:[-.165,.08,-.395]}]);defs.push(back);
defs.push(action('point_win','שמחה אחרי נקודה',60,null,[[13,{hips:[0,.72,0],leftHand:[.27,1.2,.2]}],[25,{hips:[0,.75,0],leftHand:[.24,1.56,.16],rightHand:[-.27,1.13,.2],shaft:[-.2,.97,.1],twist:-8}],[35,{leftHand:[.23,1.4,.19],twist:7}],[43,{leftHand:[.24,1.54,.16],twist:0}]],{events:[{type:'reaction',frame:13}]}));
defs.push(action('point_disappointment','אכזבה אחרי נקודה',60,null,[[15,{rightHand:[-.28,.94,.17],leftHand:[.24,.91,.17],head:16,lean:11}],[31,{hips:[0,.71,0],rightHand:[-.33,.85,.12],leftHand:[.27,.86,.13],shaft:[-.4,.9,.12],head:24,lean:16}],[43,{head:10,lean:9}]],{events:[{type:'reaction',frame:15}]}));
defs.push(action('serve_first','הגשה ראשונה עם הטלה',72,40,[[11,{rightHand:[-.3,.98,.17],leftHand:[.18,1.19,.27],shaft:[-.48,.84,-.1],twist:-14}],
 [18,{leftHand:[.14,1.64,.19],rightHand:[-.37,1.3,-.025],shaft:[-.29,.76,-.58],twist:-28,head:-12}],
 [29,{hips:[0,.71,0],rightHand:[-.25,1.49,-.15],leftHand:[.14,1.64,.19],shaft:[-.27,.25,-.93],twist:-23}],
 [40,{hips:[0,.79,.02],rightHand:[-.22,1.65,.135],leftHand:[.26,1.2,.18],shaft:[-.11,.99,.05],twist:9}],
 [49,{rightHand:[.02,1.18,.4],leftHand:[.26,1.02,.19],shaft:[.4,-.36,.84],twist:27}]],{release:18,outgoing:[0,-1.2,15]}));
defs.push(action('serve_second','הגשה שנייה עם הטלה',78,43,[[12,{rightHand:[-.28,1.02,.16],leftHand:[.17,1.22,.25],shaft:[-.41,.9,-.1],twist:-11}],
 [20,{leftHand:[.12,1.65,.17],rightHand:[-.34,1.31,-.045],shaft:[-.25,.79,-.53],twist:-24,head:-13}],
 [31,{hips:[0,.72,-.01],rightHand:[-.22,1.5,-.16],leftHand:[.12,1.65,.18],shaft:[-.2,.29,-.93],twist:-21}],
 [43,{hips:[0,.785,.005],rightHand:[-.19,1.67,.11],leftHand:[.25,1.24,.18],shaft:[-.08,.99,.08],twist:6}],
 [53,{rightHand:[.035,1.23,.36],shaft:[.43,-.24,.87],twist:23}]],{release:20,outgoing:[0,.5,11]}));
export const definitions=defs;
export function author(){
 return definitions.map(d=>{
  const frames=Array.from({length:d.count+1},(_,i)=>sampleDefinition(d,i/RATE)),hand=d.hand??'Right';
  const events=[...(d.events??[])];
  if(d.release!==undefined)events.push({type:'release',frame:d.release,bone:'LeftHand',local:PALM});
  if(d.bounce!==undefined)events.push({type:'bounce',frame:d.bounce});
  if(d.contact!==null&&d.contact!==undefined)events.push({type:'contact',frame:d.contact,bone:hand+'Hand',local:HEAD_LOCAL});
  for(const e of events){e.time=e.frame/RATE;e.event=e.type;}
  let toss=null,contact=null;
  if(d.contact!==null&&d.contact!==undefined){
   const hit=frames[d.contact],w=fk(hit)[hand+'Hand'];contact=add(w.position,rotate(w.rotation,HEAD_LOCAL));
   const normal=rotate(hit.racketRotation,[0,0,1]);contact=add(contact,mul(normal,RADIUS));
   if(d.release!==undefined){const lw=fk(frames[d.release]).LeftHand,start=add(lw.position,rotate(lw.rotation,PALM)),dt=(d.contact-d.release)/RATE;
    const velocity=mul(add(sub(contact,start),[0,.5*GRAVITY*dt*dt,0]),1/dt);toss={releaseTime:d.release/RATE,contactTime:d.contact/RATE,position:start,velocity,gravity:GRAVITY};}
  }
  for(const f of frames){
   if(!contact){f.ball=[0,-10,0];f.ballVisible=false;continue;}
   const dt=f.time-d.contact/RATE,out=d.outgoing??[0,1.2,8];let b;
   if(toss&&f.time<=toss.releaseTime){const lw=fk(f).LeftHand;b=add(lw.position,rotate(lw.rotation,PALM));}
   else if(toss&&dt<0){const u=f.time-toss.releaseTime;b=add(add(toss.position,mul(toss.velocity,u)),[0,-.5*GRAVITY*u*u,0]);}
   else if(d.bounce!==undefined&&dt<0){const bounce=d.bounce/RATE,span=d.contact/RATE-bounce,u=f.time-bounce;
    const initial=[contact[0],RADIUS,contact[2]+.25],v=mul(add(sub(contact,initial),[0,.5*GRAVITY*span*span,0]),1/span);
    b=u>=0?add(add(initial,mul(v,u)),[0,-.5*GRAVITY*u*u,0]):add(initial,[0,-v[1]*u-.5*GRAVITY*u*u,-3*u]);}
   else b=add(add(contact,mul(dt<0?[0,-.5,-4]:out,dt)),[0,-.5*GRAVITY*dt*dt,0]);
   f.ball=b;f.ballVisible=b[1]>=RADIUS;
  }
  const supports=d.supports??['LeftFoot','RightFoot'].map(b=>plant(b,0,d.count));
  for(const s of supports){const w=fk(frames[Math.round(s.start*RATE)])[s.bone];s.anchor=add(w.position,rotate(w.rotation,s.local));}
  // JSON and GLB share exact float32 values, including quaternion normalization.
  for(const f of frames){for(const [k,q] of Object.entries(f.rotations)){const n=Math.hypot(...q);f.rotations[k]=q.map(v=>Math.fround(v/n));}
   f.hips=f.hips.map(Math.fround);f.ball=f.ball.map(Math.fround);delete f.reachError;delete f.racketRotation;}
  return {id:d.id,label:d.label,duration:d.count/RATE,durationSeconds:d.count/RATE,nativeRate:RATE,frameCount:d.count+1,
   loop:d.loop??false,rootMotion:false,license:'CC0-1.0',hand,category:contact?'stroke':d.travel?'locomotion':'reaction',events,
   supports,groundContacts:d.groundContacts??[],travel:d.travel??[0,0,0],toss,
   coreRange:{start:1/RATE,end:(d.count-1)/RATE},entry:{reference:hand==='Left'?'ready_lh':'ready',phase:0,blendSeconds:.3},exit:{reference:hand==='Left'?'ready_lh':'ready',phase:0,blendSeconds:.3},frames};
 });
}
