import {createResolutionGovernor,PROFILES} from '../profiles.mjs';
import {writeFile} from 'node:fs/promises';
const traces={};
for(const level of Object.keys(PROFILES)){
 const changes=[],g=createResolutionGovernor({level,onChange:scale=>changes.push({second:t,scale})});let t=0;
 const segments=[{seconds:5,ms:16.667},{seconds:25,ms:40},{seconds:100,ms:1000/60}];
 for(const s of segments){const end=t+s.seconds;while(t<end){g.sample(s.ms);t+=s.ms/1000;}}
 traces[level]={segments,changes,final:g.state};
}
await writeFile(new URL('../verification/governor.json',import.meta.url),JSON.stringify({kind:'executed code on synthetic frame-time input, not measured phone performance',traces},null,2)+'\n');
