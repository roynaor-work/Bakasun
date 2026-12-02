#!/usr/bin/env python3
"""Real island page smoke for the camera wiring (02/12/2026): soccer and basketball launched from the island like a child would,
844x390, SwiftShader WebGL, in four modes: no flag, `?smoothFrames=1`, `?cameraDirector=1`, both. Six screenshots per game and mode,
one second apart, after the match is up; page errors are recorded. The deterministic measurements are in tools/wire-camera.py.

    python3 workout/island/tools/wire-camera-page.py [--out DIR] [--chrome /usr/bin/google-chrome]
"""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
ISLAND = HERE.parent
ROOT = ISLAND.parents[1]
VIEWPORT = {"width": 844, "height": 390}
FLAGS = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-proxy-server", "--mute-audio",
         "--disable-background-networking", "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1"]
MODES = {"off": "", "smooth": "&smoothFrames=1", "director": "&cameraDirector=1", "both": "&smoothFrames=1&cameraDirector=1"}


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".mjs": "text/javascript"}

    def log_message(self, *_):
        pass

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


def run(browser, origin, game, query, out, label):
    context = browser.new_context(viewport=VIEWPORT, has_touch=True, is_mobile=True, device_scale_factor=1, service_workers="block")
    page = context.new_page()
    page.set_default_timeout(240000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e).splitlines()[0]))
    page.goto(f"{origin}/workout/island/?dev=1&quality=2&autoIdleMs=86400000{query}", wait_until="domcontentloaded")
    page.wait_for_function("() => window.__island?.view.metrics().avatarLoaded")
    page.evaluate("""() => { const {engine, ui, games} = __island; engine.setAvatar({name:'בדיקה', created:true}); engine.skipTutorial();
      games.sound.setMuted(true); ui.closeModal(); }""")
    page.evaluate("""id => { const {engine, games} = __island; if (!engine.state.instructionsSeen.includes(id)) engine.state.instructionsSeen.push(id);
      games.launch(id, undefined, 1); }""", game)
    page.wait_for_function("id => document.querySelector('.game-screen')?.dataset.game === id && Boolean(__island.games.current)", arg=game)
    page.wait_for_timeout(20000)  # assets, the intro and the kickoff / tip-off
    shots = []
    for i in range(6):
        path = out / f"page-{game}-{label}-{i + 1}.jpg"
        page.screenshot(path=str(path), type="jpeg", quality=80)
        shots.append(path.name)
        page.wait_for_timeout(1000)
    search = page.evaluate("location.search")
    context.close()
    return {"errors": errors, "shots": shots, "search": search}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(ISLAND / "verification/wire-camera-v25-12"))
    ap.add_argument("--chrome", default="/usr/bin/google-chrome")
    ap.add_argument("--games", default="soccer,streetSlam")
    args = ap.parse_args()
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, directory=str(ROOT)))
    Thread(target=server.serve_forever, daemon=True).start()
    origin = f"http://127.0.0.1:{server.server_port}"
    report = {}
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=args.chrome, args=FLAGS)
        for game in args.games.split(","):
            for label, query in MODES.items():
                report[f"{game}/{label}"] = run(browser, origin, game, query, out, label)
                print(game, label, len(report[f"{game}/{label}"]["errors"]), "errors", flush=True)
        browser.close()
    server.shutdown()
    (out / "page.json").write_text(json.dumps(report, ensure_ascii=False, indent=1) + "\n")
    print(json.dumps(report, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
