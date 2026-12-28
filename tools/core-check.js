// 肝の確かめ（毎回の更新の前に自動で回す。12/8 パールさん「いちいちチェックをこれからずーとやると思うと気が重い」）
// 乗務員が本当に知りたいこと（どこ行く・粘る/今から出る・乗り場の回転・みんなの記録）が、
// 「日報を撮った日」と「乗務中に押した日」が混ざったふつうの使い方で、ちゃんと答えとして出るかを見る。
// あわせて、前のアプリからの引き継ぎで記録・確かめが移ること、みんなびの地図用の乗車位置が書かれることも見る。
// 使い方: node tools/core-check.js <みんなび driver/app のフォルダ>   （例: ../minnavi-site/driver/app）
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(process.argv[2] || '../minnavi-site/driver/app');
const NOW = new Date('2026-12-09T20:40:00+09:00').getTime(), DAY = 86400000, M = 60000;   // 水曜の夜
const OLD = 'k3x9abcd7f2q1w8e5r6t';
// ふつうの乗務員：平日の夜に6乗務。毎回 新大阪で乗り場に並んで乗せる（押した記録）＋梅田で手上げ。全部の日の日報も撮ってある
function data() { const docs = []; let u = 1;
  for (let k = 1; k <= 6; k++) { let t0 = NOW - k * 7 * DAY / 3; const d0 = new Date(t0); while ([0, 6].includes(new Date(t0 + 9 * 3600000).getUTCDay())) t0 -= DAY;
    const st = new Date(new Date(t0 + 9 * 3600000).toISOString().slice(0, 10) + 'T19:00:00+09:00').getTime(), id = 'sh' + k, date = new Date(st + 9 * 3600000).toISOString().slice(0, 10);
    docs.push({ c: 'shifts', i: id, u: u++, d: { start: st, end: st + 7 * 3600000 } });
    const ev = (i, d) => docs.push({ c: 'events', i: id + '-' + i, u: u++, d: { shift: id, ...d } });
    ev(0, { type: 'shift_start', at: st });
    ev(1, { type: 'stand_start', at: st + 70 * M, lat: 34.7335, lng: 135.5003 });
    ev(2, { type: 'pickup', kind: '乗り場', place: '新大阪駅', at: st + 92 * M, lat: 34.7335, lng: 135.5003 });
    ev(3, { type: 'dropoff', amount: 3200, at: st + 110 * M });
    ev(4, { type: 'pickup', kind: '手上げ', place: '北区曽根崎', at: st + 120 * M, lat: 34.7005, lng: 135.5012 });
    ev(5, { type: 'dropoff', amount: 1800, at: st + 135 * M });
    ev(6, { type: 'shift_end', at: st + 7 * 3600000 });
    docs.push({ c: 'reports', i: id, u: u++, d: { date, start: '19:00', end: '02:00', total: 5000, count: 2, verified: 'photo', rides: [{ on: '20:31', fare: 3200, from: '淀川区西中島' }, { on: '21:01', fare: 1800, from: '北区曽根崎' }] } });
    // 走った道（5分ごと）：梅田 → 新大阪（乗車）→ 京橋（降車）→ 梅田（乗車）→ 天王寺（降車）→ 梅田
    if (k === 1) { const W = [[0, 34.7025, 135.4959], [90, 34.7335, 135.5003], [110, 34.6968, 135.5340], [120, 34.7005, 135.5012], [135, 34.6465, 135.5133], [420, 34.7025, 135.4959]], pts = [];
      for (let m = 0; m <= 420; m += 5) { const j = W.findIndex(w => w[0] >= m), a = W[Math.max(0, j - 1)], z = W[j], f = z[0] === a[0] ? 1 : (m - a[0]) / (z[0] - a[0]); pts.push([Math.round((st + m * M) / 1000), a[1] + (z[1] - a[1]) * f, a[2] + (z[2] - a[2]) * f]); }
      docs.push({ c: 'tracks', i: id + '-t', u: u++, d: { shift: id, from: pts[0][0], to: pts[pts.length - 1][0], pts } }); }
  }
  // 前の夜の日報が「今日の日付」で保存されていて、その夜にまた出庫して入庫したとき（12/19 パールさん「入庫したら この日の記録はありません」）
  { const st = new Date(new Date(NOW - 20 * DAY + 9 * 3600000).toISOString().slice(0, 10) + 'T19:10:00+09:00').getTime();
    docs.push({ c: 'reports', i: 'repPrev', u: u++, d: { date: new Date(st + 9 * 3600000).toISOString().slice(0, 10), start: '19:00', end: '07:00', total: 61000, count: 4, verified: 'photo-device', at: st - 11 * 3600000, rides: [{ on: '20:00', fare: 61000, from: '北区' }] } });
    docs.push({ c: 'shifts', i: 'shP', u: u++, d: { start: st, end: st + 8 * 3600000 } });
    docs.push({ c: 'events', i: 'shP-1', u: u++, d: { shift: 'shP', type: 'pickup', kind: '手上げ', at: st + 30 * M } });
    docs.push({ c: 'events', i: 'shP-2', u: u++, d: { shift: 'shP', type: 'dropoff', amount: 12345, at: st + 50 * M } }); }
  { const st = new Date(new Date(NOW - 17 * DAY + 9 * 3600000).toISOString().slice(0, 10) + 'T19:10:00+09:00').getTime();   // 前の日の日報（別の日付）と、毎日同じ時刻に出る次の乗務
    docs.push({ c: 'reports', i: 'repPrev2', u: u++, d: { date: new Date(st - DAY + 9 * 3600000).toISOString().slice(0, 10), start: '19:00', end: '07:00', total: 58000, count: 4, verified: 'photo-device', at: st - 11 * 3600000, rides: [{ on: '20:00', fare: 58000, from: '北区' }] } });
    docs.push({ c: 'shifts', i: 'shP2', u: u++, d: { start: st, end: st + 8 * 3600000 } });
    docs.push({ c: 'events', i: 'shP2-1', u: u++, d: { shift: 'shP2', type: 'pickup', kind: '手上げ', at: st + 30 * M } });
    docs.push({ c: 'events', i: 'shP2-2', u: u++, d: { shift: 'shP2', type: 'dropoff', amount: 23456, at: st + 50 * M } }); }
  // 夜をまたぐ乗務：アプリの記録は出庫日、写真の日報は次の日の日付（12/9 パールさん「1日分しか働いてないのに2日分」）
  { const st = new Date(new Date(NOW - 2 * DAY + 9 * 3600000).toISOString().slice(0, 10) + 'T22:00:00+09:00').getTime(), nd = new Date(st + DAY + 9 * 3600000).toISOString().slice(0, 10);
    docs.push({ c: 'shifts', i: 'shN', u: u++, d: { start: st, end: st + 9 * 3600000 } });
    docs.push({ c: 'events', i: 'shN-1', u: u++, d: { shift: 'shN', type: 'pickup', kind: '手上げ', place: '北区曽根崎', at: st + 60 * M, lat: 34.7005, lng: 135.5012 } });
    docs.push({ c: 'events', i: 'shN-2', u: u++, d: { shift: 'shN', type: 'dropoff', amount: 49860, at: st + 90 * M } });
    docs.push({ c: 'reports', i: 'ocrN', u: u++, d: { date: nd, start: '22:00', end: '07:00', total: 49860, count: 1, verified: 'photo-device', at: NOW - DAY, rides: [{ on: '23:00', fare: 49860, from: '北区曽根崎' }] } }); }
  docs.push({ c: 'reports', i: 'settings', u: u++, d: { company: 'テスト交通', target: 4000 } });
  return docs; }
const CROWD = { ok: true, people: 6, items: [{ lb: '新大阪駅', lat: 34.7335, lng: 135.5003, n: 9, avg: 2900, wait: 16, kd: '乗り場' }, { lb: '北区曽根崎', lat: 34.7005, lng: 135.5012, n: 4, avg: 1900 }] };
// ランキングとフォロー（12-10 パールさん：ランキングは載る人が目立ってフォローワーを増やす所。場所は出さない。動き方を参考にするのはフォローで、見せるものは本人が選ぶ。営業区域は会社・営業所で決まり、選ばせない）
const RANK = { ok: true, total: 3, top: [{ r: 1, nick: 'トップ', perH: 4200, inc: 600000, n: 12, band: '22〜1時', me: false, fid: 'aaaaaaaaaaaa', fc: 3, fol: false }, { r: 2, nick: 'テスト', perH: 3000, inc: 300000, n: 8, band: '19〜22時', me: true, fid: 'bbbbbbbbbbbb', fc: 1, fol: false }], mine: { r: 2, perH: 3000, fc: 1 }, joined: true, at: 1 };
const FOLLOWS = { ok: true, list: [{ fid: 'cccccccccccc', nick: 'フォロー先', r: 5, total: 40, perH: 3500, n: 10, inc: 400000, fc: 7, band: '23〜2時', pl: ['西中島', '新大阪駅'], days: null, tips: [{ id: 'x1', at: 1765000000000, t: '雨の降りはじめは住宅街' }], ref: true,
  live: [{ id: 'L1765000300000', at: 1765000300000, k: 'off', km: 1.2, kk: 'donmai', ku: 0, mine: false }, { id: 'L1765000000000', at: 1765000000000, k: 'on', km: null, kk: 'ganbaro', ku: 2, mine: true }],
  long: { d: '2025-12-06', on: '1:10', from: '西中島', to: '京都市', km: 45, fare: null, ku: 1, mine: false } },
  { fid: 'dddddddddddd', nick: '紹介でつながった人', fc: 1, band: '', pl: null, days: null, tips: [], ref: true, live: [], long: null }],
  off: [{ fid: 'eeeeeeeeeeee', nick: '外した人A' }],
  got: [{ nick: '応援する人', k: 'ganbaro', w: '頑張ろう', d: 'L1765000000000', at: 1765000100000 }] };
const NIPAIQ = [], NIPAI_READ = { total: 3000, rides: [{ no: 1, on: '00:23', off: '00:30', from: '北区池田町', to: '北区茶屋町', fare: 1400 }, { no: 2, on: '00:39', off: '00:42', from: '北区天神橋5', to: '都島区中野町4', fare: 1600 }] };
const PASSQ = [], KUDOQ = [], LIVEQ = [], FINDQ = [];
const RANKQ = [], FOLLOWQ = [], TIPQ = [], CROWDQ = [];
const fails = []; const SIGHTS = []; const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) fails.push(m); };
async function ctx(b, docsFor, more) { const c = await b.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Asia/Tokyo', geolocation: { latitude: 34.705, longitude: 135.50 }, permissions: ['geolocation'], ...(more || {}) });
  await c.route('https://minnavi.net/**', r => { const u = new URL(r.request().url());
    if (u.pathname.startsWith('/api/taxi/')) { let q = {}; try { q = JSON.parse(r.request().postData() || '{}'); } catch (e) {} const op = u.pathname.split('/').pop(), now = Date.now();
      if (op === 'pass') { PASSQ.push(q); return r.fulfill({ contentType: 'application/json', body: '{"ok":true}' }); }
      if (op === 'sight') { SIGHTS.push({ ...q, at: q.at || now }); return r.fulfill({ contentType: 'application/json', body: '{"ok":true}' }); }
      if (op === 'ranks') { const st = SIGHTS.filter(x => x.kind === 'stand_at'), devs = new Set(st.map(x => x.dev)); return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ spots: devs.size >= 2 ? [{ lat: st[0].lat, lng: st[0].lng, people: devs.size, dir: '南向き' }] : [] }) }); }
      if (op === 'near') return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ items: SIGHTS.filter((x, i, a) => x.kind !== 'rank_count' || !a.some((y, j) => j > i && y.kind === 'rank_count' && y.pl === x.pl)).filter(x => x.dev !== q.dev && now - x.at < 20 * 60000 && Math.abs(x.lat - q.lat) < 0.03).map(x => ({ at: x.at, r: x.kind === 'rank_count' ? 2700000 : 600000, kind: x.kind, lat: x.lat, lng: x.lng, pl: x.pl || '', ...(x.kind === 'taxi_out' ? { np: 2, area: 1 } : {}), ...(x.kind === 'rank_count' ? { n: x.n, o: x.o == null ? undefined : x.o, q: x.q, usual: { n: 5, days: 4 } } : {}) })) }) });
      const devs = new Set(SIGHTS.map(x => x.dev)); return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ cells: devs.size >= 2 ? [{ lat: 34.7005, lng: 135.5012, people: devs.size, hail: SIGHTS.filter(x => x.kind === 'seen_hail').length, rank: 0, peopleMany: SIGHTS.filter(x => x.kind === 'people_many').length, taxiFew: 0, taxiMany: 0, others: null, pl: '北区曽根崎' }] : [] }) }); }
    if (u.pathname.startsWith('/api/')) return r.fulfill({ contentType: 'application/json', body: '{}' });
    const f = path.join(ROOT, u.pathname.replace(/^\/driver\/app\/?/, '') || 'index.html'); return fs.existsSync(f) && fs.statSync(f).isFile() ? r.fulfill({ path: f }) : r.fulfill({ status: 404, body: '' }); });
  await c.route('https://msearch.gsi.go.jp/**', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify([{ geometry: { coordinates: [135.50, 34.72] } }]) }));
  await c.route('https://mreversegeocoder.gsi.go.jp/**', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ results: { muniCd: '27127', lv01Nm: '曽根崎' } }) }));
  await c.route('https://maps.gsi.go.jp/js/muni.js', r => r.fulfill({ contentType: 'application/javascript', body: 'GSI.MUNI_ARRAY["27127"]="27,大阪府,27127,大阪市　北区";' }));
  await c.route('https://cdnjs.cloudflare.com/**', r => process.env.LEAFLET && /leaflet\.min\.js$/.test(r.request().url()) ? r.fulfill({ path: process.env.LEAFLET, contentType: 'application/javascript' }) : r.fulfill({ status: 404, body: '' }));
  await c.route('https://script.google.com/**', rt => { let q = {}; try { q = JSON.parse(rt.request().postData() || '{}'); } catch (e) {}
    if (q.op === 'pull') return rt.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, v: 2, ocr: true, nipai: true, docs: docsFor(q.dev) }) });
    if (q.op === 'nipai') { NIPAIQ.push(q); return rt.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, read: NIPAI_READ }) }); }
    if (q.op === 'crowd') CROWDQ.push(q);
    if (q.op === 'crowd') return rt.fulfill({ contentType: 'application/json', body: JSON.stringify(CROWD) });
    if (q.op === 'rank') { RANKQ.push(q); return rt.fulfill({ contentType: 'application/json', body: JSON.stringify(RANK) }); }
    if (q.op === 'follow') { FOLLOWQ.push(q); return rt.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, fc: 4 }) }); }
    if (q.op === 'find') { FINDQ.push(q); return rt.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, list: [{ fid: 'ffffffffffff', nick: 'みつけた人', fc: 3, fol: false, r: null }] }) }); }
    if (q.op === 'followers') return rt.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, list: [{ fid: '111111111111', nick: 'ファンA', blocked: false, fol: false }] }) });
    if (q.op === 'kudo') { KUDOQ.push(q); return rt.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, k: 'donmai' }) }); }
    if (q.op === 'live') { LIVEQ.push(q); return rt.fulfill({ contentType: 'application/json', body: '{"ok":true}' }); }
    if (q.op === 'follows') return rt.fulfill({ contentType: 'application/json', body: JSON.stringify(FOLLOWS) });
    if (q.op === 'tip') { if (q.text) TIPQ.push(q); return rt.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, list: [] }) }); }
    rt.fulfill({ contentType: 'application/json', body: '{"ok":true}' }); });
  return c; }
(async () => { const b = await chromium.launch();
  // 1) ふつうの乗務員のホームの答え
  console.log('1) ホームの答え（日報＋押した記録が混ざった6乗務）');
  { const c = await ctx(b, () => data()); const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.clock.install({ time: NOW });
    await p.addInitScript(() => { localStorage.setItem('consent', JSON.stringify({ v: 4, at: 1 })); localStorage.setItem('taxiOk', JSON.stringify({ how: 'nippo', at: 1 })); localStorage.setItem('minnavi.app.trial', '1'); });
    await p.goto('https://minnavi.net/driver/app/'); await p.clock.runFor(6000);
    const t = await p.evaluate(async () => { const d = document.createElement('div'); document.body.append(d); await answersRender(true, d); await new Promise(r => setTimeout(r, 1500)); return d.innerText; });
    await p.clock.runFor(3000);
    const t2 = await p.evaluate(() => [...document.querySelectorAll('div')].map(x => x.innerText).filter(x => /みんなの記録から/.test(x)).sort((a, b) => b.length - a.length)[0] || '');
    const all = t + '\n' + t2;
    ok(/今から出るなら|粘る/.test(all), '「今から出るなら／粘る？」が出る');
    const rlb = await p.evaluate(() => { const b = rideListBox([{ type: 'pickup', kind: '乗り場', place: '新大阪駅', at: 1000 }, { type: 'dropoff', amount: 3200, place: '西中島', pay: 'カード', pax: 1, at: 2000 }, { type: 'pickup', kind: '手上げ', at: 3000 }, { type: 'dropoff', amount: 1800, at: 4000 }]); return b ? b.innerText : ''; });
    ok(/乗車一覧（2回・5,000円）/.test(rlb) && /新大阪駅 → 西中島/.test(rlb) && /乗り場/.test(rlb) && /手上げ/.test(rlb) && /カード/.test(rlb) && /3,200円/.test(rlb), '入庫後の「乗車一覧」に、時刻・場所・乗り方・支払・金額が1回ずつ出る');
    ok(/どこ行く？\n(?!この時間はまだ)/.test(all), '「どこ行く？」に場所が出る');
    ok(/乗り場・付け待ちの回転は？\n[^\n]*\d+分/.test(all), '自分の「乗り場の回転」に待ち時間が出る（日報を撮った日でも、押した記録を使う）');
    ok(/乗り場の回転（並んでから乗るまで）/.test(all), 'みんなの「乗り場の回転」が出る');
    const sp = await p.evaluate(() => { const x = JSON.parse(localStorage.getItem('minnavi.taxi.spots') || 'null'); return x ? x.mine.length : 0; });
    ok(sp >= 12, 'みんなびの地図用の乗車位置が書かれる（' + sp + '件）');
    const sp7 = await p.evaluate(() => { const x = JSON.parse(localStorage.getItem('minnavi.taxi.spots') || 'null'); return !!x && x.mine.every((r) => r.length === 7 && (r[6] === 0 || r[6] === 1)); });
    ok(sp7, '乗車位置に「配車か」が付く（地図で手上げと見分ける）');
    const st = await p.evaluate(() => JSON.parse(localStorage.getItem('myStands') || '[]').length);
    ok(st >= 1, '乗り場の場所が記録から自動で集まる（' + st + 'か所）');
    { const sm = await p.evaluate(async () => { const at = Date.now(); standMark({ lat: 34.6837, lng: 135.4655, at }); standMark({ lat: 34.68372, lng: 135.46552, at }); const l = standsAuto().filter(o => kmBetween(o.lat, o.lng, 34.6837, 135.4655) < 0.05); rulesListOpen(); await new Promise(r => setTimeout(r, 400)); const t = document.body.innerText; [...document.querySelectorAll('button')].filter(b => b.textContent === '閉じる').forEach(b => b.click()); return JSON.stringify({ n: l.length, qp: l[0] && l[0].qp, me: l[0] && l[0].me, txt: /並んだ記録/.test(t) }); });
      ok(/"n":1,"qp":2,"me":2,"txt":true/.test(sm), '知らない場所で「乗り場に並ぶ」を押したら、乗せる前でもその場で自分の乗り場として覚え、乗り場の一覧に「並んだ記録」と出る（同じ所を2回押しても1か所・' + sm + '）'); }

    const rl = await p.evaluate(async () => { rulesListOpen(); await new Promise(r => setTimeout(r, 500)); const t = document.body.innerText; [...document.querySelectorAll('button')].filter(b => b.textContent === '閉じる').forEach(b => b.click()); return t; });
    ok(/記録から見つかった乗り場（ルールはまだ）/.test(rl) && /ここのルールを書く/.test(rl), '集めた乗り場が「乗り場ルール」に出て、ルールを書ける');
    ok(/📍 場所のずれを直す/.test(rl), '集めた乗り場に「場所のずれを直す」がある（12/10 パールさん）');
    { const pin = await p.evaluate(async () => { let sent = null; const oc = window.claude, op = window.stnPickMap; window.claude = { use: async () => ({ put: async (r) => { sent = r; return { ok: true }; }, list: async () => [] }) };
        window.stnPickMap = (c, cb) => cb({ lat: 34.62812, lng: 135.61998 });
        ruleOpen({ name: '八尾市山本町1', lat: 34.62827, lng: 135.61986, auto: 1 }, { fix: 1 }); await new Promise(r => setTimeout(r, 200));
        const t = document.body.innerText; [...document.querySelectorAll('button')].find(b => b.textContent === 'みんなに共有する').click(); await new Promise(r => setTimeout(r, 300));
        window.claude = oc; window.stnPickMap = op; const r = RULES.find(x => x.name === '八尾市山本町1');
        return { t, sent, pin: r && r.pin, text: r && r.text, near: rulesNear({ lat: 34.62812, lng: 135.61998 }, 0.3).length }; });
      ok(/場所を直しました/.test(pin.t) && pin.sent && pin.sent.text === '（場所だけ直しました。ルールはまだ）' && pin.sent.lat === 34.62812, '場所のずれを直す：地図で合わせるだけで、ルールなしで送れる');
      ok(pin.pin === 1 && pin.text === '' && pin.near === 0, '場所だけ直した乗り場は「ルールがあります」と出さない'); }
    { const top = await p.evaluate(async () => { ruleOpen({ name: 'テスト', lat: 34.6, lng: 135.5 }); await new Promise(r => setTimeout(r, 100)); [...document.querySelectorAll('button')].find(b => b.textContent === 'みんなに共有する').click(); await new Promise(r => setTimeout(r, 100));
        const t = document.getElementById('toast'), r = t.getBoundingClientRect(), el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); const ok = t.classList.contains('show') && (el === t || t.contains(el) || getComputedStyle(t).pointerEvents === 'none' && +getComputedStyle(t).zIndex > 5000);
        [...document.querySelectorAll('button')].filter(b => b.textContent === 'やめる').forEach(b => b.click()); return ok; });
      ok(top, '全画面の上でも、お知らせ（「ルールかリンクを入れてください」など）が見える（12/11 パールさん「ボタン押しても画面が変わらない」）'); }
    { const nk = await p.evaluate(async () => { localStorage.setItem('minnavi.nick', JSON.stringify({ n: 'テスト名', at: Date.now() + 1e6 })); await nickSync(); const a = (G.set || {}).nick;
        await settingsPatch({ nick: 'タクシー名' }); const b = JSON.parse(localStorage.getItem('minnavi.nick')).n; return { a, b }; });
      ok(nk.a === 'テスト名' && nk.b === 'タクシー名', 'ニックネームはみんなび全体で1つ（マイページで決めた名前がタクシーにも入り、タクシーで決めた名前もそろう）'); }
    ok(!/時刻表を足す/.test(all), '「時刻表を足す」はホームに出さない（12/8）');
    { const vis = all + '\n' + await p.evaluate(() => document.body.innerText); ok(!/(?<![お旅乗顧来集])客(?!様|単価)/.test(vis), '画面に「客」と書かない（お客様・方。12/9 パールさん）'); }
    const nN = await p.evaluate(async () => { let n = 0; for (let i = 0; i < 20; i++) { const d = await dayData(); n = Object.values(d).flat().filter(x => x.inc === 49860).length; if (n) break; await new Promise(r => setTimeout(r, 300)); } return n; });   // 保存先からの読み込みが済むまで待つ（読み込み前に数えると0件になる）
    ok(nN === 1, '夜をまたぐ乗務を、日報（次の日の日付）とアプリの記録で二重に数えない（' + nN + '件）');
    { const pv2 = await p.evaluate(async () => { const d = await dayData(); const k = Object.keys(d).find(k => d[k].some(y => y.id === 'shP2')); const r = k ? await dayRepData(k, 'shP2') : null; return JSON.stringify({ own: !!k, card: !!r && r.inc >= 23456 }); }); ok(/"own":true,"card":true/.test(pv2), '毎日同じ時刻に出る人：前の日の日報があっても、次の乗務が消えず、入庫後の成績が出る（' + pv2 + '）'); }
    { const pv = await p.evaluate(async () => { const d = await dayData(); const all = Object.values(d).flat(); const x = all.find(y => y.id === 'shP'); const r = await dayRepData(Object.keys(d).find(k => d[k].some(y => y.id === 'shP')) || ymd(new Date()), 'shP'); return JSON.stringify({ own: !!x, card: !!r && r.inc >= 12345 }); }); ok(/"own":true,"card":true/.test(pv), '前の夜の日報が同じ日付で入っていても、その夜の乗務は別の乗務として数え、入庫後の成績が出る（' + pv + '）'); }
    { const kk = await p.evaluate(async () => { const d = await dayData(); const x = Object.values(d).flat().find(y => y.id === 'sh2'); return x ? JSON.stringify(x.kc) : 'none'; }); ok(/乗り場/.test(kk) && /手上げ/.test(kk) && !/不明/.test(kk), '日報のある乗務でも、アプリで入れた乗り方（手上げ・乗り場など）が「不明」にならず数えられる（' + kk + '）'); }
    const gl = await p.evaluate(() => [...document.querySelectorAll('a')].filter(a => /を見る$|見る$/.test(a.textContent)).map(a => [a.getAttribute('href'), a.target]));
    ok(gl.length && gl.every(([h, t]) => /^\/app\/\?from=taxi&look=[0-9.]+,[0-9.]+&name=/.test(h) && t !== '_blank'), '「〇〇を見る」はみんなびの地図をこの画面のまま開く（タクシーの画面に戻されない・行き先に入れず地図で見せる）（' + gl.length + '件）');
    const sh = await p.evaluate(() => JSON.parse(localStorage.getItem('minnavi.taxi.stands') || 'null'));
    ok(sh && sh.auto && sh.auto.length >= 1, 'みんなびの地図用に乗り場が書かれる（' + (sh && sh.auto ? sh.auto.length : 0) + 'か所）');
    await p.goto('https://minnavi.net/driver/app/?rule=' + encodeURIComponent(JSON.stringify({ name: '地図で選んだ乗り場', lat: 34.71, lng: 135.49 }))); await p.clock.runFor(8000); await p.waitForTimeout(800);
    const rf = await p.evaluate(() => { const i = [...document.querySelectorAll('input')].find(x => x.value === '地図で選んだ乗り場'); return { h: document.body.innerText.includes('乗り場ルール・リンクを書く'), name: !!i }; });
    ok(rf.h && rf.name, '地図の乗り場から来たら、その場所を入れて「乗り場ルールを書く」が開く');
    if (process.env.SHOTS) { await p.evaluate(() => { ['setupOv', 'geoOv'].forEach(id => { const g = document.getElementById(id); if (g) g.style.display = 'none'; }); rulesListOpen(); }); await p.waitForTimeout(600);
      await p.evaluate(() => { const h = [...document.querySelectorAll('h3')].find(x => /記録から見つかった/.test(x.textContent)); if (h) h.scrollIntoView(); }); await p.waitForTimeout(300); await p.screenshot({ path: process.env.SHOTS + '/stands-list.png' });
      await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => x.textContent === 'ここのルールを書く'); if (b) b.click(); }); await p.waitForTimeout(1500); await p.screenshot({ path: process.env.SHOTS + '/stands-write.png' }); }
    // 日報の「各種料金」のマイナスは「割引等」。ETC料金（実車 710）を障害者割引と読まない（12/15 パールさん「障害者割になってるけど遠距離割」）
    const dz = await p.evaluate(() => { const t = ['乗務員日報', '身障割引 Uber配車 GO配車 貸切料金 遠距離割', '入庫 1957 90 6180 0 6041', '出庫 1957 90 6160 0 5999', '差引 0 0 20 0 42', '基本料金 3,000', '後続料金 21,100', '迎車料金 1,200', '各種料金 -420', '総営収 24,880', 'ETC料金', '実車 710', '空車 0', '合計 710'].join('\n'); const o = nippoParse([{ text: t, lines: [] }]); const o2 = nippoParse([{ text: '各種料金 420\n総営収 24,880', lines: [] }]); return [o.disc, o.discN == null ? 'n' : o.discN, o2.disc == null ? 'n' : o2.disc].join(','); });
    ok(dz === '420,n,n', '日報の「各種料金 -420」を割引等として読み、ETC料金の710は割引にしない（' + dz + '）');
    // 成績カードは過去の月度・過去の乗務を全部選べる（12/16 パールさん「過去の全部出せるようにしとき」「締め日に見れないとか」）
    const cn = await p.evaluate(async () => { await cardOpen(); const ov = document.getElementById('cardOv'), nav = ov.children[2], L = nav.children[0], T = nav.children[1], R = nav.children[2];
      const r = { n: T.options.length, lab: /月度/.test(T.options[T.selectedIndex].textContent) };
      const first = T.options[T.options.length - 1].value; T.value = first; T.dispatchEvent(new Event('change')); r.back = T.value === first && (L.disabled || T.options.length === 1); // いちばん古い月度まで選べる
      T.value = T.options[0].value; T.dispatchEvent(new Event('change')); r.fwd = R.disabled; // 今の月度では「次」が押せない
      ov.querySelectorAll('button').forEach(x => { if (x.textContent === '今回の乗務') x.click(); }); r.days = T.options.length >= 1 && /\d+\/\d+/.test(T.options[0].textContent);
      ov.remove(); return JSON.stringify(r); });
    ok(/"lab":true,"back":true,"fwd":true,"days":true/.test(cn), '成績カードで過去の月度・過去の乗務を一覧から選べる（' + cn + '）');
    // 締め日の流れ：新しい月度に営収がまだないときは締まった月度が最初に出て、3か月前まで一覧から選べる（12/16 パールさん「締め日に見れないとか」）
    const sj = await p.evaluate(async () => { const keep = window.dayData; const t = ymd(new Date()), p0 = period(t); const mk2 = q => { const d = new Date(q.from + 'T12:00:00'); d.setDate(d.getDate() + 3); return ymd(d); };
      const prev = q => { const d = new Date(q.from + 'T12:00:00'); d.setDate(d.getDate() - 1); return period(ymd(d)); };
      const p1 = prev(p0), p2 = prev(p1), p3 = prev(p2); const D = {}; [p1, p2, p3].forEach((q, i) => { D[mk2(q)] = [{ inc: 30000 + i * 5000, rides: 10, hours: 12, km: 200, rl: [{ f: 14090, from: '此花区西九条3', to: '池田市東山町', on: '0:45' }, { f: 3800, from: '北区同心2', to: '中央区心斎橋筋1', on: '0:00' }], kc: { 'アプリ': 2, '手上げ': 1, '不明': 1 } }]; });
      window.dayData = async () => D;
      try { await cardOpen(); const ov = document.getElementById('cardOv'), T = ov.children[2].children[1], first = T.options[T.selectedIndex].textContent, hasP1 = first === p1.label.replace(/（.*$/, '');
        T.value = T.options[T.options.length - 1].value; T.dispatchEvent(new Event('change')); const last = T.options[T.selectedIndex].textContent; const r = { n: T.options.length, hasP1, oldest: last === p3.label.replace(/（.*$/, ''), t3: T.options.length >= 3 };
        r.det = /営収（税込）/.test(ov.innerText) && /総勤務時間/.test(ov.innerText) && /キロ収/.test(ov.innerText) && /高額トップ3/.test(ov.innerText) && /此花区西九条3 → 池田市東山町/.test(ov.innerText) && /乗り方の件数（合計 4回）/.test(ov.innerText); const png = ov.querySelector('canvas').toDataURL('image/png'); ov.remove(); r.png = png.length > 1000; window.__cardPng = png; return JSON.stringify(r); } finally { window.dayData = keep; } });
    ok(/"hasP1":true,"oldest":true,"t3":true,"det":true,"png":true/.test(sj), '締め日：締まった月度が最初に出て、3か月前まで選べる（' + sj + '）');
    if (process.env.OVSHOT) { await p.evaluate(async () => { const keep = window.dayData; const t = ymd(new Date()), p0 = period(t); const d0 = new Date(p0.from + 'T12:00:00'); d0.setDate(d0.getDate() - 1); const p1 = period(ymd(d0)); const D = {}; let c = new Date(p1.from + 'T12:00:00');
        for (let i = 0; i < 16; i++) { c.setDate(c.getDate() + 2); const k = ymd(c); if (k > p1.to) break; D[k] = [{ inc: 22000 + (i * 3700) % 31000, ex: 20000, rides: 9 + i % 4, hours: 15.5, km: 190 + i * 3, hk: 90 + i * 2, hkBase: 190 + i * 3, rep: true, rl: i === 3 ? [{ f: 14090, from: '此花区西九条3', to: '池田市東山町', on: '0:45' }, { f: 3800, from: '北区同心2', to: '中央区心斎橋筋1', on: '0:00' }, { f: 3900, from: '北区兎我野町', to: '淀川区加島1', on: '2:16' }] : [{ f: 1600, from: '', to: '', on: '' }], kc: { 'アプリ': 3, '手上げ': 4, '乗り場': 2, '付け待ち': 1 } }]; }
        window.dayData = async () => D; window.__keep = keep; await cardOpen(); document.getElementById('cardOv').scrollTop = 0; });
      await p.waitForTimeout(500); await p.screenshot({ path: process.env.OVSHOT, fullPage: false }); await p.evaluate(() => { const o = document.getElementById('cardOv'); if (o) o.scrollTop = 560; }); await p.waitForTimeout(300); await p.screenshot({ path: process.env.OVSHOT.replace('.png', '-2.png') }); await p.evaluate(() => { document.getElementById('cardOv') && document.getElementById('cardOv').remove(); window.dayData = window.__keep; }); }
    if (process.env.CARDSHOT) { const png = await p.evaluate(() => window.__cardPng); require('fs').writeFileSync(process.env.CARDSHOT, Buffer.from(png.split(',')[1], 'base64')); }
    ok(!errs.length, 'エラーなし' + (errs.length ? '：' + errs[0] : ''));
    await c.close(); }
  // 2) 前のアプリからの引き継ぎ
  console.log('2b) Google Play 審査用のお試し（端末の中だけ・みんなには出さない）');
  { const c = await ctx(b, () => []); const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); let after = false; const sent = [];
    c.on('request', r => { if (after && /script\.google\.com|\/api\/taxi\//.test(r.url())) sent.push(r.url()); });
    await p.addInitScript(() => { localStorage.setItem('consent', JSON.stringify({ v: 4, at: 1 })); localStorage.setItem('minnavi.app.trial', '1'); });
    await p.goto('https://minnavi.net/driver/app/'); await p.waitForTimeout(3500);
    ok(await p.isVisible('text=Google Play 審査の方はこちら'), '確かめ画面の下に「Google Play 審査の方はこちら」がある');
    await p.click('text=Google Play 審査の方はこちら'); await p.fill('#taxiGate input[placeholder="審査用コード"]', 'ちがう'); await p.click('#taxiGate button:text-is("開く")'); await p.waitForTimeout(500);
    ok(await p.$('#taxiGate') !== null && /コードが違います/.test(await p.evaluate(() => document.getElementById('taxiGate').innerText)), '違うコードでは開かない');
    await p.fill('#taxiGate input[placeholder="審査用コード"]', ' playreview2026 '); await p.click('#taxiGate button:text-is("開く")'); await p.waitForTimeout(1500); after = true;
    ok(await p.$('#taxiGate') === null && await p.evaluate(() => JSON.parse(localStorage.getItem('taxiOk')).how) === 'review', '審査用コードでタクシーの画面が開く（確かめ済みには「review」と付く）');
    await p.evaluate(async () => { await txCheck(true); await record('shift_start').catch(() => {}); }); await p.waitForTimeout(500);
    await p.evaluate(async () => { try { await record('pickup', { kind: '手上げ' }); } catch (e) {} try { await record('dropoff', { amount: 1500 }); } catch (e) {} try { await sightPost('sight', { kind: 'seen_hail' }); await sightPost('near', {}); } catch (e) {} try { const a = await window.claude.use('taxi'); await a.get({}); } catch (e) {} }); await p.waitForTimeout(2500);
    ok(sent.length === 0, '審査用のお試しは、保存先にも みんなの混み具合にも 何も送らない（' + sent.length + '件' + (sent[0] ? '：' + sent[0] : '') + '）');
    ok(await p.evaluate(() => JSON.parse(localStorage.getItem('taxiOk')).how) === 'review', '確かめ直しをしても、審査用が本物の確かめ済みに変わらない');
    ok(!errs.length, 'エラーなし' + (errs.length ? '：' + errs[0] : '')); await c.close(); }
  console.log('2) 前のアプリから引き継ぐ');
  { const c = await ctx(b, dev => dev === OLD ? data() : []); const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.addInitScript(() => { localStorage.setItem('consent', JSON.stringify({ v: 4, at: 1 })); localStorage.setItem('minnavi.app.trial', '1'); });
    await p.goto('https://minnavi.net/driver/app/'); await p.waitForTimeout(3500);
    ok(await p.isVisible('text=前のドライバーアプリから引き継ぐ'), '確かめ画面に「前のドライバーアプリから引き継ぐ」がある');
    await p.click('text=前のドライバーアプリから引き継ぐ'); await p.fill('#takeOv input', OLD.match(/.{1,4}/g).join('-'));
    await p.click('#takeOv button:text-is("引き継ぐ")'); await p.waitForTimeout(9000);
    ok(await p.$('#taxiGate') === null, '引き継いだらタクシー画面が開く（確かめ済みが移る）');
    const n = await p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('docs2') || '{}')).filter(k => /^events\//.test(k)).length);
    ok(n >= 30, '押した記録が移る（' + n + '件）');
    ok(!errs.length, 'エラーなし' + (errs.length ? '：' + errs[0] : ''));
    await c.close(); }
  // 3) 空車中に見た様子：押したら近くの別の人に出る・みんなのまとめに出る（12/8 パールさん「手上げだってそう。周りの空車もそう」「人が多いとかさ」）
  console.log('3) 手上げ客・人通りを押す → 近くの人に知らせ・みんなのまとめ');
  { const c = await ctx(b, () => data()); const errs = [];
    const mkp = async (dev) => { const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message));
      await p.addInitScript(d => { localStorage.setItem('consent', JSON.stringify({ v: 4, at: 1 })); localStorage.setItem('taxiOk', JSON.stringify({ how: 'nippo', at: 1 })); localStorage.setItem('dev', JSON.stringify(d)); }, dev);
      await p.goto('https://minnavi.net/driver/app/'); await p.waitForTimeout(3500); return p; };
    const A = await mkp('aaaaaaaa11112222'); await A.evaluate(() => record('shift_start')); await A.waitForTimeout(800);
    await A.evaluate(() => { S.pos = { lat: 34.7005, lng: 135.5012, acc: 10, at: Date.now() }; }); await A.evaluate(() => record('seen_hail')); await A.evaluate(() => record('people_many')); await A.evaluate(() => record('taxi_out')); await A.waitForTimeout(4000);
    ok(SIGHTS.filter(x => x.kind === 'seen_hail').length >= 1, '「手上げ客を見た」がみんなの保存先に届く');
    ok(SIGHTS.some(x => x.kind === 'people_many'), '「人通り 多い」も届く');
    await A.evaluate(() => record('pickup', { kind: '手上げ' })); await A.waitForTimeout(3500);
    ok(SIGHTS.some(x => x.kind === 'took_hail' && x.n != null && x.n < 600), '乗せたら、空車から乗せるまでの秒数が届く（乗り場の枯渇の自動の見分け・統計）');
    { await A.evaluate(() => record('dropoff', { amount: 1700, pay: '現金' })); await A.waitForTimeout(1500);
      const n0 = await A.evaluate(() => S.events.filter(e => e.type === 'dropoff' && e.amount === 1700).length);
      await A.evaluate(() => { setView('rec'); const b = [...document.querySelectorAll('button')].find(x => /^↩ ひとつ戻す/.test(x.textContent)); b && b.click(); }); await A.waitForTimeout(1500);
      const mid = await A.evaluate(() => ({ n: S.events.filter(e => e.type === 'dropoff' && e.amount === 1700).length, redo: [...document.querySelectorAll('button')].some(x => /戻したのを取り消す.*1,700円/.test(x.textContent)) }));
      await A.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /戻したのを取り消す/.test(x.textContent)); b && b.click(); }); await A.waitForTimeout(1500);
      const n2 = await A.evaluate(() => S.events.filter(e => e.type === 'dropoff' && e.amount === 1700).length);
      ok(n0 === 1 && mid.n === 0 && mid.redo && n2 === 1, '「ひとつ戻す」を押し間違えても、「戻したのを取り消す」1タップで元どおり（1,700円の降車。12/12 パールさん）'); }
    const B = await mkp('bbbbbbbb33334444'); await B.evaluate(() => record('shift_start')); await B.waitForTimeout(800);
    await B.evaluate(async () => { S.pos = { lat: 34.705, lng: 135.50, acc: 10, at: Date.now() }; await sightPoll(true); });
    const bt = await B.evaluate(() => { const x = document.getElementById('sightBox'); return x && !x.hidden ? x.innerText : ''; });
    ok(/手上げのお客様/.test(bt), '近くの空車の人に「手上げのお客様」がいま出る（「客」とは書かない）');
    ok(/空車枯渇/.test(bt), '近くの空車の人に「空車枯渇」がいま出る');
    ok(/2人が報告/.test(bt), '空車枯渇は報告した人数を出す');
    ok(/もう空車が来てた/.test(bt), '空車枯渇に「もう空車が来てた」（押すと消えるだけ。罰はなし）');
    ok(!/人通り/.test(bt), '「人通り 多い」はいまの知らせに出さない（統計だけ）');
    if (process.env.SHOTS) { await B.evaluate(() => { ['setupOv', 'geoOv'].forEach(id => { const g = document.getElementById(id); if (g) g.style.display = 'none'; }); const t = document.querySelector('#tabs button[data-v="rec"]'); if (t) t.click(); }); await B.waitForTimeout(600); await B.screenshot({ path: process.env.SHOTS + '/sight-now.png' }); await B.evaluate(() => { const x = document.getElementById('sightBox'); if (x) x.hidden = true; const k = [...document.querySelectorAll('button')].find(b => /空車枯渇/.test(b.textContent)); if (k) k.scrollIntoView({ block: 'center' }); }); await B.waitForTimeout(400); await B.screenshot({ path: process.env.SHOTS + '/sight-btn.png' }); }
    await B.evaluate(() => { S.pos = { lat: 34.7005, lng: 135.5012, acc: 10, at: Date.now() }; record('seen_hail'); }); await B.waitForTimeout(3500);
    const st = await B.evaluate(async () => { const d = document.createElement('div'); document.body.append(d); CR = {}; crowdSec(d, { lat: 34.705, lng: 135.50 }, '平日'); await new Promise(r => setTimeout(r, 2500)); return d.innerText; });
    if (process.env.SHOTS) { await B.evaluate(() => { ['setupOv', 'geoOv'].forEach(id => { const g = document.getElementById(id); if (g) g.style.display = 'none'; }); const d = [...document.querySelectorAll('div')].filter(x => /空車で見た様子/.test(x.innerText) && /手上げ/.test(x.innerText)).sort((a, b) => a.innerText.length - b.innerText.length)[0]; if (d) { d.style.cssText += ';position:fixed;top:120px;left:8px;right:8px;z-index:9999;background:var(--panel);padding:12px;border-radius:12px'; } }); await B.waitForTimeout(400); await B.screenshot({ path: process.env.SHOTS + '/sight-sum.png' }); }
    ok(/空車で見た様子[\s\S]*手上げ/.test(st), 'みんなのまとめに「この時間に空車で見た様子（手上げ）」が出る');
    ok(!errs.length, 'エラーなし' + (errs.length ? '：' + errs[0] : ''));
    await c.close(); }
  // 4) 開いてすぐ下の「地図」を押しても、地図の乗車地が書かれている（12/9 パールさん「配車データが反映されてない」）
  console.log('4) 開いてすぐ地図へ');
  { const c = await ctx(b, () => data()); const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.addInitScript(() => { localStorage.setItem('consent', JSON.stringify({ v: 4, at: 1 })); localStorage.setItem('taxiOk', JSON.stringify({ how: 'nippo', at: 1 })); });
    await p.goto('https://minnavi.net/driver/app/'); await p.waitForTimeout(1500);
    await p.waitForSelector('#mnNav a', { state: 'attached', timeout: 8000 }).catch(() => {}); await p.evaluate(() => { const el = document.querySelector('#mnNav a'); if (el) el.click(); });
    await p.waitForURL(/\/app\/\?from=taxi/, { timeout: 8000 }).catch(() => {});
    const sp = await p.evaluate(() => { try { return (JSON.parse(localStorage.getItem('minnavi.taxi.spots') || '{}').mine || []); } catch (e) { return []; } });
    ok(sp.length >= 12 && sp.some(x => x[6] === 0), '開いてすぐ「地図」を押しても、乗車地が地図に渡っている（' + sp.length + '件）');
    await c.close(); }
  // 5) 全画面は右へのスワイプで閉じる。端からでなく、画面の真ん中から指を右へ動かしても（12/9 パールさん iPhone「スワイプで消えません」）
  console.log('5) 全画面をスワイプで閉じる');
  { const c = await ctx(b, () => data(), { hasTouch: true, isMobile: true }); const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.addInitScript(() => { localStorage.setItem('consent', JSON.stringify({ v: 4, at: 1 })); localStorage.setItem('taxiOk', JSON.stringify({ how: 'nippo', at: 1 })); });
    await p.goto('https://minnavi.net/driver/app/'); await p.waitForTimeout(2500);
    const swipe = (x0, y0, x1, y1) => p.evaluate(([x0, y0, x1, y1]) => new Promise(res => { const el = document.elementFromPoint(x0, y0) || document.body;
      const T = (x, y) => new Touch({ identifier: 1, target: el, clientX: x, clientY: y }); const ev = (k, x, y) => el.dispatchEvent(new TouchEvent(k, { bubbles: true, cancelable: true, touches: k === 'touchend' ? [] : [T(x, y)], changedTouches: [T(x, y)] }));
      ev('touchstart', x0, y0); for (let i = 1; i <= 6; i++) ev('touchmove', x0 + (x1 - x0) * i / 6, y0 + (y1 - y0) * i / 6); ev('touchend', x1, y1); setTimeout(res, 900); }), [x0, y0, x1, y1]);
    await p.evaluate(() => fbOpen('ホーム', null)); await p.waitForTimeout(300);
    ok(await p.$('#fbOv') !== null, 'ご意見の画面が開く');
    await swipe(200, 300, 205, 600); ok(await p.$('#fbOv') !== null, '縦に動かしただけでは閉じない');
    await swipe(150, 400, 330, 410); ok(await p.$('#fbOv') === null, '画面の真ん中から右へスワイプすると閉じる');
    await p.evaluate(() => fbOpen('ホーム', null)); await p.waitForTimeout(300); await swipe(8, 400, 200, 405); ok(await p.$('#fbOv') === null, '左の端から右へスワイプしても閉じる');
    await p.evaluate(() => { const ov = document.createElement('div'); ov.id = 'mapOvT'; ov.style.cssText = 'position:fixed;inset:0;z-index:5000;background:#fff'; const x = document.createElement('button'); x.textContent = '✕'; const m = document.createElement('div'); m.className = 'leaflet-container'; m.style.cssText = 'position:absolute;top:80px;left:0;right:0;bottom:80px'; ov.append(x, m); document.body.append(ov); }); await p.waitForTimeout(300);
    await swipe(300, 400, 60, 405); await swipe(60, 400, 330, 405); ok(await p.$('#mapOvT') !== null, '地図の上では左右に動かしても閉じない（場所を選ぶ画面）');
    await p.evaluate(() => document.getElementById('mapOvT').remove());
    ok(!errs.length, 'エラーなし' + (errs.length ? '：' + errs[0] : ''));
    await c.close(); }
  // 6) みんなびの「別のスマホを足す」で同じIDにしたとき、タクシーの記録の番号もそろう（12/9 パールさん「みんなびIDを統一したら？」）
  console.log('6) みんなびIDをそろえるとタクシーの記録もそろう');
  { const c = await ctx(b, dev => dev === OLD ? data() : []); const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.addInitScript((old) => { if (sessionStorage.getItem('t6')) return; sessionStorage.setItem('t6', '1'); localStorage.setItem('consent', JSON.stringify({ v: 4, at: 1 })); localStorage.setItem('taxiOk', JSON.stringify({ how: 'nippo', at: 1 })); localStorage.setItem('dev', JSON.stringify('zz99yy88xx77ww66'));
      localStorage.setItem('docs2', JSON.stringify({ 'events/here1': { c: 'events', i: 'here1', u: 1, d: { type: 'pickup', at: 1765000000000 } } })); localStorage.setItem('mnTaxiMove', btoa(JSON.stringify({ dev: old })).replace(/=+$/, '')); }, OLD);
    await p.goto('https://minnavi.net/driver/app/'); await p.waitForTimeout(6000);
    const st = await p.evaluate(() => ({ dev: JSON.parse(localStorage.getItem('dev')), prev: JSON.parse(localStorage.getItem('devPrev') || 'null'), left: localStorage.getItem('mnTaxiMove'), ev: Object.keys(JSON.parse(localStorage.getItem('docs2') || '{}')).filter(k => /^events\//.test(k)).length }));
    ok(st.dev === OLD && st.prev === 'zz99yy88xx77ww66' && st.left === null, 'タクシーの記録の番号が、送った側の番号になる（前の番号は残してまとめる）');
    ok(st.ev >= 30, '送った側の押した記録が見える（' + st.ev + '件）');
    ok(!errs.length, 'エラーなし' + (errs.length ? '：' + errs[0] : ''));
    await c.close(); }
  // 7) ランキングとフォロー
  console.log('7) ランキング（場所を出さない・フォロー・同じ地域は会社で決まる）');
  { const docs = data().map(d => d.c === 'reports' && d.i === 'settings' ? { ...d, d: { company: '金沢第一交通', office: '', rankOn: true, nick: 'テスト', cutoff: 15, rate: 0.55, ashi: 0, setupDone: 1 } } : d);
    const c = await ctx(b, () => docs); const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.addInitScript(() => { localStorage.setItem('consent', JSON.stringify({ v: 4, at: 1 })); });
    await p.goto('https://minnavi.net/driver/app/'); await p.waitForTimeout(5000);
    await p.evaluate(() => { const d = document.getElementById('rankBox'); if (d) d.open = true; RK.scope = 'area'; rankRender(true); }); await p.waitForTimeout(2500);
    const t = await p.evaluate(() => document.getElementById('rankIn').innerText);
    ok(/仲間を開く/.test(t), 'ランキングから「仲間」を開ける');
    await p.evaluate(() => { localStorage.setItem('taxiOk', JSON.stringify({ how: 'test', at: 1 })); localStorage.removeItem('nkSeen'); return nakamaCard(); }); await p.waitForTimeout(1500);
    { const cd = await p.evaluate(() => document.getElementById('nakamaCard').innerText + '|' + document.querySelector('#tabs [data-v="ana"]').textContent);
      ok(/👥 仲間/.test(cd) && /フォロー中 2人・フォロワー/.test(cd) && /応援が1件/.test(cd) && /その他 ●/.test(cd), '分析タブの一番上に「👥 仲間」と人数・届いた応援、タブに印'); }
    await p.evaluate(() => nakamaOpen()); await p.waitForTimeout(1500);
    ok(await p.evaluate(() => document.querySelector('#tabs [data-v="ana"]').textContent === 'その他'), '仲間を開いたら印が消える');
    if (process.env.SHOTN) { await p.setViewportSize({ width: 390, height: 1500 }); await p.waitForTimeout(1200); await p.screenshot({ path: process.env.SHOTN }); await p.evaluate(() => { const o = document.getElementById('nakamaOv'); o.style.display = 'none'; document.querySelector('#tabs [data-v="ana"]').click(); }); await p.setViewportSize({ width: 390, height: 700 }); await p.waitForTimeout(800); await p.evaluate(() => { localStorage.removeItem('nkSeen'); nkDot(); return nakamaCard(); }); await p.waitForTimeout(800); await p.screenshot({ path: process.env.SHOTN.replace('.png', '-入口.png') }); await p.evaluate(() => { document.getElementById('nakamaOv').style.display = ''; }); await p.setViewportSize({ width: 1280, height: 800 }); }
    let tn = await p.evaluate(() => document.getElementById('nakamaOv').innerText);
    for (const k of ['fa', 'fi', 'me']) { await p.evaluate(k => document.querySelector('#nakamaOv [data-k="' + k + '"]').click(), k); await p.waitForTimeout(800); tn += '\n' + await p.evaluate(() => document.getElementById('nakamaOv').innerText); }
    await p.evaluate(() => document.querySelector('#nakamaOv [data-k="fo"]').click()); await p.waitForTimeout(800);
    ok(!/よく乗せる所 /.test(t.split('フォローしている人')[0]), 'ランキングに乗せた場所を出さない');
    ok(/フォローワー 3人/.test(t) && /フォローワー 1人/.test(t), 'ランキングにフォローワーの数が出る（自分の分も）');
    ok(!(await p.$('#rankIn input[placeholder*="区域"]')), '営業区域を選ばせない');
    ok(/同じ地域（金沢市）/.test(t), '同じ地域は会社・営業所の住所から決まる（金沢第一交通 → 金沢市）');
    ok(RANKQ.some(q => q.scope === 'area' && q.ar === '石川金沢市'), '同じ地域で並べるとき、区域を保存先に送る');
    ok(await p.evaluate(() => myArea({ company: '日本城タクシー' }) === '大阪市域' && myArea({ indiv: true, area: '大阪市域交通圏' }) === '大阪市域'), '交通圏の表：大阪市の会社と、個人タクシーの「大阪市域交通圏」が同じ地域になる');
    ok(/ブロックした人には/.test(tn) || /まだいません/.test(tn), 'フォローワーの欄がある（相手ごとにブロック）');
    ok(/フォロー先/.test(tn) && /西中島・新大阪駅/.test(tn) && /雨の降りはじめ/.test(tn), 'フォローした人の、見せていい分（場所・ひとこと）が出る');
    ok(/フォローした人に見せるもの/.test(tn), '見せるものを本人が選べる');
    ok(/紹介でつながりました/.test(tn) && /フォローを外す/.test(tn), '紹介でつながった人は自動でフォロー中になり、外せる');
    ok(/実車になりました/.test(tn) && /降車（約1.2km）/.test(tn) && !/西中島[^ロ]{0,6}実車/.test(tn), '仲間の実車・降車がその場で出る（場所なし・距離だけ）');
    ok(/今日のロング（12\/06 1:10）　西中島 → 京都市 付近・約45km/.test(tn), '今日のロングが町名・市まで出る');
    ok(/どんまい/.test(tn) && /✓ 頑張ろう 2/.test(tn) && /すごい 1/.test(tn), '応援は出来事で決まる（短い＝どんまい・実車＝頑張ろう・ロング＝すごい）、押したものは✓');
    ok(/届いた応援[\s\S]*応援する人 さんから 頑張ろう/.test(tn), '届いた応援が、押した人の名前つきで出る');
    ok(/紹介でつながった人\s*ランキングには出ていません/.test(tn) && !/undefined/.test(tn), 'ランキングに出ていない紹介相手も出る（順位の欄なし）');
    ok(/実車・降車（その場で。場所は出さず、距離だけ）/.test(tn), '実車・降車を見せるかを本人が選べる');
    { const kb = await p.$('#nakamaOv button:has-text("どんまい")'); if (kb) { await kb.evaluate(e => e.click()); await p.waitForTimeout(800); } ok(KUDOQ.some(q => q.fid === 'cccccccccccc' && q.d === 'L1765000300000'), '応援を押すと保存先に届く'); }
    ok(/ファンA/.test(tn) && /フォローし返す/.test(tn), 'フォロワーをフォローし返せる（外すことはできず、ブロックだけ）');
    ok(!/フォロワーを外す/.test(tn), 'フォロワーは外せない（X と同じ）');
    ok(/ニックネームで探せるようにする/.test(tn) && /ニックネーム（みんなび全体で1つ/.test(tn), 'ニックネームと、探せるかどうかを自分で決められる');
    { await p.evaluate(() => document.querySelector('#nakamaOv [data-k="fi"]').click()); await p.waitForTimeout(300); await p.fill('#nakamaOv input[placeholder="ニックネームで探す"]', 'みつ'); await p.waitForTimeout(1500);
      const ft = await p.evaluate(() => document.getElementById('nakamaOv').innerText); ok(FINDQ.some(q => q.q === 'みつ') && /みつけた人/.test(ft) && /フォローする/.test(ft), 'ニックネームで探して、フォローできる');
      await p.evaluate(() => document.querySelector('#nakamaOv [data-k="fo"]').click()); await p.waitForTimeout(800); }
    { const fq = await p.evaluate(async () => { const o = document.getElementById('nakamaOv'); const keep = o.style.display; o.style.display = 'none'; nakamaOpen(undefined, 'プロフの人'); await new Promise(r => setTimeout(r, 1500)); const all = [...document.querySelectorAll('#nakamaOv')]; const t = all[all.length - 1].innerText; all[all.length - 1].remove(); o.style.display = keep; return t; });
      ok(FINDQ.some(q => q.q === 'プロフの人') && /みつけた人/.test(fq), 'みんなびのプロフィールから来たら（#nakama&find=名前）、🔍探す にその名前で出る'); }
    ok(/外した人（フォローし直せます）/.test(tn) && /外した人A さん/.test(tn), '外した人が残り、フォローし直せる');
    { const n0 = FOLLOWQ.length; const rb = await p.$('#nakamaOv button:has-text("フォローし直す")'); if (rb) { await rb.evaluate(e => e.click()); await p.waitForTimeout(800); } ok(FOLLOWQ.slice(n0).some(q => q.fid === 'eeeeeeeeeeee' && q.on === true), '「フォローし直す」で保存先にフォローが届く'); }
    { const n0 = FOLLOWQ.length; await p.evaluate(() => [...document.querySelectorAll('#nakamaOv button')].find(b => b.textContent === 'フォローを外す').click()); await p.waitForTimeout(300);
      const q1 = await p.evaluate(() => document.getElementById('nakamaOv').innerText); ok(/フォローを外しますか？/.test(q1) && FOLLOWQ.length === n0, '「フォローを外す」はすぐ外さず、確かめる');
      await p.evaluate(() => [...document.querySelectorAll('#nakamaOv button')].find(b => b.textContent === '外す').click()); await p.waitForTimeout(800);
      const q2 = await p.evaluate(() => document.getElementById('nakamaOv').innerText); ok(FOLLOWQ.slice(n0).some(q => q.on === false) && /（外しました）/.test(q2) && /フォローし直す/.test(q2), '外したあとも、その場でフォローし直せる'); }
    await p.evaluate(() => document.getElementById('nakamaOv').remove());
    await p.evaluate(() => { localStorage.setItem('taxiOk', JSON.stringify({ how: 'test', at: 1 })); return liveSend('pickup'); }); await p.waitForTimeout(800);
    ok(LIVEQ.some(q => q.k === 'on'), '乗車を押すと、フォローした人に「実車」が届く');
    ok(await p.evaluate(() => { const t0 = Math.round(Date.now() / 1000) - 600; TR.buf = { shift: 'x', pts: [[t0, 34.700, 135.500], [t0 + 120, 34.709, 135.500], [t0 + 240, 34.718, 135.500]] }; S.pos = null; const km = liveKm({ at: (t0 - 10) * 1000, lat: 34.700, lng: 135.500 }); TR.buf = undefined; return km > 1.8 && km < 2.2; }), '降車の距離を走った道から出す（約2km）');
    await p.evaluate(() => refEnter()); await p.waitForTimeout(300);
    { const rt2 = await p.evaluate(() => document.getElementById('refInOv').innerText); ok(/紹介してくれた人と、自動でフォローし合います/.test(rt2) && /営収は、自分で「見せる」にしたときだけ/.test(rt2) && /紹介でつながった人とフォローし合う/.test(rt2), '紹介コードを入れる所に、見えるものと外すスイッチがある'); }
    await p.evaluate(() => document.getElementById('refInOv').remove());
    if (process.env.SHOT) { await p.evaluate(() => document.querySelector('#tabs [data-v="ana"]').click()); await p.waitForTimeout(800); await p.evaluate(() => { document.getElementById('rankBox').open = true; document.getElementById('rankBox').scrollIntoView(); }); await p.waitForTimeout(600); const bb = await (await p.$('#rankBox')).boundingBox(); await p.setViewportSize({ width: 390, height: Math.ceil(bb.height) + 40 }); await p.evaluate(() => document.getElementById('rankBox').scrollIntoView()); await p.waitForTimeout(300); await (await p.$('#rankBox')).screenshot({ path: process.env.SHOT }); }
    const fb = await p.$('#rankIn button:has-text("フォローする")'); ok(!!fb, '他の人の行に「フォローする」がある');
    if (fb) { await fb.evaluate(e => e.click()); await p.waitForTimeout(800); ok(FOLLOWQ.some(q => q.fid === 'aaaaaaaaaaaa' && q.on === true), '「フォローする」で保存先にフォローが届く'); }
    ok(!errs.length, 'エラーなし' + (errs.length ? '：' + errs[0] : ''));
    await c.close(); }
  // 8) 乗り場の台数を通りがかりに（12/10 パールさん「乗り場の横を通過した時にどれぐらいいましたか？きくのは？」）
  console.log('8) 乗り場の横を通ったら台数を聞く → みんなに出る');
  { SIGHTS.length = 0; const c = await ctx(b, () => []); const errs = [];
    const mkp = async (dev) => { const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message));
      await p.addInitScript(d => { localStorage.setItem('consent', JSON.stringify({ v: 4, at: 1 })); localStorage.setItem('taxiOk', JSON.stringify({ how: 'nippo', at: 1 })); localStorage.setItem('dev', JSON.stringify(d)); localStorage.setItem('minnavi.app.did', '0123456789abcdef'); }, dev);
      await p.goto('https://minnavi.net/driver/app/'); await p.waitForTimeout(3500);
      await p.evaluate(() => { ['setupOv', 'geoOv'].forEach(id => { const g = document.getElementById(id); if (g) g.remove(); }); }); return p; };
    const A = await mkp('aaaaaaaa55556666'); await A.evaluate(() => record('shift_start')); await A.waitForTimeout(800);
    const drive = (p, pts) => p.evaluate((pts) => { RULES = [{ name: '新大阪', lat: 34.7335, lng: 135.5003, text: '', at: 1, ver: 1 }]; for (const [la, ln] of pts) { S.pos = { lat: la, lng: ln, acc: 10, at: Date.now() }; rkTick(); } return !!document.getElementById('rankAsk'); }, pts);
    const PASS = [[34.7312, 135.5003], [34.7327, 135.5003], [34.7335, 135.5004], [34.7344, 135.5003], [34.7352, 135.5003]];
    ok(!(await drive(A, PASS.slice(0, 3))), '近づいている間は聞かない');
    ok(await drive(A, PASS.slice(3)), '空車で乗り場の横（100m以内）を通り過ぎたら聞く');
    const q = await A.evaluate(() => document.getElementById('rankAsk').innerText);
    ok(/さっきの新大阪の乗り場、何台いた/.test(q) && /7〜9/.test(q) && /10〜/.test(q) && /見てない/.test(q), '「さっきの天満の乗り場、何台いた？」と5つの数・見てない');
    const big = await A.evaluate(() => [...document.querySelectorAll('#rankAsk button')].every(b => b.getBoundingClientRect().height >= 52));
    ok(big, '運転中でも押せる大きさ（高さ52px以上）');
    if (process.env.SHOTS) await A.screenshot({ path: process.env.SHOTS + '/rank-ask.png' });
    await A.click('#rankAsk button:has-text("7〜9")'); await A.waitForTimeout(1500);
    const s1 = SIGHTS.find(x => x.kind === 'rank_count' && !x.q);
    ok(s1 && s1.n === 8 && s1.pl === '新大阪' && s1.pd <= 100 && Math.abs(s1.lat - 34.7335) < 1e-4 && s1.did === '0123456789abcdef', '押した数が乗り場の位置・名前・近づいた距離つきでみんなの保存先に届く');
    ok(/外にも/.test(await A.evaluate(() => document.getElementById('rankAsk').innerText)), '押したあと「外にも待ってた？」を聞く（わかれば）');
    if (process.env.SHOTS) await A.screenshot({ path: process.env.SHOTS + '/rank-out.png' });
    await A.click('#rankAsk button:has-text("1〜3")'); await A.waitForTimeout(1200);
    ok(SIGHTS.some(x => x.kind === 'rank_count' && x.o === 2), '外の空車も届く');
    ok(!(await A.evaluate(() => !!document.getElementById('rankAsk'))), '押したら閉じる');
    ok(await A.evaluate(() => S.events.some(e => e.type === 'rank_seen' && e.cnt === 8)), '自分の記録にも残る（何曜日の何時のデータ）');
    ok(!(await drive(A, PASS.slice().reverse())), '同じ乗り場は20分聞かない');
    const B = await mkp('bbbbbbbb77778888'); await B.evaluate(() => record('shift_start')); await B.waitForTimeout(800);
    await B.evaluate(async () => { S.pos = { lat: 34.730, lng: 135.50, acc: 10, at: Date.now() }; await sightPoll(true); });
    const bt = await B.evaluate(() => { const x = document.getElementById('sightBox'); return x && !x.hidden ? x.innerText : ''; });
    ok(/新大阪 8台/.test(bt) && /外にも2台/.test(bt) && /ふだんこの時間は5台くらい/.test(bt), 'ほかの乗務員の画面に「新大阪 8台（いま）・外にも2台・ふだん5台くらい」が出る');
    if (process.env.SHOTS) await B.screenshot({ path: process.env.SHOTS + '/rank-other.png' });
    await B.evaluate(() => record('pickup', { kind: '手上げ' })); await B.waitForTimeout(800);
    ok(!(await drive(B, PASS)), '実車中は聞かない');
    // 教えてもらった正確な点（天満＝天神橋筋の南向き・JRの線路のすぐ南。12/11 パールさん）：天神橋筋を南へ通ると聞く。東へ約100m の天満駅前の道では聞かない
    const D = await mkp('dddddddd12121212'); await D.evaluate(() => record('shift_start')); await D.waitForTimeout(800);
    const along = (lng) => D.evaluate((lng) => { RULES = []; RKP.asked = {}; RKP.lastAsk = 0; let got = ''; for (const la of [34.7075, 34.7062, 34.7053, 34.7044, 34.7035]) { S.pos = { lat: la, lng, acc: 10, at: Date.now() }; rkTick(); const e = document.getElementById('rankAsk'); if (e && !got) got = e.innerText; } rkClose(); return got; }, lng);
    ok(/さっきの天満の乗り場/.test(await along(135.51098)), '天神橋筋（天満の乗り場の前）を通ると「天満」で聞く');
    ok(!(await along(135.5135)), '東へ約200m 離れた道では聞かない');
    // 地図データにも記録にも無い乗り場：2人が「乗り場に並ぶ」を押した位置から見つけて、次に通った人に聞く
    for (const P2 of [B, D]) { await P2.evaluate(() => { const e = S.events.filter(x => x.type === 'pickup').pop(); return e ? record('dropoff', { amount: 1000 }) : null; }); await P2.waitForTimeout(500); await P2.evaluate(() => { S.pos = { lat: 34.6900, lng: 135.5300, acc: 10, at: Date.now() }; }); await P2.evaluate(() => record('stand_start')); await P2.waitForTimeout(800); }
    ok(SIGHTS.filter(x => x.kind === 'stand_at' && Math.abs(x.lat - 34.69) < 1e-4).length >= 2, '「乗り場に並ぶ」を押した位置が送られる');
    const nw = await D.evaluate(async () => { await record('stand_end', { why: '乗せずに' }); await new Promise(r => setTimeout(r, 600)); RKDB.crAt = 0; S.pos = { lat: 34.6880, lng: 135.5300, acc: 10, at: Date.now() }; await rkCrowd(S.pos); RULES = []; RKP.asked = {}; RKP.lastAsk = 0; let got = ''; for (const la of [34.6880, 34.6893, 34.6900, 34.6908, 34.6916]) { S.pos = { lat: la, lng: 135.5300, acc: 10, at: Date.now() }; rkTick(); const e = document.getElementById('rankAsk'); if (e && !got) got = e.innerText; } rkClose(); return got; });
    ok(/何台いた/.test(nw), '2人が並んだ所は乗り場として見つかり、通った人に台数を聞く');
    const C = await mkp('cccccccc99990000'); await C.evaluate(() => record('shift_start')); await C.waitForTimeout(800);
    for (let i = 0; i < 3; i++) { await C.evaluate((i) => { RKP.asked = {}; RKP.lastAsk = 0; }, i); await drive(C, PASS); await C.click('#rankAsk button:has-text("見てない")'); }
    const pq0 = PASSQ.length; await C.evaluate(() => { RKP.asked = {}; RKP.lastAsk = 0; }); ok(!(await drive(C, PASS)), '続けて3回「見てない」ならその乗務は聞かない（しつこくしない）');
    await C.waitForTimeout(1000); ok(PASSQ.length > pq0 && PASSQ[PASSQ.length - 1].pd <= 100, '聞かなくなっても、乗り場の横を通ったことは預ける（声で台数を言う人のため）');
    await C.evaluate(() => { RKP.miss = 0; S.pos = { lat: 34.7335, lng: 135.5003, acc: 10, at: Date.now() }; }); await C.evaluate(() => record('stand_start')); await C.waitForTimeout(500); await C.evaluate(() => record('stand_pos', { n: '6' })); await C.waitForTimeout(1500);
    ok(SIGHTS.some(x => x.kind === 'rank_count' && x.q === 1 && x.n === 6 && x.pl === '新大阪'), '並んで「今何台目」を押すと、その乗り場の台数としても届く');
    { const t = await C.evaluate(() => { S.pos = { lat: 34.7335, lng: 135.5003, acc: 10, at: Date.now() }; SG.mute = 0; sightDraw([{ kind: 'rank_count', pl: '新大阪', n: 2, q: 1, me: 1, sp: 2, at: Date.now() - 120000, lat: 34.7335, lng: 135.5003 }, { kind: 'rank_count', pl: '天満', n: 3, q: 1, sp: 2, still: 14, at: Date.now() - 14 * 60000, lat: 34.7340, lng: 135.5010 }], S.pos); return SG.box ? SG.box.textContent : ''; });
      ok(/新大阪 1台 約2分で進む・2台以上（並んでいる人から・あなたの報告・2分前）/.test(t) && !/新大阪 2台（/.test(t), '並んでいる人の「今2台目」は台数でなく回転「1台 約2分で進む・2台以上」で出る、自分の報告は「あなたの報告」（12/12 パールさん）');
      ok(/天満 14分動いていない・1台 約2分で進む・3台以上/.test(t), '最後に進んでから長く動いていないと「14分動いていない」と出る（回転が一番大切。12/12 パールさん）'); }
    ok(!errs.length, 'エラーなし' + (errs.length ? '：' + errs[0] : ''));
    await c.close(); }
  // 9) 日報の合計欄と明細が合わないとき（12/12 パールさん「なんか合わない。よくわからない」：赤い文が3つ食い違っていた）
  console.log('9) 日報の合計と明細が合わないときは1つの箱で、その場で直せる');
  { const st = new Date(new Date(NOW - 3 * DAY + 9 * 3600000).toISOString().slice(0, 10) + 'T22:00:00+09:00').getTime();
    const g = [], A = (i, d) => g.push({ c: 'events', i: 'shG-' + i, u: 900 + i, d: { shift: 'shG', ...d } });
    g.push({ c: 'shifts', i: 'shG', u: 899, d: { start: st, end: st + 7 * 3600000 } });
    A(1, { type: 'pickup', place: '北区曽根崎', at: st + 175 * M }); A(2, { type: 'dropoff', amount: 1700, at: st + 185 * M });
    A(3, { type: 'pickup', place: '北区梅田', at: st + 195 * M }); A(4, { type: 'dropoff', amount: 1900, at: st + 201 * M });
    A(5, { type: 'pickup', place: '北区天満', at: st + 300 * M }); A(6, { type: 'dropoff', amount: 1700, at: st + 311 * M });
    // 日報：合計欄 5,300円。明細は 01:21 の行が読めておらず、05:11 の行を 2,000円 と読み違えた（足し算 3,700円・差 1,600円）
    g.push({ c: 'reports', i: 'shG', u: 950, d: { shift: 'shG', date: new Date(st + 9 * 3600000).toISOString().slice(0, 10), start: '22:00', end: '05:00', total: 5300, verified: 'photo', rests: [], rides: [{ on: '00:55', off: '01:05', fare: 1700, from: '北区曽根崎', to: '北区西天満' }, { on: '03:00', off: '03:11', fare: 2000, from: '北区天満', to: '都島区' }] } });
    const c = await ctx(b, () => data().concat(g)); const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.addInitScript(() => { localStorage.setItem('consent', JSON.stringify({ v: 4, at: 1 })); localStorage.setItem('taxiOk', JSON.stringify({ how: 'nippo', at: 1 })); });
    await p.goto('https://minnavi.net/driver/app/'); await p.waitForTimeout(2500);
    const txt = async () => { await p.evaluate(() => nipShowSaved('shG')); await p.waitForTimeout(1200); return p.evaluate(() => ({ t: (document.getElementById('nipOut') || {}).textContent || '', box: !!document.getElementById('nipGap') })); };
    await p.evaluate(() => { ['setupOv','geoOv'].forEach(id => { const g = document.getElementById(id); if (g) g.style.display = 'none'; }); document.querySelector('#tabs [data-v="after"]').click(); }); await p.waitForTimeout(1500);
    let r = await txt();
    ok(r.box && /合計欄と 1,600円 合いません/.test(r.t), '合わないときは1つの箱で「合計欄と 1,600円 合いません」と出る');
    ok(!/読み落としのようです/.test(r.t) && !/自動では直していません/.test(r.t) && !/行の足し算 3,700円 が合いません/.test(r.t), '前の食い違う赤い文（差と違う金額を「読み落とし」と言う等）は出ない');
    ok(!/ぴったり同じです/.test(r.t), '差（1,600円）がアプリの乗車（1,900円）と違うときは「この行の読み落とし」と言わない');
    await p.evaluate(() => { const i = document.querySelector('#nipGap input[aria-label="2件目の日報の金額"]'); i.value = '1700'; i.dispatchEvent(new Event('input')); });
    const t2 = await p.evaluate(() => document.getElementById('nipGap').textContent);
    ok(/1,900円 の乗車とぴったり同じです/.test(t2), '読み違いを直すと、残りの差がアプリの 1,900円 の乗車と同じだと教える');
    await p.evaluate(() => [...document.querySelectorAll('#nipGap button')].find(x => /を日報の行に足す/.test(x.textContent)).click());
    const t3 = await p.evaluate(() => document.getElementById('nipGap').textContent);
    ok(/明細の足し算が合計欄と合いました/.test(t3), '1タップで行を足すと合計欄と合う');
    ok(await p.evaluate(() => [...document.querySelectorAll('#nipGap button')].find(x => /直して保存/.test(x.textContent)).disabled === false), '直したら「直して保存」が押せる');
    await p.evaluate(() => [...document.querySelectorAll('#nipGap button')].find(x => /直して保存/.test(x.textContent)).click()); await p.waitForTimeout(2500);
    const rep = await p.evaluate(async () => { const d = (await S.db.collection('reports').doc('shG').get()).data(); return { n: d.rides.length, sum: d.rides.reduce((a, x) => a + x.fare, 0), box: !!document.getElementById('nipGap') }; });
    ok(rep.n === 3 && rep.sum === 5300 && !rep.box, '保存すると日報の明細が3件・5,300円になり、箱が消える（' + rep.n + '件・' + rep.sum + '円）');
    ok(!errs.length, 'エラーなし' + (errs.length ? '：' + errs[0] : ''));
    await c.close(); }
  console.log('10) 乗車・降車に営業区域の印（またぐ乗車は2つの区域）→ みんなのまとめは自分の区域で数える');
  { const c = await ctx(b, () => data()); const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.addInitScript(() => { localStorage.setItem('consent', JSON.stringify({ v: 4, at: 1 })); localStorage.setItem('taxiOk', JSON.stringify({ how: 'nippo', at: 1 })); });
    await p.goto('https://minnavi.net/driver/app/'); await p.waitForTimeout(4000);
    await p.evaluate(() => record('shift_start')); await p.waitForTimeout(600); await p.evaluate(() => { S.pos = { lat: 34.7005, lng: 135.5012, acc: 10, at: Date.now() }; record('pickup', { kind: '手上げ' }); }); await p.waitForTimeout(3000);
    await p.evaluate(() => plFill()); await p.waitForTimeout(2500);
    const ar = await p.evaluate(() => S.events.filter(e => e.type === 'pickup' && e.ar).map(e => e.ar));
    ok(ar.length >= 1 && ar.every(a => a === '大阪市域'), '乗車地に営業区域の印が付く（大阪市北区 → 大阪市域：' + ar.join(',') + '）');
    await p.waitForTimeout(6000); const rr = await p.evaluate(async () => { const q = await S.db.collection('reports').get(); return q.docs.filter(d => d.id !== 'settings').flatMap(d => d.data().rides || []).filter(r => r.ar).length; });
    ok(rr >= 1, '日報の乗車にも、住所から営業区域の印が付く（' + rr + '件）');
    const tx = await p.evaluate(() => [arText('京都市伏見区', '大阪|大阪市'), arText('都島区', '大阪|大阪市'), arText('豊中市', '大阪|大阪市'), arText('兵庫県尼崎市', '大阪|大阪市')]);
    ok(tx[0] === '京都京都市' && tx[1] === '大阪市域' && tx[2] === '大阪市域' && tx[3] === '兵庫尼崎市', '日報の降車地の文字からも区域が分かる（' + tx.join(',') + '）');
    CROWDQ.length = 0; await p.evaluate(async () => { const d = document.createElement('div'); document.body.append(d); CR = {}; crowdSec(d, { lat: 34.705, lng: 135.50 }, '平日'); await new Promise(r => setTimeout(r, 2000)); });
    ok(CROWDQ.length >= 1 && CROWDQ.every(q => 'ar' in q), 'みんなのまとめを聞くとき、自分の営業区域を送る（その区域の乗車だけで数える）');
    // 日報の明細：列ごとに読むと1マスの読み落としで下が全部ずれる（12/13 パールさん「3乗務目からずーとずれてしまう」）→ 写真を行ごとに読ませ、合計欄と合えば使う
    // 送るのは明細の表だけ（見出し「乗車地・降車地」の少し上〜安全評価の手前）。表の上の氏名・車番・乗務員コードは写さない（12/13「安心材料は？」）
    const ai = await p.evaluate(async () => { const cv = document.createElement('canvas'); cv.width = 400; cv.height = 800; const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 400, 800); const bl = await new Promise(r => cv.toBlob(r, 'image/jpeg'));
      const LL = [{ text: '乗務員名 山田太郎', x: 10, y: 40, w: 200, h: 20 }, { text: '大阪 7号車', x: 10, y: 80, w: 120, h: 20 }, { text: '乗車地 降車地 料金', x: 10, y: 300, w: 300, h: 20 }, { text: '1 00:23 北区池田町 1,400', x: 10, y: 340, w: 300, h: 20 }, { text: '安全評価 90点', x: 10, y: 700, w: 200, h: 20 }];
      const mkO = (t, L) => { const o = { total: t, rides: [{ on: '00:23', off: '00:30', from: '城東区今福東1', to: '北区茶屋町', fare: 1400 }, { on: '00:39', off: '00:42', from: '北区池田町', to: '都島区中野町4', fare: 1600 }] }; Object.defineProperty(o, '_files', { value: [bl] }); Object.defineProperty(o, '_L', { value: L || LL }); return o; };
      const ims = await nipAiMasked(mkO(3000)); const bm = ims && await createImageBitmap(ims[0]);
      const a = mkO(3000), used = await nipAiRows(a); const z = mkO(5000), used2 = await nipAiRows(z);
      const nh = mkO(3000, LL.filter(l => !/乗車地/.test(l.text))), used3 = await nipAiRows(nh);
      return { used, from: a.rides.map(x => x.from).join(','), used2, from2: z.rides[0].from, used3, cut: bm ? bm.width + 'x' + bm.height : 'none' }; });
    ok(NIPAIQ.length === 2 && NIPAIQ[0].images && NIPAIQ[0].images.length === 1, '日報の写真を行ごとに読むために送る（' + NIPAIQ.length + '回）');
    ok(ai.cut === '400x446', '送るのは明細の表の所だけ（氏名・車番の欄は写さない：800px → ' + ai.cut + '）');
    ok(!ai.used3 && NIPAIQ.length === 2, '表の見出しが見つからない写真は送らない（今までの読み方のまま）');
    ok(ai.used && ai.from === '北区池田町,北区天神橋5', '行ごとに読んだ明細の合計が合計欄と合えば、それを使う（乗車地がずれない：' + ai.from + '）');
    ok(!ai.used2 && ai.from2 === '城東区今福東1', '合計欄と合わなければ使わない（今までの読み方のまま）');
    const tip = await p.evaluate(() => (document.getElementById('nipTips') || {}).textContent || '');
    ok(/真上から/.test(tip) && /読み取りは間違うことがあります/.test(tip), '日報の画面に撮り方と「読み取りは間違うことがあります」の注意書きがある');
    const pe = await p.evaluate(async () => { document.querySelector('#tabs [data-v="after"]').click(); await new Promise(r => setTimeout(r, 2500)); const o = { total: 1400, rides: [{ on: '00:23', off: '00:30', from: '城東区今福東1', to: '北区茶屋町', fare: 1400 }] }; nipConfirm(o, []); await new Promise(r => setTimeout(r, 1500));
      const row = [...document.querySelectorAll('#nipOut div')].find(d => /^1\. 00:23/.test(d.textContent) && d.style.cursor === 'pointer'); if (!row) return 'no row'; row.click(); await new Promise(r => setTimeout(r, 800));
      const t = document.querySelector('input[aria-label="1件目の乗車地"]'); if (!t) return 'no input'; t.value = '北区池田町'; t.dispatchEvent(new Event('input')); return o.rides[0].from + '|' + row.textContent; });
    if (process.env.SHOTS) { await p.evaluate(() => { ['setupOv', 'geoOv'].forEach(id => { const g = document.getElementById(id); if (g) g.style.display = 'none'; }); document.getElementById('nipTips').scrollIntoView({ block: 'start' }); }); await p.waitForTimeout(400); await p.screenshot({ path: process.env.SHOTS + '/nip-note-1.png' }); await p.evaluate(() => document.querySelector('input[aria-label="1件目の乗車地"]').scrollIntoView({ block: 'center' })); await p.waitForTimeout(400); await p.screenshot({ path: process.env.SHOTS + '/nip-note-2.png' }); }
    ok(/^北区池田町\|.*北区池田町→北区茶屋町/.test(pe), '行を押すと乗車地・降車地を直せる（' + pe + '）');
    ok(!errs.length, 'エラーなし' + (errs.length ? '：' + errs[0] : ''));
    await c.close(); }
  console.log('11) カレンダーの日から「その日の成績」（売上 税抜・目標達成・回数・単価・距離）と走行履歴（実車/空車の線・乗車の番号・再生）');
  { const c = await ctx(b, () => data()); const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.addInitScript(() => { localStorage.setItem('consent', JSON.stringify({ v: 4, at: 1 })); localStorage.setItem('taxiOk', JSON.stringify({ how: 'nippo', at: 1 })); });
    await p.goto('https://minnavi.net/driver/app/'); await p.waitForTimeout(4000);
    const k = await p.evaluate(async () => { const d = await dayData(); const ks = Object.keys(d).filter(k => d[k].some(x => x.rep && x.id === 'sh1')); return ks[0]; });
    await p.evaluate(k => { ['setupOv', 'geoOv'].forEach(id => { const g = document.getElementById(id); if (g) g.style.display = 'none'; }); V.calDay = k; V.calP = k; document.querySelector('#tabs [data-v="cal"]').click(); }, k); await p.waitForTimeout(2500);
    const hasBtn = await p.evaluate(() => { const b = [...document.querySelectorAll('#vCal button')].find(x => /その日の成績/.test(x.textContent)); if (b) b.click(); return !!b; });
    ok(hasBtn, 'カレンダーで選んだ日に「その日の成績・走行履歴」のボタンがある');
    await p.waitForTimeout(4000);
    const card = await p.evaluate(() => (document.getElementById('dayRepCard') || {}).innerText || '');
    ok(/営収（税込）/.test(card) && /¥5,000/.test(card) && /税抜 ¥4,545/.test(card) && /125%/.test(card), '営収は税込で大きく（¥5,000、税抜 ¥4,545 は小さく）、目標 4,000円に対して 125%（' + card.replace(/\s+/g, ' ').slice(0, 60) + '）');
    ok(/夜勤/.test(card) && /出庫 19:00/.test(card) && /入庫 02:00/.test(card) && /稼働 7時間00分/.test(card), '夜勤・出庫・入庫・稼働が出る');
    ok(/営業回数\s*2回/.test(card) && /平均単価\s*¥2,500/.test(card) && /最高単価\s*¥3,200/.test(card) && /時間売上\s*¥714/.test(card), '営業回数・平均単価・最高単価・時間売上（税込）が出る');
    // 12/25 パールさん「うちのカードも一画面にまとめて・SNSへそのまま共有」：画面の1枚＝共有する画像。1画面に収まる／金額を隠せる／成績カードの「今回の乗務」も同じ1枚
    const fit = await p.evaluate(() => { const c = document.querySelector('#dayRepCard canvas'), s = [...document.querySelectorAll('#dayRepOv button')].find(x => /画像で共有/.test(x.textContent)); if (!c || !s) return null; const q = s.getBoundingClientRect(); return { sb: Math.round(q.bottom), h: innerHeight, w: c.width, ch: c.height }; });
    ok(fit && fit.w === 1080 && fit.ch > 1000 && fit.sb <= fit.h, '成績は1枚の画像で出て、「画像で共有する」まで1画面に収まる（' + JSON.stringify(fit) + '）');
    await p.evaluate(() => [...document.querySelectorAll('#dayRepOv button')].find(x => /金額：/.test(x.textContent)).click());
    const hid = await p.evaluate(() => (document.getElementById('dayRepCard') || {}).innerText || '');
    ok(/隠しています/.test(hid) && !/¥5,000/.test(hid) && !/¥4,545/.test(hid) && /125%/.test(hid), '「金額：隠す」で金額が消え、達成率は残る（共有する画像も同じ）');
    await p.evaluate(() => [...document.querySelectorAll('#dayRepOv button')].find(x => /金額：/.test(x.textContent)).click());
    const cc = await p.evaluate(async () => { const ov = document.createElement('div'); document.body.append(ov); await cardOpen(); const o = document.getElementById('cardOv'); [...o.querySelectorAll('button')].find(x => /今回の乗務/.test(x.textContent)).click(); await new Promise(r => setTimeout(r, 800)); const c = o.querySelector('canvas'); const r = c.width + 'x' + c.height; o.remove(); return r; });
    ok(/^1080x(1[0-9]{3})$/.test(cc), '成績カードの「今回の乗務」も同じ1枚の形（' + cc + '）');
    // 試しのデータでは、重なる夜の乗務（shN）が sh1 にまとめられるので、乗車の数は記録から数える
    const nUp = await p.evaluate(async () => (await S.db.collection('events').where('shift', '==', 'sh1').get()).docs.filter(d => d.data().type === 'pickup' && d.data().lat != null).length);
    const rt = await p.evaluate(() => { const r = document.getElementById('dayRepRoute'); if (!r) return {}; return { t: r.innerText, red: r.querySelectorAll('path[stroke="#e5174b"]').length, grey: r.querySelectorAll('path[stroke="#6b7a86"]').length, nums: [...r.querySelectorAll('.leaflet-marker-icon')].map(x => x.textContent).join(','), sp: [...r.querySelectorAll('button')].map(x => x.textContent).join('|') }; });
    ok(await p.evaluate(() => getComputedStyle(document.getElementById('fbFloat')).visibility === 'hidden'), '成績の画面の間は 💬 を隠す（走行履歴に重ならない）');
    ok(/全体/.test(rt.sp), '最初はよく走った所に寄せて、「全体」で全部を見られる');
    ok(/走行/.test(rt.sp) && /乗車地点/.test(rt.sp) && /¼倍\|½倍\|1倍\|2倍/.test(rt.sp), '走行／乗車地点の切り替えと、再生の速さ ¼・½・1・2倍がある');
    ok(/実車率/.test(rt.t) && /営収/.test(rt.t), '実車・実車率・営収が出る');
    if (process.env.LEAFLET) { ok(rt.red >= 1 && rt.grey >= 1, '地図に実車（赤）と空車（灰）の線（赤' + rt.red + '・灰' + rt.grey + '）'); ok(nUp >= 2 && rt.nums === Array.from({ length: nUp }, (_, i) => i + 1).join(','), '乗車した所に何回目かの番号（' + rt.nums + '）');
      const pct = await p.evaluate(() => { const r = [...document.querySelectorAll('#dayRepRoute div')].find(d => d.firstChild && d.firstChild.textContent === '実車率'); return r ? r.lastChild.textContent : ''; });
      ok(/^\d+%$/.test(pct) && Number(pct.replace('%', '')) > 0, '実車率が0%でない（乗車中の道を数える：' + pct + '）');
      await p.evaluate(() => { const s = document.querySelector('#dayRepRoute input[type=range]'); s.value = 0; s.dispatchEvent(new Event('input')); }); await p.waitForTimeout(300);
      const n0 = await p.evaluate(() => document.querySelectorAll('#dayRepRoute .leaflet-marker-icon').length); ok(n0 === 0, '再生の位置を最初に戻すと、まだ乗せていない番号は出ない（' + n0 + '）'); }
    if (process.env.SHOTS) { await p.evaluate(() => { const s = document.querySelector('#dayRepRoute input[type=range]'); if (s) { s.value = s.max; s.dispatchEvent(new Event('input')); } document.getElementById('dayRepOv').scrollTop = 0; }); await p.waitForTimeout(2500); await p.screenshot({ path: process.env.SHOTS + '/dayrep-1.png' });
      await p.evaluate(() => document.getElementById('dayRepRoute').scrollIntoView({ block: 'start' })); await p.waitForTimeout(2500); await p.screenshot({ path: process.env.SHOTS + '/dayrep-2.png' });
      await p.evaluate(() => [...document.querySelectorAll('#vCal button')].find(x => /その日の成績/.test(x.textContent)).scrollIntoView({ block: 'center' })); }
    const dl = p.waitForEvent('download', { timeout: 5000 }).catch(() => null); await p.evaluate(() => [...document.querySelectorAll('#dayRepOv button')].find(x => /画像で共有/.test(x.textContent)).click()); const f = await dl;
    if (f && process.env.SHOTS) await f.saveAs(process.env.SHOTS + '/dayrep-share.png');
    ok(!!f, '「画像で共有する」で成績の画像ができる（共有できない環境では保存）');
    await p.evaluate(() => [...document.querySelectorAll('#dayRepOv button')].find(x => x.getAttribute('aria-label') === '閉じる').click()); await p.waitForTimeout(300);
    ok(!(await p.evaluate(() => !!document.getElementById('dayRepOv'))), '✕ で閉じる');
    ok(await p.evaluate(() => getComputedStyle(document.getElementById('fbFloat')).visibility !== 'hidden'), '閉じると 💬 が戻る');
    ok(!errs.length, 'エラーなし' + (errs.length ? '：' + errs[0] : ''));
    await c.close(); }

  // 12) 画面の整理（タブは3つ・見た様子は1つのボタン・入庫したら成績→日報）
  console.log('12) タブは「乗務・記録・その他」の3つ、見た様子の報告は1つにまとめ、入庫したら成績と「日報を撮る」');
  { const c = await ctx(b, () => data()); const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.addInitScript(() => { localStorage.setItem('consent', JSON.stringify({ v: 4, at: 1 })); localStorage.setItem('taxiOk', JSON.stringify({ how: 'nippo', at: 1 })); localStorage.setItem('lastCar', 'JPN TAXI'); });
    await p.goto('https://minnavi.net/driver/app/'); await p.waitForTimeout(4000);
    await p.evaluate(() => { ['setupOv', 'geoOv'].forEach(id => { const g = document.getElementById(id); if (g) g.style.display = 'none'; }); });
    const tabs = await p.evaluate(() => [...document.querySelectorAll('#tabs button')].filter(x => x.offsetParent !== null).map(x => x.textContent.replace(' ●', '')).join(','));
    ok(tabs === '乗務,記録,その他', '見えるタブは「乗務・記録・その他」の3つ（' + tabs + '）');
    await p.evaluate(() => document.querySelector('#tabs [data-v="cal"]').click()); await p.waitForTimeout(1500);
    const cal = await p.evaluate(() => document.getElementById('vCal').innerText);
    ok(/日報を撮る・読み込む/.test(cal) && /月度/.test(cal) && /歩合の見込み|営収（税込）/.test(cal), '記録タブに「日報を撮る」とカレンダーと月度の成績');
    await p.evaluate(() => document.querySelector('#tabs [data-v="ana"]').click()); await p.waitForTimeout(1500);
    const ana = await p.evaluate(() => document.getElementById('vAna').innerText);
    ok(/設定を変える/.test(ana) && /通った乗り場の台数を聞く/.test(ana) && /降車で金額を聞く/.test(ana) && /紹介のQR/.test(ana), 'その他タブに設定・知らせ・「降車で金額を聞く」・紹介');
    const home = await p.evaluate(() => { document.querySelector('#tabs [data-v="duty"]').click(); return new Promise(r => setTimeout(() => r(document.getElementById('vHome').innerText), 1500)); });
    ok(!/設定を変える/.test(home) && /今から出庫する/.test(home), '乗務タブ（出庫前）は出庫・日報・答えだけ（設定はない）');
    await p.evaluate(() => record('shift_start')); await p.waitForTimeout(1500); await p.evaluate(() => document.querySelector('#tabs [data-v="duty"]').click()); await p.waitForTimeout(800);
    ok(await p.evaluate(() => document.body.dataset.v === 'rec' && document.querySelector('#tabs [data-v="duty"]').classList.contains('on')), '乗務中は「乗務」タブで乗務の画面が開く');
    const sm = await p.evaluate(() => [...document.querySelectorAll('#main button')].map(x => x.textContent).join('|'));
    ok(/見た様子を報告/.test(sm) && !/人通り/.test(sm) && !/^GO$|\|GO\|/.test(sm), '見た様子は1つのボタン（人通りや配車アプリのボタンは並ばない）');
    await p.evaluate(() => [...document.querySelectorAll('#main button')].find(x => /見た様子を報告/.test(x.textContent)).click()); await p.waitForTimeout(400);
    await p.evaluate(() => [...document.querySelectorAll('#main button')].find(x => /人通り 多い/.test(x.textContent)).click()); await p.waitForTimeout(1200);
    ok(await p.evaluate(() => !S.sheet && S.events.some(e => e.type === 'people_many')), '報告を押すと記録して閉じる');
    await p.evaluate(() => [...document.querySelectorAll('#main button')].find(x => /見た様子を報告/.test(x.textContent)).click()); await p.waitForTimeout(400);
    await p.evaluate(() => [...document.querySelectorAll('#main button')].find(x => x.textContent === 'DiDi').click()); await p.waitForTimeout(1200);
    ok(await p.evaluate(() => !S.sheet && S.events.some(e => e.type === 'ring' && e.app === 'DiDi')), '配車アプリが鳴った（取らなかった）も報告の中から押せて閉じる');
    await p.evaluate(() => record('pickup', { kind: '手上げ' })); await p.waitForTimeout(1200);
    await p.evaluate(() => [...document.querySelectorAll('#main button')].find(x => x.textContent === '降車').click()); await p.waitForTimeout(1200);
    const dr = await p.evaluate(() => { const e = S.events[S.events.length - 1]; return { t: e.type, amt: e.amount, sheet: S.sheet, opt: [...document.querySelectorAll('#main button')].some(x => /金額も入れる（任意）/.test(x.textContent)) }; });
    ok(dr.t === 'dropoff' && !dr.amt && !dr.sheet && dr.opt, '降車は1回押すだけで記録（金額は聞かない）。入れたい人には小さく「金額も入れる（任意）」');
    await p.evaluate(() => { localStorage.setItem('dropAsk', '1'); return record('pickup', { kind: '手上げ' }); }); await p.waitForTimeout(1200);
    await p.evaluate(() => [...document.querySelectorAll('#main button')].find(x => x.textContent === '降車').click()); await p.waitForTimeout(600);
    ok(await p.evaluate(() => S.sheet === 'dropoff'), '「降車で金額を聞く」をオンにした人には、降車で金額の画面が出る');
    await p.evaluate(() => { localStorage.setItem('dropAsk', '0'); S.sheet = null; return record('dropoff', { amount: null }); }); await p.waitForTimeout(1200);
    // 付け待ちは列ではない：「何台目」「1台進んだ」は出さず、近くでほかの車が乗せた数を数える（まとめて足せる）
    const fw = await p.evaluate(async () => { await record('wait_start'); await new Promise(r => setTimeout(r, 1000)); const t0 = [...document.querySelectorAll('#main button')].map(x => x.textContent).join('|');
      [...document.querySelectorAll('#main button')].find(x => /近くで1台乗せた/.test(x.textContent)).click(); await new Promise(r => setTimeout(r, 1000));
      [...document.querySelectorAll('#main button')].find(x => x.textContent === '+3台').click(); await new Promise(r => setTimeout(r, 1000));
      const t1 = document.getElementById('main').innerText; await record('wait_end', { why: '乗せずに' }); await new Promise(r => setTimeout(r, 800)); return { t0, t1 }; });
    ok(!/1台進んだ|\|11\+\|/.test(fw.t0) && /近くで1台乗せた/.test(fw.t0), '付け待ちでは「何台目」「1台進んだ」を出さず「近くで1台乗せた」');
    ok(/近くで 4台が乗せた/.test(fw.t1), '近くで乗せた数は1台ずつでも、さっきからの分をまとめても足せる（' + (fw.t1.match(/付けてから[^\n]*/) || [''])[0] + '）');
    // 日報から足す乗車の位置は走った跡の「止まっていた所」から（点は秒、日報の時刻はミリ秒。前は単位違いで入っていなかった）
    const sn = await p.evaluate(() => { const t0 = 1765700000; const pts = [[t0, 34.70, 135.50], [t0 + 20, 34.701, 135.50], [t0 + 40, 34.7020, 135.50], [t0 + 100, 34.70201, 135.50001], [t0 + 120, 34.705, 135.50], [t0 + 140, 34.709, 135.50]];
      const q = trkStopNear(pts, (t0 + 60) * 1000), far = trkStopNear(pts, (t0 + 4000) * 1000);
      localStorage.setItem('stopCand', JSON.stringify({ shift: 'zz', l: [[t0 + 40, 60, 34.702, 135.5, 0], [t0 + 900, 40, 34.71, 135.5, 1]] }));
      return { lat: q && q[1], far, hr: stopHits('zz', [[(t0 + 30) * 1000, (t0 + 950) * 1000], [(t0 + 3000) * 1000, (t0 + 3600) * 1000]]) }; });
    ok(sn.lat === 34.702 && sn.far === null, '日報の時刻の前後で止まっていた所を位置にする（遠い時刻は使わない）');
    ok(/乗車 1\/2・降車 1\/2/.test(sn.hr || ''), '自動の候補が日報と重なった数を出す（' + sn.hr + '）');
    // 押さずに乗せた日：日報を入れると、乗り場を自動で離れた所＝乗り場からの乗車（位置・待ち時間つき）、流しは走った跡の止まった所
    const e2 = await p.evaluate(async () => { const d = new Date(); d.setDate(d.getDate() - 2); d.setHours(1, 0, 0, 0); const T = d.getTime(), id = 'shAuto', db = S.db, ds = ymd(d), sec = x => Math.round(x / 1000);
      await db.collection('shifts').doc(id).set({ start: T, end: T + 3 * 3600000, car: 'JPN TAXI' });
      const E = (type, at, x) => db.collection('events').add({ ind: 'taxi', shift: id, type, at, ...(x || {}) });
      await E('shift_start', T, { lat: 34.70, lng: 135.50 }); await E('stand_start', T + 10 * 60000, { lat: 34.7055, lng: 135.4964 }); await E('stand_end', T + 30 * 60000, { src: 'auto', lat: 34.709, lng: 135.4964 }); await E('shift_end', T + 3 * 3600000);
      const s0 = sec(T + 90 * 60000); await db.collection('tracks').doc(id + '-1').set({ shift: id, from: sec(T), to: sec(T + 3 * 3600000), pts: [[sec(T), 34.70, 135.50], [sec(T + 30 * 60000), 34.709, 135.4964], [s0 - 60, 34.68, 135.51], [s0, 34.6811, 135.5111], [s0 + 50, 34.68111, 135.51112], [s0 + 70, 34.69, 135.52], [sec(T + 110 * 60000), 34.66, 135.53], [sec(T + 110 * 60000) + 45, 34.66001, 135.53], [sec(T + 112 * 60000), 34.67, 135.54]] });
      await db.collection('reports').doc(id).set({ date: ds, shift: id, start: '01:00', end: '04:00', total: 3000, count: 2, rides: [{ on: '01:31', off: '01:40', from: '北区梅田', to: '中央区本町', fare: 1500 }, { on: '02:30', off: '02:50', from: '中央区本町', to: '天王寺区', fare: 1500 }], rests: [] });
      document.querySelector('#tabs [data-v="after"]').click(); await new Promise(r => setTimeout(r, 2000)); N.pick = id; await nipShowSaved(id); await new Promise(r => setTimeout(r, 3000));
      const ev = (await db.collection('events').where('shift', '==', id).get()).docs.map(x => x.data()).filter(x => x.type === 'pickup').sort((a, b) => a.at - b.at);
      return ev.map(x => [x.kind, x.lat, x.waitFrom ? 1 : 0].join(',')).join('|'); });
    ok(e2 === '乗り場,34.7055,1|,34.6811,0', '押さずに乗せた日：日報の乗車に、乗り場から（並んだ位置・待ち時間）と、流し（走った跡の止まった所）の位置が付く（' + e2 + '）');
    await p.evaluate(() => record('shift_end')); await p.waitForTimeout(2500);
    const end = await p.evaluate(() => (document.getElementById('dayRepOv') || {}).innerText || '');
    ok(/おつかれさまでした/.test(end) && /この乗務の日報を撮る/.test(end), '入庫したら、その日の成績と「この乗務の日報を撮る」が開く');
    ok(!errs.length, 'エラーなし' + (errs.length ? '：' + errs[0] : ''));
    await c.close(); }
  // 13) カレンダーの日から、その日の記録を消す（12/14 パールさん「カレンダーの日付からその日を削除できる機能も欲しい」）
  console.log('13) カレンダーで選んだ日の記録を、中身を見て選んで消せる。10分は元に戻せる。乗務中の記録は出ない');
  { const c = await ctx(b, () => data()); const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.addInitScript(() => { localStorage.setItem('consent', JSON.stringify({ v: 4, at: 1 })); localStorage.setItem('taxiOk', JSON.stringify({ how: 'nippo', at: 1 })); localStorage.setItem('lastCar', 'JPN TAXI'); });
    await p.goto('https://minnavi.net/driver/app/'); await p.waitForTimeout(4000);
    const k = await p.evaluate(async () => { const d = await dayData(); return Object.keys(d).find(k => d[k].some(x => x.rep && x.id === 'sh1')); });
    const cnt = () => p.evaluate(async () => { const n = async (c, q) => (await (q || S.db.collection(c)).get()).docs.length; return { rep: (await S.db.collection('reports').doc('sh1').get()).exists, sh: (await S.db.collection('shifts').doc('sh1').get()).exists, ev: await n('events', S.db.collection('events').where('shift', '==', 'sh1')), tr: await n('tracks', S.db.collection('tracks').where('shift', '==', 'sh1')), sh2: (await S.db.collection('shifts').doc('sh2').get()).exists }; });
    await p.evaluate(async k => { await S.db.collection('extras').add({ date: k, kind: 'campaign', app: 'GO', amount: 500, at: Date.now() }); V.dataAt = 0; ['setupOv', 'geoOv'].forEach(id => { const g = document.getElementById(id); if (g) g.style.display = 'none'; }); V.calDay = k; V.calP = k; document.querySelector('#tabs [data-v="cal"]').click(); }, k); await p.waitForTimeout(2500);
    const before = await cnt();
    const has = await p.evaluate(() => { const b = [...document.querySelectorAll('#vCal button')].find(x => /この日の記録を消す/.test(x.textContent)); if (b) b.scrollIntoView({ block: 'center' }); return !!b; });
    ok(has, '選んだ日のカードに「この日の記録を消す」がある');
    ok(!(await p.evaluate(() => [...document.querySelectorAll('#vCal button')].some(x => /丸ごと消す/.test(x.textContent)))), '乗務ごとの「丸ごと消す」は、この1つにまとめた（ボタンが散らからない）');
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/daydel-1.png' });
    await p.evaluate(() => [...document.querySelectorAll('#vCal button')].find(x => /この日の記録を消す/.test(x.textContent)).click()); await p.waitForTimeout(500);
    const sheet = await p.evaluate(() => { const o = document.getElementById('dayDelOv'); return o ? o.innerText : ''; });
    ok(/の記録を消す/.test(sheet) && /日報/.test(sheet) && /営収 5,000円・乗車 2回/.test(sheet) && /キャンセル代等［GO］/.test(sheet) && /選んだ 2件を消す/.test(sheet), '押すと、消すものの中身（日報の営収・回数、キャンセル代）が全部選ばれた状態で出る（押しただけでは消えない）');
    ok((await cnt()).rep, '画面を開いただけでは消えない');
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/daydel-2.png' });
    // キャンセル代は外して、日報だけ消す
    await p.evaluate(() => [...document.querySelectorAll('#dayDelOv button')].find(x => /キャンセル代等/.test(x.textContent)).click()); await p.waitForTimeout(200);
    ok(/選んだ 1件を消す/.test(await p.evaluate(() => document.getElementById('dayDelOv').innerText)), '押すと外れて、消す数が変わる');
    await p.evaluate(() => [...document.querySelectorAll('#dayDelOv button')].find(x => /件を消す/.test(x.textContent)).click()); await p.waitForTimeout(1500);
    const after = await cnt();
    ok(before.rep && before.sh && before.ev > 0 && before.tr > 0 && !after.rep && !after.sh && after.ev === 0 && after.tr === 0 && after.sh2, '日報と、同じ乗務の押した記録・走った跡が消え、ほかの日は残る（前 ' + JSON.stringify(before) + '）');
    const cal = await p.evaluate(() => document.getElementById('vCal').innerText);
    ok(/元に戻す（1件）/.test(cal) && /キャンセル代等/.test(cal) && !/営収\s*5,000円/.test(cal.split('この日の記録')[0].slice(-400)), '消したあと、カレンダーの上に「元に戻す」。外したキャンセル代は残る');
    ok(await p.evaluate(() => !document.getElementById('dayDelOv')), '消したら画面が閉じる');
    if (process.env.SHOTS) { await p.evaluate(() => document.getElementById('vCal').scrollIntoView({ block: 'start' })); await p.screenshot({ path: process.env.SHOTS + '/daydel-3.png' }); }
    // 開き直しても（アプリを閉じても）10分は戻せる
    await p.reload(); await p.waitForTimeout(4000);
    await p.evaluate(k => { ['setupOv', 'geoOv'].forEach(id => { const g = document.getElementById(id); if (g) g.style.display = 'none'; }); V.calDay = k; V.calP = k; document.querySelector('#tabs [data-v="cal"]').click(); }, k); await p.waitForTimeout(2500);
    const ub = await p.evaluate(() => { const b = [...document.querySelectorAll('#vCal button')].find(x => /元に戻す/.test(x.textContent)); if (b) b.click(); return !!b; }); await p.waitForTimeout(2000);
    const back = await cnt();
    ok(ub && back.rep && back.sh && back.ev === before.ev && back.tr === before.tr, '開き直しても「元に戻す」が出て、押すと同じ中身で戻る（' + JSON.stringify(back) + '）');
    ok(await p.evaluate(async k => { V.dataAt = 0; const d = await dayData(); return (d[k] || []).some(x => x.rep && x.id === 'sh1'); }, k), '戻した日報がカレンダーにまた出る');
    ok(!(await p.evaluate(() => [...document.querySelectorAll('#vCal button')].some(x => /元に戻す/.test(x.textContent)))), '戻したら「元に戻す」は消える');
    // 入れたばかりの人（乗務が3つ未満）には、ホームに「試しの記録はあとで消せる」。たまった人には出さない
    ok(!(await p.evaluate(() => { document.querySelector('#tabs [data-v="duty"]').click(); return new Promise(r => setTimeout(() => r(!!document.getElementById('tryNote')), 1500)); })), '記録がたまった人のホームには「試しに押して大丈夫」は出ない');
    const tn = await p.evaluate(async () => { const keep = V.data; V.data = {}; V.dataAt = Date.now(); await homeRender(); const t = (document.getElementById('tryNote') || {}).innerText || ''; V.data = keep; V.dataAt = 0; return t; });
    ok(/はじめての方へ/.test(tn) && /前の日報をまとめて読み込む/.test(tn) && /試し.*大丈夫/.test(tn) && /この日の記録を消す/.test(tn), '入れたばかりの人のホームには「前の日報をまとめて読み込む」と「試しの記録はカレンダーで消せる」（' + tn.slice(0, 30) + '）');
    if (process.env.SHOTS) { await p.evaluate(async () => { const keep = V.data; V.data = {}; V.dataAt = Date.now(); await homeRender(); document.getElementById('tryNote').scrollIntoView({ block: 'center' }); setTimeout(() => { V.data = keep; V.dataAt = 0; }, 3000); }); await p.waitForTimeout(500); await p.screenshot({ path: process.env.SHOTS + '/daydel-4.png' }); }
    // 前の日報をまとめて読み込む：何日分選んでも、日付ごとの日報に分かれる（2ページ目＝日付のない写真は前の続き）
    const bulk = await p.evaluate(async () => { const keep = { r: window.OCR.read, np: window.nippoParse, ai: window.nipAiRows, nc: window.nipConfirm, ask: window.nipAskLayout };
      const D = ['2026-11-01', '', '2026-11-02', '2026-11-03', '2026-11-03'], fs = D.map((d, i) => new File(['x'], 'p' + i + '.jpg', { type: 'image/jpeg' }));
      let k = 0, got = null; window.OCR.read = async () => ({ text: 'd:' + D[k++], lines: [] });
      window.nippoParse = rs => { const d = (rs[0].text || '').slice(2); return { date: d || null, total: 1000 * rs.length, rides: [], pages: rs.length }; };
      window.nipAiRows = async () => {}; window.nipAskLayout = async () => {}; window.nipConfirm = (o, rest) => { got = [o].concat(rest).map(x => x.date + 'x' + x.pages).join(','); };
      try { await nipOcr(fs); } finally { Object.assign(window.OCR, { read: keep.r }); window.nippoParse = keep.np; window.nipAiRows = keep.ai; window.nipConfirm = keep.nc; window.nipAskLayout = keep.ask; N.busy = false; }
      return got; });
    ok(bulk === '2026-11-01x2,2026-11-02x1,2026-11-03x2', '前の日報を5枚まとめて選ぶと、3日分の日報に分かれる（日付のない2ページ目は前の日の続き：' + bulk + '）');
    // 乗務した日は、出番に入れていなくてもカレンダーで青い枠（12/14 パールさん「12-9がカレンダーだと青枠がない」）
    ok(await p.evaluate(async k => { G.set = Object.assign({}, G.set || {}, { workDays: [] }); V.calDay = k; V.calP = k; document.querySelector('#tabs [data-v="cal"]').click(); await new Promise(r => setTimeout(r, 1500)); const b = document.querySelector('#vCal .calg button[data-k="' + k + '"]'); return !!b && b.classList.contains('plan') && b.classList.contains('done'); }, k), '乗務した日は、出番に入れていなくても青い枠');
    // 月度の成績に総勤務時間（12/14 パールさん「総勤務時間が欲しいね」）
    const tw = await p.evaluate(() => { const t = document.getElementById('vCal').innerText; const m = /総勤務時間（拘束時間）\s*(\d+)時間(\d\d)分\s*1乗務の平均\s*(\d+)時間(\d\d)分/.exec(t); return m ? m.slice(1).join(',') : t.slice(t.indexOf('営収/h'), t.indexOf('営収/h') + 80); });
    ok(/^\d+,\d\d,\d+,\d\d$/.test(tw), '月度の成績に「総勤務時間」と1乗務の平均が出る（' + tw + '）');
    // 営収と手取りの切り替え（12/14 パールさん）
    if (process.env.SHOTS) await p.exposeFunction('__shot', async () => { await p.evaluate(() => document.getElementById('vCal').scrollIntoView({ block: 'start' })); await p.screenshot({ path: process.env.SHOTS + '/take-1.png' }); await p.evaluate(() => [...document.querySelectorAll('#vCal .card h3')].find(h => /月度/.test(h.textContent)).scrollIntoView({ block: 'start' })); await p.screenshot({ path: process.env.SHOTS + '/take-2.png' }); });
    const sw = await p.evaluate(async () => { const t0 = document.getElementById('vCal').innerText; [...document.querySelectorAll('#vCal button')].find(x => x.textContent === '手取り').click(); await new Promise(r => setTimeout(r, 1200));
      if (window.__shot) await window.__shot(); const t1 = document.getElementById('vCal').innerText; const r = { a: /営収 [\d,]+円・/.test(t0), b: /手取り [\d,]+円・/.test(t1) && /歩合 60%/.test(t1) && /数字＝その日の手取り/.test(t1), cell: (document.querySelector('#vCal .calg button.done small') || {}).textContent };
      [...document.querySelectorAll('#vCal button')].find(x => x.textContent === '営収').click(); await new Promise(r2 => setTimeout(r2, 800)); r.back = /営収 [\d,]+円・/.test(document.getElementById('vCal').innerText); return r; });
    ok(sw.a && sw.b && sw.back, 'カレンダーの上で「営収／手取り」を切り替えられる（手取り＝税抜×歩合、日の数字も手取り：' + sw.cell + '）');
    // 乗務中の記録は消す一覧に出ない
    await p.evaluate(() => record('shift_start')); await p.waitForTimeout(1500);
    const live = await p.evaluate(async () => { V.dataAt = 0; const d = await dayData(), t = ymd(new Date()); return dayDelItems(t, d).length + '/' + (d[t] || []).filter(x => x.live).length; });
    ok(/^0\/1$/.test(live), '乗務中の記録は消す一覧に出ない（' + live + '）');
    ok(!errs.length, 'エラーなし' + (errs.length ? '：' + errs[0] : ''));
    await c.close(); }
  await b.close();
  console.log(fails.length ? '\n✗ ' + fails.length + '件 だめ' : '\n✓ 全部よし'); process.exit(fails.length ? 1 : 0); })();
