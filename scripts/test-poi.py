#!/usr/bin/env python3
# build-poi-jp.py の自動テスト：種類の振り分け・件数・重なりの整理・出典（ODbL）の印。月1回の作り直しの前に必ず通す（.github/workflows/poi.yml）
import json, os, subprocess, sys, tempfile
H = os.path.dirname(os.path.abspath(__file__))
def run(*a): return subprocess.run([sys.executable, os.path.join(H, 'build-poi-jp.py'), *a], check=True, capture_output=True, text=True)
with tempfile.TemporaryDirectory() as t:
    j = os.path.join(t, 'r.jsonl'); d = os.path.join(t, 'poi')
    run(os.path.join(H, 'fixtures', 'poi-sample.osm'), '-o', j)
    rows = [json.loads(x) for x in open(j, encoding='utf-8')]
    by = {}
    for r in rows: by.setdefault(r[2], []).append(r)
    # 件数：無料駐車場は 点2＋面1（有料・書いてない・私有は入らない）、乗り場2、LPG3（fuel:lpg・fuel:autogas・名前にオートガス。ディーゼルだけは入らない）、トイレ1（私用は入らない）
    assert {k: len(v) for k, v in by.items()} == {'p': 3, 'x': 2, 'l': 3, 'w': 1, 'e': 1, 's': 1}, {k: len(v) for k, v in by.items()}
    assert any(r[4] == 'w100' and r[0] > 35.73 and r[1] > 139.81 for r in rows), '面は真ん中の点になる'
    assert all(r[4][0] in 'nw' and r[4][1:].isdigit() for r in rows), '番号は n123 / w123'
    run('--merge', j, '-d', d)
    ix = json.load(open(os.path.join(d, 'index.json'), encoding='utf-8'))
    assert ix['n'] == {'p': 2, 'x': 2, 'l': 3, 'w': 1, 'e': 1, 's': 1}, ix   # 20m 以内の同じ種類（無料駐車場A と その隣の点）は1つ
    assert 'OpenStreetMap contributors' in ix['src'] and 'ODbL' in ix['src'], '出典の印が要る'
    f = json.load(open(os.path.join(d, '356_1397.json'), encoding='utf-8'))
    assert f[0][3] == '無料駐車場A' and f[0][5]['c'] == 12, '名前のある方が残り、台数が付く'
    assert os.path.exists(os.path.join(d, '430_1413.json')), '北海道も入る'
print('poi build test OK')
