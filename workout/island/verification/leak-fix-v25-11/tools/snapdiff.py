#!/usr/bin/env python3
"""Objects allocated after cycle A that are still alive after cycle B (3-snapshot technique), grouped, with retainer paths.
usage: snapdiff.py GAME A B OUT [control]"""
import json, os, sys
from collections import deque, Counter, defaultdict
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import soak
from playwright.sync_api import sync_playwright


def take(cdp):
    chunks = []
    h = lambda e: chunks.append(e["chunk"])
    cdp.on("HeapProfiler.addHeapSnapshotChunk", h)
    cdp.send("HeapProfiler.takeHeapSnapshot", {"reportProgress": False})
    cdp.remove_listener("HeapProfiler.addHeapSnapshotChunk", h)
    return json.loads(''.join(chunks))


def max_id(snap):
    m = snap['snapshot']['meta']; N = len(m['node_fields']); i = m['node_fields'].index('id')
    return max(snap['nodes'][k*N+i] for k in range(len(snap['nodes'])//N))


def totals(snap):
    m = snap['snapshot']['meta']; nf = m['node_fields']; N = len(nf); S = snap['strings']; ty = m['node_types'][0]
    it, inm, isz = nf.index('type'), nf.index('name'), nf.index('self_size'); nodes = snap['nodes']
    out = defaultdict(lambda: [0, 0])
    for k in range(len(nodes)//N):
        t = ty[nodes[k*N+it]]
        key = t + ':' + (S[nodes[k*N+inm]][:60] if t not in ('string', 'concatenated string', 'sliced string', 'number', 'code', 'array', 'hidden') else '*')
        out[key][0] += 1; out[key][1] += nodes[k*N+isz]
    return dict(out)


def netdiff(a, b, top=30):
    keys = set(a) | set(b)
    rows = [(k, b.get(k, [0, 0])[0] - a.get(k, [0, 0])[0], b.get(k, [0, 0])[1] - a.get(k, [0, 0])[1]) for k in keys]
    tot = sum(r[2] for r in rows)
    return tot, sorted(rows, key=lambda r: -r[2])[:top]


def analyze(snap, cut, top=25, paths_for=12):
    meta = snap['snapshot']['meta']
    nf = meta['node_fields']; ef = meta['edge_fields']
    ntypes = meta['node_types'][0]; etypes = meta['edge_types'][0]
    N = len(nf); E = len(ef)
    nodes = snap['nodes']; edges = snap['edges']; S = snap['strings']
    i_type, i_name, i_id, i_size, i_ec = (nf.index(x) for x in ('type', 'name', 'id', 'self_size', 'edge_count'))
    e_type, e_name, e_to = ef.index('type'), ef.index('name_or_index'), ef.index('to_node')
    n = len(nodes)//N
    first = [0]*(n+1)
    for k in range(n): first[k+1] = first[k] + nodes[k*N+i_ec]
    rev = [[] for _ in range(n)]
    for k in range(n):
        for j in range(first[k], first[k+1]):
            t = etypes[edges[j*E+e_type]]
            if t == 'weak': continue
            nm = edges[j*E+e_name]
            rev[edges[j*E+e_to]//N].append((k, t, S[nm] if t not in ('element', 'hidden') else str(nm)))
    name = lambda k: S[nodes[k*N+i_name]]
    typ = lambda k: ntypes[nodes[k*N+i_type]]
    groups = defaultdict(lambda: [0, 0, []])
    total = [0, 0]
    for k in range(n):
        if nodes[k*N+i_id] <= cut: continue
        t = typ(k)
        if t in ('hidden', 'synthetic'): continue
        key = (t, name(k)[:80])
        g = groups[key]; g[0] += 1; g[1] += nodes[k*N+i_size]; total[0] += 1; total[1] += nodes[k*N+i_size]
        if len(g[2]) < 3: g[2].append(k)
    ranked = sorted(groups.items(), key=lambda kv: -kv[1][1])[:top]
    def path(k):
        prev = {k: None}; q = deque([k])
        while q:
            x = q.popleft()
            if x == 0:
                out = []
                while prev[x] is not None:
                    y, t, nm = prev[x]
                    out.append(f"{typ(x)}:{name(x)[:60]} -[{t}:{nm[:40]}]->"); x = y
                out.append(f"{typ(x)}:{name(x)[:60]}")
                return out
            for (p, t, nm) in rev[x]:
                if p not in prev: prev[p] = (x, t, nm); q.append(p)
        return ['(unreachable from root)']
    res = {'newCount': total[0], 'newBytes': total[1], 'groups': []}
    for i, ((t, nm), (c, b, ks)) in enumerate(ranked):
        entry = {'type': t, 'name': nm, 'count': c, 'bytes': b}
        if i < paths_for: entry['path'] = path(ks[0])
        res['groups'].append(entry)
    return res


def main():
    game, a, b, outp = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4]
    timeout = 120000
    with soak.local_server() as origin, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROME'), args=soak.FLAGS, headless=True)
        context = browser.new_context(viewport=soak.VIEWPORT, has_touch=True, is_mobile=True, device_scale_factor=1,
                                      service_workers="block", reduced_motion="reduce")
        attempts = {"external": Counter(), "wasm": Counter()}
        context.route("**/*", lambda route: soak.blocked_route(route, origin, attempts))
        if not os.environ.get('NO_PROBE'):
            context.add_init_script(path=os.path.join(os.path.dirname(os.path.abspath(__file__)), "probe.js"))
        page = context.new_page(); page.set_default_timeout(timeout)
        from urllib.parse import urlencode
        q = {"dev": 1, "quality": "high", "autoIdleMs": 86400000, "adapt": 1,
             **dict(kv.split("=", 1) for kv in os.environ.get("SOAK_QUERY", "").split("&") if "=" in kv)}
        page.goto(f"{origin}/workout/island/?{urlencode(q)}", wait_until="domcontentloaded")
        page.wait_for_function("() => window.__island?.view.metrics().avatarLoaded")
        page.evaluate("""() => { const {engine, ui, games} = __island; engine.setAvatar({name:'בדיקה', created:true});
          engine.skipTutorial(); games.sound.setMuted(true); ui.closeModal(); }""")
        cdp = context.new_cdp_session(page)
        page.wait_for_function(soak.CITY)
        page.evaluate("() => new Promise(r => setTimeout(r, 2500))")
        cut = None; heaps = []
        for c in range(1, b+1):
            if game != 'control':
                soak.open_game(page, game, timeout)
                page.wait_for_function("() => new Promise(r => setTimeout(() => r(true), 1000))")
                if not page.locator('.game-screen [data-action="game-exit"]').count():
                    soak.press(page, '.game-screen [data-action="game-pause"]', timeout)
                soak.press(page, '.game-screen [data-action="game-exit"]', timeout)
            else:
                page.evaluate("() => new Promise(r => setTimeout(r, 2500))")
            page.wait_for_function(soak.CITY)
            page.evaluate("() => new Promise(r => setTimeout(r, 1500))")
            cdp.send("HeapProfiler.collectGarbage")
            heaps.append(round(cdp.send("Runtime.getHeapUsage")["usedSize"]/2**20, 3))
            print(game, c, heaps[-1], flush=True)
            if c == a:
                sa = take(cdp); cut = max_id(sa); ta = totals(sa); del sa
        snap = take(cdp)
        heaps.append(round(cdp.send("Runtime.getHeapUsage")["usedSize"]/2**20, 3))
        tb = totals(snap)
        tot, rows = netdiff(ta, tb)
        print('NET live self-size growth A->B', tot)
        for r in rows: print(f"   NET {r[2]:>9} {r[1]:>6} {r[0]}")
        res = analyze(snap, cut)
        res['net'] = {'total': tot, 'rows': rows}
        res.update(game=game, a=a, b=b, heaps=heaps, query=q)
        json.dump(res, open(outp, 'w'), ensure_ascii=False, indent=1)
        print('new objects', res['newCount'], 'bytes', res['newBytes'])
        for g in res['groups']:
            print(f"{g['bytes']:>9} {g['count']:>6} {g['type']}:{g['name']}")
            if 'path' in g: print('      ' + '\n      '.join(g['path'][:18]))
        browser.close()


if __name__ == '__main__':
    main()
