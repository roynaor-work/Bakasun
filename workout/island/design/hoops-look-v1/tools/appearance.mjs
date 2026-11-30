/** CC0-1.0. Optional appearance adapter for existing region-tagged bodies.
 * Own material only. Does not edit positions, weights, bones or morphs.
 * Call after the body's normal paint / decoration setup. */
export const SKIN_TONES = ['#f3cfad','#e2b58e','#cc976f','#b17a54','#935e40','#75462f','#573323','#382218'];
export const HAIRSTYLES = ['buzz','crop','side-part','quiff','curls','afro','swept-back','bun'];
export const TEAMS = {
  home:{primary:'#113fc2',trim:'#fffdf0',ink:'#fffdf0'},
  away:{primary:'#ffe14a',trim:'#101d39',ink:'#101d39'},
  referee:{primary:'#101d39',trim:'#fffdf0',ink:'#fffdf0'},
};
const base = new URL('../textures/', import.meta.url);
const ids = ['kit-home','kit-away','kit-referee','numbers','shoes','socks','skin-tones','hair-detail'];

export async function loadLookTextures(T, {format='webp', url=base}={}) {
  const loader = new T.TextureLoader(), maps = {};
  try {
    await Promise.all(ids.map(async id => {
      const t = await loader.loadAsync(new URL(id+'.'+format,url).href);
      t.colorSpace = T.SRGBColorSpace;
      t.anisotropy = 4; t.generateMipmaps = true;
      t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter;
      maps[id] = t;
    }));
  } catch (e) { Object.values(maps).forEach(t=>t.dispose()); throw e; }
  return {maps, dispose(){Object.values(maps).forEach(t=>t.dispose());}};
}

const GLSL = `
uniform sampler2D hlKit;
uniform sampler2D hlNumbers;
uniform sampler2D hlShoes;
uniform sampler2D hlSocks;
uniform sampler2D hlSkin;
uniform sampler2D hlHair;
uniform vec3 hlInk;
uniform float hlNumber;
uniform float hlTone;
uniform float hlStyle;
uniform float hlShoe;
uniform float hlOfficial;
varying vec3 hlRest;
varying vec3 hlNormal;
flat varying float hlRegion;
vec2 hlTile(vec2 p, float index, vec2 grid) {
  vec2 cell=vec2(mod(index,grid.x), grid.y-1.0-floor(index/grid.x));
  return (cell+mix(vec2(.025),vec2(.975),clamp(p,0.0,1.0)))/grid;
}
float hlGlyph(vec2 p,float digit) {
  if(min(p.x,p.y)<0.0 || max(p.x,p.y)>1.0)return 0.0;
  // Artwork already has a transparent guard band inside each cell.
  vec2 cell=vec2(mod(digit,5.0),1.0-floor(digit/5.0));
  return texture2D(hlNumbers,(cell+p)/vec2(5.0,2.0)).a;
}
float hlNumberMask(vec2 p) {
  if(hlNumber<0.0)return 0.0;
  if(hlNumber<10.0)return hlGlyph(p,hlNumber);
  vec2 q=vec2(p.x*2.0,p.y);
  return max(hlGlyph(q,floor(hlNumber/10.0)),hlGlyph(q-vec2(1.0,0.0),mod(hlNumber,10.0)));
}
vec3 hlTrousers(vec3 p,vec3 n) {
  // Lower legs use the centre of the fabric panel: projecting both legs across
  // the entire garment would turn side piping into rings around a curved calf.
  float u=clamp(.5+(abs(p.x)-.12)*2.5,.13,.87);
  if(n.z<0.0)u=1.0-u;
  float v=clamp((.99-p.y)/.716,.006,.994);
  return texture2D(hlKit,vec2(u*.5+(n.z<0.0?.5:0.0),(1.0-v)*.25)).rgb;
}
`;

const PAINT = `
  vec3 hp=hlRest;
  float reg=floor(hlRegion+.5);
  bool back=hlNormal.z<0.0;
  float u=clamp(hp.x/.37+.5,0.0,1.0);
  if(back)u=1.0-u;
  vec3 tone=texture2D(hlSkin,hlTile(vec2(.5+hp.x*.3,fract(hp.y*.6)),hlTone,vec2(4.0,2.0))).rgb;
  if(reg==0.0)diffuseColor.rgb=tone;
  // Full-length trousers continue over the existing leg surface to the crew sock.
  // The base body's positions, silhouette, skin weights and skeleton are preserved.
  if(reg==0.0 && hp.y>.274 && hp.y<.66)diffuseColor.rgb=hlTrousers(hp,hlNormal);
  if(reg==1.0 || reg==2.0) {
    float v=reg==1.0?clamp((1.455-hp.y)/.47,0.0,1.0):clamp((.99-hp.y)/.716,0.0,1.0);
    vec2 local=reg==1.0?vec2(u*.5,(1.0-v)*.75+.25):vec2(u*.5,(1.0-v)*.25);
    local.x+=back?.5:0.0;
    // Insets prevent sampling the opposite jersey or the shorts at the mip boundary.
    local.x=clamp(local.x,back?.503:.003,back?.997:.497);
    diffuseColor.rgb=texture2D(hlKit,local).rgb;
    if(reg==1.0 && abs(hlNormal.z)>.35 && hlOfficial<.5) {
      float nx=(back?-hp.x:hp.x)/.285+.5;
      float ny=(hp.y-(back?1.085:1.10))/.215;
      float mask=hlNumberMask(vec2(nx,ny));
      diffuseColor.rgb=mix(diffuseColor.rgb,hlInk,mask);
    }
  }
  if(reg==3.0)diffuseColor.rgb=hlInk;
  if(reg==4.0) {
    vec2 shoeUV=vec2(clamp((hp.z+.14)/.37,0.0,1.0),clamp((hp.y-.02)/.18,0.0,1.0));
    diffuseColor.rgb=texture2D(hlShoes,hlTile(shoeUV,hlShoe,vec2(3.0,1.0))).rgb;
  }
  if(reg==5.0)diffuseColor.rgb=vec3(.7,.68,.62);
  if(reg==8.0) {
    diffuseColor.rgb=hp.y>.274?hlTrousers(hp,hlNormal):texture2D(hlSocks,hlTile(vec2(fract(hp.z*4.0),clamp((hp.y-.13)/.145,0.0,1.0)),mod(hlShoe,2.0),vec2(2.0,1.0))).rgb;
  }
  if(reg==7.0) {
    vec2 hairUV=vec2(atan(hp.x,hp.z)/6.283185+.5,clamp(hp.y/.23,0.0,1.0));
    diffuseColor.rgb=texture2D(hlHair,hlTile(hairUV,hlStyle,vec2(4.0,2.0))).rgb;
  }
`;

export function applyLook(T, inst, textures, {team='home',number=7,skin=0,hair=0,shoe=0,shape=[1.045,1.035]}={}) {
  if(TEAMS[team]===undefined)throw Error('Unknown look team');
  const state={team,number,skin,hair,shoe}, owned=[], previous=[];
  const maps=textures.maps;
  const u={hlKit:{value:maps['kit-'+team]},hlNumbers:{value:maps.numbers},hlShoes:{value:maps.shoes},
    hlSocks:{value:maps.socks},hlSkin:{value:maps['skin-tones']},hlHair:{value:maps['hair-detail']},
    hlInk:{value:new T.Color(TEAMS[team].ink)},hlNumber:{value:number},hlTone:{value:skin},
    hlStyle:{value:hair},hlShoe:{value:shoe},hlOfficial:{value:team==='referee'?1:0}};
  for(const mesh of inst.meshes.full) {
    if(mesh.geometry?.attributes?._region===undefined)throw Error('Appearance requires _region on existing mesh');
    const isHair=Boolean(mesh.userData.v22Hair), material=new T.MeshStandardMaterial({
      name:'hoops-look-v1',roughness:.86,metalness:0,vertexColors:false,
    });
    previous.push([mesh,mesh.material]);
    material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,u);
      shader.vertexShader='attribute float _region;\nvarying vec3 hlRest;\nvarying vec3 hlNormal;\nflat varying float hlRegion;\n'+shader.vertexShader;
      shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',
        `hlRest=position/vec3(${isHair?1:shape[0]},1.0,${isHair?1:shape[1]});hlNormal=normal;hlRegion=${isHair?'7.0':'_region'};\n#include <begin_vertex>`);
      shader.fragmentShader=GLSL+shader.fragmentShader;
      shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n'+PAINT);
    };
    material.customProgramCacheKey=()=> 'hoops-look-v1-'+shape.join('-')+'-'+isHair;
    mesh.material=material; owned.push(material);
  }
  let disposed=false;
  const ctl={uniforms:u,state,set(next={}){
    Object.assign(state,next);
    if(TEAMS[state.team]===undefined)throw Error('Unknown look team');
    u.hlKit.value=maps['kit-'+state.team];u.hlInk.value.set(TEAMS[state.team].ink);
    u.hlOfficial.value=state.team==='referee'?1:0;
    u.hlNumber.value=Number.isInteger(state.number)&&state.number>=0&&state.number<=99?state.number:-1;
    u.hlTone.value=((state.skin%8)+8)%8;u.hlStyle.value=((state.hair%8)+8)%8;u.hlShoe.value=((state.shoe%3)+3)%3;
  },dispose(){
    if(disposed)return;disposed=true;
    for(const [mesh,mat] of previous)mesh.material=mat;
    owned.forEach(m=>m.dispose());
  }};
  ctl.set();
  return ctl;
}
