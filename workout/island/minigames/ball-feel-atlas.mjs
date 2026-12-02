// Runtime copy of design/ball-feel-v1/atlas.mjs (Codex, ball feel v1). Only this header and the import path differ; tests/island-ball-feel.test.mjs keeps the two in step.
import * as T from '../vendor/three.module.js';

/** Original analytic masks. No image request, random seed, font, or frame-time canvas work. */
export function createFeelAtlas() {
  const width=128,height=64,data=new Uint8Array(width*height*4);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++) {
    const tile=Math.floor(x/32),u=(x%32+.5)/32,v=(y+.5)/64;
    const dx=(u-.5)*2,dy=(v-.5)*2,r=dx*dx+dy*dy;
    let a;
    if(tile===0)a=Math.exp(-r*3.5)*Math.max(0,1-r)**2;
    else if(tile===1)a=Math.sin(Math.PI*u)**.7*Math.exp(-dy*dy*9)*Math.min(1,u*5);
    else {
      const lobes=Math.exp(-((dx+.34)**2*10+(dy+.08)**2*16))+
        .75*Math.exp(-((dx-.28)**2*17+(dy-.12)**2*12));
      a=Math.min(1,lobes)*Math.max(0,1-r)**2;
    }
    const i=(y*width+x)*4;data[i]=data[i+1]=data[i+2]=255;
    data[i+3]=Math.round(255*a*Math.min(1,Math.min(u,1-u,v,1-v)*16));
  }
  const texture=new T.DataTexture(data,width,height,T.RGBAFormat);
  texture.minFilter=texture.magFilter=T.LinearFilter;texture.generateMipmaps=false;
  texture.colorSpace=T.SRGBColorSpace;texture.needsUpdate=true;
  texture.name='ball-feel-original-masks';return texture;
}
