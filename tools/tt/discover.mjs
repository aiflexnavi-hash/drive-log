// JR西日本の区間時刻表の路線を洗い出す（line-timetable のリンクをたどる）。ログに「id 見出し」を出す
const UA = { 'user-agent': 'Mozilla/5.0 (compatible; minnavi-timetable/1.0; +https://minnavi.net/)' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const strip = (s) => s.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const seen = new Set(), q = [2298], found = [];
let first = true;
while (q.length && seen.size < 600) {
  const id = q.shift(); if (seen.has(id)) continue; seen.add(id);
  let h = ''; try { const r = await fetch('https://timetable.jr-odekake.net/line-timetable/' + id, { headers: UA }); if (!r.ok) { console.log(id + ' HTTP ' + r.status); await sleep(1500); continue; } h = await r.text(); } catch (e) { console.log(id + ' ERR ' + e.message); continue; }
  await sleep(1500);
  if (first) { first = false; const i = h.indexOf('class="main"'); console.log('PROBE ' + h.slice(i, i + 2500).replace(/\s+/g, ' ')); }
  const head = strip((h.match(/class="route-name0?1"[^>]*>([\s\S]*?)<\/div>/) || h.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) || [])[1] || '');
  const sub = strip((h.match(/class="route-name0?2"[^>]*>([\s\S]*?)<\/div>/) || [])[1] || '');
  found.push(id); console.log('LINE ' + id + ' | ' + head + ' | ' + sub);
  for (const m of h.matchAll(/line-timetable\/(\d+)/g)) { const n = +m[1]; if (!seen.has(n)) q.push(n); }
}
console.log('TOTAL ' + found.length);
