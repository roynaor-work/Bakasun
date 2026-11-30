import {writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {openBrowser} from './browser.mjs';

const root = fileURLToPath(new URL('../../../../../', import.meta.url));
const browser = await openBrowser({root});
let result;
try {
  const worker = await browser.newWorker();
  try {
    const rows = [];
    for (const stage of [20, 40]) for (const seed of [1, 2, 3]) {
      const setup = await worker.prepare({game: 'boarDefense', stage, seed});
      const witness = await worker.evaluate(level => {
        const frame = document.querySelector('.boar-game-frame').contentWindow;
        const game = frame.__boar;
        game.hold(true);
        game.start(level);
        game.bot(true, {error: 0, reaction: 0, abilities: true});
        try {
          while (game.clock().mode === 'battle' && game.clock().t < 210) game.step(120, 1 / 60);
        } finally {
          game.bot(false);
        }
        return {result: frame.__boarIsland.snapshot, stats: game.state};
      }, stage);
      rows.push({stage, seed, setup, ...witness});
    }
    result = {rows, audit: await worker.audit()};
  } finally {
    await worker.close();
  }
} finally {
  await browser.close();
}

const text = `${JSON.stringify(result)}\n`;
if (process.argv[2]) await writeFile(process.argv[2], text, {flag: 'wx'});
else process.stdout.write(text);
