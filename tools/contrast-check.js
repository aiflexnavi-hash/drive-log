// 色の読みやすさの自動点検（12/19 パールさん「色が見にくくて読めない」「バッテリーがわからん」）。
// 昼（Android・乗務中の画面）で、見えている文字ごとに「文字色と背景色の差」(WCAG)を測り、基準に満たなければ止める。
// 基準：ふつうの字 4.5 以上、大きい字（24px 以上、または 19px 以上の太字）3 以上。ぼかした金額は対象外。
// あわせて Android の上の帯（時計・電池）が、白い字が読める濃い色になっているかも見る。
// 使い方: node tools/contrast-check.js <driver/app のフォルダ> [出力のpngフォルダ]
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(process.argv[2] || '.'), OUT = process.argv[3] && path.resolve(process.argv[3]);
const NOW = new Date('2026-12-19T10:00:00+09:00').getTime(), H = 3600000;
const lum = ([r, g, b]) => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
(async () => { const b = await chromium.launch(); let bad = 0;
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Asia/Tokyo', userAgent: 'Mozilla/5.0 (Linux; Android 14; Moto) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36', geolocation: { latitude: 34.705, longitude: 135.5 }, permissions: ['geolocation'] });
  await c.route('https://minnavi.net/**', r => { const u = new URL(r.request().url()); if (u.pathname.startsWith('/api/')) return r.fulfill({ contentType: 'application/json', body: '{}' });
    const f = path.join(ROOT, u.pathname.replace(/^\/driver\/app\/?/, '') || 'index.html'); return fs.existsSync(f) && fs.statSync(f).isFile() ? r.fulfill({ path: f }) : r.fulfill({ status: 404, body: '' }); });
  await c.route(/^https:\/\/(?!minnavi\.net)/, r => r.fulfill({ status: 404, body: '' }));
  const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.clock.install({ time: NOW });
  await p.addInitScript(([now]) => { localStorage.setItem('consent', JSON.stringify({ v: 4, at: 1 })); localStorage.setItem('taxiOk', JSON.stringify({ how: 'nippo', at: 1 })); localStorage.setItem('minnavi.app.trial', '1');
    localStorage.setItem('docs2', JSON.stringify({ 'shifts/s1': { c: 'shifts', i: 's1', u: 1, d: { start: now - 3 * 3600000 } }, 'reports/settings': { c: 'reports', i: 'settings', u: 2, d: { target: 40000, setupDone: true, planEnd: 540, company: 'テスト交通' } } })); }, [NOW]);
  await p.goto('https://minnavi.net/driver/app/'); await p.clock.runFor(6000);
  // 今日の目標と入庫を「いつも通り」にして、進み具合の札（％の棒・入庫・足切り）が出た状態でも見る
  await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /いつも通り/.test(x.textContent)); if (b) b.click(); }); await p.clock.runFor(2500);
  for (const [v, name] of [['rec', '乗務'], ['home', 'ホーム'], ['cal', '記録']]) {
    await p.evaluate(v => { try { setView(v); } catch (e) {} }, v); await p.clock.runFor(1500);
    if (OUT) { fs.mkdirSync(OUT, { recursive: true }); await p.screenshot({ fullPage: true, path: path.join(OUT, 'contrast-' + v + '.png') }); }
    const r = await p.evaluate(() => { const out = [];
      const parse = s => { const m = s.match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?/); return m ? [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]] : [0, 0, 0, 0]; };
      const bgOf = el => { let layers = []; for (let e = el; e; e = e.parentElement) { const c = parse(getComputedStyle(e).backgroundColor); if (c[3] > 0) layers.push(c); if (c[3] >= 1) break; } let base = [255, 255, 255]; for (const c of layers.reverse()) base = base.map((v, i) => v * (1 - c[3]) + c[i] * c[3]); return base; };
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
      while ((n = w.nextNode())) { const t = n.textContent.trim(); if (!t || !/[0-9A-Za-z\u3040-\u30ff\u4e00-\u9fff]/.test(t)) continue; const el = n.parentElement; const cs = getComputedStyle(el); const rc = el.getBoundingClientRect();
        if (cs.visibility === 'hidden' || cs.display === 'none' || rc.width < 2 || rc.height < 2) continue; let hid = false; for (let e = el; e; e = e.parentElement) { const s = getComputedStyle(e); if (s.display === 'none' || +s.opacity === 0 || e.hidden) { hid = true; break; } if (/blur/.test(s.filter) || /blur/.test(s.webkitFilter || '')) { hid = true; break; } } if (hid) continue;
        let fg = parse(cs.color), op = 1; for (let e = el; e; e = e.parentElement) op *= +getComputedStyle(e).opacity; const bg = bgOf(el); const f = fg.slice(0, 3).map((v, i) => v * fg[3] * op + bg[i] * (1 - fg[3] * op));
        out.push({ t: t.slice(0, 24), fg: f, bg, px: parseFloat(cs.fontSize), wt: +cs.fontWeight }); } return out; }, v);
    let worst = []; for (const x of r) { const k = ratio(x.fg, x.bg), big = x.px >= 24 || (x.px >= 19 && x.wt >= 700), min = big ? 3 : 4.5; if (k < min) worst.push(`${k.toFixed(2)}<${min} 「${x.t}」${x.px}px`); }
    console.log(`${worst.length ? '✗' : '✓'} ${name}画面（文字${r.length}個）${worst.length ? '\n   ' + worst.slice(0, 12).join('\n   ') : ''}`); bad += worst.length; }
  // 上の帯：昼の Android で、帯の背景が濃い（白い字が読める）こと
  const strip = await p.evaluate(() => { const rootDay = document.documentElement.classList.contains('day'), a = document.documentElement.classList.contains('android'); const bg = getComputedStyle(document.body, '::before').backgroundColor; return { rootDay, a, bg }; });
  const m = strip.bg.match(/\d+/g).map(Number); const kk = ratio([255, 255, 255], m);
  console.log(`${strip.rootDay && strip.a && kk >= 7 ? '✓' : '✗'} 上の帯（時計・電池の白い字）: 昼=${strip.rootDay} android=${strip.a} 背景=${strip.bg} 白との差 ${kk.toFixed(1)}（7以上）`); if (!(strip.rootDay && strip.a && kk >= 7)) bad++;
  if (errs.length) console.log('ページのエラー', errs.slice(0, 3));
  await b.close(); if (bad) { console.error('✗ 読みにくい所が ' + bad + ' 件'); process.exit(1); } console.log('✓ 色の点検 すべて通過'); })();
