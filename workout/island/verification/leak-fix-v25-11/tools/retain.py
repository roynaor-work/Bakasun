#!/usr/bin/env python3
"""Run N cycles of one game, mark reachable lost WebGL contexts, take a heap snapshot and print retainer paths."""
import json, os, sys
from collections import deque, Counter
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import soak
from playwright.sync_api import sync_playwright


def analyze(snap):
    meta = snap['snapshot']['meta']
    nf = meta['node_fields']; ef = meta['edge_fields']
    ntypes = meta['node_types'][0]; etypes = meta['edge_types'][0]
    N = len(nf); E = len(ef)
    nodes = snap['nodes']; edges = snap['edges']; strings = snap['strings']
    i_type, i_name, i_ec = nf.index('type'), nf.index('name'), nf.index('edge_count')
    e_type, e_name, e_to = ef.index('type'), ef.index('name_or_index'), ef.index('to_node')
    n = len(nodes)//N
    first = [0]*(n+1)
    for k in range(n): first[k+1] = first[k] + nodes[k*N+i_ec]
    rev = [[] for _ in range(n)]
    for k in range(n):
        for j in range(first[k], first[k+1]):
            t = etypes[edges[j*E+e_type]]
            if t == 'weak': continue
            to = edges[j*E+e_to]//N
            nm = edges[j*E+e_name]
            nm = strings[nm] if t not in ('element', 'hidden') else str(nm)
            rev[to].append((k, t, nm))
    name = lambda k: strings[nodes[k*N+i_name]]
    typ = lambda k: ntypes[nodes[k*N+i_type]]
    marks = [(k, name(k)) for k in range(n) if typ(k) == 'object' and name(k) == 'LeakMark']
    out = []
    for ctx, label in marks:
        prev = {ctx: None}; q = deque([ctx]); found = None
        while q:
            x = q.popleft()
            if x == 0: found = x; break
            for (p, t, nm) in rev[x]:
                if p in prev: continue
                prev[p] = (x, t, nm); q.append(p)
        path = []
        if found is not None:
            x = found
            while prev[x] is not None:
                y, t, nm = prev[x]
                path.append(f"{typ(x)}:{name(x)[:70]} -[{t}:{nm[:50]}]->")
                x = y
            path.append(f"{typ(x)}:{name(x)}")
        out.append({'label': label, 'path': path})
    return out


def main():
    game = sys.argv[1]; cycles = int(sys.argv[2]); outp = sys.argv[3]
    timeout = 120000
    with soak.local_server() as origin, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROME'), args=soak.FLAGS, headless=True)
        context = browser.new_context(viewport=soak.VIEWPORT, has_touch=True, is_mobile=True, device_scale_factor=1,
                                      service_workers="block", reduced_motion="reduce")
        attempts = {"external": Counter(), "wasm": Counter()}
        context.route("**/*", lambda route: soak.blocked_route(route, origin, attempts))
        context.add_init_script(path=os.path.join(os.path.dirname(os.path.abspath(__file__)), "probe-mark.js"))
        page = context.new_page(); page.set_default_timeout(timeout)
        from urllib.parse import urlencode
        q = {"dev": 1, "quality": "high", "autoIdleMs": 86400000, "adapt": 1,
             **dict(kv.split("=", 1) for kv in os.environ.get("SOAK_QUERY", "").split("&") if "=" in kv)}
        page.goto(f"{origin}/workout/island/?{urlencode(q)}", wait_until="domcontentloaded")
        page.wait_for_function("() => window.__island?.view.metrics().avatarLoaded")
        page.evaluate("""() => { const {engine, ui, games} = __island; engine.setAvatar({name:'בדיקה', created:true});
          engine.skipTutorial(); games.sound.setMuted(true); ui.closeModal(); }""")
        cdp = context.new_cdp_session(page)
        soak.city_frame(page)
        for c in range(1, cycles+1):
            page.evaluate("c => __soak.phase(c)", c)
            if os.environ.get("ABORT_MS"):
                page.evaluate("id => { const {engine, games} = __island; if (!engine.state.instructionsSeen.includes(id)) engine.state.instructionsSeen.push(id); games.launch(id, undefined, 1); }", game)
                page.wait_for_function("id => document.querySelector('.game-screen')?.dataset.game === id && Boolean(__island.games.current)", arg=game)
                page.evaluate("ms => __soak.delay(ms)", int(os.environ["ABORT_MS"]))
            else:
                soak.open_game(page, game, timeout)
                page.wait_for_function("c => { const a = __soak.activity(c); return a.gpuFrames >= 3 || a.canvasClears >= 3; }", arg=c)
                page.evaluate("ms => __soak.delay(ms)", int(os.environ.get("PLAY_MS", "1000")))
            if not page.locator('.game-screen [data-action="game-exit"]').count():
                soak.press(page, '.game-screen [data-action="game-pause"]', timeout)
            soak.press(page, '.game-screen [data-action="game-exit"]', timeout)
            page.evaluate("() => __soak.phase(0)")
            soak.city_frame(page)
            page.evaluate("ms => __soak.delay(ms)", 650)
        page.evaluate("ms => __soak.delay(ms)", int(os.environ.get("SETTLE_MS", "0")))
        print('QUAD shared sprite quad dispose listeners', page.evaluate("async () => { const T = await import('/workout/island/vendor/three.module.js'); return (new T.Sprite().geometry._listeners?.dispose || []).length; }"), flush=True)
        for i in range(2):
            smp = soak.sample(page, cdp, True)
            print('soak sample', i, 'lost', smp['webglLostReachable'], 'open', smp['webglOpen'], 'heap', round(smp['heap']['usedSize']/2**20,2), 'lis', smp['listeners'], flush=True)
            page.evaluate("ms => __soak.delay(ms)", 1500)
        if os.environ.get('NO_SNAP'):
            browser.close(); return
        cdp.send("HeapProfiler.collectGarbage")
        info = page.evaluate("() => __soak.markLost()")
        snapinfo = page.evaluate("() => { const s = __soak.snapshot(); return {gl: s.gl, listeners: s.listeners.filter(r => r[1] > 0)}; }")
        print('marked', info, flush=True)
        print('retained listeners', json.dumps(snapinfo['listeners'], ensure_ascii=False), flush=True)
        chunks = []
        cdp.on("HeapProfiler.addHeapSnapshotChunk", lambda e: chunks.append(e["chunk"]))
        cdp.send("HeapProfiler.takeHeapSnapshot", {"reportProgress": False})
        snap = json.loads(''.join(chunks))
        if os.environ.get('KEEP_SNAP'):
            open(outp + '.heapsnapshot', 'w').write(''.join(chunks))
        after = page.evaluate("() => __soak.snapshot().gl")
        print('gl after heap snapshot', after, flush=True)
        for i in range(3):
            cdp.send("HeapProfiler.collectGarbage"); page.evaluate("ms => __soak.delay(ms)", 500)
        print('gl after 3 more GCs', page.evaluate("() => __soak.snapshot().gl"), flush=True)
        res = analyze(snap)
        json.dump({'game': game, 'marked': info, 'probe': snapinfo, 'paths': res}, open(outp, 'w'), ensure_ascii=False, indent=1)
        for r in res:
            print('==', r['label']); print('\n'.join(r['path']))
        browser.close()


if __name__ == '__main__':
    main()
