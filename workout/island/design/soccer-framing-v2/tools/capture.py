"""Reproduce the 844x390 comparison with a local Chromium and Python Playwright."""

import argparse
import csv
import hashlib
import json
import mimetypes
from pathlib import Path
from urllib.parse import unquote, urlsplit

from playwright.sync_api import sync_playwright

DESIGN = Path(__file__).resolve().parents[1]
PACKAGE = "/workout/island/design/soccer-framing-v2/"
VIEW = "/workout/island/minigames/soccer-view.mjs"
ORIGIN = "http://localhost"
# The shipped goal presentation owns the camera for a moment. Capture goal last.
FRAMES = ("opening", "attack", "shot", "defense", "goal")
ARMS = {
    "before": "",
    "off": "&soccerFraming=0",
    "stock-v2": "&soccerFraming=2",
    "previous": "&labProfile=previous",
    "near": "&soccerFraming=2",
    "wide": "&soccerFraming=2&labProfile=wide",
}


def instrument(source):
    """Attach only to responses in this test browser, with exact version anchors."""
    def insert(anchor, body, *, after=False):
        nonlocal source
        if source.count(anchor) != 1:
            raise ValueError(f"Render hook anchor changed: {anchor}")
        source = source.replace(anchor, anchor + body if after else body + anchor, 1)

    insert("  function render(s,dt=0,frameMs=0) {",
           "  const framingLab=startLab({T,canvas,camera,ballRoot,config,scene});\n"
           "  let lastLabFixture=null;\n")
    insert("  function render(s,dt=0,frameMs=0) {",
           "\n    if(framingLab.fixture!==lastLabFixture){lastLabFixture=framingLab.fixture;cameraState=null;}\n"
           "    s=framingLab.fixture||s;", after=True)
    insert("if(director)director.apply(camera,s,dt,null);",
           "\n    const labArea=playArea?.()||{x:0,y:0,width:lastWidth,height:lastHeight};\n"
           "    const labFocus=framingLab.apply(s,dt);", after=True)
    source = source.replace("directorProbe=director?new T.Vector3():null", "directorProbe=new T.Vector3()", 1)
    source = source.replace("ballProjection=director?", "ballProjection=(director||labFocus)?", 1)
    source = source.replace("playerProjection=director?", "playerProjection=(director||labFocus)?", 1)
    source = source.replace("liveTarget[0]=director?director.pose.target.x:cameraState.x", "liveTarget[0]=labFocus?.x??(director?director.pose.target.x:cameraState.x)", 1)
    source = source.replace("liveTarget[2]=director?director.pose.target.z:cameraState.z", "liveTarget[2]=labFocus?.z??(director?director.pose.target.z:cameraState.z)", 1)
    insert("    if(poseMode==='split'&&poseFocus!==null){",
           "    framingLab.draw(s,labArea,{replaying:Boolean(show?.replaying||replay.active),markers});\n"
           "    if(framingLab.fixture&&!framingLab.shot)framingLab.collect(s,labArea);\n")
    insert("dispose(){if(disposed)return;disposed=true;ballFeel?.dispose();",
           "framingLab.dispose();", after=True)
    return f"import {{startLab}} from '{PACKAGE}tools/lab.mjs?v=island-v2-20261107-37';\n" + source


STAGE = """([name, mirrored]) => {
  const session = __island.games.current.session;
  session.setPaused(true);
  const {state} = __frameLab.stage(name, mirrored);
  const live = session.debug.model.getState();
  live.phase = state.phase;
  live.attackDir = state.attackDir;
  live.mode = state.mode;
  live.score.splice(0, 2, ...state.score);
  return { phase: state.phase, score: state.score };
}"""


def arm(browser, label, root, previous, out, timing=False):
    context = browser.new_context(
        viewport={"width": 844, "height": 390}, device_scale_factor=1, has_touch=True,
        is_mobile=True, reduced_motion="reduce", service_workers="block",
    )
    audit = {"external": [], "wasmBlocked": [], "httpErrors": [], "pageErrors": []}
    base_view = (root / VIEW.removeprefix("/")).read_text(encoding="utf-8")
    patched_view = instrument(base_view)
    session_path = "/workout/island/minigames/soccer-session.mjs"

    def serve(route):
        url = urlsplit(route.request.url)
        path = unquote(url.path)
        if f"{url.scheme}://{url.netloc}" != ORIGIN:
            audit["external"].append(f"{url.scheme}://{url.netloc}")
            return route.abort()
        if path.lower().endswith(".wasm"):
            audit["wasmBlocked"].append(path)
            return route.abort()
        if path == VIEW:
            body = base_view if label == "stock-v2" else patched_view
            return route.fulfill(body=body, content_type="text/javascript; charset=utf-8")
        if path == session_path and label != "stock-v2":
            body = (root / path.removeprefix("/")).read_text(encoding="utf-8")
            anchor = "if(hud>=.1){hud=0;updateHud();}"
            if body.count(anchor) != 1:
                raise ValueError("Fixture HUD anchor changed")
            body = body.replace(anchor, "if(hud>=.1||globalThis.__frameLab?.fixture){hud=0;updateHud();}", 1)
            return route.fulfill(body=body, content_type="text/javascript; charset=utf-8")
        if path == PACKAGE + "tools/previous-proposal.mjs" and previous is not None:
            return route.fulfill(body=previous.read_bytes(), content_type="text/javascript")
        directory = DESIGN if path.startswith(PACKAGE) else root
        relative = path.removeprefix(PACKAGE if directory == DESIGN else "/")
        file = (directory / relative).resolve()
        if not file.is_relative_to(directory):
            return route.fulfill(status=403, body="")
        if file.is_dir():
            file = file / "index.html"
        if not file.is_file():
            return route.fulfill(status=404, body="")
        kind = "text/javascript" if file.suffix == ".mjs" else mimetypes.guess_type(file.name)[0]
        return route.fulfill(path=str(file), content_type=kind or "application/octet-stream")

    context.route("**/*", serve)
    context.add_init_script("Object.defineProperty(globalThis,'WebAssembly',{value:undefined,writable:false,configurable:false});")
    page = context.new_page()
    page.set_default_timeout(90000)
    page.on("pageerror", lambda error: audit["pageErrors"].append(str(error).splitlines()[0]))
    page.on("response", lambda response: audit["httpErrors"].append(
        [response.status, urlsplit(response.url).path]) if response.status >= 400 else None)
    query = "?dev=1&soccerTier=2&autoIdleMs=86400000" + ARMS[label]
    try:
        page.goto(f"{ORIGIN}/workout/island/{query}", wait_until="domcontentloaded")
        page.wait_for_function("() => Boolean(window.__island)", polling=250)
        page.evaluate("""async () => {
          const {engine, ui, games} = __island;
          engine.setAvatar({name:'בדיקה', created:true});
          engine.skipTutorial();
          games.sound.setMuted(true);
          ui.closeModal();
          if (!engine.state.instructionsSeen.includes('soccer')) engine.state.instructionsSeen.push('soccer');
          await games.launch('soccer', undefined, 1, undefined, {attempts: 0, lite: false, howToDone: true});
        }""")
        page.wait_for_function("() => Boolean(__island.games.current?.session?.ready)", polling=300, timeout=25000)
        runtime = page.evaluate("""() => {
          const {view} = __island.games.current.session.debug;
          return { report: view.report(), director: view.director, wasm: typeof WebAssembly,
            viewport: [innerWidth, innerHeight, devicePixelRatio], metrics: view.metrics() };
        }""")
        assert "SwiftShader" in runtime["report"]["gpu"], runtime["report"]
        assert runtime["wasm"] == "undefined", runtime["wasm"]
        assert runtime["viewport"] == [844, 390, 1], runtime["viewport"]
        if label == "stock-v2":
            assert not runtime["director"]["enabled"]
            return {"query": query, "runtime": runtime, "audit": audit}
        page.evaluate("() => __frameLab.priorReady")
        assert page.evaluate("() => __frameLab.active") == (label in ("near", "wide", "previous"))
        if not timing and label != "off":
            # The product's no-Draco notice naturally expires. Wait rather than hide it with lab CSS.
            page.locator(".soccer-load-note").wait_for(state="hidden", timeout=20000)
        if timing:
            samples = {}
            for frame in ("opening", "attack", "defense"):
                page.evaluate(STAGE, [frame, False])
                page.wait_for_function("() => __frameLab.shot", polling=50)
                samples[frame] = page.evaluate("""() => {
                  const {view, model} = __island.games.current.session.debug;
                  const gl = view.renderer.getContext();
                  const times = [];
                  for (let i = 0; i < 22; i++) {
                    const start = performance.now();
                    view.render(model.getState(), 0);
                    gl.finish();
                    if (i >= 8) times.push(performance.now() - start);
                  }
                  return { ms: times, calls: view.renderer.info.render.calls,
                    triangles: view.renderer.info.render.triangles };
                }""")
            return {"query": query, "samples": samples, "audit": audit}
        shots = []
        variants = [(frame, False) for frame in FRAMES] if label != "off" else []
        if label == "near":
            variants.insert(-1, ("defense", True))
        for name, mirrored in variants:
            state = page.evaluate(STAGE, [name, mirrored])
            data = page.wait_for_function("() => __frameLab.shot", polling=50).json_value()
            image_name = f"{name}-{'mirrored' if mirrored else label}.jpg"
            page.screenshot(path=out / image_name, type="jpeg", quality=91, animations="disabled")
            shots.append({**data, "image": image_name, "score": state["score"]})
        trace = page.evaluate("() => __frameLab.trace()") if label in ("before", "off") else []
        return {"query": query, "runtime": runtime, "audit": audit, "shots": shots, "trace": trace}
    except Exception:
        print(json.dumps(audit, ensure_ascii=True), flush=True)
        print(json.dumps(page.evaluate("""() => {
          const current = window.__island?.games.current;
          const session = current?.session;
          return { screen: document.querySelector('.game-screen')?.outerHTML.slice(0,500),
            text: document.body.innerText.slice(-500), lab: Boolean(window.__frameLab),
            fail: session?.loadFailed, report: session?.debug?.view?.report() };
        }"""), ensure_ascii=True), flush=True)
        raise
    finally:
        context.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=DESIGN.parents[3])
    parser.add_argument("--chrome", type=Path, help="Path to installed Chrome or Chromium")
    parser.add_argument("--previous", type=Path, help="Unmodified proposal from the old branch")
    parser.add_argument("--out", type=Path, default=DESIGN / "verification")
    parser.add_argument("--arms", default="before,off,stock-v2,previous,near,wide")
    parser.add_argument("--timing", action="store_true", help="Measure frame time in two orders instead of taking photos")
    args = parser.parse_args()
    root, out = args.root.resolve(), args.out.resolve()
    out.mkdir(parents=True, exist_ok=True)
    arms = ["before", "near", "near", "before"] if args.timing else args.arms.split(",")
    if "previous" in arms and not args.previous:
        parser.error("--previous is required for the previous arm")
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=args.chrome, args=[
            "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-proxy-server",
            "--disable-background-networking", "--host-resolver-rules=MAP * ~NOTFOUND",
            "--js-flags=--no-expose-wasm",
        ])
        capture = {"chromium": browser.version, "arms": {}}
        if args.timing:
            timings = []
            for label in arms:
                timings.append({"arm": label, **arm(browser, label, root, None, out, timing=True)})
                print("timing", label, flush=True)
            (out / "timing.json").write_text(json.dumps(timings, indent=2) + "\n", encoding="utf-8")
            browser.close()
            return
        if args.previous:
            capture["previousSha256"] = hashlib.sha256(args.previous.read_bytes()).hexdigest()
        for label in arms:
            capture["arms"][label] = arm(browser, label, root, args.previous, out)
            print(label, len(capture["arms"][label].get("shots", [])), flush=True)
        browser.close()
    if "before" in arms and "off" in arms:
        before = capture["arms"]["before"]["trace"]
        off = capture["arms"]["off"]["trace"]
        assert len(before) == 50 and before == off
        capture["hash"] = hashlib.sha256(json.dumps(before, sort_keys=True).encode()).hexdigest()
    (out / "browser.json").write_text(json.dumps(capture, indent=2) + "\n", encoding="utf-8")
    rows = [{"arm": label, **row} for label, evidence in capture["arms"].items() for row in evidence.get("shots", [])]
    if rows:
        with (out / "framing.csv").open("w", encoding="utf-8", newline="") as output:
            writer = csv.DictWriter(output, rows[0].keys())
            writer.writeheader()
            writer.writerows(rows)


if __name__ == "__main__":
    main()
