import {kidsPrivacyOn} from '../kids-privacy.mjs?v=island-v2-20261107-43';
/** Replace this adapter with licensed recordings without changing station UI. */
// privacy-fixes-patches-v1: only voices installed on the device read aloud; ?privacy=v246 restores network voices for one visit.
const legacyFlag=()=>{try{const search=globalThis.location?.search||'';return new URLSearchParams(search).get('privacy')==='v246'&&!kidsPrivacyOn(search);/* v25.18: ?kidsPrivacy=1 keeps device voices only */}catch{return false;}};
export function createLearningVoice({synthesis=globalThis.speechSynthesis,Utterance=globalThis.SpeechSynthesisUtterance,monitorErrors=false,legacyVoices=legacyFlag()}={}) {
  let voices=[],previous=false,failed=false,active;const listeners=new Set();
  const refresh=()=>{
    voices=(synthesis?.getVoices?.()||[]).filter(v=>(v.localService===true||legacyVoices)&&/^(?:he|iw)(?:[-_]|$)/i.test(v.lang));
    const available=voices.length>0&&Boolean(Utterance)&&!failed;
    if(available!==previous){previous=available;for(const fn of listeners)fn(available);}
  };
  const voicesChanged=()=>{failed=false;refresh();};
  synthesis?.addEventListener?.('voiceschanged',voicesChanged);refresh();
  return {
    get available(){return voices.length>0&&Boolean(Utterance)&&!failed;},
    speak(text){
      refresh();if(!voices.length||!Utterance||failed)return false;
      try{
        active=null;
        synthesis.cancel();const utterance=new Utterance(text);utterance.lang='he-IL';utterance.voice=voices.find(v=>v.localService)||voices[0];utterance.rate=.82;utterance.pitch=1;utterance.volume=1;
        if(monitorErrors){
          active=utterance;
          utterance.onend=()=>{if(active===utterance)active=null;};
          utterance.onerror=event=>{
            if(active!==utterance||['canceled','interrupted'].includes(event.error))return;
            active=null;failed=true;refresh();
          };
        }
        synthesis.speak(utterance);return true;
      }catch{failed=true;refresh();return false;}
    },
    stop(){active=null;try{synthesis?.cancel?.();}catch{}},
    subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn);},
    dispose(){try{synthesis?.cancel?.();}catch{}synthesis?.removeEventListener?.('voiceschanged',voicesChanged);listeners.clear();},
  };
}
