"""Capture the shipped game screens and the isolated Canvas prototype."""

import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import re
from threading import Thread
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

DESIGN = Path(__file__).resolve().parents[1]
ROOT = DESIGN.parents[3]
VIEWPORT = {"width": 844, "height": 390}
FLAGS = [
    "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
    "--no-proxy-server", "--mute-audio", "--disable-background-networking",
    "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1",
]
GAMES = {"soccer": "soccer", "hoops": "streetSlam"}


class LocalHandler(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".mjs": "text/javascript",
        ".wasm": "application/wasm",
    }

    def log_message(self, *_):
        pass

    def copyfile(self, source, outputfile):
        try:
            super().copyfile(source, outputfile)
        except (ConnectionAbortedError, ConnectionResetError, BrokenPipeError):
            pass


class LocalServer(ThreadingHTTPServer):
    request_queue_size = 128


def open_context(browser, origin):
    context = browser.new_context(
        viewport=VIEWPORT, has_touch=True, is_mobile=True, device_scale_factor=1,
        service_workers="block",
    )
    page = context.new_page()
    page.set_default_timeout(90000)
    audit = {"errors": [], "httpErrors": [], "externalBlocked": [], "wasmRequests": []}

    def block_external(route):
        parsed = urlsplit(route.request.url)
        audit["externalBlocked"].append(f"{parsed.scheme}://{parsed.netloc}{parsed.path}")
        route.abort()

    context.route(re.compile(rf"^(?!{re.escape(origin)}/)https?://"), block_external)
    page.on("request", lambda request: audit["wasmRequests"].append(urlsplit(request.url).path)
            if urlsplit(request.url).path.endswith(".wasm") else None)
    page.on("pageerror", lambda error: audit["errors"].append(str(error).splitlines()[0]))
    page.on("console", lambda message: audit["errors"].append(message.text.splitlines()[0])
            if message.type == "error" else None)
    page.on("response", lambda response: audit["httpErrors"].append(
        [response.status, urlsplit(response.url).path]
    ) if response.status >= 400 else None)
    return context, page, audit


SNAPSHOT = """() => {
  const session = __island.games.current.session;
  const snapshot = session.snapshot ?? session.state ?? session.debug?.engine?.snapshot?.();
  const s = typeof snapshot === 'function' ? snapshot.call(session) : snapshot;
  const view = session.debug?.view;
  const canvas = document.querySelector('.game-screen canvas');
  const gl = view?.renderer?.getContext?.() ?? canvas?.getContext('webgl2');
  const ext = gl?.getExtension('WEBGL_debug_renderer_info');
  const shown = view?.screenPoint ? view.metrics()?.ballPosition : s?.ball;
  const ball = shown && view && (view.screenPoint ?? view.project)?.(shown.x, shown.y, shown.z);
  const box = canvas?.getBoundingClientRect();
  return {
    phase: s?.phase, elapsed: s?.elapsed, score: s?.score,
    controlled: s?.controlled, owner: s?.ball?.owner,
    backend: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : null,
    view: [innerWidth, innerHeight, devicePixelRatio],
    canvas: canvas && [canvas.width, canvas.height],
    approximateBall: ball && box && {x: ball.x + box.left, y: ball.y + box.top},
    calls: view?.renderer?.info.render.calls ?? s?.renderMetrics?.calls,
    triangles: view?.renderer?.info.render.triangles ?? s?.renderMetrics?.triangles,
  };
}"""


def baseline(browser, origin, game, prefix, out):
    context, page, audit = open_context(browser, origin)
    search = "?dev=1&quality=2&autoIdleMs=86400000"
    try:
        page.goto(f"{origin}/workout/island/{search}", wait_until="domcontentloaded")
        page.wait_for_function("() => Boolean(window.__island)", timeout=45000, polling=250)
        page.evaluate("""() => {
          const {engine, ui, games} = __island;
          engine.setAvatar({name:'בדיקה', created:true});
          engine.skipTutorial();
          games.sound.setMuted(true);
          ui.closeModal();
        }""")
        page.evaluate("""id => {
          const {engine, games} = __island;
          if (!engine.state.instructionsSeen.includes(id)) engine.state.instructionsSeen.push(id);
          games.launch(id, undefined, 1);
        }""", game)
        page.wait_for_function("""id => document.querySelector('.game-screen')?.dataset.game === id
          && Boolean(__island.games.current?.session)""", arg=game)
        page.wait_for_function("""() => {
          const s = __island.games.current.session;
          return s.ready || s.debug?.view || s.snapshot?.renderMetrics?.calls > 0;
        }""", polling=400)
        page.wait_for_timeout(9500)
        data = []
        for index, key in enumerate([None, "ArrowRight", "ArrowUp"], 1):
            if key:
                page.keyboard.down(key)
                page.wait_for_timeout(1450)
                page.keyboard.up(key)
                page.wait_for_timeout(350)
            shot = f"{prefix}-baseline-{index}.png"
            state = page.evaluate(SNAPSHOT)
            page.screenshot(path=str(out / shot), timeout=90000)
            data.append({"shot": shot, "input": key, **state})
        frame_times = page.evaluate("""async () => {
          const values = [];
          let last = await new Promise(requestAnimationFrame);
          for (let i = 0; i < 32; i++) {
            const now = await new Promise(requestAnimationFrame);
            if (i >= 8) values.push(now - last);
            last = now;
          }
          return values;
        }""")
        return {"query": search, "frames": data, "rafMs": frame_times, **audit}
    except Exception:
        print(json.dumps(audit, ensure_ascii=True), flush=True)
        print(page.evaluate("() => ({url: location.pathname, query: location.search,"
                            " app: !!window.__island, text: document.body?.innerText.slice(0,250)})"),
              flush=True)
        raise
    finally:
        context.close()


def prototype(browser, origin, out):
    context, page, audit = open_context(browser, origin)
    prefix = f"{origin}/" + DESIGN.relative_to(ROOT).as_posix() + "/prototype.html"
    try:
        results = {}
        for sport in GAMES:
            for enabled in (0, 1):
                query = f"?sport={sport}&capture=1" + ("&ballLocator=1" if enabled else "")
                page.goto(prefix + query, wait_until="domcontentloaded")
                page.wait_for_function("() => window.benchmark?.ready")
                name = f"{sport}-prototype-{'after' if enabled else 'before'}.png"
                page.screenshot(path=str(out / name))
            results[sport] = page.evaluate("() => benchmark.measure()")
        return {"timing": results, **audit}
    finally:
        context.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", choices=["baseline", "prototype"])
    parser.add_argument("--chrome", type=Path, required=True)
    parser.add_argument("--out", type=Path, default=DESIGN / "verification")
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    handler = partial(LocalHandler, directory=str(ROOT))
    with LocalServer(("127.0.0.1", 0), handler) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        origin = f"http://127.0.0.1:{server.server_port}"
        try:
            with sync_playwright() as playwright:
                browser = playwright.chromium.launch(executable_path=str(args.chrome), args=FLAGS)
                result = {"chromium": browser.version, "viewport": VIEWPORT}
                if args.mode == "baseline":
                    for prefix, game in GAMES.items():
                        result[prefix] = baseline(browser, origin, game, prefix, args.out)
                        print(prefix, len(result[prefix]["frames"]), "frames", flush=True)
                else:
                    result.update(prototype(browser, origin, args.out))
                browser.close()
        finally:
            server.shutdown()
    (args.out / f"{args.mode}.json").write_text(
        json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )


if __name__ == "__main__":
    main()
