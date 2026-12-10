#!/usr/bin/env python3
# 日本のタクシー乗り場（OpenStreetMap の amenity=taxi）を、0.5度ごとのファイル ranks/<y>_<x>.json にする（12/11 パールさん「まずは正確に乗り場を見つけるとこから」）。
# 使い方：build-ranks-jp.py region.pbf ... -o out.jsonl   （地方ごと）
#         build-ranks-jp.py --merge a.jsonl ... -d ranks    （まとめて0.5度ごとに分ける）
# 1つの乗り場 = [緯度, 経度, 名前（無ければ ''）, 台数（capacity。無ければ 0）, 'n' 点 / 'w' 線・面（線・面は点の真ん中）]
import sys, json, math, os

def extract(pbfs, out):
    import osmium
    rows = []
    class H(osmium.SimpleHandler):
        def node(self, n):
            if n.tags.get('amenity') == 'taxi' and n.location.valid():
                rows.append([round(n.location.lat, 6), round(n.location.lon, 6), nm(n.tags), cap(n.tags), 'n'])
        def way(self, w):
            if w.tags.get('amenity') != 'taxi': return
            pts = [(r.location.lat, r.location.lon) for r in w.nodes if r.location.valid()]
            if not pts: return
            rows.append([round(sum(p[0] for p in pts) / len(pts), 6), round(sum(p[1] for p in pts) / len(pts), 6), nm(w.tags), cap(w.tags), 'w'])
    def nm(t): return (t.get('name') or t.get('name:ja') or t.get('description') or '')[:40]
    def cap(t):
        try: return int(t.get('capacity') or 0)
        except ValueError: return 0
    with open(out, 'w', encoding='utf-8') as f:
        for p in pbfs:
            rows.clear()
            H().apply_file(p, locations=True, idx='flex_mem')
            for r in rows: f.write(json.dumps(r, ensure_ascii=False) + '\n')
            print(p, len(rows), 'ranks', file=sys.stderr)

def dist(a, b):
    return math.hypot((a[0] - b[0]) * 111000, (a[1] - b[1]) * 111000 * math.cos(math.radians(a[0])))

def merge(files, d):
    allr = []
    for fn in files:
        with open(fn, encoding='utf-8') as f:
            allr += [json.loads(l) for l in f if l.strip()]
    allr.sort(key=lambda r: (not r[2], r[4] != 'n'))   # 名前のある点を先に残す
    keep = []
    for r in allr:   # 同じ乗り場の点と面（20m以内）は1つに
        q = next((k for k in keep if dist(k, r) < 20), None)
        if q:
            if not q[2] and r[2]: q[2] = r[2]
            if not q[3] and r[3]: q[3] = r[3]
            continue
        keep.append(r)
    os.makedirs(d, exist_ok=True)
    for fn in os.listdir(d):
        if fn.endswith('.json'): os.remove(os.path.join(d, fn))
    b = {}
    for r in keep: b.setdefault(f'{math.floor(r[0] * 2)}_{math.floor(r[1] * 2)}', []).append(r[:4])
    for k, L in b.items():
        L.sort()
        with open(os.path.join(d, k + '.json'), 'w', encoding='utf-8') as f: json.dump(L, f, ensure_ascii=False, separators=(',', ':'))
    with open(os.path.join(d, 'index.json'), 'w', encoding='utf-8') as f: json.dump({'n': len(keep), 'cells': sorted(b)}, f)
    print(len(b), 'files', len(keep), 'ranks', file=sys.stderr)

if __name__ == '__main__':
    a = sys.argv[1:]
    if a and a[0] == '--merge':
        i = a.index('-d'); merge(a[1:i], a[i + 1])
    else:
        i = a.index('-o'); extract(a[:i], a[i + 1])
