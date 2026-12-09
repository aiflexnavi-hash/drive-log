// JRおでかけネットの区間時刻表（line-timetable）から、駅ごとの時刻を写す。
// 表は「行＝駅（着/発）・列＝列車」。発の時刻を使う（発が無い終点は着）。レ＝通過、空＝走らない。0時台は24時台として書く（前の日の続き）。
// 1ページに表がいくつかある（列車が多いと分かれる）ので、列は「表の番号:列の番号」で数える。
// その駅が始発の列車（列のいちばん上の時刻で、ページの最初の駅ではないもの）は、降りる人がいないので数えない。
const strip = (s) => s.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim();
export function parseLine(h) {
  const st = {}; const first = new Map(); let order = 0;
  h.split(/<table/).slice(1).forEach((tb, t) => {
    let cur = null;
    for (const tr of tb.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
      const row = tr[1];
      const hd = row.match(/class="[^"]*tbl-header[^"]*"[^>]*>([\s\S]*?)<\/td>/); if (hd) cur = strip(hd[1]);
      const da = row.match(/class="departure-arrival[^"]*"[^>]*>([\s\S]*?)<\/td>/); if (!da || !cur) continue;
      const kind = strip(da[1]);
      const cells = [...row.matchAll(/<td class="cell[^"]*"[^>]*>([\s\S]*?)<\/td>/g)].map((m) => strip(m[1]));
      const o = st[cur] || (st[cur] = { order: order++, dep: new Map(), arr: new Map() });
      cells.forEach((c, i) => { const m = /^(\d{1,2}):(\d{2})$/.exec(c); if (!m) return; const k = t + ':' + i;
        (kind === '着' ? o.arr : o.dep).set(k, Number(m[1]) * 60 + Number(m[2]));
        if (!first.has(k)) first.set(k, cur); });
    }
  });
  const top = Object.entries(st).sort((a, b) => a[1].order - b[1].order)[0];
  return Object.entries(st).filter(([, o]) => o.dep.size || o.arr.size).sort((a, b) => a[1].order - b[1].order).map(([name, o]) => {
    const cols = new Map(o.arr); for (const [k, m] of o.dep) cols.set(k, m);
    for (const k of [...cols.keys()]) if (first.get(k) === name && !o.arr.has(k) && top && top[0] !== name) cols.delete(k);
    const ms = [...new Set([...cols.values()].map((m) => (m < 180 ? m + 1440 : m)))].sort((a, b) => a - b);
    const g = {}; ms.forEach((m) => { const hh = Math.floor(m / 60); (g[hh] = g[hh] || []).push(String(m % 60).padStart(2, '0')); });
    return { name, n: ms.length, ends: [...o.arr.keys()].filter((k) => !o.dep.has(k)).length, tt: Object.keys(g).map(Number).sort((a, b) => a - b).map((hh) => hh + ':' + g[hh].join(',')).join('|') };
  });
}
