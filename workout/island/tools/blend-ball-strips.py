#!/usr/bin/env python3
"""8-frame strips for motion blend v1 and ball feel v1 (02/12/2026), 844x390, SwiftShader. Reads the frames found by blend-ball-browser.py
(browser.json: the blended transitions per class and the ball-feel contacts) and draws, on the same deterministic basketball steps, the
flag-off frames above the flag-on frames (one image per sequence, every 2nd engine step, close camera on the player or the ball).
Soccer: a shot and a goal on the fake clock, ball feel off above on.

    python3 workout/island/tools/blend-ball-strips.py [--out DIR]
"""
import argparse
import base64
import importlib.util
import io
import json
from pathlib import Path

from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("bb", HERE / "blend-ball-browser.py")
bb = importlib.util.module_from_spec(spec)
spec.loader.exec_module(bb)

CAM = r"""
({kind, id}) => {
  const d = __island.games.current.session.debug, v = d.view;
  let x, y, z;
  if (kind === 'player') { const av = v.avatars.get(id); const p = av.root.position; x = p.x; y = 1.0; z = p.z; v.setCameraOverride({x: x + 1.0, y: 1.5, z: z - 4.0}, {x, y, z}, 26); }
  else { let ball = null; __bbScene.traverse(o => { if (o.name === 'broadcast-basketball') ball = o; }); const w = ball.getWorldPosition(ball.position.clone()); x = w.x; y = w.y; z = w.z;
    v.setCameraOverride({x: x + .4, y: y + .7, z: z - 3.0}, {x, y, z}, 42); }
}
"""


def frames_hoops(browser, origin, query, plan, step_every=2, count=8):
    context, page, errors, _, _, _ = bb.open_hoops(browser, origin, query)
    page.evaluate("() => __island.games.current.session.debug.render()")
    shots, found = {}, {}

    def capture(item):
        pics = []
        for _ in range(count):
            page.evaluate(CAM, item)
            data = page.evaluate("() => { __island.games.current.session.debug.render(); return __bbRenderer.domElement.toDataURL('image/jpeg', .85); }")
            pics.append(Image.open(io.BytesIO(base64.b64decode(data.split(",", 1)[1]))).convert("RGB"))
            page.evaluate("n => __island.games.current.session.debug.step(n)", step_every)
        page.evaluate("() => __island.games.current.session.debug.view.setCameraOverride(null)")
        return pics
    # the first change of each class in this run (the engine is not bit-identical between page loads, so each run finds its own)
    wanted = {"hoops-ready-run", "hoops-action-run", "hoops-dribble-shot"}
    page.evaluate("() => { globalThis.__bbPrev = new Map(); }")
    for frame in range(plan.get("budget", 900)):
        hit = page.evaluate(r"""() => { const d = __island.games.current.session.debug, v = d.view; d.step(1);
          const SEL = (a, b) => { if (!a || !b || a === b) return null; const gait = /^(walk|jog|run|sprint)$/.test(b);
            if (gait && /^idle(_ready)?$/.test(a)) return 'ready-run'; if (gait && (/^layup_(left|right)$/.test(a) || /^v8:pass_/.test(a))) return 'action-run';
            if (/^dribble:/.test(a) && /^layup_(left|right)$/.test(b)) return 'dribble-shot'; return null; };
          let out = null; for (const [id, av] of v.avatars) { if (!av.root.visible) continue; const s = av.motionState, p = __bbPrev.get(id); __bbPrev.set(id, s);
            const c = SEL(p, s); if (c && !out) out = {id, cls: c, from: p, to: s}; } return out; }""")
        if hit and ("hoops-" + hit["cls"]) in wanted:
            name = "hoops-" + hit["cls"]
            wanted.discard(name)
            found[name] = {**hit, "frame": frame}
            shots[name] = capture({"kind": "player", "id": hit["id"]})
            if not wanted:
                break
    # ball: two free throws (engine debug), the shot at the rim and then the ball back on the floor
    page.evaluate("() => __island.games.current.session.debug.engine.debug.free(0, 2)")
    for name, test in (("hoops-net", "b.state === 'shot' && Math.hypot(Math.abs(b.x) - d.engine.court.rimX, b.z) < 1.6 && b.y < 3.9"), ("hoops-bounce", "b.state !== 'shot' && b.state !== 'held' && b.y < .7")):
        for frame in range(900):
            ok = page.evaluate("() => { const d = __island.games.current.session.debug; d.step(1); const b = d.engine.debug.state.ball; return " + test + "; }")
            if ok:
                found[name] = {"frame": frame}
                shots[name] = capture({"kind": "ball"})
                break
    context.close()
    return shots, errors, found


def frames_soccer(browser, origin, query, count=8):
    context, page, errors, _ = bb.open_page(browser, origin, query)
    page.clock.install(time=1798761600)  # one fixed date: a session seed may come from the clock
    page.clock.pause_at(1798761720)  # the fake time only moves through run_for (a running clock let a slow load hit the 45 s load timeout)
    page.evaluate("__bbReseed()")
    page.evaluate("""() => { const {engine, games} = __island; if (!engine.state.instructionsSeen.includes('soccer')) engine.state.instructionsSeen.push('soccer'); games.launch('soccer', undefined, 1); }""")
    for _ in range(4000):
        page.clock.run_for(20)
        if page.evaluate("() => { const v = __island.games.current?.session?.debug?.view; return !!v && !v.loading() && (v.characters?.length || 0) >= 10; }"):
            break
        page.wait_for_timeout(15)
    for _ in range(150):
        page.clock.run_for(20)
        page.wait_for_timeout(10)
    shots = {}
    # a hard shot towards the +x goal from 16 m (test setup only: the ball's state is placed, the simulation then plays it)
    for name, setup in (("soccer-shot", "{x: 30, y: .3, z: -4, vx: 26, vy: 2.2, vz: 3}"), ("soccer-goal", "{x: 46, y: .8, z: 1, vx: 24, vy: 1.6, vz: 0}")):
        page.evaluate("() => { const s = __island.games.current.session.debug.model.getState(); for (const p of s.players) p.cooldown = 1.5;"
                      f" Object.assign(s.ball, {setup}, {{owner: null, curve: 0}}); s.event = {{id: ++s.eventId, type: 'shot', team: 0, player: 0, power: 1}}; }}")
        pics = []
        for _ in range(count):
            page.clock.run_for(60)
            pics.append(soccer_grab(page))
        shots[name] = pics
        for _ in range(150):
            page.clock.run_for(20)
    # a throw-in: the ball over the touchline; the strip starts when the thrower's v24 clip hands over to his idle (the blend, with the flag)
    page.evaluate("() => { const s = __island.games.current.session.debug.model.getState(); Object.assign(s.ball, {x: 10, y: .2, z: 60, vx: 0, vy: 0, vz: 8}, {owner: null, curve: 0}); }")
    seen, info = False, None
    for _ in range(900):
        page.clock.run_for(20)
        st = page.evaluate("""() => { const v = __island.games.current.session.debug.view, s = __island.games.current.session.debug.model.getState();
          const states = (v.characters || []).map(c => c.motion?.state); const blend = (v.characters || []).map(c => c.motion?.motionBlend?.active).find(Boolean) || null;
          return {restart: !!s.restart, throwing: states.some(x => x === 'v24_throw_in'), blend}; }""")
        seen = seen or st["throwing"]
        if st["blend"] or (seen and not st["throwing"]):
            info = st
            break
    pics = []
    for _ in range(count):
        pics.append(soccer_grab(page))
        page.clock.run_for(40)
    shots["soccer-throw-idle"] = pics
    shots["_throw"] = info
    context.close()
    return shots, errors


def soccer_grab(page):
    data = page.evaluate("""() => { const d = __island.games.current.session.debug, m = d.model; d.view.render(m.renderState?.() ?? m.getState(), 0, 16); return __bbRenderer.domElement.toDataURL('image/jpeg', .85); }""")
    return Image.open(io.BytesIO(base64.b64decode(data.split(",", 1)[1]))).convert("RGB")


def strip(rows, labels, path, crop=None):
    w, h = rows[0][0].size
    scale = .5
    tw, th = int(w * scale), int(h * scale)
    out = Image.new("RGB", (tw * len(rows[0]) + 70, th * len(rows) + 4), "white")
    draw = ImageDraw.Draw(out)
    for r, (pics, label) in enumerate(zip(rows, labels)):
        draw.text((6, r * th + th // 2 - 6), label, fill="black")
        for c, im in enumerate(pics):
            out.paste(im.resize((tw, th)), (70 + c * tw, r * th + 2))
    out.save(path, quality=88)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(bb.ISLAND / "verification/blend-ball-v25-12"))
    ap.add_argument("--chrome", default="/usr/bin/google-chrome")
    ap.add_argument("--budget", type=int, default=900)
    args = ap.parse_args()
    out = Path(args.out)
    plan = {"budget": args.budget}
    server = bb.serve(False)
    origin = f"http://127.0.0.1:{server.server_port}"
    result = {"plan": plan, "errors": {}}
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=args.chrome, args=bb.FLAGS)
        off, e1, f1 = frames_hoops(browser, origin, "", plan)
        on, e2, f2 = frames_hoops(browser, origin, "&motionBlend=1&ballFeel=1", plan)
        result["errors"]["hoops"] = e1 + e2
        result["found"] = {"off": f1, "on": f2}
        for name in sorted(set(off) & set(on)):
            strip([off[name], on[name]], ["off", "on"], out / f"strip-{name}.jpg")
        soff, e3 = frames_soccer(browser, origin, "")
        son, e4 = frames_soccer(browser, origin, "&motionBlend=1&ballFeel=1")
        result["errors"]["soccer"] = e3 + e4
        result["soccerThrow"] = {"off": soff.pop("_throw"), "on": son.pop("_throw")}
        for name in soff:
            strip([soff[name], son[name]], ["off", "on"], out / f"strip-{name}.jpg")
        browser.close()
    server.shutdown()
    (out / "strips.json").write_text(json.dumps(result, ensure_ascii=False, indent=1) + "\n")
    print(json.dumps(result, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
