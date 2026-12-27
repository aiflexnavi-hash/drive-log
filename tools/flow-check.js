// 乗務の流れの通し点検（12/28 パールさん「使いにくい所・競合に負けている所を、乗務の流れで通しで」）
// 走りながら片手で押す前提で、状態ごとに見る：
//  ① 主なボタンが、画面の下の帯に隠れない（スクロールなしで押せる）  ② 主なボタンの大きさ（高さ72px以上）
//  ③ 1乗車を記録する押す回数（手上げ2回・乗り場3回・付け待ち3回・迎車4回以内）  ④ 空車のとき「どこ行く／粘る」の答えが最初の画面に出る
//  ⑤ 2行のボタンがかっこの前で折れる（「乗車（手上\nげ）」にならない）
// 使い方: node tools/flow-check.js <みんなび driver/app のフォルダ>
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(process.argv[2] || '../minnavi-site/driver/app');
const NOW = new Date('2026-12-09T20:40:00+09:00').getTime(), DAY = 86400000, M = 60000;
function data() { const docs = []; let u = 1;
  for (let k = 1; k <= 6; k++) { let t0 = NOW - k * 7 * DAY / 3; while ([0, 6].includes(new Date(t0 + 9 * 3600000).getUTCDay())) t0 -= DAY;
    const st = new Date(new Date(t0 + 9 * 3600000).toISOString().slice(0, 10) + 'T19:00:00+09:00').getTime(), id = 'sh' + k;
    docs.push({ c: 'shifts', i: id, u: u++, d: { start: st, end: st + 7 * 3600000 } });
    const ev = (i, d) => docs.push({ c: 'events', i: id + '-' + i, u: u++, d: { shift: id, ...d } });
    ev(0, { type: 'shift_start', at: st }); ev(1, { type: 'stand_start', at: st + 70 * M, lat: 34.7335, lng: 135.5003 });
    ev(2, { type: 'pickup', kind: '乗り場', place: '新大阪駅', at: st + 92 * M, lat: 34.7335, lng: 135.5003 }); ev(3, { type: 'dropoff', amount: 3200, at: st + 110 * M });
    ev(4, { type: 'pickup', kind: '手上げ', place: '北区曽根崎', at: st + 120 * M, lat: 34.7005, lng: 135.5012 }); ev(5, { type: 'dropoff', amount: 1800, at: st + 135 * M }); ev(6, { type: 'shift_end', at: st + 7 * 3600000 }); }
  docs.push({ c: 'reports', i: 'settings', u: u++, d: { company: 'テスト交通', target: 4000, setupDone: true, rate: 60 } }); return docs; }
const CROWD = { ok: true, people: 6, items: [{ lb: '新大阪駅', lat: 34.7335, lng: 135.5003, n: 9, avg: 2900, wait: 16, kd: '乗り場' }] };
const fails = []; const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fails.push(m); };
async function page(b, vp) { const c = await b.newContext({ viewport: vp, hasTouch: true, isMobile: true, timezoneId: 'Asia/Tokyo', geolocation: { latitude: 34.7335, longitude: 135.5003 }, permissions: ['geolocation'] });
  await c.route('https://minnavi.net/**', r => { const u = new URL(r.request().url()); if (u.pathname.startsWith('/api/')) return r.fulfill({ contentType: 'application/json', body: '{}' });
    const f = path.join(ROOT, u.pathname.replace(/^\/driver\/app\/?/, '') || 'index.html'); return fs.existsSync(f) && fs.statSync(f).isFile() ? r.fulfill({ path: f }) : r.fulfill({ status: 404, body: '' }); });
  await c.route('https://script.google.com/**', rt => { let q = {}; try { q = JSON.parse(rt.request().postData() || '{}'); } catch (e) {}
    rt.fulfill({ contentType: 'application/json', body: JSON.stringify(q.op === 'pull' ? { ok: true, v: 2, docs: data() } : q.op === 'crowd' ? CROWD : { ok: true }) }); });
  await c.route(/gsi\.go\.jp|cdnjs|openstreetmap/, r => r.fulfill({ status: 404, body: '' }));
  const p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); await p.clock.install({ time: NOW });
  await p.addInitScript(() => { localStorage.setItem('consent', JSON.stringify({ v: 4, at: 1 })); localStorage.setItem('taxiOk', JSON.stringify({ how: 'nippo', at: 1 })); localStorage.setItem('minnavi.app.trial', '1'); localStorage.setItem('lastCar', 'JPN TAXI'); });
  await p.goto('https://minnavi.net/driver/app/'); await p.clock.runFor(8000); await p.evaluate(() => { const o = document.getElementById('setupOv'); if (o) o.remove(); }); return p; }   // 模擬の時計では、設定の読み込みより先に「はじめの設定」が出ることがある（本物では出ない・通信なしでも出ないことを確認済み）
// 押す：ボタンの文字で探す。押した回数を数える
async function tapper(p) { const o = { n: 0 }; o.tap = async t => { o.n++; await p.locator('button:visible', { hasText: t }).first().click({ timeout: 8000 }); await p.clock.runFor(1500); }; return o; }
// その状態の主なボタンの、隠れ・大きさを見る
async function inspect(p, names, label) { const r = await p.evaluate(names => { const nav = [...document.querySelectorAll('*')].filter(e => { const s = getComputedStyle(e); return s.position === 'fixed' && e.getBoundingClientRect().bottom >= innerHeight - 1 && e.getBoundingClientRect().height < 140 && e.getBoundingClientRect().width > innerWidth * .8; }).map(e => e.getBoundingClientRect().top), navTop = nav.length ? Math.min(...nav) : innerHeight;
    return names.map(n => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.replace(/\s/g, '').startsWith(n)); if (!b) return { n, miss: true }; const q = b.getBoundingClientRect(); return { n, top: Math.round(q.top), bottom: Math.round(q.bottom), h: Math.round(q.height), w: Math.round(q.width), navTop: Math.round(navTop), br: !!b.querySelector('br') }; }); }, names);
  r.forEach(x => { if (x.miss) return ok(false, label + '：「' + x.n + '」が見つからない'); ok(x.bottom <= x.navTop, label + '：「' + x.n + '」が下の帯に隠れない（下端' + x.bottom + ' ≦ 帯の上' + x.navTop + '）'); ok(x.h >= 72 && x.w >= 150, label + '：「' + x.n + '」の大きさ ' + x.w + '×' + x.h + '（高さ72px以上・幅150px以上）'); }); return r; }
(async () => { const b = await chromium.launch();
  for (const vp of [{ width: 412, height: 915 }, { width: 360, height: 740 }]) { const L = vp.width + '×' + vp.height; console.log('— 画面 ' + L);
    // 空車
    { const p = await page(b, vp); const t = await tapper(p); await t.tap('② 今から出庫する'); t.n = 0;
      const v = await inspect(p, ['乗車', 'アプリ受注', '付け待ち開始', '乗り場に並ぶ'], L + ' 空車');
      ok(v.filter(x => x.n === '乗車' || x.n === 'アプリ受注').every(x => x.br), L + ' 空車：2行のボタンはかっこの前で折れる');
      const br = await p.evaluate(() => { const e = document.getElementById('ansBrief'); if (!e) return null; const q = e.getBoundingClientRect(); const nav = [...document.querySelectorAll('*')].filter(x => getComputedStyle(x).position === 'fixed' && x.getBoundingClientRect().bottom >= innerHeight - 1 && x.getBoundingClientRect().height < 140).map(x => x.getBoundingClientRect().top); return { top: q.top, t: e.innerText, navTop: nav.length ? Math.min(...nav) : innerHeight }; });
      ok(!!br && /どこ行く/.test(br.t) && /粘る/.test(br.t), L + ' 空車：「どこ行く？」「粘る？」の答えがボタンのすぐ下に出る');
      ok(!!br && br.top < br.navTop - 60, L + ' 空車：答えがスクロールなしで見える（上端' + (br && Math.round(br.top)) + '・帯の上' + (br && br.navTop) + '）');
      await t.tap('乗車'); await inspect(p, ['降車'], L + ' 実車'); await t.tap('降車'); await inspect(p, ['乗車', 'アプリ受注', '付け待ち開始', '乗り場に並ぶ'], L + ' 降車のあと（「ひとつ戻す」が出ている）'); ok(t.n === 2, L + ' 手上げ：乗せて降ろすまで ' + t.n + '回押す（2回）'); ok(!p.errs.length, L + ' エラーなし ' + p.errs.join()); await p.context().close(); }
    // 乗り場
    { const p = await page(b, vp); const t = await tapper(p); await t.tap('② 今から出庫する'); t.n = 0; await t.tap('乗り場に並ぶ'); await inspect(p, ['乗車', '列を離れる', 'アプリ受注で離脱'], L + ' 乗り場');
      await t.tap('乗車'); await t.tap('降車'); ok(t.n === 3, L + ' 乗り場：並んで乗せて降ろすまで ' + t.n + '回（3回）'); await p.context().close(); }
    // 付け待ち
    { const p = await page(b, vp); const t = await tapper(p); await t.tap('② 今から出庫する'); t.n = 0; await t.tap('付け待ち開始'); await inspect(p, ['乗車', '付け待ち離脱', 'アプリ受注で離脱'], L + ' 付け待ち');
      await t.tap('乗車'); await t.tap('降車'); ok(t.n === 3, L + ' 付け待ち：' + t.n + '回（3回）'); await p.context().close(); }
    // 迎車
    { const p = await page(b, vp); const t = await tapper(p); await t.tap('② 今から出庫する'); t.n = 0; await t.tap('アプリ受注'); await inspect(p, ['迎車先に到着', 'お客様乗車', '迎車キャンセル'], L + ' 迎車');
      await t.tap('迎車先に到着'); await inspect(p, ['お客様乗車', '迎車キャンセル'], L + ' 迎車先で待ち'); await t.tap('お客様乗車'); await t.tap('降車'); ok(t.n === 4, L + ' 迎車：' + t.n + '回（4回）'); await p.context().close(); } }
  await b.close(); console.log(fails.length ? '\n✗ ' + fails.length + '件だめ' : '\n✓ 全部よし'); process.exit(fails.length ? 1 : 0); })();
