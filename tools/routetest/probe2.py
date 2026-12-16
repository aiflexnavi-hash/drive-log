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
# 府道20号の点を探す：信号の南北に 600m 引いて、府道20号の edge の座標を拾う
q = {'locations': [{'lat': SIG[0] - 0.004, 'lon': SIG[1], 'type': 'break'}, {'lat': SIG[0] + 0.004, 'lon': SIG[1] - 0.001, 'type': 'break'}], 'costing': 'auto', 'units': 'kilometers'}
r = A.route(q); pts = dec(r['trip']['legs'][0]['shape'])
ta = A.trace_attributes({'shape': [{'lat': a, 'lon': b} for a, b in pts], 'costing': 'auto', 'shape_match': 'map_snap', 'filters': {'attributes': ['edge.names', 'edge.begin_shape_index', 'edge.end_shape_index'], 'action': 'include'}})
on = [e for e in ta['edges'] if e.get('names') and '枚方富田林泉佐野線' in e['names']]
print('府道20号の区間', [(e['begin_shape_index'], e['end_shape_index']) for e in on][:3], 'の点数', len(pts))
cands = []
for e in on[:10]:
    cands.append(pts[(e['begin_shape_index'] + e['end_shape_index']) // 2])
for i, o in enumerate(cands[:6]):
    d = (SIG[0] + 0.006, SIG[1] - 0.0015)
    for label, extra in [('今の引き方', {}), ('本線に寄せる(tertiary以上・半径30m)', {'search_filter': {'min_road_class': 'tertiary'}, 'radius': 30})]:
        for hd in (None, 0):
            a = {'lat': o[0], 'lon': o[1], 'type': 'break'}; a.update(extra)
            if hd is not None: a['heading'] = hd; a['heading_tolerance'] = 60
            try: rr = A.route({'locations': [a, {'lat': d[0], 'lon': d[1], 'type': 'break'}], 'costing': 'auto', 'units': 'kilometers'})
            except Exception as ex: print(i, label, hd, 'NG', str(ex)[:80]); continue
            t = rr['trip']; print(i, round(o[0], 5), round(o[1], 5), label, 'heading', hd, round(t['summary']['length'], 2), 'km', names_of(t['legs'][0]['shape']))
