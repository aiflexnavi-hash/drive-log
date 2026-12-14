#!/usr/bin/env python3
# 日本の信号（OpenStreetMap の highway=traffic_signals）を、0.1度ごとのファイル sig/<y>_<x>.json にする。
# 使い方：build-signals-jp.py region.pbf ... -o out.jsonl   （地方ごと：信号を1行1つで書き出す）
#         build-signals-jp.py --merge a.jsonl b.jsonl ... -d sig   （まとめて0.1度ごとに分ける）
# 1つの信号 = [緯度, 経度, 交差点の名前（信号の点の name。無ければ ''）, 交わる道の名前（「御堂筋×曽根崎通」。無ければ ''）]
# 名前のある道が信号の点を通っていれば、その道の名前を集める。同じ交差点の別の灯器（約15m以内）は1つにまとめる。
# 交差点の名前は、信号の点に無くても、近くの「名前のある交差点の点」（junction=yes などの name。大阪の「梅新東」など）から足す（60m 以内の一番近いもの）。
# 信号の無い名前つき交差点は jn/<y>_<x>.json に [緯度, 経度, 名前] で別に書く（地図の🚦には出さず、交差点の名前さがしにだけ使う）。
import sys, json, math, os

# 車の道（交差点を数えるのに使う）。歩道・自転車道・敷地内の道は数えない
CAR = {'motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'road',
       'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link'}
SNAP_M = 40   # 止まる線の灯器から交差点までこれ以内なら、交差点の点へ寄せる

def extract(pbfs, out):
    """12/15 パールさん「信号の位置が違うね」（西九条）：OSM は灯器を止まる線ごとに描くことが多く、交差点の 20〜30m 手前に点がある。
    → 信号の点が乗っている道をたどって、40m 以内の交差点（車の道が3方向以上に分かれる点）へ寄せる。寄せたあとは同じ交差点の灯器が重なるので merge で1つになる。
    PBF は点 → 道の順なので、1回目：信号と、信号が乗る道の前後8点 / 2回目：その点が何方向に分かれるか / 3回目：その点の位置。"""
    import osmium
    sig = {}
    roads = {}
    jn = []
    seqs = []     # (信号の点, 道の前後の点の並び, 並びの中の信号の位置)
    cand = set()
    deg = {}
    loc = {}
    walk, stop = set(), set()
    class H(osmium.SimpleHandler):
        def node(self, n):
            if n.tags.get('highway') == 'traffic_signals' and n.location.valid():
                nm = n.tags.get('name') or n.tags.get('name:ja') or n.tags.get('junction:name') or ''
                sig[n.id] = (round(n.location.lat, 5), round(n.location.lon, 5), nm[:30])
                if n.tags.get('crossing') or n.tags.get('traffic_signals') == 'crossing': walk.add(n.id)   # 横断歩道だけの信号（押しボタンなど）は道の途中にあるのが正しい
                elif n.tags.get('traffic_signals:direction'): stop.add(n.id)                          # 止まる線の灯器（向きつき）
            elif n.location.valid() and (n.tags.get('junction') or n.tags.get('junction:name')) and (n.tags.get('name') or n.tags.get('junction:name')) and n.tags.get('highway') not in ('bus_stop', 'motorway_junction'):
                nm = (n.tags.get('junction:name') or n.tags.get('name') or n.tags.get('name:ja'))[:30]
                jn.append((round(n.location.lat, 5), round(n.location.lon, 5), nm))
        def way(self, w):
            if 'highway' not in w.tags: return
            refs = None
            if w.tags.get('highway') in CAR:
                refs = [r.ref for r in w.nodes]
                for i, r in enumerate(refs):
                    if r in sig:
                        a = max(0, i - 8); win = refs[a:i + 9]
                        seqs.append((r, win, i - a)); cand.update(win)
            nm = w.tags.get('name') or w.tags.get('ref') or ''
            if not nm: return
            nm = nm[:30]
            for r in w.nodes:
                if r.ref in sig:
                    l = roads.setdefault(r.ref, [])
                    if nm not in l: l.append(nm)
    class D(osmium.SimpleHandler):   # 交差点の数え方：その点から出る車の道の向きの数（道の途中なら2、端なら1）
        def way(self, w):
            if w.tags.get('highway') not in CAR: return
            refs = [r.ref for r in w.nodes]; last = len(refs) - 1
            for i, r in enumerate(refs):
                if r in cand: deg[r] = deg.get(r, 0) + (i > 0) + (i < last)
    class L(osmium.SimpleHandler):
        def node(self, n):
            if n.id in cand and n.location.valid(): loc[n.id] = (n.location.lat, n.location.lon)
    with open(out, 'w', encoding='utf-8') as f:
        for p in pbfs:
            sig.clear(); roads.clear(); jn.clear(); seqs.clear(); cand.clear(); deg.clear(); loc.clear(); walk.clear(); stop.clear()
            H().apply_file(p, locations=False)   # PBF は点 → 道の順に並んでいるので1回で読める
            D().apply_file(p, locations=False)
            L().apply_file(p, locations=False)
            pos = snap(sig, seqs, deg, loc, walk, stop)
            for i, (la, ln, nm) in sig.items():
                if i in pos: la, ln = pos[i]
                f.write(json.dumps([la, ln, nm, '×'.join(roads.get(i, [])[:2])], ensure_ascii=False) + '\n')
            for la, ln, nm in jn:
                f.write(json.dumps([la, ln, nm, '', 'j'], ensure_ascii=False) + '\n')
            print(p, len(sig), 'signals', len(pos), 'moved to junction', len(jn), 'named junctions', file=sys.stderr)

def snap(sig, seqs, deg, loc, walk=(), stop=()):
    """信号の点 → 道に沿って SNAP_M 以内のいちばん近い交差点（3方向以上）。信号の点がもう交差点なら動かさない。
    横断歩道の信号は動かさない。寄せるのは、向きつきの灯器か、同じ交差点へ寄る灯器がほかにもある時だけ（道の途中の信号を横の路地へ寄せないため）"""
    best = {}
    for sid, win, k in seqs:
        if sid in walk or deg.get(sid, 0) >= 3 or sid not in loc: best[sid] = None; continue
        for step in (1, -1):
            d, prev, j = 0.0, loc[sid], k + step
            while 0 <= j < len(win):
                q = win[j]
                if q not in loc: break
                d += dist(prev, loc[q]); prev = loc[q]
                if d > SNAP_M: break
                if deg.get(q, 0) >= 3:
                    if sid not in best or (best[sid] is not None and d < best[sid][0]): best[sid] = (d, loc[q])
                    break
                j += step
    by = {}
    for s, v in best.items():
        if v: by.setdefault(v[1], []).append(s)
    return {s: (round(v[1][0], 5), round(v[1][1], 5)) for s, v in best.items() if v and (s in stop or len(by[v[1]]) >= 2)}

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

# ───── 警察の信号（JARTIC「交通規制情報」の共通規制種別コード 98＝信号機）─────
# OpenStreetMap は描いてない信号が多い（八尾市 沼・太田あたりは0）。警察の表の信号の位置を、OSM の信号が 35m 以内に無い所だけ足す（6番目に 'p' の印。5番目はアプリで「みんなが書いた名前」の印なので 0）。
# 名前は近く（60m）の名前つき交差点（jn/）から。無ければ空（地図で押すと、みんなで名前を書ける）。
# 出典：「交通規制情報」（公益財団法人日本道路交通情報センター）を加工して作成
def police_extract(zips, pd):
    import csv, io, zipfile, collections
    pts = {}; stat = collections.Counter(); codes = collections.Counter(); samples = []
    for zp in zips:
        z = zipfile.ZipFile(zp)
        for nm in z.namelist():
            if not nm.lower().endswith('.csv'): continue
            raw = z.read(nm)
            try: t = raw.decode('cp932')
            except UnicodeDecodeError: t = raw.decode('utf-8', 'ignore')
            r = csv.reader(io.StringIO(t)); h = next(r)
            ci = {x: i for i, x in enumerate(h)}
            cK, cLL, cEnd, cUpd = ci.get('共通規制種別コード', -1), ci.get('規制場所の経度緯度', -1), ci.get('意思決定廃止日', -1), ci.get('データ更新区分コード', -1)
            if cK < 0 or cLL < 0: stat['nohdr'] += 1; continue
            for row in r:
                if len(row) <= max(cK, cLL): continue
                codes[row[cK]] += 1
                if row[cK] != '98': continue
                stat['rows'] += 1
                if len(samples) < 4: samples.append({h[i]: v for i, v in enumerate(row) if v.strip()})
                if cEnd >= 0 and cEnd < len(row) and row[cEnd].strip(): stat['ended'] += 1; continue
                if cUpd >= 0 and cUpd < len(row) and row[cUpd] == '3': stat['repealed'] += 1; continue
                ll = []
                for p in row[cLL].split(';'):
                    q = p.split()
                    if len(q) != 2: continue
                    try: ll.append((float(q[1]), float(q[0])))
                    except ValueError: pass
                if not ll: stat['nopos'] += 1; continue
                la = sum(x[0] for x in ll) / len(ll); ln = sum(x[1] for x in ll) / len(ll)
                if not (20 < la < 46 and 122 < ln < 154): stat['outside'] += 1; continue
                pts[(round(la, 5), round(ln, 5))] = 1
    print('police', dict(stat), 'points', len(pts), file=sys.stderr)
    print('codes', codes.most_common(40), file=sys.stderr)
    for x in samples: print('sample', json.dumps(x, ensure_ascii=False)[:900], file=sys.stderr)
    if stat['rows'] < 1000: sys.exit('code 98 rows too few — 表の形が変わった？')
    cells = {}
    for (la, ln) in pts: cells.setdefault(f'{math.floor(la * 10 + 1e-9)}_{math.floor(ln * 10 + 1e-9)}', []).append([la, ln])
    os.makedirs(pd, exist_ok=True)
    for f in os.listdir(pd):
        if f.endswith('.json'): os.remove(os.path.join(pd, f))
    for k, L in cells.items():
        L.sort()
        with open(os.path.join(pd, k + '.json'), 'w') as f: json.dump(L, f, separators=(',', ':'))
    with open(os.path.join(pd, 'index.json'), 'w', encoding='utf-8') as f:
        json.dump({'n': len(pts), 'files': len(cells), 'src': '「交通規制情報」（公益財団法人日本道路交通情報センター）を加工して作成'}, f, ensure_ascii=False)

def police_add(d, pd, jd):
    """sig/ の各マスに、警察の信号（sigp/）を足し直す。前に足した 'p'（6番目）は一度消す（何度回しても同じになる）。"""
    if not os.path.isdir(pd): print('no', pd, file=sys.stderr); return
    keys = {f[:-5] for f in os.listdir(pd) if f.endswith('.json') and f != 'index.json'}
    added = named = 0; ncell = 0
    def load(dd, k):
        try:
            with open(os.path.join(dd, k + '.json'), encoding='utf-8') as f: return json.load(f)
        except (FileNotFoundError, ValueError): return []
    for k in sorted(keys | {f[:-5] for f in os.listdir(d) if f.endswith('.json') and f != 'index.json'}):
        cur = load(d, k); base = [s for s in cur if not (len(s) > 5 and s[5] == 'p')]
        pol = load(pd, k)
        grid = {}
        for s in base: grid.setdefault((round(s[0] / 0.0005), round(s[1] / 0.0005)), []).append(s)
        a, b = map(int, k.split('_')); js = []
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1): js += load(jd, f'{a + dy}_{b + dx}')
        jg = {}
        for j in js: jg.setdefault((round(j[0] / 0.001), round(j[1] / 0.001)), []).append(j)
        out = list(base); mine = []
        for la, ln in pol:
            s = [la, ln]; gy, gx = round(la / 0.0005), round(ln / 0.0005)
            if any(dist(q, s) < 35 for dy in (-1, 0, 1) for dx in (-1, 0, 1) for q in grid.get((gy + dy, gx + dx), [])): continue
            if any(dist(q, s) < 20 for q in mine): continue
            nm = ''; best = 60
            gy2, gx2 = round(la / 0.001), round(ln / 0.001)
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    for j in jg.get((gy2 + dy, gx2 + dx), []):
                        dd = dist(j, s)
                        if dd < best: best = dd; nm = j[2]
            if nm: named += 1
            mine.append(s); out.append([la, ln, nm, '', 0, 'p']); added += 1
        if out == cur: continue
        if not out:
            try: os.remove(os.path.join(d, k + '.json'))
            except FileNotFoundError: pass
            continue
        out.sort(key=lambda s: (s[0], s[1])); ncell += 1
        with open(os.path.join(d, k + '.json'), 'w', encoding='utf-8') as f: json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
    n = 0; files = 0
    for f in os.listdir(d):
        if f.endswith('.json') and f != 'index.json': files += 1; n += len(load(d, f[:-5]))
    with open(os.path.join(d, 'index.json'), 'w', encoding='utf-8') as f: json.dump({'n': n, 'files': files, 'police': added}, f)
    print('police added', added, 'named', named, 'cells changed', ncell, 'total', n, file=sys.stderr)

if __name__ == '__main__':
    a = sys.argv[1:]
    if a and a[0] == '--merge':
        i = a.index('-d'); merge(a[1:i], a[i + 1])
        d = a[i + 1]; police_add(d, os.path.join(os.path.dirname(d.rstrip('/')) or '.', 'sigp'), os.path.join(os.path.dirname(d.rstrip('/')) or '.', 'jn'))
    elif a and a[0] == '--police':   # --police z/*.zip -d sig  （sigp/ に警察の点を書き、sig/ に足す）
        i = a.index('-d'); d = a[i + 1]; up = os.path.dirname(d.rstrip('/')) or '.'
        police_extract(a[1:i], os.path.join(up, 'sigp')); police_add(d, os.path.join(up, 'sigp'), os.path.join(up, 'jn'))
    else:
        i = a.index('-o'); extract(a[:i], a[i + 1])
