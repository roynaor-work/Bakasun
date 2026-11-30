"""Capture the unchanged Island with Playwright and an in-process file route."""
import argparse
import asyncio
import base64
import json
import mimetypes
import re
from pathlib import Path
from urllib.parse import unquote, urlsplit

from playwright.async_api import async_playwright

HERE = Path(__file__).resolve().parent
BASE = '6806a715a5507a62b6e07193e89c91b2519187be'
ORIGIN = 'http://island-audit.test'
ISLAND = '/workout/island/'
VIEW = {'width': 844, 'height': 390}
FLAGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
         '--js-flags=--jitless', '--mute-audio', '--disable-background-networking',
         '--host-resolver-rules=MAP * ~NOTFOUND', '--proxy-server=http://127.0.0.1:9',
         '--proxy-bypass-list=<-loopback>']
FILES = {'.mjs': 'text/javascript', '.js': 'text/javascript', '.glb': 'model/gltf-binary'}
GAMES = ['soccer', 'streetSlam', 'alpineRush', 'tennis', 'islandRacing', 'navalDuel', 'fireRescue', 'alienDefense', 'boarDefense', 'catchCriminal']
INIT = '''() => {
    const next = window.requestAnimationFrame.bind(window);
    const cancel = window.cancelAnimationFrame.bind(window);
    let id = 0;
    const queue = new Map();
    window.requestAnimationFrame = fn => {
        const key = ++id;
        const entry = {fn, native: 0};
        function tick(time) {
            if (window.__auditHold) { entry.native = next(tick); return; }
            queue.delete(key);
            fn(time);
        }
        queue.set(key, entry);
        entry.native = next(tick);
        return key;
    };
    window.cancelAnimationFrame = key => { const e = queue.get(key); if (e) cancel(e.native); queue.delete(key); };
    HTMLElement.prototype.requestFullscreen = undefined;
}'''
PREPARE = '''() => {
    const {engine, data} = window.__island;
    engine.skipTutorial();
    engine.tick = () => ({ok:true});
    data.featureFlags.events = false;
    engine.learningStatus = () => ({locked:false});
    engine.state.money = 100000;
    for (const type of ['soccer','tennis','fireStation','airbase','basketball']) {
        if (engine.state.buildings.some(b => b.typeId === type)) continue;
        let done = false;
        for (let z = 0; z < engine.state.world.size && !done; z++) {
            for (let x = 0; x < engine.state.world.size && !done; x++) done = engine.place(type, x, z).ok;
        }
        if (!done) throw Error('cannot place fixture ' + type);
    }
    if (!engine.state.buildings.some(b => b.typeId === 'harbor')) {
        engine.place('road', 0, 7);
        if (!engine.place('harbor', 0, 8).ok) throw Error('cannot place fixture harbor');
    }
}'''
SESSION = '''() => {
    const snap = window.__island?.games?.current?.session?.snapshot;
    if (!snap) return null;
    return Object.fromEntries(Object.entries(snap).filter(([k,v]) =>
      ['phase','ready','paused','renderer','renderMetrics','mode','renderMode','loaded','renderError','status'].includes(k) && typeof v !== 'function'));
}'''
FREEZE = '''async () => {
    const animations = document.getAnimations().filter(a => a.playState === 'running');
    window.__auditAnimations = animations;
    for (const animation of animations) animation.pause();
    await Promise.all(animations.map(a => a.ready.catch(() => {})));
    window.__auditHold = true;
}'''
THAW = '''() => {
    window.__auditHold = false;
    for (const a of window.__auditAnimations || []) a.play();
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter(s => s !== window.__auditSheet);
    for (const e of document.querySelectorAll('[data-audit-text],[data-audit-icon],[data-audit-before],[data-audit-after]')) {
        for (const k of ['text','icon','before','after']) e.removeAttribute('data-audit-' + k);
    }
}'''
MASK = '''css => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    window.__auditSheet = sheet;
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
}'''


async def file_route(route, root, blocked):
    url = urlsplit(route.request.url)
    if f'{url.scheme}://{url.netloc}' != ORIGIN:
        blocked.add('external ' + url.netloc)
        await route.abort()
        return
    path = (root / unquote(url.path).lstrip('/')).resolve()
    if not path.is_relative_to(root) or '.git' in path.relative_to(root).parts:
        await route.abort()
        return
    if path.is_dir():
        path /= 'index.html'
    if path.suffix.lower() == '.wasm':
        blocked.add('wasm ' + url.path)
        await route.abort()
        return
    if not path.is_file():
        blocked.add('missing ' + url.path)
        await route.fulfill(status=404, body='Missing local file')
        return
    mime = FILES.get(path.suffix) or mimetypes.guess_type(path)[0] or 'application/octet-stream'
    await route.fulfill(path=path, content_type=mime, headers={'Cache-Control':'no-store'})


async def capture_state(page, state, folder):
    folder.mkdir(parents=True, exist_ok=True)
    frames = [f for f in page.frames if f.url.startswith(ORIGIN)]
    metadata = {'state': state, 'session': await page.evaluate(SESSION), 'frames': []}
    try:
        for f in frames:
            await f.evaluate(FREEZE)
        for f in frames:
            data = await f.evaluate((HERE / 'dom.js').read_text())
            data['path'] = urlsplit(f.url).path
            element = None if f is page.main_frame else await f.frame_element()
            r = await element.bounding_box() if element else None
            data['offset'] = [r['x'], r['y']] if r else [0, 0]
            metadata['frames'].append(data)
        if any(f['viewport'] != [844, 390] or f['wasm'] != 'undefined' for f in metadata['frames'][:1]):
            raise RuntimeError('unexpected viewport or exposed WebAssembly')
        await page.screenshot(path=folder / f'{state}.png', timeout=30000)
        for f in frames:
            await f.evaluate(MASK, (HERE / 'mask.css').read_text())
        await page.screenshot(path=folder / f'{state}.masked.png', timeout=30000)
        (folder / f'{state}.json').write_text(json.dumps(metadata, ensure_ascii=False, indent=1) + '\n')
        print(f'  {folder.name}/{state}', flush=True)
    finally:
        for f in reversed(frames):
            if not f.is_detached():
                await f.evaluate(THAW)


async def visible_click(page, selector, delay=0):
    target = page.locator(selector).first
    if await target.is_visible() and await target.is_enabled():
        await target.tap(timeout=5000)
        if delay:
            await asyncio.sleep(delay)
        return True
    return False


async def open_game(page, game, folder):
    await page.evaluate('window.__island.games.menu()')
    await page.locator(f'[data-action=game-enter][data-game-id={game}]').tap()
    if game == 'boarDefense':
        if await page.locator('[data-action=game-understood]').is_visible():
            await capture_state(page, 'instructions', folder)
            await page.locator('[data-action=game-understood]').tap()
        await page.wait_for_function('() => window.__island.games.current?.session?.snapshot?.ready')
        frame = next(f for f in page.frames if '/boar-island/index.html' in f.url)
        await page.wait_for_function('() => document.querySelector(".game-screen")?.dataset.starting === "false"')
        await capture_state(page, 'opening', folder)
        await frame.locator('#garage').tap()
        await capture_state(page, 'garage', folder)
        await frame.locator('#shop-back').tap()
        await frame.locator('#start').tap()
        await frame.wait_for_function('() => window.__boarIsland?.snapshot?.mode === "battle"')
        return
    await capture_state(page, 'home', folder)
    await page.locator('[data-action=game-play]').tap()
    await capture_state(page, 'stages', folder)
    stage = '[data-action=hoops-play-next],[data-action=soccer-play-next],[data-action=stage-play]:enabled'
    if not await visible_click(page, stage):
        await page.evaluate('id => window.__island.games.start(id, undefined, 1)', game)
    if await page.locator('[data-action=game-understood]').is_visible():
        await capture_state(page, 'instructions', folder)
        await page.locator('[data-action=game-understood]').tap()
    await page.wait_for_function('() => document.querySelector(".game-screen")?.dataset.starting === "false"')
    if game == 'alpineRush':
        ready = page.locator('[data-action=alpine-start]')
        await page.wait_for_function('() => document.querySelector("[data-action=alpine-start]")?.disabled === false')
        await capture_state(page, 'opening', folder)
        await ready.tap()
        await page.wait_for_function('() => window.__island.games.current?.session?.snapshot?.phase === "racing"')
    elif game == 'catchCriminal':
        await page.wait_for_function('() => window.__island.games.current?.session?.snapshot?.mode === "chase"')
    else:
        for selector in ['[data-action=tennis-start]', '[data-action=racing-start]', '[data-action=soccer-start]', '[data-action=hoops-start]']:
            await visible_click(page, selector)
        await asyncio.sleep(.6)


async def cast(page, folder, during, seconds=3.2):
    session = await page.context.new_cdp_session(page)
    images = []
    writes = set()

    async def record(event):
        await session.send('Page.screencastFrameAck', {'sessionId': event['sessionId']})
        stamp = event['metadata'].get('timestamp')
        if stamp is not None:
            images.append((stamp, event['data']))

    def enqueue(event):
        task = asyncio.create_task(record(event))
        writes.add(task)
        task.add_done_callback(writes.discard)

    session.on('Page.screencastFrame', enqueue)
    await session.send('Page.startScreencast', {'format': 'jpeg', 'quality': 92, 'maxWidth': 844, 'maxHeight': 390, 'everyNthFrame': 1})
    try:
        await asyncio.gather(asyncio.sleep(seconds), during())
    finally:
        await session.send('Page.stopScreencast')
        await asyncio.gather(*writes)
        await session.detach()
    output = folder / 'motion'
    output.mkdir(exist_ok=True)
    stamps = []
    for index, (stamp, data) in enumerate(sorted(images)):
        (output / f'{index:03}.jpg').write_bytes(base64.b64decode(data))
        stamps.append(stamp)
    (output / 'timestamps.json').write_text(json.dumps(stamps) + '\n')
    print(f'  {folder.name}/motion {len(stamps)} frames', flush=True)


async def exercise(page, game, folder):
    control = {'soccer':'[data-game-control=shoot], [data-action=control-shoot], #shoot',
               'streetSlam':'[data-hoops-control=shoot]', 'alpineRush':'[data-action=alpine-boost]',
               'tennis':'[data-game-control=swing], [data-game-control=hit], #shoot',
               'islandRacing':'[data-game-control=nitro]',
               'navalDuel':'[data-game-control=fire], [data-action=control-fire], #shoot',
               'fireRescue':'[data-game-control=charge], [data-game-control=spray], #shoot',
               'alienDefense':'#vulcan',
               'catchCriminal':'[data-catch-control=throw], [data-game-control=throw], .catch-fire'}.get(game)
    if game == 'boarDefense':
        await page.mouse.move(422, 188)
        await page.mouse.down()
        try:
            await asyncio.sleep(2.5)
        finally:
            await page.mouse.up()
        return
    if control:
        node = page.locator(control).filter(visible=True).first
        if await node.count() and await node.is_enabled():
            r = await node.bounding_box()
            await page.mouse.move(r['x'] + r['width']/2, r['y'] + r['height']/2)
            await page.mouse.down()
            try:
                if game == 'streetSlam':
                    await asyncio.sleep(.3)
                    await capture_state(page, 'meter', folder)
                else:
                    await asyncio.sleep(2.5 if game == 'alienDefense' else .6)
            finally:
                await page.mouse.up()
            for _ in range(2):
                await page.mouse.click(r['x'] + r['width']/2, r['y'] + r['height']/2)
                await asyncio.sleep(.25)
            return
    await page.keyboard.press('Space')


async def run_game(browser, args, game):
    folder = args.output / game
    folder.mkdir(parents=True, exist_ok=True)
    context = await browser.new_context(viewport=VIEW, has_touch=True, is_mobile=True,
                                        device_scale_factor=1, service_workers='block', locale='he-IL',
                                        timezone_id='Asia/Jerusalem')
    context.set_default_timeout(25000)
    blocked, faults, csp, logs = set(), [], [], []
    await context.add_init_script(INIT)
    async def intercept(route):
        await file_route(route, args.repo, blocked)
    async def websocket(route):
        blocked.add('websocket ' + urlsplit(route.url).netloc)
        await route.close()
    await context.route('**/*', intercept)
    await context.route_web_socket('**/*', websocket)
    page = await context.new_page()
    page.on('pageerror', lambda e: faults.append(str(e)))
    page.on('console', lambda m: logs.append(m.text[:360]) if m.type in ['error','warning'] else None)
    await context.expose_binding('__auditCsp', lambda source, event: csp.append(event))
    await context.add_init_script('addEventListener("securitypolicyviolation", e => void window.__auditCsp({directive:e.effectiveDirective, blocked:e.blockedURI}))')
    try:
        await page.goto(ORIGIN + ISLAND + '?dev=1', wait_until='load')
        await page.wait_for_function('() => window.__island?.view?.metrics()?.avatarLoaded')
        await page.locator('[data-action=avatar-start]').tap()
        await page.evaluate(PREPARE)
        if game == 'library':
            await page.evaluate('window.__island.games.menu()')
            await page.locator('.adventure-emblem img').evaluate_all('imgs => Promise.allSettled(imgs.map(i => i.decode()))')
            await capture_state(page, 'library', folder)
            registry = await page.locator('[data-action=game-enter]').evaluate_all('nodes => nodes.map(n => n.dataset.gameId)')
            if set(registry) != set(GAMES):
                raise RuntimeError(f'game list changed: {registry}')
        else:
            await open_game(page, game, folder)
            await capture_state(page, 'play', folder)
            await cast(page, folder, lambda: exercise(page, game, folder))
            if await visible_click(page, '[data-action=game-pause]'):
                await capture_state(page, 'pause', folder)
    except Exception as exc:
        faults.append(f'{type(exc).__name__}: {exc}')
        print(f'  {game}: {faults[-1]}', flush=True)
    finally:
        await context.close()
        (folder / 'run.json').write_text(json.dumps({'browser':browser.version, 'flags':FLAGS,
            'blocked':sorted(blocked), 'faults':faults, 'csp':csp,'warnings':list(dict.fromkeys(logs))}, ensure_ascii=False, indent=1) + '\n')


async def main(args):
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(executable_path=args.chromium, headless=True, args=FLAGS)
        try:
            for game in args.games:
                print(game, flush=True)
                await run_game(browser, args, game)
        finally:
            await browser.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--repo', required=True, type=lambda p: Path(p).resolve())
    parser.add_argument('--output', required=True, type=lambda p: Path(p).resolve())
    parser.add_argument('--chromium', default='/usr/bin/chromium')
    parser.add_argument('games', nargs='*', default=['library', *GAMES])
    asyncio.run(main(parser.parse_args()))
