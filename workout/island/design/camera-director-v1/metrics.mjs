import {clamp,project} from './geometry.mjs';
const norm=a=>Math.hypot(...a),delta=(a,b,dt)=>a.map((v,i)=>(v-b[i])/dt);
const summary=a=>{const sorted=a.slice().sort((a,b)=>a-b);return {rms:Math.sqrt(a.reduce((n,v)=>n+v*v,0)/Math.max(1,a.length)),p95:sorted[Math.floor(.95*(sorted.length-1))]||0,mean:a.reduce((n,v)=>n+v,0)/Math.max(1,a.length),min:sorted[0]||0,max:sorted.at(-1)||0};};
export function createMetrics(){
 const values={jerk:[],zoomSpeed:[],fovSpeed:[],rotationRate:[],activeHeight:[]};let previous=null,velocity=null,acceleration=null,n=0,offBall=0,offActive=0,safety=0,jumps=0;
 function sample(camera,frame,dt=1/60){
  const p=[camera.position.x,camera.position.y,camera.position.z],halfHeight=camera.distance*Math.tan(camera.fov*Math.PI/360);
  const b=project(frame.ball,camera),a=project({x:frame.active.x,y:(frame.active.y||0)+1.25,z:frame.active.z},camera);
  const outside=p=>p.depth<=camera.near||p.depth>=camera.far||Math.abs(p.x)>1||Math.abs(p.y)>1;
  const head=project({x:frame.active.x,y:(frame.active.y||0)+2.5,z:frame.active.z},camera),feet=project({x:frame.active.x,y:frame.active.y||0,z:frame.active.z},camera);values.activeHeight.push(Math.abs(head.y-feet.y)*(camera.aspect<1?844:390)/2);
  offBall+=outside(b);offActive+=outside(a);safety+=!!camera.safetyFit;n++;
  if(previous){
   const v=delta(p,previous.p,dt),acc=velocity?delta(v,velocity,dt):null;
   if(acceleration&&acc)values.jerk.push(norm(delta(acc,acceleration,dt)));
   const back=c=>[Math.sin(c.yaw)*Math.cos(c.elevation),Math.sin(c.elevation),-Math.cos(c.yaw)*Math.cos(c.elevation)],u=back(camera),w=back(previous.camera);
   const angle=Math.acos(clamp(u.reduce((s,x,i)=>s+x*w[i],0),-1,1))*180/Math.PI;
   values.rotationRate.push(angle/dt);values.zoomSpeed.push(Math.abs(Math.log(halfHeight/previous.halfHeight))/dt);values.fovSpeed.push(Math.abs(camera.fov-previous.camera.fov)/dt);
   if(norm(delta(p,previous.p,1))>2||angle>8||Math.abs(camera.fov-previous.camera.fov)>4)jumps++;
   acceleration=acc;velocity=v;
  }
  previous={p,halfHeight,camera};
 }
 return {sample,result(){return {frames:n,seconds:n/60,offBallPct:offBall/Math.max(1,n)*100,offActivePct:offActive/Math.max(1,n)*100,safetyFitFrames:safety,jumpProxy:jumps,jumpProxyPerMinute:jumps/Math.max(1,n)*3600,...Object.fromEntries(Object.entries(values).map(([k,a])=>[k,summary(a)]))};}};
}
