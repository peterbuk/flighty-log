export const W = 1080, H = 1920, R = Math.PI / 180;
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
export const smoother = x => { x = clamp(x); return x * x * x * (x * (6 * x - 15) + 10); };
// Miller projection, in degrees: close to familiar web maps, without the giant Arctic
export const mY = lat => 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * clamp(lat, -88, 88) * R)) / R;

const vec = (la, lo) => [Math.cos(la * R) * Math.sin(lo * R), Math.sin(la * R), Math.cos(la * R) * Math.cos(lo * R)];
// Great-circle path between two airports. Longitude carries on from lon0, so a trip around the world keeps going.
export function arc(a, b, lon0, bend = true, N = 140) {
  const A = vec(a.lat, a.lon), B = vec(b.lat, b.lon), w = Math.max(1e-4, Math.acos(clamp(A[0] * B[0] + A[1] * B[1] + A[2] * B[2], -1, 1))), P = [];
  let last = lon0;
  for (let i = 0; i <= N; i++) {
    const u = i / N, s = Math.sin(w), p = A.map((v, k) => (Math.sin((1 - u) * w) * v + Math.sin(u * w) * B[k]) / s);
    let lo = Math.atan2(p[0], p[2]) / R; lo += Math.round((last - lo) / 360) * 360; last = lo;
    P.push([lo, mY(Math.asin(clamp(p[1], -1, 1)) / R)]);
  }
  if (bend) { // short hops are nearly straight: a slight bow keeps there-and-back trips apart
    const k = 0.13 * (1 - ss(0.12, 0.5, w)), dx = P[N][0] - P[0][0], dy = P[N][1] - P[0][1];
    P.forEach((p, i) => { const q = 4 * (i / N) * (1 - i / N) * k; p[0] -= dy * q; p[1] += dx * q; });
  }
  const xs = P.map(p => p[0]), ys = P.map(p => p[1]);
  return { P, w, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
    at(u) { const x = clamp(u) * N, i = Math.min(N - 1, Math.floor(x)), f = x - i; return [lerp(P[i][0], P[i + 1][0], f), lerp(P[i][1], P[i + 1][1], f)]; } };
}
export const union = (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
