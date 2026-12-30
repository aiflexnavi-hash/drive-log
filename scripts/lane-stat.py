#!/usr/bin/env python3
# OpenStreetMap の道に「車線の数（lanes）」「曲がる車線（turn:lanes）」がどれだけ付いているかを数えるだけ（取り込みはしない）。
# 使い方：lane-stat.py region.pbf -o out.json   /   lane-stat.py --sum a.json b.json ...  （合計と割合を表にする）
# 数えるのは車が通る道（highway=motorway〜residential と _link）。長さ(km)の割合と本数の割合を、道の種類ごとに出す。大阪（緯度34.4〜35.1・経度135.0〜135.8）は別に数える。
# データ © OpenStreetMap contributors（ODbL）。数を出すだけで、データそのものは保存しない。
import sys, json, math
CAR = ('motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential')
def kind(h):
    h = (h or '').replace('_link', '')
    return h if h in CAR else None
def empty(): return {'n': 0, 'km': 0.0, 'lanes': 0, 'lanes_km': 0.0, 'turn': 0, 'turn_km': 0.0, 'oneway_lanes_fb': 0}
def count(pbf):
    import osmium
    out = {}
    def add(group, k, km, t):
        g = out.setdefault(group, {}).setdefault(k, empty())
        g['n'] += 1; g['km'] += km
        if t.get('lanes'): g['lanes'] += 1; g['lanes_km'] += km
        if any(x in t for x in ('turn:lanes', 'turn:lanes:forward', 'turn:lanes:backward')): g['turn'] += 1; g['turn_km'] += km
        if 'lanes:forward' in t or 'lanes:backward' in t: g['oneway_lanes_fb'] += 1
    class H(osmium.SimpleHandler):
        def way(s, w):
            k = kind(w.tags.get('highway'))
            if not k: return
            pts = [(n.location.lat, n.location.lon) for n in w.nodes if n.location.valid()]
            if len(pts) < 2: return
            km = sum(math.hypot((a[0] - b[0]) * 111.0, (a[1] - b[1]) * 111.0 * math.cos(a[0] * math.pi / 180)) for a, b in zip(pts, pts[1:]))
            t = {x.k: x.v for x in w.tags}
            add('all', k, km, t)
            if 34.4 < pts[0][0] < 35.1 and 135.0 < pts[0][1] < 135.8: add('osaka', k, km, t)
    H().apply_file(pbf, locations=True)
    return out
def table(tot):
    L = []
    for g in ('all', 'osaka'):
        if g not in tot: continue
        L += ['', '### ' + ('全国' if g == 'all' else '大阪（緯度34.4〜35.1・経度135.0〜135.8）'), '', '| 道の種類 | 本数 | 長さ(km) | 車線の数が付く(長さ) | 曲がる車線が付く(長さ) |', '|---|---|---|---|---|']
        for k in CAR + ('合計',):
            if k == '合計':
                r = empty()
                for v in tot[g].values():
                    for a in r: r[a] += v[a]
            else:
                r = tot[g].get(k)
                if not r: continue
            p = lambda a, b: '%.1f%%' % (100.0 * a / b) if b else '-'
            L.append('| %s | %d | %.0f | %s | %s |' % (k, r['n'], r['km'], p(r['lanes_km'], r['km']), p(r['turn_km'], r['km'])))
    return '\n'.join(L)
if __name__ == '__main__':
    a = sys.argv[1:]
    if a and a[0] == '--sum':
        tot = {}
        for f in a[1:]:
            for g, ks in json.load(open(f)).items():
                for k, v in ks.items():
                    t = tot.setdefault(g, {}).setdefault(k, empty())
                    for x in v: t[x] += v[x]
        print(table(tot))
    else:
        o = a[a.index('-o') + 1]
        json.dump(count(a[0]), open(o, 'w'))
