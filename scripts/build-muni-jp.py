#!/usr/bin/env python3
"""市区町村の形（muni/<都道府県>.json）を OpenStreetMap から作る。

みんなび（minnavi.net）で、タクシー乗務中に自分の営業区域（交通圏 = 市区町村の集まり）の色を変えるのと、
空車で区域の外に出たときの「営業区域外」の表示に使う。区域の表（交通圏 → 市区町村）はタクシーの画面側（KOTSU）にある。

  抜き出し: build-muni-jp.py r.pbf -o kansai.jsonl
      boundary=administrative の admin_level 4（都道府県）と 7（市区町村・東京の特別区）、名前が「空港」で終わる aeroway=aerodrome
  まとめ:   build-muni-jp.py --merge sj/*.jsonl -d muni
      市区町村は代表点が入る都道府県に振り分ける。地方の切れ目で同じ名前が2つ出たら広い方。
      muni/大阪.json = {"大阪市": GeoJSON の形, ...}（都道府県は「府・県・都」を省く。北海道はそのまま）
      muni/apt.json  = {"大阪国際空港": 形, ...}
  形は約30m で間引き、座標は小数5桁。
"""
import argparse, json, os, sys

def shp():
    import shapely.wkb, shapely.geometry, shapely.ops
    return shapely

def extract(pbf, out):
    import osmium
    from shapely import wkb
    fab = osmium.geom.WKBFactory()
    rows = []

    class H(osmium.SimpleHandler):
        def area(self, a):
            t = a.tags
            name = t.get('name')
            if not name:
                return
            kind = None
            if t.get('boundary') == 'administrative':
                lv = t.get('admin_level')
                kind = 'pref' if lv == '4' else 'muni' if lv == '7' else None
            elif t.get('aeroway') == 'aerodrome' and name.endswith('空港'):
                kind = 'apt'
            if not kind:
                return
            try:
                g = wkb.loads(fab.create_multipolygon(a), hex=True)
            except Exception:
                return
            if g.is_empty:
                return
            if not g.is_valid:
                g = g.buffer(0)
            tol = 0.001 if kind == 'pref' else 0.0003
            s = g.simplify(tol, preserve_topology=True)
            if s.is_empty:
                return
            rows.append({'k': kind, 'name': name, 'area': g.area, 'g': rnd(s.__geo_interface__)})

    H().apply_file(pbf, locations=True, idx='flex_mem')
    with open(out, 'w', encoding='utf-8') as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False, separators=(',', ':')) + '\n')
    c = {}
    for r in rows:
        c[r['k']] = c.get(r['k'], 0) + 1
    print(out, c, file=sys.stderr)

def rnd(gi):
    def r(x):
        if isinstance(x, (list, tuple)):
            if x and isinstance(x[0], (int, float)):
                return [round(x[0], 5), round(x[1], 5)]
            return [r(y) for y in x]
        return x
    return {'type': gi['type'], 'coordinates': r(gi['coordinates'])}

def pref_short(p):
    return p if p == '北海道' else p[:-1] if p and p[-1] in '都府県' else p

def merge(files, d):
    from shapely.geometry import shape
    prefs, munis, apts = {}, [], {}
    for fn in files:
        for line in open(fn, encoding='utf-8'):
            r = json.loads(line)
            if r['k'] == 'pref':
                if r['name'] not in prefs or prefs[r['name']][0] < r['area']:
                    prefs[r['name']] = (r['area'], shape(r['g']))
            elif r['k'] == 'apt':
                if r['name'] not in apts or apts[r['name']]['area'] < r['area']:
                    apts[r['name']] = r
            else:
                munis.append(r)
    out = {}
    lost = 0
    for r in munis:
        pt = shape(r['g']).representative_point()
        p = next((n for n, (_, g) in prefs.items() if g.contains(pt)), None)
        if not p:
            lost += 1
            continue
        o = out.setdefault(pref_short(p), {})
        if r['name'] not in o or o[r['name']]['area'] < r['area']:
            o[r['name']] = r
    os.makedirs(d, exist_ok=True)
    for p, o in out.items():
        with open(os.path.join(d, p + '.json'), 'w', encoding='utf-8') as f:
            json.dump({n: r['g'] for n, r in sorted(o.items())}, f, ensure_ascii=False, separators=(',', ':'))
    with open(os.path.join(d, 'apt.json'), 'w', encoding='utf-8') as f:
        json.dump({n: r['g'] for n, r in sorted(apts.items())}, f, ensure_ascii=False, separators=(',', ':'))
    print('prefs', len(prefs), 'files', len(out), 'munis', sum(len(o) for o in out.values()), 'no-pref', lost, 'airports', len(apts), file=sys.stderr)
    for p in sorted(out):
        print(p, len(out[p]), file=sys.stderr)

def show(d, names):
    for n in names:
        p, _, c = n.partition('/')
        try:
            o = json.load(open(os.path.join(d, p + '.json'), encoding='utf-8'))
        except FileNotFoundError:
            print(n, 'ファイルなし'); continue
        g = o.get(c)
        if not g:
            print(n, 'なし'); continue
        from shapely.geometry import shape
        s = shape(g)
        b = s.bounds
        print(n, g['type'], '点', len(json.dumps(g)) // 20, '範囲', [round(x, 3) for x in b], '中', [round(s.representative_point().y, 4), round(s.representative_point().x, 4)])

if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('inp', nargs='*')
    ap.add_argument('-o')
    ap.add_argument('-d', default='muni')
    ap.add_argument('--merge', action='store_true')
    ap.add_argument('--show', action='store_true')
    a = ap.parse_args()
    if a.show:
        show(a.d, a.inp)
    elif a.merge:
        merge(a.inp, a.d)
    else:
        extract(a.inp[0], a.o)
