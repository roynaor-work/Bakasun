/** Read-only adapters. Supply the actual rendered ball position after handoff/IK when available. */
export function hoopsFrame(s,{previous=null,dt=1/60,ball=s.ball,court={rimX:12.75},events=[]}={}){
 const active=s.players.find(p=>p.id===s.controlled)||s.players.find(p=>p.hasBall)||s.players[0];
 const attack=s.dir[s.possession]||1,b={...ball};
 for(const [v,k] of [['vx','x'],['vy','y'],['vz','z']])if(!Number.isFinite(b[v]))b[v]=previous&&dt>0?(b[k]-previous.ball[k])/dt:0;
 const score=events.find(e=>e.type==='score');
 return {sport:'hoops',time:s.tick/60,phase:s.phase,dead:s.phase!=='live',ball:b,active,players:s.players,controlled:active.id,attack,goal:{x:attack*court.rimX,y:3.05,z:0},score:score?{id:`hoops:${score.seq??s.tick}`,kind:'score',playerId:score.playerId}:null};
}
export function soccerFrame(s,{ball=s.ball,pitch={length:105},events=[]}={}){
 const active=s.players[s.controlled]||s.players[0],score=events.find(e=>e.type==='goal');
 return {sport:'soccer',time:s.elapsed,phase:s.phase,dead:s.phase!=='playing',ball:{...ball},active,players:s.players,controlled:active.id,attack:s.attackDir,goal:{x:s.attackDir*pitch.length/2,y:1.15,z:0},score:score?{id:`soccer:${score.id??s.eventId}`,kind:'goal',playerId:score.player}:null};
}
