#!/usr/bin/env python3
"""Wire check for frame pacing v1 (`?smoothFrames=1`) and camera director v1 (`?cameraDirector=1`), 02/12/2026.

The REAL basketball and soccer views on a controlled timestamp schedule (tools/wire-camera/harness.mjs), 844x390, SwiftShader WebGL.
Arms (one page load each): `main` = this tree with the files the wiring touches served from origin/main, `off` = this tree without a
flag, `smooth`, `director`, `both`. Every arm runs the same seed, input and callback schedule. Checks:
  * main == off bit for bit: engine state after every step, events, score/ball track, drawn bodies and the drawn camera;
  * every flag arm: the same engine, events, score/ball track and bodies as off (only the camera may change);
  * the camera metrics with design/frame-pacing-v1/tools/metrics.mjs (summarizeFrames; served from origin/codex/frame-pacing-v1)
    and the player height on screen (2.5 m body through the drawn camera, the measure of design/camera-director-v1/metrics.mjs).
Six real frames per game and arm are drawn and saved (60 Hz, no drop, t = 2.5 .. 7.5 s).

    python3 workout/island/tools/wire-camera.py [--arms main,off,smooth] [--games hoops,soccer] [--rates 30,60,120] [--drops 0,10]
"""
import argparse
import base64
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import subprocess
from threading import Thread
import time
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
ISLAND = HERE.parent
ROOT = ISLAND.parents[1]
CHANGED = [  # files the two wirings touch: served from origin/main in the `main` arm
    "workout/island/minigames/hoops-view.mjs", "workout/island/minigames/soccer-view.mjs",
]
CODEX = {"fp": ("origin/codex/frame-pacing-v1", "workout/island/design/frame-pacing-v1/"),
         "cd": ("origin/codex/camera-director-v1", "workout/island/design/camera-director-v1/")}
VIEWPORT = {"width": 844, "height": 390}
FLAGS = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-proxy-server", "--mute-audio",
         "--disable-background-networking", "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1"]
# the measured configuration of design/frame-pacing-v1 (replays, crowd 3D, referee, v8 stadium and fx off in every arm)
BASE = "hoopsShow=0&soccerShow=0&hoopsCrowd3d=0&soccerCrowd3d=0&hoopsReferee=0&soccerReferee=0&soccerTier=1&soccerV8=0&soccerFxV1=0"
ARMS = {"main": ("main", ""), "off": ("branch", ""), "smooth": ("branch", "&smoothFrames=1"),
        "director": ("branch", "&cameraDirector=1"), "both": ("branch", "&smoothFrames=1&cameraDirector=1"),
        "directorCodex": ("branch", "&cameraDirector=1&cameraDirectorFit=codex")}
SHOT_T = [2.5, 3.5, 4.5, 5.5, 6.5, 7.5]

MEASURE = """async ({opts, which}) => {
  const r = await window.wire.run(opts);
  const {summarizeFrames} = await import('/__codex/fp/tools/metrics.mjs');
  const s = summarizeFrames(r.frames);
  // projected height of a 2.5 m body at the controlled player, through the drawn camera (camera-director-v1/metrics.mjs measure)
  const T = await import('/workout/island/vendor/three.module.js');
  const cam = new T.PerspectiveCamera(50, 844/390, .1, 500), a = new T.Vector3(), b = new T.Vector3(), hs = [];
  let ballOut = 0, playerOut = 0;
  for (const f of r.frames) {
    const c = f.camera; cam.position.set(c.x, c.y, c.z); cam.quaternion.set(c.qx, c.qy, c.qz, c.qw); cam.fov = c.fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
    a.set(f.player.x, f.player.y, f.player.z).project(cam); b.set(f.player.x, f.player.y + 2.5, f.player.z).project(cam);
    hs.push(Math.abs(b.y - a.y) * 390 / 2);
    if (Math.abs(a.x) > 1 || Math.abs(b.y) > 1 && Math.abs(a.y) > 1) playerOut++;
    const q = new T.Vector3(f.ball.x, f.ball.y, f.ball.z).project(cam); if (Math.abs(q.x) > 1 || Math.abs(q.y) > 1 || q.z > 1) ballOut++;
  }
  hs.sort((x, y) => x - y);
  const height = {mean: hs.reduce((n, v) => n + v, 0) / Math.max(1, hs.length), min: hs[0] ?? 0, p05: hs[Math.floor(.05 * (hs.length - 1))] ?? 0};
  const {frames, ...rest} = r;
  return {...rest, summary: {camera: s.camera, cameraTarget: s.cameraTarget, cameraFov: s.cameraFov, player: s.player, ball: s.ball, steps: s.steps},
    height, ballOutPct: 100 * ballOut / Math.max(1, r.frames.length), playerOutPct: 100 * playerOut / Math.max(1, r.frames.length)};
}"""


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
        if path.startswith("__codex/"):
            _, key, rest = path.split("/", 2)
            ref, base = CODEX[key]
            data = subprocess.run(["git", "show", f"{ref}:{base}{rest}"], cwd=ROOT, capture_output=True, check=True).stdout
            return self.send_bytes(data, "text/javascript")
        if self.server.main and path in CHANGED:
            data = subprocess.run(["git", "show", "origin/main:" + path], cwd=ROOT, capture_output=True, check=True).stdout
            return self.send_bytes(data, "text/javascript")
        try:
            super().do_GET()
        except (BrokenPipeError, ConnectionResetError):
            pass


def serve(main):
    server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, directory=str(ROOT)))
    server.main = main
    Thread(target=server.serve_forever, daemon=True).start()
    return server


def run_arm(browser, origin, query, game, cases, out, arm, seconds=8):
    context = browser.new_context(viewport=VIEWPORT, device_scale_factor=1, service_workers="block")
    page = context.new_page()
    page.set_default_timeout(600000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e).splitlines()[0]))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.goto(f"{origin}/workout/island/tools/wire-camera/index.html?{BASE}{query}")
    page.wait_for_function("() => window.wire?.ready")
    t0 = time.time()
    opened = page.evaluate("which => window.wire.open(which)", game)
    rows = []
    for hz, drop in cases:
        shots = [round(t * hz) for t in SHOT_T] if (hz, drop) == (60, 0) else []
        r = page.evaluate(MEASURE, {"opts": {"hz": hz, "drop": drop, "shots": shots, "seconds": seconds}, "which": game})
        for i, img in enumerate(r.pop("images")):
            (out / f"{game}-{arm}-{i + 1}.jpg").write_bytes(base64.b64decode(img["jpeg"].split(",", 1)[1]))
        rows.append(r)
        print(f"{game} {arm} {hz}Hz drop={drop}: jerk={r['summary']['camera']['jerkRms']:.1f} height={r['height']['mean']:.1f}px "
              f"step={r['stepHash']} cam={r['cameraHash']} ({time.time() - t0:.0f}s)", flush=True)
    context.close()
    return {"opened": opened, "rows": rows, "errors": errors}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(ISLAND / "verification/wire-camera-v25-12"))
    ap.add_argument("--chrome", default="/usr/bin/google-chrome")
    ap.add_argument("--arms", default="main,off,smooth")
    ap.add_argument("--games", default="hoops,soccer")
    ap.add_argument("--rates", default="30,60,120")
    ap.add_argument("--drops", default="0,10")
    ap.add_argument("--name", default="browser")
    ap.add_argument("--seconds", type=int, default=8)
    args = ap.parse_args()
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    cases = [(int(h), int(d)) for h in args.rates.split(",") for d in args.drops.split(",")]
    if (60, 0) not in cases:
        cases.insert(0, (60, 0))
    servers = {"main": serve(True), "branch": serve(False)}
    report = {"viewport": VIEWPORT, "flags": FLAGS, "params": BASE, "cases": cases, "games": {}}
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=args.chrome, args=FLAGS)
        report["browser"] = browser.version
        for game in args.games.split(","):
            arms = {}
            for arm in args.arms.split(","):
                server, query = ARMS[arm]
                arms[arm] = run_arm(browser, f"http://127.0.0.1:{servers[server].server_port}", query, game, cases, out, arm, args.seconds)
            checks = []
            for i, case in enumerate(cases):
                ref = arms.get("off") or next(iter(arms.values()))
                row = {"hz": case[0], "drop": case[1]}
                for arm, data in arms.items():
                    r = data["rows"][i]
                    row[arm] = {k: r[k] for k in ("stepHash", "physicsHash", "eventsHash", "bodyHash", "cameraHash", "score", "steps", "callbacks", "eventCount")}
                    row[arm].update(jerk=r["summary"]["camera"]["jerkRms"], dv=r["summary"]["camera"]["velocityDeviationRms"],
                                    maxJump=r["summary"]["camera"]["maxJump"], height=r["height"], ballOutPct=r["ballOutPct"], playerOutPct=r["playerOutPct"],
                                    pacing=r.get("pacing"), director=r.get("director"))
                    row[arm]["samePhysicsAsOff"] = all(r[k] == ref["rows"][i][k] for k in ("stepHash", "physicsHash", "eventsHash", "bodyHash"))
                if "main" in arms and "off" in arms:
                    row["mainEqualsOff"] = all(arms["main"]["rows"][i][k] == arms["off"]["rows"][i][k] for k in ("stepHash", "physicsHash", "eventsHash", "bodyHash", "cameraHash"))
                checks.append(row)
            report["games"][game] = {"checks": checks, "errors": {a: d["errors"] for a, d in arms.items()}, "opened": {a: d["opened"] for a, d in arms.items()},
                                     "summary": {a: [r["summary"] for r in d["rows"]] for a, d in arms.items()}}
        browser.close()
    for s in servers.values():
        s.shutdown()
    (out / f"{args.name}.json").write_text(json.dumps(report, ensure_ascii=False, indent=1) + "\n")
    print(json.dumps({g: v["checks"] for g, v in report["games"].items()}, ensure_ascii=False)[:4000])


if __name__ == "__main__":
    main()
