/** Current full-field camera/config stack, synthetic teams/input and display slots. */
import {initialHoops,matchTeams} from '../../../minigames/hoops-franchise.mjs';
import {applySoccerFull} from '../../../minigames/soccer-full.mjs';
import {expandSoccerConfig} from '../../../minigames/soccer-squad.mjs';
import {applySoccerPitchV23,applySoccerControlV23} from '../../../minigames/soccer-v23.mjs';
import {applySoccerV249View} from '../../../minigames/soccer-r249.mjs';
import {applySoccerV250View} from '../../../minigames/soccer-r250.mjs';
import {applyReadablePlayersSoccer} from '../../../minigames/readable-players.mjs';
import {withSoccerV7Kits} from '../../../minigames/soccer-v7.mjs';

export const SEED=4242;
export const CAMERA_OPTIONS=Object.freeze({tau:.08,maxSpeed:30,lookSpeed:40,scalarSpeeds:{fov:45}});
export const HOOPS_CAMERA_OPTIONS=Object.freeze({...CAMERA_OPTIONS,gapThreshold:.04,gapMotionScale:.9});
export function hoopsSetup(config){
  const balance=config.minigames.streetSlam;
  return {balance,setup:matchTeams(balance,initialHoops(balance),{stage:1})};
}
export function soccerSetup(config){
  const balance=applyReadablePlayersSoccer(applySoccerV250View(applySoccerV249View(applySoccerControlV23(applySoccerPitchV23(expandSoccerConfig(applySoccerFull(config.minigames.soccer)))))));
  const rivals=balance.opponents.teams||balance.opponents;
  return withSoccerV7Kits({...balance,opponent:rivals[0]});
}
export function soccerInput(t){
  const turn=Math.floor(t/1.2)%4;
  return {moveX:turn===2?-.65:1,moveZ:[.2,.65,-.4,-.6][turn],sprintHeld:t%4<1.7,kickHeld:t%3.2<.4,passPressed:t%2.3<.08};
}
export function displaySchedule(hz,drop,{seconds=6,burstAt=2.5}={}){
  return Array.from({length:Math.round(seconds*hz)},(_,i)=>({slot:i+1,t:(i+1)/hz,presented:!(i>=Math.round(burstAt*hz)&&i<Math.round(burstAt*hz)+drop)}));
}
