import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {readIslandCsp} from './island-browser.mjs';

/** One island tree served as two releases, the way a phone meets a deploy.
 * "new" is the tree as it is on disk (its real release tag and manifest). "old" is the same tree
 * with the release tag rewritten in every text file to `oldVersion`, and a manifest whose hashes
 * match the rewritten files, so the old release downloads, verifies and runs like a real one.
 * `server.deploy()` flips the server from old to new: from then on every request gets the new
 * release, exactly like GitHub Pages after a publish. Switches for the failure scenarios:
 * `holdWorker(version)` never answers that release's worker script (a hand-over that hangs),
 * `failWorker(version)` answers it with 500. */
const islandRoot=path.resolve(fileURLToPath(new URL('../../workout/island/',import.meta.url)));
const TEXT=/\.(?:mjs|js|html|css|json|webmanifest)$/;
const TYPES={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.webmanifest':'application/manifest+json','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.glb':'model/gltf-binary','.webp':'image/webp','.jpg':'image/jpeg','.mp4':'video/mp4','.ogg':'audio/ogg','.mp3':'audio/mpeg','.wasm':'application/wasm'};
const sha=buffer=>createHash('sha256').update(buffer).digest('hex').slice(0,16);

export async function serveTwoReleases({prefix='/workout/island/',oldVersion='island-v2-20261107-22'}={}){
  const csp=await readIslandCsp();
  const newVersion=JSON.parse(await readFile(path.join(islandRoot,'release.json'),'utf8')).version;
  const manifest=JSON.parse(await readFile(path.join(islandRoot,'offline-manifest.json'),'utf8'));
  const rewrite=buffer=>Buffer.from(buffer.toString('utf8').replaceAll(newVersion,oldVersion),'utf8');
  // The old manifest: same lists, hashes of the rewritten text files.
  const oldManifest=structuredClone(manifest);let rewritten=0;
  for(const p of Object.keys(manifest.files)){
    const file=p===''?'index.html':p;if(!TEXT.test(file))continue;
    const body=await readFile(path.join(islandRoot,file));if(!body.includes(newVersion))continue;
    const old=rewrite(body);oldManifest.files[p]=[sha(old),old.length];rewritten++;
  }
  let live='old';const held=new Set(),failed=new Set(),requests=[];
  const server=createServer(async(request,response)=>{
    try{
      const url=new URL(request.url,'http://localhost'),pathname=decodeURIComponent(url.pathname);
      if(!pathname.startsWith(prefix)){response.writeHead(404).end();return;}
      let file=path.resolve(islandRoot,pathname.slice(prefix.length)||'.');
      if(file!==islandRoot&&!file.startsWith(islandRoot+path.sep)){response.writeHead(404).end();return;}
      if((await stat(file)).isDirectory())file=path.join(file,'index.html');
      const name=path.relative(islandRoot,file).split(path.sep).join('/');requests.push({live,name,search:url.search});
      if(name==='offline-sw.js'){const v=url.searchParams.get('v');if(held.has(v))return;/* never answered */if(failed.has(v)){response.writeHead(500).end();return;}}
      let body=await readFile(file);
      if(live==='old'){
        if(name==='offline-manifest.json')body=Buffer.from(JSON.stringify(oldManifest));
        else if(TEXT.test(name)&&body.includes(newVersion))body=rewrite(body);
      }
      const headers={'content-type':TYPES[path.extname(file)]||'application/octet-stream','cache-control':'no-store'};
      if(path.extname(file).toLowerCase()==='.html')headers['content-security-policy']=csp;
      response.writeHead(200,headers);response.end(body);
    }catch{response.writeHead(404).end();}
  });
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  return {
    url:`http://127.0.0.1:${server.address().port}${prefix}`,csp,oldVersion,newVersion,rewritten,requests,
    get live(){return live;},deploy(){live='new';},rollback(){live='old';},
    holdWorker(version){held.add(version);},failWorker(version){failed.add(version);},releaseWorker(version){held.delete(version);failed.delete(version);},
    async close(){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
  };
}
