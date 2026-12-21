// Local basketball presentation. All geometry dimensions are court metres.
// The existing v8 albedo supplies the wood grain, seams and regulation markings.
// Compose once at load, sharing one texture across all three detail tiers.
function dressMaple(T, arena) {
  const hall = arena.getObjectByName('hoops-arena-v8');
  const floor = hall?.getObjectByName('court_surface')?.material;
  const original = floor?.map, source = original?.image;
  if (!source || source.width !== 1024 || source.height !== 640) return;
  const surface = document.createElement('canvas');
  surface.width = source.width;
  surface.height = source.height;
  const ctx = surface.getContext('2d');
  if (!ctx) return;
  ctx.drawImage(source, 0, 0);
  const rect = (x,y,w,h,color) => { ctx.fillStyle=color;ctx.fillRect(x,y,w,h); };
  const circle = (r,color) => {
    ctx.fillStyle=color;ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.fill();
  };
  // Dark courtside surround and two sideline light strips.
  for(const y of [0,565]) {
    rect(0,y,1024,75,'#032551ce');
    const line=y?571:65;
    rect(53,line,918,4,'#43ccff');
    for(let x=67;x<970;x+=50) rect(x,line+8,31,1.8,'#8aa9cc');
  }
  for (const right of [false,true]) {
    ctx.save();
    if (right) {ctx.translate(1024,0);ctx.scale(-1,1);}
    rect(0,75,52,490,'#032551ba');
    rect(46,75,3,490,'#51deff');
    // Tone the wood outside the arc separately, preserving plank seams.
    ctx.beginPath();
    ctx.rect(54,77,458,486);
    ctx.moveTo(54,106);
    ctx.lineTo(192,106);
    ctx.arc(94,320,235,-1.14,1.14);
    ctx.lineTo(54,534);ctx.closePath();
    ctx.fillStyle='#71351428';ctx.fill('evenodd');
    // Retain the existing free-throw arc and restricted-area marks through
    // a lightening blend, without adding a coplanar court mesh.
    const lane=ctx.createLinearGradient(54,0,239,0);
    lane.addColorStop(0,'#08399c');lane.addColorStop(.74,'#1173cd');lane.addColorStop(1,'#1056b0');
    ctx.globalCompositeOperation='lighten';
    rect(54,243,184,154,lane);
    ctx.globalCompositeOperation='source-over';
    for(const y of [239,399])rect(53,y,186,2,'#b7edff');
    for(let i=0;i<4;i++){
      const x=77+i*31;
      rect(x,235,4,6,'#f9f5cc');rect(x,399,4,6,'#f9f5cc');
    }
    // A pair of narrow lacquer highlights over the maple and paint.
    ctx.beginPath();ctx.rect(54,77,458,486);ctx.clip();
    ctx.transform(1,0,-.18,1,60,0);
    for(const x of [162,363]){
      const strip=ctx.createLinearGradient(x-43,0,x+43,0);
      strip.addColorStop(0,'#ffffff00');strip.addColorStop(.46,'#fffbdf26');
      strip.addColorStop(.6,'#ffffff16');strip.addColorStop(1,'#ffffff00');
      rect(x-43,32,86,550,strip);
    }
    ctx.restore();
  }
  // A simple compass star at centre court. Keep the outer line untouched.
  ctx.translate(512,320);
  circle(56,'#073062');circle(52,'#61deff');circle(50,'#123e8b');circle(41,'#0b2557');
  for(let i=0;i<12;i++){rect(-1,43,2,4,'#9febff');ctx.rotate(Math.PI/6);}
  ctx.beginPath();
  for(let i=0;i<16;i++){
    const a=Math.PI*i/8,r=i%2?13:i%4?23:38;
    ctx.lineTo(r*Math.cos(a),r*Math.sin(a));
  }
  ctx.closePath();ctx.fillStyle='#ffbd43';ctx.fill();ctx.strokeStyle='#ffffd9';ctx.lineWidth=2;ctx.stroke();
  circle(8,'#fff8ce');
  const map = new T.CanvasTexture(surface);
  map.anisotropy=original.anisotropy;
  map.flipY=original.flipY;
  map.colorSpace=original.colorSpace;
  floor.map=map;
}

// The aim square and edge lights track the attacking end even after half-time.
// A single batched strip mesh sits just in front of the physical backboard.
function makeTarget(T,court) {
  const pos=[];
  function bar(y1,y2,z1,z2) {
    pos.push(0,y1,z1,0,y2,z1,0,y1,z2,0,y2,z1,0,y1,z2,0,y2,z2);
  }
  const w=court.boardW*.5, h=court.boardH, y=court.rimY-court.boardBottom;
  bar(h-.055,h,-w,w);
  for(const s of [-1,1]){
    bar(0,h,s*(w-.047),s*w);
    bar(y,y+.46,s*.30,s*.34);
  }
  bar(y+.42,y+.46,-.3,.3);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({color:0x7efbff,side:T.DoubleSide,toneMapped:false}));
  mesh.name='home-basket-target';
  mesh.position.y=court.boardBottom;
  return mesh;
}

/** Track the attacking end instead of turning around as a long shot crosses
 * halfway. Arc towards the sideline in the backcourt to clear the near board. */
function portrait(camera,s,state,V,court,attack,dt) {
  const b=s.ball;
  const side=attack||state.phoneSide||Math.sign(b.x)||1;
  state.phoneSide=side;
  const wing=Math.min(1,Math.max(0,(-b.x*side-3.5)/7));
  const toBasket=Math.atan2(-b.z,Math.max(5,court.rimX-b.x*side));
  const bearing=toBasket+(Math.PI/2-toBasket)*wing*wing*(3-2*wing);
  const angle=(side>0?0:Math.PI)+side*bearing;
  const cut=state.snap||state.phoneAngle==null;
  const ease=(value,target,k)=>cut?target:value+(target-value)*(1-Math.exp(-dt*k));
  state.phoneAngle=ease(state.phoneAngle,angle,4);
  const fx=Math.cos(state.phoneAngle),fz=Math.sin(state.phoneAngle);
  const me=s.players.find(p=>p.controlled);
  const clamp=(x,max)=>Math.max(-max,Math.min(max,x));
  const tx=b.x+clamp(((me?.x??b.x)-b.x)*.24,.9);
  const tz=b.z+clamp(((me?.z??b.z)-b.z)*.34,1);
  state.phoneX=ease(state.phoneX,clamp(tx,court.hx-4),7.5);
  state.phoneZ=ease(state.phoneZ,clamp(tz,court.hz-1.1),7.5);
  camera.fov=V.portraitFov;
  camera.position.set(state.phoneX-fx*V.portraitBack,V.portraitHeight+fz*.8,state.phoneZ-fz*V.portraitBack);
  camera.lookAt(state.phoneX+fx*1.8,V.lookY,state.phoneZ*.84+fz*1.8);
}

// The camera pacer can lag a high or fast shot. Back up as the arc rises,
// then shift only the excess beyond the visible play area in camera space.
// The camera is rebuilt from the next snapshot, so no positional drift.
export function keepInPlay(camera,position,scratch) {
  const high=Math.max(0,position.y-2.6);
  if(high>0)camera.translateZ(high*.9);
  camera.updateMatrixWorld();
  const p=scratch.copy(position).applyMatrix4(camera.matrixWorldInverse);
  const halfHeight=Math.max(.01,-p.z)*Math.tan(camera.fov*Math.PI/360);
  const marginX=halfHeight*camera.aspect*.73, marginY=halfHeight*.57;
  if(Math.abs(p.x)>marginX)camera.translateX(p.x-Math.sign(p.x)*marginX);
  if(p.y>marginY)camera.translateY(p.y-marginY);
  else if(p.y<-marginY)camera.translateY(p.y+marginY);
  camera.updateMatrixWorld();
}

export function dressArena(T,{scene,arena,ball,court,ring,arrow,glow,renderer}) {
  dressMaple(T,arena);
  const target=makeTarget(T,court);
  scene.add(target);
  // The upper edge of the ball is bright enough to read against the crowd
  // while the leather and channels retain the original shading and spin.
  if(ball.material?.emissive)ball.material.emissive.setHex(0x7a2700);
  if(ball.isMesh && ball.geometry.type==='SphereGeometry'){
    const edge=new T.Mesh(ball.geometry,new T.MeshBasicMaterial({side:T.BackSide,color:0xffefa5,toneMapped:false}));
    edge.name='basketball-edge';edge.scale.setScalar(1.095);ball.add(edge);
  }
  ring.material.color.setHex(0xffea46);
  ring.material.opacity=1;
  ring.material.toneMapped=false;
  glow.material.color.setHex(0xffb509);
  arrow.scale.set(1.14,1.14,1.14);
  // Gold against maple can drop below 2:1. Keep a dark rim around the marker
  // wherever it travels, including across the bright lane and the stands.
  const markerEdge = new T.Mesh(arrow.geometry,new T.MeshBasicMaterial({
    color:0x081c42,side:T.BackSide,depthWrite:false,toneMapped:false
  }));
  markerEdge.name='player-marker-edge';
  markerEdge.scale.setScalar(1.29);
  markerEdge.renderOrder=4;
  arrow.renderOrder=5;
  arrow.add(markerEdge);
  const rimLine = new T.Mesh(new T.RingGeometry(.68,.76,48),
    new T.MeshBasicMaterial({color:0x071d49,depthWrite:false,toneMapped:false}));
  ring.add(rimLine);
  // Raise the bounced light under chins, preserving a cooler rim light.
  // The render-quality rig is installed lazily on its first successful draw.
  let rigReady=false;
  function lightRig(root) {
    root.traverse(lamp=>{
      if(lamp.isHemisphereLight){
        lamp.color.setHex(0xe7f4ff);lamp.groundColor.setHex(0xb78071);
        lamp.intensity=1.04;
      } else if(lamp.isDirectionalLight && lamp.position.y<18) {
        lamp.color.setHex(lamp.position.z>0?0xffecd0:0xc6ebff);
        lamp.intensity=lamp.position.z>0?.85:1.18;
      }
    });
  }
  lightRig(arena);
  scene.fog.color.setHex(0x162a54);scene.fog.near=15;scene.fog.far=43;
  const scratch=new T.Vector3();
  function lights(side,replaying){
    if(!rigReady){
      const rig=scene.children.find(o=>o.name==='render-quality-light-rig');
      if(rig){lightRig(rig);renderer.toneMappingExposure=1.08;rigReady=true;}
    }
    target.visible=!replaying && Math.abs(side)===1;
    if(target.visible)target.position.x=side*(court.boardX-.062);
  }
  return {lights,portrait,frame:camera=>keepInPlay(camera,ball.position,scratch)};
}
