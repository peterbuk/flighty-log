// Decides when everything happens and where the camera is.
// The aim is calm: neighbouring flights share one still view, and the camera only moves when the trip goes somewhere new.
import { W, clamp, lerp, ss, smoother, arc, union } from './geo.js';

const ease = x => { x = clamp(x); return lerp(x, smoother(x), 0.8); };
const Phi = z => 1 / (1 + Math.exp(-1.702 * z)); // smooth step used to blend views

export function buildTimeline(flights, airports, { seconds = 30, lead = 1.95, outro = 3.8, safe, center, endCenter, maxScale = 34, calm = 3.5 }) {
  const legs = []; let lon = airports[flights[0].frm].lon;
  flights.forEach((f, n) => {
    const prev = flights[n - 1], newTrip = !!prev && prev.tripId !== f.tripId; let ground = null;
    if (prev && !newTrip && prev.to !== f.frm) { ground = { ...arc(airports[prev.to], airports[f.frm], lon, false, 40), a: prev.to, b: f.frm }; lon = ground.P.at(-1)[0]; }
    const A = arc(airports[f.frm], airports[f.to], lon); lon = A.P.at(-1)[0];
    legs.push({ ...A, n, f, a: f.frm, b: f.to, ground, newTrip, raw: 0.8 + 0.95 * Math.pow(A.w / 1.25, 0.62) });
  });
  // the opening title and the loop back to it sit partly on top of the requested length, so flights keep their pace
  // timing: long flights get longer, everything scales to the requested length
  // a short rest between trips; half of it is added to the length, so flights only speed up a little
  const trips = legs.filter(l => l.newTrip).length, PAUSE = clamp(5 / (trips || 1), 0.35, 0.75);
  const GAP = 0.2, GROUND = 0.5, sum = legs.reduce((a, l) => a + l.raw + GAP + (l.ground ? GROUND : 0), 0), pace = clamp((seconds - 4.4 - trips * PAUSE / 2) / sum, 0.6, 1.25);
  let t = lead;
  for (const l of legs) {
    if (l.newTrip) { l.rest = t; t += PAUSE; }
    if (l.ground) { l.ground.t0 = t; l.ground.t1 = t += GROUND * pace; }
    l.t0 = t; l.t1 = t += l.raw * pace; t += GAP * pace; l.start = l.ground ? l.ground.t0 : l.newTrip ? l.t0 - Math.min(0.2, PAUSE / 3) : l.t0;
  }
  const end = legs.at(-1).t1 + 0.45, total = end + outro;

  // views: pick a zoom per flight that shows it well but resists changing (total-variation smoothing) ...
  const sw = safe[2] - safe[0], sh = safe[3] - safe[1];
  const fit = b => Math.log2(Math.min(sw / Math.max(b[2] - b[0], 0.01), sh / Math.max(b[3] - b[1], 0.01)));
  const want = legs.map(l => Math.min(fit(l.box), Math.log2(maxScale))), lo = Math.min(...want), hi = Math.max(...want), K = Math.max(1, Math.ceil((hi - lo) / 0.05)), z = k => lo + (hi - lo) * k / K;
  let cost = Array(K + 1).fill(0); const back = [];
  want.forEach((w, i) => {
    const own = k => z(k) > w + 0.03 ? 1e9 : (w - z(k)) ** 2, next = [], from = [];
    for (let k = 0; k <= K; k++) { let b = 1e18, bi = 0; for (let j = 0; j <= K; j++) { const c = cost[j] + (i ? calm * Math.abs(z(k) - z(j)) : 0); if (c < b) { b = c; bi = j; } } next[k] = b + own(k); from[k] = bi; }
    cost = next; back.push(from);
  });
  let k = cost.indexOf(Math.min(...cost)); for (let i = legs.length - 1; i >= 0; i--) { legs[i].z = z(k); k = back[i][k]; }
  // ... then let consecutive flights that fit together share one still view
  const views = [];
  for (const l of legs) {
    const v = views.at(-1), box = v && union(v.box, l.box);
    if (v && Math.min(fit(box), v.z, l.z) >= Math.max(v.top, l.z) - 0.75) { v.box = box; v.top = Math.max(v.top, l.z); v.z = Math.min(v.z, l.z, fit(box)); v.last = l; }
    else views.push({ box: l.box, z: l.z, top: l.z, first: l, last: l });
  }
  for (const v of views) { v.s = 2 ** v.z; v.x = (v.box[0] + v.box[2]) / 2; v.y = (v.box[1] + v.box[3]) / 2; v.cx = center[0]; v.cy = center[1]; }
  for (const l of legs) l.view = views.find(v => l.n >= v.first.n && l.n <= v.last.n);

  // closing view: every route at once
  const all = legs.map(l => l.box).reduce(union), span = all[2] - all[0], last = legs.at(-1).P.at(-1)[0]; let fin;
  if (span > 230) { // cut the world where the fewest routes and airports are
    const h = Array(72).fill(0), bin = x => Math.floor((((x % 360) + 360) % 360) / 5) % 72;
    for (const l of legs) { for (const p of l.P) h[bin(p[0])] += 1 / l.P.length; for (const q of [l.P[0], l.P.at(-1)]) for (let d = -3; d <= 3; d++) h[bin(q[0] + d * 5)] += 1.5 / (1 + Math.abs(d)); }
    const c = h.indexOf(Math.min(...h)) * 5 + 2.5 + 180; fin = { s: W / 360, x: c + Math.round((last - c) / 360) * 360, y: 24, world: true };
  } else fin = { s: Math.min(maxScale, 0.94 * 2 ** Math.min(fit(all), Math.log2(620 / Math.max(1, all[3] - all[1])))), x: (all[0] + all[2]) / 2, y: (all[1] + all[3]) / 2 };
  views.push({ ...fin, cx: endCenter[0], cy: endCenter[1] });

  // view changes are centred on the gap between flights and take longer the further they go
  views.forEach((v, i) => { if (!i) return; const p = views[i - 1]; v.at = i === views.length - 1 ? end + 0.35 : (p.last.t1 + v.first.t0) / 2; v.sig = Math.min(0.62, 0.36 + 0.09 * Math.abs(Math.log2(v.s / p.s))); });
  // opening view: the same picture as the closing one, so the video loops
  const HOLD = 0.8, open = views.at(-1), v0 = views[0];
  views.unshift({ ...open, x: open.x + Math.round((v0.x - open.x) / 360) * 360, at: (HOLD + lead) / 2 });
  const cam = time => {
    // weights chosen so anything visible in both views stays on screen the whole way between them
    let a = 0, s = 0, x = 0, y = 0, cx = 0, cy = 0, prev = 1;
    views.forEach((v, i) => { const nx = views[i + 1], out = !i ? smoother((time - HOLD) / (lead - HOLD)) : nx ? Phi((time - nx.at) / nx.sig) : 0, w = Math.max(0, prev - out) / Math.sqrt(v.s); prev = out; a += w; s += w * v.s; x += w * v.s * v.x; y += w * v.s * v.y; cx += w * v.cx; cy += w * v.cy; });
    return { s: s / a, x: x / s, y: y / s, cx: cx / a, cy: cy / a };
  };
  // the aircraft stays on screen for a whole trip: it turns at each stop, follows the dotted line when a trip
  // carries on from another airport, and only leaves between trips
  const segs = legs.flatMap(l => [...(l.ground ? [{ ...l.ground, l, hop: true }] : []), { P: l.P, at: l.at, t0: l.t0, t1: l.t1, l }]);
  const heading = (g, u) => { const a = g.at(Math.max(0, u - 0.005)), b = g.at(Math.min(1, u + 0.005)); return Math.atan2(a[1] - b[1], b[0] - a[0]); };
  const near = (a, ref) => a + Math.round((ref - a) / (2 * Math.PI)) * 2 * Math.PI;
  const prog = (g, time) => { const x = (time - g.t0) / (g.t1 - g.t0); return g.hop ? ss(0, 1, x) : ease(x); };
  const turns = segs.filter(g => !g.hop || Math.hypot(g.P[0][0] - g.P.at(-1)[0], g.P[0][1] - g.P.at(-1)[1]) * g.l.view.s > 40); // too short to turn for
  let H = heading(turns[0], 0); // choose each turn's direction once, so it never flips part-way
  turns.forEach((g, i) => { g.h0 = near(heading(g, 0), H); g.h1 = near(heading(g, 1), g.h0); H = g.h1; });
  const plane = time => {
    let g = segs[0]; for (const q of segs) if (time >= (q.l.newTrip ? q.l.rest + 0.14 : q.t0)) g = q; // a new trip's aircraft waits at its own airport
    let h = 0, k = 0; // k: leg number, sliding from one to the next during a turn
    turns.forEach((q, i) => {
      const u = prog(q, time), own = near(heading(q, u), lerp(q.h0, q.h1, u)), p = turns[i - 1];
      const w = !p ? 1 : q.l.newTrip && !q.hop && p.l !== q.l ? +(time >= q.l.rest + 0.14) : ss(p.t1 - 0.08, q.t0 + 0.08, time); h = lerp(h, own, w); k = lerp(k, q.l.n, w);
    });
    return { p: g.at(prog(g, time)), h, k };
  };
  const at = time => {
    let l = legs[0]; for (const q of legs) if (time >= q.start - 0.1) l = q;
    let km = 0, min = 0, done = 0; const seen = new Map, airlines = new Set, add = (k, t) => { if (!seen.has(k)) seen.set(k, t); };
    for (const q of legs) {
      if (q.ground && time >= q.ground.t1 - 0.05) add(q.a, q.ground.t1 - 0.05);
      if (!q.n) add(q.a, -9); else if (q.newTrip && time >= q.start) add(q.a, q.start);
      if (time < q.t0) break;
      const v = ease((time - q.t0) / (q.t1 - q.t0)); km += q.f.km * v; min += q.f.min * v; airlines.add(q.f.al);
      if (time >= q.t1 - 0.05) { done++; add(q.b, q.t1 - 0.05); }
    }
    const u = ease((time - l.t0) / (l.t1 - l.t0)), nx = legs[l.n + 1], ts = nx ? (nx.newTrip ? nx.rest + 0.14 : nx.start - 0.1) : end;
    // the old trip name lifts away as the rest begins, and the new one settles in before its first flight appears
    let q = legs[0], x = 1; for (const n of legs) if (n.newTrip && time >= n.rest + 0.15) { q = n; x = ss(n.rest + 0.15, n.rest + 0.4, time); }
    const nt = legs.find(n => n.newTrip && n.n > q.n), y = nt ? ss(nt.rest, nt.rest + 0.15, time) : ss(end - 0.14, end, time);
    const trip = { name: q.f.trip, show: Math.min(x, 1 - y), dy: 22 * (1 - x) - 22 * y };
    const show = (l.newTrip ? ss(l.start - 0.1, l.start + 0.1, time) : 1) * (nx && !nx.newTrip ? 1 : 1 - ss(ts - 0.14, ts, time));
    return { l, u, trip, show, plane: plane(time), km, min, done, seen, airlines: airlines.size, text: Math.min(l.n ? ss(0, 0.2, time - l.start + 0.1) : 1, 1 - ss(ts - 0.14, ts, time)), end: smoother((time - end - 0.1) / 1.5) };
  };
  const opening = time => ({ intro: 1 - smoother((time - HOLD) / 0.7), ready: ss(lead - 0.5, lead - 0.1, time), loop: ss(total - 0.65, total - 0.05, time) });
  return { opening, legs, views, cam, at, end, total, pace };
}
