/** Lossy centimetre storage, exact integer metadata, delta columns + native gzip. No decoder dependency. */
export function encodeGames(games){
 const index={version:2,layout:'column-byte-plane-delta-i16le',games:[]},chunks=[];let offset=0;
 for(const game of games){
  const names=[...new Set(game.frames.flatMap(f=>[f.phase]))],states=[...new Set(game.frames.map(f=>f.ball.state??'free'))];
  const roster=game.frames[0].players.map(p=>p.id),width=16+roster.length*8,rows=new Int16Array(game.frames.length*width),last=new Int16Array(width),arcs=[];
  const q=v=>Math.round((v||0)*100);
  for(let n=0;n<game.frames.length;n++){
   const f=game.frames[n],b=f.ball,arc=b.flight;
   let arcId=-1;
   if(arc){const value=[arc.x,arc.z,arc.fromX,arc.fromZ,arc.height];const key=JSON.stringify(value);arcId=arcs.findIndex(a=>JSON.stringify(a)===key);if(arcId<0){arcId=arcs.length;arcs.push(value);}}
   const values=[names.indexOf(f.phase),f.attack,f.possession,f.players.findIndex(p=>p.id===f.controlled),f.players.findIndex(p=>p.id===b.owner),states.indexOf(b.state??'free'),arcId,...['x','y','z','vx','vy','vz'].map(k=>q(b[k])),f.dir[0],['throwIn','corner','goalKick','freeKick','penalty'].indexOf(f.restart?.type),f.players.find(p=>p.id===b.owner)?.hands?1:0];
   // Stable slots, including substitutions, keep full identity per sample.
   for(let j=0;j<roster.length;j++){const p=f.players[j];values.push(game.ids.indexOf(p.id),p.team,...['x','y','z','vx','vz','maxSpeed'].map(k=>q(['x','y','z'].includes(k)||p.id===f.controlled||p.id===b.owner?p[k]:0)));}
   for(let i=0;i<width;i++){if(!Number.isFinite(values[i])||Math.abs(values[i])>32767)throw Error('Recording range');rows[n*width+i]=values[i]-last[i];last[i]=values[i];}
  }
  index.games.push({sport:game.sport,pitch:game.pitch,seed:game.seed,stage:game.stage,hz:game.hz,count:game.frames.length,width,offset,names,states,ids:game.ids,roster,arcs,events:game.events,result:game.result,ticks:game.ticks});
  const bytes=new Uint8Array(rows.byteLength),count=game.frames.length;for(let i=0;i<width;i++)for(let n=0;n<count;n++){const v=rows[n*width+i];bytes[i*count*2+n]=v&255;bytes[i*count*2+count+n]=(v>>8)&255;}chunks.push(bytes);offset+=bytes.length;
 }
 const bytes=new Uint8Array(offset);let at=0;for(const chunk of chunks){bytes.set(chunk,at);at+=chunk.length;}return {index,bytes};
}
export function decodeGame(index,bytes,gameIndex){
 const g=index.games[gameIndex],view=new DataView(bytes.buffer,bytes.byteOffset+g.offset,g.count*g.width*2),last=new Int16Array(g.width),frames=[];
 for(let n=0;n<g.count;n++){
  for(let i=0;i<g.width;i++)last[i]+=index.layout==='column-byte-plane-delta-i16le'?view.getUint8(i*g.count*2+n)+view.getInt8(i*g.count*2+g.count+n)*256:view.getInt16((n*g.width+i)*2,true);
  const players=[];for(let j=16;j<g.width;j+=8)players.push({id:g.ids[last[j]],team:last[j+1],x:last[j+2]/100,y:last[j+3]/100,z:last[j+4]/100,vx:last[j+5]/100,vz:last[j+6]/100,maxSpeed:last[j+7]/100});
  const active=players[last[3]]||players[0],owner=players[last[4]]?.id??null;
  for(const p of players){p.hasBall=p.id===owner;p.hands=p.id===owner&&!!last[15];p.controlled=p.id===active.id;}
  const ball=Object.fromEntries(['x','y','z','vx','vy','vz'].map((k,i)=>[k,last[7+i]/100]));
  const a=g.arcs[last[6]];ball.flight=a?Object.fromEntries(['x','z','fromX','fromZ','height'].map((k,i)=>[k,a[i]])):null;
  Object.assign(ball,{owner,state:g.states[last[5]]});
  frames.push({sport:g.sport,pitch:g.pitch,time:(n+1)/g.hz,phase:g.names[last[0]],attack:last[1],possession:last[2],dir:[last[13],-last[13]],active,controlled:active.id,players,ball,goal:{x:last[1]*(g.sport==='hoops'?12.75:g.pitch.length/2),y:g.sport==='hoops'?3.05:1.15,z:0},restart:last[14]>=0?{type:['throwIn','corner','goalKick','freeKick','penalty'][last[14]]}:null,dead:g.sport==='hoops'?g.names[last[0]]!=='live':g.names[last[0]]!=='playing'});
 }
 return {...g,frames};
}
export function interpolateFrame(a,b,u){
 const lerp=(x,y)=>(x??0)+((y??0)-(x??0))*u,point=(p,q)=>({...p,x:lerp(p.x,q.x),y:lerp(p.y,q.y),z:lerp(p.z,q.z),vx:lerp(p.vx,q.vx),vy:lerp(p.vy,q.vy),vz:lerp(p.vz,q.vz)});
 const players=a.players.map(p=>point(p,b.players.find(q=>q.id===p.id)||p));
 return {...a,time:lerp(a.time,b.time),ball:point(a.ball,b.ball),players,active:players.find(p=>p.id===a.active.id)||players[0]};
}
export function frameAt(game,time){
 const n=Math.max(0,Math.min(game.frames.length-1,time*game.hz-1)),i=Math.floor(n);
 return interpolateFrame(game.frames[i],game.frames[Math.min(i+1,game.frames.length-1)],n-i);
}
