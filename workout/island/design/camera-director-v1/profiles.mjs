/** Explicit page-default profile: Node deliberately disables several URL switches. */
import {expandSoccerConfig} from '../../minigames/soccer-squad.mjs';
import {applySoccerFull} from '../../minigames/soccer-full.mjs';
import {applySoccerPitchV23,applySoccerControlV23} from '../../minigames/soccer-v23.mjs';
import {applySoccerV249View} from '../../minigames/soccer-r249.mjs';
import {applySoccerV250View} from '../../minigames/soccer-r250.mjs';
import {applyReadablePlayersSoccer} from '../../minigames/readable-players.mjs';
import {readHoopsPolish} from '../../minigames/hoops-polish-flags.mjs';
import {hoopsV250Flags,engineV250} from '../../minigames/hoops-v250.mjs';
import {engineStopClips} from '../../minigames/hoops-stop-clips.mjs';
export function soccerProfile(config){return applyReadablePlayersSoccer(applySoccerV250View(applySoccerV249View(applySoccerControlV23(applySoccerPitchV23(expandSoccerConfig(applySoccerFull(config,{formation:'4-4-2',v241:true})),'v23'),'v23'),{enabled:true,look:true}),{enabled:true,saveReplay:true}),{enabled:true});}
export const soccerEngineOptions={aiVersion:'v2',rulesVersion:'v1',feelVersion:'v2',switchVersion:'v23',airVersion:'v23',v241:true,v249:true,v250:true,league:true};
export function hoopsEngineOptions(){const params=new URLSearchParams(),p=readHoopsPolish(params);return {rimPhysics:p.physics,impactDetails:p.rim||p.net||p.audio,timeoutFeedback:true,v250:engineV250(hoopsV250Flags(params)),stopClips:engineStopClips(params)};}
