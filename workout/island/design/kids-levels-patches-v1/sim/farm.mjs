/** Import the headless model from an applied clean copy, never from the working source tree. */
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=process.env.PATCHED_REPO||process.env.KIDS_PATCHED_ROOT;
if(!root)throw Error('Set PATCHED_REPO to the clean copy produced by apply.sh');
const farm=await import(pathToFileURL(resolve(root,'workout/island/tools/boar-headless.mjs')));
export const createFarmModel=farm.createFarmModel;
export const farmGear=farm.farmGear;
export const play=farm.playFarm;

export const createFarmFirePress=farm.createFarmFirePress;
export const FIRE_PRESS_MODEL=farm.FIRE_PRESS_MODEL;
