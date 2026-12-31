import { feature, mesh } from 'topojson-client';
import { geoContains } from 'd3-geo';
import TOPO from 'world-atlas/countries-10m.json';
import LAKES from '../data/lakes.json';
import { W, H, mY, lerp } from './geo.js';

export const PLANE = 'M0-50C4.6-50 6.6-41 6.6-33L6.6-15 45.5 13.5Q49 16 49 20L49 22.5Q49 26 45.6 24.9L6.6 12.6 5.2 33.5 17 42.4Q19 44 19 46.6L19 48Q19 51 16.2 50.2L0 45.6-16.2 50.2Q-19 51-19 48L-19 46.6Q-19 44-17 42.4L-5.2 33.5-6.6 12.6-45.6 24.9Q-49 26-49 22.5L-49 20Q-49 16-45.5 13.5L-6.6-15-6.6-33C-6.6-41-4.6-50 0-50Z';
export const INK = '#26106b';
const SEA = '#e4d9fa', LAND = '#fbf8ff', BORDER = '#d8cbf4', LINES = 'rgba(255,255,255,.34)';
// places you've been: three close neighbours of the same lilac, so borders still read
const TINTS = ['#c9b6f8', '#bdb9f7', '#d5b9f3'];

function shape(g) { // outline in map degrees; rings that cross the date line are unrolled
  const path = new Path2D, box = [1e9, 1e9, -1e9, -1e9], pts = [];
  for (const poly of g.type === 'Polygon' ? [g.coordinates] : g.coordinates) {
    if (poly[0].every(c => c[1] < -60)) continue;
    for (const ring of poly) {
      let last = null, shift = 0;
      ring.forEach((c, i) => { if (last !== null) { if (c[0] - last > 180) shift -= 360; else if (c[0] - last < -180) shift += 360; } last = c[0]; const x = c[0] + shift, y = mY(c[1]); i ? path.lineTo(x, y) : path.moveTo(x, y); box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y); pts.push([x, y]); });
      path.closePath();
    }
  }
  return { path, box, pts };
}

export class FlatMap {
  constructor(canvas, airports, dpr) {
    this.dpr = dpr; canvas.width = W * dpr; canvas.height = H * dpr; this.x = canvas.getContext('2d'); this.plane = new Path2D(PLANE); this.airports = airports;
    this.lands = feature(TOPO, TOPO.objects.countries).features.filter(f => f.geometry).map(f => ({ f, ...shape(f.geometry) }));
    this.lakes = LAKES.map(shape); this.borders = new Path2D;
    for (const l of mesh(TOPO, TOPO.objects.countries, (a, b) => a !== b).coordinates) l.forEach((c, i) => i && Math.abs(c[0] - l[i - 1][0]) < 180 ? this.borders.lineTo(c[0], mY(c[1])) : this.borders.moveTo(c[0], mY(c[1])));
    this.home = {}; let n = 0;
    for (const k in airports) { // which place each airport belongs to; airports built out into the sea take the nearest coast
      const a = airports[k]; let g = this.lands.find(l => l.pts.length && geoContains(l.f, [a.lon, a.lat]));
      if (!g) { let best = 1e9; for (const l of this.lands) for (const p of l.pts) { const d = (p[0] - a.lon) ** 2 + (p[1] - mY(a.lat)) ** 2; if (d < best) { best = d; g = l; } } }
      g.tint ??= TINTS[n++ % TINTS.length]; this.home[k] = g;
    }
  }
  px(X, Y) { const c = this.c; return [c.cx + (X - c.x) * c.s, c.cy - (Y - c.y) * c.s]; }
  wraps(c) { const o = Math.round(c.x / 360) * 360; return [o, o - 360, o + 360]; }
  draw(c, seen, t, all = seen, preview = 0) { // preview: how strongly to show places not visited yet
    this.c = c; const { x, dpr: D } = this, s = c.s; x.setTransform(D, 0, 0, D, 0, 0); x.lineCap = x.lineJoin = 'round'; x.fillStyle = SEA; x.fillRect(0, 0, W, H);
    const first = new Map; for (const [k, at] of seen) { const g = this.home[k]; if (!first.has(g) || at < first.get(g).at) first.set(g, { at, k }); }
    if (preview > 0) { const later = new Map; for (const [k, at] of all) { const g = this.home[k]; if (!first.has(g) && (!later.has(g) || at < later.get(g).at)) later.set(g, { at, k, alpha: preview }); } for (const [g, q] of later) first.set(g, q); }
    const L = c.x - c.cx / s, Rr = c.x + (W - c.cx) / s, T = c.y + c.cy / s, B = c.y - (H - c.cy) / s;
    for (const o of this.wraps(c)) {
      const map = () => x.setTransform(D * s, 0, 0, -D * s, D * (c.cx + (o - c.x) * s), D * (c.cy + c.y * s)), vis = b => b[2] + o > L && b[0] + o < Rr && b[3] > B && b[1] < T;
      map(); x.lineWidth = 0.9 / s; x.fillStyle = x.strokeStyle = LAND; let any = false;
      for (const g of this.lands) if (vis(g.box)) { x.fill(g.path); x.stroke(g.path); any = true; }
      if (!any) continue;
      for (const [g, q] of first) if (vis(g.box)) { // colour spreads out from the airport you landed at
        const a = this.airports[q.k], ax = a.lon, ay = mY(a.lat), far = g.far ??= 1.02 * Math.max(...g.pts.map(p => Math.hypot(((p[0] - ax + 540) % 360) - 180, p[1] - ay))), e = q.alpha ? 1 : Math.min(1, (t - q.at) / 1.3); if (e <= 0) continue;
        x.save(); x.globalAlpha = q.alpha ?? 1; x.clip(g.path); if (e < 1) { x.beginPath(); for (const w of [-360, 0, 360]) { x.moveTo(ax + w + far, ay); x.arc(ax + w, ay, far * (1 - (1 - e) ** 3), 0, 7); } x.clip(); }
        x.fillStyle = g.tint; x.fill(g.path);
        x.setTransform(D, 0, 0, D, 0, 0); const gap = 11, k0 = (((c.cx + (ax + o - c.x) * s + c.cy - (ay - c.y) * s) % gap) + gap) % gap; x.strokeStyle = LINES; x.lineWidth = 2; x.beginPath(); for (let k = k0; k < W + H; k += gap) { x.moveTo(k, 0); x.lineTo(k - H, H); } x.stroke(); x.restore(); map();
      }
      x.strokeStyle = BORDER; x.lineWidth = 1.5 / s; x.stroke(this.borders); x.fillStyle = SEA; for (const l of this.lakes) if (vis(l.box)) x.fill(l.path);
    }
    x.setTransform(D, 0, 0, D, 0, 0);
  }
  line(l, u0, u1, { width, color = INK, dash, alpha = 1 }) {
    if (u1 <= u0 || alpha <= 0) return; const x = this.x, N = l.P.length - 1, n = Math.max(2, Math.ceil((u1 - u0) * N)), mid = (l.box[0] + l.box[2]) / 2, k = Math.round((this.c.x - mid) / 360) * 360;
    x.globalAlpha = alpha; x.lineWidth = width; x.strokeStyle = color; x.setLineDash(dash || []);
    for (const o of [k, k - 360, k + 360]) { const e0 = this.px(l.box[0] + o, 0)[0], e1 = this.px(l.box[2] + o, 0)[0]; if (e1 < -30 || e0 > W + 30) continue; x.beginPath(); for (let i = 0; i <= n; i++) { const p = l.at(lerp(u0, u1, i / n)), q = this.px(p[0] + o, p[1]); i ? x.lineTo(...q) : x.moveTo(...q); } x.stroke(); }
    x.setLineDash([]); x.globalAlpha = 1;
  }
  dot(X, Y, r, fill, ring, rw, alpha = 1) {
    if (alpha <= 0) return; const x = this.x, k = Math.round((this.c.x - X) / 360) * 360; x.globalAlpha = alpha;
    for (const o of [k, k - 360, k + 360]) { const p = this.px(X + o, Y); if (p[0] < -30 || p[0] > W + 30) continue; for (const [R, f] of [[r + rw, ring], [r, fill]]) { x.beginPath(); x.arc(...p, R, 0, 7); x.fillStyle = f; x.fill(); } } x.globalAlpha = 1;
  }
  craft(at, heading, size, alpha) { // the aircraft, pointing along its path
    const x = this.x, p = this.px(...at); if (alpha <= 0) return p;
    x.save(); x.translate(...p); x.rotate(Math.PI / 2 + heading); x.scale(size / 100, size / 100); x.globalAlpha = alpha; x.strokeStyle = '#fff'; x.lineWidth = 16; x.stroke(this.plane); x.fillStyle = INK; x.fill(this.plane); x.restore(); return p;
  }
}
