#!/usr/bin/env python3
# 日本の「無料の駐車場・タクシー乗り場・LPGスタンド・トイレ」を OpenStreetMap から取り出して、0.1度ごとのファイル poi/<y>_<x>.json にする。
# 使い方：build-poi-jp.py region.pbf ... -o out.jsonl   （地方ごと：1行に1か所）
#         build-poi-jp.py --merge a.jsonl b.jsonl ... -d poi   （まとめて0.1度ごとに分ける）
# 1か所 = [緯度, 経度, 種類, 名前, 番号, 補足]
#   種類  p = 無料の駐車場（amenity=parking かつ fee=no） x = タクシー乗り場（amenity=taxi）
#         l = LPGスタンド（amenity=fuel かつ fuel:lpg=yes） w = トイレ（amenity=toilets）
#         e = 充電スタンド（amenity=charging_station、自転車だけは除く） s = 銭湯・公衆浴場（amenity=public_bath）
#   番号  OpenStreetMap の番号（点は n123、線・面は w123）。みんなの報告（もう無い・有料だった など）が、どの場所かを指すのに使う
#   補足  あるものだけの辞書：c=台数 h=営業時間 s=停められる時間 a=使える人（customers=お客さんだけ）f=有料（yes）か無料（no）w=車いす対応
#         o=持ち主の店（OpenStreetMap の operator / brand に書いてあるもの。お客さま用の駐車場・トイレ・充電だけ）
#         n=近くの施設（店・病院・駅など） [[名前, メートル], …]（最大3つ。お客さま用の駐車場・トイレ・充電と、タクシー乗り場だけ。12-23 🐞33「お客様用の駐車場がどの店用か分からない」。
#           OpenStreetMap には「どの店用」と書かれていないことが多いので、近い順に並べて「近くの店」として出す。決めつけない）
# データ © OpenStreetMap contributors（ODbL）。出す側（minnavi.net）は必ず出典を表示する。ここでは Google のデータを一切使わない。
import sys, json, math, os

KINDS = ('p', 'x', 'l', 'w', 'e', 's')

def classify(t):
    """タグ → 種類。当てはまらなければ None"""
    am = t.get('amenity')
    acc = t.get('access')
    if am == 'parking':
        if t.get('fee') != 'no': return None                   # 「無料」と書いてあるものだけ（書いてないものは有料かもしれない）
        if acc in ('private', 'no', 'permit', 'delivery', 'agricultural', 'forestry'): return None
        if t.get('parking') == 'street_side' and not t.get('name'): return None   # 路肩の一列は点にしない（地図が点だらけになる）
        return 'p'
    if am == 'taxi': return 'x'
    if am == 'fuel':
        # LPG（オートガス）は OpenStreetMap の書き方がばらばら：fuel:lpg=yes（正式）・fuel:autogas=yes・名前や看板に「オートガス」「LPG」とあるもの。ガソリンスタンドの名前だけでは入れない
        nm = ' '.join(t.get(k, '') for k in ('name', 'name:ja', 'brand', 'operator')).upper()
        if t.get('fuel:lpg') == 'yes' or t.get('fuel:autogas') == 'yes' or 'オートガス' in nm or 'AUTOGAS' in nm or 'ＬＰＧ' in nm or 'LPG' in nm: return 'l'
        return None
    if am == 'toilets':
        if acc in ('private', 'no'): return None
        return 'w'
    if am == 'charging_station':
        # 自転車だけの充電は入れない（車の充電：motorcar=yes か、車・自転車の指定が無いもの）
        if t.get('bicycle') == 'yes' and t.get('motorcar') != 'yes': return None
        if acc in ('private', 'no'): return None
        return 'e'
    if am == 'public_bath':
        if acc in ('private', 'no'): return None
        nm = ' '.join(t.get(k, '') for k in ('name', 'name:ja', 'brand', 'operator'))
        # 12-18 「岩盤浴＆ボディエステサロン」など、銭湯でないお店が public_bath と付いているものは除く
        if any(w in nm for w in ('サロン', 'エステ', 'マッサージ', '整体', 'リラク', 'ヘッドスパ', '美容', 'ネイル', '鍼', '整骨')): return None
        return 's'
    return None

# 近くの店・施設の候補（名前があるものだけ）。お客さま用の駐車場・トイレ・充電がどの店のものかを探すのと、タクシー乗り場の目印に使う
SHOP_AMENITY = {'restaurant', 'cafe', 'fast_food', 'food_court', 'bar', 'pub', 'ice_cream', 'bank', 'pharmacy', 'clinic', 'doctors', 'dentist',
                'hospital', 'cinema', 'theatre', 'fuel', 'car_wash', 'car_rental', 'marketplace', 'community_centre', 'post_office', 'library',
                'townhall', 'public_bath', 'driving_school', 'veterinary', 'arts_centre', 'conference_centre', 'events_venue', 'bus_station'}
SHOP_TOURISM = {'hotel', 'motel', 'guest_house', 'hostel', 'museum', 'attraction', 'theme_park', 'zoo', 'aquarium', 'gallery', 'information'}
SHOP_LEISURE = {'fitness_centre', 'sports_centre', 'amusement_arcade', 'bowling_alley', 'water_park', 'swimming_pool', 'golf_course', 'stadium'}
NEAR_R = {'p': 80, 'w': 80, 'e': 80, 'x': 100}   # 何メートル以内の店を候補にするか
NEAR_N = 3
GRID = 0.002                                       # 約200m。候補は隣のマスまで見る

def need_near(k, e):
    return k == 'x' or (k in ('p', 'w', 'e') and e.get('a') == 'customers')

def cand_name(t):
    """近くの店・施設の候補なら名前、そうでなければ None"""
    nm = (t.get('name:ja') or t.get('name') or '').strip()
    if not nm: return None
    am = t.get('amenity')
    if am in ('parking', 'toilets', 'taxi', 'charging_station', 'bicycle_parking', 'parking_space', 'parking_entrance'): return None
    if t.get('shop') or am in SHOP_AMENITY or t.get('tourism') in SHOP_TOURISM or t.get('leisure') in SHOP_LEISURE or t.get('healthcare') \
       or t.get('railway') == 'station' or t.get('public_transport') == 'station':
        return nm[:40]
    return None

def extra(t, k):
    e = {}
    nm = (t.get('name:ja') or t.get('name') or '')
    c = t.get('capacity')
    if c and c.isdigit() and 0 < int(c) < 100000: e['c'] = int(c)
    h = t.get('opening_hours')
    if h: e['h'] = h[:60]
    if t.get('maxstay'): e['s'] = t['maxstay'][:20]
    if t.get('access') in ('customers', 'customer'): e['a'] = 'customers'
    if k == 'w':
        if t.get('fee') in ('yes', 'no'): e['f'] = t['fee']
        if t.get('wheelchair') in ('yes', 'limited', 'no'): e['w'] = t['wheelchair']
    if e.get('a') == 'customers' and k in ('p', 'w'):
        o = (t.get('operator') or t.get('brand') or '').strip()
        if o and o != nm: e['o'] = o[:30]
    if k == 'e':
        if t.get('capacity', '').isdigit(): e['c'] = int(t['capacity'])
        if t.get('operator') or t.get('brand'): e['b'] = (t.get('operator') or t.get('brand'))[:30]
    if k == 'l' and (t.get('brand') or t.get('operator')): e['b'] = (t.get('brand') or t.get('operator'))[:30]
    return nm[:40], e

def extract(pbfs, out):
    import osmium
    n_by = {k: 0 for k in KINDS}
    for p in pbfs:
        rows = []
        class H(osmium.SimpleHandler):
            def put(s, la, ln, k, t, oid):
                nm, e = extra(t, k)
                rows.append([round(la, 5), round(ln, 5), k, nm, oid, e])
                n_by[k] += 1
            def node(s, n):
                if 'amenity' not in n.tags or not n.location.valid(): return
                k = classify(n.tags)
                if k: s.put(n.location.lat, n.location.lon, k, n.tags, 'n%d' % n.id)
            def way(s, w):
                if 'amenity' not in w.tags: return
                k = classify(w.tags)
                if not k: return
                la = ln = c = 0
                for r in w.nodes:
                    if r.location.valid(): la += r.location.lat; ln += r.location.lon; c += 1
                if c: s.put(la / c, ln / c, k, w.tags, 'w%d' % w.id)
        H().apply_file(p, locations=True)
        # 2回目：お客さま用の駐車場などの近くにある店・施設の名前を集める（近いものだけ。全部の店は持たない）
        tg = {}
        for r in rows:
            if need_near(r[2], r[5]): tg.setdefault((int(r[0] // GRID), int(r[1] // GRID)), []).append(r)
        if tg:
            class C(osmium.SimpleHandler):
                def hit(s, la, ln, nm, oid):
                    cy, cx = int(la // GRID), int(ln // GRID)
                    for dy in (-1, 0, 1):
                        for dx in (-1, 0, 1):
                            for r in tg.get((cy + dy, cx + dx), ()):
                                if r[4] == oid: continue
                                m = dist(r, (la, ln))
                                if m <= NEAR_R[r[2]]: r[5].setdefault('_n', []).append((round(m), nm))
                def node(s, n):
                    if not n.location.valid(): return
                    nm = cand_name(n.tags)
                    if nm: s.hit(n.location.lat, n.location.lon, nm, 'n%d' % n.id)
                def way(s, w):
                    nm = cand_name(w.tags)
                    if not nm: return
                    la = ln = c = 0
                    for r in w.nodes:
                        if r.location.valid(): la += r.location.lat; ln += r.location.lon; c += 1
                    if c: s.hit(la / c, ln / c, nm, 'w%d' % w.id)
            C().apply_file(p, locations=True)
            for r in rows:
                L = r[5].pop('_n', None)
                if not L: continue
                seen, out_n = set(), []
                for m, nm in sorted(L):
                    if nm in seen: continue
                    seen.add(nm); out_n.append([nm, m])
                if out_n[:NEAR_N]: r[5]['n'] = out_n[:NEAR_N]
        with open(out, 'a', encoding='utf-8') as f:
            for r in rows:
                f.write(json.dumps(r[:5] + ([r[5]] if r[5] else []), ensure_ascii=False, separators=(',', ':')) + '\n')
    print(pbfs, n_by, file=sys.stderr)

def dist(a, b):
    return math.hypot((a[0] - b[0]) * 111000, (a[1] - b[1]) * 111000 * math.cos(a[0] * math.pi / 180))

def merge(files, d):
    buckets = {}
    for fn in files:
        with open(fn, encoding='utf-8') as f:
            for line in f:
                s = json.loads(line)
                if not (20 < s[0] < 46 and 122 < s[1] < 154) or s[2] not in KINDS: continue
                buckets.setdefault('%d_%d' % (math.floor(s[0] * 10 + 1e-9), math.floor(s[1] * 10 + 1e-9)), []).append(s)
    os.makedirs(d, exist_ok=True)
    tot = {k: 0 for k in KINDS}
    for k, L in buckets.items():
        L.sort(key=lambda s: (not s[3], s[4]))   # 名前のあるものを先に残す
        grid, out = {}, []
        for s in L:
            gy, gx = round(s[0] / 0.0004), round(s[1] / 0.0004)
            dup = False
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    for q in grid.get((gy + dy, gx + dx), []):
                        if q[2] == s[2] and dist(q, s) < 20:
                            dup = True
                            if len(s) > 5:   # 捨てる方にだけ付いている補足（近くの店・持ち主・お客さま用の印）は、残す方に移す
                                if len(q) < 6: q.append({})
                                for kk, vv in s[5].items():
                                    if kk in ('n', 'o'): q[5].setdefault(kk, vv)   # 「お客さま用」の印(a)は移さない（公共の駐車場が隣の点でお客さま用に変わらないように）
            if dup: continue          # 同じ種類で 20m 以内（入口の点と敷地の面など）は1つ
            grid.setdefault((gy, gx), []).append(s); out.append(s); tot[s[2]] += 1
        out.sort(key=lambda s: (s[0], s[1], s[2]))
        with open(os.path.join(d, k + '.json'), 'w', encoding='utf-8') as f:
            json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
    # 表がある印（ここに無いマス＝そこには1つも無い）と、種類ごとの件数（自動テストと運営が数を見る）
    with open(os.path.join(d, 'index.json'), 'w', encoding='utf-8') as f:
        json.dump({'files': len(buckets), 'n': tot, 'src': '© OpenStreetMap contributors (ODbL)'}, f, ensure_ascii=False)
    print(len(buckets), 'files', tot, file=sys.stderr)
    return tot

if __name__ == '__main__':
    a = sys.argv[1:]
    if '--merge' in a:
        i = a.index('--merge'); d = a[a.index('-d') + 1] if '-d' in a else 'poi'
        merge([x for x in a[i + 1:] if x != '-d' and x != d], d)
    else:
        o = a[a.index('-o') + 1]
        open(o, 'w').close()
        extract([x for j, x in enumerate(a) if x != '-o' and (j == 0 or a[j - 1] != '-o')], o)
