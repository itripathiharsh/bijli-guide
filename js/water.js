// Water and waste pipes of the wet rooms: where they enter, how they reach each tap, where the waste leaves. A guide for the electrician to stay clear of them; the plumber confirms sizes and slopes.
import { tr } from './lang.js';
import * as C from './core.js';
// height of the inlet, hot water, waste pipe in mm
const TAPS = { sink: [.55, true, 40], shower: [1, true, 50], tub: [.6, true, 50], wc: [.7, false, 110], washer: [.95, false, 50], dishwasher: [.45, false, 40] };
export const isWet = v => v.marks.some(m => TAPS[m.type] && !m.link);
export function waterOf(q) {
  const v = q.view, taps = v.marks.filter(m => TAPS[m.type] && !m.link), out = { cold: [], hot: [], waste: [], entry: null, shaft: false, issues: [], len: { cold: 0, hot: 0, waste: 0, soil: 0 } }; if (!taps.length) return out;
  // Pipes stay below the wires, clear of every electrical box, and out of doors and windows.
  const boxes = [...q.points, ...(q.guests || [])].filter(p => p.placed && !p.host && p.surface === 'wall').map(p => { const b = C.boxOf(v, p.key); return { wall: p.wall, x: p.u - b.hw - .02, y: p.v - b.hh - .02, w: b.hw * 2 + .04, h: b.hh * 2 + .04, key: p.key }; });
  const r = { ...v, marks: v.marks.filter(m => m.type !== 'shower'), voids: [...(v.voids || []), ...boxes] }, y = Math.max(1.9, C.runHeight(v) - .17), P = C.perimeter(v), far = (a, b) => { const d = Math.abs(C.toS(v, a.wall, a.u) - C.toS(v, b.wall, b.u)); return Math.min(d, P - d); }, main = v.marks.find(m => m.type === 'wc' && !m.link) || taps[0], goal = { wall: main.wall, u: main.x + main.w / 2 };
  const shut = (w, u, k) => [...v.marks.filter(m => C.isHole(m)), ...(v.voids || []), ...boxes].some(m => m.wall === w && u > m.x - k && u < m.x + m.w + k), at = [];
  for (let w = 0; w < 4; w++) for (let u = .12; u <= C.wallLen(v, w) - .1; u += .15) if (!shut(w, u, .06)) at.push({ wall: w, u: Math.round(u * 1000) / 1000, v: y, out: !v.outer || v.outer[w].some(([a, b]) => u >= a && u <= b) });
  const best = list => list.sort((a, b) => far(a, goal) - far(b, goal))[0]; out.entry = best(at.filter(p => p.out)) || best(at); if (!out.entry) { out.issues.push(tr("No free wall for the water pipe.", "पानी के पाइप के लिए खाली दीवार नहीं मिली।")); return out; } out.shaft = !out.entry.out;
  const lay = (kind, from, m, k, high, run) => {
    const mid = m.x + m.w / 2, L = C.wallLen(v, m.wall); for (const d of [k, -k, k * 2, -k * 2, k * 4, -k * 4, k * 6, -k * 6]) { const u = Math.round((mid + d) * 1000) / 1000; if (u < .05 || u > L - .05) continue; const segs = C.route(r, from, { wall: m.wall, u, v: high }, run); if (segs) { out[kind].push({ to: m.id, segs: C.onWalls(v, segs) }); out.len[kind] += C.segLen(segs); return; } }
    out.issues.push(tr("No clear way for the water pipe to: {0}.", "पानी के पाइप का साफ़ रास्ता नहीं मिला: {0}।", C.MARKS[m.type].label));
  };
  const heater = q.points.find(p => p.key === 'geyser' && p.placed && !p.host), tank = heater && heater.surface === 'wall' ? [[.27, 0], [-.27, 0], [0, -.2], [0, .2], [.27, -.2], [-.27, -.2]].map(([a, b]) => ({ wall: heater.wall, u: Math.round((heater.u + a) * 1000) / 1000, v: Math.round((heater.v + b) * 1000) / 1000 })).find(p => p.u > .05 && p.u < C.wallLen(v, p.wall) - .05 && C.route(r, out.entry, p, y)) : null;
  for (const m of taps) { const [h, hot] = TAPS[m.type]; lay('cold', out.entry, m, -.07, h, y); if (hot && tank && v.type === 'bathroom') lay('hot', tank, m, .07, h, y - .09); }
  if (tank) { const segs = C.route(r, out.entry, tank, y); if (segs) { out.cold.push({ to: heater.id, segs: C.onWalls(v, segs) }); out.len.cold += C.segLen(segs); } }
  const e = C.toWorld(v, out.entry.wall, out.entry.u, 0); for (const m of taps) { const f = C.foot(v, m), a = [f.x + f.L / 2, f.z + f.W / 2], pts = [a, [e[0], a[1]], [e[0], e[2]]], mm = TAPS[m.type][2], len = Math.abs(a[0] - e[0]) + Math.abs(a[1] - e[2]); out.waste.push({ to: m.id, mm, pts }); out.len[mm === 110 ? 'soil' : 'waste'] += len; }
  return out;
}
const memo = new WeakMap();
export function waterPlan(plan) {
  if (memo.has(plan)) return memo.get(plan); const rooms = new Map(), len = { cold: 0, hot: 0, waste: 0, soil: 0 }, issues = [];
  for (const [id, q] of plan.rooms) if (isWet(q.view)) { const w = waterOf(q); rooms.set(id, w); for (const k in len) len[k] += w.len[k]; for (const text of w.issues) issues.push({ level: 'warn', room: id, text }); if (w.shaft && q.view.type !== 'balcony') issues.push({ level: 'warn', room: id, text: tr("This room has no outside wall. A pipe shaft is required.", "इस कमरे की कोई बाहरी दीवार नहीं है। पाइप के लिए शाफ़्ट चाहिए।") }); }
  const out = { rooms, issues, len: Object.fromEntries(Object.entries(len).map(([k, v]) => [k, Math.ceil(v * 1.1)])) }; memo.set(plan, out); return out;
}
