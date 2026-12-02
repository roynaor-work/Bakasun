#!/usr/bin/env python3
"""Verify both URL arms in the real soccer renderer using local route fixtures."""
import argparse
import base64
from io import BytesIO
import json
import mimetypes
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from urllib.parse import unquote, urlsplit

from PIL import Image
from playwright.sync_api import sync_playwright

PACKAGE = Path(__file__).resolve().parents[1]
ROOT = PACKAGE.parents[3]
ISLAND = "workout/island/"
WIRE = "362de45a3641228a94f86612c1bbd106449e6186"
BEFORE = "8675940321e145ed8112a53e373fc0f0dfea35fc"
OLD_PACKAGE = ISLAND + "design/camera-framing-tune-v1/"
HARNESS = ISLAND + "tools/wire-camera/harness.mjs"
PAGE = ISLAND + "tools/wire-camera/index.html"
METRICS = (PACKAGE / "tools/browser-metrics.mjs").relative_to(ROOT).as_posix()
ORIGIN = "http://framing-test.invalid"
WIDTH, HEIGHT = 844, 390
QUERY = ("soccerShow=0&soccerCrowd3d=0&soccerReferee=0&soccerTier=1&soccerV8=0&"
         "soccerPitchAssets=0&soccerFxV1=0&soccerChars=athlete-old&cameraDirector=1&cameraDirectorTune=1")
FLAGS = [
    "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
    "--disable-background-networking", "--mute-audio", "--no-proxy-server",
    "--host-resolver-rules=MAP * ~NOTFOUND",
]


def git_file(ref, name):
    return subprocess.check_output(["git", "show", f"{ref}:{name}"], cwd=ROOT)


def replace_once(source, old, new):
    if source.count(old) != 1:
        raise ValueError(f"Harness source changed at {old!r}")
    return source.replace(old, new)


def browser_sources():
    options = ("seconds=8,warm=2,shots=[],keepFrames=false", "seconds=8,warm=2,shots=[],keepFrames=false,restartType=null")
    no_replay = ("designScene:false,preserveDrawingBuffer:true",
                 "designScene:false,designReplay:false,preserveDrawingBuffer:true")
    force = ("model.update(dt,soccerInput(slot.t));",
             """if (restartType && slot.slot === 241) {
                 const x=restartType==='corner'?52.4:36, z=restartType==='corner'?33.9:8;
                 if (model.getState().phase!=='playing') throw Error('Expected live play before test restart');
                 model.restartAt(restartType,0,x,z);
               }
               model.update(dt,soccerInput(slot.t));""")
    measure = ("bodies:JSON.stringify(bodies),phase:st.phase",
               "drawnBall:view.metrics().ballPosition,bodies:JSON.stringify(bodies),phase:st.phase,restart:st.restart?.type")
    code = git_file(WIRE, HARNESS).decode()
    for old, new in (options, no_replay, force, measure):
        code = replace_once(code, old, new)
    overrides = {HARNESS: code.encode(), PAGE: git_file(WIRE, PAGE)}
    for name in ("soccer-view", "frame-pacing-wire", "frame-pacing", "camera-director",
                 "camera-director-geometry", "camera-director-adapters"):
        path = ISLAND + f"minigames/{name}.mjs"
        overrides[path] = git_file(WIRE, path)
    path = ISLAND + "minigames/camera-director-wire.mjs"
    with TemporaryDirectory(prefix="framing-browser-") as scratch:
        wire = Path(scratch, path)
        wire.parent.mkdir(parents=True)
        wire.write_bytes(git_file(WIRE, path))
        for patch in (git_file(BEFORE, OLD_PACKAGE + "tools/patches/director.patch"),
                      (PACKAGE / "tools/director.patch").read_bytes()):
            for check in (["--check"], []):
                subprocess.run(["git", "apply", *check, "-"], cwd=scratch, input=patch, check=True)
        overrides[path] = wire.read_bytes()
    overrides[ISLAND + "minigames/camera-director-framing-tune.mjs"] = git_file(
        BEFORE, OLD_PACKAGE + "camera-director-framing-tune.mjs")
    name = "camera-director-soccer-framing-v2.mjs"
    overrides[ISLAND + "minigames/" + name] = (PACKAGE / name).read_bytes()
    return overrides


def run_arm(browser, overrides, mode, phase, out):
    requested, blocked, errors = set(), set(), []
    query = f"{QUERY}&soccerFraming={mode}"
    context = browser.new_context(viewport={"width": WIDTH, "height": HEIGHT},
                                  device_scale_factor=1, offline=True, service_workers="block")

    def route_file(route):
        url = urlsplit(route.request.url)
        name = unquote(url.path).lstrip("/")
        path = (ROOT / name).resolve()
        if (url.scheme, url.netloc) != ("http", "framing-test.invalid") or not path.is_relative_to(ROOT) or name.endswith(".wasm"):
            blocked.add(route.request.url)
            route.abort()
            return
        requested.add(name)
        body = overrides.get(name)
        if body is None and not path.is_file():
            route.fulfill(status=404, body="")
            return
        content = mimetypes.guess_type(name)[0] or "application/octet-stream"
        route.fulfill(status=200, content_type=content, **({"body": body} if body is not None else {"path": path}))

    try:
        context.route("**/*", route_file)
        context.add_init_script("""
          Object.defineProperty(window, 'WebAssembly', {value: undefined});
          const getContext=HTMLCanvasElement.prototype.getContext;
          HTMLCanvasElement.prototype.getContext=function(type,opts){
            return getContext.call(this,type,type.startsWith('webgl')?{...opts,preserveDrawingBuffer:true}:opts);
          };
        """)
        page = context.new_page()
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("response", lambda response: errors.append(f"{response.status} {response.url}") if response.status >= 400 else None)
        page.goto(f"{ORIGIN}/{PAGE}?{query}")
        page.wait_for_function("window.wire?.ready === true", timeout=12000)
        page.set_default_timeout(120000)
        opened = page.evaluate("window.wire.open('soccer')")
        result = page.evaluate("""async ({metrics, restartType}) => {
          const {measure} = await import('/' + metrics);
          return measure(restartType);
        }""", {"metrics": METRICS, "restartType": None if phase == "playing" else phase})
        assert not errors and not blocked, (query, errors, blocked)
        assert opened["director"]["fit"] == ("tune-v1" if mode == 1 else "soccer-v2"), opened
        assert result["summary"]["frames"] >= 30, (phase, result["summary"])
        filename = f"{phase}-v{mode}.jpg"
        image = Image.open(BytesIO(base64.b64decode(result.pop("image").split(",", 1)[1])))
        assert image.size == (WIDTH, HEIGHT)
        image.save(out / filename, quality=92, optimize=True)
        return {"query": query, "offlineFiles": len(requested), "blocked": len(blocked),
                "errors": len(errors), "image": filename, **result}
    finally:
        context.close()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--chromium", default="/usr/bin/chromium")
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    overrides = browser_sources()
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=args.chromium, args=FLAGS)
        pairs = {}
        for phase in ("playing", "corner", "freeKick", "penalty"):
            before = run_arm(browser, overrides, 1, phase, args.out)
            after = run_arm(browser, overrides, 2, phase, args.out)
            for key in ("physicsHash", "eventsHash", "stepHash", "bodyHash"):
                assert before["metadata"][key] == after["metadata"][key], (phase, key)
            assert before["metadata"]["cameraHash"] != after["metadata"]["cameraHash"], phase
            assert before["summary"]["jumps"] == 0 and after["summary"]["jumps"] == 0, phase
            pairs[phase] = {"before": before, "after": after}
            print(phase, before["summary"], after["summary"], flush=True)
        result = {"chromium": browser.version, "viewport": [WIDTH, HEIGHT], "seed": 4242,
                  "forcedRestarts": True, "samePhysicsEventsStepsAndBodyHashes": True, "pairs": pairs}
    (args.out / "browser.json").write_text(json.dumps(result, indent=2) + "\n")


if __name__ == "__main__":
    main()
