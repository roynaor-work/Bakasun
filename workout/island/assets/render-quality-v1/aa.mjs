import * as T from '../../vendor/three.module.js';
// r160 omits renderer tone mapping when drawing to an ordinary render target.
// Apply its LOCAL shader chunk per tone-mapped material before storing LDR sRGB.
// Unlit contours and markers keep toneMapped=false. Multiple A/B pipelines can
// borrow one material without stacking incompatible callbacks.
const toneHooks=new WeakMap();let activeTonePass=null;
const toneNames=new Map([[T.LinearToneMapping,'LinearToneMapping'],[T.ReinhardToneMapping,'ReinhardToneMapping'],[T.CineonToneMapping,'OptimizedCineonToneMapping'],[T.ACESFilmicToneMapping,'ACESFilmicToneMapping'],[T.AgXToneMapping,'AgXToneMapping'],[T.CustomToneMapping,'CustomToneMapping']].filter(([key])=>key!==undefined));
function borrowToneHooks(scene,owner,materials){
 scene.traverse(o=>{for(const m of (o.material?Array.isArray(o.material)?o.material:[o.material]:[])){
  if(!m.toneMapped)continue;
  let entry=toneHooks.get(m);
  if(!entry){
   entry={compile:m.onBeforeCompile,key:m.customProgramCacheKey,keyText:m.customProgramCacheKey(),owners:new Set()};toneHooks.set(m,entry);
   m.onBeforeCompile=function(shader,r){entry.compile.call(this,shader,r);const pass=activeTonePass;if(!pass||pass.renderer!==r||r.getRenderTarget()!==pass.target||!this.toneMapped||r.toneMapping===T.NoToneMapping)return;
    const name=toneNames.get(r.toneMapping);if(!name)throw Error('Unsupported AA tone mapping');
    shader.uniforms.toneMappingExposure={get value(){return r.toneMappingExposure;}};
    shader.fragmentShader='#define TONE_MAPPING\n'+T.ShaderChunk.tonemapping_pars_fragment+'\nvec3 toneMapping(vec3 color){return '+name+'(color);}\n'+shader.fragmentShader;
   };
   m.customProgramCacheKey=function(){const p=activeTonePass;return entry.keyText+(p&&this.toneMapped&&p.renderer.toneMapping!==T.NoToneMapping?'|rq-aa-tone-'+p.renderer.toneMapping:'');};m.needsUpdate=true;
  }
  entry.owners.add(owner);materials.add(m);
 }});
}
// A bounded directional edge filter: 5 luma taps + at most 4 directional taps.
// It is an optional single pass; native MSAA remains the default on WebGL2.
const fragment=`uniform sampler2D image;uniform vec2 texel;varying vec2 vUv;
float lum(vec3 c){return dot(c,vec3(.299,.587,.114));}
void main(){
 vec3 c=texture2D(image,vUv).rgb;
 float m=lum(c),nw=lum(texture2D(image,vUv+vec2(-1.,-1.)*texel).rgb),
 ne=lum(texture2D(image,vUv+vec2(1.,-1.)*texel).rgb),
 sw=lum(texture2D(image,vUv+vec2(-1.,1.)*texel).rgb),
 se=lum(texture2D(image,vUv+vec2(1.,1.)*texel).rgb);
 float lo=min(m,min(min(nw,ne),min(sw,se))),hi=max(m,max(max(nw,ne),max(sw,se)));
 #ifdef RQ_FILTER
 if(hi-lo>=max(.0312,hi*.125)){
 vec2 dir=vec2(-((nw+ne)-(sw+se)),(nw+sw)-(ne+se));
 float reduce=max((nw+ne+sw+se)*(.25*.125),1./128.);
 dir=clamp(dir/(min(abs(dir.x),abs(dir.y))+reduce),vec2(-4.),vec2(4.))*texel;
 vec3 a=.5*(texture2D(image,vUv+dir*(-1./6.)).rgb+texture2D(image,vUv+dir*(1./6.)).rgb);
 vec3 b=a*.5+.25*(texture2D(image,vUv+dir*(-.5)).rgb+texture2D(image,vUv+dir*.5).rgb);
 float l=lum(b);c=l<lo||l>hi?a:b;
 }
 #endif
 gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
}`;
export function createFastAA(renderer,render=renderer.render.bind(renderer),{filter=true}={}){
 const size=new T.Vector2(),target=new T.WebGLRenderTarget(1,1,{depthBuffer:true,stencilBuffer:false});
 // sRGB target decodes on sampling. Filter linear values, then encode for the output.
 target.texture.colorSpace=T.SRGBColorSpace;target.texture.generateMipmaps=false;
 const material=new T.ShaderMaterial({defines:filter?{RQ_FILTER:1}:{},depthTest:false,depthWrite:false,toneMapped:false,
  uniforms:{image:{value:target.texture},texel:{value:new T.Vector2()}},
  vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:fragment});
 const scene=new T.Scene(),camera=new T.Camera(),geometry=new T.PlaneGeometry(2,2);scene.add(new T.Mesh(geometry,material));
 let disposed=false;const owner={},borrowed=new Set();
 return {render(sceneIn,cameraIn){
  if(disposed)throw Error('AA pipeline disposed');
  renderer.getDrawingBufferSize(size);if(target.width!==size.x||target.height!==size.y){target.setSize(size.x,size.y);material.uniforms.texel.value.set(1/size.x,1/size.y);}
  const prior=renderer.getRenderTarget();
  const previousPass=activeTonePass;borrowToneHooks(sceneIn,owner,borrowed);
  try{renderer.setRenderTarget(target);activeTonePass={renderer,target};render(sceneIn,cameraIn);activeTonePass=previousPass;renderer.setRenderTarget(prior);render(scene,camera);}
  finally{activeTonePass=previousPass;renderer.setRenderTarget(prior);}
 },dispose(){if(disposed)return;disposed=true;target.dispose();geometry.dispose();material.dispose();for(const m of borrowed){const e=toneHooks.get(m);e?.owners.delete(owner);if(e&&e.owners.size===0){m.onBeforeCompile=e.compile;m.customProgramCacheKey=e.key;m.needsUpdate=true;toneHooks.delete(m);}}borrowed.clear();}};
}
