"""Offline, counterbalanced frame timing and paired captures with local Chromium."""
import argparse
import base64
import json
import mimetypes
import os
import shutil
import subprocess
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[5]
PACK = Path(__file__).resolve().parents[1]
PROBE = "/" + (PACK / "tools/probe.html").relative_to(ROOT).as_posix()
BASE = "589b632ee2de36de772a72ce31e38a1010d3abf5"


def replace_once(source, target, value):
    if source.count(target) != 1:
        raise ValueError(f"Fixture anchor changed: {target}")
    return source.replace(target, value)


def response_fixture(name, source):
    if name == "hoops-view.mjs":
        source = replace_once(source, "if(!models)models=await replaceArenaAssets(arena,dyn,court,arenaOptions);", """
          if (!models) {
            const {ballTexture} = await import('./hoops-textures.mjs');
            const ball = new THREE.Mesh(new THREE.SphereGeometry(court.ballR, 28, 20),
              new THREE.MeshStandardMaterial({map: ballTexture(512), roughness: .58, envMapIntensity: .7}));
            ball.castShadow = quality >= 1;
            models = {ball, venue:'procedural buildArena (review fixture)', baked:[], dispose(){}};
          }
        """)
        return replace_once(source, "return {setPaused(value)", """
          const covers = [
            arena.getObjectByName('stands'), arena.getObjectByName('court'),
            arena.getObjectByName('arena-fixtures'), crowd?.mesh,
            ...dyn.nets.map(n=>n.mesh),
            ...arena.children.filter(o=>o.material?.map===dyn.led),
          ].filter(Boolean);
          return {arenaArtFixture:{covered:()=>covers},setPaused(value)
        """)
    if name == "soccer-view.mjs":
        source = replace_once(source, "const goalWhite=config.view.designScene===false?white:track(white.clone())",
                              "const goalWhite=track(white.clone())")
        return replace_once(source, "return {ready,render,qualitySample", """
          const fixturePitch = fallbackStadiumObjects.find(o=>o.geometry?.type==='PlaneGeometry' &&
            o.geometry.parameters.width===config.pitch.length && o.geometry.parameters.height===config.pitch.width);
          const arenaArtFixture = {kit, gameLines, planarFallback:fixturePitch,
            setSide(side){stadium.update(side);surround.update(side);},
            covered:()=> [
              ...fallbackStadiumObjects.filter(o=>o.renderOrder!==-1000 && !(
                o.geometry?.type==='PlaneGeometry' && o.geometry.parameters.width>config.pitch.length)),
              ...surround.root.children.slice(2),
              ...Object.values(crowd.parts),
              kit.root.getObjectByName('soccer-v24-turf'),kit.root.getObjectByName('soccer-v24-nets')
            ]};
          return {arenaArtFixture,ready,render,qualitySample
        """)
    if name == "soccer-crowd.mjs":
        return replace_once(source, "return {get count(){return count;}", "return {parts,get count(){return count;}")
    return source


class LocalFiles(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def log_message(self, *args):
        pass

    def do_GET(self):
        file = Path(self.translate_path(self.path)).resolve()
        if not file.is_relative_to(ROOT) or file.suffix == ".wasm" or file.name.startswith("draco_decoder"):
            self.send_error(403)
            return
        if file.parent == ROOT / "workout/island/minigames" and file.name in (
                "hoops-view.mjs", "soccer-view.mjs", "soccer-crowd.mjs"):
            body = response_fixture(file.name, file.read_text()).encode()
            self.send_response(200)
            self.send_header("Content-Type", "text/javascript")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        if file.is_file():
            super().do_GET()
        else:
            self.send_error(404)


def run(args, origin):
    sports = [args.sport] if args.sport else ["soccer", "hoops"]
    flags = dict(soccerCrowd3d=0, soccerReferee=0, soccerShow=0, soccerTier=0,
                 hoopsV8=0, hoopsV5=0, hoopsV4=0, hoopsShow=0, hoopsCrowd3d=0, hoopsReferee=0)
    order = ["before", "mid", "high", "high", "mid", "before"]
    result = {"base": BASE, "flags": flags,
              "method": "Warmed frozen frames, synchronous 1x1 RGBA readPixels, counterbalanced",
              "samplesPerBlock": args.samples, "passes": args.passes, "games": {}, "errors": [], "blocked": []}
    mimetypes.add_type("text/javascript", ".mjs")

    def route(request):
        target = urlsplit(request.request.url)
        forbidden = target.path.endswith(".wasm") or "draco_decoder" in target.path
        if f"{target.scheme}://{target.netloc}" != origin or forbidden:
            result["blocked"].append(request.request.url)
            request.abort()
        else:
            request.continue_()

    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH") or shutil.which("chromium"),
                                     args=["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader",
                                           "--enable-unsafe-swiftshader"])
        result["browser"] = browser.version
        for sport in sports:
            context = browser.new_context(viewport={"width": 844, "height": 390}, device_scale_factor=1,
                                          service_workers="block")
            context.add_init_script("Object.defineProperty(globalThis, 'WebAssembly', {value:undefined})")
            context.route("**/*", route)
            page = context.new_page()
            page.on("pageerror", lambda error: result["errors"].append(str(error)))
            page.on("console", lambda msg: print(sport, msg.type, msg.text, flush=True)
                    if msg.type in ("error", "warning") and "ReadPixels" not in msg.text else None)
            page.on("response", lambda res: result["errors"].append(f"{res.status} {res.url}") if res.status >= 400 else None)
            params = "&".join(f"{key}={v}" for key, v in flags.items())
            page.goto(f"{origin}{PROBE}?sport={sport}&arenaArt=1&{params}", wait_until="domcontentloaded")
            page.wait_for_function("window.probe || false", timeout=60000)
            variant = page.evaluate("({gpu:probe.gpu,load:probe.report(),animation:probe.animationCheck()})")
            variant["scenes"] = []
            result["games"][sport] = variant
            assert variant["animation"]["moving"] > .02
            assert all(variant["animation"][k] == 0 for k in ["wrongEnd", "reducedMotion", "restored"])
            for index in range(1 if args.smoke else 6):
                scene = page.evaluate("index => probe.prepare(index)", index)
                scene["blocks"] = []
                scene["captures"] = {}
                for level in ["before", "mid", "high"]:
                    page.evaluate("level => {probe.setVariant(level);return probe.sample(2)}", level)
                    data = page.evaluate("probe.capture()")
                    filename = f"{sport}-{index + 1:02d}-{level}.png"
                    (args.out / filename).write_bytes(base64.b64decode(data))
                    scene["captures"][level] = filename
                for pair in range(args.passes):
                    sequence = order if (index + pair) % 2 == 0 else ["high", "mid", "before", "before", "mid", "high"]
                    for level in sequence:
                        page.evaluate("level => probe.setVariant(level)", level)
                        measure = page.evaluate("n => probe.sample(n)", args.samples)
                        scene["blocks"].append({"level": level, **measure})
                variant["scenes"].append(scene)
                (args.out / "measurements.json").write_text(json.dumps(result, indent=2) + "\n")
                means = {}
                for level in ["before", "mid", "high"]:
                    values = [v for block in scene["blocks"] if block["level"] == level for v in block["samples"]]
                    means[level] = round(sum(values) / len(values), 2)
                print(sport, index + 1, scene["name"], means, flush=True)
            page.evaluate("probe.dispose()")
            context.close()
        browser.close()
    assert not result["errors"], result["errors"]
    assert not result["blocked"], result["blocked"]


if __name__ == "__main__":
    cli = argparse.ArgumentParser()
    cli.add_argument("--out", type=Path, required=True)
    cli.add_argument("--samples", type=int, default=3, choices=range(1, 11))
    cli.add_argument("--passes", type=int, default=2, choices=range(1, 6))
    cli.add_argument("--sport", choices=["soccer", "hoops"])
    cli.add_argument("--smoke", action="store_true")
    args = cli.parse_args()
    unchanged = subprocess.run(
        ["git", "diff", "--quiet", BASE, "--", "workout/island",
         f":!{PACK.relative_to(ROOT).as_posix()}"],
        cwd=ROOT, check=False,
    )
    if unchanged.returncode:
        cli.error("Run this fixture against its pinned game base")
    args.out.mkdir(parents=True, exist_ok=True)
    with ThreadingHTTPServer(("127.0.0.1", 0), LocalFiles) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            run(args, f"http://127.0.0.1:{server.server_port}")
        finally:
            server.shutdown()
