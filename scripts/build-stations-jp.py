#!/usr/bin/env python3
# 駅に「車で着く所」を OpenStreetMap から作る。みんなび（minnavi.net）で駅を行き先にしたとき、線路の上ではなく
# ① 一般車のロータリー → ② 駅の入口 → ③ 駅に一番近い車の通れる道 の順に、ピンと経路の行き先を合わせる（12/14 パールさん）。
# 使い方：build-stations-jp.py region.pbf -o out.jsonl          （地方ごと：1駅1行）
#         build-stations-jp.py --merge a.jsonl b.jsonl -d stn     （0.1度ごとのファイル stn/<y>_<x>.json にまとめる）
#         build-stations-jp.py --show stn 近鉄八尾 天王寺 ...      （確かめ用：中身を書き出す）
# 1駅 = [緯度, 経度, 駅名, 会社（; 区切り）, [[緯度, 経度, 種類, 名前], ...]]
#   種類 r = 一般車も入れるロータリー、t = タクシー乗り場のあるロータリー、e = 駅の入口、w = 駅に一番近い道（ほかが無いとき）
import sys, json, math, os, re

R = 260            # 駅の中心からこの距離（m）までを見る（入口は大きい駅・地下街のために R_ENT まで）
R_ENT = 450
DRIVE = {'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'service', 'road', 'primary_link', 'secondary_link', 'tertiary_link'}
RING_HW = {'service', 'unclassified', 'residential', 'tertiary', 'secondary', 'living_street', 'road', 'primary'}
BAD_SVC = {'parking_aisle', 'driveway', 'alley', 'emergency_access', 'drive-through'}
RING_NAME = re.compile('ロータリー|駅前広場|交通広場|乗降場|一般車|送迎|キスアンドライド|ターミナル')
GEN_NAME = re.compile('一般車|送迎|キスアンドライド|乗降場')
BUS_NAME = re.compile('バス')
ENT_NAME = re.compile('口|出口|入口|改札')
BAD_ENT = re.compile('搬入|閉鎖|非常|従業員|関係者|職員|業務|荷捌|駐輪')
REF = re.compile(r'^[A-Za-z東西南北中]{0,2}-?[0-9０-９]{1,3}[A-Za-z0-9\-]{0,3}$')

def ent_label(nm, stname, c, p):
    # 入口の名前：「東口」「八重洲中央南口」はそのまま、番号だけ（2-B・C5・西04）は「2-B 出口」、店の名前などは使わず「東側の入口」
    nm = re.split('[;；]', nm or '')[0].strip()
    for pre in (stname + '駅', stname):
        if pre and nm.startswith(pre): nm = nm[len(pre):].strip()
    if REF.match(nm): return nm.translate(str.maketrans('０１２３４５６７８９', '0123456789')) + ('番出口' if nm.isdigit() else '出口')
    if ENT_NAME.search(nm) and 2 <= len(nm) <= 10 and '入口' not in nm: return nm
    return side(c, p) + '側の入口'


def dist(a, b, c, e):
    return math.hypot((a - c) * 111000, (b - e) * 111000 * math.cos(math.radians(a)))

def seg_near(p, a, b):
    # 点 p から線分 ab への一番近い点（平面近似）
    k = math.cos(math.radians(p[0]))
    ax, ay, bx, by, px, py = a[1] * k, a[0], b[1] * k, b[0], p[1] * k, p[0]
    dx, dy = bx - ax, by - ay
    t = 0 if dx == dy == 0 else max(0, min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)))
    q = (ay + t * dy, (ax + t * dx) / k)
    return q, dist(p[0], p[1], q[0], q[1])

def open_for_cars(t):
    if t.get('access') in ('no', 'private') and t.get('motor_vehicle') not in ('yes', 'destination') and t.get('motorcar') not in ('yes', 'destination'): return False
    if t.get('motor_vehicle') in ('no', 'private') or t.get('motorcar') in ('no', 'private'): return False
    if t.get('service') in BAD_SVC: return False
    if t.get('area') == 'yes' and t.get('highway') not in ('pedestrian',): pass
    return True

def side(c, p):
    a = math.degrees(math.atan2((p[1] - c[1]) * math.cos(math.radians(c[0])), p[0] - c[0])) % 360
    return ['北', '北東', '東', '南東', '南', '南西', '西', '北西'][int((a + 22.5) // 45) % 8]

def extract(pbfs, out):
    import osmium
    f = open(out, 'w', encoding='utf-8')
    for pbf in pbfs:
        raw = []                       # 駅の点
        ents, bus, taxi, drop = {}, [], [], []
        class N(osmium.SimpleHandler):
            def node(self, n):
                t = n.tags
                if not n.location.valid() or not len(t): return
                la, lo = n.location.lat, n.location.lon
                rw = t.get('railway')
                if (rw in ('station', 'halt') or (t.get('public_transport') == 'station' and (t.get('train') == 'yes' or t.get('subway') == 'yes' or t.get('light_rail') == 'yes' or t.get('monorail') == 'yes'))) and t.get('station') != 'funicular':
                    nm = t.get('name:ja') or t.get('name')
                    if nm and not t.get('disused') and t.get('railway') != 'disused_station': raw.append([la, lo, nm.strip()[:30], (t.get('operator') or '')[:20]])
                if rw in ('subway_entrance', 'train_station_entrance') or ('entrance' in t and t.get('entrance') not in ('shop', 'service', 'emergency', 'garage', 'no', 'staircase', 'home')):
                    nm = t.get('name:ja') or t.get('name') or t.get('ref') or ''
                    if not BAD_ENT.search(nm) and t.get('access') not in ('no', 'private'):
                        ents[n.id] = [la, lo, nm.strip()[:20], 2 if rw == 'subway_entrance' else 1 if rw == 'train_station_entrance' or t.get('entrance') == 'main' else 0]
                if t.get('highway') == 'bus_stop' or (t.get('public_transport') in ('stop_position', 'platform') and t.get('bus') == 'yes'): bus.append((la, lo))
                if t.get('amenity') == 'taxi': taxi.append((la, lo))
                nm = t.get('name') or ''
                if t.get('parking') == 'drop_off' or t.get('amenity') == 'drop_off' or (GEN_NAME.search(nm) and not BUS_NAME.search(nm) and (t.get('amenity') in ('parking', None) or t.get('highway'))):
                    drop.append((la, lo, re.sub(r'[（(].*$', '', nm)[:16]))
        N().apply_file(pbf)
        def gridify(arr):
            g = {}
            for x in arr: g.setdefault((int(x[0] / 0.01), int(x[1] / 0.01)), []).append(x)
            return g
        def around(g, la, lo):
            gy, gx = int(la / 0.01), int(lo / 0.01)
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    yield from g.get((gy + dy, gx + dx), [])
        busG, taxiG, dropG = gridify(bus), gridify(taxi), gridify(drop)
        entG = gridify([v + [i] for i, v in ents.items()])
        # 同じ名前の駅の点（会社ごと・古い取り込みの重なり）は 600m 以内なら1つにまとめる
        st = []
        for la, lo, nm, op in raw:
            for s in st:
                if s['name'] == nm and dist(la, lo, s['lat'], s['lng']) < 600:
                    s['pts'].append((la, lo)); s['ops'].add(op); break
            else: st.append({'name': nm, 'lat': la, 'lng': lo, 'pts': [(la, lo)], 'ops': {op}, 'rings': [], 'roads': [], 'bld': set()})
        for s in st:
            s['lat'] = sum(p[0] for p in s['pts']) / len(s['pts']); s['lng'] = sum(p[1] for p in s['pts']) / len(s['pts'])
        grid = {}
        for s in st: grid.setdefault((int(s['lat'] / 0.01), int(s['lng'] / 0.01)), []).append(s)
        def near(la, lo, r=R):
            gy, gx = int(la / 0.01), int(lo / 0.01)
            out = []
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    for s in grid.get((gy + dy, gx + dx), []):
                        if dist(la, lo, s['lat'], s['lng']) < r: out.append(s)
            return out
        class W(osmium.SimpleHandler):
            def way(self, w):
                t = w.tags
                hw = t.get('highway')
                isb = t.get('building') == 'train_station' or t.get('railway') == 'station' or t.get('public_transport') == 'station'
                if not hw and not isb: return
                try: pts = [(x.lat, x.lon) for x in w.nodes]
                except Exception: return
                if len(pts) < 2: return
                hs = {}
                for p in pts[:: max(1, len(pts) // 12)] + [pts[-1]]:
                    for s in near(p[0], p[1], R + 150): hs[id(s)] = s
                if not hs: return
                hits = list(hs.values())
                if isb:
                    for s in hits: s['bld'].update(x.ref for x in w.nodes)
                    return
                if hw not in DRIVE or not open_for_cars(t): return
                closed = w.nodes[0].ref == w.nodes[-1].ref
                L = sum(dist(*pts[i], *pts[i + 1]) for i in range(len(pts) - 1))
                nm = t.get('name') or ''
                ring = hw in RING_HW and (t.get('junction') in ('roundabout', 'circular') or (closed and 40 <= L <= 700) or bool(RING_NAME.search(nm)))
                for s in hits:
                    c = (s['lat'], s['lng'])
                    best = None
                    for i in range(len(pts) - 1):
                        q, d = seg_near(c, pts[i], pts[i + 1])
                        if best is None or d < best[1]: best = (q, d)
                    if best[1] > R: continue
                    if hw != 'service' or t.get('service') is None: s['roads'].append((best[1], best[0]))
                    if ring: s['rings'].append({'p': best[0], 'd': best[1], 'pts': pts, 'name': re.sub(r'[（(].*$', '', nm)[:16], 'gen': bool(GEN_NAME.search(nm))})
        W().apply_file(pbf, locations=True, idx='flex_mem')
        # 地下鉄の番号の出口は、いちばん近い駅だけのものにする（梅田・東梅田・大阪のように近い駅で取り合わない）
        own = {}
        for e in entG and [x for L in entG.values() for x in L] or []:
            if e[3] != 2: continue
            best = min(near(e[0], e[1], R_ENT), key=lambda t: dist(e[0], e[1], t['lat'], t['lng']), default=None)
            if best is not None: own[e[4]] = id(best)
        for s in st:
            c = (s['lat'], s['lng'])
            pick = []
            # ① ロータリー：バス停が2つ以上あるのはバス用として外す。タクシー乗り場があるのは t（一般車も入れることが多いが、一般車用が別にあればそちら）
            for g in sorted(s['rings'], key=lambda g: g['d']):
                if any(dist(g['p'][0], g['p'][1], q[0], q[1]) < 60 for q in [x[:2] for x in pick]): continue
                near_pts = lambda G, r: sum(1 for b in around(G, g['p'][0], g['p'][1]) if min(seg_near(b, g['pts'][i], g['pts'][i + 1])[1] for i in range(len(g['pts']) - 1)) < r)
                nb, nt = near_pts(busG, 25), near_pts(taxiG, 30)   # 線（点と点の間）からの距離で数える
                if nb >= 2 and not g['gen']: continue
                kind = 'r' if (g['gen'] or nt == 0) else 't'
                pick.append([round(g['p'][0], 6), round(g['p'][1], 6), kind, g['name'] or ('ロータリー（' + side(c, g['p']) + '側）')])
            for la, lo, nm in around(dropG, c[0], c[1]):
                if dist(la, lo, c[0], c[1]) < R and not any(dist(la, lo, q[0], q[1]) < 60 for q in pick):
                    pick.append([round(la, 6), round(lo, 6), 'r', nm or '一般車乗降場'])
            # ② 入口：駅の建物・駅の場所の上の入口か、駅の入口の印のもの。車の道から 60m 以内だけ
            es = []
            for e in around(entG, c[0], c[1]):
                i = e[4]
                if dist(e[0], e[1], c[0], c[1]) > (R_ENT if e[3] == 2 else R): continue
                if e[3] == 2 and own.get(i, id(s)) != id(s): continue
                if not (e[3] or i in s['bld'] or ENT_NAME.search(e[2] or '')): continue
                rd = min((dist(e[0], e[1], r[1][0], r[1][1]) for r in s['roads']), default=999)
                if rd > 60: continue
                lb = ent_label(e[2], s['name'], c, e)
                # 先に「東口」など名前のある駅の口 → 駅の建物の入口 → 地下鉄の番号の出口（同じ駅でも別の線のことが多い）
                pr = 0 if (lb == re.split('[;；]', e[2] or '')[0].strip() or lb.endswith('口') and not lb.endswith('出口') and not lb.endswith('入口')) else (1 if e[3] != 2 else 2)
                es.append((pr, rd, e, lb))
            nat = lambda t: [(0, int(x), '') if x.isdigit() else (1, 0, x) for x in re.findall(r'\d+|\D+', t)]
            es.sort(key=lambda x: (x[0], nat(x[3]) if x[3].endswith('出口') else [(0, x[1], '')]))
            # 12/15 パールさん「地下鉄なんかは何番口とか指定されたりするので網羅すべき」→ 番号の出口は全部入れる（名前のない入口だけ 50m で間引く）
            names = set()
            for pr, rd, e, lb in es:
                if len(pick) >= 60: break
                if lb in names: continue
                if lb.endswith('側の入口') and any(dist(e[0], e[1], q[0], q[1]) < 50 for q in pick): continue
                pick.append([round(e[0], 6), round(e[1], 6), 'e', lb]); names.add(lb)
            # ③ どれも無いとき：駅に一番近い車の通れる道
            if not pick and s['roads']:
                d, q = min(s['roads'], key=lambda r: r[0])
                pick.append([round(q[0], 6), round(q[1], 6), 'w', side(c, q) + '側の道'])
            f.write(json.dumps([round(s['lat'], 6), round(s['lng'], 6), s['name'], ';'.join(sorted(o for o in s['ops'] if o))[:40], pick], ensure_ascii=False) + '\n')
        print(pbf, len(st), 'stations', sum(1 for s in st if s['rings']), 'with rotary candidates', file=sys.stderr)
    f.close()

def merge(files, d):
    os.makedirs(d, exist_ok=True)
    cells, seen = {}, set()
    for fn in files:
        for line in open(fn, encoding='utf-8'):
            s = json.loads(line)
            k = (s[2], round(s[0], 3), round(s[1], 3))
            if k in seen: continue      # 地方の境目で2回出た駅
            seen.add(k)
            cells.setdefault(f'{math.floor(s[0] * 10 + 1e-9)}_{math.floor(s[1] * 10 + 1e-9)}', []).append(s)
    # 地図をダウンロードできなかった地方は、前の表のマスをそのまま残す（新しく作れたマスだけ差し替える）
    old = os.environ.get('STN_OLD')
    if old and os.path.isdir(old):
        kept = 0
        for fn in os.listdir(old):
            k = fn[:-5]
            if fn.endswith('.json') and k not in cells: cells[k] = json.load(open(os.path.join(old, fn), encoding='utf-8')); kept += 1
        print('kept old cells', kept, file=sys.stderr)
    for k, L in cells.items():
        json.dump(L, open(os.path.join(d, k + '.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    kinds = {}
    for L in cells.values():
        for s in L:
            ks = ''.join(sorted(set(p[2] for p in s[4]))) or '-'
            kinds[ks] = kinds.get(ks, 0) + 1
    print(len(seen), 'stations', len(cells), 'cells', kinds, file=sys.stderr)

def show(d, names):
    for fn in sorted(os.listdir(d)):
        for s in json.load(open(os.path.join(d, fn), encoding='utf-8')):
            if s[2] in names: print(json.dumps(s, ensure_ascii=False))

if __name__ == '__main__':
    a = sys.argv[1:]
    if a[0] == '--merge': merge(a[1:-2], a[-1])
    elif a[0] == '--show': show(a[1], set(a[2:]))
    else: extract(a[:-2], a[-1])
