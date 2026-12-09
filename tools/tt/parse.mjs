// 取ってきたページの作りを見る（ログに出す）。node tools/tt/parse.mjs out
import fs from 'fs';
const dir = process.argv[2];
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.html')).sort()) {
  const h = fs.readFileSync(dir + '/' + f, 'utf8');
  console.error('=== ' + f + ' len=' + h.length);
  const links = [...new Set([...h.matchAll(/station-timetable\/(\d+)/g)].map((m) => m[1]))];
  console.error('station-timetable ids: ' + links.length + ' ' + links.slice(0, 80).join(' '));
  const sl = [...new Set([...h.matchAll(/line-timetable\/(\d+)/g)].map((m) => m[1]))];
  console.error('line ids: ' + sl.join(' '));
  let i = h.indexOf('志紀'); let k = 0;
  while (i >= 0 && k < 3) { console.error('--- 志紀@' + i + ': ' + h.slice(Math.max(0, i - 600), i + 400).replace(/\s+/g, ' ')); i = h.indexOf('志紀', i + 1); k++; }
  if (f === 'p3.html') { const j = h.indexOf('23:'); console.error('--- p3 head: ' + h.slice(h.indexOf('<main') > 0 ? h.indexOf('<main') : 0, (h.indexOf('<main') > 0 ? h.indexOf('<main') : 0) + 2500).replace(/\s+/g, ' ')); const t = h.search(/>\s*5\s*</); console.error('--- p3 hour5: ' + h.slice(Math.max(0, t - 300), t + 1500).replace(/\s+/g, ' ')); }
}
