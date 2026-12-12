#!/usr/bin/env python3
# 番地の表（banchi/<0.05度>.json）を、国土交通省「位置参照情報（街区レベル）」から作る。
# みんなび（minnavi.net）の /api/where が、国土地理院の町丁目のあとに「5番」「123番地」を足すのに使う（地図を動かした所・長押しの住所）。
# 出典：「位置参照情報」（国土交通省）を加工して作成。https://nlftp.mlit.go.jp/isj/
# 使い方：python3 build-banchi.py zips/*.zip -d banchi
import csv, io, json, os, sys, zipfile, math, collections

def rows(zp):
    with zipfile.ZipFile(zp) as z:
        for n in z.namelist():
            if not n.lower().endswith('.csv'): continue
            raw = z.read(n)
            for enc in ('cp932', 'utf-8-sig'):
                try: txt = raw.decode(enc); break
                except UnicodeDecodeError: continue
            r = csv.reader(io.StringIO(txt)); head = next(r)
            ix = {h.strip(): i for i, h in enumerate(head)}
            def col(*names):
                for nm in names:
                    if nm in ix: return ix[nm]
                return None
            cT, cK, cB, cLa, cLo, cF, cD = col('大字・丁目名', '大字町丁目名'), col('小字・通称名'), col('街区符号・地番'), col('緯度'), col('経度'), col('住居表示フラグ'), col('代表フラグ')
            if None in (cT, cB, cLa, cLo): print('skip (columns)', zp, n, head[:12], file=sys.stderr); continue
            for x in r:
                try: la, lo = float(x[cLa]), float(x[cLo])
                except (ValueError, IndexError): continue
                if cD is not None and x[cD].strip() not in ('', '1'): continue   # 代表の点だけ（同じ地番の別の点は落とす）
                town = (x[cT] or '').strip() + ((x[cK] or '').strip() if cK is not None else '')
                yield la, lo, town, (x[cB] or '').strip(), (x[cF] or '').strip() == '1' if cF is not None else False

def main():
    a = sys.argv[1:]; out = 'banchi'
    if '-d' in a: i = a.index('-d'); out = a[i + 1]; del a[i:i + 2]
    cells = collections.defaultdict(lambda: {'t': [], 'ti': {}, 'p': []}); n = 0
    for zp in a:
        for la, lo, town, b, jk in rows(zp):
            if not b or not (20 < la < 46 and 122 < lo < 154): continue
            k = f'{math.floor(la * 20 + 1e-9)}_{math.floor(lo * 20 + 1e-9)}'; c = cells[k]
            if town not in c['ti']: c['ti'][town] = len(c['t']); c['t'].append(town)
            c['p'].append([round(la * 1e5), round(lo * 1e5), c['ti'][town], b[:12], 1 if jk else 0]); n += 1
    os.makedirs(out, exist_ok=True)
    for k, c in cells.items():
        with open(os.path.join(out, k + '.json'), 'w', encoding='utf-8') as f: json.dump({'t': c['t'], 'p': c['p']}, f, ensure_ascii=False, separators=(',', ':'))
    with open(os.path.join(out, 'index.json'), 'w') as f: json.dump({'cells': len(cells), 'points': n, 'grid': 0.05, 'src': '位置参照情報（国土交通省）'}, f, ensure_ascii=False)
    print(len(cells), 'cells', n, 'points')

if __name__ == '__main__': main()
