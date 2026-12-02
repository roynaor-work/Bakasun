"""Summary table for the v25.11 leak pass. Run from the folder holding the JSON files."""
import json, os, sys
V10 = sys.argv[1] if len(sys.argv) > 1 else '../leak-fix-v25-10'
def load(f):
    p = f if os.path.exists(f) else os.path.join(V10, f)
    return {g['game']: g for g in json.load(open(p))['games']}
def pick(files):
    out = {}
    for f in files:
        for k, g in load(f).items():
            if g.get('cycles') and len(g['cycles']) >= 9: out.setdefault(k, (g, f))
    return out
MiB = lambda s: s['heap']['usedSize'] / 2**20
def slope(g):
    ys = [MiB(c['city']) for c in g['cycles'][1:]]; xs = list(range(len(ys)))
    mx = sum(xs)/len(xs); my = sum(ys)/len(ys)
    return sum((x-mx)*(y-my) for x, y in zip(xs, ys)) / sum((x-mx)**2 for x in xs)
def row(g):
    b, cs = g['baseline'], g['cycles']; e = cs[-1]['city']
    return (f"heap {MiB(b):5.2f}>{MiB(cs[0]['city']):5.2f}>{MiB(e):5.2f} (+{MiB(e)-MiB(cs[0]['city']):4.2f}, {slope(g):+.3f}/cycle) "
            f"lis {b['listeners']}>{e['listeners']} glOpen {b['webglOpen']}>{e['webglOpen']} glLost {e['webglLostReachable']} n={len(cs)}")
sets = {
    'flag0 (?leakFix=0, = before v25.10)': ['flag0.json', 'flag0-b.json', 'flag0-c.json'],
    'main v25.10 (54a94b1c1)': ['before-a.json', 'before-b.json', 'after-soccer-alien.json', 'after-soccer-wasm.json', 'after-hoops.json'],
    'this branch': ['after-a.json', 'after-b.json', 'after-c.json', 'after-d.json'],
    'exit while loading, main': ['abort-main-a.json', 'abort-main-b.json'],
    'exit while loading, this branch': ['abort-fix-c.json', 'abort-fix-a.json', 'abort-fix-b.json'],
}
games = ['control', 'soccer', 'streetSlam', 'alpineRush', 'tennis', 'islandRacing', 'navalDuel', 'fireRescue', 'alienDefense', 'boarDefense', 'catchCriminal']
for name, files in sets.items():
    data = pick(files)
    print(f"\n== {name}")
    for k in games:
        if k in data: print(f"  {k:14} {row(data[k][0])}   [{data[k][1]}]")
