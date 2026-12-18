#!/usr/bin/env python3
# shop-stat.py の自動テスト：営業時間ありの数え方
import json, os, subprocess, sys, tempfile
H = os.path.dirname(os.path.abspath(__file__))
x = '''<?xml version='1.0'?><osm version="0.6">
<node id="1" lat="34.70" lon="135.50"><tag k="amenity" v="restaurant"/><tag k="name" v="A"/><tag k="opening_hours" v="Mo-Su 11:00-22:00"/></node>
<node id="2" lat="34.71" lon="135.50"><tag k="amenity" v="restaurant"/><tag k="name" v="B"/></node>
<node id="3" lat="34.72" lon="135.50"><tag k="amenity" v="restaurant"/></node>
<node id="4" lat="34.73" lon="135.50"><tag k="shop" v="convenience"/><tag k="name" v="C"/><tag k="opening_hours" v="24/7"/></node>
<node id="5" lat="35.60" lon="139.70"><tag k="amenity" v="cafe"/><tag k="name" v="D"/></node>
</osm>'''
with tempfile.TemporaryDirectory() as t:
    f = os.path.join(t, 'a.osm'); open(f, 'w').write(x); o = os.path.join(t, 'o.json')
    subprocess.run([sys.executable, os.path.join(H, 'shop-stat.py'), f, '-o', o], check=True)
    d = json.load(open(o)); r = d['all']['restaurant']
    assert r == {'n': 3, 'named': 2, 'hours': 1, 'hours_named': 1}, r
    assert d['all']['shop_convenience']['hours'] == 1 and 'cafe' in d['all']
    assert 'cafe' not in d['osaka'] and d['osaka']['restaurant']['n'] == 3, '大阪の枠'
    s = subprocess.run([sys.executable, os.path.join(H, 'shop-stat.py'), '--sum', o], check=True, capture_output=True, text=True).stdout
    assert '全国' in s and 'restaurant' in s
print('shop stat test OK')
