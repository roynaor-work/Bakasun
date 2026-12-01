import {readFileSync} from 'node:fs';
const dir=new URL('../',import.meta.url);
const L=f=>JSON.parse(readFileSync(new URL(f,dir),'utf8')).cases;
const b=L('before.json'),a=L('after.json'),o=L('flagoff.json');
for(const id of ['plain','double-press']){
 const F=x=>x.bodies??x,A=F(a[id].fingerprint),O=F(o[id].fingerprint),B=F(b[id].fingerprint);
 const k=x=>Object.keys(x).sort().join('|');
 const diff=Object.keys(A).filter(x=>A[x]!==O[x]);
 console.log(id,'entries before/after/off',Object.keys(B).length,Object.keys(A).length,Object.keys(O).length,'keys same before-after',k(A)===k(B),'keys same after-off',k(A)===k(O),'bodies differ after vs off',diff.length,diff.slice(0,5));
 const db=Object.keys(A).filter(x=>A[x]!==B[x]);console.log('  bodies differ before vs after',db.length,db.slice(0,12));
}
