"""Check the offline preview and write screenshots and measurements."""
import hashlib
import io
import json
import mimetypes
import os
from pathlib import Path
import shutil
from urllib.parse import urlsplit

from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
EVIDENCE = ROOT / 'verification'
STAGES = json.loads((ROOT / 'stages.js').read_text(encoding='utf-8')
                    .removeprefix('const cityStages = ').strip().removesuffix(';'))
SIZE = (1440, 840)


def check_art():
    assert [stage['minStars'] for stage in STAGES] == [0, 3, 6, 12, 18]
    assert len({stage['id'] for stage in STAGES}) == 5
    measured = {}
    for stage in STAGES:
        key = stage['id']
        bounds = stage['landmark']
        x, y, w, h = (bounds[name] for name in ('x', 'y', 'width', 'height'))
        assert 0 <= x < x + w <= SIZE[0] and 0 <= y < y + h <= SIZE[1], bounds
        for kind, fmt, size, mode in [
            ('backdrop.webp', 'WEBP', SIZE, 'RGB'),
            ('island.webp', 'WEBP', SIZE, 'RGBA'),
            ('landmark.webp', 'WEBP', (w, h), 'RGBA'),
            ('sign.png', 'PNG', (192, 128), 'RGBA'),
        ]:
            path = ROOT / 'assets' / f'{key}-{kind}'
            data = path.read_bytes()
            with Image.open(io.BytesIO(data)) as image:
                image.load()
                assert (image.format, image.size, image.mode) == (fmt, size, mode), path
                if mode == 'RGBA':
                    alpha = image.getchannel('A')
                    assert alpha.getextrema() == (0, 255), path
            measured[path.name] = {'bytes': len(data), 'width': size[0], 'height': size[1],
                                   'sha256': hashlib.sha256(data).hexdigest()}
    assert set(measured) == {p.name for p in (ROOT / 'assets').iterdir() if p.is_file()}
    return measured


def save(page, name, selector=None):
    data = page.locator(selector).screenshot() if selector else page.screenshot()
    output = EVIDENCE / f'{name}.webp'
    with Image.open(io.BytesIO(data)) as image:
        image.save(output, quality=87, method=6)
    return output.name


def wait_for_scene(page, stage):
    page.locator(f'.canvas[aria-busy="false"] .scene[data-stage="{stage["id"]}"]').wait_for()
    assert page.locator('#stage-name').inner_text() == stage['name']
    assert page.locator('nav button[aria-pressed="true"]').inner_text() == stage['name']
    label = 'שלב פתיחה' if stage['minStars'] == 0 else f'מ־{stage["minStars"]} כוכבים'
    assert page.locator('#stage-stars').inner_text() == label
    assert page.evaluate('document.documentElement.scrollWidth === innerWidth')
    expected = [list(SIZE), list(SIZE), [stage['landmark']['width'], stage['landmark']['height']]]
    assert page.locator('.scene img').evaluate_all(
        '(items) => items.map(img => [img.naturalWidth, img.naturalHeight])') == expected
    assert page.locator('.landmark img').is_visible()
    assert page.locator('.landmark img').evaluate('img => getComputedStyle(img).clipPath') == 'none'
    assert page.locator('.error').is_hidden()


def inspect_timeline(page):
    # Pause real Web Animations after user interaction and position them at
    # deterministic timestamps for the screenshots and phase assertions.
    page.evaluate("""() => {
        const original = Element.prototype.animate;
        Element.prototype.animate = function (...args) {
            const animation = original.apply(this, args);
            animation.pause();
            return animation;
        };
        window.restoreAnimation = () => { Element.prototype.animate = original; };
    }""")
    page.get_by_role('button', name='הצגת מעבר').click()
    page.wait_for_function('document.getAnimations().length === 1')
    pulse = page.evaluate("""() => {
        const [animation] = document.getAnimations();
        animation.currentTime = 100;
        return {
            duration: animation.effect.getTiming().duration,
            opacity: +getComputedStyle(animation.effect.target).opacity,
            lotLeftPercent: parseFloat(animation.effect.target.parentElement.style.left)
        };
    }""")
    assert pulse['duration'] == 220 and .30 <= pulse['opacity'] <= .42, pulse
    expected_left = 100 * STAGES[-1]['landmark']['x'] / SIZE[0]
    assert abs(pulse['lotLeftPercent'] - expected_left) < .01, pulse
    assert page.locator('.scene').get_attribute('data-stage') == 'large-city'
    start = save(page, '06-transition-glow', '.canvas')
    page.evaluate('document.getAnimations()[0].finish()')
    page.wait_for_function('document.getAnimations().length === 3')
    build = page.evaluate("""() => {
        const animations = document.getAnimations();
        for (const animation of animations) animation.currentTime = 240;
        const landmark = document.querySelector('.landmark img');
        return {
            clip: getComputedStyle(landmark).clipPath,
            durations: animations.map(a => a.effect.getTiming().duration).sort((a,b) => a-b)
        };
    }""")
    assert build['durations'] == [260, 730, 780], build
    assert build['clip'].startswith('inset(') and build['clip'] != 'inset(0px)', build
    assert page.locator('.scene').get_attribute('data-stage') == 'metropolis'
    middle = save(page, '07-transition-build', '.canvas')
    page.evaluate('document.getAnimations().forEach(animation => animation.finish())')
    wait_for_scene(page, STAGES[-1])
    assert page.evaluate('document.getAnimations().length') == 0

    # The opening stage constructs the library from a scene with an empty lot.
    page.get_by_role('button', name=STAGES[0]['name'], exact=True).click()
    wait_for_scene(page, STAGES[0])
    page.get_by_role('button', name='הצגת מעבר').click()
    page.wait_for_function('document.getAnimations().length === 1')
    assert page.locator('.landmark img').is_hidden()
    # A second interaction during the pulse cancels it and restores a stable frame.
    page.get_by_role('button', name=STAGES[1]['name'], exact=True).click()
    wait_for_scene(page, STAGES[1])
    assert page.evaluate('document.getAnimations().length') == 0
    page.evaluate('window.restoreAnimation()')
    page.get_by_role('button', name='הצגת מעבר').click()
    page.locator('.scene[data-stage="village"]').wait_for()
    wait_for_scene(page, STAGES[1])
    return {'pulse': pulse, 'build': build, 'screenshots': [start, middle]}


def check_browser(chromium):
    executable = os.environ.get('CITY_CHROMIUM') or shutil.which('chromium')
    browser = chromium.launch(executable_path=executable, args=[
        '--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND',
    ])
    origin = 'https://city-stages.invalid'
    allowed = {'index.html', 'preview.css', 'preview.js', 'stages.js'}
    allowed.update(path.relative_to(ROOT).as_posix() for path in (ROOT / 'assets').iterdir())
    loaded = set()
    external = []
    errors = []

    def serve(route):
        url = urlsplit(route.request.url)
        path = url.path.lstrip('/')
        if f'{url.scheme}://{url.netloc}' != origin or path not in allowed:
            external.append(route.request.url)
            route.abort()
            return
        loaded.add(path)
        kind = mimetypes.guess_type(path)[0]
        route.fulfill(path=ROOT / path, content_type=kind)

    def tracked(context):
        context.set_offline(True)
        context.route('**/*', serve)
        page = context.new_page()
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.on('console', lambda message: errors.append(message.text) if message.type == 'error' else None)
        return page

    try:
        url = f'{origin}/index.html'
        desktop = browser.new_context(viewport={'width': 1180, 'height': 900}, reduced_motion='no-preference', service_workers='block')
        page = tracked(desktop)
        page.goto(url)
        wait_for_scene(page, STAGES[0])
        assert page.locator('nav img').evaluate_all(
            '(items) => items.every(img => img.complete && img.naturalWidth === 192)')
        second = page.get_by_role('button', name=STAGES[1]['name'], exact=True)
        second.focus()
        second.press('Enter')
        wait_for_scene(page, STAGES[1])
        files = []
        for number, stage in enumerate(STAGES, 1):
            page.get_by_role('button', name=stage['name'], exact=True).click()
            wait_for_scene(page, stage)
            files.append(save(page, f'{number:02d}-{stage["id"]}'))
        timing = inspect_timeline(page)

        mobile = browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True,
                                     reduced_motion='reduce', service_workers='block')
        narrow = tracked(mobile)
        narrow.add_init_script("""(() => {
            window.animationsCreated = 0;
            const original = Element.prototype.animate;
            Element.prototype.animate = function (...args) {
                window.animationsCreated++;
                return original.apply(this, args);
            };
        })()""")
        narrow.goto(f'{url}?stage=metropolis')
        wait_for_scene(narrow, STAGES[-1])
        narrow.get_by_role('button', name='הצגת מעבר').tap()
        wait_for_scene(narrow, STAGES[-1])
        assert narrow.evaluate('matchMedia("(prefers-reduced-motion: reduce)").matches')
        assert narrow.evaluate('window.animationsCreated') == 0
        assert narrow.locator('nav button').evaluate_all(
            '(items) => items.every(item => item.offsetHeight >= 44 && item.offsetWidth >= 44)')
        files.append(save(narrow, '08-metropolis-390x844'))
        narrow.goto(f'{url}?stage=unknown')
        wait_for_scene(narrow, STAGES[0])
        assert not errors, errors
        assert not external, external
        assert loaded == allowed, allowed - loaded
        for tested in (page, narrow):
            assert tested.evaluate('[localStorage.length, sessionStorage.length]') == [0, 0]
        return {'chromium': browser.version, 'viewports': [[1180, 900], [390, 844]],
                'localFilesServed': len(loaded), 'browserStorageEntries': 0,
                'screenshots': files, 'timeline': timing, 'externalRequests': len(external),
                'consoleOrPageErrors': len(errors), 'reducedMotionAnimations': 0}
    finally:
        browser.close()


def main():
    assets = check_art()
    with sync_playwright() as playwright:
        browser = check_browser(playwright.chromium)
    evidence = {'assets': assets, 'assetBytes': sum(row['bytes'] for row in assets.values()), 'browser': browser}
    (EVIDENCE / 'measurements.json').write_text(json.dumps(evidence, indent=2) + '\n', encoding='utf-8')
    files = [file for file in ROOT.rglob('*') if file.is_file()]
    package = {'files': len(files), 'bytes': sum(file.stat().st_size for file in files)}
    assert package['files'] <= 60 and package['bytes'] <= 10_000_000, package
    print(json.dumps({'assetBytes': evidence['assetBytes'], 'browser': browser, 'package': package}, indent=2))


if __name__ == '__main__':
    main()
