#!/usr/bin/env python3
# JARTIC「交通規制情報」（拡張版標準フォーマット k_2.1）の CSV から、一方通行（共通規制種別コード 11）の線だけを取り出し、
# 進んでよい向きの順に並べて oneway/<floor(lat*20)>_<floor(lng*20)>.json に分ける。minnavi.net の地図がこれを読んで矢印を描く。
# 出典：「交通規制情報」（公益財団法人日本道路交通情報センター）を加工して作成
# 使い方: build-oneway.py -d oneway z/*.zip
import csv, io, json, os, sys, zipfile, collections, argparse

ap = argparse.ArgumentParser(); ap.add_argument('-d', default='oneway'); ap.add_argument('zips', nargs='+'); a = ap.parse_args()
cells = collections.defaultdict(list); texts = {}; stat = collections.Counter(); chk = []

def col(h, name):
    for i, x in enumerate(h):
        if x == name: return i
    return -1

for zp in a.zips:
    z = zipfile.ZipFile(zp)
    for nm in z.namelist():
        if not nm.lower().endswith('.csv'): continue
        raw = z.read(nm)
        try: s = raw.decode('cp932')
        except UnicodeDecodeError: s = raw.decode('utf-8', 'ignore')
        r = csv.reader(io.StringIO(s)); h = next(r)
        cK, cLL, cDir, cEnd, cUpd = col(h, '共通規制種別コード'), col(h, '規制場所の経度緯度'), col(h, '指定・禁止方向の別コード'), col(h, '意思決定廃止日'), col(h, 'データ更新区分コード')
        cTxt = [i for i, x in enumerate(h) if '規制内容' in x or ('対象' in x and '文字' in x)]
        if stat['hdr'] == 0: print('header tail', [(i, x) for i, x in enumerate(h) if i > 39]); stat['hdr'] = 1
        for row in r:
            if len(row) <= cLL or row[cK] != '11': continue
            stat['rows'] += 1
            if cEnd >= 0 and row[cEnd].strip(): stat['ended'] += 1; continue
            if cUpd >= 0 and row[cUpd] == '3': stat['repealed'] += 1; continue   # 3 = 廃止
            pts = []
            for p in row[cLL].split(';'):
                q = p.split()
                if len(q) != 2: continue
                try: x, y = round(float(q[0]) * 1e5), round(float(q[1]) * 1e5)
                except ValueError: continue
                if not pts or pts[-1] != (x, y): pts.append((x, y))
            if len(pts) < 2: stat['short'] += 1; continue
            d = row[cDir] if cDir >= 0 else ''
            if d == '1': pts.reverse()          # 1 = 禁止の向きに並んでいる → 逆にすると進んでよい向き
            elif d != '2': stat['nodir'] += 1; continue
            stat['dir' + d] += 1
            t = ''
            for i in cTxt:
                if i < len(row) and row[i].strip(): t = row[i].strip(); break
            if not t:   # 列名が分からないときは「終日」「時」を含む文字の列を探す
                for v in row[40:]:
                    if ('終日' in v or '時' in v) and len(v) < 80: t = v.strip(); break
            ti = texts.setdefault(t, len(texts))
            flat = [c for p in pts for c in p]
            ks = {(int(y // 5000) if y >= 0 else -((-y) // 5000 + 1), int(x // 5000)) for x, y in pts}
            for k in ks: cells[k].append([flat, ti])
            # 向きの確かめ：御堂筋（梅田〜難波、南行き）
            xs = [p[0] for p in pts]; ys = [p[1] for p in pts]
            if 13549950 <= min(xs) and max(xs) <= 13550150 and min(ys) >= 3467000 and max(ys) <= 3470000 and max(ys) - min(ys) > 200: chk.append((pts[0][1], pts[-1][1]))

os.makedirs(a.d, exist_ok=True)
tl = [None] * len(texts)
for t, i in texts.items(): tl[i] = t
for (ky, kx), L in cells.items():
    used = sorted({x[1] for x in L}); m = {v: j for j, v in enumerate(used)}
    json.dump({'t': [tl[v] for v in used], 'l': [[x[0], m[x[1]]] for x in L]}, open(f'{a.d}/{ky}_{kx}.json', 'w'), ensure_ascii=False, separators=(',', ':'))
json.dump({'n': sum(len(v) for v in cells.values()), 'cells': len(cells), 'src': '「交通規制情報」（公益財団法人日本道路交通情報センター）を加工して作成'}, open(f'{a.d}/index.json', 'w'), ensure_ascii=False)
print(dict(stat), 'cells', len(cells), 'texts', len(texts))
print('御堂筋 (始め緯度→終わり緯度, 南行きなら減る):', chk[:10])
print('よくある文:', collections.Counter({t: 0 for t in texts}).most_common(0), list(texts)[:15])
