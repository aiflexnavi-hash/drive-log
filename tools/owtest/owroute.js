// 道の引き方で一方通行を逆走させない（12/15 パールさん「ルート案内させると一通を逆走させる」）。
// 自前の道さがし（Valhalla）は OpenStreetMap の一方通行しか知らない。警察の交通規制情報（JARTIC、drive-log の oneway/<lat*20>_<lng*20>.json、
// 線の点は「通ってよい向き」の順）と道を重ねて、逆向きに走る所を見つけ、そこを通らない道で引き直す。時間だけの規制（「7-9時」など）はここでは見ない（終日だけ）。

// 道の点 [[lat,lng],...] が通るマス（0.05度）
export function owCells(routes, max = 40) {
  const ks = new Set();
  for (const pts of routes) for (const p of pts) ks.add(Math.floor(p[0] * 20) + '_' + Math.floor(p[1] * 20));
  const a = [...ks]; // 長い道は出発側と着く側（一方通行が多い町なか）を見る
  return a.length <= max ? a : a.slice(0, max >> 1).concat(a.slice(a.length - (max - (max >> 1))));
}
const allDay = (t) => !t || /終日/.test(t);
// cells = [{ t: [条件の文], l: [[[lng*1e5,lat*1e5,...], i], ...] }]
export function owSegs(cells) {
  const segs = [];
  for (const c of cells) {
    if (!c || !Array.isArray(c.l)) continue;
    const T = Array.isArray(c.t) ? c.t : [];
    for (const row of c.l) {
      if (!Array.isArray(row) || !Array.isArray(row[0]) || !allDay(T[row[1]])) continue;
      const a = row[0];
      for (let i = 2; i + 1 < a.length; i += 2) segs.push([a[i - 1] / 1e5, a[i - 2] / 1e5, a[i + 1] / 1e5, a[i] / 1e5]); // [lat1,lng1,lat2,lng2]
    }
  }
  return segs;
}
const R = 111320;
function bearing(la1, ln1, la2, ln2) { const y = (ln2 - ln1) * Math.cos(la1 * Math.PI / 180), x = la2 - la1; return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360; }
function segDist(la, ln, s) {
  const c = Math.cos(la * Math.PI / 180), ax = (s[1] - ln) * R * c, ay = (s[0] - la) * R, bx = (s[3] - ln) * R * c, by = (s[2] - la) * R, dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
  const t = L ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L)) : 0; return Math.hypot(ax + t * dx, ay + t * dy);
}
// 道のうち一方通行を逆に走る所（ふつう約20m おきの点、30m 以内はまとめる）。{lat,lng} の並び
export function owWrong(pts, segs, opt = {}) {
  const near = opt.near || 7, out = [];
  if (!segs.length || pts.length < 2) return out;
  const G = new Map(), cell = (la, ln) => Math.round(la * 2000) + ':' + Math.round(ln * 2000); // 約50m のマス
  segs.forEach((s, i) => { const n = Math.max(1, Math.ceil(Math.hypot((s[2] - s[0]) * R, (s[3] - s[1]) * R) / 30)); const seen = new Set();
    for (let k = 0; k <= n; k++) { const key = cell(s[0] + (s[2] - s[0]) * k / n, s[1] + (s[3] - s[1]) * k / n); if (!seen.has(key)) { seen.add(key); (G.get(key) || G.set(key, []).get(key)).push(i); } } });
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], len = Math.hypot((b[0] - a[0]) * R, (b[1] - a[1]) * R * Math.cos(a[0] * Math.PI / 180));
    if (len < 4) continue;
    const brg = bearing(a[0], a[1], b[0], b[1]), n = Math.max(1, Math.round(len / 20));
    for (let k = 0; k < n; k++) {
      const la = a[0] + (b[0] - a[0]) * (k + 0.5) / n, ln = a[1] + (b[1] - a[1]) * (k + 0.5) / n;
      let wrong = false, right = false;
      const y = Math.round(la * 2000), x = Math.round(ln * 2000);
      for (let dy = -1; dy <= 1 && !right; dy++) for (let dx = -1; dx <= 1 && !right; dx++) for (const j of G.get((y + dy) + ':' + (x + dx)) || []) {
        const s = segs[j]; if (segDist(la, ln, s) > near) continue;
        const d = Math.abs(((bearing(s[0], s[1], s[2], s[3]) - brg + 540) % 360) - 180);
        if (d < 35) right = true; else if (d > 145) wrong = true;
      }
      if (wrong && !right && !out.some((p) => Math.hypot((p.lat - la) * R, (p.lng - ln) * R * Math.cos(la * Math.PI / 180)) < 30)) out.push({ lat: la, lng: ln });
    }
  }
  return out;
}

// 道を引いて、逆走があれば外して引き直す（2回まで）。worker の /api/guide と、Actions の実地テストが同じものを使う
//   run(exclude) → { legs, alts } か、失敗なら { bad: 何か }。shape(legs) → [[lat,lng],...]。cells(keys) → [セル]
//   ends = 出発・経由・着の点：その 40m 以内は外さない（出発の道を外すと道が引けない。出発の向きは heading で見る）
export async function owRoute({ run, shape, cells, exclude = [], ends = [], max = 50 }) {
  let res = await run(exclude);
  if (!res || res.bad) return { res, exclude, ow: 0, owLeft: 0 };
  let ow = 0;
  const wrongOf = async (legs) => { const pts = shape(legs); return owWrong(pts, owSegs(await cells(owCells([pts])))).filter((p) => !ends.some((e) => Math.hypot((p.lat - e.lat) * R, (p.lng - e.lng) * R * Math.cos(e.lat * Math.PI / 180)) < 40)); };
  let wrong = await wrongOf(res.legs), ex = exclude, cur = wrong;
  // 外す所は足していく（外した先でまた逆走が出たら、それも外す）。いちばん逆走の少ない道を使う（同じなら先の道）
  for (let tries = 0; tries < 3 && wrong.length && ex.length < max; tries++) {
    ex = ex.concat(cur.filter((p) => !ex.some((q) => q.lat === p.lat && q.lng === p.lng)).slice(0, max - ex.length));
    const r2 = await run(ex);
    if (!r2 || r2.bad) break; // 外すと道が無い → それまでの道
    cur = await wrongOf(r2.legs);
    if (cur.length < wrong.length) { ow += wrong.length - cur.length; res = r2; wrong = cur; exclude = ex; }
    if (!cur.length) break;
  }
  if (Array.isArray(res.alts) && res.alts.length) { const keep = []; for (const a of res.alts) if (!(await wrongOf(a)).length) keep.push(a); res.alts = keep; }
  return { res, exclude, ow, owLeft: wrong.length };
}
