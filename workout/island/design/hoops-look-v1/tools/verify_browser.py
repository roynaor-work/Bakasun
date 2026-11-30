"""CC0-1.0. Real Chromium + WebGL. All browser requests restricted to loopback.
Run from any directory with the preinstalled Python Playwright and Chromium.
"""
import json
import mimetypes
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
REPO = ROOT.parents[3]
OUT = ROOT/'verification'
OUT.mkdir(exist_ok=True)
VIEWS = ['light-front', 'light-back', 'dark-front', 'dark-back']


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def check():
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=str(REPO)))
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    origin = 'http://127.0.0.1:'+str(server.server_port)
    url = origin+'/workout/island/design/hoops-look-v1/preview.html'
    requests, blocked, errors, failed, metrics = [], [], [], [], []
    try:
        with sync_playwright() as p:
            flags = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox']
            browser = p.chromium.launch(executable_path='/usr/bin/chromium', headless=True, args=flags)
            context = browser.new_context(viewport={'width': 844, 'height': 390}, device_scale_factor=1,
                                          service_workers='block')

            def route(r):
                if r.request.url.startswith(origin+'/'):
                    r.continue_()
                else:
                    blocked.append(r.request.url)
                    r.abort()

            context.route('**/*', route)
            page = context.new_page()
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
            page.on('request', lambda r: requests.append(r.url.removeprefix(origin)))
            page.on('response', lambda r: failed.append({'url': r.url, 'status': r.status}) if r.status >= 400 else None)
            page.goto(url, wait_until='networkidle')
            page.wait_for_function('() => window.hoopsLook?.ready === true || window.hoopsLookError', timeout=90000)
            assert page.evaluate('window.hoopsLookError || null') is None, (page.evaluate('window.hoopsLookError'), errors, failed)
            gl = page.evaluate('''() => {const gl=hoopsLook.renderer.getContext();const ext=gl.getExtension('WEBGL_debug_renderer_info');
                return {version:gl.getParameter(gl.VERSION),vendor:gl.getParameter(gl.VENDOR),
                  renderer:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),
                  error:gl.getError()};}''')
            assert 'SwiftShader' in gl['renderer'], gl
            assert gl['error'] == 0
            for view in VIEWS:
                page.evaluate('(v)=>hoopsLook.setView(v)', view)
                page.wait_for_timeout(120)
                m = page.evaluate('hoopsLook.metrics()')
                for player in m['players']:
                    assert 60 <= player['height'] <= 85, (view, player)
                    assert player['x'] >= 0 and player['x']+player['width'] <= 844, (view, player)
                    assert player['y'] > 52 and player['y']+player['height'] < 365, (view, player)
                page.screenshot(path=str(OUT/(view+'.png')))
                metrics.append(m)
            # A dynamic roster number changes real rendered pixels on the same athlete.
            page.evaluate("hoopsLook.setView('light-front')")
            crop = page.evaluate('hoopsLook.metrics().players[0]')
            clip = {k: crop[k] for k in ['x', 'y', 'width', 'height']}
            page.evaluate('hoopsLook.setNumber(0,7)')
            a = page.screenshot(clip=clip)
            page.evaluate('hoopsLook.setNumber(0,99)')
            b = page.screenshot(clip=clip)
            assert a != b, 'Number uniform did not affect the raster'
            page.evaluate('hoopsLook.setNumber(0,7)')
            # Neither a material update nor all 8 appearances changes skeleton or buffers.
            invariant = page.evaluate('''() => {
              const p=hoopsLook.players[0],mesh=p.instance.meshes.full.find(m=>m.isSkinnedMesh);
              const pos=Array.from(mesh.geometry.attributes.position.array),index=Array.from(mesh.geometry.index.array);
              const bones=p.instance.bones, before=Object.entries(bones).map(([n,b])=>[n,b.position.toArray(),b.quaternion.toArray(),b.scale.toArray()]);
              const results=[];
              for(let i=0;i<8;i++){p.ctl.set({skin:i,hair:i,shoe:i%3,number:i*11});hoopsLook.render();results.push({tone:p.ctl.uniforms.hlTone.value,hair:p.ctl.uniforms.hlStyle.value});}
              p.ctl.set({skin:0,hair:0,shoe:0,number:7});hoopsLook.render();
              return {boneCount:before.length,positionsUnchanged:JSON.stringify(pos)===JSON.stringify(Array.from(mesh.geometry.attributes.position.array)),
                indexUnchanged:JSON.stringify(index)===JSON.stringify(Array.from(mesh.geometry.index.array)),
                rigUnchanged:JSON.stringify(before)===JSON.stringify(Object.entries(bones).map(([n,b])=>[n,b.position.toArray(),b.quaternion.toArray(),b.scale.toArray()])),
                variants:results};
            }''')
            assert invariant['positionsUnchanged'] and invariant['indexUnchanged'] and invariant['rigUnchanged']
            score = page.evaluate('''() => {
              const s=hoopsLook.live,a=s.update({home:48,away:36,clock:'02:18',shot:24,period:2}),v=s.texture.version;
              const b=s.update({home:48,away:36,clock:'02:18',shot:24,period:2});
              const c=s.update({home:50,away:36,clock:'02:17',shot:23,period:2});
              return {first:a,unchanged:b,changed:c,versionBefore:v,versionAfter:s.texture.version};
            }''')
            assert score['first'] and score['unchanged'] is False and score['changed'] and score['versionAfter'] > score['versionBefore']
            # Exercise actual buttons and a direct PNG session.
            page.get_by_role('button', name='כהה · גב').click()
            assert page.evaluate('hoopsLook.metrics().view') == 'dark-back'
            page.goto(url+'?format=png', wait_until='networkidle')
            page.wait_for_function('() => window.hoopsLook?.ready === true || window.hoopsLookError', timeout=90000)
            assert page.evaluate('window.hoopsLookError || null') is None, (page.evaluate('window.hoopsLookError'), errors, failed)
            assert page.evaluate('hoopsLook.format') == 'png'
            png = page.evaluate('hoopsLook.metrics()')
            # Verify the live-score API on a material in WebGL, then restore the static asset.
            page.evaluate('hoopsLook.scoreboard.material.map=hoopsLook.live.texture;hoopsLook.live.update({home:99,away:88,clock:"00:12",shot:4,period:4});hoopsLook.render()')
            page.wait_for_timeout(80)
            assert page.evaluate('hoopsLook.renderer.getContext().getError()') == 0
            assert errors == [], errors
            assert blocked == [], blocked
            assert failed == [], failed
            report = dict(passed=True, browser=browser.version, engine='Chromium', launchFlags=flags,
                          viewport=[844, 390], deviceScaleFactor=1, webgl=gl, views=metrics, pngVariant=png,
                          errors=errors, failedResponses=failed, blockedExternalRequests=blocked,
                          requests=sorted(set(requests)), geometryInvariants=invariant,
                          dynamicNumbersRasterChanged=True, liveScoreboard=score,
                          screenshots=[v+'.png' for v in VIEWS], visualReviewRecord='VISUAL_REVIEW.md',
                          limitations=['No physical phone, audio input, full game integration, or athlete-body-v4 was tested.'])
            (OUT/'browser.json').write_text(json.dumps(report, indent=2)+'\n')
            browser.close()
            print(json.dumps(dict(passed=True, screenshots=len(metrics), webgl=gl,
                                 playerHeightRange=[min(a['height'] for m in metrics for a in m['players']),
                                                    max(a['height'] for m in metrics for a in m['players'])]), indent=2))
    finally:
        server.shutdown()


if __name__ == '__main__':
    check()
