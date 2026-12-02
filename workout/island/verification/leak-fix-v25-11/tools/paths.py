"""paths.py SNAPSHOT NAME [maxn]: retainer paths (root -> node) for nodes named NAME, ignoring weak edges and the probe (__soak)."""
import json, sys
from collections import deque
snap = json.load(open(sys.argv[1])); target = sys.argv[2]; maxn = int(sys.argv[3]) if len(sys.argv) > 3 else 6
meta = snap['snapshot']['meta']; nf = meta['node_fields']; ef = meta['edge_fields']
nt = meta['node_types'][0]; et = meta['edge_types'][0]; N = len(nf); E = len(ef)
nodes = snap['nodes']; edges = snap['edges']; S = snap['strings']
it, inm, iid, iec = nf.index('type'), nf.index('name'), nf.index('id'), nf.index('edge_count')
etp, enm, eto = ef.index('type'), ef.index('name_or_index'), ef.index('to_node')
n = len(nodes)//N
first = [0]*(n+1)
for k in range(n): first[k+1] = first[k] + nodes[k*N+iec]
name = lambda k: S[nodes[k*N+inm]]
typ = lambda k: nt[nodes[k*N+it]]
BAN = {'__soak', '__leakMark', 'listenerTargets', 'watchedTargets', 'pending', 'contexts', 'contextRefs', 'renderers', 'rendererRefs', 'canvasFrames', 'canvas2d', 'csp'}
# forward BFS from root, skipping weak edges and the probe property
prev = {0: None}; q = deque([0])
while q:
    x = q.popleft()
    for j in range(first[x], first[x+1]):
        t = et[edges[j*E+etp]]
        if t == 'weak': continue
        nm = S[edges[j*E+enm]] if t not in ('element', 'hidden') else str(edges[j*E+enm])
        if nm in BAN: continue
        y = edges[j*E+eto]//N
        if y not in prev:
            prev[y] = (x, t, nm); q.append(y)
hits = [k for k in range(n) if (str(nodes[k*N+iid]) == target if target.isdigit() else name(k).startswith(target))]
print(len(hits), 'nodes named', target, ';', sum(1 for k in hits if k in prev), 'reachable without the probe')
for k in hits[:maxn]:
    if k not in prev: print('  unreachable without the probe:', typ(k), name(k)[:80]); continue
    path = []; x = k
    while prev[x] is not None:
        p, t, nm = prev[x]; path.append(f"{typ(x)}:{name(x)[:70]}  <-[{t}:{nm[:40]}]-"); x = p
    print('==', name(k)[:80]); print('   ' + '\n   '.join(path[:22]))
