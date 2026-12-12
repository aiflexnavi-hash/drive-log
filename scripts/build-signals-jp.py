#!/usr/bin/env python3
# 日本の信号（OpenStreetMap の highway=traffic_signals）を、0.1度ごとのファイル sig/<y>_<x>.json にする。
# 使い方：build-signals-jp.py region.pbf ... -o out.jsonl   （地方ごと：信号を1行1つで書き出す）
#         build-signals-jp.py --merge a.jsonl b.jsonl ... -d sig   （まとめて0.1度ごとに分ける）
# 1つの信号 = [緯度, 経度, 交差点の名前（信号の点の name。無ければ ''）, 交わる道の名前（「御堂筋×曽根崎通」。無ければ ''）]
# 名前のある道が信号の点を通っていれば、その道の名前を集める。同じ交差点の別の灯器（約15m以内）は1つにまとめる。
# 交差点の名前は、信号の点に無くても、近くの「名前のある交差点の点」（junction=yes などの name。大阪の「梅新東」など）から足す（60m 以内の一番近いもの）。
# 信号の無い名前つき交差点は jn/<y>_<x>.json に [緯度, 経度, 名前] で別に書く（地図の🚦には出さず、交差点の名前さがしにだけ使う）。
import sys, json, math, os

def extract(pbfs, out):
    import osmium
    sig = {}
    roads = {}
    jn = []
    class H(osmium.SimpleHandler):
        def node(self, n):
            if n.tags.get('highway') == 'traffic_signals' and n.location.valid():
                nm = n.tags.get('name') or n.tags.get('name:ja') or n.tags.get('junction:name') or ''
                sig[n.id] = (round(n.location.lat, 5), round(n.location.lon, 5), nm[:30])
            elif n.location.valid() and (n.tags.get('junction') or n.tags.get('junction:name')) and (n.tags.get('name') or n.tags.get('junction:name')) and n.tags.get('highway') not in ('bus_stop', 'motorway_junction'):
                nm = (n.tags.get('junction:name') or n.tags.get('name') or n.tags.get('name:ja'))[:30]
                jn.append((round(n.location.lat, 5), round(n.location.lon, 5), nm))
        def way(self, w):
            if 'highway' not in w.tags: return
            nm = w.tags.get('name') or w.tags.get('ref') or ''
            if not nm: return
            nm = nm[:30]
            for r in w.nodes:
                if r.ref in sig:
                    l = roads.setdefault(r.ref, [])
                    if nm not in l: l.append(nm)
    with open(out, 'w', encoding='utf-8') as f:
        for p in pbfs:
            sig.clear(); roads.clear(); jn.clear()
            H().apply_file(p, locations=False)   # PBF は点 → 道の順に並んでいるので1回で読める
            for i, (la, ln, nm) in sig.items():
                f.write(json.dumps([la, ln, nm, '×'.join(roads.get(i, [])[:2])], ensure_ascii=False) + '\n')
            for la, ln, nm in jn:
                f.write(json.dumps([la, ln, nm, '', 'j'], ensure_ascii=False) + '\n')
            print(p, len(sig), 'signals', len(jn), 'named junctions', file=sys.stderr)

def dist(a, b):
    return math.hypot((a[0] - b[0]) * 111000, (a[1] - b[1]) * 111000 * math.cos(math.radians(a[0])))

def merge(files, d):
    buckets = {}
    jns = {}
    for fn in files:
        with open(fn, encoding='utf-8') as f:
            for line in f:
                s = json.loads(line)
                k = f'{math.floor(s[0] * 10 + 1e-9)}_{math.floor(s[1] * 10 + 1e-9)}'
                if len(s) > 4 and s[4] == 'j': jns.setdefault(k, []).append(s[:3]); continue
                buckets.setdefault(k, []).append(s)
    # 名前のない信号に、60m 以内の一番近い名前つき交差点の名前を足す（マスの境目もあるので、まわり9マスの交差点を見る）
    jgrid = {}
    for L in jns.values():
        for j in L: jgrid.setdefault((round(j[0] / 0.001), round(j[1] / 0.001)), []).append(j)
    used = set(); named = 0
    for L in buckets.values():
        for s in L:
            if s[2]: continue
            best = None
            gy, gx = round(s[0] / 0.001), round(s[1] / 0.001)
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    for j in jgrid.get((gy + dy, gx + dx), []):
                        dd = dist(j, s)
                        if dd < 60 and (best is None or dd < best[0]): best = (dd, j)
            if best: s[2] = best[1][2]; used.add(id(best[1])); named += 1
    print('named from junctions', named, file=sys.stderr)
    os.makedirs(d, exist_ok=True)
    n = 0
    for k, L in buckets.items():
        L.sort(key=lambda s: (not s[2], not s[3]))   # 名前のあるものを先に残す
        grid, out = {}, []
        for s in L:
            gy, gx = round(s[0] / 0.0002), round(s[1] / 0.0002)
            near = None
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    for q in grid.get((gy + dy, gx + dx), []):
                        if dist(q, s) < 15: near = q; break
                    if near: break
                if near: break
            if near:
                if not near[2] and s[2]: near[2] = s[2]
                if not near[3] and s[3]: near[3] = s[3]
                continue
            grid.setdefault((gy, gx), []).append(s); out.append(s)
        out.sort(key=lambda s: (s[0], s[1]))
        with open(os.path.join(d, k + '.json'), 'w', encoding='utf-8') as f:
            json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
        n += len(out)
    jd = os.path.join(os.path.dirname(d.rstrip('/')) or '.', 'jn'); os.makedirs(jd, exist_ok=True)
    nj = 0
    for k, L in jns.items():
        out = sorted({(j[0], j[1], j[2]) for j in L})
        with open(os.path.join(jd, k + '.json'), 'w', encoding='utf-8') as f:
            json.dump([list(x) for x in out], f, ensure_ascii=False, separators=(',', ':'))
        nj += len(out)
    print(len(jns), 'jn files', nj, 'named junctions', file=sys.stderr)
    # 表がある印（ここに無いマス＝信号が1つも無いマス。サーバーはそう扱う）
    with open(os.path.join(d, 'index.json'), 'w', encoding='utf-8') as f:
        json.dump({'n': n, 'files': len(buckets)}, f)
    print(len(buckets), 'files', n, 'signals', file=sys.stderr)

if __name__ == '__main__':
    a = sys.argv[1:]
    if a and a[0] == '--merge':
        i = a.index('-d'); merge(a[1:i], a[i + 1])
    else:
        i = a.index('-o'); extract(a[:i], a[i + 1])
