#!/usr/bin/env python3
"""Capture and verify the preview in local Chromium with every request fulfilled from disk."""
import json
import mimetypes
import os
from pathlib import Path
import sys
from urllib.parse import urlsplit

sys.dont_write_bytecode = True

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'verification'
ORIGIN = 'https://kits.invalid'
VENDOR = ROOT.parents[1] / 'vendor'
CAPTURE_STYLE = '.controls { position: static !important; }'

# GLTFLoader and Three.js are read from the repository for this test only.
QA = '''<!doctype html><html lang="en"><meta charset="utf-8">
<script type="importmap">{"imports":{"three":"/vendor/three.module.js"}}</script>
<script type="module">
import * as T from 'three';
import { GLTFLoader } from '/vendor/GLTFLoader.js';
try {
  const gltfLoader = new GLTFLoader();
  const textureLoader = new T.TextureLoader();
  const renderer = new T.WebGLRenderer({ antialias: true });
  renderer.setSize(32, 48);
  const stats = [];
  for (const [role, sport] of [['soccer', 'soccer'], ['wing', 'hoops']]) {
    const { scene } = await gltfLoader.loadAsync('/models/' + role + '.glb');
    for (const lod of ['AthleteFull', 'AthleteLOD']) {
      const part = scene.getObjectByName(lod);
      scene.getObjectByName('AthleteFull').visible = lod === 'AthleteFull';
      scene.getObjectByName('AthleteLOD').visible = lod === 'AthleteLOD';
      const gear = part.children.find(node => node.material?.name === 'kits_v1_textile');
      if (!gear?.isSkinnedMesh || gear.skeleton.bones.length !== 18 ||
          !gear.geometry.getAttribute('uv') || gear.morphTargetInfluences.length !== 3 ||
          gear.material.map.image.width !== 256 || gear.material.map.flipY ||
          gear.material.map.colorSpace !== T.SRGBColorSpace) {
        throw new Error('Invalid UV, skeleton, morph or image: ' + role + ' ' + lod);
      }
      const camera = new T.OrthographicCamera(-.8, .8, 1.2, -1.2, .1, 10);
      camera.position.set(0, 1, 4);
      camera.lookAt(0, 1, 0);
      const light = new T.HemisphereLight(0xffffff, 0xffffff, 3);
      scene.add(light);
      const old = gear.material.map;
      const target = new T.WebGLRenderTarget(32,48);
      renderer.setRenderTarget(target);
      const before = new Uint8Array(32 * 48 * 4);
      const after = new Uint8Array(before.length);
      renderer.render(scene, camera);
      renderer.readRenderTargetPixels(target, 0, 0, 32, 48, before);
      const replacement = await textureLoader.loadAsync('/textures/' + sport + '-01-b.png');
      replacement.flipY = false;
      replacement.colorSpace = T.SRGBColorSpace;
      gear.material.map = replacement;
      renderer.render(scene, camera);
      renderer.readRenderTargetPixels(target, 0, 0, 32, 48, after);
      const changed = before.filter((value, index) => value !== after[index]).length;
      if (changed < 40) throw new Error('Texture swap did not render: ' + role + ' ' + lod);
      gear.material.map = old;
      scene.remove(light);
      target.dispose();
      replacement.dispose();
      stats.push({role, lod, changedChannels: changed});
    }
  }
  window.qa = {stats, wasm: typeof WebAssembly};
} catch (error) { window.qa = {error: error.stack}; }
</script>'''


def route_disk(route, attempted, served):
    url = urlsplit(route.request.url)
    if f'{url.scheme}://{url.netloc}' != ORIGIN:
        attempted.append(route.request.url)
        route.abort()
        return
    if url.path == '/model-check':
        route.fulfill(body=QA, content_type='text/html; charset=utf-8')
        return
    if url.path.startswith('/vendor/'):
        folder, path = VENDOR, url.path.removeprefix('/vendor/')
    else:
        folder, path = ROOT, url.path.lstrip('/')
    file = (folder / path).resolve()
    if not file.is_relative_to(folder) or file.suffix not in {'.html', '.css', '.js', '.png', '.glb'} or not file.is_file():
        attempted.append(route.request.url)
        route.abort()
        return
    served.add(url.path)
    route.fulfill(path=file, content_type=mimetypes.guess_type(file)[0] or 'application/octet-stream')


def read_preview(page, suffix=''):
    page.goto(ORIGIN + '/preview.html' + suffix, wait_until='load')
    page.wait_for_selector('html[data-ready=true]', state='attached', timeout=10000)
    assert page.locator('#error').is_hidden()


def check_layout(page, mode_count, height):
    cards = page.locator('#catalog .pair')
    assert cards.count() == 16
    assert page.locator('#soccer .pair').count() == page.locator('#hoops .pair').count() == 8
    assert page.locator('#catalog .mode').count() == 16 * mode_count
    assert page.locator('#before-after .mode').count() == 2 * mode_count
    assert page.locator('.sprite').evaluate_all('(nodes, h) => nodes.every(n => n.getBoundingClientRect().height === h)', height)
    assert page.locator('.court').evaluate_all('''nodes => nodes.every(n => {
      const r = n.getBoundingClientRect();
      return [...n.children].every(child => {
        const c = child.getBoundingClientRect();
        return c.left >= r.left - 0.5 && c.right <= r.right + 0.5;
      });
    })''')
    assert page.evaluate('document.documentElement.scrollWidth === innerWidth')


def main():
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            executable_path=os.environ.get('CHROMIUM_PATH', '/usr/bin/chromium'),
            args=['--no-sandbox', '--disable-dev-shm-usage', '--disable-background-networking',
                  '--host-resolver-rules=MAP * ~NOTFOUND', '--proxy-server=http://127.0.0.1:9',
                  '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        context = browser.new_context(offline=True, viewport={'width': 1120, 'height': 850},
                                      device_scale_factor=1, service_workers='block')
        context.add_init_script('delete globalThis.WebAssembly;')
        attempted, served, errors = [], set(), []
        context.route('**/*', lambda route: route_disk(route, attempted, served))
        page = context.new_page()
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.on('console', lambda message: errors.append(message.text) if message.type == 'error' else None)

        read_preview(page)
        check_layout(page, 4, 48)
        page.locator('#before-after').screenshot(path=OUT / 'before-after-48.png', style=CAPTURE_STYLE)
        page.locator('#soccer').screenshot(path=OUT / 'soccer-48.png', style=CAPTURE_STYLE)
        page.locator('#hoops').screenshot(path=OUT / 'hoops-48.png', style=CAPTURE_STYLE)
        page.locator('#size').select_option('85')
        page.locator('#angle').select_option('back')
        page.locator('#gray').check()
        check_layout(page, 5, 85)
        page.locator('#before-after').screenshot(path=OUT / 'before-after-85-back.png', style=CAPTURE_STYLE)
        page.locator('#angle').select_option('quarter')
        page.locator('#size').select_option('65')
        check_layout(page, 5, 65)
        page.set_viewport_size({'width': 390, 'height': 844})
        read_preview(page, '?gray=1&size=85&angle=quarter')
        check_layout(page, 5, 85)
        page.locator('a[href="#hoops"]').click()
        assert page.evaluate('location.hash') == '#hoops'
        page.locator('#hoops article').nth(2).screenshot(path=OUT / 'hoops-85-mobile.png', style=CAPTURE_STYLE)
        page.set_viewport_size({'width': 320, 'height': 640})
        check_layout(page, 5, 85)

        page.goto(ORIGIN + '/model-check', wait_until='load')
        page.wait_for_function('window.qa !== undefined', timeout=15000)
        model_result = page.evaluate('window.qa')
        assert 'error' not in model_result, model_result
        assert model_result['wasm'] == 'undefined'
        assert not errors and not attempted, (errors, attempted)
        report = {'browser': browser.version, 'offline': True, 'dpr': 1, 'viewports': [1120, 390, 320],
                  'sizes': [48, 65, 85], 'angles': ['front', 'quarter', 'back'],
                  'sports': 2, 'pairs': 16, 'localRoutes': sorted(served),
                  'externalRequests': attempted, 'browserErrors': errors, 'modelLoadAndSwap': model_result}
        (OUT / 'browser.json').write_text(json.dumps(report, indent=2) + '\n')
        print(json.dumps(report, indent=2))
        browser.close()


if __name__ == '__main__':
    main()
