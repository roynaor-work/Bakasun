import {startTennis} from '../minigames/tennis-session.mjs?v=island-v2-20261107-35';
import {tennisResult} from '../minigames/tennis-result.mjs?v=island-v2-20261107-35';
export function install(registry,data){const balance=data.config.minigames.tennis;registry.registerMinigame({...data.extensions.tennis,start:ctx=>startTennis({...ctx,balance}),onResult:(raw,ctx)=>tennisResult(raw,ctx,balance)});}
