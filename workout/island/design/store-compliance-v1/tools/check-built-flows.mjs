/** Exercise store-specific decisions with simulated platform APIs. No audio or network I/O. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

const root = process.argv[2];
assert.ok(root, 'Pass the generated store/www directory');
const load = relative => import(pathToFileURL(path.resolve(root, relative)).href);
const spoken = [];
const localVoice = {lang: 'he-IL', localService: true};
const remoteVoice = {lang: 'he-IL', localService: false};
const synthesis = voices => ({
  getVoices: () => voices,
  cancel() {},
  speak: utterance => spoken.push(utterance)
});

globalThis.location = {search: '?privacy=v246', protocol: 'https:'};
globalThis.caches = {};
Object.defineProperty(globalThis.navigator, 'serviceWorker', {value: {}});

const app = fs.readFileSync(path.join(root, 'app.mjs'), 'utf8');
const rescue = fs.readFileSync(path.join(root, 'boot-rescue.js'), 'utf8');
assert.match(app, /new URL\('\.\/release\.json\?check='\+Date\.now\(\),import\.meta\.url\)/);
assert.match(rescue, /new URL\('release\.json\?check='\+Date\.now\(\),root\)/);

const {offlineSupported, registerOfflineWorker} = await load('ui/offline.mjs');
assert.equal(offlineSupported(), false);
assert.equal(registerOfflineWorker(), null);

const {localHebrewVoices} = await load('kid-ux.mjs');
assert.deepEqual(localHebrewVoices(synthesis([remoteVoice, localVoice])), [localVoice]);
assert.deepEqual(localHebrewVoices(synthesis([remoteVoice])), []);

const {createLearningVoice} = await load('learning/voice.mjs');
const play = voices => createLearningVoice({synthesis: synthesis(voices), Utterance: class {}}).speak('sample');
assert.equal(play([remoteVoice]), false);
assert.equal(play([remoteVoice, localVoice]), true);
assert.deepEqual(spoken.map(utterance => utterance.voice), [localVoice]);

console.log('PASS rewritten artifact: worker disabled; boot and update reads relative; remote voice rejected by two default entry points.');
