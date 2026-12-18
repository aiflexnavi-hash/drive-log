#!/usr/bin/env python3
# OpenStreetMap の飲食店・お店に「営業時間（opening_hours）」がどれだけ付いているかを数えるだけ（取り込みはしない）。
# 使い方：shop-stat.py region.pbf -o out.json   /   shop-stat.py --sum a.json b.json ...
# 数えるのは amenity=restaurant/cafe/fast_food/pub/bar/ramen…と shop=convenience/supermarket。名前のあるものの中での割合も出す。大阪（緯度34.4〜35.1・経度135.0〜135.8）は別に数える。
# データ © OpenStreetMap contributors（ODbL）。数を出すだけで、データそのものは保存しない。
import sys, json
FOOD = ('restaurant', 'cafe', 'fast_food', 'pub', 'bar', 'food_court', 'ice_cream')
SHOP = ('convenience', 'supermarket')
def kind(t):
    a = t.get('amenity')
    if a in FOOD: return a
    if t.get('shop') in SHOP: return 'shop_' + t['shop']
    return None
def empty(): return {'n': 0, 'named': 0, 'hours': 0, 'hours_named': 0}
def count(pbf):
    import osmium
    out = {}
    def add(lat, lon, t):
        k = kind(t)
        if not k: return
        gs = ['all'] + (['osaka'] if 34.4 < lat < 35.1 and 135.0 < lon < 135.8 else [])
        for g in gs:
            r = out.setdefault(g, {}).setdefault(k, empty())
            r['n'] += 1
            nm = bool(t.get('name'))
            if nm: r['named'] += 1
            if t.get('opening_hours'):
                r['hours'] += 1
                if nm: r['hours_named'] += 1
    class H(osmium.SimpleHandler):
        def node(s, n):
            if n.location.valid(): add(n.location.lat, n.location.lon, n.tags)
        def way(s, w):
            la = ln = c = 0
            for r in w.nodes:
                if r.location.valid(): la += r.location.lat; ln += r.location.lon; c += 1
            if c: add(la / c, ln / c, w.tags)
    H().apply_file(pbf, locations=True)
    return out
def table(tot):
    L = []
    for g in ('all', 'osaka'):
        if g not in tot: continue
        L += ['', '### ' + ('全国' if g == 'all' else '大阪（緯度34.4〜35.1・経度135.0〜135.8）'), '', '| 種類 | 件数 | 名前あり | 営業時間あり（全体に対して） | 営業時間あり（名前ありの中で） |', '|---|---|---|---|---|']
        keys = sorted(tot[g]) + ['合計']
        for k in keys:
            if k == '合計':
                r = empty()
                for v in tot[g].values():
                    for a in r: r[a] += v[a]
            else: r = tot[g][k]
            p = lambda a, b: '%.1f%%' % (100.0 * a / b) if b else '-'
            L.append('| %s | %d | %d | %s | %s |' % (k, r['n'], r['named'], p(r['hours'], r['n']), p(r['hours_named'], r['named'])))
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
        json.dump(count(a[0]), open(a[a.index('-o') + 1], 'w'))
