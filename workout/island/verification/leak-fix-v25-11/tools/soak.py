#!/usr/bin/env python3
"""Run the Island lifecycle through a local Chromium and save measurements (v25.10 tool + v25.11: game \"control\" = same cadence without a game, SOAK_ABORT_MS = exit while loading, SOAK_COMMIT, SOAK_QUERY, SOAK_WASM)."""
import argparse
from collections import Counter
from contextlib import contextmanager
from datetime import datetime, timezone
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from importlib.metadata import version
import json
from pathlib import Path
import shutil
import subprocess
from threading import Thread
from time import monotonic
from urllib.parse import urlencode, urlsplit

from playwright.sync_api import Error, sync_playwright

HERE = Path(__file__).resolve().parent
import os
ROOT = Path(os.environ.get("SOAK_ROOT") or HERE.parents[4])
VIEWPORT = {"width": 844, "height": 390}
FLAGS = [
    "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
    "--disable-background-networking", "--no-proxy-server", "--mute-audio",
    "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1",
]
GAMES = (
    "soccer", "streetSlam", "alpineRush", "tennis", "islandRacing",
    "navalDuel", "fireRescue", "alienDefense", "boarDefense", "catchCriminal", "control",
)
CITY = """() => {
  const {engine, view, ui, games} = window.__island ?? {};
  return Boolean(view?.renderer && !view.paused && !games.current &&
    !engine.isMinigameActive() && ui.modalRoot.childElementCount === 0 &&
    !view.renderer.getContext().isContextLost());
}"""
RENDERER_HOOKS = (
    ("M.info=tt}bt();", "M.info=tt;globalThis.__soak?.attach(M,Mt)}bt();",
     "this.render=function(t,e){", "this.render=function(t,e){globalThis.__soak?.frame(this);"),
    ("_this.info = info;", "_this.info = info; globalThis.__soak?.attach(_this, _gl);",
     "this.render = function ( scene, camera ) {",
     "this.render = function ( scene, camera ) { globalThis.__soak?.frame(this);"),
)


def instrument_three(source):
    for info, add, render, tick in RENDERER_HOOKS:
        if source.count(info) == source.count(render) == 1:
            return source.replace(info, add).replace(render, tick)
    raise ValueError("unknown Three.js renderer source")


class Handler(SimpleHTTPRequestHandler):
    """Keep assets on loopback and instrument Three.js in the response only."""

    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".mjs": "text/javascript", ".wasm": "application/wasm"}

    def log_message(self, *_):
        pass

    def end_headers(self):
        self.send_header("Content-Security-Policy", "script-src 'self' blob: 'unsafe-inline'" + (" 'wasm-unsafe-eval'" if os.environ.get("SOAK_WASM") else ""))
        super().end_headers()

    def do_GET(self):
        url = urlsplit(self.path)
        if url.path.lower().endswith(".wasm") and not os.environ.get("SOAK_WASM"):
            self.send_error(415, "WASM disabled for this run")
            return
        overrides = self.server.asset_overrides
        if url.path in overrides:
            data = overrides[url.path]
            self.send_response(200)
            self.send_header("Content-Type", "model/gltf-binary")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            try:
                self.wfile.write(data)
            except (BrokenPipeError, ConnectionResetError):
                pass
            return
        if url.path.endswith("/three.module.js"):
            try:
                data = instrument_three(Path(self.translate_path(url.path)).read_text()).encode()
            except (OSError, ValueError) as exc:
                self.send_error(500, str(exc))
                return
            self.send_response(200)
            self.send_header("Content-Type", "text/javascript")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return
        try:
            super().do_GET()
        except (BrokenPipeError, ConnectionResetError):
            # The app can cancel an asset transfer during exit.
            pass


@contextmanager
def local_server(overrides=None):
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, directory=ROOT)) as server:
        server.asset_overrides = overrides or {}
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield f"http://127.0.0.1:{server.server_port}"
        finally:
            server.shutdown()
            thread.join()


def city_frame(page):
    page.wait_for_function(CITY)
    before = page.evaluate("__soak.rendererFrames(__island.view.renderer)")
    page.wait_for_function(
        "before => __soak.rendererFrames(__island.view.renderer) > before", arg=before)
    return page.evaluate("__soak.rendererFrames(__island.view.renderer)")


def count(rows):
    return sum(row[3] for row in rows)


def stats(probe, child_samples):
    gpu = probe["gpu"]
    gl = probe["gl"]
    listeners = probe["listeners"] + [row for sample in child_samples for row in sample["listeners"]]
    timers = probe["timers"] + [row for sample in child_samples for row in sample["timers"]]
    timers_by_type = Counter()
    for kind, _, _, amount in timers:
        timers_by_type[kind] += amount
    return {
        "textures": sum(r["textures"] for r in gpu if not r["lost"]),
        "geometries": sum(r["geometries"] for r in gpu if not r["lost"]),
        "listeners": count(listeners),
        "timers": count(timers),
        "timersByType": dict(timers_by_type),
        "webglOpen": sum(not r["lost"] for r in gl),
        "webglLostReachable": sum(r["lost"] for r in gl),
        "renderers": len(gpu),
        "rendererInfo": gpu,
        "retainedGameSites": {
            "listeners": [r for r in listeners if r[1] > 0 and r[2] != "browser or test"],
            "timers": [r for r in timers if r[1] > 0 and r[2] != "browser or test"],
            "contexts": [r for r in gl if r["phase"] > 0],
        },
    }


def sample(page, cdp, collect):
    # First sample prunes records for aborted registrations. Its WeakRef reads
    # finish before GC runs in a separate CDP command.
    gc = False
    if collect:
        page.evaluate("void __soak.snapshot()")
        try:
            cdp.send("HeapProfiler.collectGarbage")
            gc = True
        except Error:
            pass
    heap = cdp.send("Runtime.getHeapUsage")
    probe = page.evaluate("__soak.snapshot()")
    children = [frame.evaluate("globalThis.__soak?.snapshot() ?? null")
                for frame in page.frames if frame != page.main_frame]
    return {"gc": gc, "heap": heap, **stats(probe, [child for child in children if child])}


def compare(first, last):
    values = {key: (first[key], last[key]) for key in (
        "textures", "geometries", "listeners", "timers", "webglOpen")}
    values["heapUsedBytes"] = (first["heap"]["usedSize"], last["heap"]["usedSize"])
    return {key: {"start": a, "end": b, "delta": b - a,
                  "percent": round(100 * (b - a) / a, 2) if a else None,
                  "over15Percent": b > a * 1.15 if a else None}
            for key, (a, b) in values.items()}


def active_snapshot(page):
    return page.evaluate("""() => {
      const s = __island.games.current?.session.snapshot ?? {};
      const m = s.renderMetrics ?? {};
      return {mode: s.renderMode ?? m.mode ?? s.mode ?? null, phase: s.phase ?? s.campaign?.mode ?? null,
        error: s.error ?? s.contractsError ?? null, assetStatus: m.assetStatus ?? null,
        assetKind: m.assetStats?.kind ?? null, sceneStatus: m.designScene?.status ?? null,
        quality: m.quality ?? s.quality ?? null, stage: +document.querySelector('.game-screen')?.dataset.stage,
        tutorialOpen: s.tutorialOpen ?? null};
    }""")


def press(scope, selector, timeout):
    # Keep DOM nodes inside the page. Inspector handles to exit buttons can pin closed dialogs.
    scope.wait_for_function("""selector => {
      const button = document.querySelector(selector);
      return Boolean(button?.getClientRects().length && !button.disabled && !button.closest('[inert]'));
    }""", arg=selector, timeout=timeout)
    scope.evaluate("selector => document.querySelector(selector).click()", selector)


def open_game(page, game, timeout):
    page.evaluate("""id => {
      const {engine, games} = __island;
      if (!engine.state.instructionsSeen.includes(id)) engine.state.instructionsSeen.push(id);
      games.launch(id, undefined, 1);
    }""", game)
    page.wait_for_function("""id => {
      const s = document.querySelector('.game-screen')?.dataset;
      return s?.game === id && Boolean(__island.games.current);
    }""", arg=game, timeout=timeout)
    page.wait_for_function("""() => {
      const session = __island.games.current?.session;
      if (!session) return false;
      if (typeof session.ready === 'boolean') return session.ready && !session.loadFailed;
      if (document.querySelector('.game-screen')?.dataset.game === 'boarDefense') return session.snapshot.ready;
      return true;
    }""", timeout=timeout)

    if game in ("alpineRush", "boarDefense", "catchCriminal", "fireRescue"):
        page.wait_for_function("""() =>
          document.querySelector('.game-screen')?.dataset.starting !== 'true'""", timeout=timeout)
    if game == "alpineRush":
        start = page.locator('[data-action="alpine-start"]')
        if start.count():
            press(page, '[data-action="alpine-start"]', timeout)
            page.wait_for_function("""() =>
              __island.games.current?.session.snapshot.phase === 'racing'""", timeout=timeout)
    if game == "boarDefense":
        frame = next(frame for frame in page.frames if "/boar-island/" in urlsplit(frame.url).path)
        press(frame, "#start", timeout)
        if frame.locator("[data-level='1']").count():
            press(frame, "[data-level='1']", timeout)
        page.wait_for_function(
            "() => __island.games.current?.session.snapshot.campaign?.mode === 'battle'", timeout=timeout)
    if game == "catchCriminal":
        for selector in (".catch-kid-skip", ".catch-help-ok"):
            visible = page.locator(selector + ":visible").first
            if visible.count():
                visible.tap(timeout=timeout, force=True)
    if game == "fireRescue":
        for _ in range(2):
            visible = page.locator(".fv24-card:visible .fv24-card-tap").first
            if visible.count():
                visible.tap(timeout=timeout, force=True)
                page.evaluate("() => __soak.delay(120)")


def blocked_route(route, origin, attempts):
    request = route.request
    url = urlsplit(request.url)
    if f"{url.scheme}://{url.netloc}" != origin:
        attempts["external"][url.netloc or url.scheme] += 1
        route.abort("blockedbyclient")
    elif url.path.lower().endswith(".wasm") and not os.environ.get("SOAK_WASM"):
        attempts["wasm"][url.path.removeprefix("/workout/island/")] += 1
        route.abort("blockedbyclient")
    else:
        route.continue_()


def run_game(browser, origin, game, args):
    context = browser.new_context(viewport=VIEWPORT, has_touch=True, is_mobile=True,
                                  device_scale_factor=1, service_workers="block", reduced_motion="reduce")
    attempts = {"external": Counter(), "wasm": Counter()}
    context.route("**/*", lambda route: blocked_route(route, origin, attempts))
    context.route_web_socket("**/*", lambda ws: ws.close(code=1008, reason="Offline audit"))
    context.add_init_script(path=HERE / "probe.js")
    page = context.new_page()
    page.set_default_timeout(args.timeout_ms)
    errors = Counter()
    warnings = Counter()
    page.on("pageerror", lambda error: errors.update([str(error).splitlines()[0].replace(origin, "")]))
    page.on("console", lambda msg: warnings.update([msg.text.splitlines()[0].replace(origin, "")])
            if msg.type in ("error", "warning") else None)
    page.on("crash", lambda _: errors.update(["page crashed"]))
    row = {"game": game, "cycles": []}
    elapsed = monotonic()
    stage = "city boot"
    try:
        query = urlencode({"dev": 1, "quality": args.quality, "autoIdleMs": 86400000, "adapt": 1,
                           **dict(kv.split("=", 1) for kv in os.environ.get("SOAK_QUERY", "").split("&") if "=" in kv)})
        page.goto(f"{origin}/workout/island/?{query}", wait_until="domcontentloaded")
        page.wait_for_function("() => window.__island?.view.metrics().avatarLoaded", timeout=args.timeout_ms)
        row["enabledGames"] = page.evaluate("() => __island.games.enabledGames().map(g => g.id)")
        page.evaluate("""() => {
          const {engine, ui, games} = __island;
          engine.setAvatar({name:'בדיקה', created:true});
          engine.skipTutorial();
          games.sound.setMuted(true);
          ui.closeModal();
        }""")
        cdp = context.new_cdp_session(page)
        city_frame(page)
        row["renderer"] = page.evaluate("""() => {
          const gl = __island.view.renderer.getContext();
          const ext = gl.getExtension('WEBGL_debug_renderer_info');
          return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
        }""")
        if "SwiftShader" not in row["renderer"]:
            raise RuntimeError("SwiftShader renderer was not verified")
        page.evaluate("ms => __soak.delay(ms)", args.city_warm_ms)
        row["baseline"] = sample(page, cdp, True)
        for cycle in range(1, args.cycles + 1):
            print(f"{game} {cycle}/{args.cycles}", flush=True)
            cycle_start = monotonic()
            stage = f"cycle {cycle}: enter"
            page.evaluate("cycle => __soak.phase(cycle)", cycle)
            if game == "control":
                # Control: same sampling cadence, no game. Measures probe/city/CDP overhead alone.
                page.evaluate("ms => __soak.delay(ms)", args.play_ms + 1500)
                active = sample(page, cdp, False)
                page.evaluate("() => __soak.phase(0)")
                frame = city_frame(page)
                page.evaluate("ms => __soak.delay(ms)", args.city_ms)
                post = sample(page, cdp, True)
                row["cycles"].append({"cycle": cycle, "active": active, "city": post, "cityFrame": frame,
                                      "cycleSeconds": round(monotonic() - cycle_start, 2)})
                continue
            abort_ms = os.environ.get("SOAK_ABORT_MS")
            if abort_ms:
                # Exit while the game is still loading (load-abort paths).
                page.evaluate("""id => { const {engine, games} = __island;
                  if (!engine.state.instructionsSeen.includes(id)) engine.state.instructionsSeen.push(id);
                  games.launch(id, undefined, 1); }""", game)
                page.wait_for_function("id => document.querySelector('.game-screen')?.dataset.game === id && Boolean(__island.games.current)", arg=game)
                page.evaluate("ms => __soak.delay(ms)", int(abort_ms))
            else:
                open_game(page, game, args.timeout_ms)
                page.wait_for_function("""cycle => {
                  const {gpuFrames, canvasClears} = __soak.activity(cycle);
                  return gpuFrames >= 3 || canvasClears >= 3;
                }""", arg=cycle)
                page.evaluate("ms => __soak.delay(ms)", args.play_ms)
            entered = monotonic()
            stage = f"cycle {cycle}: active sample"
            active = sample(page, cdp, False)
            active.update({"gameState": active_snapshot(page), **page.evaluate("n => __soak.activity(n)", cycle)})
            stage = f"cycle {cycle}: exit"
            exit_selector = '.game-screen [data-action="game-exit"]'
            if not page.locator(exit_selector).count():
                press(page, '.game-screen [data-action="game-pause"]', args.timeout_ms)
            press(page, exit_selector, args.timeout_ms)
            page.evaluate("() => __soak.phase(0)")
            frame = city_frame(page)
            page.evaluate("ms => __soak.delay(ms)", args.city_ms)
            stage = f"cycle {cycle}: city sample"
            post = sample(page, cdp, True)
            row["cycles"].append({"cycle": cycle, "active": active, "city": post, "cityFrame": frame,
                                  "enterAndPlaySeconds": round(entered - cycle_start, 2),
                                  "cycleSeconds": round(monotonic() - cycle_start, 2)})
        final_city = row["cycles"][-1]["city"]
        row["fromBaseline"] = compare(row["baseline"], final_city)
        row["fromFirstReturn"] = compare(row["cycles"][0]["city"], final_city)
        row["csp"] = page.evaluate("__soak.csp()")
    except (Error, RuntimeError) as exc:
        row["failure"] = {"phase": stage, "message": str(exc).replace(origin, "LOOPBACK")[:3500]}
        if not page.is_closed():
            try:
                row["failure"]["state"] = active_snapshot(page)
                row["failure"]["probe"] = page.evaluate("__soak.snapshot()")
            except Error:
                pass
        print(f"  {row['failure']['phase']}: {str(exc).splitlines()[0]}", flush=True)
    finally:
        context.close()
    row.update(errors=dict(errors), console=dict(warnings), blocked=attempts, seconds=round(monotonic() - elapsed, 1))
    return row


def parse_args():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--quick", action="store_true", help="two cycles per game instead of ten")
    parser.add_argument("--game", action="append", choices=GAMES, help="restrict the run, repeatable")
    parser.add_argument("--quality", choices=["low", "high"], default="high")
    parser.add_argument("--native-hoops", action="store_true",
                        help="serve locally decoded hoops arena GLBs using installed native Assimp")
    parser.add_argument("--chromium", default=shutil.which("chromium"), help="local Chromium executable")
    parser.add_argument("--out", required=True, type=Path, help="write results JSON here")
    parser.add_argument("--play-ms", type=int, default=1000, help="time in play after the first rendered frames")
    parser.add_argument("--city-ms", type=int, default=650, help="time to settle after city resumes")
    parser.add_argument("--city-warm-ms", type=int, default=2500, help="city settling time before baseline")
    parser.add_argument("--timeout-ms", type=int, default=120000, help="timeout per browser operation")
    args = parser.parse_args()
    if min(args.play_ms, args.city_ms, args.city_warm_ms) < 0 or args.timeout_ms <= 0:
        parser.error("durations must be nonnegative and timeout must be positive")
    args.cycles = 2 if args.quick else 10
    return args


def main():
    args = parse_args()
    games = list(dict.fromkeys(args.game or GAMES))
    commit = os.environ.get("SOAK_COMMIT") or subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip()
    release = json.loads((ROOT / "workout/island/release.json").read_text())["version"]
    output = {
        "schema": 1, "startedUtc": datetime.now(timezone.utc).isoformat(), "checkout": commit,
        "release": release, "viewport": VIEWPORT, "swiftshaderFlags": FLAGS[:3],
        "buttonMode": "page-query-click",
        "playwright": version("playwright"), "quality": args.quality,
        "playMs": args.play_ms, "cityMs": args.city_ms, "cityWarmMs": args.city_warm_ms,
        "cyclesPerGame": args.cycles, "requestedGames": games, "games": [],
    }
    args.out.parent.mkdir(parents=True, exist_ok=True)
    overrides = None
    if args.native_hoops:
        from native_hoops import convert
        overrides, output["nativeHoopsAssets"] = convert(ROOT / "workout/island")
    with local_server(overrides) as origin, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=args.chromium, args=FLAGS, headless=True)
        output["chromium"] = browser.version
        try:
            for game in games:
                row = run_game(browser, origin, game, args)
                output["games"].append(row)
                args.out.write_text(json.dumps(output, ensure_ascii=False, separators=(",", ":")) + "\n")
        finally:
            browser.close()
    return int(any("failure" in row for row in output["games"]))


if __name__ == "__main__":
    raise SystemExit(main())
