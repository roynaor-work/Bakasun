import json, sys
for f in sys.argv[1:]:
    d = json.load(open(f))
    for g in d['games']:
        cs = g['cycles']
        if not cs:
            print(f, g['game'], 'no cycles', g.get('failure', {}).get('phase'))
            continue
        hs = [round(c['city']['heap']['usedSize'] / 2**20, 2) for c in cs]
        b = g['baseline']
        print(f"{f[:-5]:14} {g['game']:13} base {round(b['heap']['usedSize']/2**20,2)} | " + ' '.join(map(str, hs))
              + f" | lis {b['listeners']}->{cs[-1]['city']['listeners']} lost {[c['city']['webglLostReachable'] for c in cs]} open {b['webglOpen']}->{cs[-1]['city']['webglOpen']}"
              + (f" FAIL {g['failure']['phase']}" if g.get('failure') else ''))
