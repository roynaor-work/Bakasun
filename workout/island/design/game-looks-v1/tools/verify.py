"""Exercise the review page offline, with Chromium serving files over loopback.

Pass --record to refresh the nine rendered frames and the browser result.
"""
import argparse
from functools import partial
from hashlib import sha256
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from io import BytesIO
import json
from pathlib import Path
from threading import Thread

from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SIZE = (844, 390)


class LocalHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def watch(context, origin):
    events = {'external': [], 'errors': [], 'failed': [], 'wasm': []}

    def route_request(route):
        url = route.request.url
        if not url.startswith(origin + '/'):
            events['external'].append(url)
            route.abort()
        elif url.split('?', 1)[0].endswith('.wasm'):
            events['wasm'].append(url)
            route.abort()
        else:
            route.continue_()

    context.route('**/*', route_request)
    context.add_init_script("Reflect.deleteProperty(globalThis, 'WebAssembly')")
    page = context.new_page()
    page.on('pageerror', lambda error: events['errors'].append(str(error)))
    page.on('console', lambda msg: events['errors'].append(msg.text) if msg.type == 'error' else None)
    page.on('requestfailed', lambda request: events['failed'].append(request.url))
    return page, events


def ready(page):
    page.locator('#scene img').first.wait_for(state='attached')
    page.evaluate("""async () => {
      const scene = document.querySelector('#scene');
      const tiled = getComputedStyle(scene.querySelector('.texture')).backgroundImage;
      if (!tiled.startsWith('url(')) throw Error('missing texture');
      const urls = [...document.querySelectorAll('.swatch')].map(node => getComputedStyle(node).backgroundImage);
      const tiles = [tiled, ...urls].map(value => {
        const image = new Image();
        image.src = value.slice(5, -2);
        return image;
      });
      await Promise.all([...scene.querySelectorAll('img'), ...tiles].map(image => image.decode()));
      if ('WebAssembly' in globalThis) throw Error('WebAssembly still exposed');
    }""")


def screenshot(page, stage):
    box = stage.bounding_box()
    clip = {key: round(value) for key,value in box.items()}
    return Image.open(BytesIO(page.screenshot(clip=clip))).convert('RGB')


def interior(image):
    # The preview frame has rounded corners. The middle has the original pixels.
    return image.crop((15,15,829,375))


def check_scenes(browser, origin, record):
    results = []
    viewport = {'width': 888, 'height': 860}
    with browser.new_context(viewport=viewport, device_scale_factor=1, service_workers='block') as context:
        page, events = watch(context, origin)
        page.goto(origin + '/preview.html')
        ready(page)
        game_links = page.locator('#games a')
        assert game_links.count() == 3
        for game_index in range(game_links.count()):
            game_link = game_links.nth(game_index)
            game = game_link.get_attribute('href')[1:]
            game_link.click()
            stage = page.locator('#scene')
            page.wait_for_function("game => document.querySelector('#scene').dataset.game === game", arg=game)
            looks = page.locator('#directions a')
            assert looks.count() == 3
            evidence = ROOT/'verification'/game
            original = Image.open(evidence/'baseline.png').convert('RGB')
            assert original.size == SIZE
            compare = page.locator('#compare')
            rendered = set()
            for look_index in range(looks.count()):
                look = looks.nth(look_index)
                destination = look.get_attribute('href')
                name = destination.rsplit('/',1)[1]
                look.focus()
                page.keyboard.press('Enter')
                page.wait_for_function("""hash => document.querySelector('#directions [aria-current]').getAttribute('href') === hash""", arg=destination)
                ready(page)
                assert page.locator('#directions a:focus').get_attribute('href') == destination
                image = screenshot(page,stage)
                assert image.size == SIZE
                assert ImageChops.difference(interior(image), interior(original)).getbbox()
                compare.focus()
                page.keyboard.press('Space')
                assert compare.get_attribute('aria-pressed') == 'true'
                assert not ImageChops.difference(interior(screenshot(page,stage)), interior(original)).getbbox()
                page.keyboard.press('Space')
                assert compare.get_attribute('aria-pressed') == 'false'
                assert not ImageChops.difference(interior(image), interior(screenshot(page,stage))).getbbox()
                for label in ('background','texture','effects'):
                    assert page.locator(f'#{label}').get_attribute('href') == f'assets/{game}/{name}/{label}.svg'
                filename = f'{name}.png'
                if record:
                    image.save(evidence/filename, optimize=True)
                    digest = sha256((evidence/filename).read_bytes()).hexdigest()
                rendered.add(sha256(image.tobytes()).hexdigest())
                results.append({'game': game, 'direction': name, 'dimensions': list(image.size),
                                'originalComparison': 'pixel-identical interior', 'keyboard': True,
                                **({'file': f'{game}/{filename}', 'sha256': digest} if record else {})})
            assert len(rendered) == 3
        assert not any(events.values()), events
    return results, events


def check_layout(browser, origin):
    results = []
    for width, height in [(844,390), (390,844)]:
        viewport = {'width': width, 'height': height}
        with browser.new_context(viewport=viewport, has_touch=True, service_workers='block') as context:
            page, events = watch(context, origin)
            page.goto(origin + '/preview.html#boar-island/reed-mist')
            ready(page)
            assert page.locator('#direction-title').text_content() == 'ערפל קנים'
            assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
            box = page.locator('#scene').bounding_box()
            assert 0 <= box['x'] < width and box['x'] + box['width'] <= width
            assert abs(box['height'] - box['width'] * SIZE[1] / SIZE[0]) < 1
            page.get_by_text('נכסי הכיוון והתיעוד').click()
            assert page.locator('#baseline').is_visible()
            assert not any(events.values()), events
            results.append({'viewport': viewport, 'sceneWidth': box['width'], 'sceneHeight': box['height'],
                            'directLink': True, 'horizontalOverflow': False})
    return results


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--chromium', default='/usr/bin/chromium')
    parser.add_argument('--record', action='store_true')
    args = parser.parse_args()
    handler = partial(LocalHandler, directory=ROOT)
    with ThreadingHTTPServer(('127.0.0.1',0), handler) as server, sync_playwright() as playwright:
        Thread(target=server.serve_forever, daemon=True).start()
        origin = f'http://127.0.0.1:{server.server_port}'
        with playwright.chromium.launch(executable_path=args.chromium,
                args=['--no-sandbox','--disable-background-networking','--mute-audio']) as browser:
            scenes, events = check_scenes(browser, origin, args.record)
            layout = check_layout(browser, origin)
            result = {'chromium': browser.version, 'transport': 'loopback only', 'webAssemblyApi': 'disabled',
                      'scenes': scenes, 'layout': layout, 'browserEvents': events}
    if args.record:
        (ROOT/'verification'/'browser.json').write_text(json.dumps(result, indent=2) + '\n', encoding='utf-8')
    print(f"{len(scenes)} scenes and {len(layout)} viewport checks passed in Chromium {result['chromium']}.")


if __name__ == '__main__':
    main()
