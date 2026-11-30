/** CC0-1.0. Small optional venue parts. No body, skeleton or decoder dependency. */
const textureBase=new URL('../textures/',import.meta.url);
export async function loadVenueTextures(T,{format='webp'}={}) {
  const loader=new T.TextureLoader(),maps={};
  try {
    await Promise.all(['parquet-light','parquet-dark','court-markings','crowd','scoreboard','net'].map(async id=>{
      const t=await loader.loadAsync(new URL(id+'.'+format,textureBase).href);
      t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;maps[id]=t;
    }));
  } catch(e) {Object.values(maps).forEach(t=>t.dispose());throw e;}
  return {maps,dispose(){Object.values(maps).forEach(t=>t.dispose());}};
}

export function createCourt(T,maps,{style='light'}={}) {
  const group=new T.Group();group.name='hoops-look-court';
  const material=new T.MeshStandardMaterial({map:maps['parquet-'+style],roughness:.64,metalness:0});
  const floor=new T.Mesh(new T.PlaneGeometry(28.65,15.24).rotateX(-Math.PI/2),material);
  floor.name='hoops-look-parquet';floor.position.y=.008;floor.receiveShadow=true;group.add(floor);
  const paint=new T.Mesh(new T.PlaneGeometry(28.65,15.24).rotateX(-Math.PI/2),new T.MeshStandardMaterial({
    map:maps['court-markings'],transparent:true,depthWrite:false,roughness:.86,polygonOffset:true,polygonOffsetFactor:-1,
  }));
  paint.position.y=.011;paint.name='hoops-look-markings';paint.receiveShadow=true;group.add(paint);
  return {group,floor,setStyle(s){if(['light','dark'].includes(s)===false)throw Error('Unknown floor style');material.map=maps['parquet-'+s];}};
}

export function createCrowd(T,maps,{rows=5,columns=58}={}) {
  const geometry=new T.PlaneGeometry(.67,1.12);geometry.translate(0,.56,0);
  const mat=new T.MeshBasicMaterial({map:maps.crowd,color:0xa2adbb,alphaTest:.42,side:T.DoubleSide});
  mat.forceSinglePass=true;
  mat.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float lookTile;varying float lookCrowdTile;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nlookCrowdTile=lookTile;');
    shader.fragmentShader='varying float lookCrowdTile;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      vec2 cell=vec2(mod(lookCrowdTile,4.0),3.0-floor(lookCrowdTile/4.0));
      vec4 sampledDiffuseColor=texture2D(map,(cell+vec2(.012)+vMapUv*.976)/4.0);
      diffuseColor*=sampledDiffuseColor;
    `);
  };
  mat.customProgramCacheKey=()=> 'hoops-look-crowd-4x4';
  const mesh=new T.InstancedMesh(geometry,mat,rows*columns),tile=new Float32Array(rows*columns),dummy=new T.Object3D();
  for(let r=0;r<rows;r++)for(let c=0;c<columns;c++) {
    const i=r*columns+c,scale=.78+((i*13)%11)*.033;
    dummy.position.set((c-(columns-1)/2)*.62,r*.36,-8.6-r*.72);
    dummy.scale.set(scale*(.92+i%3*.07),scale,1);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);
    tile[i]=(i*7+Math.floor(i/11))%16;
  }
  geometry.setAttribute('lookTile',new T.InstancedBufferAttribute(tile,1));mesh.instanceMatrix.needsUpdate=true;
  mesh.name='hoops-look-crowd';mesh.frustumCulled=false;
  return mesh;
}

export function createBasket(T,maps,{side=1}={}) {
  const group=new T.Group();group.name='hoops-look-basket';
  const solid=new T.MeshStandardMaterial({color:0x253650,roughness:.8});
  const pole=new T.Mesh(new T.BoxGeometry(.28,3.12,.32),solid);pole.position.set(side*15.1,1.56,0);group.add(pole);
  const arm=new T.Mesh(new T.BoxGeometry(2.0,.16,.17),solid);arm.position.set(side*14.1,3.22,0);group.add(arm);
  const pad=new T.Mesh(new T.BoxGeometry(.58,1.4,.72),new T.MeshStandardMaterial({color:0x113fc2,roughness:.95}));
  pad.position.set(side*15.1,.7,0);group.add(pad);
  const board=new T.Mesh(new T.BoxGeometry(.045,1.07,1.83),new T.MeshStandardMaterial({color:0xc3dce3,transparent:true,opacity:.22,roughness:.25,depthWrite:false}));
  board.position.set(side*13.105,3.435,0);group.add(board);
  const frame=new T.LineSegments(new T.EdgesGeometry(board.geometry),new T.LineBasicMaterial({color:0xe9f4fa}));frame.position.copy(board.position);group.add(frame);
  const rim=new T.Mesh(new T.TorusGeometry(.2286,.018,8,32).rotateX(Math.PI/2),new T.MeshStandardMaterial({color:0xf57d3c,roughness:.5}));
  rim.position.set(side*12.75,3.05,0);group.add(rim);
  const netTexture=maps.net.clone();netTexture.wrapS=T.RepeatWrapping;netTexture.repeat.set(2,1);netTexture.needsUpdate=true;
  const net=new T.Mesh(new T.CylinderGeometry(.225,.13,.42,24,1,true),new T.MeshBasicMaterial({
    map:netTexture,alphaTest:.35,side:T.DoubleSide,depthWrite:true,
  }));
  net.name='hoops-look-net';net.position.set(side*12.75,3.05-.21,0);group.add(net);
  return {group,net,dispose(){netTexture.dispose();}};
}

export function createScoreboard(T,maps) {
  const mesh=new T.Mesh(new T.PlaneGeometry(3.3,1.65),new T.MeshBasicMaterial({map:maps.scoreboard,toneMapped:false}));
  mesh.name='hoops-look-scoreboard';mesh.position.set(-1.7,1.25,-8.1);
  return mesh;
}

/** Live values come from drawDisplays / simulation. Never parse the baked example. */
export function createLiveScoreboard(T,background) {
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=256;
  const ctx=canvas.getContext('2d'),texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
  let last='';
  return {texture,update({home,away,clock,shot,period}){
    const key=JSON.stringify([home,away,clock,shot,period]);if(key===last)return false;last=key;
    ctx.drawImage(background.image,0,0,512,256);
    ctx.fillStyle='#0b1427';ctx.fillRect(20,40,480,160);ctx.fillRect(180,210,150,30);
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 104px sans-serif';
    ctx.fillStyle='#fffdf0';ctx.fillText(String(home),88,119,142);
    ctx.fillStyle='#ffe14a';ctx.fillText(String(away),426,119,142);
    ctx.fillStyle='#fffdf0';ctx.font='bold 37px sans-serif';ctx.fillText(String(clock),256,72,156);
    ctx.fillStyle='#ffb65c';ctx.font='bold 48px sans-serif';ctx.fillText(String(shot),256,166,116);
    ctx.fillStyle='#fffdf0';ctx.font='bold 18px sans-serif';ctx.fillText(String(period),256,227);
    texture.needsUpdate=true;return true;
  },dispose(){texture.dispose();}};
}
