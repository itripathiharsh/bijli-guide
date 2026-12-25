// Which wires share which conduit, and how much conduit of each size that makes. Every run carries phase, neutral and earth.
import { tr } from './lang.js';
export const SIZES = [20, 25, 32, 40, 50], CORES = 3;
// How many wires of one size fit in a conduit so that they still pull through. Starting values only: tables differ, so the supervisor can change those for 20 and 25 mm.
const START = { 20: { 1: 6, 1.5: 5, 2.5: 4, 4: 3, 6: 2 }, 25: { 1: 12, 1.5: 10, 2.5: 8, 4: 6, 6: 5, 10: 3 }, 32: { 1: 18, 1.5: 14, 2.5: 12, 4: 10, 6: 8, 10: 5, 16: 3 }, 40: { 1: 30, 1.5: 24, 2.5: 20, 4: 16, 6: 13, 10: 9, 16: 6, 25: 4, 35: 3 }, 50: { 1: 48, 1.5: 38, 2.5: 32, 4: 26, 6: 20, 10: 14, 16: 10, 25: 6, 35: 5 } };
export const EDIT = { 20: [1.5, 2.5, 4], 25: [1.5, 2.5, 4] };
let fit = structuredClone(START);
export const cleanFill = x => { const out = {}; for (const s in EDIT) for (const w of EDIT[s]) { const n = Math.round(+x?.[s]?.[w]); if (n >= CORES && n <= 30 && n !== START[s][w]) (out[s] ??= {})[w] = n; } return out; };
export function setFill(x) { fit = structuredClone(START); const c = cleanFill(x); for (const s in c) Object.assign(fit[s], c[s]); }
export const holds = (size, wire) => fit[size]?.[wire] || 0;
// The smallest conduit for a bunch of wires: [[sq mm, number], ...]. Each wire takes its share of the space.
export function sizeFor(wires) {
  for (const s of SIZES) if (wires.reduce((t, [w, n]) => t + n / (holds(s, w) || 1e-9), 0) <= 1 + 1e-9) return s;
  return SIZES.at(-1);
}
// Walks several sets of wall pieces over each other: length used by at least one, and by two or more.
export function cover(sets) {
  const lines = new Map(); let any = 0, both = 0, parts = 0;
  sets.forEach((segs, i) => { for (const s of segs) { const up = Math.abs(s.u0 - s.u1) < 1e-6, at = up ? s.u0 : s.v0, a = up ? s.v0 : s.u0, b = up ? s.v1 : s.u1, k = `${s.room}|${s.wall}|${up}|${Math.round(at * 1000)}`; if (Math.abs(a - b) < 1e-6) continue; if (!lines.has(k)) lines.set(k, []); lines.get(k).push([Math.min(a, b), Math.max(a, b), i]); } });
  for (const l of lines.values()) {
    const cuts = [...new Set(l.flatMap(([a, b]) => [a, b]))].sort((a, b) => a - b); let open = false;
    for (let i = 1; i < cuts.length; i++) { const mid = (cuts[i] + cuts[i - 1]) / 2, n = new Set(l.filter(([a, b]) => a < mid && b > mid).map(x => x[2])).size, d = cuts[i] - cuts[i - 1]; if (n) { any += d; if (!open) parts++; } if (n > 1) both += d; open = n > 0; }
  }
  return { any, both, parts };
}
// Bunches that run together are pulled through one conduit while they fit in a 25 mm one; the pair sharing the longest way is joined first.
function pack(items) {
  const G = items.map(i => ({ items: [i], wires: [...i.wires] })), near = new Map(), key = (a, b) => a.n + '|' + b.n; let n = 0; for (const g of G) g.n = n++;
  const shared = (a, b) => { const k = key(a, b); if (!near.has(k)) { const flat = g => g.items.flatMap(i => i.segs); near.set(k, cover([flat(a), flat(b)]).both); } return near.get(k); };
  for (;;) {
    let best = null, top = .5;
    for (let i = 0; i < G.length; i++) for (let j = i + 1; j < G.length; j++) { if (sizeFor([...G[i].wires, ...G[j].wires]) > 25) continue; const s = shared(G[i], G[j]); if (s > top) { top = s; best = [i, j]; } }
    if (!best) return G; const [i, j] = best, b = G.splice(j, 1)[0], a = G.splice(i, 1)[0]; G.push({ n: n++, items: [...a.items, ...b.items], wires: [...a.wires, ...b.wires] });
  }
}
function measure(g, by) {
  const put = (s, m) => { if (m > 0) by[s] = (by[s] || 0) + m; }, size = sizeFor(g.wires), c = cover(g.items.map(i => i.segs)); let single = 0, len = c.any, bends = Math.max(0, c.parts - 1);
  put(size, c.both); for (const i of g.items) { const own = cover([i.segs]).any, s = sizeFor(i.wires); i.own = own; if (g.items.length === 1) put(s, own); if (i.ceil) { put(s, i.ceil); len += i.ceil; bends++; } }
  // What is left after the shared way belongs to single runs, at their own smaller size.
  if (g.items.length > 1) { single = c.any - c.both; put(Math.max(...g.items.map(i => sizeFor(i.wires))), single); }
  return { size, len, bends };
}
const flatDist = c => (c ? Math.hypot(c[0][0] - c[1][0], c[0][1] - c[1][1]) : 0), inRoom = (room, segs) => segs.map(s => ({ ...s, room }));
// All conduits of a planned house.
export function pipesOf(plan) {
  const list = [], by = {}, rooms = new Map(); let bends = 0; const add = (kind, room, items) => { for (const g of pack(items)) { const mine = {}, m = measure(g, mine); for (const s in mine) { by[s] = (by[s] || 0) + mine[s]; if (kind === 'board') { const r = rooms.get(room) || rooms.set(room, {}).get(room); r[s] = (r[s] || 0) + mine[s]; } } bends += m.bends; list.push({ kind, room, size: m.size, len: m.len, runs: g.items.map(i => i.id), wires: g.wires }); } };
  const skip = new Set();
  for (const [id, q] of plan.rooms) {
    const out = plan.trunks.get(id)?.out || []; for (const l of out) skip.add(l.key);
    add('board', id, q.runs.filter(g => g.from === 'board').map(g => ({ id: g.id, wires: [[g.wire, CORES]], ceil: flatDist(g.ceil), segs: [...out.flatMap(l => inRoom(l.room, l.wallSegs)), ...inRoom(id, g.wallSegs)] })));
  }
  const ways = new Map(plan.circuits.map(c => [c.id, { id: c.id, wires: [[c.wire, CORES]], ceil: 0, segs: [] }]));
  for (const [id, q] of plan.rooms) {
    for (const t of q.transit) if (t.from !== 'supply' && !(t.from === 'board' && skip.has(t.key))) for (const c of t.circuits) ways.get(c)?.segs.push(...inRoom(id, t.wallSegs));
    for (const g of q.runs) if (g.from === 'main') for (const c of plan.circuits) if (g.id === 'board' ? c.key === 'board' && c.pts.some(p => p.room === id) : c.pts.some(p => p.room === id && p.id === g.id)) ways.get(c.id).segs.push(...inRoom(id, g.wallSegs));
  }
  for (const b of plan.boxes) add('main', b.room, plan.circuits.filter(c => c.floor === b.floor).map(c => ways.get(c.id)).filter(w => w.segs.length));
  const cores = plan.supply.phase === 3 ? 5 : 3, big = (id, wire, len, room) => { const w = [[wire, cores]], s = sizeFor(w); by[s] = (by[s] || 0) + len; bends += 4; list.push({ kind: 'supply', room, size: s, len, runs: [id], wires: w }); };
  if (plan.service) big('SUP', plan.supply.wire, plan.service.len, plan.boxes[0].room); for (const b of plan.boxes) if (b.sub) big('F' + b.floor, b.sub.wire, b.sub.len, b.room);
  for (const o of [by, ...rooms.values()]) for (const s in o) o[s] = Math.ceil(o[s] * 1.1);
  return { list, by, bends, total: Object.values(by).reduce((a, b) => a + b, 0), room: id => rooms.get(id) || {}, way: id => { const w = ways.get(id); return w ? cover([w.segs]).any : 0; } };
}
export const pipeName = s => tr("Conduit {0} mm", "पाइप {0} mm", s);
