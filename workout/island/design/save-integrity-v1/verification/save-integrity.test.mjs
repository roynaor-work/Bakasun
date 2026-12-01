import test from 'node:test';
import assert from 'node:assert/strict';
import {BACKUP_KEY, createSaveIntegrity, decodeSave, encodeSave} from '../save-integrity.mjs';
import {MemoryStorage, NOW} from '../tools/base-source.mjs';

const select = key => ['world', 'stars'].includes(key) ? {
  normalize(raw) {
    const n = JSON.parse(raw);
    if (!Number.isSafeInteger(n) || n < 0) throw new Error('invalid');
    return {value: n, raw: String(n)};
  },
  merge: (a, b) => a.value >= b.value ? a : b,
} : null;
const serial = () => {
  let tail = Promise.resolve();
  return task => {
    const result = tail.then(task);
    tail = result.catch(() => {});
    return result;
  };
};
const create = (storage, exclusive = serial()) => createSaveIntegrity({storage, select, exclusive, now: () => NOW});
const code = name => { return {name: 'SaveIntegrityError', code: name}; };

test('envelope preserves UTF-8 text and exact raw JSON, and rejects checksum, format or size errors', () => {
  const text = encodeSave({world: '{"name":"ילד","stars":3}\n'});
  assert.equal(decodeSave(text + '\n').world, '{"name":"ילד","stars":3}\n');
  const [prefix, checksum, body] = text.split('.');
  assert.throws(() => decodeSave([prefix, checksum === '00000000' ? 'ffffffff' : '00000000', body].join('.')), code('checksum'));
  assert.throws(() => decodeSave(text.replace('v1', 'v2')), code('unsupported-format'));
  assert.throws(() => decodeSave(text + '.'), code('invalid-envelope'));
  assert.throws(() => decodeSave('0'.repeat(3_000_001)), code('too-large'));
});

test('file import preserves larger progress and ignores unrelated local keys in export', async () => {
  const a = create(new MemoryStorage({world: '8', stars: '3', unrelated: 'private'}));
  const storage = new MemoryStorage({world: '12', stars: '2'});
  const target = create(storage);
  const file = await a.exportFile();
  assert.deepEqual({...decodeSave(await file.text())}, {world: '8', stars: '3'});
  assert.deepEqual(await target.importFile(file), {changed: ['stars'], conflicts: []});
  assert.deepEqual(await target.importFile(file), {changed: [], conflicts: []});
  assert.equal(storage.getItem('world'), '12');
  assert.equal(storage.getItem('stars'), '3');
  assert.equal((await target.backups()).length, 1);
});

test('every entry is validated before any writes and unsupported keys cannot be imported', async () => {
  const storage = new MemoryStorage({world: '2'});
  const saves = create(storage);
  await assert.rejects(saves.importText(encodeSave({world: '4', stars: '-2'})), /invalid/);
  await assert.rejects(saves.importText(encodeSave({world: '4', unknown: '1'})), code('unsupported-key'));
  assert.deepEqual(storage.attempts, []);
  assert.equal(storage.getItem('world'), '2');
});

test('migration journals the original bytes and retains the latest three, including same-version rewrites', async () => {
  const storage = new MemoryStorage({world: ' 0 '});
  const saves = create(storage);
  for (let i = 1; i <= 4; i++) {
    await saves.migrate(raw => {
      assert.equal(Object.isFrozen(raw), true);
      return {world: String(i)};
    });
    if (i === 1) assert.equal(decodeSave((await saves.backups())[0].save).world, ' 0 ');
  }
  assert.deepEqual((await saves.backups()).map(row => decodeSave(row.save).world), ['3', '2', '1']);
  const attempted = storage.attempts.length;
  await saves.migrate(raw => ({world: raw.world}));
  assert.equal(storage.attempts.length, attempted);
});

test('quota while creating a fourth backup leaves all three prior backups and live bytes intact', async () => {
  let full = false;
  const storage = new MemoryStorage({world: '1'}, key => full && key === BACKUP_KEY);
  const saves = create(storage);
  for (const n of [2, 3, 4]) await saves.migrate(() => ({world: String(n)}));
  const log = storage.getItem(BACKUP_KEY);
  full = true;
  await assert.rejects(saves.migrate(() => ({world: '5'})), code('quota'));
  assert.equal(storage.getItem(BACKUP_KEY), log);
  assert.equal(storage.getItem('world'), '4');
});

test('quota on second game key rolls back first key and retains pre-change file', async () => {
  const storage = new MemoryStorage({world: '1', stars: '1'}, (key, raw) => key === 'world' && raw === '4');
  const saves = create(storage);
  await assert.rejects(saves.importText(encodeSave({world: '4', stars: '2'})), code('quota'));
  assert.deepEqual({...decodeSave(await saves.exportText())}, {world: '1', stars: '1'});
  assert.equal((await saves.backups()).length, 1);
});

test('failed rollback retains journal for next startup and blocks import until recovery', async () => {
  let full = true;
  const storage = new MemoryStorage({world: '1', stars: '1'}, (key, raw) =>
    full && ((key === 'world' && raw === '4') || (key === 'stars' && raw === '1')));
  const saves = create(storage);
  await assert.rejects(saves.importText(encodeSave({world: '4', stars: '2'})), code('recovery-required'));
  assert.equal(storage.getItem('stars'), '2');
  await assert.rejects(saves.exportText(), code('recovery-required'));
  await assert.rejects(saves.migrate(() => ({world: '7'})), code('recovery-required'));
  full = false;
  assert.deepEqual(await create(storage).recover(), {recovered: true});
  assert.equal(storage.getItem('stars'), '1');
  assert.equal(storage.getItem('world'), '1');
});

test('restart recovery preserves a third-party write and the pre-change copy', async () => {
  const before = encodeSave({world: '1', stars: '1'});
  const pending = JSON.stringify({version: 1, copies: [{at: NOW, kind: 'migration', save: before}], pending: {world: '4', stars: '2'}});
  const storage = new MemoryStorage({world: '8', stars: '2', [BACKUP_KEY]: pending});
  const saves = create(storage);
  await assert.rejects(saves.recover(), code('recovery-conflict'));
  assert.equal(storage.getItem('world'), '8');
  assert.equal(storage.getItem('stars'), '2');
  assert.equal((await saves.backups())[0].save, before);
});

test('restart after an unfinalized write removes keys created by the interrupted transaction', async () => {
  const pending = JSON.stringify({version: 1, copies: [{at: NOW, kind: 'migration', save: encodeSave({world: '1'})}], pending: {world: '4', stars: '2'}});
  const storage = new MemoryStorage({world: '4', stars: '2', [BACKUP_KEY]: pending});
  assert.deepEqual(await create(storage).recover(), {recovered: true});
  assert.equal(storage.getItem('world'), '1');
  assert.equal(storage.getItem('stars'), null);
});

test('two cooperating clients merge against current bytes inside their shared lock', async () => {
  const storage = new MemoryStorage({world: '1', stars: '1'}), lock = serial();
  await Promise.all([create(storage, lock).importText(encodeSave({world: '9'})),
    create(storage, lock).importText(encodeSave({world: '2', stars: '3'}))]);
  assert.deepEqual({...decodeSave(await create(storage).exportText())}, {world: '9', stars: '3'});
});

test('a damaged or future journal blocks writes without discarding it', async () => {
  for (const invalid of ['{', '{"version":2}', '{"version":1,"pending":null,"copies":[{"at":1,"kind":"migration","save":"bad"}]}']) {
    const storage = new MemoryStorage({[BACKUP_KEY]: invalid, world: '6'});
    await assert.rejects(create(storage).migrate(() => ({world: '9'})), code('backup-invalid'));
    assert.equal(storage.getItem(BACKUP_KEY), invalid);
    assert.equal(storage.getItem('world'), '6');
  }
});
