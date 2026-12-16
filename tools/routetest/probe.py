# 中野ランプ北（府道20号）の前後を、本物の OSM から引いて、通る道の種類と名前を出す（12/16 パールさん「本線を本線と認識してないのでは」）
import json, sys
from valhalla import Actor
A = Actor(sys.argv[1])
SIG = (34.73859, 135.64674)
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
def loc(lat, lon):
    r = A.locate({'locations': [{'lat': lat, 'lon': lon}], 'verbose': True, 'costing': 'auto'})
    for x in r:
        for e in x.get('edges', []):
            i = e.get('edge_info', {}); print('  locate', round(e.get('distance', 0), 1), 'm', i.get('names'), 'class', e.get('edge', {}).get('classification', {}).get('classification'), 'use', e.get('edge', {}).get('classification', {}).get('use'), 'speed', e.get('edge', {}).get('speed'), 'fwd', e.get('edge', {}).get('forward'), 'heading', round(e.get('heading', 0)))
print('== 信号の前後の道（locate）')
for dla, dlo in [(0.0003, 0.0), (0.0, 0.0001), (0.0, -0.0001), (-0.0003, 0.0)]:
    print(' 点', dla, dlo); loc(SIG[0] + dla, SIG[1] + dlo)
def route(name, o, d):
    q = {'locations': [{'lat': o[0], 'lon': o[1], 'type': 'break'}, {'lat': d[0], 'lon': d[1], 'type': 'break'}], 'costing': 'auto', 'costing_options': {'auto': {'use_tolls': 1}}, 'units': 'kilometers', 'language': 'ja-JP', 'directions_type': 'instructions'}
    try: r = A.route(q)
    except Exception as e: print(name, 'NG', e); return
    t = r['trip']; print('==', name, round(t['summary']['length'], 2), 'km', round(t['summary']['time']), '秒')
    for m in t['legs'][0]['maneuvers']: print('  type', m['type'], m.get('street_names'), round(m['length'], 3), 'km', m['instruction'])
    shp = t['legs'][0]['shape']
    try:
        ta = A.trace_attributes({'shape': [{'lat': a, 'lon': b} for a, b in dec(shp)], 'costing': 'auto', 'shape_match': 'map_snap', 'filters': {'attributes': ['edge.names', 'edge.road_class', 'edge.use', 'edge.length', 'edge.speed', 'edge.lane_count', 'edge.drive_on_right'], 'action': 'include'}})
        for e in ta.get('edges', []): print('   edge', e.get('names'), 'class', e.get('road_class'), 'use', e.get('use'), 'len', round(e.get('length', 0), 3), 'lanes', e.get('lane_count'), 'speed', e.get('speed'))
    except Exception as e: print('  trace NG', e)
route('南→北', (SIG[0] - 0.004, SIG[1] + 0.0), (SIG[0] + 0.004, SIG[1] - 0.001))
route('北→南', (SIG[0] + 0.004, SIG[1] - 0.001), (SIG[0] - 0.004, SIG[1] + 0.0))
