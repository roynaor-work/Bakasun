import {createFixture,sequences} from './fixture.mjs';
const params=new URLSearchParams(location.search),canvas=document.querySelector('canvas');
if(params.has('capture'))document.body.classList.add('capture');
let fixture=null,sequence=params.get('sequence')||'swish',enabled=params.get('ballFeel')!=='0',playing=false,previous=0,age=0,generation=0;
const sequenceInput=document.querySelector('#sequence'),timeInput=document.querySelector('#time'),status=document.querySelector('#status');
sequenceInput.value=sequence;
async function configure(options={}) {
  const current=++generation;playing=false;fixture?.dispose();fixture=null;
  document.querySelectorAll('button,select,input').forEach(node=>node.disabled=true);
  sequence=options.sequence||sequence;enabled=options.enabled??enabled;age=0;
  const next=await createFixture(canvas,{sport:sequences[sequence].sport,enabled,diameter:options.diameter||Number(document.querySelector('#size').value),reducedMotion:matchMedia('(prefers-reduced-motion: reduce)').matches});
  if(current!==generation){next.dispose();return null;}fixture=next;
  document.querySelectorAll('button,select,input').forEach(node=>node.disabled=false);
  fixture.seek(sequence,0);document.querySelector('#toggle').textContent=enabled?'אחרי':'לפני';
  return fixture.inspect();
}
function seek(t){age=t;timeInput.value=String(t);const result=fixture.seek(sequence,t);status.textContent=`${t.toFixed(2)} שניות · ${result.calls} קריאות ציור`;return result;}
sequenceInput.onchange=()=>configure({sequence:sequenceInput.value});
document.querySelector('#toggle').onclick=()=>configure({enabled:!enabled});
document.querySelector('#size').onchange=()=>configure();
timeInput.oninput=()=>{playing=false;seek(Number(timeInput.value));};
document.querySelector('#play').onclick=()=>{playing=!playing;previous=0;};
document.querySelector('#reset').onclick=()=>seek(0);
function frame(now){requestAnimationFrame(frame);if(!playing)return;const dt=previous?Math.min(.05,(now-previous)/1000):0;previous=now;age+=dt;
  if(age>1.7){age=0;fixture.reset(sequence);}fixture.update(sequence,age,dt);fixture.draw();timeInput.value=String(age);}
await configure();requestAnimationFrame(frame);
// Deliberate read-only/test API for deterministic headless capture and matched A/B measurement.
window.ballFeelReview={configure,seek,get fixture(){return fixture;},sequences};
window.ballFeelReady=true;
