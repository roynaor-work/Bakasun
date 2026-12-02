#!/usr/bin/env python3
"""Kits v1 browser check (02/12/2026): soccer and basketball in the real island page, 844x390, SwiftShader WebGL.

Three runs per game: `main` (this tree with the files the kits change served from origin/main), `off` (this tree, no flag) and `on`
(`?kitsV1=1`). Each run records the requests, page errors, a fingerprint of every skinned mesh the game renders (vertices, attributes,
material, texture, a checksum of the vertex colours) and a screenshot of the match. `main` and `off` must match exactly; `on` must dress
the outfield players of both teams with the kits-v1 atlases.

    python3 workout/island/tools/kits-v1-browser.py [--out DIR] [--chrome /usr/bin/google-chrome]
"""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import subprocess
from threading import Thread
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
ISLAND = HERE.parent
ROOT = ISLAND.parents[1]
CHANGED = [  # files the kits wiring touches: served from origin/main in the `main` run
    "workout/island/minigames/athlete-body-v3.mjs", "workout/island/minigames/soccer-design-character.mjs",
    "workout/island/minigames/soccer-view.mjs", "workout/island/minigames/hoops-athlete.mjs", "workout/island/minigames/hoops-view.mjs",
    "workout/island/offline-manifest.json",
]
VIEWPORT = {"width": 844, "height": 390}
FLAGS = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-proxy-server", "--mute-audio",
         "--disable-background-networking", "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1"]
RENDER = "this.render=function(t,e){"  # WebGLRenderer.render in the minified r160 build (t = scene)
PROBE = """
globalThis.__kitsScene = null;
globalThis.__kitsProbe = (renderer, scene) => { if (scene && scene.isScene) { const c = renderer.domElement; if (c && c.classList && !c.closest('.game-screen')) return; globalThis.__kitsScene = scene; } };
globalThis.__kitsPrint = () => {
  const s = globalThis.__kitsScene; if (!s) return null;
  const rows = [];
  s.traverse(o => {
    if (!o.isSkinnedMesh) return;
    const g = o.geometry, m = o.material, col = g.attributes.color;
    const pal = new Set(); if (col) for (let i = 0; i < col.count; i++) pal.add([col.getX(i), col.getY(i), col.getZ(i)].map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join(''));
    const sum = [...pal].sort().slice(0, 48).join(' ');
    const map = m && m.map && m.map.image && (m.map.image.currentSrc || m.map.image.src || '');
    rows.push([o.name, g.attributes.position.count, Object.keys(g.attributes).sort().join(','), m ? m.type : '-', m ? m.name : '-',
      map ? String(map).split('/').slice(-2).join('/').split('?')[0] : (m && m.map ? 'map' : ''), sum].join('|'));
  });
  rows.sort();
  return rows;
};
"""


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".mjs": "text/javascript"}

    def log_message(self, *_):
        pass

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def send_bytes(self, data, kind):
        self.send_response(200)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        try:
            self.wfile.write(data)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def do_GET(self):
        path = urlsplit(self.path).path.lstrip("/")
        if path.endswith("vendor/three.module.js"):
            text = (ROOT / path).read_text()
            assert text.count(RENDER) == 1
            return self.send_bytes(text.replace(RENDER, RENDER + "globalThis.__kitsProbe?.(this,t);").encode(), "text/javascript")
        if self.server.main and path in CHANGED:
            data = subprocess.run(["git", "show", "origin/main:" + path], cwd=ROOT, capture_output=True, check=True).stdout
            return self.send_bytes(data, "application/json" if path.endswith(".json") else "text/javascript")
        try:
            super().do_GET()
        except (BrokenPipeError, ConnectionResetError):
            pass


def serve(main):
    server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, directory=str(ROOT)))
    server.main = main
    Thread(target=server.serve_forever, daemon=True).start()
    return server


def run(browser, origin, game, query, shot):
    context = browser.new_context(viewport=VIEWPORT, has_touch=True, is_mobile=True, device_scale_factor=1, service_workers="block")
    context.add_init_script(PROBE)
    page = context.new_page()
    page.set_default_timeout(240000)
    errors, requests = [], set()
    page.on("pageerror", lambda e: errors.append(str(e).splitlines()[0]))
    page.on("request", lambda r: requests.add(urlsplit(r.url).path.replace("/workout/island/", "")) if urlsplit(r.url).path.startswith("/workout/island/") else None)
    page.goto(f"{origin}/workout/island/?dev=1&quality=2&autoIdleMs=86400000{query}", wait_until="domcontentloaded")
    page.wait_for_function("() => window.__island?.view.metrics().avatarLoaded")
    page.evaluate("""() => { const {engine, ui, games} = __island; engine.setAvatar({name:'בדיקה', created:true}); engine.skipTutorial();
      games.sound.setMuted(true); ui.closeModal(); }""")
    page.evaluate("""id => { const {engine, games} = __island; if (!engine.state.instructionsSeen.includes(id)) engine.state.instructionsSeen.push(id);
      games.launch(id, undefined, 1); }""", game)
    page.wait_for_function("id => document.querySelector('.game-screen')?.dataset.game === id && Boolean(__island.games.current)", arg=game)
    # the players are in: at least ten skinned meshes and the same print for two seconds
    page.wait_for_function("""() => { const p = __kitsPrint(); if (!p || p.length < 10) return false; const k = String(p.length);
      if (globalThis.__kitsLast !== k) { globalThis.__kitsLast = k; globalThis.__kitsAt = performance.now(); return false; }
      return performance.now() - globalThis.__kitsAt > 8000; }""", polling=500)
    page.wait_for_timeout(4000)
    printed = page.evaluate("__kitsPrint()")
    page.wait_for_timeout(1500)
    later = page.evaluate("__kitsPrint()")
    moving = sorted(set(printed) ^ set(later))  # rows that change frame to frame (animated colours / visibility): reported, not compared
    printed = [r for r in printed if r in later]
    page.screenshot(path=str(shot))
    context.close()
    return {"prints": printed, "moving": moving, "errors": errors, "requests": sorted(requests)}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(ISLAND / "verification/kits-v1-wire"))
    ap.add_argument("--chrome", default="/usr/bin/google-chrome")
    ap.add_argument("--games", default="soccer,streetSlam")
    args = ap.parse_args()
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    servers = {"main": serve(True), "branch": serve(False)}
    report = {}
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=args.chrome, args=FLAGS)
        for game in args.games.split(","):
            rows = {}
            for label, server, query in (("main", "main", ""), ("off", "branch", ""), ("on", "branch", "&kitsV1=1")):
                origin = f"http://127.0.0.1:{servers[server].server_port}"
                rows[label] = run(browser, origin, game, query, out / f"{game}-{label}.png")
                print(game, label, len(rows[label]["prints"]), "skinned meshes,", len(rows[label]["errors"]), "errors", flush=True)
            kits = [r for r in rows["on"]["requests"] if r.startswith("assets/kits-v1/")]
            textile = [r for r in rows["on"]["prints"] if "kits_v1_textile" in r]
            report[game] = {
                "identicalPrintsMainOff": rows["main"]["prints"] == rows["off"]["prints"],
                "identicalPlayerPrintsMainOff": [r for r in rows["main"]["prints"] if r.startswith("athlete")] == [r for r in rows["off"]["prints"] if r.startswith("athlete")],
                "identicalRequestsMainOff": rows["main"]["requests"] == rows["off"]["requests"],
                "kitsRequestsOff": [r for r in rows["off"]["requests"] if "kits-v1" in r],
                "kitsRequestsOn": kits,
                "textileMeshesOn": len(textile),
                "textilesOn": sorted({r.split("|")[5] for r in textile}),
                "skinnedMeshes": {k: len(v["prints"]) for k, v in rows.items()},
                "movingRows": {k: len(v["moving"]) for k, v in rows.items()},
                "errors": {k: v["errors"] for k, v in rows.items()},
                "printDiffMainOff": sorted(set(rows["main"]["prints"]) ^ set(rows["off"]["prints"]))[:20],
                "requestDiffMainOff": sorted(set(rows["main"]["requests"]) ^ set(rows["off"]["requests"]))[:20],
            }
        browser.close()
    for s in servers.values():
        s.shutdown()
    (out / "browser.json").write_text(json.dumps(report, ensure_ascii=False, indent=1) + "\n")
    print(json.dumps(report, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
