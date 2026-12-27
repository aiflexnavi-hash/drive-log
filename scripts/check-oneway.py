#!/usr/bin/env python3
# 向きの確かめ：JARTIC の一方通行（向きのコードごと）と OSM の oneway を、大阪・東京の中心で比べる。合っている割合を出すだけ
import csv, io, json, math, sys, zipfile, collections, urllib.request, urllib.parse, time
def osm(bb):
    q = f'[out:json][timeout:120];way["highway"]["oneway"~"^(yes|-1)$"]({bb});out geom;'
    for u in ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']:
        for _ in range(3):
            try:
                r = urllib.request.urlopen(urllib.request.Request(u, data=urllib.parse.urlencode({'data': q}).encode(), headers={'User-Agent': 'minnavi-oneway-check/0.1'}), timeout=180)
                return json.load(r)['elements']
            except Exception as e: print('overpass', e); time.sleep(15)
    return []
for zp, bb in [('z/typeD_osaka.zip', '34.64,135.47,34.71,135.53'), ('z/typeD_tokyo.zip', '35.66,139.74,35.70,139.79')]:
    s, w, n, e = map(float, bb.split(','))
    els = osm(bb); segs = collections.defaultdict(list)
    for x in els:
        g = x.get('geometry') or []; p = [(q['lon'], q['lat']) for q in g]
        if x['tags'].get('oneway') == '-1': p = p[::-1]
        for a, b in zip(p, p[1:]): segs[(int((a[0]+b[0])*250), int((a[1]+b[1])*250))].append((a, b))
    kx = math.cos(math.radians((s+n)/2))
    def near(x, y):
        best = None
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for a, b in segs.get((int(x*500)+dx, int(y*500)+dy), []):
                    ax, ay, bx, by, px, py = a[0]*kx, a[1], b[0]*kx, b[1], x*kx, y
                    vx, vy = bx-ax, by-ay; L = vx*vx+vy*vy
                    t = 0 if L == 0 else max(0, min(1, ((px-ax)*vx+(py-ay)*vy)/L))
                    d = math.hypot(ax+t*vx-px, ay+t*vy-py)*111000
                    if d < 6 and (best is None or d < best[0]): best = (d, vx, vy)
        return best
    z = zipfile.ZipFile(zp); nm = [x for x in z.namelist() if x.endswith('.csv')][0]
    r = csv.reader(io.StringIO(z.read(nm).decode('cp932', 'ignore'))); h = next(r)
    cK, cLL, cD = h.index('共通規制種別コード'), h.index('規制場所の経度緯度'), h.index('指定・禁止方向の別コード')
    res = collections.Counter()
    for row in r:
        if row[cK] != '11': continue
        p = []
        for t in row[cLL].split(';'):
            q = t.split()
            if len(q) == 2: p.append((float(q[0]), float(q[1])))
        p = [a for i, a in enumerate(p) if i == 0 or a != p[i-1]]
        if len(p) < 2 or not (s < p[0][1] < n and w < p[0][0] < e): continue
        a, b = p[0], p[1]; m = near((a[0]+b[0])/2, (a[1]+b[1])/2)
        if not m: res[row[cD] + ':osmなし'] += 1; continue
        dot = (b[0]-a[0])*kx*m[1] + (b[1]-a[1])*m[2]
        res[row[cD] + (':並びがOSMと同じ' if dot > 0 else ':並びがOSMと逆')] += 1
    print(zp, 'osm ways', len(els), dict(sorted(res.items())))
