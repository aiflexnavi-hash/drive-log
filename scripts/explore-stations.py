#!/usr/bin/env python3
# 調べ用（一時）：決めた駅のまわり250mにある道・入口・乗り場などのタグを書き出す
import sys, json, math, osmium
WANT = set(sys.argv[2].split(','))
pbf = sys.argv[1]
st = []
class S(osmium.SimpleHandler):
    def node(self, n):
        t = n.tags
        if (t.get('railway') in ('station', 'halt') or t.get('public_transport') == 'station') and t.get('name') in WANT:
            st.append((n.location.lat, n.location.lon, t.get('name'), dict(t)))
S().apply_file(pbf)
print('stations', len(st))
for s in st: print('ST', json.dumps(s, ensure_ascii=False))
def d(a, b, c, e): return math.hypot((a - c) * 111000, (b - e) * 111000 * math.cos(math.radians(a)))
def near(lat, lon, r=250):
    return [s for s in st if d(lat, lon, s[0], s[1]) < r]
class H(osmium.SimpleHandler):
    def node(self, n):
        t = n.tags
        if not n.location.valid() or not len(t): return
        keys = ('entrance', 'amenity', 'highway', 'public_transport', 'railway', 'parking', 'name')
        if not any(k in t for k in keys): return
        for s in near(n.location.lat, n.location.lon):
            print('N', s[2], round(d(n.location.lat, n.location.lon, s[0], s[1])), n.id, n.location.lat, n.location.lon, json.dumps(dict(t), ensure_ascii=False))
    def way(self, w):
        t = w.tags
        if not any(k in t for k in ('highway', 'amenity', 'building', 'area:highway', 'place', 'public_transport', 'railway', 'parking')): return
        try: pts = [(x.lat, x.lon) for x in w.nodes]
        except Exception: return
        if not pts: return
        for s in st:
            dm = min(d(p[0], p[1], s[0], s[1]) for p in pts)
            if dm < 250:
                L = sum(d(*pts[i], *pts[i + 1]) for i in range(len(pts) - 1))
                print('W', s[2], round(dm), w.id, 'closed' if w.nodes[0].ref == w.nodes[-1].ref else 'open', round(L), json.dumps(dict(t), ensure_ascii=False), json.dumps([pts[0], pts[len(pts)//2], pts[-1]]))
H().apply_file(pbf, locations=True, idx='flex_mem')
