#!/usr/bin/env python3
"""Motion blend v1 + ball feel v1 browser check (02/12/2026): basketball and soccer in the real island page, 844x390, SwiftShader WebGL.

Runs per game: `main` (the files this wiring changes served from origin/main), `off` (this tree, no flag), `blend` (?motionBlend=1),
`feel` (?ballFeel=1), `both` (both flags), and for basketball `both+feet` (also ?hoopsFootContact=1).

Basketball is stepped deterministically: the session's dev hold is set before the first frame and `debug.step()` advances the engine one
tick and renders with dt 1/60 (Math.random seeded the same in every run). Every 20 steps a hash of every avatar's root and bone transforms
and of the shown ball is recorded; `main` and `off` must give the same sequence. Soccer runs on a fake clock (Playwright page.clock, 20 ms
per frame) with the same seed; its pose hashes are compared the same way where the runs are deterministic (reported, not assumed).

Also: page errors, requests, the motion-blend counts by class, in-game seam velocity / largest frame step of the blended transitions
against the same transitions without the flag, ball-feel metrics, 8-frame strips (three hard transitions, four ball sequences) and the
render cost (held frame, repeated draws + gl.finish, median) with and without the flags.

    python3 workout/island/tools/blend-ball-browser.py [--out DIR] [--chrome /usr/bin/google-chrome] [--games streetSlam,soccer]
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
CHANGED = [
    "workout/island/minigames/hoops-tall.mjs", "workout/island/minigames/hoops-view.mjs", "workout/island/minigames/soccer-design-character.mjs",
    "workout/island/minigames/soccer-view.mjs", "workout/island/minigames/soccer-v24-fx.mjs", "workout/island/offline-manifest.json",
]
VIEWPORT = {"width": 844, "height": 390}
STEPS = 600
FLAGS = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-proxy-server", "--mute-audio",
         "--disable-background-networking", "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1"]
RENDER = "this.render=function(t,e){"
PROBE = r"""
(() => {
  const realNow = performance.now.bind(performance); globalThis.__realNow = () => realNow();
  let seed = 1234567;
  globalThis.__bbReseed = () => { seed = 1234567; };
  Math.random = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  globalThis.__bbScene = null;
  globalThis.__bbProbe = (renderer, scene) => { if (scene && scene.isScene) { const c = renderer.domElement; if (c && c.closest && !c.closest('.game-screen')) return; globalThis.__bbScene = scene; globalThis.__bbRenderer = renderer; } };
  const r = v => Math.round(v * 1e5);
  const fnv = (h, n) => { h ^= n & 0xffffffff; return Math.imul(h, 16777619) >>> 0; };
  // avatars: every bone's local transform and the root; the ball: its world matrix (with ball feel: the root, squash and spin)
  globalThis.__bbHash = () => {
    // the game's own players (hoops view.avatars by id, soccer view.characters) and the shown ball; the referee, fans and camera are left out
    const v = __island.games.current?.session?.debug?.view, s = globalThis.__bbScene; if (!v || !s) return null; s.updateMatrixWorld(true);
    let h = 2166136261, bones = 0, players = 0;
    const roots = v.avatars ? [...v.avatars.entries()].sort((a, b) => String(a[0]) < String(b[0]) ? -1 : 1).map(([, av]) => av.root) : (v.characters || []).map(c => c.root || c.pivot).filter(Boolean);
    for (const root of roots) {
      if (!root.visible) { h = fnv(h, 7); continue; } players++;
      for (const e of root.matrixWorld.elements) h = fnv(h, r(e));
      root.traverse(o => { if (!o.isBone) return; bones++; for (const x of [o.position.x, o.position.y, o.position.z, o.quaternion.x, o.quaternion.y, o.quaternion.z, o.quaternion.w]) h = fnv(h, r(x)); });
    }
    s.traverse(o => { if (o.name === 'broadcast-basketball' || o.name === 'soccer-ball-root') { for (const e of o.matrixWorld.elements) h = fnv(h, r(e)); } });
    return h.toString(16) + ':' + players + ':' + bones;
  };
  // per-avatar canonical bones (local quaternions) for the seam measurements
  const CANON = ['Hips','Spine','Chest','Spine1','Neck','Head','LeftArm','LeftForeArm','LeftHand','RightArm','RightForeArm','RightHand','LeftUpLeg','LeftLeg','LeftFoot','RightUpLeg','RightLeg','RightFoot'];
  globalThis.__bbBones = root => { const out = {}; root.traverse(o => { if (o.isBone && CANON.includes(o.name) && !out[o.name]) out[o.name] = o; }); return out; };
})();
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
            return self.send_bytes(text.replace(RENDER, RENDER + "globalThis.__bbProbe?.(this,t);").encode(), "text/javascript")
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


# ---- in-page helpers -------------------------------------------------------------------------------------------------
HOOPS_STEP = r"""
async ({n, every, track}) => {
  const s = __island.games.current.session, d = s.debug, v = d.view, out = {hashes: [], seams: [], blends: null, feel: null, motion: []};
  const avatars = [...v.avatars.entries()];
  const prev = new Map();  // id -> {state, q:[...], w:[...]} for the seam measure
  const qOf = b => [b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w];
  const ang = (a, b) => { const d = Math.abs(a[0]*b[0]+a[1]*b[1]+a[2]*b[2]+a[3]*b[3]); return 2 * Math.acos(Math.min(1, d)); };
  const SEL = (a, b) => {
    if (!a || !b || a === b) return null;
    const gait = /^(walk|jog|run|sprint)$/.test(b);
    if (gait && /^idle(_ready)?$/.test(a)) return 'ready-run';
    if (gait && (/^layup_(left|right)$/.test(a) || /^v8:pass_/.test(a))) return 'action-run';
    if (/^dribble:/.test(a) && /^layup_(left|right)$/.test(b)) return 'dribble-shot';
    return null;
  };
  const hist = new Map(); // id -> ring of last frames {state, quats}
  for (let i = 0; i < n; i++) {
    d.step(1);
    if (track) for (const [id, av] of v.avatars) {
      if (!av.root.visible) { hist.delete(id); continue; }
      const bones = av.__bb || (av.__bb = __bbBones(av.root)), quats = Object.values(bones).map(qOf), state = av.motionState;
      const h = hist.get(id) || []; h.push({state, quats, i}); if (h.length > 40) h.shift(); hist.set(id, h);
      // a selected class change happened 20 frames ago: measure the window [-3 .. +20] around it
      if (h.length >= 24) {
        const k = h.length - 21, cls = SEL(h[k - 1].state, h[k].state);
        if (cls) {
          const dt = 1 / 60, step = j => Math.max(...h[j].quats.map((q, b) => ang(h[j - 1].quats[b], q)));
          const vel = j => h[j].quats.map((q, b) => ang(h[j - 1].quats[b], q) / dt);
          const vb = vel(k - 1), va = vel(k);
          let jump = 0; for (let b = 0; b < vb.length; b++) jump = Math.max(jump, Math.abs(va[b] - vb[b]));
          let peak = 0; for (let j = k; j < h.length; j++) peak = Math.max(peak, step(j));
          out.seams.push({id, cls, from: h[k - 1].state, to: h[k].state, frame: h[k].i, velJumpDegS: +(jump * 180 / Math.PI).toFixed(1), peakStepDeg: +(peak * 180 / Math.PI).toFixed(2)});
        }
      }
    }
    if ((i + 1) % every === 0) { out.hashes.push(__bbHash()); out.detail = out.detail || [];
      out.detail.push([...v.avatars.entries()].filter(([, av]) => av.root.visible).map(([id, av]) => { let h = 0; av.root.traverse(o => { if (o.isBone) h = (h * 31 + Math.round(o.quaternion.x * 1e5) + Math.round(o.quaternion.w * 1e5)) | 0; }); return [id, av.motionState, h, +av.root.position.x.toFixed(4)]; })); }
    const fm = v.metrics().ballFeel;
    if (fm) { const k = fm.hits + ':' + fm.impacts; if (k !== out.__fk) { out.feelEvents = out.feelEvents || []; out.feelEvents.push({frame: i + 1, hits: fm.hits, impacts: fm.impacts, squash: +fm.squash.toFixed(3)}); out.__fk = k; } }
  }
  out.blends = avatars.map(([id, av]) => av.motionBlend ? av.motionBlend.stats : null).filter(Boolean)
    .reduce((acc, st) => { acc.started += st.started; acc.finished += st.finished; acc.interrupted += st.interrupted; for (const [k, c] of Object.entries(st.byClass)) acc.byClass[k] = (acc.byClass[k] || 0) + c; return acc; }, {started: 0, finished: 0, interrupted: 0, byClass: {}});
  out.feel = v.metrics().ballFeel || null;
  out.footContact = avatars.some(([, av]) => av.footContact);
  out.motionBlendAvatars = avatars.filter(([, av]) => av.motionBlend).length;
  return out;
}
"""

ISOLATED = r"""
async ({sport}) => {
  // the shipped runtime modules timed inside the running game page (JS update only; the draw of the overlay and the nets is in COST)
  const [F, N, T] = await Promise.all([import('./minigames/ball-feel.mjs'), import('./minigames/ball-feel-nets.mjs'), import('./vendor/three.module.js')]);
  const visual = new T.Group(), feel = F.createBallFeel({visual, radius: sport === 'hoops' ? .12 : .11, sport}), cam = new T.PerspectiveCamera();
  cam.position.set(0, 5, -10);
  const nets = sport === 'hoops' ? [N.createBasketNet({}), N.createBasketNet({})] : [N.createGoalNet({}), N.createGoalNet({})];
  const vel = {x: 9, y: 2, z: 1}, n = 3000;
  for (let i = 0; i < 200; i++) feel.update(1/60, {velocity: vel, hard: true, camera: cam});
  let t0 = __realNow();
  for (let i = 0; i < n; i++) { if (i % 30 === 0) { feel.impact({speed: 6, normal: {x: 0, y: 1, z: 0}, ground: true}); for (const net of nets) net.hit(sport === 'hoops' ? {kind: 'swish', speed: 6} : {y: 1, z: 0, speed: 18}); }
    feel.root.position.set(Math.sin(i * .05) * 3, 1 + Math.abs(Math.sin(i * .1)), 0); feel.update(1/60, {velocity: vel, hard: true, camera: cam}); for (const net of nets) net.update(1/60); }
  const ms = (__realNow() - t0) / n; feel.dispose(); for (const net of nets) net.dispose();
  return {msPerFrameWithActiveNets: +ms.toFixed(4)};
}
"""

COST = r"""
async ({draws}) => {
  const s = __island.games.current.session, d = s.debug, v = d.view, gl = v.renderer.getContext();
  const t = [];
  for (let i = 0; i < 4; i++) { d.render(); gl.finish(); }
  for (let i = 0; i < draws; i++) { const a = __realNow(); d.render(); gl.finish(); t.push(__realNow() - a); }
  t.sort((a, b) => a - b);
  return {median: +t[Math.floor(t.length / 2)].toFixed(2), p25: +t[Math.floor(t.length * .25)].toFixed(2), p75: +t[Math.floor(t.length * .75)].toFixed(2), n: t.length};
}
"""


def grab(page, draw, path):
    """Draw one frame and read the game canvas in the same task (page.screenshot waits for a compositor frame that SwiftShader may not give)."""
    import base64
    data = page.evaluate("draw => { (0, eval)(draw)(); return globalThis.__bbRenderer.domElement.toDataURL('image/jpeg', .85); }", draw)
    Path(path).write_bytes(base64.b64decode(data.split(",", 1)[1]))


def open_page(browser, origin, query):
    context = browser.new_context(viewport=VIEWPORT, has_touch=True, is_mobile=True, device_scale_factor=1, service_workers="block")
    context.add_init_script(PROBE)
    page = context.new_page()
    page.set_default_timeout(300000)
    errors, requests = [], set()
    page.on("pageerror", lambda e: errors.append(str(e).splitlines()[0]))
    page.on("request", lambda r: requests.add(urlsplit(r.url).path.replace("/workout/island/", "")) if urlsplit(r.url).path.startswith("/workout/island/") else None)
    page.goto(f"{origin}/workout/island/?dev=1&quality=high&autoIdleMs=86400000&loadStuckMs=100000000{query}", wait_until="domcontentloaded")
    page.wait_for_function("() => window.__island?.view.metrics().avatarLoaded")
    page.evaluate("""() => { const {engine, ui, games} = __island; engine.setAvatar({name:'בדיקה', created:true}); engine.skipTutorial();
      games.sound.setMuted(true); ui.closeModal(); }""")
    return context, page, errors, requests


def hoops_hold(page):
    """Fake clock (no animation frame runs unless advanced), launch, the dev hold set at the session's first appearance, then the view
    loads on 1 ms clock steps. Returns True when the hold was set before any frame could step the engine."""
    page.clock.install(time=1798761600000)  # one fixed date: a session seed may come from the clock
    page.evaluate("__bbReseed()")
    page.evaluate("""() => { const {engine, games} = __island; if (!engine.state.instructionsSeen.includes('streetSlam')) engine.state.instructionsSeen.push('streetSlam');
      games.launch('streetSlam', undefined, 1); const s = games.current?.session; if (s?.debug) { s.debug.hold = true; globalThis.__bbHeldEarly = !s.debug.view; } }""")
    for _ in range(20000):
        state = page.evaluate("""() => { const s = __island.games.current?.session; if (s?.debug && !s.debug.hold) { s.debug.hold = true; globalThis.__bbHeldEarly = !s.debug.view; }
          return s?.debug?.view ? 'view' : s?.debug ? 'held' : 'none'; }""")
        if state == 'view':
            break
        page.clock.run_for(1)
        page.wait_for_timeout(5)
    for _ in range(100):  # late loads settle (the engine stays held)
        page.clock.run_for(20)
        page.wait_for_timeout(10)
    return page.evaluate("globalThis.__bbHeldEarly === true")


def run_hoops(browser, origin, query, out, label, shots):
    context, page, errors, requests = open_page(browser, origin, query)
    # the dev hold before the first frame: the engine only moves through debug.step()
    early = hoops_hold(page)
    page.evaluate("() => __island.games.current.session.debug.render()")
    page.evaluate("__bbReseed()")  # async loads may have drawn a different count of random numbers: same sequence from here
    res = page.evaluate(HOOPS_STEP, {"n": STEPS, "every": 20, "track": True})
    res["heldBeforeFirstFrame"] = early
    res["load"] = page.evaluate("() => { const m = __island.games.current.session.debug.view.metrics(); return {fallbacks: m.v4Fallbacks, characterVersion: m.characterVersion, motionSource: m.motionSource, v8: m.v8, quality: m.quality, crowd3d: m.v241?.crowd3d?.status, referee: m.v241?.referee?.status}; }")
    if shots:
        grab(page, "() => __island.games.current.session.debug.render()", out / f"hoops-{label}.jpg")
    res["cost"] = page.evaluate(COST, {"draws": 40})
    res["isolated"] = page.evaluate(ISOLATED, {"sport": "hoops"})
    res["errors"], res["requests"] = errors, sorted(requests)
    context.close()
    return res


def run_soccer(browser, origin, query, out, label, shots):
    context, page, errors, requests = open_page(browser, origin, query)
    page.clock.install(time=1798761600000)  # one fixed date: a session seed may come from the clock
    page.evaluate("__bbReseed()")
    page.evaluate("""() => { const {engine, games} = __island; if (!engine.state.instructionsSeen.includes('soccer')) engine.state.instructionsSeen.push('soccer');
      games.launch('soccer', undefined, 1); }""")
    # advance the fake clock until the match has its players (model updates wait for the assets)
    for _ in range(4000):
        page.clock.run_for(20)
        if page.evaluate("() => { const v = __island.games.current?.session?.debug?.view; return !!v && !v.loading() && (v.characters?.length || 0) >= 10; }"):
            break
        page.wait_for_timeout(15)
    for _ in range(150):  # late loads (fans, referee, ball feel) settle on the same fake time
        page.clock.run_for(20)
        page.wait_for_timeout(10)
    res = page.evaluate(r"""async () => {
      const out = {hashes: [], blends: {started: 0, byClass: {}}, feel: null};
      return out; }""")
    hashes, blends = [], {}
    page.evaluate("__bbReseed()")
    for i in range(900):
        page.clock.run_for(20)
        if (i + 1) % 20 == 0:
            hashes.append(page.evaluate("__bbHash()"))
    res["hashes"] = hashes
    res.update(page.evaluate(r"""() => { const v = __island.games.current.session.debug.view, m = v.metrics();
      const st = (v.characters || []).map(c => c.motion?.motionBlend).filter(Boolean);
      const blends = st.reduce((a, s) => { a.started += s.started; a.finished += s.finished; a.interrupted += s.interrupted; for (const [k, c] of Object.entries(s.byClass)) a.byClass[k] = (a.byClass[k] || 0) + c; return a; }, {started: 0, finished: 0, interrupted: 0, byClass: {}});
      return {blends: st.length ? blends : null, motionBlendCharacters: st.length, feel: m.ballFeel || null}; }"""))
    if shots:
        grab(page, "() => { const v = __island.games.current.session.debug.view, m = __island.games.current.session.debug.model; v.render(m.renderState?.() ?? m.getState(), 0, 16); }", out / f"soccer-{label}.jpg")
    # render cost on the same frozen fake time: repeated draws of the current state
    res["cost"] = page.evaluate(r"""async () => { const v = __island.games.current.session.debug.view, s = __island.games.current.session.debug.model, gl = v.renderer.getContext(), t = [];
      const st = s.renderState?.() ?? s.getState();
      for (let i = 0; i < 4; i++) { v.render(st, 1/60, 16); gl.finish(); }
      for (let i = 0; i < 40; i++) { const a = __realNow(); v.render(st, 1/60, 16); gl.finish(); t.push(__realNow() - a); }
      t.sort((a, b) => a - b); return {median: +t[20].toFixed(2), p25: +t[10].toFixed(2), p75: +t[30].toFixed(2), n: 40}; }""")
    res["isolated"] = page.evaluate(ISOLATED, {"sport": "soccer"})
    res["errors"], res["requests"] = errors, sorted(requests)
    context.close()
    return res


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(ISLAND / "verification/blend-ball-v25-12"))
    ap.add_argument("--chrome", default="/usr/bin/google-chrome")
    ap.add_argument("--games", default="streetSlam,soccer")
    ap.add_argument("--labels", default="")
    ap.add_argument("--steps", type=int, default=STEPS)
    args = ap.parse_args()
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    servers = {"main": serve(True), "branch": serve(False)}
    runs = {
        "streetSlam": [("main", "main", ""), ("off", "branch", ""), ("off2", "branch", ""), ("blend", "branch", "&motionBlend=1"),
                       ("feel", "branch", "&ballFeel=1"), ("both", "branch", "&motionBlend=1&ballFeel=1"),
                       ("feet", "branch", "&hoopsFootContact=1"), ("both+feet", "branch", "&motionBlend=1&ballFeel=1&hoopsFootContact=1")],
        "soccer": [("main", "main", ""), ("off", "branch", ""), ("off2", "branch", ""), ("blend", "branch", "&motionBlend=1"),
                   ("feel", "branch", "&ballFeel=1"), ("both", "branch", "&motionBlend=1&ballFeel=1")],
    }
    only = set(filter(None, args.labels.split(",")))
    globals()["STEPS"] = args.steps
    report = {}
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=args.chrome, args=FLAGS)
        for game in args.games.split(","):
            rows = {}
            for label, server, query in runs[game]:
                if only and label not in only:
                    continue
                origin = f"http://127.0.0.1:{servers[server].server_port}"
                fn = run_hoops if game == "streetSlam" else run_soccer
                rows[label] = fn(browser, origin, query, out, label, True)
                r = rows[label]
                print(game, label, "errors", len(r["errors"]), "blends", r.get("blends"), "cost", r.get("cost"), flush=True)
            base = rows.get("main")
            summary = {}
            for label, r in rows.items():
                summary[label] = {
                    "errors": r["errors"], "cost": r.get("cost"), "isolated": r.get("isolated"), "blends": r.get("blends"), "feel": r.get("feel"),
                    "hashesEqualMain": (r["hashes"] == base["hashes"]) if base else None,
                    "firstHashDiffAt": next((i for i, (a, b) in enumerate(zip(r["hashes"], base["hashes"])) if a != b), None) if base else None,
                    "hashesEqualMainPrefix": (r["hashes"] == base["hashes"][:len(r["hashes"])]) if base else None,
                    "requestsNotInMain": sorted(set(r["requests"]) - set(base["requests"])) if base else None,
                    "requestsMissingVsMain": sorted(set(base["requests"]) - set(r["requests"])) if base else None,
                    "load": r.get("load"), "seams": r.get("seams"), "feelEvents": r.get("feelEvents"), "heldBeforeFirstFrame": r.get("heldBeforeFirstFrame"),
                    "footContact": r.get("footContact"), "motionBlendAvatars": r.get("motionBlendAvatars", r.get("motionBlendCharacters")),
                    "hashes": r["hashes"], "detail": r.get("detail"),
                }
            report[game] = summary
        browser.close()
    for s in servers.values():
        s.shutdown()
    name = "browser.json" if not only else "browser-" + "-".join(sorted(only)) + ".json"
    (out / name).write_text(json.dumps(report, ensure_ascii=False, indent=1) + "\n")
    print(json.dumps({g: {k: {kk: vv for kk, vv in v.items() if kk not in ("hashes", "seams")} for k, v in r.items()} for g, r in report.items()}, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
