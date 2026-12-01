import {createIslandProfile} from '../island-profile.mjs';

export async function verifiedProfile(base) {
  const {from, data, createRegistry, persistence} = base;
  const [missions, alpineLeague, alpineRecords, alpineGhosts, boars, city] = await Promise.all([
    from('assets/city-missions-v1/logic.mjs'), from('minigames/alpine-league-core.mjs'),
    from('minigames/alpine-records.mjs'), from('minigames/alpine-league-ghost.mjs'),
    from('minigames/boar-island/chain.mjs'), from('assets/city-progression-v1/island-adapter.mjs'),
  ]);
  const registry = createRegistry(data);
  const forkData = {...data, config: structuredClone(data.config),
    buildings: structuredClone(data.buildings), featureFlags: {...data.featureFlags}};
  city.prepareCityProgressData(forkData);
  const forkRegistry = createRegistry(forkData);
  forkRegistry.cityProgress = forkData.cityProgress;
  const world = {data, registry, persistence, ...missions};
  const fork = {...world, data: forkData, registry: forkRegistry};
  return {select: createIslandProfile({world, fork, alpineLeague, alpineRecords, alpineGhosts, boars}),
    world, fork, alpineLeague, boars};
}
