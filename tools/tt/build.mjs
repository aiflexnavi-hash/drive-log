// 駅の着の時刻表を、JR西日本の公式の区間時刻表（timetable.jr-odekake.net/line-timetable）から作る。GitHub Actions で動かす。
// 路線は line-timetable のリンクをたどって全部（.github/tt-lines.json の seeds から）。平日＝次の水曜・土休日＝次の日曜。
// 同じ路線の上り・下りはまとめて「その駅に電車が着く時刻」にする（降りてくる方は両方向）。時刻はその駅を出る時刻（無ければ着）、0時台は24時台。
// 駅の位置は HeartRails Express の駅データ（同じ名前の駅が複数あるときは、同じ路線のほかの駅に近いほう）。
// 出力：tt/g/<緯度×2>_<経度×2>.json（約0.5度の区画ごと。アプリは今いる区画とまわりだけ読む）と tt/g/index.json
import fs from 'fs';
import { parseLine } from './parse.mjs';
const cfg = JSON.parse(fs.readFileSync('.github/tt-lines.json', 'utf8'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ymd = (d) => d.toISOString().slice(0, 10).replace(/-/g, '');
const nextDow = (w) => { const d = new Date(Date.now() + 9 * 3600000); d.setUTCDate(d.getUTCDate() + ((w - d.getUTCDay() + 7) % 7 || 7)); return ymd(d); };
const WD = nextDow(3), WE = nextDow(0), DAY = WD.replace(/(\d{4})(\d\d)(\d\d)/, '$1-$2-$3');
const UA = { 'user-agent': 'Mozilla/5.0 (compatible; minnavi-timetable/1.0; +https://minnavi.net/)' };
const norm = (s) => String(s).normalize('NFKC').replace(/駅$/, '').replace(/\s+/g, '').trim();
const strip = (s) => s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
async function get(u) { for (let k = 0; k < 3; k++) { try { const r = await fetch(u, { headers: UA }); if (r.ok) { await sleep(1200); return r.text(); } } catch (e) {} await sleep(5000); } throw new Error('fetch ' + u); }
const log = (s) => console.log(s);
// 1) 路線を洗い出す
const seen = new Set(), q = [...(cfg.seeds || [2298])], pages = [];
while (q.length && seen.size < (cfg.max || 800)) {
  const id = q.shift(); if (seen.has(id)) continue; seen.add(id);
  let h; try { h = await get('https://timetable.jr-odekake.net/line-timetable/' + id + '?date=' + WD); } catch (e) { log('skip line ' + id); continue; }
  const name = strip((h.match(/class="select-route-name"[^>]*>([\s\S]*?)<\/p>/) || [])[1] || '');
  pages.push({ id, name, wd: parseLine(h) });
  for (const m of h.matchAll(/line-timetable\/(\d+)/g)) { const n = +m[1]; if (!seen.has(n)) q.push(n); }
}
log('lines ' + pages.length);
for (const p of pages) { try { p.we = parseLine(await get('https://timetable.jr-odekake.net/line-timetable/' + p.id + '?date=' + WE)); } catch (e) { p.we = []; log('no we ' + p.id); } }
// 2) 路線（上り下りまとめ）× 駅 で時刻を合わせる
const lineKey = (n) => n.replace(/\s*[上下]り\s*$/, '').replace(/\([^)]*\)$/, '').replace(/（[^）]*）$/, '').trim() || n;
const toMin = (tt) => tt ? tt.split('|').flatMap((g) => { const [hh, ms] = g.split(':'); return ms.split(',').map((m) => +hh * 60 + +m); }) : [];
const fmt = (ms) => { const g = {}; [...new Set(ms)].sort((a, b) => a - b).forEach((m) => { const hh = Math.floor(m / 60); (g[hh] = g[hh] || []).push(String(m % 60).padStart(2, '0')); }); return Object.keys(g).map(Number).sort((a, b) => a - b).map((hh) => hh + ':' + g[hh].join(',')).join('|'); };
const ST = new Map(); // key line|name
for (const p of pages) {
  const L = lineKey(p.name);
  const sq = [];
  p.wd.forEach((s, order) => { const k = L + '|' + norm(s.name); const o = ST.get(k) || { line: L, name: norm(s.name), wd: [], we: [], order, pid: p.id, seqs: [] }; o.wd.push(...toMin(s.tt)); ST.set(k, o); sq.push(o); o.seqs.push(sq); });
  p.we.forEach((s) => { const k = L + '|' + norm(s.name); const o = ST.get(k); if (o) o.we.push(...toMin(s.tt)); });
}
log('stations ' + ST.size);
// 3) 位置（駅の名前ごとに1回）
const geoC = {};
async function geo(name) { if (geoC[name] !== undefined) return geoC[name]; let a = [];
  try { const j = JSON.parse(await get('https://express.heartrails.com/api/json?method=getStations&name=' + encodeURIComponent(name))); a = ((j.response || {}).station || []).map((s) => ({ lat: +s.y, lng: +s.x, line: s.line || '' })); } catch (e) {}
  if (!a.length && /ケ/.test(name)) { geoC[name] = undefined; const r = await geo(name.replace(/ケ/g, 'ヶ')); a = r; }
  return (geoC[name] = a); }
const byLine = {}; for (const o of ST.values()) (byLine[o.line] = byLine[o.line] || []).push(o);
const km = (a, b) => Math.hypot((a.lat - b.lat) * 111, (a.lng - b.lng) * 91);
for (const [L, list] of Object.entries(byLine)) {
  for (const o of list) { const c = (await geo(o.name)).filter((x) => /^JR/.test(x.line)); o.cands = c.length ? c : await geo(o.name); }
  // 同じ名前の駅がほかにもあるとき（柏原＝大阪と兵庫など）：時刻表の並びで前後の駅（場所が1つに決まる駅）に近いほうを選ぶ。前後で決まらなければ路線の中心に近いほう
  const one = (o) => o.pos || (o.cands && o.cands.length === 1 ? o.cands[0] : null);
  for (let k = 0; k < 3; k++) for (const o of list) { if (!o.cands || o.cands.length < 2 || o.fixed) continue;
    let best = null;
    for (const sq of o.seqs) { const i = sq.indexOf(o); for (let d = 1; d <= 3 && !best; d++) { for (const nb of [sq[i - d], sq[i + d]]) { const q = nb && one(nb); if (q && (!nb.cands || nb.cands.length === 1 || nb.fixed)) { best = q; break; } } } if (best) break; }
    if (best) { o.pos = o.cands.slice().sort((a, b) => km(a, best) - km(b, best))[0]; o.fixed = true; } }
  const fix = list.filter((o) => o.fixed || (o.cands && o.cands.length === 1)).map((o) => o.pos || o.cands[0]);
  const cen = fix.length ? { lat: fix.reduce((a, b) => a + b.lat, 0) / fix.length, lng: fix.reduce((a, b) => a + b.lng, 0) / fix.length } : null;
  list.forEach((o) => { if (!o.cands || !o.cands.length) return; if (o.cands.length === 1) o.pos = o.cands[0]; else if (!o.fixed) o.pos = cen ? o.cands.slice().sort((a, b) => km(a, cen) - km(b, cen))[0] : o.cands[0]; });
}
// 4) 同じ駅（名前が同じで 1km 以内）は路線をまとめて1つにする（アプリは同じ名前の駅を1つとして扱う。乗り換え駅の着が全部出るように）
const short = (L) => L.split(/[・(（]/)[0].trim();
const merged = [];
for (const o of ST.values()) {
  if (!o.pos || !o.wd.length) continue;
  const m = merged.find((x) => x.name === o.name && km(x.pos, o.pos) < 1);
  const we = o.we.length ? o.we : o.wd;
  const L = short(o.line), n = new Set(o.wd).size;
  if (m) { m.wd.push(...o.wd); m.we.push(...we); m.cnt[L] = Math.max(m.cnt[L] || 0, n); }
  else merged.push({ name: o.name, pos: o.pos, wd: [...o.wd], we: [...we], cnt: { [L]: n } });
}
merged.forEach((o) => { o.lines = Object.entries(o.cnt).sort((a, b) => b[1] - a[1]).map((x) => x[0]); }); // 本数の多い路線から
const cells = {}; let ok = 0; const nog = [...ST.values()].filter((o) => !o.pos || !o.wd.length).length;
for (const o of merged) {
  const ck = Math.floor(o.pos.lat * 2) + '_' + Math.floor(o.pos.lng * 2);
  (cells[ck] = cells[ck] || []).push({ name: o.name, line: o.lines.slice(0, 4).join('・').slice(0, 40), lat: Math.round(o.pos.lat * 1e4) / 1e4, lng: Math.round(o.pos.lng * 1e4) / 1e4, src: 'JR西日本 公式時刻表（' + DAY + ' の週）', wd: fmt(o.wd), we: fmt(o.we) }); ok++;
}
fs.rmSync('tt/g', { recursive: true, force: true }); fs.mkdirSync('tt/g', { recursive: true });
for (const [k, v] of Object.entries(cells)) fs.writeFileSync('tt/g/' + k + '.json', JSON.stringify({ day: DAY, stations: v }));
fs.writeFileSync('tt/g/index.json', JSON.stringify({ day: DAY, at: new Date().toISOString(), cells: Object.fromEntries(Object.entries(cells).map(([k, v]) => [k, v.length])) }));
log('written ' + ok + ' / no position ' + nog + ' / cells ' + Object.keys(cells).length);
for (const n of ['志紀', '柏原', '京都', '三ノ宮', '広島', '王寺', '奈良', '大久保']) { merged.filter((o) => o.name === n).forEach((o) => log('check ' + n + ' [' + o.lines.join('・') + '] pos=' + o.pos.lat.toFixed(3) + ',' + o.pos.lng.toFixed(3) + ' wd=' + new Set(o.wd).size + ' we=' + new Set(o.we).size + ' last=' + fmt(o.wd).split('|').slice(-2).join('|'))); }
log('no-pos: ' + [...ST.values()].filter((o) => !o.pos).map((o) => o.name + '(' + o.line.slice(0, 8) + ')').join(' '));
