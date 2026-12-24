import { tr, two, lazy } from './lang.js';
// The plot: its outline, hand-drawn or typed, and whether a room lies inside it. Metres, x right, z down the page.
const r3 = x => Math.round(x * 1000) / 1000, WALL = .15, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const SHAPES = lazy({
  rect: { label: two("Rectangle", "आयताकार"), pts: [[0, 0], [1, 0], [1, 1], [0, 1]] },
  L: { label: two("L shape", "L आकार"), pts: [[0, 0], [.6, 0], [.6, .4], [1, .4], [1, 1], [0, 1]] },
  T: { label: two("T shape", "T आकार"), pts: [[0, 0], [1, 0], [1, .5], [.75, .5], [.75, 1], [.25, 1], [.25, .5], [0, .5]] },
  U: { label: two("U shape", "U आकार"), pts: [[0, 0], [.35, 0], [.35, .4], [.65, .4], [.65, 0], [1, 0], [1, 1], [0, 1]] },
  slant: { label: two("Slanted", "तिरछा"), pts: [[.2, 0], [1, 0], [1, 1], [0, 1]] },
});
export const scaleTo = (pts, L, W) => { const b = box(pts); return pts.map(([x, z]) => [r3((x - b.x) / b.L * L), r3((z - b.z) / b.W * W)]); };
export function box(pts) { const X = pts.map(p => p[0]), Z = pts.map(p => p[1]), x = Math.min(...X), z = Math.min(...Z); return { x, z, L: Math.max(...X) - x, W: Math.max(...Z) - z }; }
export const area = pts => Math.abs(pts.reduce((t, p, i) => { const q = pts[(i + 1) % pts.length]; return t + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
export const edge = (pts, i) => { const a = pts[i], b = pts[(i + 1) % pts.length], dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz); return { a, b, dx, dz, len }; };
export function within(pts, x, z) { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [a, b] = pts[i], [p, q] = pts[j]; if (b > z !== q > z && x < (p - a) * (z - b) / (q - b) + a) c = !c; } return c; }
const side = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const cuts = (a, b, c, d) => side(a, b, c) * side(a, b, d) < -1e-9 && side(c, d, a) * side(c, d, b) < -1e-9;
// A usable outline: 3 to 24 corners, no wall shorter than a foot, lines never cross, at least 80 sq ft.
export function plotProblem(pts) {
  const n = pts.length; if (n < 3) return tr("At least 3 corners are required", "कम से कम 3 कोने चाहिए");
  for (let i = 0; i < n; i++) { if (edge(pts, i).len < .3) return tr("Two corners are too close together", "दो कोने बहुत पास हैं"); for (let j = i + 2; j < n; j++) if ((j + 1) % n !== i && cuts(pts[i], pts[(i + 1) % n], pts[j], pts[(j + 1) % n])) return tr("The sides cross each other", "भुजाएँ एक-दूसरे को काट रही हैं"); }
  return area(pts) < 7.4 ? tr("The plot is too small", "प्लॉट बहुत छोटा है") : null;
}
// Is the room inside, with space left for the outer wall?
export function inside(pts, r, pad = WALL - .03) {
  const x = r.x - pad, z = r.z - pad, X = r.x + r.L + pad, Z = r.z + r.W + pad, c = [[x, z], [X, z], [X, Z], [x, Z]], e = .004;
  if (![[x + e, z + e], [X - e, z + e], [X - e, Z - e], [x + e, Z - e]].every(p => within(pts, ...p))) return false;
  return !pts.some(([a, b], i) => (a > x + e && a < X - e && b > z + e && b < Z - e) || c.some((p, k) => cuts(p, c[(k + 1) % 4], [a, b], pts[(i + 1) % pts.length])));
}
// Type a wall's length: the wall grows from its first corner and the next wall moves along, so square corners stay square.
export function setEdge(pts, i, len) {
  const n = pts.length, { dx, dz, len: l } = edge(pts, i), k = (len - l) / l, out = pts.map(p => [...p]), move = j => { out[j][0] = r3(out[j][0] + dx * k); out[j][1] = r3(out[j][1] + dz * k); }, next = edge(pts, (i + 1) % n);
  move((i + 1) % n); if (n > 3 && Math.abs(dx * next.dx + dz * next.dz) < .1 * l * next.len) move((i + 2) % n); return out;
}
// Slide a whole wall sideways.
export function pushEdge(pts, i, x, z) { const { dx, dz, len } = edge(pts, i), nx = -dz / len, nz = dx / len, d = x * nx + z * nz, out = pts.map(p => [...p]); for (const j of [i, (i + 1) % pts.length]) { out[j][0] = r3(out[j][0] + nx * d); out[j][1] = r3(out[j][1] + nz * d); } return out; }
// A dragged corner lines up with its neighbours when close, else sits on a 3 inch grid.
export function dragCorner(pts, i, x, z, reach = .3) {
  const n = pts.length, by = [pts[(i + 1) % n], pts[(i + n - 1) % n]], fit = (v, k) => { const hit = by.map(p => p[k]).sort((a, b) => Math.abs(a - v) - Math.abs(b - v))[0]; return Math.abs(hit - v) < reach ? hit : r3(Math.round(v / .0762) * .0762); };
  return pts.map((p, j) => (j === i ? [fit(x, 0), fit(z, 1)] : [...p]));
}
export const addCorner = (pts, i) => { const { a, b } = edge(pts, i); return [...pts.slice(0, i + 1).map(p => [...p]), [r3((a[0] + b[0]) / 2), r3((a[1] + b[1]) / 2)], ...pts.slice(i + 1).map(p => [...p])]; };
// A finger line becomes clean straight walls: few corners, nearly straight or square lines made exactly so, fitted to the plot size.
export function tidy(line, L, W) {
  const b = box(line), S = Math.max(b.L, b.W), P = line.filter((p, i) => !i || Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) > S * .004); if (P.length < 3 || Math.min(b.L, b.W) < S * .08) return null;
  const thin = a => { if (a.length < 3) return a; const p = a[0], q = a.at(-1), l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1e-9; let k = 0, top = 0; a.forEach((c, i) => { const d = Math.abs(side(p, q, c)) / l; if (d > top) { top = d; k = i; } }); return top > S * .055 ? [...thin(a.slice(0, k + 1)).slice(0, -1), ...thin(a.slice(k))] : [p, q]; };
  const far = P.reduce((m, p, i) => (Math.hypot(p[0] - P[0][0], p[1] - P[0][1]) > Math.hypot(P[m][0] - P[0][0], P[m][1] - P[0][1]) ? i : m), 0);
  let c = [...thin(P.slice(0, far + 1)).slice(0, -1), ...thin([...P.slice(far), P[0]]).slice(0, -1)].map(p => [...p]);
  const dir = e => { const t = Math.atan2(Math.abs(e.dz), Math.abs(e.dx)) * 57.3; return t < 20 ? 'h' : t > 70 ? 'v' : ''; };
  for (let again = true; again && c.length > 3;) {
    again = false; for (let i = 0; i < c.length; i++) if (edge(c, i).len < S * .07) { const j = (i + 1) % c.length; c[i] = [(c[i][0] + c[j][0]) / 2, (c[i][1] + c[j][1]) / 2]; c.splice(j, 1); again = true; break; }
    if (!again) for (let i = 0; i < c.length; i++) { const j = (i + 1) % c.length, d = dir(edge(c, i)); if (d && d === dir(edge(c, j))) { c.splice(j, 1); again = true; break; } }
  }
  const t = c.map((_, i) => dir(edge(c, i))); t.forEach((d, i) => { const j = (i + 1) % c.length, k = d === 'h' ? 1 : 0; if (d) c[i][k] = c[j][k] = (c[i][k] + c[j][k]) / 2; });
  if (c.length < 3 || side(c[0], c[1], c[2]) === 0) return null; c = scaleTo(c, L, W); return plotProblem(c) ? null : c;
}
export function cleanPlot(x) {
  if (!x || !Array.isArray(x.pts)) return null; const pts = x.pts.slice(0, 24).map(p => [r3(clamp(+p?.[0] || 0, -200, 200)), r3(clamp(+p?.[1] || 0, -200, 200))]);
  return plotProblem(pts) ? null : { pts, front: clamp(Math.round(+x.front || 0), 0, 3) };
}
