# 変な経路の機械検出（12/16 パールさん「変なルート案内するのが気になる」）。ランダムな出発地・目的地を本物の OSM で引いて数える
import json, sys, random, math
from valhalla import Actor
A = Actor(sys.argv[1])
N = int(sys.argv[2]) if len(sys.argv) > 2 else 300
MP = float(sys.argv[3]) if len(sys.argv) > 3 else 5
random.seed(7)
BB = (34.705, 135.59, 34.775, 135.715)
def dec(s):
    i = la = ln = 0; out = []
    while i < len(s):
        for w in (0, 1):
            r = sh = 0
            while True:
                b = ord(s[i]) - 63; i += 1; r |= (b & 31) << sh; sh += 5
                if b < 32: break
            d = ~(r >> 1) if r & 1 else r >> 1
            if w: ln += d
            else: la += d
        out.append((la / 1e6, ln / 1e6))
    return out
def hav(a, b):
    return math.hypot((a[0]-b[0])*111.0, (a[1]-b[1])*111.0*math.cos(math.radians(a[0])))
stats = {'routes': 0, 'fail': 0, 'sidepass': 0, 'zigzag': 0, 'uturn': 0, 'sameturn': 0, 'circuit': 0}
ex = {k: [] for k in stats}
tot_man = tot_km = 0
while stats['routes'] + stats['fail'] < N:
    o = (random.uniform(BB[0], BB[2]), random.uniform(BB[1], BB[3])); d = (random.uniform(BB[0], BB[2]), random.uniform(BB[1], BB[3]))
    sl = hav(o, d)
    if sl < 1.5 or sl > 6: continue
    try:
        rr = A.route({'locations': [{'lat': o[0], 'lon': o[1], 'type': 'break'}, {'lat': d[0], 'lon': d[1], 'type': 'break'}], 'costing': 'auto', 'costing_options': {'auto': {'maneuver_penalty': MP, 'use_tolls': 1}}, 'units': 'kilometers', 'language': 'ja-JP', 'directions_type': 'instructions'})
    except Exception: stats['fail'] += 1; continue
    t = rr['trip']; L = t['summary']['length']; leg = t['legs'][0]; pts = dec(leg['shape']); man = leg['maneuvers']
    stats['routes'] += 1; tot_man += len(man); tot_km += L
    tag = f"{o[0]:.5f},{o[1]:.5f}→{d[0]:.5f},{d[1]:.5f} {L:.1f}km"
    def flag(k, extra=''):
        stats[k] += 1
        if len(ex[k]) < 8: ex[k].append(tag + ' ' + extra)
    if L / sl > 1.6: flag('circuit', f'直線{sl:.1f}km')
    if any(m['type'] in (12, 13) for m in man): flag('uturn')
    for i in range(1, len(man) - 2):
        if man[i]['length'] < 0.06 and man[i+1]['length'] < 0.06 and man[i]['type'] in (9,10,11,14,15,16,12,13) and man[i+1]['type'] in (9,10,11,14,15,16,12,13): flag('zigzag', f"{man[i]['instruction']}"); break
    for i in range(1, len(man) - 1):
        m, p = man[i], man[i-1]
        a, b = set(m.get('street_names') or []), set(p.get('street_names') or [])
        if m['type'] in (10, 15) and a and a & b: flag('sameturn', f"{m['instruction']}"); break
    # 側道：名前つきの道 X → 短い別の道（名前なし/別名）→ また X
    nm = [(tuple(m.get('street_names') or []), m['length'], m['type']) for m in man]
    for i in range(len(nm)):
        if not nm[i][0]: continue
        gap = 0
        for j in range(i + 1, min(len(nm), i + 6)):
            gap += nm[j][1]
            if gap > 0.8: break
            if nm[j][0] and set(nm[j][0]) & set(nm[i][0]) and j > i + 1 and any(not nm[k][0] or not (set(nm[k][0]) & set(nm[i][0])) for k in range(i + 1, j)):
                flag('sidepass', f"{'/'.join(nm[i][0][:1])} から {gap*1000:.0f}m 離れて戻る"); break
        else: continue
        break
print('maneuver_penalty', MP, '件数', json.dumps(stats, ensure_ascii=False), '曲がり/km', round(tot_man / max(tot_km, 1), 2))
for k, v in ex.items():
    if v: print('--', k)
    for s in v: print('  ', s)
