# 府道20号の上の点から引き直すと、本線のまま進むか、横の細い道に寄るか（12/16 パールさん「途中ルートを無視している」）
import json, sys
from valhalla import Actor
A = Actor(sys.argv[1])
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
SIG = (34.73859, 135.64674)
def names_of(shp):
    ta = A.trace_attributes({'shape': [{'lat': a, 'lon': b} for a, b in dec(shp)], 'costing': 'auto', 'shape_match': 'map_snap', 'filters': {'attributes': ['edge.names', 'edge.road_class', 'edge.length'], 'action': 'include'}})
    tot = {}
    for e in ta.get('edges', []):
        k = (e.get('names') or ['(名前なし)'])[0] + '/' + e.get('road_class', '')
        tot[k] = tot.get(k, 0) + e.get('length', 0)
    return {k: round(v, 3) for k, v in tot.items()}

D = (34.747369, 135.648953)
SIG = (34.73859, 135.64674)
import math
def route(o, label, extra=None):
    a = {'lat': o[0], 'lon': o[1], 'type': 'break'}
    if extra: a.update(extra)
    try: rr = A.route({'locations': [a, {'lat': D[0], 'lon': D[1], 'type': 'break'}], 'costing': 'auto', 'units': 'kilometers', 'language': 'ja-JP', 'directions_type': 'instructions'})
    except Exception as ex: print(label, o, 'NG', str(ex)[:100]); return
    t = rr['trip']; print('==', label, o, round(t['summary']['length'], 2), 'km', round(t['summary']['time']), '秒', names_of(t['legs'][0]['shape']))
    for m in t['legs'][0]['maneuvers']: print('     type', m['type'], m.get('street_names'), round(m['length'], 3), 'km', m['instruction'])
# 南側の出発点：信号の南 0.3〜1.5km、府道20号の線上（trace で拾った道の点は使わず、近くの点から）
for dla in (-0.0030, -0.0050, -0.0075, -0.0100, -0.0135):
    for dlo in (0.0, -0.0004, 0.0004):
        route((SIG[0] + dla, SIG[1] + dlo), '南から')

# パールさんの出発地（南野一丁目12番付近）の候補
for o in [(34.7332, 135.6433), (34.7332, 135.6460), (34.7332, 135.6475), (34.7340, 135.6470), (34.7350, 135.6480), (34.7320, 135.6470)]:
    route(o, '出発地候補')
# 無視して右折した場所（塚脇町・中野一丁目の近く、国道170の東側の道）から
for o in [(34.7368, 135.6433), (34.7367, 135.6443), (34.7366, 135.6452), (34.7372, 135.6448), (34.7362, 135.6440), (34.7374, 135.6438)]:
    route(o, '右折した所')
