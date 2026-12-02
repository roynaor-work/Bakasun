"""Playwright touch measurements against the real game shell, with local responses."""
import argparse
import json
import mimetypes
import os
from pathlib import Path
import re
import subprocess
from tempfile import TemporaryDirectory
from urllib.parse import unquote, urlsplit

from playwright.sync_api import sync_playwright

TOOLS = Path(__file__).resolve().parent
ORIGIN = "http://kids-controls.invalid"
PREFIX = "/workout/island/"
VIEW = {"width": 844, "height": 390}
COMMON = "dev=1&quietUi=1"
QUERIES = {
    "hoops": "hoopsShow=0&hoopsQuality=0&hoopsCrowd3d=0",
    "soccer": "soccerShow=0&quality=low&soccerTier=2&soccerCrowd3d=0&soccerPitchAssets=0&soccerFxV1=0",
}
GAME_ID = {"hoops": "streetSlam", "soccer": "soccer"}
SELECTORS = {
    "hoops": {"pad": ".hoops-stick-zone", "ring": ".hoops-stick", "primary": ".hoops-shoot", "secondary": ".hoops-pass",
              "sprint": ".hoops-sprint", "trick": ".hoops-move", "support": ".hoops-fake"},
    "soccer": {"pad": ".soccer-stick-pad", "ring": "#joystick", "primary": "#shoot", "secondary": "#pass",
               "sprint": "#sprint", "trick": "#soccer-switch"},
}
FIXTURE = """({game, cooldown, near, busy, keeper}) => {
  const session = __island.games.current.session;
  session.setPaused(false);
  const model = session.debug.model ?? session.debug.engine;
  if (game === 'hoops') {
    const s = model.debug.state, home = s.teams[0].roster.filter(p => p.onCourt);
    const p = home[0], rim = model.court.rim(s.dir[0]);
    s.phase = 'live'; s.controlled = p.id; s.shotClock = 24; s.clock = 90;
    for (const team of s.teams) for (const q of team.roster) {
      if (q.onCourt) model.debug.place(q.id, -4 - q.slot * .9, (team.index ? -1 : 1) * (2 + q.slot));
      Object.assign(q, {act:null, air:-1, shot:null, actT:0, act2:null, buf:null, energy:1, stumble:0,
        dead:false, jumpQueue:null, jumpH:0, cd:{steal:0,jump:0,move:0,fake:0,pickup:0}});
    }
    model.debug.place(p.id, rim.x - s.dir[0] * (near ? 3.3 : 4.0), 0);
    model.debug.give(p.id);
    if (busy) {
      const api=model.debug.api;
      if (!api.startMove(p,'cross')) throw Error('cross did not start');
      p.actT=api.C.move.cross - busy / 60;
    }
    session.debug.controls.cancel();
    session.debug.step(0);
    model.drainEvents();
    return p.id;
  }
  model.clearInput();
  const s = model.getState();
  Object.assign(s, {phase:'playing',restart:null,attackDir:1,controlled:0,switchCooldown:100,passTarget:null,mode:'attack',role:'field'});
  for (const p of s.players) Object.assign(p,{recover:p.id===0?0:1000,cooldown:0,slideTime:0,headerTime:0,kickTime:0,stealTime:0,
    vx:0,vz:0,fx:p.team===0?1:-1,fz:0,hands:false,restartMotion:null});
  const c=__island.data.config.minigames.soccer, x=near?42:8;
  Object.assign(s.players[0], {x,z:0,cooldown:cooldown||0});
  const goalie=s.players.find(p=>p.team===1&&p.role==='keeper');
  if(keeper) Object.assign(goalie,{x:51,z:0,recover:0});
  Object.assign(s.ball,{owner:0,x:x+.3,z:0,y:c.physics.ballRadius,vx:0,vz:0,vy:0,grace:100,lastTeam:0,lastPlayer:0,flight:null,shot:null,thrower:null});
  model.drainEvents();
  return 0;
}"""


class Routes:
    def __init__(self, root):
        self.root = root
        self.cached = {}
        self.native_draco = set()
        self.denied = set()
        self.missing = set()
        self.errors = set()
        self.responses = 0

    def read(self, file):
        if file not in self.cached:
            data = file.read_bytes()
            if file.suffix == ".glb" and data[:4] == b"glTF":
                length = int.from_bytes(data[12:16], "little")
                gltf = json.loads(data[20:20 + length])
                if "KHR_draco_mesh_compression" in gltf.get("extensionsUsed", []):
                    data = subprocess.check_output(["python3", str(TOOLS / "decode-draco.py"), str(file)], timeout=40)
                    self.native_draco.add(str(file.relative_to(self.root)))
            self.cached[file] = data
        return self.cached[file]

    def route(self, route):
        url = urlsplit(route.request.url)
        name = unquote(url.path)
        if f"{url.scheme}://{url.netloc}" != ORIGIN or re.search(r"\.wasm$|/(draco_wasm_wrapper|meshopt_decoder\.module)\.js$", name):
            self.denied.add(route.request.url)
            route.abort("blockedbyclient")
            return
        if not name.startswith(PREFIX) or ".." in name.split("/") or route.request.method != "GET":
            self.denied.add(route.request.url)
            route.abort("blockedbyclient")
            return
        file = self.root / (name[len(PREFIX):] or "index.html")
        try:
            data = self.read(file)
        except FileNotFoundError:
            self.missing.add(name)
            route.fulfill(status=404, body="")
            return
        except (OSError, ValueError, subprocess.SubprocessError) as error:
            self.errors.add(f"{name}: {error}")
            route.fulfill(status=500, body="")
            return
        mime = "text/javascript" if file.suffix in (".js", ".mjs") else mimetypes.guess_type(file.name)[0]
        route.fulfill(status=200, body=data, content_type=mime or "application/octet-stream")
        self.responses += 1

    def audit(self):
        return {"native_draco": sorted(self.native_draco), "denied": sorted(self.denied),
                "missing": sorted(self.missing), "errors": sorted(self.errors), "responses": self.responses}


class Game:
    def __init__(self, browser, routes, game, mode):
        self.game = game
        self.selectors = SELECTORS[game]
        self.context = browser.new_context(viewport=VIEW, screen=VIEW, has_touch=True, is_mobile=True,
                                           device_scale_factor=1, service_workers="block", locale="he-IL")
        self.errors = []
        self.context.add_init_script(path=TOOLS / "probe.js")
        self.context.route("**/*", routes.route)

        def stop_socket(socket):
            routes.denied.add(socket.url)
            socket.close()

        self.context.route_web_socket("**/*", stop_socket)
        self.page = self.context.new_page()
        self.page.on("pageerror", lambda error: self.errors.append(str(error)))
        self.cdp = self.context.new_cdp_session(self.page)
        self.cdp.send("Emulation.setTouchEmulationEnabled", {"enabled": True, "maxTouchPoints": 5})
        self.points = {}
        self.page.goto(ORIGIN + PREFIX + "?" + COMMON + "&" + QUERIES[game] + "&" + mode, wait_until="domcontentloaded")
        self.page.wait_for_function("() => Boolean(window.__island?.games)", polling=100, timeout=90000)
        self.page.evaluate("""async id => {
          const {engine,ui,view,games}=__island;
          const {GameShell}=await import('./ui/game-shell.mjs?v=island-v2-20261107-34');
          const countdown=GameShell.prototype.countdown;
          GameShell.prototype.countdown=function(entry){return countdown.call(this,{ready:entry.ready,countdownStepMs:0});};
          engine.setAvatar({name:'בדיקה',created:true});engine.skipTutorial();view.paused=true;
          engine.state.learning.required=false;
          engine.state.instructionsSeen.push(id);
          games.now=()=>71;ui.closeModal();
          games.launch(id,undefined,1,undefined,{attempts:0,lite:false,howToDone:true});
        }""", GAME_ID[game])
        ready = self.page.wait_for_function("""() => {
          const s=__island.games.current?.session;
          if(!s)return false;
          if(s.loadFailed || s.snapshot.error)return {error:String(s.loadFailed||s.snapshot.error)};
          return s.ready && !document.querySelector('.game-screen[data-starting=true]') && {ready:true};
        }""", polling=60, timeout=120000).json_value()
        assert ready.get("ready"), ready
        self.page.evaluate("""() => {
          const {model,engine}=__island.games.current.session.debug;
          __kidsProbe.events(model||engine);
          if(engine)__kidsProbe.hop(engine);
          __kidsProbe.freeze();
        }""")
        self.fixture()

    def close(self):
        self.context.close()

    def advance(self, frames=1):
        self.page.evaluate("n => __kidsProbe.advance(n)", frames)

    def fixture(self, **kwargs):
        self.player = self.page.evaluate(FIXTURE, {"game": self.game, **kwargs})
        self.advance(2)

    def start(self, name):
        self.page.evaluate("([name,player]) => __kidsProbe.begin(name,player)", [name, self.player])

    def stop(self):
        return self.page.evaluate("() => __kidsProbe.end()")

    def point(self, name):
        bounds = self.page.locator(self.selectors[name]).bounding_box()
        assert bounds, name
        return bounds["x"] + bounds["width"] / 2, bounds["y"] + bounds["height"] / 2

    def touch(self, event, finger=None, point=None):
        if event in ("touchStart", "touchMove"):
            self.points[finger] = point
        active = self.points
        if event == "touchEnd":
            active = {finger: self.points.pop(finger)}
        elif event == "touchCancel":
            self.points.clear()
        # CDP selects the explicit identifier for a partial touchEnd.
        touches = [dict(id=i, x=x, y=y, radiusX=4, radiusY=4, force=1) for i, (x, y) in active.items()]
        self.cdp.send("Input.dispatchTouchEvent", {"type": event, "touchPoints": touches})

    def wait_move(self, x, y):
        self.page.wait_for_function("""([x,y]) => {
          const p=window.__kidsLastMove;
          return p && Math.abs(p[0]-x)<1 && Math.abs(p[1]-y)<1;
        }""", arg=[x, y], polling=15, timeout=5000)

    def geometry(self):
        return self.page.evaluate("""selectors => {
          const rect=e=>{const {x,y,width,height}=e.getBoundingClientRect();return {x,y,width,height};};
          const nodes=Object.fromEntries(Object.entries(selectors).map(([k,v])=>[k,document.querySelector(v)]));
          const bounds=Object.fromEntries(Object.entries(nodes).map(([k,v])=>[k,rect(v)]));
          const reach={left:[72,333],right:[772,333]};
          const hits={};
          for(const [key,node] of Object.entries(nodes)){
            const {x,y,width,height}=bounds[key];
            hits[key]=node.contains(document.elementFromPoint(x+width/2,y+height/2));
          }
          const cue=getComputedStyle(nodes.pad,'::after');
          const s=__island.games.current.session.snapshot,m=s.renderMetrics;
          const gl=document.querySelector('.game-screen canvas').getContext('webgl2'),ext=gl?.getExtension('WEBGL_debug_renderer_info');
          return {viewport:[innerWidth,innerHeight],touch:navigator.maxTouchPoints,bounds,reach,hits,
            cue:{content:cue.content,pointerEvents:cue.pointerEvents,border:cue.borderTopColor},wasm:typeof WebAssembly,
            renderer:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):null,
            drawCalls:m.calls??m.drawCalls,models:m.players??m.modelCount,seed:s.seed,
            visibleText:[...document.querySelectorAll('.game-screen .hoops-action .ih-action-label,.game-screen .soccer-action-label')].filter(e=>e.offsetWidth>1&&e.offsetHeight>1).length};
        }""", self.selectors)

    def shoot(self, hold=16, wall=False, phase=0):
        self.fixture()
        self.start("real_shot" if wall else "fixed_shot")
        if wall:
            self.page.evaluate("() => __kidsProbe.resume()")
        else:
            self.page.evaluate("phase => __kidsProbe.lead(phase)", phase)
        self.touch("touchStart", 101, self.point("primary"))
        if wall:
            self.page.wait_for_timeout(300)
        else:
            self.advance(hold)
            self.page.evaluate("phase => __kidsProbe.lead(phase)", phase)
        self.touch("touchEnd", 101)
        if wall:
            self.page.wait_for_function("kind => __kidsProbe.saw(kind)",
                                        arg="game:release" if self.game == "hoops" else "game:shot",
                                        polling=40, timeout=6000)
            self.page.evaluate("() => __kidsProbe.freeze()")
        else:
            self.advance(4)
        return self.stop()

    def drag(self, control, px):
        self.fixture()
        x, y = self.point(control)
        self.start(f"{control}_{px}")
        self.touch("touchStart", 101, (x, y))
        self.advance(2)
        self.touch("touchMove", 101, (x + px, y))
        self.wait_move(x + px, y)
        self.advance(2)
        self.touch("touchEnd", 101)
        self.advance(3)
        return self.stop()

    def move_trial(self, scenario="movement"):
        self.fixture()
        self.start(scenario)
        x, y = self.point("ring")
        if scenario == "edge":
            x, y = 24, 260
        elif scenario == "thumb_rest":
            x, y = 72, 333
        self.touch("touchStart", 101, (x, y))
        self.advance(2)
        if scenario != "edge":
            self.touch("touchMove", 101, (x + 36, y))
            self.wait_move(x + 36, y)
            self.advance(3)
        self.touch("touchEnd", 101)
        self.advance(2)
        return self.stop()

    def multi(self, scenario):
        self.fixture()
        x, y = self.point("ring")
        hot = self.point("primary")
        self.start(scenario)
        self.touch("touchStart", 101, (x, y))
        self.advance()
        self.touch("touchMove", 101, (x + 28, y))
        self.wait_move(x + 28, y)
        self.advance(2)
        self.touch("touchStart", 102, hot)
        self.advance(7)
        if scenario == "outside":
            point = (hot[0] - 145, hot[1])
            self.touch("touchMove", 102, point)
            self.wait_move(*point)
            self.advance(3)
        elif scenario == "platform_cancel":
            self.touch("touchCancel")
            self.advance(3)
            return self.stop()
        first, second = (101, 102) if scenario == "stick_first" else (102, 101)
        self.touch("touchEnd", first)
        self.advance(6)
        self.touch("touchEnd", second)
        self.advance(2)
        return self.stop()

    def buffer(self, steps):
        self.fixture(**({"busy": steps} if self.game == "hoops" else {"cooldown": steps / 60}))
        self.start(f"buffer_{steps}")
        self.touch("touchStart", 101, self.point("secondary" if self.game == "hoops" else "primary"))
        self.advance(1)
        self.touch("touchEnd", 101)
        self.advance(18)
        return self.stop()

    def aim_trial(self, wide=False):
        self.fixture(near=True)
        self.start("wide_aim" if wide else "near_aim")
        if self.game == "hoops":
            x, y = self.point("ring")
            dx, dy = self.page.evaluate("""wide => {
              const {engine,view}=__island.games.current.session.debug;
              const {rx,rz,ux,uz}=view.screenBasis();
              const s=engine.debug.state,p=engine.debug.api.byId(s.controlled),rim=engine.court.rim(s.dir[0]);
              const angle=Math.atan2(rim.z-p.z,rim.x-p.x)+(wide?60:20)*Math.PI/180;
              const a=Math.cos(angle),b=Math.sin(angle),det=rx*uz-rz*ux;
              return [36*(a*uz-b*ux)/det, -36*(b*rx-a*rz)/det];
            }""", wide)
            self.touch("touchStart", 101, (x, y))
            self.advance()
            self.touch("touchMove", 101, (x+dx, y+dy))
            self.wait_move(x+dx, y+dy)
            self.advance(3)
            self.touch("touchEnd", 101)
        else:
            x, y = self.point("primary")
            dx, dy = (15,36) if wide else (32,14)
            self.touch("touchStart", 101, (x, y))
            self.advance(29)
            self.touch("touchMove", 101, (x+dx, y+dy))
            self.wait_move(x+dx, y+dy)
            self.advance(2)
            self.touch("touchEnd", 101)
        self.advance(5)
        return self.stop()

    def coverage(self):
        self.fixture()
        self.start("extra_target")
        self.touch("touchStart", 101, (746, 328))
        self.advance(12)
        self.touch("touchEnd", 101)
        self.advance(8)
        return self.stop()


def read_arguments():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--shots", type=Path)
    parser.add_argument("--games", nargs="+", choices=GAME_ID, default=list(GAME_ID))
    parser.add_argument("--smoke", action="store_true")
    return parser.parse_args()


def main():
    args = read_arguments()
    evidence = {"runs": {}}
    with TemporaryDirectory(prefix="kids-controls-") as work, sync_playwright() as pw:
        overlay = Path(work) / "island"
        subprocess.run(["node", str(TOOLS / "overlay.mjs"), str(overlay), "--measure"], check=True)
        browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH", "/usr/bin/chromium"), args=[
            "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--disable-background-networking",
            "--disable-dev-shm-usage", "--no-proxy-server", "--host-resolver-rules=MAP * ~NOTFOUND",
            "--js-flags=--no-expose-wasm",
        ])
        evidence["chromium"] = browser.version() if callable(browser.version) else browser.version
        routes = Routes(overlay)
        for game in args.games:
            for age in ([None] if args.smoke else [None, 7, 12]):
                label = f"{game}/{age or 'base'}"
                print(label, flush=True)
                session = Game(browser, routes, game, "" if age is None else f"kidsControls=1&kidsControlsAge={age}")
                try:
                    session.page.evaluate("() => __kidsProbe.forceDraw()")
                    session.advance()
                    data = {"geometry": session.geometry(), "errors": session.errors, "trials": {}}
                    evidence["runs"][label] = data
                    if args.shots:
                        args.shots.mkdir(parents=True, exist_ok=True)
                        session.page.screenshot(path=args.shots / (label.replace("/", "-") + ".png"), timeout=60000)
                    if not args.smoke:
                        data["trials"].update(
                            fixed=[session.shoot(hold, phase=phase) for hold, phase in zip((14,17,20,23,26),(0,3,6,9,12))],
                            real=[session.shoot(wall=True) for _ in range(5)],
                            movement={name: session.move_trial(name) for name in ["movement", "edge", "thumb_rest"]},
                            multi={name: session.multi(name) for name in ["two_fingers", "stick_first", "outside", "platform_cancel"]},
                            drag={str(n): session.drag("secondary" if game == "hoops" else "primary", n) for n in (15,16,17,23,24,25)},
                            buffer={str(n): session.buffer(n) for n in ((6, 11, 15) if game == "hoops" else (10, 16, 22))},
                            aim=[session.aim_trial(), session.aim_trial(wide=True)],
                            extra=session.coverage(),
                        )
                finally:
                    session.close()
                evidence["transport"] = routes.audit()
                args.out.write_text(json.dumps(evidence, separators=(",", ":"), ensure_ascii=False) + "\n")
        evidence["transport"] = routes.audit()
        browser.close()
    args.out.write_text(json.dumps(evidence, separators=(",", ":"), ensure_ascii=False) + "\n")
    assert all(row["geometry"]["wasm"] == "undefined" and row["geometry"]["drawCalls"] > 0 for row in evidence["runs"].values())
    assert not any(evidence["transport"][name] for name in ["denied", "missing", "errors"]), evidence["transport"]
    assert not any(row["errors"] for row in evidence["runs"].values()), evidence["runs"].keys()


if __name__ == "__main__":
    main()
