import {DATA_VERSION,dataURL} from '../release.mjs?v=island-v2-20261107-43';
import { configureBuilding } from './registry.mjs?v=island-v2-20261107-43';
import { polishValue } from '../minigames/polish-flag.mjs?v=island-v2-20261107-43';
import { applyKidsLevel } from '../minigames/kids-level.mjs?v=island-v2-20261107-43';

const FILES = ['config', 'city', 'buildings', 'categories', 'metrics', 'avatar', 'team', 'players', 'world', 'tutorial', 'featureFlags', 'sports', 'missions'];

/** Configure a freshly decoded settings file before the session and result validator share it. */
export function applyHoopsBalance(config, search) {
  if (polishValue('balanceHoops', search) === '1') {
    config.minigames.streetSlam.rules.profiles.quick.quarterSeconds = 45;
  }
  return config;
}

/** Reads only local, bundled content. No CDN, analytics, account, or remote request. */
export async function loadData(base = new URL('../', import.meta.url), fetcher = globalThis.fetch, {parallel=false}={}) {
  const root = new URL(base, import.meta.url);
  const read = async path => {
    const response = await fetcher(dataURL(path, root));
    if (!response.ok) throw new Error('reason.data');
    return response.json();
  };
  const values = await Promise.all(FILES.map(name => read(`data/${name}.json`)));
  const data = Object.fromEntries(FILES.map((name, index) => [name, values[index]]));
  applyHoopsBalance(data.config);
  // Kids level (28/11/2026): the measured difficulty changes for ages 7 to 12; ?kidsLevel=0 keeps the file's values.
  // In the app only (an address exists): headless engine tests keep reading the file as written.
  if (typeof globalThis.location === 'object') applyKidsLevel(data.config);
  const [episodeManifest, extensionManifest] = await Promise.all([read('episodes/index.json'), read('data/extensions.json')]);
  data.extensions = extensionManifest.records || {};
  data.episodes = await Promise.all(episodeManifest.episodes.map(path => read(`episodes/${path}`)));
  const installer = async path => {
    const moduleUrl = new URL(path, root);
    if (moduleUrl.origin !== root.origin || !moduleUrl.pathname.startsWith(root.pathname)) throw new Error('reason.invalid');
    moduleUrl.searchParams.set('v',DATA_VERSION);
    const module = await import(moduleUrl.href);
    return module.install || module.default;
  };
  // The fast games menu can download extensions concurrently. The registry
  // always receives installers in manifest order, including on a cold start.
  data.extensionInstallers = [];
  if (parallel) data.extensionInstallers = await Promise.all(extensionManifest.modules.map(installer));
  else for (const path of extensionManifest.modules) data.extensionInstallers.push(await installer(path));
  data.buildings = data.buildings.map(row => configureBuilding(row, data.config));
  data.metrics = data.metrics.map(row => ({ ...row, ...data.config.metrics[row.id] }));
  data.players = data.players.map(row => ({ ...data.config.playerDefaults, ...row }));
  data.tutorial.steps = data.tutorial.steps.map(step => ({ ...step, reward: data.config.tutorialRewards[step.id] || {}, target: data.config.tutorialPlacements[step.id] }));
  data.missions = data.missions.map(row => ({ ...row, reward: data.config.missionReward }));
  return data;
}
