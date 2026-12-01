import {openBase, MemoryStorage, NOW} from './base-source.mjs';
import {verifiedProfile} from './base-profile.mjs';
import {BACKUP_KEY, createSaveIntegrity} from '../save-integrity.mjs';
import {WORLD, FORK, BOARD, BOARS} from '../island-profile.mjs';

const base = await openBase(process.argv[2]);
const {world, fork, select, alpineLeague, boars} = await verifiedProfile(base);
const {createInitialState, exportWorld} = base.persistence;
const [open, leaf, ghost, track, board, missions] = await Promise.all([
  base.from('kids-tonight.mjs'), base.from('minigames/alpine-league-store.mjs'),
  base.from('minigames/alpine-league-ghost.mjs'), base.from('minigames/alpine-records.mjs'),
  base.from('assets/progress-board-v1/src/store.mjs'), base.from('assets/city-missions-v1/runtime.mjs'),
]);
const sizes = [];
const add = (scenario, key, raw) => sizes.push({scenario, key, utf8Bytes: Buffer.byteLength(raw), valueCodeUnits: raw.length});
const layout = createInitialState(fork.data, NOW);
fork.registry.cityProgress.init(layout, fork.registry);
const seeded = base.createEngine(world.data, {storage: new MemoryStorage(), now: () => NOW, createCityMissions: missions.loadCityMissions()});
add('fresh_city', WORLD, seeded.exportJSON());
add('fresh_city_fork', FORK, exportWorld(layout));

const played = seeded.state;
played.avatar.name = 'שם דוגמה';
played.money = 5000;
played.completedMissions.push(...base.data.missions.slice(0, 4).map(m => m.id));
const placed = [];
const {startX, endX, z} = base.data.config.seedRoad;
for (const offset of [-1, 1]) {
  for (let x = startX; x <= endX; x++) {
    const result = seeded.place('house', x, z + offset);
    if (result.ok) placed.push(result.id);
  }
}
if (!placed.length) throw new Error('The sample city did not place buildings');
const progress = exportWorld(played);
add('sample_city_progress', WORLD, progress);

const storage = new MemoryStorage({[WORLD]: progress, [FORK]: exportWorld(layout)});
const cache = createSaveIntegrity({storage, select, exclusive: task => task(), now: () => NOW});
for (const game of ['soccer', 'tennis', 'streetSlam']) {
  for (let stage = 3; stage <= 10; stage++) open.recordOpenStars(storage, game, stage, (stage % 3) + 1);
}
add('24_open_stars', open.OPEN_STAGES_KEY, storage.getItem(open.OPEN_STAGES_KEY));

const league = alpineLeague.createLeague();
leaf.saveLeague(storage, league);
add('fresh_ski_league', leaf.LEAGUE_KEY, storage.getItem(leaf.LEAGUE_KEY));
const cfg = world.data.config.minigames.alpineRush.records;
const runs = track.loadRecords(storage, cfg);
for (const [idx, trackId] of ['ice-peak', 'frost-forest', 'storm-ridge'].entries()) {
  track.recordRun(storage, cfg, runs, {completed: true, trackId, runId: 'fixture-' + idx, elapsedMs: 55_000 + idx * 7_000, rank: idx + 1});
}
add('3_ski_records', cfg.storageKey, storage.getItem(cfg.storageKey));

const race = ghost.createGhostRecorder();
for (let i = 0; i <= 240; i++) {
  race.record({phase: i === 240 ? 'finished' : 'racing', timeMs: i * 250, player: {
    s: i * 6, x: Math.sin(i / 10) * 3, height: i % 20 === 0 ? 0.25 : 0,
  }});
}
ghost.saveGhost(storage, 1, race.encode(60_000));
add('one_60s_ski_ghost', ghost.GHOST_KEY, storage.getItem(ghost.GHOST_KEY));

const progressBoard = await board.createStore({storage, now: () => NOW});
for (let i = 1; i <= 30; i++) {
  await progressBoard.record({id: 'play-' + i, kind: 'game', source: 'island',
    activity: i % 2 ? 'soccer' : 'tennis', stars: 3, won: true, at: NOW + i * 85_000,
    metric: {key: 'fixture-' + i % 2, unit: 'points', value: i, label: 'משחק דוגמה'}});
}
add('30_board_events', BOARD, storage.getItem(BOARD));
storage.setItem(BOARS, JSON.stringify(boars.freshSave()));
add('fresh_boar_save', BOARS, storage.getItem(BOARS));

const bundle = await cache.exportText();
add('export_file_with_final_newline', '(file)', bundle + '\n');
for (let i = 1; i <= 3; i++) {
  await cache.migrate(snapshot => {
    const main = JSON.parse(snapshot[WORLD]);
    main.money += 1;
    return {[WORLD]: JSON.stringify(main)};
  });
  add(`journal_${i}_copies`, BACKUP_KEY, storage.getItem(BACKUP_KEY));
}
console.log(JSON.stringify({environment: process.version, placedHomes: placed.length, sizes}, null, 2));
