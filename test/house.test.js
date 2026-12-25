import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
import * as H from '../js/house.js';
import * as Scan from '../js/scan.js';
import { KNOW, boardParts } from '../js/know.js';

const near = (a, b, e = 1e-3) => assert.ok(Math.abs(a - b) < e, `${a} vs ${b}`), std = () => { const s = C.newStandard(); for (const k in s) s[k].ok = true; return s; };
const two = (o = {}) => { const a = C.newRoom({ type: 'hall', L: 4, W: 3, H: 3 }), b = C.newRoom({ type: 'bedroom', x: 4.15, z: 0, L: 3, W: 3, H: 3, ...o }); a.marks.push(C.cleanMark(a, { type: 'door', wall: 2, x: .3 })); return [a, b]; };
const view = (rooms, r) => H.views({ box: {} }, rooms).V.get(r.id);

test('neighbours: a shared wall is found and the same door appears on the other side, handle mirrored', () => {
  const [a, b] = two(), s = H.sharedWalls([a, b]); assert.equal(s.length, 1); assert.deepEqual([s[0].wa, s[0].wb], [1, 3]);
  const d = C.cleanMark(a, { type: 'door', wall: 1, x: .5, hinge: 'left' }); a.marks.push(d);
  const v = view([a, b], b), t = v.marks.find(m => m.link); assert.equal(t.wall, 3); near(t.x, 3 - .5 - .9); assert.equal(t.hinge, 'right');
  assert.equal(b.marks.length, 0, 'the neighbour is not changed');
  const p = C.toWorld(a, 1, .95, 1), q = C.toWorld(b, 3, t.x + t.w / 2, 1); near(p[2], q[2]); near(p[0] + H.GAP, q[0] + 4.15);
});
test('neighbours: rooms too far apart or touching only at a corner do not share a wall', () => {
  assert.equal(H.sharedWalls(two({ x: 5 })).length, 0); assert.equal(H.sharedWalls(two({ z: 2.9 })).length, 0); assert.equal(H.sharedWalls(two({ floor: 1 })).length, 0);
});
test('outer walls: only the part with no room behind counts as outside', () => {
  const [a, b] = two({ W: 1.5 }), v = view([a, b], a); assert.deepEqual(v.outer[0], [[0, 4]]); assert.equal(v.outer[1].length, 1); near(v.outer[1][0][0], 1.65); near(v.outer[1][0][1], 3);
});
test('water behind a wall: no box is cut into the back of a shower', () => {
  const [a, b] = two({ type: 'bathroom' }); b.marks.push(C.cleanMark(b, { type: 'shower', wall: 3, x: 1 }));
  assert.match(C.spotProblem(view([a, b], a), 'sock6', 1, 1.5, .3), /Behind this wall/);
});
test('bathroom switches sit in the next room, by the door, on the handle side', () => {
  const [a, b] = two({ type: 'bathroom' }); b.marks.push(C.cleanMark(b, { type: 'door', wall: 3, x: 1, w: .75, hinge: 'left' }), C.cleanMark(b, { type: 'shower', wall: 1, x: 0 }));
  const p = H.planHouse(H.newHouse(), [a, b], std()), q = p.rooms.get(b.id).points.find(x => x.id === 'board'); assert.equal(q.host.room, a.id); assert.equal(q.host.wall, 1);
  const g = p.rooms.get(a.id).guests[0], t = p.V.get(a.id).marks.find(m => m.link); assert.equal(C.spotProblem(p.V.get(a.id), 'board', g.wall, g.u, g.v, []), null);
  assert.ok(t.hinge === 'right' ? g.u < t.x : g.u > t.x + t.w);
});
test('sample houses plan with no errors', () => {
  for (const k in H.TEMPLATES) { const { h, rooms } = H.fromTemplate(k), p = H.planHouse(h, rooms, std()); assert.deepEqual(p.issues.filter(i => i.level === 'error').map(i => `${p.V.get(i.room).title}: ${i.text}`), [], k); assert.ok(p.boxes.every(b => b.spot)); }
});
test('missing main door, a loose room and overlapping rooms are all reported', () => {
  const say = rooms => H.planHouse(H.newHouse(), rooms, std()).issues.map(i => i.text).join(' ');
  const [a, b] = two({ x: 9 }); assert.match(say([a, b]), /does not touch/); a.marks = []; assert.match(say([a]), /main door/); assert.match(say(two({ x: 2 })), /overlap/); assert.match(say(two()), /has no door/);
});
test('upper floors get their own box and a feeder', () => {
  const { h, rooms } = H.fromTemplate('duplex'), p = H.planHouse(h, rooms, std()); assert.equal(p.boxes.length, 2); const s = p.boxes[1].sub; assert.ok(s.len > 3 && s.wire >= 6 && s.mcb <= H.CAP[s.wire]);
});
test('plan editing: snap, place beside, push on resize, join', () => {
  const [a, b] = two(); assert.deepEqual(H.snap([a, b], b, 4.3, .2), { x: 4.15, z: 0 });
  const n = C.newRoom({ type: 'kitchen', L: 2, W: 2 }); for (let s = 0; s < 4; s++) { const at = H.placeBeside([a, b], a, s, n); if (s === 1) continue; assert.ok(at, 'side ' + s); assert.equal(H.clashes([a, b], { ...n, ...at }).length, 0); assert.equal(H.sharedWalls([a, { ...n, ...at }]).length, 1); }
  H.resize([a, b], a, 'L', 5); near(b.x, 5.15); assert.equal(H.sharedWalls([a, b]).length, 1);
  const d = H.joinRooms([a, b], a, b); assert.equal(d.wall, 1); assert.ok(H.joinRooms([a, b], a, b), 'a second door still fits'); assert.equal(H.joinRooms([a, C.newRoom({ x: 20 })], a, b), null);
});
test('house file is cleaned', () => {
  const h = H.cleanHouse({ id: '"><i>', order: ['a b', 'a b', 5], phase: 9, box: { 0: 'x"' }, tests: { band: true, zz: true } }); assert.equal(h.id, 'i'); assert.deepEqual(h.order, ['ab', '5']); assert.equal(h.phase, 0); assert.equal(h.box[0], 'x'); assert.deepEqual(h.tests, { band: true }); assert.equal(H.cleanHouse(4), null);
});
test('every item has its details', () => { for (const k in C.STD) { const x = KNOW[k]; assert.ok(x && x.what && x.bring.length && x.how.length && x.check.length, k); } assert.ok(boardParts([{ placed: true, key: 'fan' }, { placed: true, key: 'light' }]).box[0] >= 7); });

test('photo step 1: broken corners and bad photos are refused with a reason', () => {
  const ok = { wall: true, corners: [[.1, .1], [.9, .1], [.9, .9], [.1, .9]], seen: [true, true, false, true], problem: 'none' }; assert.equal(Scan.readCorners(ok).unsure, 1); assert.ok(Scan.readCorners(ok).ok);
  assert.ok(!Scan.readCorners({ ...ok, corners: [[.1, .1], [.9, .9], [.9, .1], [.1, .9]] }).ok); assert.match(Scan.readCorners({ wall: false, problem: 'dark' }).why, /too dark/); assert.ok(!Scan.readCorners(null).ok); assert.ok(!Scan.readCorners({ ...ok, corners: [[-2, 0], [1, 0], [1, 1], [0, 1]] }).ok);
});
test('photo step 2: sizes are checked, junk is dropped, unsure things stay off, known doors are recognised', () => {
  const [a, b] = two(); a.marks.push(C.cleanMark(a, { type: 'door', wall: 1, x: 1 })); const v = view([a, b], b);
  const it = (type, box, sure = 90, o = {}) => ({ type, box, sure, saw: 'x', ...o }), r = Scan.readItems(v, 0, { items: [it('door', [10, 30, 40, 98], 90, { handle: 'right' }), it('window', [60, 30, 90, 70], 40), it('<img>', [0, 0, 50, 50]), it('shower', [0, 0, 50, 50]), it('oldboard', [45, 50, 53, 56]), it('door', [0, 80, 90, 100], 95, { handle: 'left' }), null, it('window', [1, 2, 'x', 4])] });
  assert.deepEqual(r.map(x => [x.mark.type, x.on]), [['door', true], ['window', false], ['oldboard', true]]); near(r[0].mark.w, .9); assert.equal(r[0].mark.y, 0); assert.equal(r[0].mark.hinge, 'left'); near(r[2].mark.y, 1.32);
  const t = v.marks.find(m => m.link), box = [t.x / 3 * 100, 30, (t.x + t.w) / 3 * 100, 100]; assert.equal(Scan.readItems(v, 3, { items: [it('door', box)] })[0].same, 'plan');
  assert.deepEqual(Scan.readItems(v, 0, 'nonsense'), []); assert.equal(Scan.readItems(v, 0, { items: [it('door', [10, 30, 40, 100], 90, { saw: '<b onclick=1>hi' })] })[0].saw, 'b onclick1hi');
});
test('photo: a door that comes out too small or tall points at a wrong room size', () => {
  const [a] = two(), v = view([a], a), door = (w, h) => [{ sure: 90, mark: { type: 'door', w, h } }]; assert.equal(Scan.sizeCheck(v, 0, door(.9, 2.1)), null); assert.match(Scan.sizeCheck(v, 0, door(.9, 1.6)), /height/); assert.equal(Scan.sizeCheck(v, 0, []), null);
});

test('400 random houses: legal points, complete circuits inside their limits, connected lines', () => {
  let seed = 5; const R = (a, b) => a + (b - a) * ((seed = (seed * 16807) % 2147483647) / 2147483647), pick = a => a[Math.floor(R(0, a.length - .001))];
  let rooms = 0, unplaced = 0, total = 0, noWay = 0;
  for (let n = 0; n < 400; n++) {
    const list = [C.newRoom({ type: pick(['hall', 'passage', 'dining']), L: R(2.5, 6), W: R(1.2, 5), H: 3 })]; list[0].marks.push(C.cleanMark(list[0], { type: 'door', wall: 2, x: .2 }));
    for (let i = 0, N = Math.floor(R(1, 9)); i < N; i++) {
      const type = pick(Object.keys(C.ROOMS)), base = pick(list), [L, W] = H.SIZE[type], r = C.newRoom({ type, L: L * R(.8, 1.2), W: W * R(.8, 1.2), H: 3, geyser: R(0, 1) < .7 }), at = H.placeBeside(list, base, Math.floor(R(0, 4)), r); if (!at) continue;
      Object.assign(r, at, { floor: 0 }); list.push(r); H.joinRooms(list, base, r, R(0, 1) < .85 ? 'door' : 'arch');
      for (const t of C.marksFor(type)) if (!C.isWay({ type: t }) && R(0, 1) < .4) r.marks.push(C.cleanMark(r, { type: t, wall: Math.floor(R(0, 4)), x: R(0, 4) }));
    }
    const s = std(), h = H.newHouse({ inverter: n % 2 > 0 }), before = JSON.stringify(list), p = H.planHouse(h, list, s); rooms += list.length; assert.equal(JSON.stringify(list), before, 'planning does not change the rooms');
    const seen = new Map(); for (const c of p.circuits) for (const q of c.pts) { const k = q.room + q.id; assert.ok(!seen.has(k), 'point on two circuits'); seen.set(k, c); }
    for (const c of p.circuits) { assert.ok(c.mcb <= C.CAPACITY[c.wire]); if (c.key === 'board') { assert.ok(c.n <= H.LIMIT.points); assert.ok(c.watt <= H.LIMIT.watt || c.n === 1); } else assert.ok(c.pts.length <= H.LIMIT.heavy); assert.ok(Number.isFinite(c.len) && Number.isFinite(c.drop)); }
    assert.ok(p.supply.ways >= p.circuits.length + 2);
    for (const q of p.rooms.values()) {
      const v = q.view, obs = C.obstacles(v).map(o => ({ a: o.a + .01, b: o.b - .01, lo: o.lo + .01, hi: o.hi - .01 })), board = q.points.find(x => x.id === 'board');
      for (const x of q.points) { total++; if (!x.placed) { unplaced++; continue; } if (x.surface === 'wall' && !x.host) assert.equal(C.spotProblem(v, x.key, x.wall, x.u, x.v, [...v.guests, ...q.points].filter(o => o !== x)), null, `${n} ${v.type} ${x.id}`); if (!['db', 'board'].includes(x.key) && (C.STD[x.key].feed === 'main' || board?.placed)) assert.ok(seen.has(v.id + x.id), `${n} ${v.type} ${x.id} has no circuit`); }
      for (const g of v.guests) assert.equal(C.spotProblem(v, 'board', g.wall, g.u, g.v, v.guests.filter(o => o !== g)), null, `${n} guest`);
      for (const g of [...q.runs, ...q.transit]) for (const w of g.wallSegs) assert.ok(!C.crosses(v, { s: C.toS(v, w.wall, w.u0), v: w.v0, ds: w.u1 - w.u0, dv: w.v1 - w.v0 }, obs), `${n} ${v.type} pipe through an opening`);
      if (!q.entry) noWay++;
    }
  }
  console.log(`rooms ${rooms}, points ${total}, no legal spot ${unplaced}, rooms without a line ${noWay}`);
});
