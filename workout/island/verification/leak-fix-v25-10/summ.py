import json,sys
for f in sys.argv[1:]:
  d=json.load(open(f))
  for g in d['games']:
    b=g.get('baseline'); cs=g['cycles']
    fail=g.get('failure',{}).get('phase')
    if not b: print(f,g['game'],'FAIL',fail);continue
    l=cs[-1]['city'] if cs else None
    h=lambda x:round(x['heap']['usedSize']/2**20,2)
    print(f"{f:26} {g["game"]:14} n={len(cs)} heap {h(b)}->{h(cs[0]['city']) if cs else '-'}->{h(l) if l else '-'} lis {b['listeners']}->{l['listeners'] if l else '-'} glOpen {b['webglOpen']}->{l['webglOpen'] if l else '-'} glLost {b['webglLostReachable']}->{l['webglLostReachable'] if l else '-'} fail={fail}")
