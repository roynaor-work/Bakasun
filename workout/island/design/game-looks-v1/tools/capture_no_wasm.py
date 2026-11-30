"""Capture gameplay effects with file-backed requests and WebAssembly blocked."""
import argparse
from hashlib import sha256
from importlib.metadata import version
import json
import mimetypes
import subprocess
from pathlib import Path
from urllib.parse import unquote, urlparse

from playwright.sync_api import sync_playwright

from capture import GAMES, INIT_SCRIPT, SIZE

ROOT = Path(__file__).resolve().parents[1]
BASE = "6806a715a5507a62b6e07193e89c91b2519187be"
HOST = "bakasun.test"
ORIGIN = f"http://{HOST}"
TIMEOUT = 90_000
mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("application/javascript", ".mjs")

SETUP_ISLAND_GAME = """id => {
    const {engine, view, data, games} = window.__island;
    view.paused = true;
    engine.setAvatar({name: 'שחקן', created: true});
    engine.skipTutorial();
    data.featureFlags.events = false;
    engine.state.money = 100000;
    if (id === 'alienDefense') {
        let found = false;
        for (let z = 0; z < engine.state.world.size && !found; z++) {
            for (let x = 0; x < engine.state.world.size; x++) {
                if (engine.place('airbase', x, z).ok) { found = true; break; }
            }
        }
        if (!found) throw Error('Airbase fixture unavailable');
    } else {
        engine.place('road', 0, 7);
        if (!engine.place('harbor', 0, 8).ok) throw Error('Harbor fixture unavailable');
    }
    games.now = () => 0;
    data.config.minigames[id].render.fallbackFrameMs = 10000;
    games.launch(id, undefined, id === 'navalDuel' ? 3 : 1);
}"""


def intercept(context, repository, events):
    def send(route):
        address = urlparse(route.request.url)
        if address.scheme != "http" or address.netloc != HOST:
            events["external"].add(route.request.url)
            return route.abort()
        if address.path.lower().endswith(".wasm"):
            events["blockedWasm"].add(address.path)
            return route.abort()
        file = (repository / unquote(address.path).lstrip("/")).resolve()
        if not file.is_relative_to(repository) or not file.is_file():
            events["missing"].add(address.path)
            return route.fulfill(status=404, body="")
        content_type = mimetypes.guess_type(file)[0] or "application/octet-stream"
        return route.fulfill(path=file, content_type=content_type)

    context.route("**/*", send)


def shell(page, island_id):
    page.goto(ORIGIN + "/workout/island/index.html?dev=1", wait_until="domcontentloaded")
    page.wait_for_function("() => Boolean(window.__island?.games)", polling=200)
    page.evaluate(SETUP_ISLAND_GAME, island_id)
    page.wait_for_function("""() => {
        const scene = document.querySelector('.game-screen');
        const session = window.__island.games.current?.session;
        return scene?.dataset.starting === 'false' && session?.snapshot.renderMetrics?.playerLoaded;
    }""", polling=200)


def aliens(page):
    shell(page, GAMES["aliens"])
    page.wait_for_function("() => __island.games.current.session.snapshot.time >= 2.3", polling=100)
    page.keyboard.down("Space")
    page.wait_for_function("""() => {
        const s = __island.games.current.session.snapshot;
        return s.regularFired >= 2;
    }""", polling=75)
    return page.evaluate("""() => {
        const s = __island.games.current.session.snapshot;
        return {stage:1, wave:s.wave, time:s.time, shots:s.regularFired, visibleEnemies:s.aliens.filter(e=>e.y>0).length,
                render:s.renderMode, models:s.renderMetrics.models};
    }""")


def naval(page):
    shell(page, GAMES["naval-battle"])
    page.wait_for_function("() => __island.games.current.session.snapshot.time >= .4", polling=100)
    button = page.locator("#shoot").bounding_box()
    cursor = {"x": button["x"] + button["width"] / 2, "y": button["y"] + button["height"] / 2}
    touch = page.context.new_cdp_session(page)
    touch.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [cursor]})
    page.wait_for_function("() => __island.games.current.session.snapshot.aiming", polling=75, timeout=20_000)
    touch.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    page.wait_for_function("""() => {
        const s = __island.games.current.session.snapshot;
        return s.fired >= 1 && s.ball.active;
    }""", polling=75, timeout=20_000)
    return page.evaluate("""() => {
        const s = __island.games.current.session.snapshot;
        return {stage:3, time:s.time, shots:s.fired, flight:s.ball.active,
                render:s.renderMode, models:s.renderMetrics.models};
    }""")


def boar(page):
    page.goto(ORIGIN + "/workout/island/minigames/boar-island/index.html?qa=1&island=1",
              wait_until="domcontentloaded")
    page.wait_for_function("() => window.__boarIsland?.ready && Boolean(window.__boar)", polling=200)
    return page.evaluate("""() => {
        __boarIsland.setMuted(true);
        __boar.hold(true);
        __boar.start(1);
        __boar.sim(17);
        const targets = __boar.view().targets.length;
        __boar.frost();
        __boar.hold(false);
        return new Promise(resolve => {
            requestAnimationFrame(() => {
                __boar.hold(true);
                resolve({stage:1, targets, time:__boarIsland.snapshot.time,
                         frostOpacity:Number(document.getElementById('frost-veil').style.opacity),
                         render:'three'});
            });
        });
    }""")


def capture(browser, capture_game, game, repository, output):
    events = {"external": set(), "blockedWasm": set(), "missing": set(), "pageErrors": set()}
    with browser.new_context(viewport=SIZE, device_scale_factor=1, is_mobile=True, has_touch=True,
                             service_workers="block", reduced_motion="reduce") as context:
        intercept(context, repository, events)
        context.add_init_script(INIT_SCRIPT + "\nReflect.deleteProperty(globalThis, 'WebAssembly');")
        page = context.new_page()
        page.set_default_timeout(TIMEOUT)
        page.on("pageerror", lambda error: events["pageErrors"].add(str(error)))
        state = capture_game(page)
        assert page.evaluate("() => typeof WebAssembly === 'undefined'"), game
        assert page.evaluate("() => [innerWidth, innerHeight]") == [844, 390], game
        assert state["render"] == "three", state
        path = output / f"{game}.png"
        page.screenshot(path=path, timeout=TIMEOUT)
        print(game, state, flush=True)
    # The legacy optional decoder rejects when its API is disabled. Keep the
    # rejection in the report. The checked three-dimensional scene still runs.
    decoder_errors = {"Alpine Draco requires WebAssembly", "Basketball Draco requires WebAssembly"}
    unexpected = events["pageErrors"] - decoder_errors
    if game == "boar-island" and (state["targets"] == 0 or state["frostOpacity"] != 1):
        raise RuntimeError(f"Freeze was not visible: {state}")
    if events["external"] or events["missing"] or unexpected:
        raise RuntimeError(f"{game}: {events}")
    return {"file": path.name, "bytes": path.stat().st_size, "sha256": sha256(path.read_bytes()).hexdigest(),
            "state": state, **{key: sorted(value) for key, value in events.items()}}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("repository", type=Path, help="Local checkout at the package's base commit")
    parser.add_argument("output", type=Path)
    parser.add_argument("--game", choices=GAMES)
    parser.add_argument("--chromium", default="/usr/bin/chromium")
    args = parser.parse_args()
    repository = args.repository.resolve()
    package = ROOT.relative_to(ROOT.parents[3]).as_posix()
    subprocess.run(["git", "diff", "--quiet", BASE, "--", "workout/island", f":!{package}"],
                   cwd=repository, check=True)
    args.output.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as playwright, playwright.chromium.launch(
        executable_path=args.chromium,
        args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
              "--js-flags=--no-expose-wasm", "--mute-audio", "--disable-background-networking"],
    ) as browser:
        report = {"baseCommit": BASE, "chromium": browser.version, "playwright": version("playwright"),
                  "viewport": SIZE, "webAssembly": "unavailable", "transport": "Playwright route.fulfill from disk",
                  "games": {}}
        for game, action in (("aliens", aliens), ("naval-battle", naval), ("boar-island", boar)):
            if args.game is None or args.game == game:
                report["games"][game] = capture(browser, action, game, repository, args.output)
        (args.output / "capture.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
