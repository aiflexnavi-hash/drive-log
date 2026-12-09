// 駅の着の時刻表を、鉄道会社の公式の区間時刻表から作る（GitHub Actions で動かす。ここからは公式サイトに届かないため）。
// .github/tt-lines.json の路線ごとに、平日（次の水曜）と土休日（次の日曜）の表を取り、駅ごとの時刻を tt/stations.json に書く。
// 駅の位置は HeartRails Express（駅データ）から。時刻は「その駅を出る時刻（無ければ着）」。0時台は24時台（前の日の続き）。
import fs from 'fs';
import { parseLine } from './parse.mjs';
const lines = JSON.parse(fs.readFileSync('.github/tt-lines.json', 'utf8'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ymd = (d) => d.toISOString().slice(0, 10).replace(/-/g, '');
const nextDow = (w) => { const d = new Date(Date.now() + 9 * 3600000); d.setUTCDate(d.getUTCDate() + ((w - d.getUTCDay() + 7) % 7 || 7)); return ymd(d); };
const WD = nextDow(3), WE = nextDow(0);
const UA = { 'user-agent': 'Mozilla/5.0 (compatible; minnavi-timetable/1.0; +https://minnavi.net/)' };
const norm = (s) => String(s).normalize('NFKC').replace(/駅$/, '').trim();
async function get(u) { const r = await fetch(u, { headers: UA }); if (!r.ok) throw new Error(r.status + ' ' + u); await sleep(2000); return r.text(); }
const out = []; const log = [];
for (const L of lines) {
  const geo = {};
  for (const g of L.geo || []) { try { const j = JSON.parse(await get('https://express.heartrails.com/api/json?method=getStations&line=' + encodeURIComponent(g))); ((j.response || {}).station || []).forEach((s) => { geo[norm(s.name)] = geo[norm(s.name)] || { lat: +s.y, lng: +s.x }; }); } catch (e) { log.push('geo ' + g + ' ' + e.message); } }
  const url = 'https://timetable.jr-odekake.net/line-timetable/' + L.id;
  const wd = parseLine(await get(url + '?date=' + WD)), we = parseLine(await get(url + '?date=' + WE));
  for (const name of L.stations) {
    const a = wd.find((s) => s.name === name), b = we.find((s) => s.name === name), p = geo[norm(name)];
    if (!a || !b || !p) { log.push('skip ' + name + ' wd=' + !!a + ' we=' + !!b + ' geo=' + !!p); continue; }
    out.push({ name: norm(name), line: L.line, lat: Math.round(p.lat * 1e4) / 1e4, lng: Math.round(p.lng * 1e4) / 1e4, src: 'JR西日本 公式時刻表（' + WD.replace(/(\d{4})(\d\d)(\d\d)/, '$1-$2-$3') + ' の週）', day: WD, wd: a.tt, we: b.tt });
    log.push('ok ' + name + ' 平日' + a.n + '本 土休日' + b.n + '本 最後 ' + a.tt.split('|').slice(-1)[0]);
  }
}
fs.mkdirSync('tt', { recursive: true });
fs.writeFileSync('tt/stations.json', JSON.stringify({ at: new Date().toISOString(), stations: out }));
console.log(log.join('\n'));
