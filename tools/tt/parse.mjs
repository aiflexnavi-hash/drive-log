// JRおでかけネットの区間時刻表（line-timetable）から、駅ごとの時刻を写す。node tools/tt/parse.mjs out
// 表は「行＝駅（着/発）・列＝列車」。発の時刻を使う（発が無い終点は着）。レ＝通過、空＝走らない。0時台は24時台として書く（前の日の続き）。
import fs from 'fs';
const strip = (s) => s.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim();
export function parseLine(h) {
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
  return Object.entries(st).filter(([, o]) => o.dep.length || o.arr.length).sort((a, b) => a[1].order - b[1].order).map(([name, o]) => {
    // 発が無い列（その駅止まり）は着を使う
    const cols = new Map(); o.arr.forEach((x) => cols.set(x.i, x.m)); o.dep.forEach((x) => cols.set(x.i, x.m));
    let ms = [...new Set([...cols.values()].map((m) => (m < 180 ? m + 1440 : m)))].sort((a, b) => a - b);
    const g = {}; ms.forEach((m) => { const hh = Math.floor(m / 60); (g[hh] = g[hh] || []).push(String(m % 60).padStart(2, '0')); });
    return { name, n: ms.length, ends: o.arr.filter((x) => !o.dep.some((y) => y.i === x.i)).length, tt: Object.keys(g).map(Number).sort((a, b) => a - b).map((hh) => hh + ':' + g[hh].join(',')).join('|') };
  });
}
