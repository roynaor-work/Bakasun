#!/usr/bin/env python3
"""Real wired Three.js views, served entirely by offline Playwright routes."""
import argparse
import base64
from io import BytesIO
import json
import mimetypes
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from urllib.parse import unquote, urlsplit

from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright

PACKAGE = Path(__file__).resolve().parents[1]
ROOT = PACKAGE.parents[3]
WIRE = "362de45a3641228a94f86612c1bbd106449e6186"
ISLAND = "workout/island/"
DESIGN = PACKAGE.relative_to(ROOT).as_posix() + "/"
HARNESS = ISLAND + "tools/wire-camera/harness.mjs"
PAGE = ISLAND + "tools/wire-camera/index.html"
ORIGIN = "http://camera-fixture.invalid"
FLAGS = [
    "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
    "--disable-background-networking", "--mute-audio", "--no-proxy-server",
    "--host-resolver-rules=MAP * ~NOTFOUND",
]
QUERY = ("hoopsShow=0&soccerShow=0&hoopsCrowd3d=0&soccerCrowd3d=0&hoopsReferee=0"
         "&soccerReferee=0&soccerTier=1&soccerV8=0&soccerFxV1=0&"
         "soccerChars=athlete-old&cameraDirector=1")
CAPTURE = """
function captureVariants(scene, camera, draw, canvas) {
  const kit = scene.getObjectByName('soccer-v24-turf');
  const old = scene.children.find(o => o.isMesh && o.material?.customProgramCacheKey?.() === 'soccer-turf-world-mowing-v1');
  const sun = scene.children.find(o => o.isDirectionalLight && o.castShadow);
  if (!kit || !old || !sun) throw new Error('Expected visible turf pair and sun');
  const map = sun.shadow, results = {};
  const original = {bias:map.bias, normalBias:map.normalBias, cast:sun.castShadow, old:old.visible, kit:kit.visible};
  function take(name) { draw(scene,camera); results[name]=canvas.toDataURL('image/png'); }
  take('before');
  sun.castShadow=false; take('map-off'); sun.castShadow=original.cast;
  map.bias=-.004; map.normalBias=.12; take('bias'); map.bias=original.bias; map.normalBias=original.normalBias;
  old.visible=false; take('after'); sun.castShadow=false; take('after-map-off');
  sun.castShadow=original.cast; old.visible=original.old; kit.visible=false; take('kit-off'); kit.visible=original.kit;
  draw(scene,camera);
  return {images:results, facts:{
    shadow:map.camera.type, bounds:[map.camera.left,map.camera.right,map.camera.top,map.camera.bottom,map.camera.near,map.camera.far],
    resolution:map.mapSize.toArray(), bias:original.bias, normalBias:original.normalBias,
    viewNear:camera.near, viewFar:camera.far,
    grassWorldY:[old.position.y,(kit.geometry.computeBoundingBox(),kit.geometry.boundingBox.min.y),kit.geometry.boundingBox.max.y]
  }};
}
"""


def show(path):
    return subprocess.run(["git", "show", f"{WIRE}:{path}"], cwd=ROOT, check=True, capture_output=True).stdout


def sources(game, width, height, replacements=None):
    page = show(PAGE).decode().replace("width:844px;height:390px", f"width:{width}px;height:{height}px")
    code = show(HARNESS).decode().replace("view.resize(844,390,1)", f"view.resize({width},{height},1)")
    code = code.replace("view.resize?.(844,390,1)", f"view.resize?.({width},{height},1)")
    if game == "soccer":
        code = code.replace("if(draw)original(sc,camera);", """
          if(draw){original(sc,camera);if(window.shadowCheck)
            window.shadowFrames.push(captureVariants(sc,camera,original,canvas));}
        """) + CAPTURE
    overrides = {PAGE: page.encode(), HARNESS: code.encode()}
    for name in ("hoops-view", "soccer-view", "frame-pacing-wire", "frame-pacing", "camera-director-wire",
                 "camera-director", "camera-director-geometry", "camera-director-adapters"):
        path = ISLAND + f"minigames/{name}.mjs"
        overrides[path] = show(path)
    if game == "hoops":
        # Keep the actual view/engine while using its pre-GLB procedural arena
        # and uncompressed v1 bodies. The stock venue loader requires Draco WASM.
        view = ISLAND + "minigames/hoops-view.mjs"
        code = overrides[view].decode()
        original = "if(!models)models=await replaceArenaAssets(arena,dyn,court,arenaOptions);"
        assert original in code
        code = code.replace(original, """if(!models){
          const ball=new THREE.Mesh(new THREE.SphereGeometry(court.ballR,24,16),new THREE.MeshStandardMaterial({color:0xc86831}));
          ball.castShadow=true;
          models={ball,venue:'procedural-audit',dispose(){ball.geometry.dispose();ball.material.dispose();}};
        }""")
        overrides[view] = code.encode()
    return {**overrides, **(replacements or {})}


def patched_sources():
    # Apply the delivery diffs to fresh files read from Git in an isolated temp
    # directory. The project and the integration branch remain read-only.
    files = [
        ISLAND + "minigames/" + name + ".mjs"
        for name in ("camera-director-wire", "soccer-view", "soccer-design-scene", "ultra-soccer-stadium")
    ]
    with TemporaryDirectory(prefix="camera-tune-patches-") as directory:
        staging = Path(directory)
        for name in files:
            target = staging / name
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(show(name))
        for name in ("director", "turf"):
            patch = PACKAGE / "tools" / "patches" / (name + ".patch")
            subprocess.run(["git", "apply", "--check", str(patch)], cwd=staging, check=True)
            subprocess.run(["git", "apply", str(patch)], cwd=staging, check=True)
        overlays = {name: (staging / name).read_bytes() for name in files}
    module = "camera-director-framing-tune.mjs"
    overlays[ISLAND + "minigames/" + module] = (PACKAGE / module).read_bytes()
    return overlays


def route_fixture(context, overrides):
    requested = set()
    blocked = set()

    def handle(route):
        url = urlsplit(route.request.url)
        name = unquote(url.path).lstrip("/")
        path = (ROOT / name).resolve()
        if (url.scheme, url.netloc) != ("http", "camera-fixture.invalid"):
            blocked.add(route.request.url)
            route.abort()
            return
        if not path.is_relative_to(ROOT) or name.endswith(".wasm"):
            blocked.add(name)
            route.abort()
            return
        requested.add(name)
        body = overrides.get(name)
        if body is None and not path.is_file():
            route.fulfill(status=404, body="")
            return
        route.fulfill(status=200, content_type=mimetypes.guess_type(name)[0] or "application/octet-stream",
                      **({"body": body} if body is not None else {"path": path}))
    context.route("**/*", handle)
    return requested, blocked


def to_image(data_url):
    return Image.open(BytesIO(base64.b64decode(data_url.split(",", 1)[1]))).convert("RGB")


def pixel_delta(a, b, tolerance=16):
    diff = ImageChops.difference(a, b)
    pixels = diff.get_flattened_data() if hasattr(diff, "get_flattened_data") else diff.getdata()
    return sum(max(value) >= tolerance for value in pixels)


INIT = """
Object.defineProperty(window, 'WebAssembly', {value:undefined});
const original=HTMLCanvasElement.prototype.getContext;
HTMLCanvasElement.prototype.getContext=function(type,opts){return original.call(this,type,
  type.startsWith('webgl')?{...opts,preserveDrawingBuffer:true}:opts);};
"""


def browser_page(browser, game, width, height, replacements, shadow_check=False):
    context = browser.new_context(viewport={"width": width, "height": height}, device_scale_factor=1,
                                  offline=True, service_workers="block")
    context.add_init_script(INIT)
    if shadow_check:
        context.add_init_script("window.shadowCheck=true; window.shadowFrames=[];")
    requested, blocked = route_fixture(context, sources(game, width, height, replacements))
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("response", lambda r: errors.append(f"HTTP {r.status} {r.url}") if r.status >= 400 else None)
    return context, page, requested, blocked, errors


def open_view(page, game, query):
    page.goto(f"{ORIGIN}/{PAGE}?{query}")
    page.wait_for_function("window.wire?.ready === true", timeout=12000)
    page.set_default_timeout(120000)
    return page.evaluate("game => window.wire.open(game)", game)


def shadow_run(browser, out):
    width, height = 844, 390
    context, page, requested, blocked, errors = browser_page(browser, "soccer", width, height, None, shadow_check=True)
    opened = open_view(page, "soccer", QUERY + "&cameraDirectorFit=codex")
    page.evaluate("window.wire.run({seconds:5,shots:[150,210,270]})")
    captures = page.evaluate("window.shadowFrames")
    assert not errors and not blocked and len(captures) == 3, (errors, blocked, len(captures))
    rows = []
    for i, cap in enumerate(captures, 1):
        images = {name: to_image(url) for name, url in cap["images"].items()}
        changes = {name: pixel_delta(images["before"], image) for name, image in images.items()}
        changes["after_vs_after-map-off"] = pixel_delta(images["after"], images["after-map-off"])
        rows.append({"seconds": i + 1.5, "pixelsChangedAtLeast16": changes, **cap["facts"]})
        for name, image in images.items():
            image.save(out / f"shadow-{i}-{name}.png", optimize=True)
    context.close()
    # Verify the actual delivery patch and flag independently of the
    # per-draw diagnostic toggles, in the exact same recorded scene setup.
    overlay = patched_sources()
    overlay[HARNESS] = sources("soccer", width, height)[HARNESS].replace(
        b"canvas.toDataURL('image/jpeg',.82)", b"canvas.toDataURL('image/png')"
    )
    fixes = []
    for flag in ("0", "1"):
        context, page, _, rejected, failures = browser_page(browser, "soccer", width, height, overlay)
        open_view(page, "soccer", QUERY + "&cameraDirectorFit=codex&soccerTurfFix=" + flag)
        result = page.evaluate("window.wire.run({seconds:5,shots:[150,210,270]})")
        expected = "after" if flag == "1" else "before"
        diffs = [pixel_delta(Image.open(out / f"shadow-{i}-{expected}.png"), to_image(img["jpeg"]))
                 for i, img in enumerate(result["images"], 1)]
        assert diffs == [0, 0, 0] and not rejected and not failures, (flag, diffs, rejected, failures)
        fixes.append({"flag": flag, "expected": expected, "pixelsDifferentAtLeast16": diffs})
        context.close()
    return {"browser": browser.version, "viewport": [width, height], "query": QUERY, "patchChecks": fixes,
            "counts": {"offlineFiles": len(requested), "blocked": len(blocked), "errors": len(errors)},
            "opened": opened, "frames": rows}


VIEW_STATS = """
async ({width,height}) => {
  const T = await import('/workout/island/vendor/three.module.js');
  const {axes,boxes,envelope} = await import('/workout/island/minigames/camera-director-framing-tune.mjs');
  const record = await window.wire.run({seconds:12,shots:[270],keepFrames:true});
  const {frames,images,...metadata} = record;
  const player = new T.Vector3(), head = new T.Vector3(), camera = new T.PerspectiveCamera(50,width/height,.1,500);
  const orientation = new T.Vector3();
  const heights = [];
  let ballClip=0, playerClip=0, jumps=0, maxStep=0, jerkSum=0, jerkN=0, previous;
  for (const frame of frames) {
    const pose = frame.camera;
    camera.position.set(pose.x,pose.y,pose.z);
    camera.quaternion.set(pose.qx,pose.qy,pose.qz,pose.qw);
    camera.fov=pose.fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    camera.getWorldDirection(orientation);
    const yaw=Math.atan2(-orientation.x,orientation.z), elevation=Math.asin(-orientation.y);
    const a=axes(yaw,elevation), sy=Math.tan(pose.fov*Math.PI/360), sx=sy*width/height;
    const dot=(v,w)=>v.x*w.x+v.y*w.y+v.z*w.z;
    const [r,u,b]=[a.right,a.up,a.back].map(axis=>dot(camera.position,axis));
    const [pc,bc]=boxes({sport:record.game,active:frame.player,ball:frame.ball}).map(subject=>{
      const f=envelope([subject],a,sx,sy);
      return b<f.required||r<f.left-sx*b||r>sx*b-f.right||u<f.bottom-sy*b||u>sy*b-f.top;
    });
    playerClip+=pc; ballClip+=bc;
    const p=frame.player;
    player.set(p.x,p.y,p.z).project(camera);head.set(p.x,p.y+2.5,p.z).project(camera);
    heights.push(Math.abs(head.y-player.y)*height/2);
    if(previous){
      const q=new T.Quaternion(pose.qx,pose.qy,pose.qz,pose.qw);
      const velocity=camera.position.clone().sub(previous.position);
      const step=velocity.length();
      if(step>2||q.angleTo(previous.rotation)>8*Math.PI/180||Math.abs(pose.fov-previous.fov)>4)jumps++;
      maxStep=Math.max(step,maxStep);
      if(previous.velocity){
        const accel=velocity.clone().sub(previous.velocity);
        if(previous.accel){jerkSum+=accel.clone().sub(previous.accel).lengthSq()*60**6;jerkN++;}
        previous.accel=accel;
      }
      previous={...previous,position:camera.position.clone(),rotation:q,fov:pose.fov,velocity};
    }else previous={position:camera.position.clone(),rotation:camera.quaternion.clone(),fov:pose.fov};
  }
  heights.sort((a,b)=>a-b);
  return {metadata,images,summary:{frames:frames.length,ballClip,playerClip,jumps,maxStep,
    jerkRms:Math.sqrt(jerkSum/jerkN),minimum:heights[0],p05:heights[Math.floor(.05*(heights.length-1))],
    mean:heights.reduce((a,b)=>a+b,0)/heights.length}};
}
"""


def framing_run(browser, out, games=("hoops", "soccer"), layouts=((844, 390), (390, 844))):
    replacements = patched_sources()
    results = []
    for game in games:
        options = QUERY + ("&hoopsV8=0&hoopsV5=0&hoopsV4=0&hoopsV7=0&hoopsTall=0" if game == "hoops" else "")
        for width, height in layouts:
            reference = None
            for arm, query in (("wire", options + "&cameraDirectorTune=0&soccerTurfFix=1"),
                               ("tune", options + "&cameraDirectorTune=1&soccerTurfFix=1")):
                context, page, requested, blocked, errors = browser_page(browser, game, width, height, replacements)
                opened = open_view(page, game, query)
                result = page.evaluate(VIEW_STATS, {"width": width, "height": height})
                image = to_image(result.pop("images")[0]["jpeg"])
                assert image.size == (width, height), (game, arm, image.size, (width, height))
                filename = f"{game}-{width}x{height}-{arm}.jpg"
                image.save(out / filename, quality=93, optimize=True)
                if errors or blocked:
                    raise RuntimeError((game, arm, errors, blocked))
                meta = result["metadata"]
                same = {k: meta[k] == reference[k] for k in ("physicsHash", "eventsHash", "stepHash", "bodyHash")} if reference else None
                reference = meta
                results.append({"sport": game, "viewport": [width, height], "arm": arm, "query": query,
                                "opened": opened, "offlineFiles": len(requested), "blocked": len(blocked),
                                "errors": len(errors), "sameAsWire": same, "image": filename, **result})
                print(game, width, height, arm, result["summary"], same, flush=True)
                context.close()
    return {"browser": browser.version, "note": "Recorded camera and engine subjects from branch view harness, without HUD", "runs": results}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--chromium", default="/usr/bin/chromium")
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--mode", choices=("shadow", "framing"), required=True)
    parser.add_argument("--game", choices=("hoops", "soccer"))
    parser.add_argument("--layout", choices=("landscape", "portrait"))
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=args.chromium, args=FLAGS)
        if args.mode == "shadow":
            result = shadow_run(browser, args.out)
        else:
            games = (args.game,) if args.game else ("hoops", "soccer")
            layouts = {"landscape": ((844, 390),), "portrait": ((390, 844),)}
            result = framing_run(browser, args.out, games, layouts.get(args.layout, ((844, 390), (390, 844))))
    (args.out / (args.mode + ".json")).write_text(json.dumps(result, indent=2) + "\n")


if __name__ == "__main__":
    main()
