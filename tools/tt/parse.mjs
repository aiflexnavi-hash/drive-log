// JRおでかけネットの区間時刻表（line-timetable）から、駅ごとの時刻を写す。node tools/tt/parse.mjs out
// 表は「行＝駅（着/発）・列＝列車」。発の時刻を使う（発が無い終点は着）。レ＝通過、空＝走らない。0時台は24時台として書く（前の日の続き）。
import fs from 'fs';
const dir = process.argv[2];
const urls = fs.readFileSync('.github/tt-urls.txt', 'utf8').split('\n').map((s) => s.trim()).filter(Boolean);
const strip = (s) => s.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim();
const out = [];
urls.forEach((u, n) => {
  const f = dir + '/p' + (n + 1) + '.html'; if (!fs.existsSync(f)) return;
  const h = fs.readFileSync(f, 'utf8');
  const title = strip((h.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '');
  const head = strip((h.match(/class="route-name01"[^>]*>([\s\S]*?)<\/div>/) || [])[1] || '');
  const st = {}; let cur = null;
  for (const tr of h.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
    const row = tr[1];
    const hd = row.match(/class="[^"]*tbl-header[^"]*"[^>]*>([\s\S]*?)<\/td>/); if (hd) cur = strip(hd[1]);
    const da = row.match(/class="departure-arrival[^"]*"[^>]*>([\s\S]*?)<\/td>/); if (!da || !cur) continue;
    const kind = strip(da[1]);
    const cells = [...row.matchAll(/<td class="cell[^"]*"[^>]*>([\s\S]*?)<\/td>/g)].map((m) => strip(m[1]));
    const o = st[cur] || (st[cur] = { order: Object.keys(st).length, dep: [], arr: [] });
    cells.forEach((c, i) => { const m = /^(\d{1,2}):(\d{2})$/.exec(c); if (!m) return; (kind === '着' ? o.arr : o.dep).push({ i, m: Number(m[1]) * 60 + Number(m[2]) }); });
  }
  out.push({ url: u, title, head, stations: Object.entries(st).sort((a, b) => a[1].order - b[1].order).map(([name, o]) => {
    // 発が無い列（その駅止まり）は着を使う
    const cols = new Map(); o.arr.forEach((x) => cols.set(x.i, x.m)); o.dep.forEach((x) => cols.set(x.i, x.m));
    let ms = [...cols.values()].map((m) => (m < 180 ? m + 1440 : m)).sort((a, b) => a - b);
    const g = {}; ms.forEach((m) => { const hh = Math.floor(m / 60); (g[hh] = g[hh] || []).push(String(m % 60).padStart(2, '0')); });
    return { name, n: ms.length, ends: o.arr.filter((x) => !o.dep.some((y) => y.i === x.i)).length, tt: Object.keys(g).map(Number).sort((a, b) => a - b).map((hh) => hh + ':' + g[hh].join(',')).join('|') };
  }) });
});
console.log(JSON.stringify(out));
for (const p of out) { console.error('=== ' + p.url + ' ' + p.head + ' / ' + p.title); p.stations.forEach((s) => console.error(s.name + '\t' + s.n + '本\t止' + s.ends + '\t' + s.tt)); }
