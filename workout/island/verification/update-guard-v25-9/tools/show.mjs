import {readFileSync} from 'node:fs';
const r=JSON.parse(readFileSync(process.argv[2],'utf8'));
for(const [id,c] of Object.entries(r.cases)){
  if(c.harnessError){console.log(id,'HARNESS ERROR',c.harnessError.split('\n').slice(0,3).join(' | '));continue;}
  const a=c.after||{};const open=a.islandOpens??a.open?.booted, game=a.gameOpens??a.game?.ready, boar=a.panelBoar??a.panel?.boar;
  const save=a.save??a.storage?.save;
  console.log(id.padEnd(18),'island',open,'| game',game,'| worker',a.worker,'| boar',boar,'| caches',JSON.stringify(a.cacheNames??a.storage?.names),'| save',save?`${save.avatar}/${save.schema}/${Math.round(save.money)}/${save.stars}`:null,'idb',a.idb??a.storage?.idb,'| result',JSON.stringify(c.result)?.slice(0,200), c.cut!==undefined?'cut '+c.cut:'', c.rescued!==undefined?'rescued '+c.rescued:'', c.cachedAppHash!==undefined?'appHash '+c.cachedAppHash+' listed '+c.listed:'', a.bootError?'bootErr '+a.bootError:'', a.gameError?'gameErr '+a.gameError:'', c.storageCurrent?'cur entries '+c.storageCurrent.entries+' old entries '+c.storageOlder.entries:'');
}
