import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
export const root=path.resolve(fileURLToPath(new URL('../../../../../',import.meta.url)));
const mime={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.json':'application/json','.png':'image/png','.webp':'image/webp','.glb':'model/gltf-binary','.css':'text/css'};
export async function startServer({nativeAA=true}={}){
 const server=createServer(async(req,res)=>{
  try{
   const u=new URL(req.url,'http://local'),file=path.resolve(root,'.'+decodeURIComponent(u.pathname));
   if(!file.startsWith(root+path.sep)||/\.(wasm|ogg|mp3|mp4)$/.test(file)){res.writeHead(403).end();return;}
   if(!(await stat(file)).isFile()){res.writeHead(404).end();return;}
   let data=await readFile(file);
   // TEST ONLY: keep the shipped procedural arena instead of requesting compressed venues.
   // All simulation, character, pose and camera code is the pinned source. Nothing is written back.
   if(u.pathname.endsWith('/minigames/hoops-view.mjs')){
    let source=data.toString(),needle='if(!models)models=await replaceArenaAssets(arena,dyn,court,arenaOptions);';
    if(source.split(needle).length!==2)throw Error('Pinned procedural-venue hook changed');
    source=source.replace(needle,`if(!models)models={ball:new THREE.Mesh(new THREE.SphereGeometry(court.ballR,20,12),new THREE.MeshStandardMaterial({color:0xc76623,roughness:.8})),venue:'existing procedural buildArena, test only',version:0,baked:[],dispose(){}};`);
    if(!nativeAA)source=source.replace('antialias:quality>=2,','antialias:false,');
    data=Buffer.from(source);
   }
   if(!nativeAA&&u.pathname.endsWith('/minigames/soccer-view.mjs'))data=Buffer.from(data.toString().replace('antialias:true,alpha:false','antialias:false,alpha:false'));
   res.writeHead(200,{'content-type':mime[path.extname(file)]||'application/octet-stream','cache-control':'no-store'});res.end(data);
  }catch(e){res.writeHead(500).end(String(e));}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 return {url:`http://127.0.0.1:${server.address().port}`,close:()=>new Promise(r=>server.close(r))};
}
