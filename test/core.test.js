import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/core.js';

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} vs ${b}`);
const mark = (r, type, wall, x, o = {}) => r.marks.push(C.cleanMark(r, { type, wall, x, ...o }));
function bedroom() {
  const r = C.newRoom({ name: 't' });
  mark(r, 'door', 0, .5); mark(r, 'bed', 2, 1); mark(r, 'window', 1, 1); mark(r, 'tv', 0, 2);
  return r;
}
const okStd = () => { const s = C.newStandard(); for (const k in s) s[k].ok = true; return s; };
const byId = (p, id) => p.points.find(q => q.id === id);

test('photo: corners map exactly and invert back', () => {
  const q = [[.1, .2], [.85, .1], [.95, .9], [.05, .8]], h = C.homography(q), inv = C.invert(h);
  [[0, 0], [1, 0], [1, 1], [0, 1]].forEach((p, i) => { const o = C.project(h, ...p); near(o[0], q[i][0]); near(o[1], q[i][1]); });
  const o = C.project(inv, ...C.project(h, .3, .7)); near(o[0], .3); near(o[1], .7);
});
test('photo: crossed, thin or broken corners are refused', () => {
  assert.ok(C.goodCorners([[0, 0], [1, 0], [1, 1], [0, 1]]));
  assert.ok(!C.goodCorners([[0, 0], [1, 1], [1, 0], [0, 1]]));
  assert.ok(!C.goodCorners([[0, 0], [1, 0], [1, .01], [0, .01]]));
  assert.ok(!C.goodCorners([[0, 0], [1, 0], [1, NaN], [0, 1]]));
});
test('room: walls join at the corners and s round-trips', () => {
  const r = C.newRoom({ L: 4, W: 3, H: 3 });
  for (let w = 0; w < 4; w++) assert.deepEqual(C.toWorld(r, w, C.wallLen(r, w), 1), C.toWorld(r, (w + 1) % 4, 0, 1));
  for (let w = 0; w < 4; w++) { const o = C.fromS(r, C.toS(r, w, 1.1)); assert.equal(o.wall, w); near(o.u, 1.1); }
  assert.equal(C.fromS(r, -.5).wall, 3);
});
test('bedroom: every expected point is placed with no errors', () => {
  const p = C.planRoom(bedroom(), okStd());
  assert.deepEqual(p.points.map(q => q.id).sort(), ['ac', 'bedL', 'bedR', 'board', 'fan1', 'light1', 'sock1', 'tv', 'wifi']);
  assert.ok(p.points.every(q => q.placed));
  assert.deepEqual(p.issues, []);
  assert.equal(p.runs.length, p.points.length);
});
test('board goes to the handle side of the door', () => {
  const r = bedroom(); r.marks[0].x = 1.2; r.marks[3].x = 2.5;
  r.marks[0].hinge = 'left'; assert.ok(byId(C.planRoom(r, okStd()), 'board').u > 2.1);
  r.marks[0].hinge = 'right'; assert.ok(byId(C.planRoom(r, okStd()), 'board').u < 1.2);
});
test('board turns the corner when the door is at the end of the wall', () => {
  const r = C.newRoom(); mark(r, 'door', 0, r.L - .9);
  const b = byId(C.planRoom(r, okStd()), 'board');
  assert.equal(b.wall, 1);
});
test('no door means a clear error and no guessed board', () => {
  const r = C.newRoom(), p = C.planRoom(r, okStd());
  assert.ok(!byId(p, 'board').placed);
  assert.ok(p.issues.some(i => i.level === 'error' && /Mark the door/.test(i.text)));
});
test('heavy loads get their own main line, small ones use the board', () => {
  const p = C.planRoom(bedroom(), okStd()), f = Object.fromEntries(p.runs.map(g => [g.id, g.from]));
  assert.equal(f.ac, 'main'); assert.equal(f.board, 'main'); assert.equal(f.light1, 'board'); assert.equal(f.fan1, 'board');
});
test('bathroom: board outside, everything away from the shower', () => {
  const r = C.newRoom({ type: 'bathroom', L: 2.4, W: 1.8, H: 2.7 });
  mark(r, 'door', 0, .2); mark(r, 'shower', 2, .1); mark(r, 'sink', 1, .4);
  const p = C.planRoom(r, okStd());
  assert.ok(byId(p, 'board').outside);
  assert.deepEqual(p.issues.filter(i => i.level === 'error'), []);
  r.moved.geyser = { surface: 'wall', wall: 2, u: 1.35, v: 2 };
  assert.ok(C.planRoom(r, okStd()).issues.some(i => i.id === 'geyser' && /at least .* away/.test(i.text)));
});
test('wet distance is measured round the corner', () => {
  const r = C.newRoom({ type: 'kitchen', L: 3, W: 3 }); mark(r, 'sink', 1, 0);
  assert.match(C.spotProblem(r, 'sock16', 0, 2.8, 1.1), /Sink/);
  assert.equal(C.spotProblem(r, 'sock16', 0, 2, 1.1), null);
});
test('kitchen: sockets above the slab, clear of sink and hob', () => {
  const r = C.newRoom({ type: 'kitchen', L: 3.6, W: 2.7 });
  mark(r, 'door', 0, .2); mark(r, 'counter', 2, 0, { w: 3.6 }); mark(r, 'sink', 2, .1); mark(r, 'hob', 2, 2.8); mark(r, 'fridge', 3, .3); mark(r, 'window', 1, .8);
  const p = C.planRoom(r, okStd());
  assert.deepEqual(p.issues.filter(i => i.level === 'error'), []);
  assert.equal(byId(p, 'k1').wall, 2); assert.ok(byId(p, 'chimney').placed && byId(p, 'fridge').placed);
});
test('safety: MCB bigger than the wire can take is caught', () => {
  const s = C.newStandard();
  for (const k in s) assert.deepEqual(C.checkStandard(s, k), [], k);
  s.ac.wire = 1.5; assert.ok(C.checkStandard(s, 'ac').length);
  s.board.mcb = 16; assert.ok(C.checkStandard(s, 'light').length, 'thin light wire behind a 16A board MCB');
  assert.ok(C.checkStandard(s, 'board').length);
  s.ac.ok = true; assert.equal(C.cleanStandard(s).ac.ok, false, 'an unsafe value cannot arrive approved');
});
test('wire goes round a window, never through it', () => {
  const r = C.newRoom({ L: 5, W: 4, H: 3 }); mark(r, 'window', 0, 2, { w: 1.5 });
  const segs = C.route(r, { wall: 0, u: .5, v: 1.3 }, { wall: 0, u: 2.7, v: .3 });
  assert.ok(segs && !segs.some(s => C.crosses(r, s, C.obstacles(r))));
});
test('wire takes the short way round the room', () => {
  const r = C.newRoom({ L: 4, W: 4, H: 3 });
  const w = C.onWalls(r, C.route(r, { wall: 0, u: .5, v: 1.3 }, { wall: 3, u: 3.5, v: .3 }));
  assert.deepEqual([...new Set(w.map(s => s.wall))].sort(), [0, 3]);
  assert.ok(C.segLen(C.route(r, { wall: 0, u: .5, v: 1.3 }, { wall: 3, u: 3.5, v: .3 })) < 6);
});
test('plaster stays blocked until work, photos, approval are all done; a change cancels the yes', () => {
  const r = bedroom(), s = C.newStandard(); let p = C.planRoom(r, s), g = C.progress(r, p, s);
  assert.equal(g.ready, false); assert.equal(g.reasons.length, 3);
  for (const q of p.points) r.done[q.id] = C.doneKey(q, s);
  for (const w of g.walls) r.walls[w].proof = 'data:image/jpeg;base64,AAAA';
  assert.equal(C.progress(r, p, s).ready, false, 'values not approved yet');
  for (const k in s) s[k].ok = true;
  assert.ok(C.progress(r, p, s).ready);
  r.signed = C.stamp(r, p, s); assert.ok(C.progress(r, p, s).signed);
  r.marks.push(C.cleanMark(r, { type: 'window', wall: 3, x: .2 })); p = C.planRoom(r, s);
  assert.equal(C.progress(r, p, s).signed, false);
  r.moved.bedL = { surface: 'wall', wall: 2, u: .5, v: .6 }; p = C.planRoom(r, s);
  assert.ok(C.progress(r, p, s).left.some(q => q.id === 'bedL'), 'moving a point removes its tick');
});
test('imported files are cleaned', () => {
  const r = C.cleanRoom({ id: '"><b>', type: 'zzz', L: 'x', marks: [{ type: 'constructor' }, { type: 'door', wall: 99, x: -5 }], walls: [{ photo: 'javascript:alert(1)', flat: 'data:image/jpeg;base64,AA"onload=' }], extras: [{ key: 'nope' }] });
  assert.equal(r.id, 'b'); assert.equal(r.type, 'bedroom'); assert.equal(r.L, 3.6); assert.equal(r.marks.length, 1); assert.equal(r.walls[0].photo, null); assert.equal(r.walls[0].flat, null); assert.equal(r.extras.length, 0);
  assert.equal(C.cleanRoom(null), null);
  const b = bedroom(); assert.deepEqual(C.cleanRoom(JSON.parse(JSON.stringify(b))), b, 'a good room survives unchanged');
});
test('1500 random rooms: points are legal, wires are connected and never cross an opening', () => {
  let seed = 7; const R = (a, b) => a + (b - a) * ((seed = (seed * 16807) % 2147483647) / 2147483647);
  let unplaced = 0, total = 0, noRoute = 0;
  for (let n = 0; n < 1500; n++) {
    const type = Object.keys(C.ROOMS)[n % Object.keys(C.ROOMS).length], r = C.newRoom({ type, L: R(2, 7), W: R(1.6, 6), H: R(2.4, 3.6), ac: [0, 1, 1.5, 2][n % 3], geyser: n % 5 > 0 });
    for (const t of C.marksFor(type)) if (t === 'door' || R(0, 1) < .6) mark(r, t, Math.floor(R(0, 4)), R(0, 5), { hinge: R(0, 1) < .5 ? 'left' : 'right' });
    const s = okStd(), pts = C.makePoints(r, s), { runs, failed } = C.makeRuns(r, pts, s), obs = C.obstacles(r);
    for (const p of pts) {
      total++; if (!p.placed) { unplaced++; continue; }
      if (p.surface === 'wall') assert.equal(C.spotProblem(r, p.key, p.wall, p.u, p.v, pts.filter(o => o !== p)), null, `${n} ${p.id}`);
    }
    noRoute += failed.length;
    if (failed.length) { const say = C.findIssues(r, pts, s, failed); for (const id of failed) if (C.doorOf(r)) assert.ok(say.some(i => i.id === id && i.level === 'error'), `${n} ${id} has no wire and nobody is told`); }
    for (const g of runs) {
      const p = pts.find(q => q.id === g.id), src = g.from === 'main' ? C.mainEntry(r) : pts.find(q => q.id === 'board');
      let len = g.ceil ? Math.hypot(g.ceil[0][0] - g.ceil[1][0], g.ceil[0][1] - g.ceil[1][1]) : 0;
      for (const w of g.wallSegs) {
        assert.ok(Math.abs(w.u0 - w.u1) < 1e-6 || Math.abs(w.v0 - w.v1) < 1e-6, 'straight');
        len += Math.abs(w.u0 - w.u1) + Math.abs(w.v0 - w.v1);
        assert.ok(!C.crosses(r, { s: C.toS(r, w.wall, w.u0), v: w.v0, ds: w.u1 - w.u0, dv: w.v1 - w.v0 }, obs.map(o => ({ a: o.a + .01, b: o.b - .01, lo: o.lo + .01, hi: o.hi - .01 }))), `${n} ${g.id} crosses`);
      }
      near(len, g.length, .02);
      const segs = p.surface === 'wall' ? C.route(r, src, p) : null;
      if (segs) { let s0 = C.toS(r, src.wall, src.u), v0 = src.v; const P = C.perimeter(r); for (const q of segs) { near(((q.s - s0) % P + P + P / 2) % P, P / 2, .005); near(q.v, v0, .005); s0 = q.s + q.ds; v0 = q.v + q.dv; } near(((C.toS(r, p.wall, p.u) - s0) % P + P + P / 2) % P, P / 2, .005); near(p.v, v0, .005); }
    }
  }
  console.log(`points ${total}, no legal spot ${unplaced}, no wire path ${noRoute}`);
});
test('shared pipe is counted once', () => {
  const s = (u0, v0, u1, v1) => ({ wall: 0, u0, v0, u1, v1 });
  assert.deepEqual(C.mergeSegs([s(0, 1, 2, 1), s(1.5, 1, 3, 1), s(1, 0, 1, 1), s(1, 1, 1, .5)]), [s(0, 1, 3, 1), s(1, 0, 1, 1)]);
  const r = bedroom(), p = C.planRoom(r, okStd()); assert.ok(p.materials.pipe > 10 && p.materials.pipe < 60, String(p.materials.pipe));
});

test('general sockets are spread round the room, not side by side', () => {
  const std = C.newStandard();
  for (const type of ['hall', 'bedroom']) for (const L of [3, 3.6, 4.5, 6]) for (const W of [3, 4]) for (const hasTv of [false, true]) {
    const r = C.newRoom({ type, L, W });
    r.marks.push(C.cleanMark(r, { type: 'door', wall: 0, x: .3 }), C.cleanMark(r, { type: 'window', wall: 1, x: .8 }));
    if (hasTv) r.marks.push(C.cleanMark(r, { type: 'tv', wall: 2, x: 1 }));
    if (type === 'bedroom') r.marks.push(C.cleanMark(r, { type: 'bed', wall: 2, x: .7 }));
    const low = C.makePoints(r, std).filter(p => ['sock6', 'bedsock', 'tv'].includes(p.key)), ring = C.perimeter(r);
    for (const a of low.filter(p => p.key === 'sock6')) { assert.ok(a.placed); for (const b of low) if (a !== b) {
      const d = Math.abs(C.toS(r, a.wall, a.u) - C.toS(r, b.wall, b.u));
      assert.ok(Math.min(d, ring - d) >= 1.2, `${type} ${L}x${W} tv=${hasTv}: ${a.id} and ${b.id} are ${Math.min(d, ring - d).toFixed(2)} m apart`);
    } }
  }
});

test('no value counts as approved before the supervisor approves it, the main DB included', () => {
  const s = C.newStandard();
  assert.ok('db' in s);
  for (const k in s) assert.equal(C.approved(s, k), false, k);
  s.db.ok = true; assert.equal(C.approved(s, 'db'), true);
  s.fan.ok = true; assert.equal(C.approved(s, 'fan'), false, 'the switchboard is not approved yet');
  s.board.ok = true; assert.equal(C.approved(s, 'fan'), true);
});
