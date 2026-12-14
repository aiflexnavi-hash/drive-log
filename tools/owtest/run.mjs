// 一方通行の逆走よけの実地テスト（みんなび /api/guide と同じ owRoute を、本物の OSM の道＋警察の一方通行で）
import { owRoute, owWrong, owSegs, owCells } from './owroute.js';
const SRC = 'https://raw.githubusercontent.com/aiflexnavi-hash/drive-log/main/oneway/';
const cache = new Map();
const cell = async (k) => { if (!cache.has(k)) cache.set(k, fetch(SRC + k + '.json').then((r) => (r.ok ? r.json() : null)).catch(() => null)); return cache.get(k); };
function decode(s) { let i = 0, la = 0, ln = 0; const out = []; while (i < s.length) { for (const w of [0, 1]) { let r = 0, sh = 0, b; do { b = s.charCodeAt(i++) - 63; r |= (b & 31) << sh; sh += 5; } while (b >= 32); const d = r & 1 ? ~(r >> 1) : r >> 1; if (w) ln += d; else la += d; } out.push([la / 1e6, ln / 1e6]); } return out; }
async function vh(q) { const r = await fetch('http://127.0.0.1:8002/route', { method: 'POST', body: JSON.stringify(q) }); return { ok: r.ok, body: await r.json() }; }
const req = (o, d, ex, hd) => { const a = { lat: o[0], lon: o[1], type: 'break' }; if (Number.isFinite(hd)) { a.heading = hd; a.heading_tolerance = 60; }
  const q = { locations: [a, { lat: d[0], lon: d[1], type: 'break' }], costing: 'auto', costing_options: { auto: { use_tolls: 1 } }, units: 'kilometers', alternates: 2 };
  if (ex.length) q.exclude_locations = ex.map((p) => ({ lat: p.lat, lon: p.lng })); return q; };
const legsOf = (b) => [b.trip].concat((b.alternates || []).map((a) => a.trip)).map((t) => t.legs.map((l) => ({ shape: l.shape, km: t.summary.length, sec: t.summary.time })));
const C = [
  ['加島→今福', [34.7224, 135.4605], [34.7052, 135.5583]], ['加島→西九条', [34.7224, 135.4605], [34.6827, 135.4659]],
  ['十三→梅田', [34.7203, 135.4834], [34.7025, 135.4959]], ['西九条→難波', [34.6827, 135.4659], [34.6662, 135.5013]],
  ['天満→鶴橋', [34.7046, 135.5123], [34.6655, 135.5302]], ['心斎橋→本町', [34.6748, 135.5012], [34.6826, 135.4994]],
  ['京橋→新大阪', [34.6966, 135.534], [34.7334, 135.5002]], ['福島→天王寺', [34.6966, 135.4867], [34.6466, 135.5133]],
  ['難波→梅田', [34.6662, 135.5013], [34.7025, 135.4959]], ['八尾→大阪駅', [34.6265, 135.6008], [34.7025, 135.4959]]
];
const shape = (L) => L.flatMap((x) => decode(x.shape || ''));
const wrongN = async (L) => { const p = shape(L); return owWrong(p, owSegs(await Promise.all(owCells([p]).map(cell)))).length; };
let tot = { base: 0, left: 0, altsBad: 0 };
for (const [name, o, d] of C) {
  const run = async (ex) => { const r = await vh(req(o, d, ex)); if (ex.length) console.log('   引き直し（外す点', ex.length, '）', r.ok ? 'OK ' + r.body.trip.summary.length.toFixed(2) + 'km 逆走 ' + (await wrongN(legsOf(r.body)[0])) : 'NG ' + JSON.stringify(r.body)); if (!r.ok) return { bad: r.body }; const all = legsOf(r.body); return { legs: all[0], alts: all.slice(1) }; };
  const base = await run([]);
  if (base.bad) { console.log(name, 'NO ROUTE', JSON.stringify(base.bad)); continue; }
  const b0 = await wrongN(base.legs), altsW = []; for (const a of base.alts) altsW.push(await wrongN(a));
  const fx = await owRoute({ run, shape, cells: (ks) => Promise.all(ks.map(cell)), ends: [{ lat: o[0], lng: o[1] }, { lat: d[0], lng: d[1] }] });
  const L = fx.res.legs[0];
  tot.base += b0; tot.left += fx.owLeft; tot.altsBad += altsW.filter((x) => x).length;
  console.log(`${name}: 逆走 ${b0}か所 → 直したあと ${fx.owLeft}か所（外した点 ${fx.exclude.length}）。距離 ${base.legs[0].km.toFixed(2)}→${L.km.toFixed(2)}km 時間 ${Math.round(base.legs[0].sec / 60)}→${Math.round(L.sec / 60)}分。候補 ${base.alts.length}本（逆走あり ${altsW.join(',') || '-'}）→ 残り ${fx.res.alts.length}本`);
  if (b0) { const p = shape(base.legs); console.log('   逆走の点', JSON.stringify(owWrong(p, owSegs(await Promise.all(owCells([p]).map(cell)))).slice(0, 6).map((x) => [+x.lat.toFixed(5), +x.lng.toFixed(5)]))); }
}
console.log('合計', JSON.stringify(tot));
// 車の頭の向き：加島で東向き・西向きに止まっているとき、最初の 150m がどっちへ向かうか
for (const hd of [undefined, 90, 270, 0, 180]) {
  const r = await vh(req([34.7224, 135.4605], [34.7052, 135.5583], [], hd)); if (!r.ok) { console.log('向き', hd, 'NO ROUTE', JSON.stringify(r.body)); continue; }
  const p = decode(r.body.trip.legs[0].shape); let k = 1, dd = 0; while (k < p.length - 1 && dd < 60) { dd += Math.hypot((p[k][0] - p[k - 1][0]) * 111320, (p[k][1] - p[k - 1][1]) * 91000); k++; }
  const br = (Math.atan2((p[k][1] - p[0][1]) * Math.cos(p[0][0] * Math.PI / 180), p[k][0] - p[0][0]) * 180 / Math.PI + 360) % 360;
  console.log(`向き ${hd ?? 'なし'}: 最初に進む向き ${Math.round(br)}度、${r.body.trip.summary.length.toFixed(2)}km ${Math.round(r.body.trip.summary.time / 60)}分`);
}
