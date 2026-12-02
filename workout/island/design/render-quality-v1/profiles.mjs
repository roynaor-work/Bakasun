// Values are budgets, not device classifications. AA is chosen before WebGL construction.
export const PROFILES=Object.freeze({
 low:Object.freeze({maxDpr:1,minScale:.65,maxScale:1,startScale:1,shadow:0,aa:'msaa',anisotropy:2}),
 mid:Object.freeze({maxDpr:1.15,minScale:.70,maxScale:1,startScale:1,shadow:0,aa:'msaa',anisotropy:4}),
 high:Object.freeze({maxDpr:1.35,minScale:.75,maxScale:1,startScale:1,shadow:512,aa:'msaa',anisotropy:4}),
});
export function readRenderQuality(search=''){
 const p=new URLSearchParams(search),enabled=p.get('renderQ')==='1';
 return {enabled,level:Object.hasOwn(PROFILES,p.get('renderQLevel'))?p.get('renderQLevel'):'mid',aa:p.get('renderQAA')==='fxaa'?'fxaa':'msaa'};
}
export const rendererOptions=({aa='msaa'}={})=>({antialias:aa==='msaa',powerPreference:'high-performance'});
/** Feed one complete, presented frame interval in ms, not just JS submission time.
 * Warm-up, hidden tabs, pauses, context loss and deliberate stalls must be excluded.
 * Hysteresis is time-based. No allocation or resize until a persistent budget change.
 */
export function createResolutionGovernor({level='mid',budgetMs=1000/60,onChange=()=>{}}={}){
 const p=PROFILES[level];if(!p)throw Error('Unknown render quality level');
 let scale=p.startScale,ema=budgetMs,slow=0,fast=0,hold=0,samples=0;
 return {
  sample(ms,{active=true}={}){
   if(!active||!Number.isFinite(ms)||ms<1||ms>1000)return scale;
   samples++;const dt=ms/1000;ema+=(Math.min(ms,100)-ema)*(1-Math.exp(-dt/.7));
   hold=Math.max(0,hold-dt);if(samples<30||hold>0)return scale;
   // A paced 60 Hz display cannot report intervals below 16.67 ms. Recover on
   // sustained on-budget presentation, with a gap from the overload threshold.
   slow=ema>budgetMs*1.12?slow+dt:0;fast=ema<=budgetMs*1.03?fast+dt:0;
   const next=slow>.65?Math.max(p.minScale,Math.round((scale-.05)*100)/100):fast>3?Math.min(p.maxScale,Math.round((scale+.025)*1000)/1000):scale;
   if(next!==scale){scale=next;slow=fast=0;hold=1.2;onChange(scale);}
   return scale;
  },
  reset(){ema=budgetMs;slow=fast=hold=samples=0;},
  get state(){return {scale,emaMs:ema,samples,slowSeconds:slow,fastSeconds:fast};},
 };
}
