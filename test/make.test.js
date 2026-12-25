import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
import * as H from '../js/house.js';
import * as S from '../js/shape.js';
import * as Y from '../js/layout.js';
import * as A from '../js/advise.js';
const FT = C.FT, std = () => { const s = C.newStandard(); for (const k in s) s[k].ok = true; return s; };
const plot = (k, L, W, front = 2) => ({ pts: S.scaleTo(S.SHAPES[k].pts, L * FT, W * FT), front });
const want = (...a) => a.map(([type, L, W, floor = 0, near = ''], i) => ({ id: 'r' + i, type, name: '', L: L * FT, W: W * FT, floor, near }));
const BHK2 = () => want(['hall', 16, 13], ['kitchen', 10, 8], ['bedroom', 12, 11], ['bedroom', 11, 11], ['bathroom', 7, 5], ['bathroom', 7, 5]);

test('plot shapes: every ready shape is usable, area and inside check are right', () => {
  for (const k in S.SHAPES) assert.equal(S.plotProblem(plot(k, 30, 40).pts), null, k);
  const p = plot('rect', 30, 40).pts; assert.ok(Math.abs(S.area(p) - 1200 * FT * FT) < .05);
  assert.ok(S.inside(p, { x: .15, z: .15, L: 3, W: 3 })); assert.ok(!S.inside(p, { x: 0, z: .15, L: 3, W: 3 })); assert.ok(!S.inside(p, { x: 8, z: .15, L: 3, W: 3 }));
  const l = plot('L', 30, 40).pts, b = S.box(l); assert.ok(!S.inside(l, { x: b.L * .45, z: .2, L: b.L * .4, W: 2 }), 'room across the cut-out corner');
  assert.ok(!S.inside(plot('U', 40, 40).pts, { x: .3, z: 1, L: 11.5, W: 2 }), 'room across the U');
});
test('plot editing: typed length keeps square corners, dragged corner lines up, crossing lines are refused', () => {
  const p = S.setEdge(plot('rect', 30, 40).pts, 0, 12); assert.ok(Math.abs(p[1][0] - 12) < .01 && Math.abs(p[2][0] - 12) < .01 && p[3][0] === 0);
  assert.equal(S.dragCorner(p, 1, 11, .2)[1][1], 0); assert.match(S.plotProblem([[0, 0], [5, 5], [5, 0], [0, 5]]), /cross/); assert.equal(S.addCorner(p, 0).length, 5);
  const q = S.pushEdge(p, 1, 1, .4); assert.ok(Math.abs(q[1][0] - 13) < .01 && Math.abs(q[2][0] - 13) < .01 && q[1][1] === 0);
});
test('hand drawing: a shaky line becomes the shape that was meant', () => {
  const draw = (k, shake, from = 0) => { const pts = S.SHAPES[k].pts.map(([x, z]) => [x * 100, z * 120]), out = []; let s = 3; const n = () => ((s = (s * 16807) % 2147483647) / 2147483647 - .5) * shake; pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; for (let t = 0; t < 1; t += .04) out.push([p[0] + (q[0] - p[0]) * t + n(), p[1] + (q[1] - p[1]) * t + n()]); }); return [...out.slice(from), ...out.slice(0, from)]; };
  for (const [k, n] of [['rect', 4], ['L', 6], ['T', 8], ['U', 8], ['slant', 4]]) for (const from of [0, 9, 31]) { const p = S.tidy(draw(k, 4, from), 9, 12); assert.ok(p, `${k} ${from}`); assert.equal(p.length, n, `${k} ${from}`); const b = S.box(p); assert.ok(Math.abs(b.L - 9) < .01 && Math.abs(b.W - 12) < .01); }
  assert.equal(S.tidy([[0, 0], [1, 1]], 9, 9), null); assert.equal(S.tidy(Array.from({ length: 40 }, (_, i) => [i, 0]), 9, 9), null);
});
test('a normal 2 BHK fits a 30x40 plot, connected, with a main door on the road side', () => {
  for (const front of [0, 1, 2, 3]) for (const seed of [1, 2, 3]) {
    const h = H.newHouse({ step: 2, plot: plot('rect', 30, 40, front), want: BHK2(), seed }), { rooms, left } = Y.build(h), p = H.planHouse(h, rooms, std()); assert.equal(left.length, 0);
    assert.deepEqual(p.notes.filter(n => n.level === 'error'), [], `front ${front} seed ${seed}`); const hall = p.V.get('r0'); assert.equal(hall.marks.find(m => m.id === hall.mainDoor).wall, front);
    const kids = rooms.filter(r => r.type === 'bathroom').map(r => p.V.get(p.V.get(r.id).parent).type).sort(); assert.equal(kids.filter(t => t === 'bedroom').length >= 1, true, 'one attached bathroom');
  }
});
test('the person\'s wish is kept: this bathroom with that bedroom', () => { const w = BHK2(); w[5].near = 'r3'; const h = H.newHouse({ plot: plot('rect', 32, 40), want: w }), { rooms } = Y.build(h), p = H.planHouse(h, rooms, std()); assert.equal(p.V.get('r5').parent, 'r3'); });
test('odd plots: L, T, U, slanted; rooms stay inside and never overlap', () => {
  for (const k of ['L', 'T', 'U', 'slant']) { const h = H.newHouse({ plot: plot(k, 42, 48), want: BHK2() }), { rooms, left } = Y.build(h); assert.equal(left.length, 0, k); for (const r of rooms) { assert.ok(S.inside(h.plot.pts, r), k); assert.equal(H.clashes(rooms, r).length, 0); } assert.deepEqual(H.planHouse(h, rooms, std()).notes.filter(n => n.level === 'error'), [], k); }
});
test('too much for the plot: said clearly, and shrinking on request makes it fit', () => {
  const h = H.newHouse({ plot: plot('rect', 24, 26), want: BHK2() }), a = Y.build(h); assert.ok(a.left.length); assert.match(H.planHouse(h, a.rooms, std()).notes.map(n => n.text).join(), /plot boundary/);
  const b = Y.build(h, new Map(), { shrink: true }); assert.equal(b.left.length, 0); assert.ok(b.scale < 1 && b.scale >= .7);
});
test('two floors: stairs stand on top of each other', () => {
  const h = H.newHouse({ floors: 2, plot: plot('rect', 32, 42), want: [...BHK2(), ...want(['bedroom', 12, 11, 1], ['bedroom', 11, 11, 1], ['bathroom', 7, 5, 1], ['balcony', 10, 4, 1]).map(w => ({ ...w, id: 'u' + w.id }))] }), { rooms, left } = Y.build(h); assert.equal(left.length, 0);
  const st = rooms.filter(r => r.type === 'stairs'); assert.equal(st.length, 2); assert.deepEqual([st[0].x, st[0].z, st[0].L, st[0].W], [st[1].x, st[1].z, st[1].L, st[1].W]); assert.deepEqual(H.planHouse(h, rooms, std()).notes.filter(n => n.level === 'error').map(n => n.text), []);
});
test('arranging again keeps the furniture and doors a person set by hand', () => {
  const h = H.newHouse({ plot: plot('rect', 30, 40), want: BHK2() }), a = Y.build(h).rooms, bed = a[2]; bed.marks.push(C.cleanMark(bed, { type: 'bed', wall: 0, x: .5 })); const b = Y.build(h, new Map(a.map(r => [r.id, r]))).rooms; assert.ok(b[2].marks.some(m => m.type === 'bed'));
  const d = a[2].marks.length; Y.autoDoors(h, a); Y.autoDoors(h, a); assert.ok(Math.abs(a[2].marks.length - d) <= 1, 'doors do not pile up');
});
test('reshape: what is on a wall stays at the same spot of the house', () => {
  const r = C.newRoom({ x: 2, z: 3, L: 4, W: 3 }); for (let w = 0; w < 4; w++) r.marks.push(C.cleanMark(r, { type: 'window', wall: w, x: 1.2, w: .6 })); const at = r.marks.map(m => H.along(r, m.wall, m.x + .3)); H.reshape(r, { x: 1.5, z: 2.6, L: 4.9, W: 3.8 }); r.marks.forEach((m, i) => assert.ok(Math.abs(H.along(r, m.wall, m.x + .3) - at[i]) < .002));
});
test('appliances: everything asked for finds a sensible free place, and dragging keeps it in the room', () => {
  const h = H.newHouse({ plot: plot('rect', 34, 42), want: BHK2() }), { rooms } = Y.build(h);
  for (const r of rooms) for (const k of A.asks(r.type).slice(0, 5)) { if (A.FIXED[k]) continue; const v = H.views(h, rooms).V.get(r.id), m = A.autoPlace(v, k); assert.ok(m, `${r.type} ${k}`); assert.equal(C.itemProblem(v, m), null); r.marks.push(m); }
  const k = rooms[1], v = H.views(h, rooms).V.get(k.id), slab = k.marks.find(m => m.type === 'counter'), sink = k.marks.find(m => m.type === 'sink'); assert.equal(sink.wall, slab.wall); const seat = r => r.marks.find(m => ['bed', 'sofa'].includes(m.type)), tv = r => r.marks.find(m => m.type === 'tv'); for (const r of rooms) if (seat(r) && tv(r)) assert.notEqual(seat(r).wall, tv(r).wall, 'TV behind the ' + seat(r).type); assert.deepEqual(H.planHouse(h, rooms, std()).notes, []); void v;
  const hall = rooms[0], sofa = hall.marks.find(m => m.type === 'sofa'); A.moveTo(hall, sofa, hall.L / 2, hall.W / 2); assert.ok(sofa.off > 0); let f = C.foot(hall, sofa); assert.ok(Math.abs(f.x + f.L / 2 - hall.L / 2) < .01); A.turn(hall, sofa); f = C.foot(hall, sofa); assert.ok(Math.abs(f.x + f.L / 2 - hall.L / 2) < .05 && Math.abs(f.z + f.W / 2 - hall.W / 2) < .05);
  A.moveTo(hall, sofa, .1, hall.W / 2); assert.equal(sofa.wall, 3); assert.equal(sofa.off, undefined); assert.equal(C.spotProblem({ ...hall, marks: [{ ...sofa, off: 1 }] }, 'sock6', 3, sofa.x + .5, .3), null, 'wall behind a free sofa is usable');
});
test('suggestions: empty rooms are told what they lack; a full 2 BHK then plans without errors', () => {
  const h = H.newHouse({ plot: plot('rect', 34, 42), want: BHK2() }), { rooms } = Y.build(h), say = r => A.advise(H.planHouse(h, rooms, std()).V.get(r.id), r, std(), A.houseLack(rooms)), ids = r => say(r).filter(a => a.kind === 'item' && a.level !== 'idea').map(a => a.id);
  assert.ok(['counter', 'sink', 'hob', 'fridge'].every(k => ids(rooms[1]).includes(k))); assert.ok(ids(rooms[4]).includes('shower') && ids(rooms[4]).includes('geyser')); assert.ok(ids(rooms[2]).includes('bed') && ids(rooms[2]).includes('ac'));
  for (const r of rooms) { for (const k of ids(r)) if (k === 'ac') r.ac = 1.5; else if (k === 'geyser') r.geyser = true; else { const m = A.autoPlace(H.views(h, rooms).V.get(r.id), k); if (m) r.marks.push(m); } }
  assert.deepEqual(rooms.flatMap(ids).filter(k => k !== 'window'), []); const p = H.planHouse(h, rooms, std()); assert.deepEqual(p.issues.filter(i => i.level === 'error').map(i => `${p.V.get(i.room).title}: ${i.text}`), []);
  rooms[0].skip.wifi = true; assert.equal(say(rooms[0]).find(a => a.id === 'wifi')?.on, false, 'a refused point can be switched on again');
});
test('saved house keeps the plot, room list and step; broken ones are repaired', () => {
  const h = H.newHouse({ step: 3, plot: plot('L', 30, 40, 1), want: BHK2(), floors: 2, seed: 7 }); assert.deepEqual(H.cleanHouse(JSON.parse(JSON.stringify(h))), h); const x = H.cleanHouse({ plot: { pts: [[0, 0], [1, 'x']] }, want: [{ type: '<b>' }, { type: 'hall', L: 'a' }] }); assert.equal(x.plot, null); assert.equal(x.want.length, 1); assert.equal(x.step, 6);
});
test('30 houses furnished by the app: nearly every electrical point finds a legal place', () => {
  let points = 0, lost = 0, slow = 0; const why = {};
  for (let n = 0; n < 30; n++) {
    const w = [...BHK2(), ...want(['balcony', 10, 4])].map((o, i) => ({ ...o, id: 'r' + i })), h = H.newHouse({ plot: plot(['rect', 'L', 'slant'][n % 3], 38 + n % 5, 46 - n % 4, [2, 1, 0][n % 3]), want: w, seed: n + 1 }), { rooms } = Y.build(h, new Map(), { tries: 60 });
    for (const r of rooms) { if (['hall', 'bedroom'].includes(r.type)) r.ac = 1.5; r.geyser = r.type === 'bathroom'; for (const k of A.asks(r.type).slice(0, 6)) if (!A.FIXED[k]) { const t = performance.now(), m = A.autoPlace(H.views(h, rooms).V.get(r.id), k); slow = Math.max(slow, performance.now() - t); if (m) r.marks.push(m); } }
    for (const q of H.planHouse(h, rooms, std()).rooms.values()) for (const p of q.points) { points++; if (!p.placed) { lost++; const k = q.view.type + ' ' + p.key; why[k] = (why[k] || 0) + 1; } }
  }
  console.log(`furnished: ${points} points, ${lost} without a legal place`, why, `slowest ${Math.round(slow)} ms`); assert.ok(lost / points < .01);
});
test('kitchens and bedrooms open from the hall side, also on a slow phone; if not, the app says so', () => {
  let wrong = 0, n = 0; for (const [w, d] of [[30, 40], [35, 45], [28, 50], [40, 35]]) for (let seed = 1; seed <= 4; seed++) {
    const h = H.newHouse({ plot: plot('rect', w, d, 2), want: [...BHK2(), ...want(['balcony', 10, 4])].map((o, i) => ({ ...o, id: 'r' + i })), seed }), { rooms } = Y.build(h, new Map(), { ms: 700 }), p = H.planHouse(h, rooms, std()); n++;
    for (const r of rooms) { const v = p.V.get(r.id), t = p.V.get(v.parent)?.type; if ((r.type === 'kitchen' && t === 'bedroom') || (r.type === 'bedroom' && ['bedroom', 'kitchen'].includes(t))) { wrong++; assert.ok(p.issues.some(i => i.room === r.id && /reached through/.test(i.text)), 'said openly'); } }
  }
  console.log(`way in: ${wrong} wrong in ${n} houses`); assert.ok(wrong <= 2);
});
