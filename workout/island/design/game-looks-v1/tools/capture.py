"""Capture the existing games through the local island shell at 844×390."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import threading
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright

GAMES = {'aliens':'alienDefense','naval-battle':'navalDuel','boar-island':'boarDefense'}
SIZE = {'width': 844, 'height': 390}
INIT_SCRIPT = '''
    {
      let seed = 1864231;
      Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    }
    HTMLElement.prototype.requestFullscreen = undefined;
    if (location.protocol === 'http:') {
      localStorage.setItem('island.sound', 'off');
      localStorage.setItem('boar-island-quality', 'normal');
    }
'''

FLAGS = ['--no-sandbox','--mute-audio','--disable-background-networking','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']
class LocalHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_): pass

def frame(page, elapsed):
    page.clock.run_for(elapsed)

def shot(page, path):
    page.screenshot(path=path, timeout=45000)

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('repository', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--game', choices=GAMES.keys())
    parser.add_argument('--chromium', default='/usr/bin/chromium')
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    with ThreadingHTTPServer(('127.0.0.1',0), partial(LocalHandler, directory=args.repository)) as server:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        origin = f'http://127.0.0.1:{server.server_port}'
        with sync_playwright() as pw, pw.chromium.launch(executable_path=args.chromium, args=FLAGS) as browser:
            for game, island_id in GAMES.items():
                if args.game and game != args.game: continue
                with browser.new_context(viewport=SIZE, device_scale_factor=1, has_touch=True, is_mobile=True, service_workers='block', reduced_motion='reduce') as context:
                    context.add_init_script(INIT_SCRIPT)
                    external = []
                    decoders = set()

                    def local_only(route):
                        url = route.request.url
                        if not url.startswith(origin + '/'):
                            external.append(url)
                            route.abort()
                            return
                        path = urlparse(url).path
                        if path.endswith('.wasm'):
                            decoders.add(path)
                        route.continue_()

                    context.route('**/*', local_only)
                    page=context.new_page()
                    page.on('pageerror', lambda error: print('pageerror',error,flush=True))
                    page.on('console', lambda msg: print(msg.text[:400],flush=True) if msg.type=='error' else None)
                    page.clock.install(time=1796036400)
                    page.goto(origin+'/workout/island/index.html?dev=1', wait_until='domcontentloaded', timeout=45000)
                    page.wait_for_function('() => window.__island?.view.metrics().avatarLoaded',timeout=45000)
                    print('loaded', game,flush=True)
                    page.locator('[data-action=avatar-start]').tap()
                    page.evaluate("""id=>{
                      const {engine:e,data,games}=window.__island;
                      e.skipTutorial(); e.tick=()=>({ok:true}); data.featureFlags.events=false; e.state.money=100000;
                      if(id==='alienDefense'){
                        outer: for(let z=0;z<e.state.world.size;z++)for(let x=0;x<e.state.world.size;x++)
                          if(e.place('airbase',x,z).ok)break outer;
                      }
                      if(id==='navalDuel'){e.place('road',0,7);e.place('harbor',0,8);}
                      const render=data.config.minigames[id]?.render;
                      if(render)render.fallbackFrameMs=10000;
                      games.start(id,undefined,id==='navalDuel'?3:1);
                    }""",island_id)
                    button=page.locator('[data-action=game-understood]')
                    if button.count() and button.is_visible():
                        button.evaluate('node => node.click()')
                    page.wait_for_function("() => document.querySelector('.game-screen')?.dataset.starting === 'false'",timeout=60000, polling=200)
                    if game=='boar-island':
                        game_frame=page.locator('iframe.boar-game-frame').element_handle().content_frame()
                        game_frame.wait_for_function('() => window.__boarIsland?.ready && window.__boar', timeout=60000, polling=200)
                        game_frame.evaluate("""()=>{window.__boarIsland.setMuted(true);window.__boar.start(1);
                          window.__boar.spawn('scout',-22);window.__boar.spawn('runner',-27);window.__boar.spawn('heavy',-35);
                        }""")
                        snap='window.__boar.state'
                    else:
                        game_frame=page
                        snap='window.__island.games.current.session.snapshot'
                        page.wait_for_function(f'() => {snap}.renderMetrics?.playerLoaded',timeout=90000,polling=200)
                    page.clock.pause_at(page.evaluate('(Date.now()+500)/1000'))
                    times=[0,800,1750,3000] if game=='aliens' else [0,640,1450]
                    for i,t in enumerate(times):
                        if i: frame(page,t-times[i-1])
                        info=game_frame.evaluate(f'() => {{const s={snap};return {{mode:s.mode||s.renderMode, phase:s.phase,time:s.time, wave:s.wave, aliens:s.aliens?.length, enemies:s.enemies?.map(e=>[e.kind,e.z]),ships:s.enemyScreens,player:s.player, models:s.renderMetrics?.models, shipV13:s.renderMetrics?.shipV13, defenseV7:s.renderMetrics?.defenseV7, fleetV7:s.renderMetrics?.v7, battleElapsed:s.elapsed}}}}')
                        print(game,t,info,flush=True)
                        shot(page,args.output/f'{game}-{i}.png')
                    print('Local engine decoders:', sorted(decoders), flush=True)
                    print('External attempts:', external, 'Chromium:', browser.version, flush=True)
                    if external:
                        raise RuntimeError(f'{game}: external requests attempted')

if __name__ == '__main__':
    main()
