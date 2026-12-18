#!/usr/bin/env python3
# lane-stat.py の自動テスト：車線の数・曲がる車線の数え方
import json, os, subprocess, sys, tempfile
H = os.path.dirname(os.path.abspath(__file__))
x = '''<?xml version='1.0'?><osm version="0.6">
<node id="1" lat="34.70" lon="135.50"/><node id="2" lat="34.70" lon="135.51"/><node id="3" lat="34.71" lon="135.51"/>
<way id="1"><nd ref="1"/><nd ref="2"/><tag k="highway" v="primary"/><tag k="lanes" v="2"/><tag k="turn:lanes" v="left|through;right"/></way>
<way id="2"><nd ref="2"/><nd ref="3"/><tag k="highway" v="primary"/></way>
<way id="3"><nd ref="1"/><nd ref="3"/><tag k="highway" v="footway"/><tag k="lanes" v="2"/></way>
</osm>'''
with tempfile.TemporaryDirectory() as t:
    f = os.path.join(t, 'a.osm'); open(f, 'w').write(x); o = os.path.join(t, 'o.json')
    subprocess.run([sys.executable, os.path.join(H, 'lane-stat.py'), f, '-o', o], check=True)
    r = json.load(open(o))['all']['primary']
    assert r['n'] == 2 and r['lanes'] == 1 and r['turn'] == 1, r        # 歩道は数えない
    assert 'footway' not in json.load(open(o))['all']
    assert 'osaka' in json.load(open(o))
    s = subprocess.run([sys.executable, os.path.join(H, 'lane-stat.py'), '--sum', o], check=True, capture_output=True, text=True).stdout
    assert '全国' in s and 'primary' in s
print('lane stat test OK')
