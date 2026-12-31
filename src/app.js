import { W, H, clamp, lerp, ss, mY } from './geo.js';
import { buildTimeline } from './camera.js';
import { FlatMap, INK } from './map.js';

const { flights, airports, logos, title, units, seconds, year } = window.DATA, MI = units === 'mi' ? 0.621371 : 1, UNIT = units === 'mi' ? 'miles' : 'km';
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const stage = document.getElementById('stage'), el = (cls, html = '', p = stage) => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; p.appendChild(d); return d; };
const put = (e, h) => { if (e._h !== h) { e.innerHTML = h; e._h = h; } }, esc = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const num = n => Math.round(n).toLocaleString('en-US'), date = d => `${+d.slice(8)} ${MONTHS[+d.slice(5, 7) - 1]}`, hm = m => { m = Math.round(m); return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`; };
const span = m => { const h = Math.floor(m / 60), d = Math.floor(h / 24); return `${d ? `${d}<i>d</i> ` : ''}${h % 24}<i>h</i>`; };

(async () => {
  await Promise.all(['400 40px "D-DIN"', '700 40px "D-DIN"'].map(f => document.fonts.load(f))); await document.fonts.ready;
  const cap = location.search.includes('cap'), canvas = document.createElement('canvas'); stage.appendChild(canvas);
  const map = new FlatMap(canvas, airports, cap ? 2 : Math.min(1.5, devicePixelRatio || 1));
  const T = buildTimeline(flights, airports, { seconds, safe: [118, 250, 962, 1240], center: [540, 745], endCenter: [540, 640] });

  // airport codes: each flight picks the clearest side of the airport
  const labels = {}, label = k => labels[k] ??= (() => { const d = el('code', `<b>${k}</b>`); d._w = d.offsetWidth; d._h = d.offsetHeight; return d; })();
  for (const l of T.legs) {
    map.c = l.view; l.side = {}; const G = u => map.px(...l.at(u));
    const rides = Array.from({ length: 21 }, (_, i) => { const q = G(i / 20); return [q[0], q[1] - 118]; }); // where the flight tag passes
    for (const [k, u0, u1, far] of [[l.a, 0, 0.16, 1], [l.b, 1, 0.84, 0]]) {
      const e = label(k), p = G(u0), g = G(u1), o = G(far), gap = 26; let best = null;
      for (let i = 0; i < 8; i++) {
        const n = [Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)], c = [p[0] + n[0] * (gap + e._w / 2), p[1] + n[1] * (gap + e._h / 2)], d = [g[0] - p[0], g[1] - p[1]], m = Math.hypot(...d) || 1;
        let s = n[1] * 0.75 - (i % 2) * 0.1 - 1.4 * (n[0] * d[0] + n[1] * d[1]) / m; // below is best: the flight tag rides above
        if (c[0] - e._w / 2 < 40 || c[0] + e._w / 2 > W - 40) s -= 6;
        if (Math.abs(c[0] - o[0]) < e._w && Math.abs(c[1] - o[1]) < e._h) s -= 4;
        s -= 12 * rides.filter(q => Math.abs(c[0] - q[0]) < e._w / 2 + 142 && Math.abs(c[1] - q[1]) < e._h / 2 + 46).length / rides.length;
        if (!best || s > best.s) best = { s, n };
      }
      l.side[k] = [best.n[0] * (gap + e._w / 2) - e._w / 2, best.n[1] * (gap + e._h / 2) - e._h / 2];
    }
  }
  el('fade'); const tag = el('tag'), trip = el('trip'), leg = el('leg'), rule = el('rule', '<i></i>'), head = el('head', esc(title));
  // running totals: a quiet row during the year, the headline at the end
  const S = [['total', UNIT, 80, 1706, 80, 1160, 3.1], ['n', 'flights', 300, 1706, 80, 1462, 1.5], ['time', 'in the air', 462, 1706, 268, 1462, 1.5], ['ap', 'airports', 690, 1706, 580, 1462, 1.5], ['al', 'airlines', 878, 1706, 810, 1462, 1.5]]
    .map(([k, name, x0, y0, x1, y1, s]) => { const e = el('stat', `<b></b><span>${name}</span>`); return { k, name, x0, y0, x1, y1, s, e, b: e.firstChild, l: e.lastChild }; });

  const tagFor = f => `<div><img src="${logos[f.al]}"><span>${esc(f.al)} ${esc(f.num)}</span></div>`;
  for (const l of T.legs) { tag.innerHTML = tagFor(l.f); l.tw = tag.offsetWidth; }

  const all = T.at(T.total).seen, big = Math.min(2.3, 920 / head.offsetWidth); // every place, and the opening title's size

  const draw = t => {
    const c = T.cam(t), s = T.at(t), l = s.l, f = l.f, { intro: I, ready: R, loop: O } = T.opening(t); map.draw(c, s.seen, t, all, I); const E = s.end;
    if (I > 0) for (const q of T.legs) { // the year ahead, drawn exactly as the closing map
      if (q.ground) map.line(q.ground, 0, 1, { width: 4.5, dash: [1, 12], alpha: 0.6 * I }); map.line(q, 0, 1, { width: 3.4, alpha: 0.8 * I });
    }
    for (const q of T.legs) {
      if (q.ground) map.line(q.ground, 0, ss(q.ground.t0, q.ground.t1, t), { width: 4.5, dash: [1, 12], alpha: 0.6 });
      if (t > q.t1) map.line(q, 0, 1, { width: lerp(3, 3.4, E), alpha: lerp(0.38, 0.8, E) * ss(q.t1, q.t1 + 0.4, t) });
    }
    const last = l === T.legs.at(-1), A = (l.n ? ss(l.t0 - 0.25, l.t0 + 0.05, t) : R) * (1 - ss(l.t1 + 0.02, l.t1 + (last ? 0.6 : 0.3), t));
    map.line(l, 0, 1, { width: 4.5, dash: [1, 13], alpha: 0.6 * A }); map.line(l, 0, s.u, { width: 18, color: '#fff', alpha: A }); map.line(l, 0, s.u, { width: 9.5, alpha: A });
    for (const k of all.keys()) map.dot(airports[k].lon, mY(airports[k].lat), 5, INK, '#fff', 3, s.seen.has(k) ? 1 : I);
    map.dot(...l.P[0], 10, INK, '#fff', 6, A); map.dot(...l.P.at(-1), 10, '#fff', INK, 6, A);
    const k0 = Math.floor(s.plane.k), k1 = Math.min(k0 + 1, T.legs.length - 1), kf = s.plane.k - k0; // sizes slide from one flight to the next
    const sizeOf = q => lerp(66, 98, ss(90, 320, Math.hypot(...[0, 1].map(i => (q.P[0][i] - q.P.at(-1)[i]) * c.s))));
    const size = lerp(sizeOf(T.legs[k0]), sizeOf(T.legs[k1]), kf), p = map.craft(s.plane.p, s.plane.h, size, s.show * R);
    // the flight number rides with the aircraft
    put(tag, tagFor(f)); const tw = lerp(T.legs[k0].tw, T.legs[k1].tw, kf); tag.style.width = `${tw}px`; tag.style.opacity = s.show * R; tag.firstChild.style.opacity = s.text; tag.style.transform = `translate(${clamp(p[0] - tw / 2, 40, W - 40 - tw)}px,${Math.max(60, p[1] - size / 2 - 112)}px)`;
    // airport codes
    const vis = {}; for (const q of T.legs) { const w = (q.n ? ss(q.start - 0.15, q.start + 0.15, t) : R) * (1 - ss(q.t1 + 0.05, q.t1 + (q === T.legs.at(-1) ? 0.5 : 0.3), t)); if (w > 0) for (const [k, u] of [[q.a, 0], [q.b, 1]]) { const m = map.px(...q.at(u)); (vis[k] ??= []).push([m[0] + q.side[k][0], m[1] + q.side[k][1], w]); } }
    for (const k in labels) { const e = labels[k], v = vis[k]; let o = 0; if (v) { let X = 0, Y = 0, w = 0; for (const q of v) { X += q[0] * q[2]; Y += q[1] * q[2]; w += q[2]; o = Math.max(o, q[2]); } X /= w; Y /= w; o *= 1 - ss(1275, 1330, Y + e._h); o *= ss(-10, 30, X) * (1 - ss(W - e._w - 30, W - e._w + 10, X)); e.style.transform = `translate(${X}px,${Y}px)`; } e.style.opacity = o; }
    // this trip and flight
    put(trip, esc(s.trip.name || '')); trip.style.opacity = s.trip.show * R; trip.style.transform = `translateY(${s.trip.dy}px)`;
    put(leg, `<img src="${logos[f.al]}"><div><h1>${esc(airports[f.frm].city)} to ${esc(airports[f.to].city)}</h1><p><span>${date(f.date)}</span><span>${num(f.km * MI)} ${UNIT}</span><span>${hm(f.min)}</span></p></div>`);
    if (leg._k !== l.n) { leg._k = l.n; const h = leg.querySelector('h1'); h.style.fontSize = '72px'; const w = h.scrollWidth; if (w > 772) h.style.fontSize = `${Math.floor(72 * 772 / w)}px`; }
    leg.style.opacity = s.text * R; rule.style.opacity = R * (1 - ss(0, 0.3, E)); rule.firstChild.style.width = `${100 * clamp((s.done + (t < l.t1 - 0.05 ? s.u : 0)) / flights.length)}%`;
    head.style.opacity = Math.max(ss(0.4, 1, I), ss(0.55, 1, E)); head.style.transform = `scale(${lerp(Math.min(1, big), big, t < T.end ? 1 : ss(0.4, 1, O))})`; // the title grows back as the stats leave, landing on the opening frame
    const val = { total: num(s.km * MI), n: s.done, time: span(s.min), ap: s.seen.size, al: s.airlines };
    for (const q of S) { q.e.style.opacity = R * (1 - ss(0, 0.45, O)); put(q.b, String(val[q.k])); if (q.k !== 'total') put(q.l, val[q.k] === 1 ? q.name.replace(/s$/, '') : q.name); q.e.style.transform = `translate(${lerp(q.x0, q.x1, E)}px,${lerp(q.y0, q.y1, E)}px) scale(${lerp(1, q.s, E)})`; }
    stage.style.setProperty('--end', Math.max(E, I));
  };
  window.TOTAL = T.total; window.INFO = { pace: T.pace, views: T.views.map(v => ({ s: +v.s.toFixed(1), from: v.first?.n, to: v.last?.n, at: v.at })), legs: T.legs.map(l => [l.a + l.b, +l.t0.toFixed(2), +l.t1.toFixed(2)]) };
  window.seek = t => { draw(t); return true; }; draw(0); window.READY = true;
  if (!cap) {
    const size = () => { const k = Math.min(innerWidth / W, innerHeight / H); stage.style.transform = `translate(${(innerWidth - W * k) / 2}px,${(innerHeight - H * k) / 2}px) scale(${k})`; }; size(); addEventListener('resize', size);
    let t0 = performance.now(), held = null; const now = () => (performance.now() - t0) / 1000;
    addEventListener('pointerdown', () => { if (held === null) held = now(); else { t0 = performance.now() - held * 1000; held = null; } }); // tap to pause
    const loop = () => { if (held === null) { if (now() > T.total) t0 = performance.now(); draw(Math.min(now(), T.total)); } requestAnimationFrame(loop); }; loop();
  }
})();
