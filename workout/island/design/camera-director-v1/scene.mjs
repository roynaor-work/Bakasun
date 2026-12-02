import * as T from '../../vendor/three.module.js';
import {GLTFLoader} from '../../vendor/GLTFLoader.js';
/** Review stage only. Existing CC0 static person; no authored character or locomotion replacement. */
export async function createReviewScene(){
 const scene=new T.Scene();scene.background=new T.Color('#b5c9c7');
 scene.add(new T.HemisphereLight(0xeaf2e6,0x34464b,2.4));const sun=new T.DirectionalLight(0xffe3b5,2.2);sun.position.set(-20,40,-20);scene.add(sun);
 const model=await new GLTFLoader().loadAsync(new URL('../soccer-pitch-v1/reference_player.glb',import.meta.url).href);
 const people=[],stage=new T.Group();scene.add(stage);
 function mesh(geometry,color){const m=new T.Mesh(geometry,new T.MeshStandardMaterial({color,roughness:.9}));stage.add(m);return m;}
 function line(points,color='#f1eed6',radius=.025){for(let i=1;i<points.length;i++){const a=new T.Vector3(...points[i-1]),b=new T.Vector3(...points[i]),d=a.distanceTo(b),m=mesh(new T.CylinderGeometry(radius,radius,d,6),color);m.position.copy(a).lerp(b,.5);m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),b.sub(a).normalize());}}
 function rect(x,z,w,h,color){line([[x, .025,z],[x+w,.025,z],[x+w,.025,z+h],[x,.025,z+h],[x,.025,z]],color);}
 function circle(x,z,r,color){const a=[];for(let i=0;i<=64;i++)a.push([x+Math.cos(i*Math.PI/32)*r,.03,z+Math.sin(i*Math.PI/32)*r]);line(a,color);}
 let ball,ring,sport;
 function build(next,pitch){
  sport=next;while(stage.children.length){const o=stage.children[0];stage.remove(o);o.traverse(n=>{if(n.geometry)n.geometry.dispose();if(n.material)for(const m of Array.isArray(n.material)?n.material:[n.material])m.dispose();});}people.length=0;
  const soccer=sport==='soccer',hx=soccer?(pitch?.length||105)/2:14.325,hz=soccer?(pitch?.width||68)/2:7.62;
  const surround=mesh(new T.PlaneGeometry(600,600),soccer?'#627c68':'#3d5557');surround.rotation.x=-Math.PI/2;surround.position.y=-.08;
  const floor=mesh(new T.PlaneGeometry(hx*2,hz*2),soccer?'#487a5c':'#bd9364');floor.rotation.x=-Math.PI/2;
  for(let i=0;i<(soccer?22:10);i++){const stripe=mesh(new T.PlaneGeometry(hx*2/12,hz*2),soccer?(i%2?'#457357':'#4b7e5f'):(i%2?'#bd956a':'#c69d71'));stripe.rotation.x=-Math.PI/2;stripe.position.set(-hx+(i+.5)*hx*2/12,.003,0);}
  rect(-hx,-hz,hx*2,hz*2);line([[0,.03,-hz],[0,.03,hz]]);circle(0,0,soccer?9.15:1.83);
  for(const side of [-1,1]){
   if(soccer){rect(side<0?-hx:hx-16.5,-20.16,16.5,40.32);rect(side<0?-hx:hx-5.5,-9.16,5.5,18.32);const gx=side*hx;
    line([[gx,0,-3.66],[gx,2.44,-3.66],[gx,2.44,3.66],[gx,0,3.66]],'#e6e8d8',.07);
    for(let z=-3.66;z<3.661;z+=.3)line([[gx,2.44,z],[gx+side*1.5,0,z]],'#91afa3',.013);
    line([[gx+side*1.5,0,-3.66],[gx+side*1.5,0,3.66]],'#94aaa1');
   }else{
    rect(side<0?-hx:hx-5.8,-2.44,5.8,4.88,'#eee2c2');circle(side*(hx-5.8),0,1.8);circle(side*13.665,0,6.7,'#f1e5c9');
    const pole=mesh(new T.BoxGeometry(.18,3.3,.2),'#273f4a');pole.position.set(side*(hx+.4),1.65,0);
    const board=mesh(new T.BoxGeometry(.06,1.07,1.83),'#e2e7db');board.position.set(side*(hx-1.22),3.435,0);
    const rim=mesh(new T.TorusGeometry(.2286,.03,8,40),'#d27349');rim.rotation.x=Math.PI/2;rim.position.set(side*13.665,3.05,0);
    for(let i=0;i<12;i++){const a=i*Math.PI/6;line([[side*13.665+Math.cos(a)*.2286,3.05,Math.sin(a)*.2286],[side*13.665+Math.cos(a)*.15,2.6,Math.sin(a)*.15]],'#eae8d4',.009);}
   }
  }
  ball=mesh(new T.SphereGeometry(soccer?.12:.14,20,14),soccer?'#f7ecd3':'#e79343');
  ring=mesh(new T.RingGeometry(.55,.64,32),'#e8dca4');ring.rotation.x=-Math.PI/2;ring.position.y=.04;
  for(let i=0;i<(soccer?22:10);i++){
   const person=model.scene.clone(true);person.traverse(o=>{if(o.isMesh){o.material=o.material.clone();if(o.material.name==='blue')o.material.color.set(i<(soccer?11:5)?'#286a9c':'#ecd087');}});person.scale.setScalar(soccer?1.15:1.25);stage.add(person);people.push(person);
  }
 }
 function update(frame){
  if(sport!==frame.sport)build(frame.sport,frame.pitch);
  frame.players.forEach((p,i)=>{const o=people[i];o.visible=true;o.position.set(p.x,p.y||0,p.z);o.rotation.y=Math.atan2(p.vx||0,p.vz||1);});for(let i=frame.players.length;i<people.length;i++)people[i].visible=false;
  ball.position.set(frame.ball.x,frame.ball.y,frame.ball.z);ring.position.set(frame.active.x,.04,frame.active.z);
 }
 return {scene,update};
}
