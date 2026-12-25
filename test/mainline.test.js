// One main wiring logic through the whole house: meter -> main DB -> floor DBs -> switchboards -> every point. And the water pipes stay out of its way.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
import * as H from '../js/house.js';
import * as S from '../js/shape.js';
import * as Y from '../js/layout.js';
import * as A from '../js/advise.js';
import { waterPlan } from '../js/water.js';
const FT = C.FT, STD = () => { const s = C.newStandard(); for (const k in s) s[k].ok = true; return s; }, dist = (a, b) => Math.hypot(...a.map((x, i) => x - b[i]));
function built(floors, front, seed) {
  const want = []; let n = 0; const add = (type, L, W, floor) => want.push({ id: 'r' + n++, type, name: '', L: L * FT, W: W * FT, floor, near: '' });
  for (let f = 0; f < floors; f++) { if (!f) { add('hall', 15, 13, 0); add('kitchen', 10, 8, 0); } else add('hall', 13, 11, f); add('bedroom', 12, 11, f); add('bathroom', 7, 6, f); }
  const h = H.newHouse({ step: 6, floors, plot: { pts: S.scaleTo(S.SHAPES.rect.pts, 34 * FT, 42 * FT), front }, want, seed }), { rooms } = Y.build(h);
  for (const r of rooms) for (const t of { kitchen: ['counter', 'sink', 'hob', 'otg', 'micro'], bathroom: ['shower', 'wc', 'sink'], bedroom: ['bed'] }[r.type] || []) { const m = A.autoPlace(H.views(h, rooms).V.get(r.id), t); if (m) r.marks.push(m); }
  for (const r of rooms) if (r.type === 'bathroom') r.geyser = true; return { h, rooms };
}
const houses = [...Object.keys(H.TEMPLATES).map(k => [k, H.fromTemplate(k)]), ...[1, 2, 3].flatMap(f => [0, 1, 2, 3].map(front => [`${f} floors, road ${front}`, built(f, front, front + 1)]))].map(([name, { h, rooms }]) => [name, H.planHouse(h, rooms, STD())]);
const world = (p, q) => q.pts.map(a => { const v = p.V.get(q.room); return [a[0] + v.x, a[1] + v.floor * 3.1, a[2] + v.z]; });

test('every point can be followed back to the main DB, without a gap', () => {
  for (const [name, p] of houses) for (const c of p.circuits) {
    const lines = H.flow(p, c.id), box = p.boxes.find(b => b.floor === c.floor), from = C.toWorld(p.V.get(box.room), box.spot.wall, box.spot.u, box.spot.v);
    for (const q of c.pts) { const t = p.rooms.get(q.room).points.find(o => o.id === q.id); if (t.placed && !t.host && q.id !== 'board') assert.ok(lines.some(l => l.to?.room === q.room && l.to.id === q.id), `${name} ${c.id} ${q.id}: not linked`); }
    for (const l of lines) {
      const P = l.pieces.map(x => world(p, x)); for (let i = 1; i < P.length; i++) assert.ok(dist(P[i][0], P[i - 1].at(-1)) < .4, `${name} ${c.id}: gap ${dist(P[i][0], P[i - 1].at(-1))}`);
      if (l.from === 'db') { const v = p.V.get(l.pieces[0].room), a = l.pieces[0].pts[0]; assert.equal(l.pieces[0].room, box.room, name); assert.ok(dist(a, from) < .05, `${name} ${c.id} does not start at the DB of ${v.title}`); }
    }
  }
});
test('the main line: meter outside near the main door, to the main DB, and up to the DB of every floor', () => {
  let risers = 0, uppers = 0;
  for (const [name, p] of houses) {
    const s = p.service; assert.ok(s, `${name}: no main line`); const v = p.V.get(s.meter.room), m = s.meter; assert.ok(v.mainDoor, name); assert.ok(v.outer[m.wall].some(([a, b]) => m.u > a && m.u < b), `${name}: meter not on an outside wall`); assert.ok(!v.marks.some(o => C.isHole(o) && o.wall === m.wall && m.u > o.x && m.u < o.x + o.w), `${name}: meter in an opening`);
    const l = H.flow(p, 'SUP')[0].pieces, b = p.boxes.find(o => o.floor === 0); assert.ok(dist(l.at(-1).pts.at(-1), C.toWorld(p.V.get(b.room), b.spot.wall, b.spot.u, b.spot.v)) < .05, `${name}: main line misses the main DB`);
    assert.ok(s.len > .5 && s.len < 60 && s.drop < 3 && s.wire >= 4, name);
    for (const f of p.boxes.filter(o => o.floor > 0)) {
      uppers++; if (!f.riser) { assert.ok(p.issues.some(i => /shaft/.test(i.text)), `${name}: silent`); continue; } risers++; const r = f.riser, A = p.V.get(r.a), B = p.V.get(r.b), a = C.toWorld(A, r.from.wall, r.from.u, 0), c = C.toWorld(B, r.to.wall, r.to.u, 0);
      assert.equal(B.floor, A.floor + 1); assert.ok(Math.hypot(a[0] + A.x - c[0] - B.x, a[2] + A.z - c[2] - B.z) < .3, `${name}: riser is not straight up`); assert.ok(!['bathroom', 'balcony'].includes(A.type) && !['bathroom', 'balcony'].includes(B.type), name);
      const P = H.flow(p, 'F' + f.floor)[0].pieces, end = C.toWorld(p.V.get(f.room), f.spot.wall, f.spot.u, f.spot.v); assert.ok(dist(P.at(-1).pts.at(-1), end) < .05, `${name}: riser misses the DB`); assert.equal(P[0].room, p.boxes[0].room); assert.ok(f.sub.len > 3);
    }
    for (const q of p.rooms.values()) for (const t of q.transit) for (const w of t.wallSegs) assert.ok(!C.crosses(q.view, { s: C.toS(q.view, w.wall, w.u0), v: w.v0, ds: w.u1 - w.u0, dv: w.v1 - w.v0 }, C.obstacles(q.view)), `${name}: main line through an opening`);
  }
  assert.ok(uppers >= 13 && risers === uppers, `${risers} of ${uppers} floors reached`);
});
test('water: each tap is supplied, pipes keep clear of openings and of every electrical box, and run below the wires', () => {
  let taps = 0, hot = 0;
  for (const [name, p] of houses) for (const [id, w] of waterPlan(p).rooms) {
    const q = p.rooms.get(id), v = q.view, own = v.marks.filter(m => !m.link && ['sink', 'shower', 'tub', 'wc', 'washer', 'dishwasher'].includes(m.type)); taps += own.length; hot += w.hot.length; assert.ok(w.entry, `${name} ${v.title}`); assert.equal(w.waste.length, own.length);
    for (const m of own) assert.ok(w.cold.some(o => o.to === m.id), `${name} ${v.title}: ${m.type} without water. ${w.issues}`);
    const holes = v.marks.filter(C.isHole), el = [...q.points, ...q.guests].filter(o => o.placed && !o.host && o.surface === 'wall').map(o => { const b = C.boxOf(v, o.key); return { wall: o.wall, x: o.u - b.hw, y: o.v - b.hh, w: b.hw * 2, h: b.hh * 2, key: o.key }; });
    for (const l of [...w.cold, ...w.hot]) for (const s of l.segs) for (const o of [...holes, ...el]) assert.ok(!(s.wall === o.wall && Math.max(s.u0, s.u1) > o.x + .005 && Math.min(s.u0, s.u1) < o.x + o.w - .005 && Math.max(s.v0, s.v1) > o.y + .005 && Math.min(s.v0, s.v1) < o.y + o.h - .005), `${name} ${v.title}: pipe across ${o.key || o.type}`);
    for (const l of [...w.cold, ...w.hot]) for (const s of l.segs) assert.ok(Math.max(s.v0, s.v1) < C.runHeight(v), `${name}: pipe above the wires`);
  }
  assert.ok(taps > 50 && hot > 20);
});
test('ready-made houses: nothing blocks a door, each bathroom has a commode, OTG and microwave get a 16A socket each', () => {
  for (const [name, p] of houses.slice(0, 3)) for (const v of p.V.values()) { for (const m of v.marks) if (C.isItem(m) && !m.link) assert.equal(C.itemProblem(v, m), null, `${name} ${v.title} ${m.type}`); if (v.type === 'bathroom') assert.ok(v.marks.some(m => m.type === 'wc'), name); }
  let near = 0; for (const T of Object.keys(H.TEMPLATES)) for (const list of [['otg'], ['micro'], ['otg', 'micro']]) {
    const { h, rooms } = H.fromTemplate(T), k = rooms.find(r => r.type === 'kitchen'); for (const t of list) { const m = A.autoPlace(H.views(h, rooms).V.get(k.id), t); if (m) k.marks.push(m); }
    const q = H.planHouse(h, rooms, STD()).rooms.get(k.id), own = ['otg', 'micro'].map(t => k.marks.find(o => o.type === t)).filter(Boolean);
    own.forEach((m, i) => { const p = q.points.find(o => o.id === 'k' + (i + 1)); assert.ok(p.placed); const gap = p.wall === m.wall ? Math.max(m.x - p.u, p.u - m.x - m.w, 0) : 9; if (gap < .45) near++; else assert.match(p.why, /No safe place/, `${T} ${m.type}: far away without saying so`); });
  }
  assert.ok(near >= 8, `${near} sockets beside their oven`);
});
